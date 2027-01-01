package dev.dash

import android.app.Activity
import android.app.AlertDialog
import android.app.admin.DevicePolicyManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.content.pm.ActivityInfo
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.RectF
import com.caverock.androidsvg.SVG
import android.graphics.Color
import android.media.AudioManager
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.text.InputType
import android.util.Base64
import android.util.LruCache
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import org.json.JSONObject
import kotlin.math.roundToInt

class MainActivity : Activity(), Link.Listener, Actions {
    private val app get() = application as App
    private val link get() = app.link
    private val device get() = app.device
    private val behavior get() = app.behavior
    private val main = Handler(Looper.getMainLooper())

    private lateinit var root: FrameLayout
    private lateinit var content: FrameLayout
    private lateinit var black: View
    private lateinit var banner: TextView
    /** Notifications envoyées par Home Assistant, empilées en haut. */
    private lateinit var notifications: LinearLayout
    internal var sheet: View? = null
    internal var sheetUpdate: (() -> Unit)? = null
    internal var sheetEntity = ""
    /** Autres entités dont le changement redessine la feuille ouverte. */
    internal var sheetAlso = emptySet<String>()
    private var notice: View? = null

    /* popup ouvert : son propre Dashboard, pour que ses abonnements partent avec lui */
    private var popupBoard: Dashboard? = null
    private var popupView: View? = null
    private var popupId = ""
    private var popupName = ""
    private var popupTimeout = 0
    private var popupTriggered = false
    private val popupExpiry = Runnable { closePopup() }

    internal var dashboard: Dashboard? = null
    internal val states = HashMap<String, JSONObject?>()
    /** Dernières couleurs envoyées à chaque bande : Zigbee2MQTT ne permet pas de les relire. */
    internal val gradients = HashMap<String, MutableList<Int>>()
    // assez grand pour garder les fonds et les icônes d'une page à l'autre
    private val images = object : LruCache<String, Bitmap>((Runtime.getRuntime().maxMemory() / 4).toInt().coerceIn(24 * 1024 * 1024, 128 * 1024 * 1024)) {
        override fun sizeOf(key: String, value: Bitmap) = value.byteCount
    }
    private val awaiting = HashMap<String, (JSONObject) -> Unit>()
    private var setupShown = false
    private var idle = 0
    private var lastTouch = System.currentTimeMillis()
    private var dark = false
    private var rid = 0
    private val pending = HashMap<Int, Pair<JSONObject, Pair<String, JSONObject>>>()

    private val screenEvents = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.action == Intent.ACTION_SCREEN_ON) lastTouch = System.currentTimeMillis()
            report()
        }
    }

    private val tick = object : Runnable {
        override fun run() {
            if (idle > 0 && !dark && device.interactive && System.currentTimeMillis() - lastTouch > idle * 1000L) screen(false)
            report()
            main.postDelayed(this, 5000)
        }
    }

    /* ---------- cycle de vie ---------- */
    override fun onCreate(savedInstanceState: Bundle?) {
        // icônes « /local/… » : des images de Home Assistant, demandées comme les autres
        Mdi.loader = { name, done -> image(name, done) }
        super.onCreate(savedInstanceState)
        setShowWhenLocked(true)
        setTurnScreenOn(true)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        root = FrameLayout(this)
        content = FrameLayout(this)
        banner = text("", 13, bold = true).apply {
            background = round(0xEE8A2B2B.toInt(), dp(99).toFloat())
            setPadding(dp(16), dp(8), dp(16), dp(8))
            visibility = View.GONE
        }
        black = View(this).apply {
            setBackgroundColor(Color.BLACK)
            visibility = View.GONE
            setOnClickListener { screen(true) }
        }
        root.addView(content, MATCH_PARENT, MATCH_PARENT)
        root.addView(banner, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply { topMargin = dp(10) })
        notifications = column().apply { gravity = Gravity.CENTER_HORIZONTAL }
        root.addView(notifications, FrameLayout.LayoutParams(dp(520), WRAP_CONTENT, Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply { topMargin = dp(14) })
        root.addView(black, MATCH_PARENT, MATCH_PARENT)
        setContentView(root)

        registerReceiver(screenEvents, IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_BATTERY_CHANGED)
        })
        applyBrightness()
        link.listener = this
        if (!behavior.chosen) behaviorScreen()
        else if (link.paired) {
            keepAlive()
            waiting()
            // la connexion existait déjà : on redemande la configuration
            if (link.status == Link.Status.ONLINE) link.reconnect() else link.start()
        } else setup()
        main.post(tick)
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        dashboard?.stop()
        unregisterReceiver(screenEvents)
        if (link.listener === this) link.listener = null
        super.onDestroy()
    }

    override fun onStart() {
        super.onStart()
        // sans tâche de fond, la connexion s'arrête avec l'écran : on la rétablit au retour
        if (behavior.chosen && link.paired && !behavior.background && link.status == Link.Status.OFFLINE) link.start()
    }

    override fun onStop() {
        if (!behavior.background && link.paired && !isChangingConfigurations) link.suspend()
        super.onStop()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (!hasFocus) return
        window.setDecorFitsSystemWindows(false)
        window.insetsController?.let {
            it.hide(WindowInsets.Type.systemBars())
            it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        if (event.actionMasked == MotionEvent.ACTION_DOWN) {
            lastTouch = System.currentTimeMillis()
            armPopup()
        }
        return super.dispatchTouchEvent(event)
    }

    @Deprecated("Une tablette murale ne quitte pas son dashboard")
    override fun onBackPressed() {
        if (sheet != null) closeSheet() else closePopup()
    }

    /* ---------- appairage ---------- */
    private fun setup(message: String = "") {
        if (setupShown) {
            content.findViewWithTag<TextView>("message")?.text = message
            return
        }
        setupShown = true
        dashboard?.stop()
        dashboard = null
        content.removeAllViews()
        content.setBackgroundColor(0xFF1B1030.toInt())
        val form = column().apply { setPadding(dp(32), dp(32), dp(32), dp(32)) }
        fun field(hint: String, value: String, type: Int) = EditText(this).apply {
            this.hint = hint
            setText(value)
            inputType = type
            setTextColor(Color.WHITE)
            setHintTextColor(0x88FFFFFF.toInt())
        }
        val address = field("Adresse de Home Assistant, ex. https://ha.maison:8123", "https://", InputType.TYPE_TEXT_VARIATION_URI or InputType.TYPE_CLASS_TEXT)
        val code = field("Code à 8 chiffres du panneau Dash", "", InputType.TYPE_CLASS_NUMBER)
        val status = text(message, 15, 0xFFFFB4AB.toInt()).apply { tag = "message"; maxLines = 4 }
        form.addView(text("Appairer cette tablette", 26, bold = true))
        form.addView(address, MATCH_PARENT, WRAP_CONTENT)
        form.addView(code, MATCH_PARENT, WRAP_CONTENT)
        form.addView(chip("Appairer") { pair(address.text.toString().trim(), code.text.toString().filter(Char::isDigit), status) },
            LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(16); bottomMargin = dp(12) })
        form.addView(status)
        val scroll = ScrollView(this).apply { addView(form) }
        content.addView(scroll, FrameLayout.LayoutParams(dp(560), WRAP_CONTENT, Gravity.CENTER))
    }

    /** Lignes d'interrupteurs partagées par l'écran de premier démarrage et le menu. */
    private fun behaviorRows(box: LinearLayout, onChange: () -> Unit = {}) {
        fun row(title: String, hint: String, value: Boolean, set: (Boolean) -> Unit) {
            val line = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
            val labels = column()
            labels.addView(text(title, 16, bold = true))
            labels.addView(text(hint, 13, 0x99FFFFFF.toInt()))
            line.addView(labels, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            line.addView(android.widget.Switch(this).apply {
                isChecked = value
                setOnCheckedChangeListener { _, on -> set(on); onChange() }
            })
            box.addView(line, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(16) })
        }
        row("Écran d'accueil", "Dash peut être choisi comme launcher de la tablette.", behavior.launcher) { behavior.launcher = it }
        row("Contrôle par Home Assistant", "La tablette remonte batterie, écran, volume… et accepte les commandes (écran, messages, voix).", behavior.remote) {
            behavior.remote = it
            sent = ""
        }
        row("Tâche de fond", "Garde la connexion quand l'écran est éteint ou que Dash n'est plus au premier plan.", behavior.background) {
            behavior.background = it
            if (link.paired) keepAlive()
        }
    }

    /** Premier démarrage : l'utilisateur choisit ce que Dash a le droit de faire. */
    private fun behaviorScreen() {
        setupShown = false
        content.removeAllViews()
        content.setBackgroundColor(0xFF1B1030.toInt())
        val form = column().apply { setPadding(dp(32), dp(32), dp(32), dp(32)) }
        form.addView(text("Comment utiliser Dash ?", 26, bold = true))
        form.addView(text("Tout désactiver donne une simple visionneuse de dashboards. Ces choix sont modifiables plus tard par un appui long sur le fond.", 14, 0x99FFFFFF.toInt()),
            LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(8) })
        behaviorRows(form)
        form.addView(chip("Continuer") {
            behavior.confirm()
            behavior.applyLauncher()
            if (link.paired) { keepAlive(); waiting(); link.start() } else setup()
        }, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(24) })
        content.addView(ScrollView(this).apply { addView(form) }, FrameLayout.LayoutParams(dp(560), WRAP_CONTENT, Gravity.CENTER))
    }

    private fun pair(address: String, code: String, status: TextView) {
        val uri = Uri.parse(address)
        val secure = uri.scheme == "https"
        if (uri.host.isNullOrEmpty() || !(secure || (BuildConfig.DEBUG && uri.scheme == "http"))) {
            status.text = "Adresse attendue : https://nom-ou-ip:8123"
            return
        }
        if (code.length != 8) {
            status.text = "Le code fait 8 chiffres."
            return
        }
        if (!secure) return start(address, code, null)
        status.text = "Lecture du certificat…"
        Thread {
            val result = runCatching { Tls.presented(uri.host!!, if (uri.port > 0) uri.port else 443) }
            main.post {
                val leaf = result.getOrNull()?.firstOrNull()
                if (leaf == null) {
                    status.text = "Serveur injoignable : ${result.exceptionOrNull()?.message}"
                    return@post
                }
                status.text = ""
                AlertDialog.Builder(this)
                    .setTitle("Vérifie le certificat")
                    .setMessage("Empreinte présentée par le serveur :\n\n${Tls.fingerprint(leaf)}\n\nElle doit être identique à celle du panneau Dash.")
                    .setPositiveButton("Identique, appairer") { _, _ -> start(address, code, Pin("leaf", leaf)) }
                    .setNegativeButton("Annuler", null)
                    .show()
            }
        }.start()
    }

    /** Lance ou arrête le service de connexion selon le comportement choisi. */
    private fun keepAlive() {
        if (behavior.background) startForegroundService(Intent(this, LinkService::class.java))
        else stopService(Intent(this, LinkService::class.java))
    }

    private fun start(address: String, code: String, pin: Pin?) {
        keepAlive()
        link.pair(address, code, pin)
    }

    private fun waiting() {
        setupShown = false
        content.removeAllViews()
        content.setBackgroundColor(0xFF1B1030.toInt())
        val box = column().apply { gravity = Gravity.CENTER_HORIZONTAL }
        box.addView(text("Connexion à Home Assistant…", 20, bold = true), LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        box.addView(text(link.address, 14, 0x99FFFFFF.toInt()), LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        box.addView(chip("Oublier cet appairage") { forget() }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { topMargin = dp(24) })
        content.addView(box, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER))
    }

    private fun forget() {
        AlertDialog.Builder(this).setMessage("Oublier l'appairage de cette tablette ?")
            .setPositiveButton("Oublier") { _, _ ->
                stopService(Intent(this, LinkService::class.java))
                link.unpair()
                setup()
            }
            .setNegativeButton("Annuler", null).show()
    }

    /* ---------- messages du serveur ---------- */
    override fun onStatus(status: Link.Status, detail: String) {
        when (status) {
            Link.Status.UNPAIRED -> {
                stopService(Intent(this, LinkService::class.java))
                setup(detail)
            }
            Link.Status.OFFLINE -> {
                banner.text = "Hors ligne · $detail"
                banner.visibility = View.VISIBLE
                dashboard?.view?.alpha = .5f
            }
            Link.Status.ONLINE -> {
                banner.visibility = View.GONE
                dashboard?.view?.alpha = 1f
                if (dashboard == null) waiting()
            }
            Link.Status.REJECTED -> {
                stopService(Intent(this, LinkService::class.java))
                link.unpair()
                setup(detail)
            }
            else -> {}
        }
    }

    override fun onMessage(message: JSONObject) {
        when (message.optString("type")) {
            "config" -> {
                remember(message.optJSONObject("files"))
                configure(message)
            }
            // un fichier /local a changé : la page est redessinée avec sa nouvelle version
            "files" -> if (remember(message.optJSONObject("files"))) dashboard?.let { it.show(it.pageId) }
            "state" -> {
                val entity = message.getString("entity_id")
                val before = states[entity]?.optString("s")
                states[entity] = message.optJSONObject("state")
                dashboard?.update(entity)
                popupBoard?.update(entity)
                if (entity == sheetEntity || entity in sheetAlso) sheetUpdate?.invoke()
                trigger(entity, before, states[entity]?.optString("s"))
            }
            "template" -> {
                dashboard?.template(message.getString("widget"), message.getString("field"), message.getString("value"))
                popupBoard?.update("tpl:" + message.getString("widget"))
            }
            "command" -> command(message.getString("name"), message.opt("value"))
            "result" -> result(message)
            "image" -> awaiting.remove("image:" + message.optString("id"))?.invoke(message)
            "feed" -> awaiting.remove("feed:" + message.optString("widget"))?.invoke(message)
            "picture", "history" -> awaiting.remove(
                "${message.optString("type")}:${message.optString("widget")}:${message.optString("entity_id")}"
            )?.invoke(message)
        }
    }

    private fun configure(message: JSONObject) {
        val previous = dashboard?.pageId
        val scrolled = dashboard?.scrolls().orEmpty()
        closeSheet()
        closePopup()
        loading.clear() // une image demandée avant ce profil n'avait peut-être pas encore le droit d'être servie
        states.clear()
        val incoming = message.getJSONObject("states")
        incoming.keys().forEach { states[it] = incoming.optJSONObject(it) }
        idle = message.getJSONObject("device").optInt("idle", 0)
        dashboard?.stop()
        awaiting.clear()
        val profile = message.getJSONObject("profile")
        // sens d'affichage choisi dans le profil ; les deux côtés (180°) restent possibles
        requestedOrientation = if (profile.optJSONObject("style")?.optString("orientation") == "portrait") {
            ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
        } else {
            ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        }
        val board = Dashboard(this, profile, states, this)
        board.onPage = { report() }
        dashboard = board
        setupShown = false
        content.removeAllViews()
        content.addView(board.view, MATCH_PARENT, MATCH_PARENT)
        // appui long sur le fond : menu de la tablette
        board.view.isLongClickable = true
        board.view.setOnLongClickListener { menu(); true }
        board.show(previous ?: "")
        if (board.pageId == previous) board.restore(scrolled)
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        // les largeurs de colonnes dépendent de l'écran : on redessine la page après le pivotement
        dashboard?.let { board ->
            board.view.post {
                if (board !== dashboard) return@post
                board.show(board.pageId)
                if (popupView != null) openPopup(popupId, popupTriggered)
            }
        }
    }

    private fun command(name: String, value: Any?) {
        if (!behavior.remote) return
        val number = (value as? Number)?.toInt()
        val data = value as? JSONObject
        when (name) {
            "screen" -> screen(value == true)
            "brightness" -> number?.let { device.brightness = it; applyBrightness() }
            "volume_media" -> number?.let { device.setVolume(AudioManager.STREAM_MUSIC, it) }
            "volume_notification" -> number?.let { device.setVolume(AudioManager.STREAM_NOTIFICATION, it) }
            "page" -> { screen(true); closeSheet(); closePopup(); dashboard?.show(value.toString()) }
            "popup" -> {
                val id = value?.toString().orEmpty()
                val spec = dashboard?.popup(id)
                if (spec == null) closePopup() else {
                    if (spec.optBoolean("wake", true)) screen(true)
                    closeSheet()
                    openPopup(id)
                }
            }
            "message" -> data?.let { screen(true); showMessage(it.optString("title"), it.optString("text")) }
            "say" -> data?.let { device.say(it.optString("text")) }
            "ring" -> device.ring()
            "notification" -> data?.let {
                if (it.optBoolean("wake", true)) screen(true)
                notify(it)
            }
            "reload" -> { screen(true); dashboard?.let { it.show(it.pageId) } }
        }
        report()
    }

    /* ---------- actions de l'utilisateur ---------- */
    override fun send(widget: JSONObject, action: String, data: JSONObject) {
        send(widget, action, data, null)
    }

    private fun send(widget: JSONObject, action: String, data: JSONObject, pin: String?) {
        if (widget.optString("perm") == "read") return toast("Lecture seule sur cette tablette.")
        val id = ++rid
        val message = JSONObject().put("type", "action").put("rid", id)
            .put("widget", widget.getString("id")).put("action", action).put("data", data)
        if (pin != null) message.put("pin", pin)
        else if (widget.optString("perm") == "pin") return askPin { send(widget, action, data, it) }
        pending[id] = widget to (action to data)
        if (!link.send(message)) toast("Hors ligne : commande non envoyée.")
    }

    /* ---------- clavier de la Shield (SRC) ---------- */
    private var keyboardOpen = ""

    override fun keyboard(widget: JSONObject, auto: Boolean) {
        if (widget.optString("perm") == "read") return toast("Lecture seule sur cette tablette.")
        // un code PIN se demande une fois, à l'ouverture ; jamais pour une ouverture automatique
        if (widget.optString("perm") != "pin") typing(widget, null)
        else if (!auto) askPin { typing(widget, it) }
    }

    override fun keyboardClose(widget: JSONObject) {
        if (keyboardOpen == widget.getString("id")) closeSheet()
    }

    private fun typing(widget: JSONObject, pin: String?) {
        val entity = widget.optString("entity")
        fun attributes() = states[entity]?.optJSONObject("a") ?: JSONObject()
        val secret = attributes().optBoolean("keyboard_password")
        fun typed() = JSONObject().apply { widget.optString("keyboard_gesture").takeIf { it.isNotEmpty() }?.let { put("keyboard", it) } }
        val field = android.widget.EditText(this)
        field.setSingleLine()
        field.setTextColor(Color.WHITE)
        field.setHintTextColor(0x80FFFFFF.toInt())
        field.hint = "Champ de saisie de la TV"
        field.imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_DONE or android.view.inputmethod.EditorInfo.IME_FLAG_NO_EXTRACT_UI
        field.inputType = android.text.InputType.TYPE_CLASS_TEXT or
            (if (secret) android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD else android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS)
        field.filters = arrayOf(android.text.InputFilter.LengthFilter(500))
        field.setText(attributes().optString("keyboard_text"))
        field.setSelection(field.text.length)

        var sent = field.text.toString()
        var typedAt = 0L
        var following = false
        // ce qui a changé part après une courte pause, dans l'ordre : le serveur traite les commandes une à une
        val push = Runnable {
            val value = field.text.toString()
            if (value != sent) {
                send(widget, "text", typed().put("text", value).put("previous", sent), pin)
                sent = value
            }
        }
        field.addTextChangedListener(object : android.text.TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: android.text.Editable?) {
                if (following) return
                typedAt = System.currentTimeMillis()
                main.removeCallbacks(push)
                main.postDelayed(push, 300)
            }
        })
        fun submit() {
            main.removeCallbacks(push)
            push.run()
            send(widget, "submit", typed(), pin)
            closeSheet()
        }
        field.setOnEditorActionListener { _, _, _ -> submit(); true }

        openSheet("Clavier de la Shield") { box ->
            box.addView(field, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(16) })
            val line = row().apply { gravity = Gravity.CENTER }
            line.addView(chip("Vider") { field.setText("") })
            line.addView(chip("Valider") { submit() }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { leftMargin = dp(12) })
            box.addView(line, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(14) })
        }
        keyboardOpen = widget.getString("id")
        sheetEntity = entity
        // suit ce qui est tapé à la télécommande, sans écraser une saisie en cours ici
        sheetUpdate = {
            val now = attributes()
            val text = now.optString("keyboard_text")
            if (now.optBoolean("keyboard_active") && !secret && System.currentTimeMillis() - typedAt > 1500 && text != field.text.toString()) {
                following = true
                field.setText(text)
                field.setSelection(field.text.length)
                following = false
                sent = text
            }
        }
        field.requestFocus()
        field.postDelayed({ getSystemService(android.view.inputmethod.InputMethodManager::class.java).showSoftInput(field, 0) }, 150)
    }

    /* ---------- gestes ---------- */
    override fun gesture(widget: JSONObject, gesture: String) {
        val config = widget.optJSONObject("${gesture}_action")
        if (config != null) {
            when (config.optString("action")) {
                "none" -> {}
                "navigate" -> dashboard?.let {
                    if (!it.has(config.optString("page"))) return toast("Cette page n'existe plus.")
                    closePopup()
                    it.show(config.optString("page"))
                }
                "popup" -> openPopup(config.optString("popup"))
                "more-info" -> moreInfo(widget, gesture)
                "keyboard" -> {
                    // la saisie part au nom de ce widget ; le serveur relit la Shield dans son action
                    val entity = config.optString("entity").ifEmpty { widget.optString("entity") }
                    if (!entity.startsWith("media_player.")) return toast("Choisis la Shield dans l'action de ce bouton.")
                    keyboard(JSONObject(widget.toString()).put("entity", entity).put("keyboard_gesture", gesture), false)
                }
                else -> send(widget, "gesture", JSONObject().put("gesture", gesture))
            }
            return
        }
        val type = widget.getString("type")
        if (gesture == "double_tap" && type in listOf("light", "strip") && !widget.has("target")) {
            (popupBoard ?: dashboard)?.toggleDrawer(widget)
            return
        }
        val child = JSONObject().apply { if (widget.has("target")) put("target", widget.getString("target")) }
        when {
            gesture == "tap" && type in listOf("light", "strip", "lightall", "toggle", "plug", "fan", "scene") -> send(widget, "toggle", child)
            gesture == "tap" && type == "allscenes" -> openScenes(widget)
            gesture == "tap" && type == "app" -> send(widget, "launch")
            gesture == "tap" && type == "source" -> send(widget, "select")
            gesture == "hold" && type in listOf("light", "strip", "lightall") -> openLight(widget)
            else -> moreInfo(widget, gesture)
        }
    }

    /* ---------- images et historiques demandés au serveur ---------- */
    private fun ask(key: String, request: JSONObject, answer: (JSONObject) -> Unit) {
        awaiting[key] = answer
        link.send(request)
    }

    private fun decode(message: JSONObject): Bitmap? {
        val data = message.optString("data").takeIf { !message.isNull("data") && it.isNotEmpty() } ?: return null
        val bytes = Base64.decode(data, Base64.DEFAULT)
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
    }

    private val decoder = java.util.concurrent.Executors.newSingleThreadExecutor()

    /** Décode hors du fil principal : une image de caméra toutes les 5 s ne doit pas saccader le défilement. */
    private fun decodeLater(message: JSONObject, done: (Bitmap) -> Unit) {
        decoder.execute {
            val bitmap = runCatching { decode(message) }.getOrNull() ?: return@execute
            main.post { done(bitmap) }
        }
    }

    /**
     * Images du profil : en mémoire, puis sur le disque de la tablette, puis seulement alors demandées au serveur.
     * Une image envoyée au panneau a pour identifiant l'empreinte de son contenu ; une image /local est gardée
     * sous l'empreinte annoncée par l'intégration. Le fichier gardé n'est donc jamais périmé.
     */
    private val imageDir by lazy { java.io.File(cacheDir, "images").apply { mkdirs() } }
    private val loading = HashMap<String, MutableList<(Bitmap) -> Unit>>()
    private val imageId = Regex("^[0-9a-f]{16}$")
    private var stamps = HashMap<String, String>()

    /** Empreintes des images /local ; vrai si l'une de celles déjà connues a changé. */
    private fun remember(files: JSONObject?): Boolean {
        val next = HashMap<String, String>()
        files?.keys()?.forEach { next[it] = files.getString(it) }
        val changed = stamps.any { (id, stamp) -> next[id] != stamp }
        stamps = next
        return changed
    }

    private fun digest(text: String) = java.security.MessageDigest.getInstance("SHA-256")
        .digest(text.toByteArray()).take(12).joinToString("") { "%02x".format(it) }

    /** Image ou SVG ; une icône /local trop grande est réduite à la lecture. */
    private fun bitmapOf(bytes: ByteArray, limit: Int): Bitmap? = runCatching {
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, size)
        val options = BitmapFactory.Options()
        while (limit > 0 && maxOf(size.outWidth, size.outHeight) / (options.inSampleSize.coerceAtLeast(1) * 2) >= limit) {
            options.inSampleSize = options.inSampleSize.coerceAtLeast(1) * 2
        }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
    }.getOrNull() ?: vector(bytes)

    private fun prune() {
        val files = imageDir.listFiles()?.sortedBy { it.lastModified() } ?: return
        var total = files.sumOf { it.length() }
        if (total <= 40L * 1024 * 1024) return
        for (file in files) {
            if (total <= 30L * 1024 * 1024) break
            total -= file.length()
            file.delete()
        }
    }

    /** Un SVG (icône /local/…) dessiné en image, 256 px sur son plus grand côté. */
    private fun vector(bytes: ByteArray): Bitmap? = runCatching {
        val svg = SVG.getFromInputStream(bytes.inputStream())
        val box = svg.documentViewBox ?: RectF(0f, 0f, svg.documentWidth, svg.documentHeight).also {
            if (it.width() > 0 && it.height() > 0) svg.setDocumentViewBox(0f, 0f, it.width(), it.height())
        }
        val ratio = if (box.width() > 0 && box.height() > 0) box.width() / box.height() else 1f
        val width = if (ratio >= 1f) 256 else (256 * ratio).toInt().coerceAtLeast(1)
        val height = if (ratio >= 1f) (256 / ratio).toInt().coerceAtLeast(1) else 256
        svg.setDocumentWidth("100%")
        svg.setDocumentHeight("100%")
        Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888).also { svg.renderToCanvas(Canvas(it)) }
    }.getOrNull()

    override fun image(id: String, done: (Bitmap) -> Unit) {
        val local = !imageId.matches(id)
        val stamp = if (local) stamps[id] else null
        val key = if (stamp != null) "$id@$stamp" else id
        images.get(key)?.let { return done(it) }
        loading[key]?.let { it.add(done); return }
        loading[key] = mutableListOf(done)
        // sans empreinte (intégration ancienne ou fichier absent), rien n'est gardé sur la tablette
        val file = when {
            !local -> java.io.File(imageDir, "$id.jpg")
            stamp != null -> java.io.File(imageDir, "${digest(key)}.img")
            else -> null
        }
        val limit = if (local) 512 else 0
        fun finish(bitmap: Bitmap?) {
            if (bitmap != null) images.put(key, bitmap)
            val waiting = loading.remove(key) ?: return
            if (bitmap != null) waiting.forEach { it(bitmap) }
        }
        fun fromServer() {
            ask("image:$id", JSONObject().put("type", "image").put("id", id)) { message ->
                decoder.execute {
                    val data = message.optString("data").takeIf { !message.isNull("data") && it.isNotEmpty() }
                    val bytes = data?.let { runCatching { Base64.decode(it, Base64.DEFAULT) }.getOrNull() }
                    val bitmap = bytes?.let { bitmapOf(it, limit) }
                    if (bitmap != null && bytes != null && file != null) runCatching { file.writeBytes(bytes); prune() }
                    main.post { finish(bitmap) }
                }
            }
        }
        decoder.execute {
            val kept = file?.takeIf { it.exists() }?.let { runCatching { bitmapOf(it.readBytes(), limit) }.getOrNull() }
            if (kept != null) file?.setLastModified(System.currentTimeMillis())
            main.post { if (kept != null) finish(kept) else fromServer() }
        }
    }

    override fun picture(widget: JSONObject, entity: String, done: (Bitmap) -> Unit) {
        val request = JSONObject().put("type", "picture").put("widget", widget.getString("id"))
        if (widget.has("more")) request.put("more", widget.getString("more"))
        ask("picture:${widget.getString("id")}:$entity", request) { decodeLater(it, done) }
    }

    override fun history(widget: JSONObject, entity: String, done: (List<Float>) -> Unit) {
        val request = JSONObject().put("type", "history").put("widget", widget.getString("id")).put("entity", entity)
        if (widget.has("more")) request.put("more", widget.getString("more"))
        ask("history:${widget.getString("id")}:$entity", request) { message ->
            val values = message.optJSONArray("values") ?: return@ask
            done((0 until values.length()).map { values.getDouble(it).toFloat() })
        }
    }

    override fun feed(widget: JSONObject, done: (List<JSONObject>) -> Unit) {
        val id = widget.getString("id")
        ask("feed:$id", JSONObject().put("type", "feed").put("widget", id)) { message ->
            val items = message.optJSONArray("items") ?: return@ask
            done((0 until items.length()).map { items.getJSONObject(it) })
        }
    }

    override fun feedRaw(widget: JSONObject, args: JSONObject?, done: (JSONObject) -> Unit) {
        val id = widget.getString("id")
        val request = JSONObject().put("type", "feed").put("widget", id)
        args?.let { request.put("args", it) }
        ask("feed:$id", request, done)
    }

    override fun code(done: (String) -> Unit) = askPin(1, "Code de l'alarme", done)

    /* ---------- réglage en direct ---------- */
    private var flying = 0
    private var flyingSince = 0L
    private var waiting: Triple<JSONObject, String, JSONObject>? = null
    private var lastLive = ""
    private val pump = Runnable { pump() }

    override fun live(widget: JSONObject, action: String, data: JSONObject, released: Boolean) {
        if (widget.optString("perm", "cmd") != "cmd") {
            // lecture seule ou code PIN : rien pendant le geste, une seule demande au relâchement
            if (released) send(widget, action, data)
            return
        }
        waiting = Triple(widget, action, data)
        pump()
    }

    /** Une commande à la fois, au plus toutes les 150 ms ; seule la dernière valeur compte. */
    private fun pump() {
        main.removeCallbacks(pump)
        val (widget, action, data) = waiting ?: return
        val elapsed = SystemClock.uptimeMillis() - flyingSince
        if ((flying != 0 && elapsed < 2000) || elapsed < 150) {
            main.postDelayed(pump, if (elapsed < 150) 150 - elapsed else 2000 - elapsed)
            return
        }
        waiting = null
        val key = widget.getString("id") + action + data
        if (key == lastLive && elapsed < 1000) return
        lastLive = key
        send(widget, action, data)
        flying = rid
        flyingSince = SystemClock.uptimeMillis()
    }

    private fun result(message: JSONObject) {
        if (message.optInt("rid") == flying) {
            flying = 0
            pump()
        }
        val asked = pending.remove(message.optInt("rid")) ?: return
        if (message.optBoolean("ok")) return
        val (widget, call) = asked
        when (val error = message.optString("error")) {
            "pin_required" -> askPin { send(widget, call.first, call.second, it) }
            "bad_pin" -> toast("Code incorrect.")
            "locked" -> toast("Trop d'essais : réessaie dans une minute.")
            "no_pin_set" -> toast("Définis d'abord un code PIN dans le panneau Dash.")
            "forbidden" -> toast("Action non autorisée.")
            "unavailable" -> toast("Appareil indisponible.")
            else -> toast("Échec de la commande ($error).")
        }
        dashboard?.update(widget.optString("entity"))
        popupBoard?.update(widget.optString("entity"))
    }

    internal fun toast(text: String) = Toast.makeText(this, text, Toast.LENGTH_SHORT).show()

    /* ---------- popups ---------- */
    override fun popup(id: String) = openPopup(id)

    private fun openPopup(id: String, triggered: Boolean = false) {
        val spec = dashboard?.popup(id) ?: return toast("Ce popup n'existe plus.")
        closePopup() // un popup en remplace un autre
        val board = Dashboard(this, dashboard!!.profile, states, this)
        val view = board.popupView(spec) { closePopup() }
        popupBoard = board
        popupView = view
        popupId = id
        popupName = spec.optString("name")
        popupTimeout = spec.optInt("timeout", 30)
        popupTriggered = triggered
        content.addView(view, MATCH_PARENT, MATCH_PARENT)
        armPopup()
        report()
    }

    private fun closePopup() {
        val view = popupView ?: return
        main.removeCallbacks(popupExpiry)
        popupBoard?.stop()
        content.removeView(view)
        popupBoard = null
        popupView = null
        popupName = ""
        report()
    }

    /** Chaque toucher repousse la fermeture automatique. */
    private fun armPopup() {
        main.removeCallbacks(popupExpiry)
        if (popupView != null && popupTimeout > 0) main.postDelayed(popupExpiry, popupTimeout * 1000L)
    }

    /** Une entité surveillée change : on ouvre son popup, ou on le referme quand elle revient. */
    private fun trigger(entity: String, before: String?, now: String?) {
        if (before == now) return
        dashboard?.triggeredBy(entity)?.forEach { spec ->
            val id = spec.getString("id")
            val wanted = spec.getJSONObject("trigger").optString("state").ifEmpty { "on" }
            if (now == wanted) {
                if (spec.optBoolean("wake", true)) screen(true)
                openPopup(id, true)
            } else if (before == wanted && popupView != null && popupId == id && popupTriggered) closePopup()
        }
    }

    /* ---------- feuilles qui montent du bas ---------- */
    internal fun openSheet(title: String, build: (LinearLayout) -> Unit) {
        closeSheet()
        val shade = FrameLayout(this).apply { setBackgroundColor(0xAA000000.toInt()); setOnClickListener { closeSheet() } }
        val box = column().apply {
            background = round(0xFF121016.toInt(), dp(34).toFloat())
            setPadding(dp(if (resources.displayMetrics.widthPixels < dp(420)) 14 else 20), dp(18), dp(if (resources.displayMetrics.widthPixels < dp(420)) 14 else 20), dp(22))
            isClickable = true
        }
        val head = row()
        head.addView(text(title, 16, bold = true).apply { gravity = Gravity.CENTER; background = round(0x12FFFFFF, dp(99).toFloat()); setPadding(dp(12), dp(12), dp(12), dp(12)) },
            LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        head.addView(Mdi.view(this, "close", 22).apply { background = round(0x12FFFFFF, dp(99).toFloat()); setOnClickListener { closeSheet() } },
            LinearLayout.LayoutParams(dp(44), dp(44)).apply { leftMargin = dp(10) })
        box.addView(head)
        build(box)
        val scroll = object : ScrollView(this) {
            override fun onMeasure(widthSpec: Int, heightSpec: Int) =
                super.onMeasure(widthSpec, MeasureSpec.makeMeasureSpec(MeasureSpec.getSize(heightSpec) * 96 / 100, MeasureSpec.AT_MOST))
        }
        scroll.isVerticalScrollBarEnabled = false
        scroll.addView(box)
        shade.addView(scroll, FrameLayout.LayoutParams(minOf(dp(520), resources.displayMetrics.widthPixels), WRAP_CONTENT, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL))
        sheet = shade
        root.addView(shade, root.indexOfChild(notifications), FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
    }

    internal fun closeSheet() {
        if (keyboardOpen.isNotEmpty()) {
            keyboardOpen = ""
            sheet?.windowToken?.let { getSystemService(android.view.inputmethod.InputMethodManager::class.java).hideSoftInputFromWindow(it, 0) }
        }
        sheet?.let { root.removeView(it) }
        sheet = null
        sheetUpdate = null
        sheetEntity = ""
        sheetAlso = emptySet()
    }

    private fun askPin(minimum: Int = 4, title: String = "Code PIN", done: (String) -> Unit) {
        var typed = ""
        openSheet(title) { box ->
            val dots = text("····", 30).apply { gravity = Gravity.CENTER; letterSpacing = .3f }
            box.addView(dots, MATCH_PARENT, dp(56))
            listOf(listOf("1", "2", "3"), listOf("4", "5", "6"), listOf("7", "8", "9"), listOf("⌫", "0", "OK")).forEach { keys ->
                val line = row().apply { gravity = Gravity.CENTER }
                keys.forEach { key ->
                    line.addView(chip(key) {
                        when (key) {
                            "⌫" -> typed = typed.dropLast(1)
                            "OK" -> if (typed.length >= minimum) { closeSheet(); done(typed) }
                            else -> if (typed.length < 8) typed += key
                        }
                        dots.text = if (typed.isEmpty()) "····" else "●".repeat(typed.length)
                    }, LinearLayout.LayoutParams(dp(96), dp(54)).apply { setMargins(dp(5), dp(5), dp(5), dp(5)) })
                }
                box.addView(line)
            }
        }
    }

    /* ---------- écran, message, menu ---------- */
    private fun screen(on: Boolean) {
        if (on) {
            lastTouch = System.currentTimeMillis()
            dark = false
            black.visibility = View.GONE
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            if (!device.interactive) device.wake()
        } else {
            closeSheet()
            closePopup()
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            if (!device.lock()) {
                // sans droit d'administrateur : voile noir et rétroéclairage au minimum
                dark = true
                black.visibility = View.VISIBLE
                window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }
        applyBrightness()
        main.postDelayed({ report() }, 500)
    }

    private fun applyBrightness() {
        val value = when {
            dark -> 0.01f
            device.brightness >= 0 -> device.brightness / 100f
            else -> WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
        }
        window.attributes = window.attributes.apply { screenBrightness = value }
    }

    private fun showMessage(title: String, text: String) {
        notice?.let { root.removeView(it) }
        val box = column().apply {
            background = round(0xFF1D1A24.toInt(), dp(26).toFloat(), dp(1), 0x22FFFFFF)
            setPadding(dp(22), dp(16), dp(22), dp(16))
        }
        box.addView(text(title.ifEmpty { "Home Assistant" }, 14, 0xFF29B6F6.toInt(), true))
        box.addView(text(text, 18).apply { maxLines = 8 })
        box.setOnClickListener { root.removeView(box) }
        notice = box
        root.addView(box, FrameLayout.LayoutParams(dp(560), WRAP_CONTENT, Gravity.TOP or Gravity.CENTER_HORIZONTAL).apply { topMargin = dp(18) })
        main.postDelayed({ root.removeView(box) }, 15_000)
    }

    private fun notify(data: JSONObject) {
        val color = parseColor(data.optString("color"), 0xFF29B6F6.toInt())
        val box = row().apply {
            background = round(0xF71D1A24.toInt(), dp(26).toFloat(), dp(1), alpha(color, 120))
            setPadding(dp(14), dp(12), dp(18), dp(12))
        }
        Mdi.shape(data.optString("icon"), data.optJSONObject("shape"))
        val icon = Mdi.view(this, data.optString("icon").ifEmpty { "bell" }, 26, color)
        icon.background = round(alpha(color, 66), dp(99).toFloat())
        box.addView(icon, LinearLayout.LayoutParams(dp(48), dp(48)))
        val texts = column()
        texts.addView(text(data.optString("primary"), 17, bold = true).apply { maxLines = 2 })
        val second = data.optString("secondary")
        if (second.isNotEmpty()) texts.addView(text(second, 14, 0xCCFFFFFF.toInt()).apply { maxLines = 4 })
        box.addView(texts, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = dp(14) })
        box.setOnClickListener { notifications.removeView(box) }
        while (notifications.childCount >= 4) notifications.removeViewAt(0)
        notifications.addView(box, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { bottomMargin = dp(8) })
        val duration = data.optInt("duration", 10)
        if (duration > 0) main.postDelayed({ notifications.removeView(box) }, duration * 1000L)
    }

    private fun menu() {
        openSheet("Tablette") { box ->
            fun item(label: String, action: () -> Unit) =
                box.addView(chip(label) { closeSheet(); action() }, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(8) })
            if (!device.canLock) item("Autoriser l'extinction de l'écran") {
                startActivity(Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
                    .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, device.admin)
                    .putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, "Permet à Home Assistant d'éteindre l'écran."))
            }
            if (!getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName)) item("Ne pas mettre Dash en sommeil") {
                startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")))
            }
            item("Comportement de Dash") {
                openSheet("Comportement") { rows -> behaviorRows(rows) }
            }
            if (behavior.launcher) item("Choisir Dash comme écran d'accueil") { startActivity(Intent(Settings.ACTION_HOME_SETTINGS)) }
            item("Réglages Android") { startActivity(Intent(Settings.ACTION_SETTINGS)) }
            item("Oublier l'appairage") { forget() }
        }
    }

    /* ---------- remontée des capteurs ---------- */
    private fun report() {
        if (link.status != Link.Status.ONLINE || !behavior.remote) return
        val (level, charging, temperature) = device.battery()
        val data = JSONObject()
            .put("battery", level)
            .put("battery_temperature", temperature)
            .put("charging", charging)
            .put("screen", device.interactive && !dark)
            .put("brightness", device.currentBrightness())
            .put("volume_media", device.volume(AudioManager.STREAM_MUSIC))
            .put("volume_notification", device.volume(AudioManager.STREAM_NOTIFICATION))
            .put("last_interaction", lastTouch / 10_000 * 10)
            .put("app_version", BuildConfig.VERSION_NAME)
            .put("admin", device.canLock)
            .put("screen_size", resources.displayMetrics.run { "${(widthPixels / density).roundToInt()}x${(heightPixels / density).roundToInt()}" })
        dashboard?.let { data.put("page", it.pageName).put("popup", popupName) }
        val text = data.toString()
        if (text != sent) {
            sent = text
            link.send(JSONObject().put("type", "telemetry").put("data", data))
        }
    }

    private var sent = ""
}
