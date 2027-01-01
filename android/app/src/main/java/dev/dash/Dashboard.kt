package dev.dash

import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.app.Activity
import android.content.Context
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.view.ContextThemeWrapper
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.animation.LinearInterpolator
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

fun JSONArray.objects() = (0 until length()).map { getJSONObject(it) }
fun JSONObject.strings(key: String): List<String> = optJSONArray(key)?.let { a -> (0 until a.length()).map { a.getString(it) } } ?: emptyList()
fun parseColor(text: String, fallback: Int) = runCatching { Color.parseColor(text) }.getOrDefault(fallback)

/** État d'une entité tel que l'envoie l'intégration. */
class State(json: JSONObject?) {
    val state: String = json?.optString("s") ?: "unavailable"
    val since: Long = json?.optLong("c") ?: 0
    val attrs: JSONObject = json?.optJSONObject("a") ?: JSONObject()
    val available get() = state != "unavailable" && state != "unknown"
    val on get() = state == "on"
    fun text(key: String): String = if (attrs.isNull(key)) "" else attrs.optString(key)
    fun number(key: String): Double? = if (attrs.has(key)) attrs.optDouble(key).takeUnless { it.isNaN() } else null
    fun list(key: String): List<String> = attrs.strings(key)
    val name get() = text("friendly_name")
    val brightness get() = if (on) ((number("brightness") ?: 255.0) / 2.55).roundToInt() else 0
    val rgb: Int
        get() = attrs.optJSONArray("rgb_color")?.let { Color.rgb(it.getInt(0), it.getInt(1), it.getInt(2)) }
            ?: Color.rgb(255, 193, 7)
    val dimmable get() = list("supported_color_modes").any { it != "onoff" }
    val hasColor get() = list("supported_color_modes").any { it in listOf("hs", "rgb", "xy", "rgbw", "rgbww") }
    val hasTemperature get() = "color_temp" in list("supported_color_modes")
}

fun formatNumber(value: Double): String =
    if (value == value.roundToInt().toDouble()) "${value.roundToInt()}" else "%.1f".format(value)

/** Couleurs choisies par élément ; null : la couleur habituelle du widget. */
data class Skin(
    val slider: Int? = null, val track: Int? = null, val button: Int? = null, val buttonText: Int? = null,
    val active: Int? = null, val icon: Int? = null, val iconBg: Int? = null, val iconIdle: Int? = null,
) {
    /** Les réglages de `json` par-dessus ceux-ci. */
    fun with(json: JSONObject): Skin {
        fun pick(key: String, other: Int?) = json.optString(key).takeIf { it.isNotEmpty() }?.let { parseColor(it, 0) } ?: other
        return Skin(
            pick("slider_color", slider), pick("track_color", track), pick("button_color", button), pick("button_text_color", buttonText),
            pick("active_color", active), pick("icon_color", icon), pick("icon_bg", iconBg), pick("icon_idle_color", iconIdle),
        )
    }
}

/** Ce que le dashboard demande à l'application. */
interface Actions {
    fun send(widget: JSONObject, action: String, data: JSONObject = JSONObject())
    /** Appui, double appui ou appui long sur un widget : l'application choisit quoi faire. */
    fun gesture(widget: JSONObject, gesture: String)
    /** Réglage d'une lumière pendant le geste : action "on" avec une valeur, ou "off". */
    fun live(widget: JSONObject, action: String, data: JSONObject = JSONObject(), released: Boolean = false)
    fun popup(id: String)
    /** Clavier de la Shield (SRC) ; `auto` quand c'est la TV qui a ouvert un champ de saisie. */
    fun keyboard(widget: JSONObject, auto: Boolean = false)
    /** Le champ de la TV s'est fermé : le clavier ouvert tout seul se referme. */
    fun keyboardClose(widget: JSONObject)
    fun image(id: String, done: (Bitmap) -> Unit)
    fun picture(widget: JSONObject, entity: String, done: (Bitmap) -> Unit)
    fun history(widget: JSONObject, entity: String, done: (List<Float>) -> Unit)
    /** Agenda ou prévisions météo du widget, demandés au serveur. */
    fun feed(widget: JSONObject, done: (List<JSONObject>) -> Unit)
    /** Réponse brute du serveur à une demande de flux, avec des arguments facultatifs. */
    fun feedRaw(widget: JSONObject, args: JSONObject?, done: (JSONObject) -> Unit)
    /** Code d'une alarme, saisi sur la tablette puis transmis au serveur. */
    fun code(done: (String) -> Unit)
}

/** Vrai si ce geste fait quelque chose sur ce widget (mêmes règles que le panneau). */
fun hasGesture(widget: JSONObject, gesture: String): Boolean {
    widget.optJSONObject("${gesture}_action")?.let { return it.optString("action") != "none" }
    val type = widget.getString("type")
    // une lumière avec des membres : le double appui ouvre leur volet
    if (gesture == "double_tap" && type in listOf("light", "strip") && !widget.has("target")) return (widget.optJSONArray("members")?.length() ?: 0) > 0
    // un bouton sans entité ne fait que les actions qu'on lui donne
    val free = type == "toggle" && widget.optString("entity").isEmpty()
    val toggles = !free && type in listOf("light", "strip", "lightall", "toggle", "plug", "fan")
    val info = type in listOf("sensor", "camera", "cover", "climate", "media", "vacuum") || (type == "pill" && widget.has("entity"))
    return when (gesture) {
        "tap" -> toggles || info || type in listOf("scene", "allscenes", "app", "source")
        "hold" -> toggles || info || type == "scene"
        else -> false
    }
}

/** Marque une vue dont la couleur a été choisie : le thème ne la remplace pas. */
const val KEEP = "keep"

class Dashboard(
    val activity: Activity,
    val profile: JSONObject,
    private val states: MutableMap<String, JSONObject?>,
    val actions: Actions,
) {
    val style = profile.optJSONObject("style") ?: JSONObject()
    val accent = parseColor(style.optString("accent"), 0xFF2196F3.toInt())
    /* thème en cours : celui du dashboard, remplacé le temps de construire un widget qui a le sien */
    private val opacity = style.optInt("card", 45)
    private fun surfaceColor(hex: String, percent: Int) = alpha(parseColor(hex, Color.rgb(14, 8, 22)), percent * 255 / 100)
    var cardColor = surfaceColor(style.optString("card_color"), opacity)
        private set
    var ink = parseColor(style.optString("text_color"), Color.WHITE)
        private set
    var border = parseColor(style.optString("border_color"), 0)
        private set
    /** Vrai si le fond des cartes a été choisi (et plus seulement celui par défaut). */
    var customCard = style.optString("card_color").isNotEmpty()
        private set
    var ownCard = false
        private set
    /** Côté où le fond des cartes s'applique : all, left ou right. */
    var cardSide = style.optString("card_side", "all")
        private set
    var skin = Skin().with(style)
        private set
    /** Éléments (icône, textes) de la carte en construction, pour l'éditeur de carte. */
    var parts = ArrayList<Pair<String, TextView>>()
        private set
    var buttonLook: JSONObject? = null
        private set

    /** Contexte à la « taille du contenu » du profil : tous les dp du dashboard suivent. */
    private fun sized(factor: Float): Context = ContextThemeWrapper(activity, activity.theme).apply {
        applyOverrideConfiguration(Configuration().apply {
            densityDpi = (activity.resources.configuration.densityDpi * style.optInt("size", 100) / 100 * factor).roundToInt()
        })
    }
    private val plain = sized(1f)
    /* téléphone : la densité qui donne à l'écran la largeur (en dp) de la tablette de référence */
    private val reduced by lazy {
        val metrics = activity.resources.displayMetrics
        sized(minOf(1f, metrics.widthPixels / metrics.density / style.optInt("ref_width", 800)))
    }
    /** Celui de la page affichée : réduit quand le téléphone montre la version verticale. */
    var context: Context = plain
        private set
    var radius = context.dp(style.optInt("radius", 20)).toFloat()
        private set

    /** Construit sous le thème propre à un widget, puis rétablit le précédent. */
    fun <T> themed(widget: JSONObject, block: () -> T): T {
        val before = listOf(cardColor, ink, border)
        val corner = radius
        val flags = customCard to ownCard
        val side = cardSide
        cardSide = widget.optString("card_side").ifEmpty { style.optString("card_side", "all") }
        val colors = skin
        skin = skin.with(widget)
        ownCard = widget.optString("card_color").isNotEmpty() || widget.has("card_opacity")
        if (ownCard) {
            customCard = true
            cardColor = surfaceColor(widget.optString("card_color").ifEmpty { style.optString("card_color") }, widget.optInt("card_opacity", opacity))
        }
        if (widget.getString("type") != "banner") ink = parseColor(widget.optString("text_color"), ink)
        border = parseColor(widget.optString("border_color"), border)
        if (widget.has("radius")) radius = context.dp(widget.optInt("radius")).toFloat()
        try {
            return block()
        } finally {
            cardColor = before[0]; ink = before[1]; border = before[2]; radius = corner
            customCard = flags.first; ownCard = flags.second
            cardSide = side
            skin = colors
        }
    }

    fun surface(color: Int, corner: Float) = round(color, corner, if (border != 0) context.dp(1) else 0, border)

    /** Fond d'une carte : tient compte du côté choisi pour l'opacité. */
    fun cardSurface(color: Int, corner: Float): android.graphics.drawable.Drawable =
        if (cardSide == "all") surface(color, corner) else CardShape(color, corner, border = border, side = cardSide)

    /** Remplace le blanc par défaut des textes et icônes par la couleur du thème. */
    fun tint(view: View) {
        if (ink == Color.WHITE) return
        if (view is TextView && view.tag != KEEP) {
            if (view.currentTextColor == Color.WHITE) { view.setTextColor(ink); view.tag = ink }
            else if (view.currentTextColor == 0xCCFFFFFF.toInt()) view.setTextColor(alpha(ink, 204))
        }
        if (view is ViewGroup) for (i in 0 until view.childCount) tint(view.getChildAt(i))
    }

    fun toggleDrawer(widget: JSONObject) {
        if (!expanded.remove(widget.getString("id"))) expanded.add(widget.getString("id"))
        update(widget.optString("entity"))
    }

    val main = Handler(Looper.getMainLooper())
    private val updaters = HashMap<String, MutableList<() -> Unit>>()
    /** Tâches répétées de la page affichée (horloge, caméras). */
    private val timers = ArrayList<Runnable>()
    private val pages = profile.getJSONArray("pages").objects()
    var pageId: String = pages.first().getString("id")
        private set
    val pageName get() = pages.first { it.getString("id") == pageId }.optString("name")
    var onPage: () -> Unit = {}
    /** Listes de groupes dépliées, conservées d'un redessin à l'autre. */
    val expanded = HashSet<String>()

    val view = FrameLayout(context).apply {
        val name = style.optString("bg", "aubergine")
        background = if (name == "custom") {
            val top = parseColor(style.optString("bg_color"), 0xFF1B1030.toInt())
            GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(top, parseColor(style.optString("bg_color2"), top)))
        } else Backdrop(name, style = style)
        val image = style.optString("image")
        if (name == "image" && image.isNotEmpty()) actions.image(image) { background = Backdrop(name, it) }
    }

    fun state(entity: String) = State(states[entity])

    /** Upstreams d'Atom : les entités qui portent l'attribut atom_role = upstream. */
    fun upstreams(): List<Pair<String, State>> =
        states.entries.filter { it.value?.optJSONObject("a")?.optString("atom_role") == "upstream" }.map { it.key to State(it.value) }

    /** Clients d'Atom dont l'accès Internet est coupé. */
    fun cutClients(): Int = states.entries.count { it.key.startsWith("switch.atom_internet_") && it.value?.optString("s") == "off" }

    fun show(id: String) {
        val page = pages.firstOrNull { it.getString("id") == id } ?: pages.first()
        pageId = page.getString("id")
        stop()
        context = if (shrunk(page)) reduced else plain
        radius = context.dp(style.optInt("radius", 20)).toFloat()
        view.removeAllViews()
        view.addView(build(page), MATCH_PARENT, MATCH_PARENT)
        navigation()
        onPage()
    }

    fun has(id: String) = pages.any { it.getString("id") == id }

    private fun columns(found: View = view, into: MutableList<ScrollView> = ArrayList()): List<ScrollView> {
        if (found is ScrollView) into.add(found)
        else if (found is ViewGroup) for (i in 0 until found.childCount) columns(found.getChildAt(i), into)
        return into
    }

    /** Défilement de chaque colonne de la page affichée. */
    fun scrolls() = columns().map { it.scrollY }

    fun restore(places: List<Int>) {
        view.post { columns().zip(places).forEach { (column, y) -> column.scrollTo(0, y) } }
    }

    init { Mdi.register(profile.optJSONObject("icons")) }

    /** De quoi défaire ce qu'une vue a branché, pour pouvoir la redessiner seule. */
    private val scopes = ArrayList<MutableList<() -> Unit>>()

    fun stop() {
        timers.forEach { main.removeCallbacks(it) }
        timers.clear()
        updaters.clear()
    }

    fun update(entityId: String) {
        updaters[entityId]?.toList()?.forEach { it() }
    }

    /** Exécute `update` maintenant puis à chaque changement de l'une des entités. */
    fun watch(entities: List<String>, update: () -> Unit) {
        // les mises à jour arrivent après la construction : on y rétablit les couleurs du widget
        val colors = skin
        val text = ink
        val buttons = buttonLook
        val run = {
            val before = skin to ink
            skin = colors; ink = text
            val kept = buttonLook
            buttonLook = buttons
            try {
                update()
            } finally {
                buttonLook = kept
                skin = before.first; ink = before.second
            }
        }
        val keys = entities.filter { it.isNotEmpty() } + listOfNotNull(building?.let { "tpl:$it" })
        keys.toSet().forEach { key ->
            updaters.getOrPut(key) { mutableListOf() }.add(run)
            scopes.forEach { it.add { updaters[key]?.remove(run) } }
        }
        run()
    }

    /** Widget en cours de construction : ses textes à modèle pourront changer. */
    private var building: String? = null

    private val popups get() = profile.optJSONArray("popups")?.objects() ?: emptyList()
    fun popup(id: String) = popups.firstOrNull { it.getString("id") == id }
    fun triggeredBy(entity: String) = popups.filter { it.optJSONObject("trigger")?.optString("entity") == entity }

    /** Nouveau résultat d'un modèle, envoyé par Home Assistant. */
    fun template(id: String, field: String, value: String) {
        (pages + popups).flatMap { page -> page.getJSONArray("cols").let { cols -> (0 until cols.length()).flatMap { cols.getJSONArray(it).objects() } } }
            .flatMap { listOf(it) + (it.optJSONArray("items")?.objects() ?: emptyList()) }
            .firstOrNull { it.getString("id") == id }?.put(field, value)
        update("tpl:$id")
    }

    /** Page flottante : voile, puis un panneau avec ses propres colonnes. */
    fun popupView(popup: JSONObject, close: () -> Unit): View {
        val position = popup.optString("position", "bottom")
        // fenêtre libre : taille et place en pourcentage de l'écran, calculées à la mesure
        val metrics = activity.resources.displayMetrics
        val rect = Grid.popupRect(popup, format(), minOf(1f, refRatio * metrics.widthPixels / metrics.heightPixels))
        var window: View? = null
        val overlay = object : FrameLayout(context) {
            override fun onMeasure(widthSpec: Int, heightSpec: Int) {
                val view = window
                if (rect != null && view != null) {
                    val width = MeasureSpec.getSize(widthSpec)
                    val height = MeasureSpec.getSize(heightSpec)
                    (view.layoutParams as FrameLayout.LayoutParams).apply {
                        this.width = (width * rect[2] / 100).toInt()
                        this.height = (height * rect[3] / 100).toInt()
                        leftMargin = (width * rect[0] / 100).toInt()
                        topMargin = (height * rect[1] / 100).toInt()
                    }
                }
                super.onMeasure(widthSpec, heightSpec)
            }
        }
        val veil = popup.optInt("veil", if (popup.optBoolean("dim", true)) 60 else 0)
        if (veil > 0) overlay.setBackgroundColor(Color.argb(veil * 255 / 100, 0, 0, 0))
        overlay.setOnClickListener { close() }

        val tall = rect != null || position == "right" || position == "full"
        val box = object : LinearLayout(context) {
            override fun onMeasure(widthSpec: Int, heightSpec: Int) = super.onMeasure(
                widthSpec,
                if (tall) heightSpec else MeasureSpec.makeMeasureSpec(MeasureSpec.getSize(heightSpec) * 90 / 100, MeasureSpec.AT_MOST),
            )
        }
        box.orientation = LinearLayout.VERTICAL
        box.isClickable = true
        val pad = context.dp(if (popup.has("padding")) popup.optInt("padding") else if (activity.resources.displayMetrics.widthPixels < context.dp(420)) 12 else 16)
        box.setPadding(pad, pad, pad, pad)
        val tone = mapOf("custom" to "bg_color", "halo" to "halo_base")[style.optString("bg")]?.let { style.optString(it) }.orEmpty()
        val own = popup.optString("bg").ifEmpty { tone }
        val fill = alpha(parseColor(own, 0xFF181224.toInt()), popup.optInt("bg_opacity", 95) * 255 / 100)
        val corner = if (popup.has("radius")) context.dp(popup.optInt("radius")).toFloat()
            else if (rect == null && position == "full") 0f else context.dp(28).toFloat()
        box.background = surface(fill, corner).apply {
            if (rect == null && position == "bottom") cornerRadii = floatArrayOf(corner, corner, corner, corner, 0f, 0f, 0f, 0f)
            if (rect == null && position == "right") cornerRadii = floatArrayOf(corner, corner, 0f, 0f, 0f, 0f, corner, corner)
            val line = popup.optString("border")
            if (line.isNotEmpty()) setStroke(context.dp(1), parseColor(line, Color.WHITE))
        }
        // image de fond de la fenêtre, avec les mêmes réglages que celle d'une carte
        if (popup.optString("card_image").isNotEmpty()) cardImage(box, popup, true, corner)

        val head = context.row()
        val titled = !popup.optBoolean("hide_title")
        val closable = !popup.optBoolean("hide_close")
        if (titled) {
            head.addView(Mdi.view(context, popup.optString("icon").ifEmpty { "dock-window" }, 22))
            head.addView(context.text(popup.optString("name"), popup.optInt("title_size", 17), bold = true), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = context.dp(12) })
        } else head.addView(View(context), LinearLayout.LayoutParams(0, 0, 1f))
        if (closable) {
            val cross = Mdi.view(context, "close", 22).apply {
                background = round(0x14FFFFFF, context.dp(99).toFloat())
                setOnClickListener { close() }
            }
            head.addView(cross, LinearLayout.LayoutParams(context.dp(40), context.dp(40)))
        }
        tint(head)
        val color = popup.optString("title_color")
        if (titled && color.isNotEmpty()) (head.getChildAt(1) as TextView).apply { setTextColor(parseColor(color, Color.WHITE)); tag = KEEP }
        if (titled || closable) box.addView(head, MATCH_PARENT, WRAP_CONTENT)

        val screen = activity.resources.displayMetrics.widthPixels
        val content: View
        if (popup.optBoolean("free")) {
            content = board(popup)
        } else {
            val cols = popup.getJSONArray("cols")
            val narrow = (if (rect != null) (screen * rect[2] / 100).toInt() else screen) < context.dp(600)
            val line = if (narrow) context.column() else context.row().apply { gravity = Gravity.TOP; isBaselineAligned = false }
            for (c in 0 until cols.length()) {
                val flow = Flow(context)
                cols.getJSONArray(c).objects().forEach { add(flow, it, false) }
                line.addView(flow, if (narrow) LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = if (c == 0) 0 else context.dp(14) }
                    else LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = if (c == 0) 0 else context.dp(14) })
            }
            content = line
        }
        val scroll = ScrollView(context)
        scroll.isVerticalScrollBarEnabled = false
        scroll.addView(content)
        val gap = if (titled || closable) context.dp(12) else 0
        // en placement libre, la grille déborde de 4,5 dp pour que les cartes s'alignent sur le titre
        val out = if (popup.optBoolean("free")) -context.dp(9) / 2 else 0
        box.addView(scroll, LinearLayout.LayoutParams(MATCH_PARENT, if (rect != null) 0 else WRAP_CONTENT, if (rect != null) 1f else 0f).apply {
            topMargin = gap
            leftMargin = out
            rightMargin = out
        })

        val cols = popup.getJSONArray("cols").length()
        val width = if (position == "full") MATCH_PARENT
            else minOf(screen - context.dp(32), context.dp(cols * 380 + (cols - 1) * 14 + 32))
        window = box
        overlay.addView(box, if (rect != null) FrameLayout.LayoutParams(0, 0, Gravity.TOP or Gravity.LEFT)
            else FrameLayout.LayoutParams(width, if (tall) MATCH_PARENT else WRAP_CONTENT, when (position) {
                "right" -> Gravity.END
                "center" -> Gravity.CENTER
                "full" -> Gravity.FILL
                else -> Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
            }))
        return overlay
    }

    fun every(millis: Long, task: () -> Unit) {
        val run = object : Runnable {
            override fun run() {
                task()
                main.postDelayed(this, millis)
            }
        }
        timers.add(run)
        scopes.forEach { it.add { main.removeCallbacks(run); timers.remove(run) } }
        run.run()
    }

    private val navMode get() = style.optString("nav", "bottom")

    /** Format de l'écran, qui choisit les positions d'une page libre. */
    private fun format(): String {
        val config = activity.resources.configuration
        // 500 et non 600 : une tablette de 8 pouces au zoom d'affichage élevé descend vers 530 dp
        if (config.smallestScreenWidthDp < 500) return "phone"
        val screen = activity.resources.displayMetrics
        return if (screen.widthPixels > screen.heightPixels) "landscape" else "portrait"
    }

    /** Porte la carte en cours de pose dans une case : elle seule doit remplir sa case. */
    private var cellHolder: Flow? = null

    private val refRatio get() = style.optInt("ref_height", 1280) / style.optInt("ref_width", 800).toFloat()

    /** Téléphone sans disposition propre : la version verticale de la tablette, réduite d'un bloc. */
    private fun shrunk(page: JSONObject) = format() == "phone" && page.optJSONObject("layout")?.has("phone") != true

    private fun free(page: JSONObject): View {
        val edge = context.dp(page.optInt("margin", 22))
        val left = if (navMode == "left") context.dp(88) else edge
        val board = board(page)
        board.setPadding(left, context.dp(if (navMode == "top") 92 else 20), edge, context.dp(if (navMode == "bottom") 100 else 40))
        val scroll = ScrollView(context)
        scroll.isVerticalScrollBarEnabled = false
        scroll.isFillViewport = true
        scroll.addView(board)
        return scroll
    }

    fun board(page: JSONObject, inGroup: Boolean = false): Board {
        val board = Board(context) { ids -> ids.any { it in expanded } }
        val places = Grid.resolve(page, format())
        val cols = page.getJSONArray("cols")
        // les cartes ajoutées en dernier se dessinent par-dessus : on les range par profondeur
        (0 until cols.length()).flatMap { cols.getJSONArray(it).objects() }.sortedBy { it.optInt("layer") }.forEach { widget ->
            val place = places[widget.getString("id")] ?: return@forEach
            // la case donne la taille : ni largeur en douzièmes ni marges propres
            val placed = JSONObject(widget.toString()).apply { remove("span"); remove("margin_top"); remove("margin_bottom") }
            val holder = Flow(context)
            cellHolder = holder
            add(holder, placed, inGroup)
            val view = holder.getChildAt(0) ?: return@forEach
            holder.removeView(view)
            fill(view, placed)
            val ids = setOf(placed.getString("id")) + (placed.optJSONArray("items")?.objects()?.map { it.getString("id") } ?: emptyList())
            board.addView(view, Board.Spot(place, ids))
        }
        cellHolder = null
        return board
    }

    /** Dans une case plus haute que lui, le contenu d'une carte se centre. */
    private fun fill(view: View, widget: JSONObject) {
        // un groupe libre commence en haut : ses cartes ont leur propre place
        if (widget.optString("type") == "group" && widget.optBoolean("free")) return
        if (view is LinearLayout && view.orientation == LinearLayout.VERTICAL && widget.optString("text_valign") != "top" && widget.optString("text_valign") != "bottom") {
            view.gravity = (view.gravity and Gravity.HORIZONTAL_GRAVITY_MASK) or Gravity.CENTER_VERTICAL
        }
    }

    private fun build(page: JSONObject): View {
        if (page.optBoolean("free")) return free(page)
        val cols = page.getJSONArray("cols")
        val count = cols.length()
        val gap = context.dp(22)
        val edge = context.dp(page.optInt("margin", 22))
        val left = if (navMode == "left") context.dp(88) else edge
        val free = activity.resources.displayMetrics.widthPixels - left - edge - gap * (count - 1)
        val max = page.optInt("maxWidth", 600)
        val weights = List(count) { page.optJSONArray("widths")?.optDouble(it, 1.0) ?: 1.0 }
        val total = weights.sum()
        val unit = if (max > 0) minOf(free / total, context.dp(max).toDouble()) else free / total
        val align = page.optString("align", "center")
        val spread = if (align == "spread") ((free - unit * total) / (count + 1)).toInt() else 0

        val line = context.row()
        line.gravity = if (align == "start") Gravity.START else Gravity.CENTER_HORIZONTAL
        line.setPadding(left, 0, edge, 0)
        for (c in 0 until count) {
            val flow = Flow(context)
            flow.setPadding(0, context.dp(if (navMode == "top") 92 else 20), 0, context.dp(if (navMode == "bottom") 100 else 40))
            cols.getJSONArray(c).objects().forEach { add(flow, it, false) }
            val scroll = ScrollView(context)
            scroll.isVerticalScrollBarEnabled = false
            scroll.addView(flow)
            line.addView(scroll, LinearLayout.LayoutParams((unit * weights[c]).toInt(), MATCH_PARENT).apply {
                leftMargin = (if (c == 0) 0 else gap) + spread
            })
        }
        return line
    }

    private fun navButton(page: JSONObject, active: Boolean): View {
        val button = Mdi.view(context, page.optString("icon").ifEmpty { "home" }, 26, if (active) Color.WHITE else 0xB0FFFFFF.toInt())
        if (active) button.background = round(alpha(accent, 100), context.dp(99).toFloat())
        button.contentDescription = page.optString("name")
        button.setOnClickListener { show(page.getString("id")) }
        return button
    }

    private fun navigation() {
        val first = pages.first()
        if (navMode == "none") {
            if (pageId == first.getString("id")) return
            val home = Mdi.view(context, "home", 26)
            home.background = round(0xEE1A1224.toInt(), context.dp(99).toFloat(), context.dp(1), 0x22FFFFFF)
            home.setOnClickListener { show(first.getString("id")) }
            view.addView(home, FrameLayout.LayoutParams(context.dp(54), context.dp(54), Gravity.BOTTOM or Gravity.START).apply {
                setMargins(context.dp(14), 0, 0, context.dp(14))
            })
            return
        }
        val shown = pages.filter { it.optBoolean("nav", true) }
        val vertical = navMode == "left"
        val bar = if (vertical) context.column() else context.row()
        bar.background = round(0xEE140C1E.toInt(), context.dp(99).toFloat(), context.dp(1), 0x22FFFFFF)
        bar.setPadding(context.dp(7), context.dp(7), context.dp(7), context.dp(7))
        shown.ifEmpty { listOf(first) }.forEach {
            bar.addView(navButton(it, it.getString("id") == pageId), LinearLayout.LayoutParams(context.dp(54), context.dp(54)))
        }
        popups.filter { it.optBoolean("dock") }.forEach { popup ->
            val button = Mdi.view(context, popup.optString("icon").ifEmpty { "dock-window" }, 26, 0xB0FFFFFF.toInt())
            button.contentDescription = popup.optString("name")
            button.setOnClickListener { actions.popup(popup.getString("id")) }
            bar.addView(button, LinearLayout.LayoutParams(context.dp(54), context.dp(54)))
        }
        val place = FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, when (navMode) {
            "left" -> Gravity.START or Gravity.CENTER_VERTICAL
            "top" -> Gravity.TOP or Gravity.CENTER_HORIZONTAL
            else -> Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
        })
        place.setMargins(context.dp(14), context.dp(14), context.dp(14), context.dp(14))
        view.addView(bar, place)
    }

    fun add(flow: Flow, widget: JSONObject, inGroup: Boolean) {
        val built = if (widget.optJSONArray("rules") != null) changing(widget, inGroup, flow === cellHolder) else draw(widget, inGroup) ?: return
        val margin = { key: String -> flow.context.dp(widget.optInt(key)) }
        flow.addView(built, Flow.Span(widget.optInt("span", 12), margin("margin_top"), margin("margin_bottom")))
        val rule = widget.optJSONObject("visible") ?: return
        if (rule.optString("entity").isEmpty()) return
        val rules = listOf(rule) + (rule.optJSONArray("more")?.objects() ?: emptyList())
        watch(rules.map { it.optString("entity") }) {
            // le ET passe avant le OU, comme dans l'aperçu (preview.js)
            var some = false
            var all = true
            rules.forEachIndexed { i, it ->
                if (i > 0 && it.optBoolean("or")) {
                    some = some || all
                    all = true
                }
                all = all && (state(it.optString("entity")).state == it.optString("state").ifEmpty { "on" }) != it.optBoolean("invert")
            }
            built.visibility = if (some || all) View.VISIBLE else View.GONE
        }
    }

    private fun draw(widget: JSONObject, inGroup: Boolean): View? {
        val parent = building
        val outer = parts
        val buttons = buttonLook
        building = widget.getString("id")
        parts = ArrayList()
        val look = widget.optJSONObject("look")
        buttonLook = look?.optJSONObject("button")
        return try {
            themed(widget) {
                (if (composable(widget)) composed(widget, inGroup) else build(widget, inGroup))?.also {
                    tint(it); decorate(it, widget); cardImage(it, widget, inGroup)
                    if (look != null && !composable(widget)) {
                        val own = parts
                        val kept = unruled(look, widget)
                        // après la carte : ses mises à jour remettent les couleurs d'origine
                        watch(listOf(widget.optString("entity"))) { applyLook(kept, own) }
                    }
                }
            }
        } finally {
            building = parent
            parts = outer
            buttonLook = buttons
        }
    }

    /** Widget à règles : redessiné quand une autre règle devient vraie. */
    private fun changing(widget: JSONObject, inGroup: Boolean, sized: Boolean): View {
        val holder = FrameLayout(context)
        val rules = widget.getJSONArray("rules").objects()
        val entities = rules.map { it.optString("entity").ifEmpty { widget.optString("entity") } }
        var shown: Int? = null
        var removers = mutableListOf<() -> Unit>()
        var dead = false
        scopes.forEach { it.add { dead = true } }
        fun redraw(force: Boolean) {
            if (dead) return
            val index = rules.indices.firstOrNull { entities[it].isNotEmpty() && ruleMatches(rules[it], state(entities[it]).state) } ?: -1
            if (index == shown && !force) return
            // on n'arrache pas un curseur sous le doigt
            if (dragging(holder)) { main.postDelayed({ redraw(force) }, 500); return }
            shown = index
            removers.forEach { it() }
            removers = mutableListOf()
            scopes.add(removers)
            try {
                holder.removeAllViews()
                draw(ruled(widget, index), inGroup)?.let { holder.addView(it, MATCH_PARENT, if (sized) MATCH_PARENT else WRAP_CONTENT); if (sized) fill(it, widget) }
            } finally {
                scopes.removeAt(scopes.lastIndex)
            }
        }
        watch(entities) { redraw(false) }
        // un texte à modèle qui change demande aussi un nouveau dessin
        var first = true
        watch(listOf("tpl:" + widget.getString("id"))) { if (!first) redraw(true); first = false }
        return holder
    }

    private fun dragging(view: View): Boolean =
        (view is Slider && view.dragging) || (view is ViewGroup && (0 until view.childCount).any { dragging(view.getChildAt(it)) })

    /** Les réglages de la carte, moins la couleur et le fond d'icône qu'une règle d'état impose. */
    private fun unruled(look: JSONObject, widget: JSONObject): JSONObject {
        if (!widget.optBoolean("icon_always")) return look
        val copy = JSONObject(look.toString())
        copy.optJSONObject("icon")?.apply {
            if (widget.optString("icon_color").isNotEmpty()) remove("color")
            if (widget.optString("icon_bg").isNotEmpty()) remove("halo")
        }
        return copy
    }

    private fun mainIcon(view: View): IconView? = when (view) {
        is IconView -> view
        is ViewGroup -> (0 until view.childCount).firstNotNullOfOrNull { mainIcon(view.getChildAt(it)) }
        else -> null
    }

    /** Image de fond d'une carte : celle du widget, sinon celle du thème pour les cartes de premier niveau. */
    private fun cardImage(view: View, widget: JSONObject, inGroup: Boolean, edge: Float? = null) {
        if (widget.optString("type") == "banner") return
        val id = widget.optString("card_image").ifEmpty { if (inGroup) "" else style.optString("card_image") }
        val base = view.background ?: return
        if (id.isEmpty()) return
        val source = if (widget.optString("card_image").isNotEmpty()) widget else style
        val corner = edge ?: if (widget.has("radius")) context.dp(widget.optInt("radius")).toFloat() else radius
        actions.image(id) { bitmap ->
            val fill = CardImage(bitmap, source.optString("card_image_fit", "cover"), source.optInt("card_image_x", 50) / 100f,
                source.optInt("card_image_y", 50) / 100f, source.optInt("card_image_zoom", 100) / 100f,
                source.optInt("card_image_opacity", 100), source.optInt("card_image_shade", 0), corner)
            view.background = android.graphics.drawable.LayerDrawable(arrayOf(base, fill))
        }
    }

    /** Couleur imposée et animation de l'icône principale, demandées par une règle. */
    private fun decorate(view: View, widget: JSONObject) {
        val anim = widget.optString("anim")
        val forced = widget.optBoolean("icon_always")
        if (!forced && anim != "pulse" && anim != "spin") return
        val icon = mainIcon(view) ?: return
        if (forced) {
            val color = widget.optString("icon_color").takeIf { it.isNotEmpty() }?.let { parseColor(it, Color.WHITE) }
            val back = widget.optString("icon_bg").takeIf { it.isNotEmpty() }?.let { round(parseColor(it, 0), context.dp(99).toFloat()) }
            icon.force(color, back)
            if (color != null) icon.tag = KEEP
        }
        if (anim != "pulse" && anim != "spin") return
        val animator = if (anim == "spin") ObjectAnimator.ofFloat(icon, View.ROTATION, 0f, 360f).apply { duration = 2000 }
            else ObjectAnimator.ofFloat(icon, View.ALPHA, 1f, .25f).apply { duration = 900; repeatMode = ValueAnimator.REVERSE }
        animator.repeatCount = ValueAnimator.INFINITE
        animator.interpolator = LinearInterpolator()
        // l'animation ne tourne que tant que l'icône est à l'écran
        icon.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
            override fun onViewAttachedToWindow(v: View) = animator.start()
            override fun onViewDetachedFromWindow(v: View) = animator.cancel()
        })
        if (icon.isAttachedToWindow) animator.start()
    }

    /** Branche les gestes d'un widget sur une vue. */
    fun gestures(target: View, widget: JSONObject) {
        wire(target, widget, "")
        // l'icône peut avoir ses propres actions ; sans elles, elle suit la carte
        if (listOf("icon_tap", "icon_double_tap", "icon_hold").any { hasGesture(widget, it) }) {
            first(target)?.let { wire(it, widget, "icon_") }
        }
    }

    private fun first(view: View): IconView? {
        if (view is IconView) return view
        if (view is android.view.ViewGroup) for (i in 0 until view.childCount) first(view.getChildAt(i))?.let { return it }
        return null
    }

    private fun wire(target: View, widget: JSONObject, prefix: String) {
        val double = hasGesture(widget, prefix + "double_tap")
        if (hasGesture(widget, prefix + "tap") || double) {
            var waiting: Runnable? = null
            target.setOnClickListener {
                if (!double) return@setOnClickListener actions.gesture(widget, prefix + "tap")
                val first = waiting
                if (first != null) {
                    main.removeCallbacks(first)
                    waiting = null
                    actions.gesture(widget, prefix + "double_tap")
                } else {
                    val single = Runnable { waiting = null; actions.gesture(widget, prefix + "tap") }
                    waiting = single
                    main.postDelayed(single, 280)
                }
            }
        }
        if (hasGesture(widget, prefix + "hold")) target.setOnLongClickListener { actions.gesture(widget, prefix + "hold"); true }
    }
}
