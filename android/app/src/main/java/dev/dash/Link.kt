package dev.dash

import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.MessageDigest
import java.security.PrivateKey
import java.security.Signature
import java.security.cert.CertificateException
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import java.security.spec.ECGenParameterSpec
import java.util.concurrent.TimeUnit
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.TrustManagerFactory
import javax.net.ssl.X509TrustManager

/** La clé privée reste dans le Keystore Android : elle ne peut pas être copiée. */
object Identity {
    private const val ALIAS = "dash-device"
    private val store get() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    fun newKey(): String {
        val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore")
        generator.initialize(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_SIGN)
                .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
                .setDigests(KeyProperties.DIGEST_SHA256)
                .build()
        )
        return Base64.encodeToString(generator.generateKeyPair().public.encoded, Base64.NO_WRAP)
    }

    fun sign(message: String): String {
        val signature = Signature.getInstance("SHA256withECDSA")
        signature.initSign(store.getKey(ALIAS, null) as PrivateKey)
        signature.update(message.toByteArray())
        return Base64.encodeToString(signature.sign(), Base64.NO_WRAP)
    }
}

/** Certificat épinglé : soit celui du serveur ("leaf"), soit celui de l'autorité ("ca"). */
class Pin(val kind: String, val certificate: X509Certificate)

object Tls {
    fun parse(bytes: ByteArray) =
        CertificateFactory.getInstance("X.509").generateCertificate(ByteArrayInputStream(bytes)) as X509Certificate

    fun fingerprint(certificate: X509Certificate): String =
        MessageDigest.getInstance("SHA-256").digest(certificate.encoded)
            .joinToString("") { "%02X".format(it) }.take(32).chunked(4).joinToString(" ")

    /** Lit la chaîne présentée par le serveur sans rien lui envoyer, pour l'appairage. */
    fun presented(host: String, port: Int): List<X509Certificate> {
        var chain = listOf<X509Certificate>()
        val reader = object : X509TrustManager {
            override fun checkClientTrusted(c: Array<X509Certificate>, type: String) = throw CertificateException()
            override fun checkServerTrusted(c: Array<X509Certificate>, type: String) { chain = c.toList() }
            override fun getAcceptedIssuers() = arrayOf<X509Certificate>()
        }
        val context = SSLContext.getInstance("TLS").apply { init(null, arrayOf(reader), null) }
        (context.socketFactory.createSocket() as SSLSocket).use {
            it.connect(java.net.InetSocketAddress(host, port), 8000)
            it.soTimeout = 8000
            it.startHandshake()
        }
        return chain
    }

    fun apply(builder: OkHttpClient.Builder, pin: Pin) {
        val manager: X509TrustManager = if (pin.kind == "ca") {
            val store = KeyStore.getInstance(KeyStore.getDefaultType()).apply {
                load(null)
                setCertificateEntry("ca", pin.certificate)
            }
            TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm())
                .apply { init(store) }.trustManagers[0] as X509TrustManager
        } else {
            // certificat exact : le nom d'hôte n'a plus à être vérifié
            builder.hostnameVerifier { _, _ -> true }
            object : X509TrustManager {
                override fun checkClientTrusted(c: Array<X509Certificate>, type: String) = throw CertificateException()
                override fun checkServerTrusted(c: Array<X509Certificate>, type: String) {
                    if (c.isEmpty() || !c[0].encoded.contentEquals(pin.certificate.encoded))
                        throw CertificateException("Certificat différent de celui appairé")
                }
                override fun getAcceptedIssuers() = arrayOf<X509Certificate>()
            }
        }
        val context = SSLContext.getInstance("TLS").apply { init(null, arrayOf(manager), null) }
        builder.sslSocketFactory(context.socketFactory, manager)
    }
}

/** Connexion à l'intégration. Tous les rappels arrivent sur le fil principal. */
class Link(context: Context) {
    interface Listener {
        fun onStatus(status: Status, detail: String = "") {}
        fun onMessage(message: JSONObject) {}
    }

    enum class Status { UNPAIRED, PAIRING, CONNECTING, ONLINE, OFFLINE, REJECTED }

    private val prefs = context.getSharedPreferences("link", Context.MODE_PRIVATE)
    private val main = Handler(Looper.getMainLooper())
    private var socket: WebSocket? = null
    private var client: OkHttpClient? = null
    private var delay = 1000L
    private var generation = 0
    var status = Status.UNPAIRED
        private set
    var detail = ""
        private set
    var listener: Listener? = null
    val watchers = mutableListOf<Listener>()
    val paired get() = prefs.contains("device_id")
    val address get() = prefs.getString("address", "") ?: ""

    private fun set(new: Status, text: String = "") {
        status = new
        detail = text
        listener?.onStatus(new, text)
        watchers.forEach { it.onStatus(new, text) }
    }

    private fun storedPin(): Pin? {
        val data = prefs.getString("pin", null) ?: return null
        return Pin(prefs.getString("pin_kind", "leaf")!!, Tls.parse(Base64.decode(data, Base64.NO_WRAP)))
    }

    fun start() {
        if (paired && socket == null) connect(null, storedPin(), address)
        else if (!paired) set(Status.UNPAIRED)
    }

    fun pair(address: String, code: String, pin: Pin?) {
        close()
        connect(code, pin, address)
    }

    /** Nouvelle connexion, pour recevoir à nouveau la configuration. */
    fun reconnect() {
        close()
        connect(null, storedPin(), address)
    }

    /** Coupe la connexion sans oublier l'appairage (app sans tâche de fond, quittée). */
    fun suspend() {
        close()
        status = Status.OFFLINE
    }

    fun unpair() {
        close()
        prefs.edit().clear().apply()
        set(Status.UNPAIRED)
    }

    private fun close() {
        generation++
        main.removeCallbacksAndMessages(null)
        socket?.cancel()
        socket = null
        client?.dispatcher?.executorService?.shutdown()
        client = null
    }

    fun send(message: JSONObject): Boolean =
        status == Status.ONLINE && socket?.send(message.toString()) == true

    private fun connect(code: String?, pin: Pin?, address: String) {
        val mine = ++generation
        set(if (code != null) Status.PAIRING else Status.CONNECTING)
        val builder = OkHttpClient.Builder()
            .pingInterval(20, TimeUnit.SECONDS)
            .connectTimeout(10, TimeUnit.SECONDS)
            .followRedirects(false)
        pin?.let { Tls.apply(builder, it) }
        val http = builder.build()
        client = http
        val request = try {
            Request.Builder().url(address.trimEnd('/') + "/api/dash/ws").build()
        } catch (e: IllegalArgumentException) {
            set(Status.UNPAIRED, "Adresse invalide")
            return
        }
        var publicKey = ""
        socket = http.newWebSocket(request, object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) {
                val message = try { JSONObject(text) } catch (e: Exception) { return }
                main.post { if (mine == generation) handle(webSocket, message) }
            }

            private fun handle(webSocket: WebSocket, message: JSONObject) {
                when (message.optString("type")) {
                    "challenge" -> {
                        val nonce = message.getString("nonce")
                        val reply = JSONObject()
                        if (code != null) {
                            publicKey = Identity.newKey()
                            reply.put("type", "pair").put("code", code).put("public_key", publicKey)
                                .put("signature", Identity.sign("dash-pair-v1|$code|$nonce"))
                                .put("name", "Tablette ${Build.MODEL}").put("model", Build.MODEL)
                        } else {
                            val id = prefs.getString("device_id", "")!!
                            reply.put("type", "auth").put("device_id", id)
                                .put("signature", Identity.sign("dash-auth-v1|$id|$nonce"))
                        }
                        webSocket.send(reply.toString())
                    }
                    "paired" -> {
                        save(address, message.getString("device_id"), pin, message.optString("ca"))
                        online()
                    }
                    "ready" -> online()
                    "error" -> {
                        val error = message.optString("error")
                        close()
                        if (code != null) set(Status.UNPAIRED, errorText(error))
                        else set(Status.REJECTED, "Cette tablette n'est plus autorisée par Home Assistant.")
                    }
                    else -> {
                        listener?.onMessage(message)
                        watchers.forEach { it.onMessage(message) }
                    }
                }
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(1000, null)
                main.post { lost("Connexion fermée") }
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                val text = if (response?.code == 404) "Intégration Dash introuvable à cette adresse"
                else if (t is javax.net.ssl.SSLException) "certificat du serveur refusé"
                else t.message ?: t.javaClass.simpleName
                main.post { lost(text) }
            }

            private fun lost(text: String) {
                if (mine != generation) return
                socket = null
                if (!paired) {
                    set(Status.UNPAIRED, text)
                    return
                }
                set(Status.OFFLINE, text)
                main.postDelayed({ if (mine == generation) connect(null, storedPin(), this@Link.address) }, delay)
                delay = (delay * 2).coerceAtMost(30_000)
            }
        })
    }

    private fun online() {
        delay = 1000
        set(Status.ONLINE)
    }

    private fun save(address: String, deviceId: String, pin: Pin?, ca: String) {
        val edit = prefs.edit().putString("address", address).putString("device_id", deviceId)
        var kept = pin
        // si l'intégration fournit l'autorité qui a signé ce certificat, on l'épingle à sa place
        if (pin != null && ca.isNotBlank()) {
            try {
                val authority = Tls.parse(ca.toByteArray())
                pin.certificate.verify(authority.publicKey)
                kept = Pin("ca", authority)
            } catch (e: Exception) {
                // autorité sans rapport direct : on garde le certificat présenté
            }
        }
        kept?.let {
            edit.putString("pin", Base64.encodeToString(it.certificate.encoded, Base64.NO_WRAP))
                .putString("pin_kind", it.kind)
        }
        edit.apply()
    }

    private fun errorText(error: String) = when (error) {
        "bad_code" -> "Code incorrect."
        "no_pairing" -> "Aucun appairage en cours : génère un code dans le panneau Dash."
        else -> "Appairage refusé ($error)."
    }
}
