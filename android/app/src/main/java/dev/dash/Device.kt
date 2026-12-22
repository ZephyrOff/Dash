package dev.dash

import android.annotation.SuppressLint
import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioManager
import android.media.RingtoneManager
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.speech.tts.TextToSpeech
import java.util.Locale
import kotlin.math.roundToInt

class App : Application() {
    lateinit var link: Link
        private set
    lateinit var device: Device
        private set
    lateinit var behavior: Behavior
        private set

    override fun onCreate() {
        super.onCreate()
        link = Link(this)
        device = Device(this)
        behavior = Behavior(this)
        if (behavior.chosen) behavior.applyLauncher()
    }
}

class AdminReceiver : DeviceAdminReceiver()

/** Ce que l'app a le droit de faire sur la tablette, choisi au premier démarrage puis dans le menu. */
class Behavior(private val context: Context) {
    private val prefs = context.getSharedPreferences("behavior", Context.MODE_PRIVATE)

    /** Faux tant que l'utilisateur n'a pas validé l'écran de choix. */
    val chosen get() = prefs.getBoolean("chosen", false)
    /** Dash peut être choisi comme écran d'accueil. */
    var launcher: Boolean
        get() = prefs.getBoolean("launcher", true)
        set(value) { prefs.edit().putBoolean("launcher", value).apply(); applyLauncher() }
    /** La tablette remonte ses capteurs dans Home Assistant et accepte ses commandes. */
    var remote: Boolean
        get() = prefs.getBoolean("remote", true)
        set(value) = prefs.edit().putBoolean("remote", value).apply()
    /** Un service garde la connexion quand l'app n'est plus à l'écran. */
    var background: Boolean
        get() = prefs.getBoolean("background", true)
        set(value) = prefs.edit().putBoolean("background", value).apply()

    fun confirm() = prefs.edit().putBoolean("chosen", true).apply()

    fun applyLauncher() {
        context.packageManager.setComponentEnabledSetting(
            ComponentName(context, "dev.dash.HomeAlias"),
            if (launcher) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP,
        )
    }
}

/** Le matériel de la tablette : ce qu'on lit et ce qu'on commande. */
class Device(private val context: Context) {
    private val prefs = context.getSharedPreferences("device", Context.MODE_PRIVATE)
    private val audio = context.getSystemService(AudioManager::class.java)
    private val power = context.getSystemService(PowerManager::class.java)
    private val policy = context.getSystemService(DevicePolicyManager::class.java)
    private val main = Handler(Looper.getMainLooper())
    private var speech: TextToSpeech? = null

    val admin = ComponentName(context, AdminReceiver::class.java)
    val canLock get() = policy.isAdminActive(admin)
    val interactive get() = power.isInteractive

    /** -1 tant que personne n'a réglé la luminosité : on laisse celle d'Android. */
    var brightness: Int
        get() = prefs.getInt("brightness", -1)
        set(value) = prefs.edit().putInt("brightness", value.coerceIn(1, 100)).apply()

    fun currentBrightness(): Int = if (brightness >= 0) brightness else
        (Settings.System.getInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS, 128) * 100 / 255).coerceIn(0, 100)

    fun volume(stream: Int): Int = (audio.getStreamVolume(stream) * 100f / audio.getStreamMaxVolume(stream)).roundToInt()

    fun setVolume(stream: Int, percent: Int) {
        try {
            audio.setStreamVolume(stream, (percent.coerceIn(0, 100) * audio.getStreamMaxVolume(stream) / 100f).roundToInt(), AudioManager.FLAG_SHOW_UI)
        } catch (e: SecurityException) {
            // « Ne pas déranger » actif : Android refuse le réglage
        }
    }

    fun battery(): Triple<Int, Boolean, Double> {
        val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) ?: 0
        val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val plugged = (intent?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0
        val temperature = (intent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0) / 10.0
        return Triple(level * 100 / scale, plugged, temperature)
    }

    @Suppress("DEPRECATION")
    @SuppressLint("WakelockTimeout")
    fun wake() {
        power.newWakeLock(
            PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP or PowerManager.ON_AFTER_RELEASE,
            "dash:wake"
        ).acquire(3000)
    }

    fun lock(): Boolean {
        if (!canLock) return false
        policy.lockNow()
        return true
    }

    fun ring() {
        val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION) ?: return
        val tone = RingtoneManager.getRingtone(context, uri) ?: return
        tone.isLooping = true
        tone.play()
        main.postDelayed({ tone.stop() }, 4000)
    }

    fun say(text: String) {
        val ready = speech
        if (ready != null) {
            ready.speak(text, TextToSpeech.QUEUE_FLUSH, null, "dash")
            return
        }
        speech = TextToSpeech(context) { status ->
            if (status == TextToSpeech.SUCCESS) {
                speech?.language = Locale.getDefault()
                speech?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "dash")
            } else speech = null
        }
    }
}

/** Garde le processus et la connexion en vie quand l'écran est éteint. */
class LinkService : Service() {
    private var cpu: PowerManager.WakeLock? = null
    private var wifi: WifiManager.WifiLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    @SuppressLint("WakelockTimeout")
    override fun onCreate() {
        super.onCreate()
        getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel("link", "Connexion", NotificationManager.IMPORTANCE_MIN))
        val notification = Notification.Builder(this, "link")
            .setSmallIcon(R.drawable.ic_stat).setContentTitle("Dash").setContentText("Connectée à Home Assistant").build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(1, notification)
        cpu = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "dash:link").apply { acquire() }
        @Suppress("DEPRECATION")
        wifi = getSystemService(WifiManager::class.java).createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "dash:link").apply { acquire() }
        (application as App).link.start()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int) = START_STICKY

    override fun onDestroy() {
        cpu?.release()
        wifi?.release()
        super.onDestroy()
    }
}
