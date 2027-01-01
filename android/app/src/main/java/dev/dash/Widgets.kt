package dev.dash

import kotlin.math.abs
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

private const val BLUE = 0xFF2196F3.toInt()
private const val AMBER = 0xFFFFC107.toInt()
private const val GREEN = 0xFF4CAF50.toInt()
private const val CYAN = 0xFF29B6F6.toInt()
private const val SOFT = 0xCCFFFFFF.toInt()

private val CLASS_ICONS = mapOf(
    "temperature" to "thermometer", "humidity" to "water-percent", "power" to "flash", "battery" to "battery",
    "energy" to "lightning-bolt", "door" to "door", "window" to "window-closed", "motion" to "motion-sensor",
)
private val WEATHER_ICONS = mapOf(
    "sunny" to "weather-sunny", "clear-night" to "weather-night", "cloudy" to "weather-cloudy", "partlycloudy" to "weather-partly-cloudy",
    "rainy" to "weather-rainy", "pouring" to "weather-pouring", "snowy" to "weather-snowy", "fog" to "weather-fog",
    "lightning" to "weather-lightning", "windy" to "weather-windy",
)

fun modeName(mode: String) = when (mode) {
    "off" -> "Arrêt"; "heat" -> "Chauffe"; "cool" -> "Froid"; "auto" -> "Auto"; "heat_cool" -> "Chaud/froid"
    "dry" -> "Sec"; "fan_only" -> "Ventilation"; "unavailable" -> "Indisponible"; else -> mode
}

fun vacuumName(state: String) = when (state) {
    "docked" -> "Sur sa base"; "cleaning" -> "Nettoyage"; "returning" -> "Retour à la base"
    "paused" -> "En pause"; "idle" -> "Inactif"; "error" -> "Erreur"; "unavailable" -> "Indisponible"; else -> state
}

internal fun Dashboard.build(widget: JSONObject, inGroup: Boolean): View? = when (widget.getString("type")) {
    "title" -> title(widget)
    "group" -> group(widget)
    "banner" -> banner(widget)
    "room" -> room(widget, inGroup)
    "shortcut", "app", "source" -> tile(widget, inGroup)
    "pill" -> pill(widget)
    "notif" -> notification(widget)
    "sensor" -> sensor(widget, inGroup)
    "clock" -> clock(widget, inGroup)
    "battery" -> batteries(widget, inGroup)
    "camera" -> camera(widget)
    "lightall" -> lightAll(widget, inGroup)
    "light", "strip" -> light(widget, inGroup)
    "scene", "allscenes" -> scene(widget)
    "toggle" -> if (widget.optString("style") == "tile") tile(widget, inGroup) else toggle(widget, inGroup)
    "cover" -> cover(widget, inGroup)
    "climate" -> climate(widget, inGroup)
    "fan" -> fan(widget, inGroup)
    "plug" -> plug(widget, inGroup)
    "vacuum" -> vacuum(widget, inGroup)
    "media" -> media(widget, inGroup)
    "remote", "src_nav" -> remote(widget, inGroup)
    "volume" -> volumeCard(widget, inGroup)
    "src_keyboard" -> srcKeyboard(widget, inGroup)
    "src_player" -> srcPlayer(widget, inGroup)
    "time" -> time(widget, inGroup)
    "date" -> date(widget, inGroup)
    "calendar" -> calendar(widget, inGroup)
    "agenda" -> agenda(widget, inGroup)
    "weather" -> weather(widget, inGroup)
    "alarm" -> alarm(widget, inGroup)
    "energy" -> energy(widget, inGroup)
    "historygraph" -> historyGraph(widget, inGroup)
    "roomheader" -> roomHeader(widget, inGroup)
    "servers" -> servers(widget, inGroup)
    "toggles" -> toggles(widget, inGroup)
    "lines" -> entityLines(widget, inGroup)
    "sensors" -> sensorSummary(widget, inGroup)
    "multigraph" -> multiGraph(widget, inGroup)
    "inputs" -> inputs(widget, inGroup)
    "labelsel" -> labelChoices(widget, inGroup)
    "scenes" -> gradientScenes(widget, inGroup)
    "tabs" -> tabs(widget, inGroup)
    "atom_stats" -> atomStats(widget, inGroup)
    "atom_cluster" -> atomCluster(widget, inGroup)
    "atom_health" -> atomHealth(widget, inGroup)
    "atom_pause" -> atomPause(widget, inGroup)
    "atom_clients" -> atomClients(widget, inGroup)
    "atom_top" -> atomTop(widget, inGroup)
    "atom_log" -> atomLog(widget, inGroup)
    "atom_upstreams" -> atomUpstreams(widget, inGroup)
    "atom_check" -> atomCheck(widget, inGroup)
    "atom_chips" -> atomChips(widget, inGroup)
    else -> null
}

/* ---------- briques ---------- */

internal fun Dashboard.card(inGroup: Boolean, curve: Int = 0, opacity: Int = 55): LinearLayout = context.column().apply {
    background = CardShape(if (inGroup && !ownCard) Color.TRANSPARENT else cardColor, radius, curve, opacity, border, cardSide)
    setPadding(context.dp(10), context.dp(8), context.dp(10), context.dp(8))
}

private class FixedText(context: android.content.Context, private val fixed: String) : TextView(context) {
    override fun setText(text: CharSequence?, type: BufferType?) = super.setText(if (fixed.isNullOrEmpty()) text else fixed, type)
}

private class Head(val line: LinearLayout, val icon: TextView, val name: TextView, val sub: TextView)

private fun Dashboard.bubble(icon: String, size: Int = 22) = Mdi.view(context, icon, size)

private fun Dashboard.paint(icon: TextView, active: Boolean, color: Int) {
    val own = skin.icon
    val idle = skin.iconIdle
    icon.setTextColor(if (active) own ?: color else (idle ?: icon.tag as? Int ?: ink))
    if (if (active) own != null else idle != null) icon.tag = KEEP
    icon.background = round(skin.iconBg ?: if (active) alpha(color, 66) else 0x14FFFFFF, context.dp(99).toFloat())
}

/** Couleurs de bouton choisies dans le panneau. */
private fun Dashboard.dressed(button: TextView, shape: Float, idle: Int = 0x22FFFFFF) {
    button.background = round(skin.button ?: idle, shape)
    skin.buttonText?.let { button.setTextColor(it); button.tag = KEEP }
    val look = buttonLook ?: return
    val corner = when (look.optString("shape")) { "square" -> context.dp(4).toFloat(); "round" -> context.dp(14).toFloat(); "circle" -> context.dp(99).toFloat(); else -> shape }
    val tint = look.optString("color").takeIf { it.isNotEmpty() }?.let { parseColor(it, Color.WHITE) }
    val color = tint ?: Color.WHITE
    var fill = skin.button ?: idle
    var line = 0
    var ink: Int? = null
    when (look.optString("style", "filled")) {
        "filled" -> if (tint != null) { fill = tint; ink = 0xFF10131A.toInt() }
        "tonal" -> { fill = alpha(color, 46); ink = color }
        "outline" -> { fill = Color.TRANSPARENT; line = context.dp(2); ink = color }
        "ghost" -> { fill = Color.TRANSPARENT; ink = color }
    }
    button.background = round(fill, corner, line, if (line != 0) color else 0)
    ink?.let { button.setTextColor(it); button.tag = KEEP }
}

private fun Dashboard.head(widget: JSONObject, icon: String): Head {
    val line = context.row()
    line.minimumHeight = context.dp(46)
    val bubble = bubble(widget.optString("icon").ifEmpty { icon })
    paint(bubble, false, Color.WHITE)
    line.addView(bubble, LinearLayout.LayoutParams(context.dp(40), context.dp(40)))
    val labels = context.column()
    val name = context.text("", 15, bold = true)
    // une règle d'état peut remplacer le texte secondaire
    val sub = widget.optString("state_text").let { fixed ->
        if (fixed.isEmpty()) context.text("", 13, SOFT) else FixedText(context, fixed).apply {
            setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 13f)
            setTextColor(SOFT)
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
        }
    }
    labels.addView(name)
    labels.addView(sub)
    parts.add("icon" to bubble)
    parts.add("primary" to name)
    parts.add("secondary" to sub)
    line.addView(labels, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = context.dp(12) })
    if (widget.optString("perm") == "pin") line.addView(Mdi.view(context, "lock", 14, 0x88FFFFFF.toInt()))
    // l'icône et le texte portent les gestes ; les commandes à droite restent indépendantes
    gestures(bubble, widget)
    gestures(labels, widget)
    // alignement du texte dans la place laissée par l'icône : à gauche sauf demande contraire
    val across = when (widget.optString("text_align")) { "center" -> Gravity.CENTER_HORIZONTAL; "right" -> Gravity.END; else -> Gravity.START }
    name.gravity = across
    sub.gravity = across
    // inversés : le texte secondaire passe en gros, le principal en petit
    val head = if (widget.optBoolean("swap")) Head(line, bubble, sub, name) else Head(line, bubble, name, sub)
    if (widget.optBoolean("hide_primary")) head.name.visibility = View.GONE
    if (widget.optBoolean("hide_secondary")) head.sub.visibility = View.GONE
    return head
}

internal fun Dashboard.label(widget: JSONObject, state: State) =
    widget.optString("name").ifEmpty { state.name.ifEmpty { widget.optString("entity").ifEmpty { "Entité à choisir" } } }

private fun Dashboard.slider(head: Head, color: Int): Slider {
    val slider = Slider(context, false, color)
    slider.fill = skin.slider
    slider.track = skin.track
    head.line.addView(slider, LinearLayout.LayoutParams(0, context.dp(38), 1.1f).apply { leftMargin = context.dp(10) })
    return slider
}

/** Taille d'un bouton du widget, réglable de 70 à 160 %. */
private fun sized(widget: JSONObject, base: Int) = (base * widget.optInt("button_size", 100) / 100f).roundToInt()

private fun Dashboard.square(icon: String, size: Int = 40, circle: Boolean = false, click: () -> Unit): TextView =
    Mdi.view(context, icon, size * 55 / 100).apply {
        dressed(this, context.dp(if (circle) 99 else 10).toFloat())
        layoutParams = LinearLayout.LayoutParams(context.dp(size), context.dp(size)).apply { leftMargin = context.dp(8) }
        setOnClickListener { click() }
    }

/** Pastille à la taille de boutons du widget. */
private fun Dashboard.pillButton(widget: JSONObject, label: String, click: () -> Unit) = context.chip(label, click).apply {
    dressed(this, context.dp(99).toFloat())
    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, sized(widget, 13).toFloat())
    setPadding(context.dp(sized(widget, 12)), context.dp(sized(widget, 7)), context.dp(sized(widget, 12)), context.dp(sized(widget, 7)))
}

/** Rangée de pastilles de même largeur. */
private fun Dashboard.chips(widget: JSONObject, items: List<Pair<String, () -> Unit>>): Pair<LinearLayout, List<TextView>> {
    val line = context.row().apply { gravity = Gravity.TOP; isBaselineAligned = false }
    val views = items.map { (text, click) ->
        pillButton(widget, text, click).also {
            it.setPadding(context.dp(4), it.paddingTop, context.dp(4), it.paddingBottom)
            line.addView(it, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { setMargins(context.dp(3), context.dp(8), context.dp(3), 0) })
        }
    }
    return line to views
}

/** Pastilles qui passent à la ligne. */
private fun Dashboard.wrap(views: List<View>): Flow {
    val flow = Flow(context)
    views.forEach { flow.addView(it, Flow.Span(0)) }
    flow.setPadding(0, context.dp(4), 0, context.dp(4))
    return flow
}

private fun Dashboard.tinted(on: Boolean, color: Int = accent) = round(if (on) skin.active ?: alpha(color, 115) else skin.button ?: 0x22FFFFFF, context.dp(99).toFloat())

/** Image d'entité ou du profil, coins arrondis. */
private fun Dashboard.picture(corner: Float) = ImageView(context).apply {
    scaleType = ImageView.ScaleType.CENTER_CROP
    background = round(0xFF20262C.toInt(), corner)
    clipToOutline = true
}

/** Cadre dont la hauteur suit la largeur. */
private class Ratio(context: android.content.Context, private val ratio: Float, private val max: Int = 0) : FrameLayout(context) {
    override fun onMeasure(widthSpec: Int, heightSpec: Int) {
        var width = MeasureSpec.getSize(widthSpec)
        if (max > 0) width = minOf(width, max)
        if (max == 0 && MeasureSpec.getMode(heightSpec) == MeasureSpec.EXACTLY) return super.onMeasure(widthSpec, heightSpec)
        super.onMeasure(
            MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
            MeasureSpec.makeMeasureSpec((width * ratio).toInt(), MeasureSpec.EXACTLY),
        )
    }
}

/* ---------- mise en page et navigation ---------- */

private fun Dashboard.title(widget: JSONObject): View {
    val line = context.row()
    line.setPadding(context.dp(8), context.dp(10), context.dp(8), context.dp(4))
    line.addView(Mdi.view(context, widget.optString("icon").ifEmpty { "label" }, 22))
    val name = context.text("", 16, bold = true)
    line.addView(name, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply {
        leftMargin = context.dp(12); rightMargin = context.dp(12)
    })
    watch(emptyList()) { name.text = widget.optString("name") }
    val rule = View(context)
    rule.background = round(0x66000000, context.dp(4).toFloat())
    line.addView(rule, LinearLayout.LayoutParams(0, context.dp(5), 1f))
    gestures(line, widget)
    return line
}

private fun Dashboard.group(widget: JSONObject): View {
    val filled = widget.optBoolean("background", true)
    val box = context.column()
    if (filled) {
        box.background = cardSurface(cardColor, radius)
        box.setPadding(context.dp(6), context.dp(6), context.dp(6), context.dp(6))
    }
    val title = widget.optString("name")
    if (title.isNotEmpty()) box.addView(context.text(title, 14, bold = true).apply { setPadding(context.dp(4), context.dp(4), 0, context.dp(8)) })
    if (widget.optBoolean("free")) {
        // même grille que les pages ; elle déborde du retrait des cases pour rester alignée au titre
        val surface = JSONObject().put("cols", JSONArray().put(widget.optJSONArray("items") ?: JSONArray()))
        widget.optJSONObject("layout")?.let { surface.put("layout", it) }
        val inset = context.dp(9) / 2
        box.addView(board(surface, filled), LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { setMargins(-inset, -inset, -inset, -inset) })
        return box
    }
    val flow = Flow(context, widget.optInt("gap", if (filled) 4 else 9))
    widget.optJSONArray("items")?.objects()?.forEach { add(flow, it, filled) }
    box.addView(flow, MATCH_PARENT, WRAP_CONTENT)
    return box
}

private fun Dashboard.banner(widget: JSONObject): View {
    val box = FrameLayout(context)
    box.background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(0xFF2B2140.toInt(), 0xFF6B3A52.toInt())).apply { cornerRadius = radius }
    box.clipToOutline = true
    val height = context.dp(widget.optInt("height", 148))
    val image = widget.optString("image")
    if (image.isNotEmpty()) {
        val view = picture(radius)
        box.addView(view, MATCH_PARENT, height)
        actions.image(image) { view.setImageBitmap(it) }
    }
    val shade = widget.optInt("shade", 0)
    if (shade > 0) box.addView(View(context).apply { setBackgroundColor(Color.argb(shade * 255 / 100, 0, 0, 0)) }, MATCH_PARENT, height)

    val title = widget.optString("name")
    if (title.isNotEmpty()) {
        val name = context.text(title, widget.optInt("text_size", 32), parseColor(widget.optString("text_color"), Color.WHITE), bold = true)
        if (widget.optBoolean("text_shadow", true)) name.setShadowLayer(context.dp(8).toFloat(), 0f, context.dp(2).toFloat(), Color.BLACK)
        val behind = widget.optString("text_bg")
        if (behind.isNotEmpty()) {
            name.background = round(alpha(parseColor(behind, Color.BLACK), widget.optInt("text_bg_opacity", 60) * 255 / 100), context.dp(12).toFloat())
        }
        name.setPadding(context.dp(12), context.dp(4), context.dp(12), context.dp(4))
        val across = when (widget.optString("text_align")) { "left" -> Gravity.START; "right" -> Gravity.END; else -> Gravity.CENTER_HORIZONTAL }
        val down = when (widget.optString("text_valign")) { "top" -> Gravity.TOP; "bottom" -> Gravity.BOTTOM; else -> Gravity.CENTER_VERTICAL }
        box.addView(name, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, across or down).apply {
            setMargins(context.dp(14), context.dp(12), context.dp(14), context.dp(12))
        })
    }
    box.minimumHeight = height
    gestures(box, widget)
    return box
}

private fun Dashboard.room(widget: JSONObject, inGroup: Boolean): View {
    val tall = widget.optString("style") == "card"
    val height = context.dp(if (tall) 150 else 66)
    val box = FrameLayout(context)
    box.background = CardShape(if (inGroup && !ownCard) 0x10FFFFFF else cardColor, radius, border = border, side = cardSide)
    box.clipToOutline = true

    var image: ImageView? = null
    val id = widget.optString("image")
    if (id.isNotEmpty()) {
        val view = ImageView(context).apply { scaleType = ImageView.ScaleType.CENTER_CROP; alpha = if (tall) .3f else .5f }
        image = view
        // bandeau : l'image occupe la droite ; grande carte : tout le fond
        box.addView(view, FrameLayout.LayoutParams(MATCH_PARENT, height, Gravity.END))
        if (!tall) box.addOnLayoutChangeListener { _, left, _, right, _, _, _, _, _ ->
            val wanted = (right - left) * 65 / 100
            if (view.layoutParams.width != wanted) view.post { view.layoutParams = view.layoutParams.apply { width = wanted } }
        }
        actions.image(id) { view.setImageBitmap(it) }
    }

    val light = widget.optString("light_entity")
    val temp = widget.optString("temp_entity")
    val name = context.text(widget.optString("name").ifEmpty { "Pièce" }, if (tall) 19 else 15, bold = true)
    val sub = context.text("", 13, SOFT)
    val icon = bubble(if (tall) "lightbulb" else widget.optString("icon").ifEmpty { "sofa" })
    paint(icon, false, Color.WHITE)

    val content = if (tall) context.column().apply { gravity = Gravity.CENTER_HORIZONTAL } else context.row()
    content.setPadding(context.dp(10), context.dp(8), context.dp(10), context.dp(8))
    content.addView(icon, LinearLayout.LayoutParams(context.dp(40), context.dp(40)))
    if (tall) {
        content.addView(View(context), LinearLayout.LayoutParams(1, 0, 1f))
        content.addView(name, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        content.addView(View(context), LinearLayout.LayoutParams(1, 0, 1f))
        content.addView(sub, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        if (light.isNotEmpty()) icon.setOnClickListener { actions.send(widget, "light") }
    } else {
        val labels = context.column()
        labels.addView(name)
        labels.addView(sub)
        content.addView(labels, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = context.dp(12) })
    }
    box.addView(content, MATCH_PARENT, height)
    gestures(box, widget)

    watch(listOf(light, temp)) {
        val value = state(temp).state.toDoubleOrNull()
        sub.text = if (temp.isEmpty() || value == null) "" else "${formatNumber(value)} °C"
        sub.visibility = if (sub.text.isEmpty() && !tall) View.GONE else View.VISIBLE
        if (tall && light.isNotEmpty()) {
            val lit = state(light).on
            paint(icon, lit, AMBER)
            image?.alpha = if (lit) .9f else .3f
        }
    }
    return box
}

/** Tuile icône + nom : raccourci, application, source, bouton en tuile. */
private fun Dashboard.tile(widget: JSONObject, inGroup: Boolean): View {
    val type = widget.getString("type")
    val box = context.column()
    val across = when (widget.optString("text_align")) { "left" -> Gravity.START; "right" -> Gravity.END; else -> Gravity.CENTER_HORIZONTAL }
    val down = when (widget.optString("text_valign")) { "top" -> Gravity.TOP; "bottom" -> Gravity.BOTTOM; else -> Gravity.CENTER_VERTICAL }
    box.gravity = across or down
    box.minimumHeight = context.dp(74)
    // centrée, la tuile n'a pas besoin de marge haute et basse : une case basse garde toute sa hauteur
    val air = if (down == Gravity.CENTER_VERTICAL) 0 else context.dp(12)
    box.setPadding(context.dp(4), air, context.dp(4), air)
    val entity = widget.optString("entity")
    val icon = if (type == "source" && widget.optString("icon").isEmpty()) null else Mdi.view(context, widget.optString("icon").ifEmpty { if (type == "app") "apps" else if (type == "toggle") "power" else "home" }, 26)
    val name = context.text("", 14, bold = true).apply { gravity = across }
    icon?.let { box.addView(it, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT)) }
    box.addView(name, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { if (icon != null) topMargin = context.dp(9) })
    icon?.let { parts.add("icon" to it) }
    parts.add("primary" to name)
    if (widget.optBoolean("hide_primary")) name.visibility = View.GONE
    if (type == "shortcut") icon?.setTextColor(parseColor(widget.optString("color"), Color.WHITE))
    val second = if (type == "toggle" && widget.optString("secondary").isNotEmpty()) {
        context.text("", 13, parseColor(widget.optString("secondary_color"), SOFT)).apply { gravity = across }
            .also { box.addView(it, MATCH_PARENT, WRAP_CONTENT) }
    } else null
    second?.let { parts.add("secondary" to it) }
    if (widget.optBoolean("hide_secondary")) second?.visibility = View.GONE
    if (type == "toggle" && (widget.has("color") || skin.icon != null)) icon?.apply {
        setTextColor(skin.icon ?: parseColor(widget.optString("color"), accent))
        tag = KEEP
    }
    gestures(box, widget)
    val idle = if (inGroup && !ownCard) 0x10FFFFFF else cardColor
    val corner = radius
    val line = border
    watch(listOf(if (type == "shortcut") "" else entity)) {
        val s = state(entity)
        val color = parseColor(widget.optString("color"), if (type == "source") GREEN else accent)
        val active = when (type) {
            "source" -> widget.optString("source").let { it.isNotEmpty() && it == s.text("source").ifEmpty { s.state } }
            "toggle" -> s.on
            else -> false
        }
        if (icon != null && type != "toggle") {
            val chosen = if (active) skin.icon else skin.iconIdle
            if (chosen != null) { icon.setTextColor(chosen); icon.tag = KEEP }
        }
        if (type == "toggle" && !active) skin.iconIdle?.let { icon?.setTextColor(it); icon?.tag = KEEP }
        name.text = widget.optString("name").ifEmpty {
            when (type) { "toggle" -> if (entity.isEmpty()) "" else label(widget, s); "source" -> widget.optString("source", "Source"); "app" -> "Application"; else -> "" }
        }
        box.background = round(if (active) alpha(color, 115) else idle, corner, if (line != 0) context.dp(1) else 0, line)
        second?.text = widget.optString("secondary")
        box.alpha = if (type != "shortcut" && entity.isNotEmpty() && s.state == "unavailable") .45f else 1f
    }
    return box
}

/* ---------- informations ---------- */

private fun Dashboard.pill(widget: JSONObject): View {
    val box = context.row()
    box.gravity = Gravity.CENTER
    box.background = cardSurface(cardColor, context.dp(99).toFloat())
    box.setPadding(context.dp(15), context.dp(9), context.dp(15), context.dp(9))
    val icon = Mdi.view(context, "information", 19)
    val label = context.text("", 13, bold = true)
    box.addView(icon)
    box.addView(label, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { leftMargin = context.dp(8) })
    gestures(box, widget)
    val kind = widget.optString("kind", "state")
    val entity = widget.optString("entity")
    val list = widget.strings("entities")
    watch(if (kind == "state") listOf(entity) else list) {
        val fixed = widget.optString("name")
        var glyph = "information"
        var color = Color.WHITE
        val auto = when (kind) {
            "presence" -> {
                val home = list.map { state(it) }.filter { it.state == "home" || it.on }
                glyph = "home-account"; color = AMBER
                if (home.isEmpty()) "Personne" else home.joinToString(", ") { it.name }
            }
            "power" -> {
                glyph = "flash"; color = 0xFFFFA000.toInt()
                "${list.sumOf { state(it).state.toDoubleOrNull() ?: 0.0 }.roundToInt()} W"
            }
            "open" -> {
                val open = list.count { state(it).on }
                glyph = if (open > 0) "door-open" else "door"
                if (open > 0) color = 0xFFFF9800.toInt()
                if (open == 0) "Fermé" else "$open ouvert${if (open > 1) "s" else ""}"
            }
            "battery" -> {
                val low = list.mapNotNull { state(it).state.toDoubleOrNull() }.minOrNull()
                glyph = "battery-70"
                color = if (low != null && low <= 20) 0xFFEF4444.toInt() else GREEN
                low?.let { "${it.roundToInt()} %" } ?: "—"
            }
            else -> {
                val s = state(entity)
                glyph = CLASS_ICONS[s.text("device_class")] ?: "information"
                val number = s.state.toDoubleOrNull()
                if (entity.isEmpty()) "Entité à choisir" else "${number?.let(::formatNumber) ?: s.state} ${s.text("unit_of_measurement")}".trim()
            }
        }
        Mdi.set(icon, widget.optString("icon").ifEmpty { glyph })
        icon.setTextColor(parseColor(widget.optString("color"), if (color == Color.WHITE) icon.tag as? Int ?: color else color))
        label.text = fixed.ifEmpty { auto }
    }
    return box
}

private fun Dashboard.notification(widget: JSONObject): View {
    val box = context.row()
    box.background = GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, intArrayOf(0xD90B2A22.toInt(), 0xD914523A.toInt(), 0xD90E2A30.toInt()))
        .apply { cornerRadius = context.dp(99).toFloat() }
    // un fond choisi dans le thème remplace le dégradé vert
    if (customCard || border != 0) box.background = cardSurface(if (customCard) cardColor else 0xD914523A.toInt(), context.dp(99).toFloat())
    box.setPadding(context.dp(6), context.dp(6), context.dp(16), context.dp(6))
    val icon = bubble(widget.optString("icon").ifEmpty { "bell" }, 32)
    icon.setTextColor(skin.icon ?: 0x88FFFFFF.toInt())
    icon.tag = KEEP
    icon.background = round(skin.iconBg ?: 0x14FFFFFF, context.dp(99).toFloat())
    box.addView(icon, LinearLayout.LayoutParams(context.dp(58), context.dp(58)))
    val message = context.text("", 15, bold = true)
    box.addView(message, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = context.dp(14) })
    val badge = context.text("", 15, bold = true)
    badge.background = round(0x66000000, context.dp(12).toFloat(), context.dp(1), 0x33FFFFFF)
    badge.setPadding(context.dp(9), context.dp(5), context.dp(9), context.dp(5))
    box.addView(badge)
    gestures(box, widget)
    val entity = widget.optString("badge_entity")
    watch(listOf(entity)) {
        message.text = widget.optString("name").ifEmpty { "Notification" }
        val s = state(entity)
        badge.text = if (entity.isEmpty()) widget.optString("text") else "${s.state} ${s.text("unit_of_measurement")}".trim()
        badge.visibility = if (badge.text.isEmpty()) View.GONE else View.VISIBLE
    }
    return box
}

private fun Dashboard.sensor(widget: JSONObject, inGroup: Boolean): View {
    val entity = widget.optString("entity")
    val color = parseColor(widget.optString("color"), accent)
    val graph = widget.optBoolean("graph")
    val box = card(inGroup, if (graph) parseColor(widget.optString("graph_color"), color) else 0, widget.optInt("graph_opacity", 55))
    val head = head(widget, "gauge")
    box.addView(head.line)
    gestures(box, widget)
    watch(listOf(entity)) {
        val s = state(entity)
        val number = s.state.toDoubleOrNull()
        val shown = when {
            !s.available -> "—"
            number != null -> formatNumber(number)
            s.state == "on" -> "Actif"
            s.state == "off" -> "Inactif"
            else -> s.state
        }
        head.name.text = "$shown ${s.text("unit_of_measurement")}".trim()
        head.sub.text = label(widget, s)
        if (widget.optString("icon").isEmpty()) Mdi.set(head.icon, CLASS_ICONS[s.text("device_class")] ?: "gauge")
        paint(head.icon, true, color)
    }
    (box.background as CardShape).smooth = widget.optString("graph_style") == "smooth"
    if (graph && entity.isNotEmpty()) every(300_000) {
        actions.history(widget, entity) { (box.background as CardShape).values = it }
    }
    return box
}

private fun Dashboard.clock(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    box.orientation = LinearLayout.HORIZONTAL
    box.gravity = Gravity.CENTER_VERTICAL
    box.setPadding(context.dp(20), context.dp(14), context.dp(20), context.dp(14))
    val left = context.column()
    val time = context.text("", 46).apply { typeface = android.graphics.Typeface.create("sans-serif-light", android.graphics.Typeface.NORMAL) }
    val date = context.text("", 15)
    left.addView(time)
    left.addView(date)
    box.addView(left, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
    every(5_000) {
        time.text = SimpleDateFormat("HH:mm", Locale.FRANCE).format(Date())
        date.text = SimpleDateFormat("EEEE d MMMM", Locale.FRANCE).format(Date())
    }
    val weather = widget.optString("weather_entity")
    if (weather.isNotEmpty()) {
        val right = context.column().apply { gravity = Gravity.CENTER_HORIZONTAL }
        val icon = Mdi.view(context, "weather-partly-cloudy", 44, AMBER)
        val value = context.text("", 15)
        right.addView(icon)
        right.addView(value, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        box.addView(right, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        watch(listOf(weather)) {
            val s = state(weather)
            Mdi.set(icon, WEATHER_ICONS[s.state] ?: "weather-partly-cloudy")
            value.text = s.number("temperature")?.let { "${formatNumber(it)} °C" } ?: "—"
        }
    }
    gestures(box, widget)
    return box
}

private fun Dashboard.batteries(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val title = widget.optString("name")
    if (title.isNotEmpty()) box.addView(context.text(title, 14, bold = true).apply { setPadding(context.dp(4), context.dp(4), 0, context.dp(6)) })
    widget.strings("entities").forEach { entity ->
        val line = context.row()
        line.setPadding(context.dp(4), context.dp(5), context.dp(4), context.dp(5))
        val name = context.text("", 13)
        val track = FrameLayout(context).apply { background = round(skin.track ?: 0x1AFFFFFF, context.dp(9).toFloat()); clipToOutline = true }
        val fill = View(context)
        track.addView(fill, FrameLayout.LayoutParams(0, MATCH_PARENT))
        val value = context.text("", 13, bold = true).apply { gravity = Gravity.END }
        line.addView(name, LinearLayout.LayoutParams(context.dp(130), WRAP_CONTENT))
        line.addView(track, LinearLayout.LayoutParams(0, context.dp(8), 1f).apply { setMargins(context.dp(10), 0, context.dp(10), 0) })
        line.addView(value, LinearLayout.LayoutParams(context.dp(44), WRAP_CONTENT))
        box.addView(line)
        var level = 0.0
        fun size() { fill.layoutParams = fill.layoutParams.apply { width = (track.width * level / 100).toInt() } }
        track.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ -> track.post { size() } }
        watch(listOf(entity)) {
            val s = state(entity)
            val number = s.state.toDoubleOrNull()
            level = number ?: 0.0
            name.text = s.name.ifEmpty { entity }.replace(Regex(" ?(batterie|battery)( level)?$", RegexOption.IGNORE_CASE), "")
            value.text = number?.let { "${it.roundToInt()} %" } ?: "—"
            fill.setBackgroundColor(if (level <= 20) 0xFFEF4444.toInt() else if (level <= 50) 0xFFF59E0B.toInt() else 0xFF22C55E.toInt())
            size()
        }
    }
    gestures(box, widget)
    return box
}

private fun Dashboard.camera(widget: JSONObject): View {
    val entity = widget.optString("entity")
    val box = Ratio(context, 9f / 16)
    val image = picture(radius)
    box.addView(image, MATCH_PARENT, MATCH_PARENT)
    val tag = context.text("", 12).apply {
        background = round(0xAA000000.toInt(), context.dp(99).toFloat())
        setPadding(context.dp(10), context.dp(3), context.dp(10), context.dp(3))
    }
    box.addView(tag, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.BOTTOM or Gravity.START).apply {
        setMargins(context.dp(12), 0, 0, context.dp(10))
    })
    gestures(box, widget)
    watch(listOf(entity)) { tag.text = label(widget, state(entity)) }
    // vue rafraîchie par images fixes : pas de flux vidéo
    if (entity.isNotEmpty()) every(5_000) { actions.picture(widget, entity) { image.setImageBitmap(it) } }
    return box
}

/* ---------- lumières et scènes ---------- */

private fun Dashboard.lightAll(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val head = head(widget, "lightbulb-group")
    box.addView(head.line)
    gestures(box, widget)
    val list = widget.strings("entities")
    watch(list) {
        val any = list.any { state(it).on }
        head.name.text = widget.optString("name").ifEmpty { "Tout" }
        head.sub.text = if (any) "Allumé" else "Éteint"
        if (widget.optString("icon").isEmpty()) Mdi.set(head.icon, if (any) "lightbulb-group" else "lightbulb-group-off")
        paint(head.icon, any, AMBER)
    }
    return box
}

private fun Dashboard.light(widget: JSONObject, inGroup: Boolean): View {
    val strip = widget.getString("type") == "strip"
    val entity = widget.optString("entity")
    val id = widget.getString("id")
    val box = card(inGroup)
    val kids = context.column()
    val configured = widget.optJSONArray("members")?.objects() ?: emptyList()

    fun row(target: String, member: JSONObject?): LinearLayout {
        // la ligne d'un membre agit sur ce membre, avec les droits du widget
        val own = if (member != null) JSONObject(widget.toString()).apply {
            put("target", target)
            listOf("name", "icon", "members", "tap_action", "hold_action", "double_tap_action", "state_text").forEach { remove(it) }
            member.optString("name").takeIf { it.isNotEmpty() }?.let { put("name", it) }
            member.optString("icon").takeIf { it.isNotEmpty() }?.let { put("icon", it) }
        } else widget
        val head = head(own, if (strip) "led-strip-variant" else "lightbulb")
        val slider = slider(head, accent)
        fun dim(v: Float, released: Boolean) {
            val percent = (v * 100).roundToInt()
            val data = JSONObject()
            if (member != null) data.put("target", target)
            if (percent > 0) actions.live(widget, "on", data.put("brightness", percent), released)
            else if (released) actions.live(widget, "off", data, true)
        }
        slider.onMove = { dim(it, false) }
        slider.onCommit = { dim(it, true) }
        var chevron: TextView? = null
        if (member == null && widget.optBoolean("expand", true) && (configured.isNotEmpty() || !strip)) {
            chevron = square("chevron-down") { toggleDrawer(widget) }
            head.line.addView(chevron, head.line.childCount - 1)
        }
        val chosen = member?.optString("color").orEmpty()
        watch(listOf(target)) {
            val s = state(target)
            val color = parseColor(chosen, s.rgb)
            head.name.text = label(own, s)
            head.sub.text = when { !s.available -> "Indisponible"; !s.on -> "Éteint"; s.dimmable -> "${s.brightness} %"; else -> "Allumé" }
            paint(head.icon, s.on, color)
            slider.visibility = if (s.dimmable && widget.optBoolean("slider", true)) View.VISIBLE else View.GONE
            slider.color = color
            if (!slider.dragging) slider.value = s.brightness / 100f
            head.line.alpha = if (s.available) 1f else .45f
            chevron?.visibility = if (configured.isEmpty() && s.list("entity_id").isEmpty()) View.GONE else View.VISIBLE
        }
        return head.line
    }

    box.addView(row(entity, null))
    box.addView(kids, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
    gestures(box, widget)
    val behind = widget.optString("members_bg")
    var shown = emptyList<String>()
    // le thème du widget est repris pour les lignes ajoutées plus tard
    val look = JSONObject(widget.toString())
    val corner = radius * .7f
    watch(listOf(entity)) {
        val members = if (id !in expanded) emptyList()
        else configured.map { it.optString("entity") }.ifEmpty { state(entity).list("entity_id") }
        if (members == shown) return@watch
        shown = members
        kids.removeAllViews()
        // les membres sont ajoutés après coup : leurs lignes s'abonnent à leur tour
        main.post {
            if (members != shown) return@post
            if (members.isNotEmpty()) {
                kids.background = round(alpha(parseColor(behind, Color.WHITE), 31), corner)
                kids.setPadding(context.dp(6), context.dp(2), context.dp(6), context.dp(2))
                (kids.layoutParams as LinearLayout.LayoutParams).topMargin = context.dp(6)
            } else {
                kids.background = null
                kids.setPadding(0, 0, 0, 0)
                (kids.layoutParams as LinearLayout.LayoutParams).topMargin = 0
            }
            themed(look) {
                members.forEach { target ->
                    val member = configured.firstOrNull { it.optString("entity") == target } ?: JSONObject()
                    kids.addView(row(target, member).also { tint(it) }, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = context.dp(2) })
                }
            }
        }
    }
    return box
}

private fun Dashboard.scene(widget: JSONObject): View {
    val all = widget.getString("type") == "allscenes"
    val box = context.row()
    box.minimumHeight = context.dp(56)
    box.setPadding(context.dp(8), context.dp(8), context.dp(8), context.dp(8))
    val colors = if (all) intArrayOf(0x14FFFFFF, 0x14FFFFFF) else parseColor(widget.optString("color"), 0xFF4F7A6A.toInt()).let {
        intArrayOf(it, it, parseColor(widget.optString("color2"), 0xFFD9D3B0.toInt()))
    }
    box.background = Gradient(colors, context.dp(99).toFloat())
    val icon = bubble(widget.optString("icon").ifEmpty { if (all) "dots-horizontal" else "palette" })
    icon.setTextColor(skin.icon ?: 0xFF64B5F6.toInt())
    icon.tag = KEEP
    icon.background = round(skin.iconBg ?: 0x44000000, context.dp(99).toFloat())
    box.addView(icon, LinearLayout.LayoutParams(context.dp(40), context.dp(40)))
    val name = context.text("", 13, bold = true)
    box.addView(name, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = context.dp(10) })
    if (widget.optString("perm") == "pin") box.addView(Mdi.view(context, "lock", 14, 0x88FFFFFF.toInt()))
    gestures(box, widget)
    val entity = widget.optString("entity")
    watch(listOf(entity)) { name.text = if (all) widget.optString("name").ifEmpty { "Toutes les scènes" } else label(widget, state(entity)) }
    return box
}

/* ---------- appareils ---------- */

private fun Dashboard.toggle(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val entity = widget.optString("entity")
    val domain = entity.substringBefore('.')
    val head = head(widget, if (domain == "scene") "palette" else if (domain == "script") "play" else "power")
    box.addView(head.line)
    gestures(box, widget)
    if (widget.optString("secondary_color").isNotEmpty()) (if (widget.optBoolean("swap")) head.name else head.sub).setTextColor(parseColor(widget.optString("secondary_color"), SOFT))
    val free = entity.isEmpty()
    watch(listOf(entity)) {
        val s = state(entity)
        head.name.text = if (free) widget.optString("name") else label(widget, s)
        val momentary = domain in listOf("scene", "script", "button", "input_button")
        head.sub.text = widget.optString("secondary").ifEmpty {
            when { free -> ""; s.state == "unavailable" -> "Indisponible"; momentary -> "Lancer"; s.on -> "Activé"; else -> "Désactivé" }
        }
        head.sub.visibility = if (head.sub.text.isEmpty() || widget.optBoolean("hide_secondary")) View.GONE else View.VISIBLE
        val lit = s.on || (free && (widget.has("color") || skin.icon != null))
        paint(head.icon, lit, parseColor(widget.optString("color"), accent))
        box.alpha = if (!free && s.state == "unavailable") .45f else 1f
    }
    return box
}

private fun Dashboard.cover(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val entity = widget.optString("entity")
    val color = parseColor(widget.optString("color"), BLUE)
    val head = head(widget, "window-shutter")
    val slider = slider(head, color)
    box.addView(head.line)
    val projection = widget.optInt("projection", 0)
    var projected: TextView? = null
    var row: View? = null
    if (widget.optBoolean("buttons", true)) {
        val items = mutableListOf<Pair<String, () -> Unit>>()
        var at = -1
        if (widget.optBoolean("button_open", true)) items.add("Ouvrir" to { actions.send(widget, "open") })
        if (widget.optBoolean("button_stop", true)) items.add("Stop" to { actions.send(widget, "stop") })
        if (projection > 0) { at = items.size; items.add("Projection" to { actions.send(widget, "position", JSONObject().put("position", projection)) }) }
        if (widget.optBoolean("button_close", true)) items.add("Fermer" to { actions.send(widget, "close") })
        val (line, views) = chips(widget, items)
        if (at >= 0) projected = views[at]
        row = line
        box.addView(line)
    }
    gestures(box, widget)
    slider.onCommit = { actions.send(widget, "position", JSONObject().put("position", (it * 100).roundToInt())) }
    watch(listOf(entity)) {
        val s = state(entity)
        val position = s.number("current_position")
        head.name.text = label(widget, s)
        head.sub.text = (if (!s.available) "Indisponible" else if (s.state == "closed") "Fermé" else "Ouvert") +
            (position?.let { " · ${it.roundToInt()} %" } ?: "")
        paint(head.icon, s.state != "closed", color)
        slider.visibility = if (position == null) View.GONE else View.VISIBLE
        if (!slider.dragging) slider.value = ((position ?: 0.0) / 100).toFloat()
        projected?.visibility = if (position == null) View.GONE else View.VISIBLE
        projected?.background = tinted(position?.roundToInt() == projection, color)
        row?.alpha = if (s.available) 1f else .45f
    }
    return box
}

private fun Dashboard.climate(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val entity = widget.optString("entity")
    val head = head(widget, "thermostat")
    var target = 19.0
    var step = 0.5
    var modes = listOf<String>()
    var mode = ""
    val value = context.text("", 18, bold = true)
    value.gravity = Gravity.CENTER
    fun nudge(delta: Int) = actions.send(widget, "temperature", JSONObject().put("temperature", target + delta * step))
    value.setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, 16f)
    fun step(label: String, delta: Int) = context.chip(label) { nudge(delta) }.apply {
        dressed(this, context.dp(99).toFloat())
        setPadding(0, 0, 0, 0)
        setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, sized(widget, 16).toFloat())
        layoutParams = LinearLayout.LayoutParams(context.dp(sized(widget, 32)), context.dp(sized(widget, 32))).apply { leftMargin = context.dp(8) }
    }
    head.line.addView(step("−", -1))
    head.line.addView(value, LinearLayout.LayoutParams(context.dp(52), WRAP_CONTENT))
    head.line.addView(step("+", 1).apply { (layoutParams as LinearLayout.LayoutParams).leftMargin = 0 })
    val cycle = square("power", sized(widget, 32)) {
        if (modes.isNotEmpty()) actions.send(widget, "mode", JSONObject().put("mode", modes[(modes.indexOf(mode) + 1) % modes.size]))
    }
    head.line.addView(cycle)
    box.addView(head.line)
    gestures(box, widget)
    watch(listOf(entity)) {
        val s = state(entity)
        target = s.number("temperature") ?: target
        step = s.number("target_temp_step") ?: 0.5
        modes = s.list("hvac_modes")
        mode = s.state
        head.name.text = label(widget, s)
        head.sub.text = modeName(s.state) + (s.number("current_temperature")?.let { " · ${formatNumber(it)} °C" } ?: "")
        paint(head.icon, s.state != "off" && s.available, parseColor(widget.optString("color"), GREEN))
        value.text = s.number("temperature")?.let { "%.1f".format(it) } ?: "—"
        Mdi.set(cycle, when (s.state) { "off" -> "power"; "auto" -> "autorenew"; "cool" -> "snowflake"; else -> "fire" })
    }
    return box
}

private fun Dashboard.fan(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val entity = widget.optString("entity")
    val head = head(widget, "fan")
    box.addView(head.line)

    val speed = context.row()
    speed.setPadding(0, context.dp(8), 0, 0)
    val slider = Slider(context, false, CYAN)
    slider.fill = skin.slider
    slider.track = skin.track
    speed.addView(slider, LinearLayout.LayoutParams(0, context.dp(sized(widget, 32)), 1f))
    val oscillate = square("arrow-oscillating", sized(widget, 32)) { actions.send(widget, "oscillate") }
    speed.addView(oscillate)
    box.addView(speed)
    slider.onCommit = { actions.send(widget, "percentage", JSONObject().put("percentage", (it * 100).roundToInt())) }

    var presets = listOf<String>()
    var preset = ""
    var angles = listOf<String>()
    val angleEntity = widget.optString("angle_entity")
    var angle = ""
    var mode: TextView? = null
    var angleChip: TextView? = null
    if (widget.optBoolean("extra")) {
        val line = context.row()
        line.setPadding(0, context.dp(8), 0, 0)
        mode = pillButton(widget, "Mode") {
            if (presets.isNotEmpty()) actions.send(widget, "preset", JSONObject().put("preset", presets[(presets.indexOf(preset) + 1) % presets.size]))
        }
        line.addView(mode)
        line.addView(square("arrow-left", sized(widget, 32)) { actions.send(widget, "direction", JSONObject().put("direction", "reverse")) })
        line.addView(square("arrow-right", sized(widget, 32)) { actions.send(widget, "direction", JSONObject().put("direction", "forward")) })
        line.addView(View(context), LinearLayout.LayoutParams(0, 1, 1f))
        if (angleEntity.isNotEmpty()) {
            angleChip = pillButton(widget, "") {
                if (angles.isNotEmpty()) actions.send(widget, "angle", JSONObject().put("option", angles[(angles.indexOf(angle) + 1) % angles.size]))
            }
            line.addView(angleChip)
        }
        box.addView(line)
    }
    gestures(box, widget)
    watch(listOf(entity, angleEntity)) {
        val s = state(entity)
        val percent = if (s.on) s.number("percentage")?.roundToInt() ?: 100 else 0
        head.name.text = label(widget, s)
        head.sub.text = when { !s.available -> "Indisponible"; s.on -> "$percent %"; else -> "Éteint" }
        paint(head.icon, s.on, CYAN)
        if (!slider.dragging) slider.value = percent / 100f
        oscillate.background = round(if (s.attrs.optBoolean("oscillating")) skin.active ?: 0x66FFFFFF else skin.button ?: 0x22FFFFFF, context.dp(12).toFloat())
        presets = s.list("preset_modes")
        preset = s.text("preset_mode")
        mode?.text = preset.ifEmpty { "Mode" }
        angle = state(angleEntity).state
        angles = state(angleEntity).list("options")
        angleChip?.text = angle
    }
    return box
}

private fun Dashboard.plug(widget: JSONObject, inGroup: Boolean): View {
    val entity = widget.optString("entity")
    val power = widget.optString("power_entity")
    val color = parseColor(widget.optString("color"), GREEN)
    val graph = widget.optBoolean("graph") && power.isNotEmpty()
    val box = card(inGroup, if (graph) parseColor(widget.optString("graph_color"), color) else 0, widget.optInt("graph_opacity", 55))
    val head = head(widget, "power-plug")
    box.addView(head.line)
    gestures(box, widget)
    var values = emptyList<Float>()
    fun curve() { (box.background as CardShape).values = if (state(entity).on) values else emptyList() }
    watch(listOf(entity, power)) {
        val s = state(entity)
        val watts = state(power).state.toDoubleOrNull()
        head.name.text = label(widget, s)
        head.sub.text = when { !s.available -> "Indisponible"; !s.on -> "Éteinte"; watts == null -> "Allumée"; else -> "${watts.roundToInt()} W" }
        if (widget.optString("icon").isEmpty()) Mdi.set(head.icon, if (s.on) "power-plug" else "power-plug-off")
        paint(head.icon, s.on, color)
        box.alpha = if (s.available) 1f else .45f
        if (graph) curve()
    }
    (box.background as CardShape).smooth = widget.optString("graph_style") == "smooth"
    if (graph) every(300_000) { actions.history(widget, power) { values = it; curve() } }
    return box
}

private fun Dashboard.vacuum(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val entity = widget.optString("entity")
    val floorEntity = widget.optString("floor_entity")
    val mapEntity = widget.optString("map_entity")
    val rooms = widget.strings("rooms")
    val top = Flow(context, 6)
    box.addView(top, MATCH_PARENT, WRAP_CONTENT)
    var floors = emptyList<String>()
    var status: TextView? = null
    val floorChips = HashMap<String, TextView>()

    if (mapEntity.isNotEmpty()) {
        val holder = Ratio(context, 1f)
        val map = picture(context.dp(10).toFloat()).apply { scaleType = ImageView.ScaleType.FIT_CENTER; background = null }
        holder.addView(map, MATCH_PARENT, MATCH_PARENT)
        box.addView(holder, MATCH_PARENT, WRAP_CONTENT)
        gestures(holder, widget)
        every(10_000) { actions.picture(widget, mapEntity) { map.setImageBitmap(it) } }
    }
    if (rooms.isNotEmpty()) {
        val views = rooms.map { room ->
            val chip = pillButton(widget, "") { actions.send(widget, "room", JSONObject().put("entity", room)) }
            watch(listOf(room)) {
                val s = state(room)
                chip.text = s.name.ifEmpty { room }
                chip.background = tinted(s.on)
            }
            chip
        }
        box.addView(wrap(views), MATCH_PARENT, WRAP_CONTENT)
    }
    val (buttons, _) = chips(widget, listOf(
        "Nettoyer" to { actions.send(widget, "start") },
        "Pause" to { actions.send(widget, "pause") },
        "Base" to { actions.send(widget, "dock") },
    ))
    box.addView(buttons)
    watch(listOf(entity, floorEntity)) {
        val s = state(entity)
        val floor = state(floorEntity)
        val options = floor.list("options")
        if (status == null || options != floors) {
            floors = options
            top.removeAllViews()
            floorChips.clear()
            status = pillButton(widget, "") { actions.gesture(widget, "tap") }.also { top.addView(it, Flow.Span(0)) }
            options.forEach { option ->
                val chip = pillButton(widget, option) { actions.send(widget, "floor", JSONObject().put("option", option)) }
                floorChips[option] = chip
                top.addView(chip, Flow.Span(0))
            }
        }
        status?.text = widget.optString("name").let { if (it.isEmpty()) vacuumName(s.state) else "$it · ${vacuumName(s.state)}" }
        floorChips.forEach { (option, chip) -> chip.background = tinted(option == floor.state) }
    }
    return box
}

/* ---------- média ---------- */

private fun Dashboard.media(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    box.setPadding(context.dp(16), context.dp(16), context.dp(16), context.dp(16))
    val entity = widget.optString("entity")
    var art: ImageView? = null
    var note: TextView? = null
    val compact = widget.optString("media_mode") == "volume"
    if (!compact && widget.optBoolean("art", true)) {
        val holder = Ratio(context, 1f, context.dp(230))
        holder.background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(0xFF5B3A8A.toInt(), 0xFFC2486A.toInt())).apply { cornerRadius = context.dp(18).toFloat() }
        note = Mdi.view(context, "music-note", 80)
        art = picture(context.dp(18).toFloat()).apply { background = null }
        holder.addView(note, MATCH_PARENT, MATCH_PARENT)
        holder.addView(art, MATCH_PARENT, MATCH_PARENT)
        holder.clipToOutline = true
        box.addView(holder, LinearLayout.LayoutParams(context.dp(230), WRAP_CONTENT).apply { gravity = Gravity.CENTER_HORIZONTAL; bottomMargin = context.dp(12) })
        gestures(holder, widget)
    }
    val title = context.text("", 15, bold = true).apply { gravity = Gravity.CENTER }
    val sub = context.text("", 13, SOFT).apply { gravity = Gravity.CENTER }
    if (!compact) {
        box.addView(title, MATCH_PARENT, WRAP_CONTENT)
        box.addView(sub, MATCH_PARENT, WRAP_CONTENT)
        gestures(title, widget)
    }

    val transport = context.row().apply { gravity = Gravity.CENTER; setPadding(0, context.dp(10), 0, context.dp(10)) }
    transport.addView(square("skip-previous", sized(widget, 32)) { actions.send(widget, "previous") })
    val play = square("play", sized(widget, 52), true) { actions.send(widget, "play_pause") }
    transport.addView(play)
    transport.addView(square("skip-next", sized(widget, 32)) { actions.send(widget, "next") })
    if (!compact) box.addView(transport)

    val line = context.row().apply { gravity = Gravity.CENTER_VERTICAL }
    val mute = square("volume-high", sized(widget, 32)) { actions.send(widget, "mute") }
    if (widget.optBoolean("mute_button", true)) line.addView(mute, LinearLayout.LayoutParams(context.dp(sized(widget, 32)), context.dp(sized(widget, 32))))
    val volume = Slider(context, false, accent)
    volume.fill = skin.slider
    volume.track = skin.track
    line.addView(volume, LinearLayout.LayoutParams(0, context.dp(sized(widget, 32)), 1f).apply {
        leftMargin = if (widget.optBoolean("mute_button", true)) context.dp(10) else 0
        rightMargin = context.dp(10)
    })
    var sources = emptyList<String>()
    val pick = square("import", sized(widget, 32)) {
        // source suivante de la liste
        if (sources.isNotEmpty()) actions.send(widget, "source", JSONObject().put("source", sources[(sources.indexOf(state(entity).text("source")) + 1) % sources.size]))
    }
    if (!compact) line.addView(pick)
    else (volume.layoutParams as LinearLayout.LayoutParams).rightMargin = 0
    box.addView(line)
    volume.onCommit = { actions.send(widget, "volume", JSONObject().put("volume", (it * 100).roundToInt())) }

    var track = "?"
    watch(listOf(entity)) {
        val s = state(entity)
        title.text = s.text("media_title").ifEmpty { label(widget, s) }
        sub.text = listOf(s.text("media_artist"), s.text("source")).filter { it.isNotEmpty() }.joinToString(" · ")
            .ifEmpty { if (s.available) s.state else "Indisponible" }
        Mdi.set(play, if (s.state == "playing") "pause" else "play")
        val muted = s.attrs.optBoolean("is_volume_muted")
        Mdi.set(mute, if (muted) "volume-off" else "volume-high")
        if (!volume.dragging) volume.value = (s.number("volume_level") ?: 0.0).toFloat()
        sources = s.list("source_list")
        pick.visibility = if (sources.isEmpty()) View.GONE else View.VISIBLE
        val now = s.text("media_title") + s.state
        if (art != null && now != track) {
            track = now
            art.setImageBitmap(null)
            if (s.state == "playing" || s.state == "paused") actions.picture(widget, entity) { art.setImageBitmap(it) }
        }
    }
    return box
}

private val REMOTE_KEYS = listOf(
    "BACK" to "keyboard-backspace", "HOME" to "home", "MENU" to "menu", "SETTINGS" to "cog", "INFO" to "information-outline",
    "MEDIA_REWIND" to "rewind", "MEDIA_PLAY_PAUSE" to "play-pause", "MEDIA_FAST_FORWARD" to "fast-forward",
    "MEDIA_PREVIOUS" to "skip-previous", "MEDIA_NEXT" to "skip-next", "VOLUME_DOWN" to "volume-minus", "VOLUME_UP" to "volume-plus",
    "VOLUME_MUTE" to "volume-mute", "POWER" to "power",
)

private fun Dashboard.remote(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    box.gravity = Gravity.CENTER_HORIZONTAL
    fun press(command: String) = actions.send(widget, "key", JSONObject().put("command", command))
    fun long(command: String) = actions.send(widget, "key", JSONObject().put("command", command).put("hold", true))
    fun key(icon: String, command: String, size: Int) = Mdi.view(context, icon, sized(widget, size)).apply {
        dressed(this, context.dp(20).toFloat(), 0x12FFFFFF)
        setOnClickListener { press(command) }
        // appui long sur la navigation SRC : la touche reste enfoncée côté Shield
        if (widget.getString("type") == "src_nav" && widget.optBoolean("long_press", true) && command.startsWith("DPAD_")) setOnLongClickListener {
            long(command)
            true
        }
    }
    when (widget.optString("remote_nav", "arrows")) {
        "arrows" -> listOf(
            listOf(null, "chevron-up" to "DPAD_UP", null),
            listOf("chevron-left" to "DPAD_LEFT", "circle-medium" to "DPAD_CENTER", "chevron-right" to "DPAD_RIGHT"),
            listOf(null, "chevron-down" to "DPAD_DOWN", null),
        ).forEach { keys ->
            val line = context.row()
            keys.forEach { pair ->
                val view = pair?.let { key(it.first, it.second, 28) } ?: View(context)
                line.addView(view, LinearLayout.LayoutParams(context.dp(sized(widget, 64)), context.dp(sized(widget, 60))).apply { setMargins(context.dp(3), context.dp(3), context.dp(3), context.dp(3)) })
            }
            box.addView(line, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
        }
        // toute la largeur, et toute la hauteur que la case laisse
        "pad" -> box.addView(touchpad({ press(it) }, { long(it) }, widget.optString("perm") != "pin", widget.getString("type") != "src_nav" || widget.optBoolean("long_press", true)), LinearLayout.LayoutParams(MATCH_PARENT, context.dp(sized(widget, 190)), 1f))
    }
    val wanted = if (widget.has("remote_keys")) widget.strings("remote_keys") else listOf("BACK", "HOME", "MENU", "SETTINGS", "MEDIA_PLAY_PAUSE")
    REMOTE_KEYS.filter { it.first in wanted }.chunked(5).forEachIndexed { index, keys ->
        val line = context.row()
        keys.forEach { (command, icon) -> line.addView(square(icon, sized(widget, 34)) { press(command) }) }
        box.addView(line, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { topMargin = context.dp(if (index == 0) 8 else 6) })
    }
    return box
}

private fun Dashboard.volumeCard(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    box.gravity = Gravity.CENTER_VERTICAL
    val entity = widget.optString("entity")
    val size = sized(widget, 36)
    val line = context.row().apply { gravity = Gravity.CENTER_VERTICAL }
    val mute = square("volume-high", size) { actions.send(widget, "mute") }
    if (widget.optBoolean("mute_button", true)) line.addView(mute)
    val steps = widget.optBoolean("volume_buttons", true)
    if (steps) line.addView(square("volume-minus", size) { actions.send(widget, "volume_down") })
    val slider = Slider(context, false, accent)
    slider.fill = skin.slider
    slider.track = skin.track
    line.addView(slider, LinearLayout.LayoutParams(0, context.dp(size), 1f).apply { leftMargin = context.dp(8) })
    if (steps) line.addView(square("volume-plus", size) { actions.send(widget, "volume_up") })
    val level = context.text("", 13, bold = true).apply { gravity = Gravity.END; minWidth = context.dp(46) }
    if (widget.optBoolean("show_level", true)) line.addView(level, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { leftMargin = context.dp(8) })
    box.addView(line, MATCH_PARENT, WRAP_CONTENT)
    slider.onCommit = { actions.send(widget, "volume", JSONObject().put("volume", (it * 100).roundToInt())) }
    watch(listOf(entity)) {
        val s = state(entity)
        val value = (s.number("volume_level") ?: 0.0).toFloat()
        if (!slider.dragging) slider.value = value
        level.text = "${(value * 100).roundToInt()} %"
        Mdi.set(mute, if (s.attrs.optBoolean("is_volume_muted")) "volume-off" else "volume-high")
        // appareil éteint : la carte s'efface, sa place reste
        val asleep = widget.optBoolean("collapsible") && s.state in listOf("off", "standby", "unavailable", "unknown")
        line.visibility = if (asleep) View.INVISIBLE else View.VISIBLE
        box.alpha = if (asleep) 0f else 1f
    }
    return box
}

private fun Dashboard.srcKeyboard(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    box.gravity = Gravity.CENTER
    val button = pillButton(widget, "⌨  " + widget.optString("name").ifEmpty { "Clavier de la Shield" }) { actions.keyboard(widget) }
    box.addView(button, LinearLayout.LayoutParams(MATCH_PARENT, context.dp(sized(widget, 48))))
    button.gravity = Gravity.CENTER
    var was: Boolean? = null
    var opened = false
    watch(listOf(widget.optString("entity"))) {
        val active = state(widget.optString("entity")).attrs.optBoolean("keyboard_active")
        if (widget.optBoolean("auto_open")) {
            if (active && was == false) { actions.keyboard(widget, true); opened = true }
            else if (!active && opened) { actions.keyboardClose(widget); opened = false }
        }
        was = active
    }
    return box
}

private fun Dashboard.srcPlayer(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    box.setPadding(context.dp(16), context.dp(16), context.dp(16), context.dp(16))
    val entity = widget.optString("entity")
    var art: ImageView? = null
    var holder: View? = null
    if (widget.optBoolean("art", true)) {
        val frame = Ratio(context, 9f / 16f, context.dp(360))
        art = picture(context.dp(14).toFloat()).apply { background = null }
        frame.addView(art, MATCH_PARENT, MATCH_PARENT)
        box.addView(frame, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { bottomMargin = context.dp(10) })
        holder = frame
    }
    val title = context.text("", 17, bold = true).apply { gravity = Gravity.CENTER }
    val under = context.text("", 13, SOFT).apply { gravity = Gravity.CENTER }
    box.addView(title, MATCH_PARENT, WRAP_CONTENT)
    box.addView(under, MATCH_PARENT, WRAP_CONTENT)

    val done = View(context).apply { background = round(skin.slider ?: accent, context.dp(3).toFloat()); pivotX = 0f; scaleX = 0f }
    val bar = android.widget.FrameLayout(context).apply { background = round(skin.track ?: 0x22FFFFFF, context.dp(3).toFloat()) }
    bar.addView(done, MATCH_PARENT, MATCH_PARENT)
    box.addView(bar, LinearLayout.LayoutParams(MATCH_PARENT, context.dp(6)).apply { topMargin = context.dp(10) })

    val transport = context.row().apply { gravity = Gravity.CENTER; setPadding(0, context.dp(10), 0, 0) }
    val previous = square("skip-previous", sized(widget, 40)) { actions.send(widget, "previous") }
    val play = square("play", sized(widget, 52), true) { actions.send(widget, "play_pause") }
    val next = square("skip-next", sized(widget, 40)) { actions.send(widget, "next") }
    transport.addAll(previous, play, next)
    box.addView(transport)

    fun progress() {
        val s = state(entity)
        val duration = s.number("media_duration") ?: 0.0
        var position = s.number("media_position")
        val playing = s.state == "playing" || s.state == "paused"
        bar.visibility = if (playing && duration > 0 && position != null) View.VISIBLE else View.GONE
        if (bar.visibility == View.GONE || position == null) return
        val since = s.number("media_position_updated_at")
        if (s.state == "playing" && since != null) position += System.currentTimeMillis() / 1000.0 - since
        done.scaleX = (position / duration).coerceIn(0.0, 1.0).toFloat()
    }

    var track = "?"
    watch(listOf(entity)) {
        val s = state(entity)
        val playing = s.state == "playing" || s.state == "paused"
        val name = label(widget, s)
        title.text = if (playing) s.text("media_title").ifEmpty { s.text("app_name").ifEmpty { name } } else name
        under.text = if (playing) listOf(s.text("media_artist"), if (s.text("media_title").isEmpty()) "" else s.text("app_name")).filter { it.isNotEmpty() }.joinToString(" · ")
            else if (s.available) "Aucune lecture en cours" else "Indisponible"
        val can = (s.number("supported_features") ?: 0.0).toInt()
        previous.visibility = if (can and 16 != 0) View.VISIBLE else View.GONE
        next.visibility = if (can and 32 != 0) View.VISIBLE else View.GONE
        play.visibility = if (can and (16384 or 1) != 0) View.VISIBLE else View.GONE
        Mdi.set(play, if (s.state == "playing") "pause" else "play")
        transport.visibility = if (playing) View.VISIBLE else View.GONE
        val now = s.text("media_title") + s.state
        if (now != track) {
            track = now
            art?.setImageBitmap(null)
            holder?.visibility = View.GONE
            if (playing && art != null) actions.picture(widget, entity) { art.setImageBitmap(it); holder?.visibility = View.VISIBLE }
        }
        progress()
    }
    every(1000) { progress() }
    return box
}

/**
 * Pavé tactile. Un glissement envoie une direction ; le doigt resté posé la répète, comme une flèche tenue.
 * Un toucher vaut OK, un doigt immobile un appui long sur OK.
 */
private fun Dashboard.touchpad(press: (String) -> Unit, long: (String) -> Unit, repeats: Boolean, longPress: Boolean): View {
    val pad = Mdi.view(context, "gesture-swipe", 30, SOFT)
    pad.background = round(skin.button ?: 0x12FFFFFF, context.dp(22).toFloat())
    val step = context.dp(70)
    val slop = context.dp(18)
    var x = 0f
    var y = 0f
    var moved = false
    var held = false
    var direction = ""
    var count = 0
    val again = object : Runnable {
        override fun run() {
            // garde-fou : jamais de répétition sans fin
            if (direction.isEmpty() || ++count > 150) return
            press(direction)
            pad.postDelayed(this, 160)
        }
    }
    val center = Runnable {
        if (!moved) {
            held = true
            pad.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
            long("DPAD_CENTER")
        }
    }
    fun release() {
        direction = ""
        pad.removeCallbacks(again)
        pad.removeCallbacks(center)
    }
    pad.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
        override fun onViewAttachedToWindow(view: View) = Unit
        override fun onViewDetachedFromWindow(view: View) = release()
    })
    pad.setOnTouchListener { view, event ->
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                release()
                x = event.x; y = event.y; moved = false; held = false
                view.parent.requestDisallowInterceptTouchEvent(true)
                if (longPress && repeats) view.postDelayed(center, 500)
            }
            MotionEvent.ACTION_MOVE, MotionEvent.ACTION_UP -> {
                val dx = event.x - x
                val dy = event.y - y
                // premier pas dès un petit glissement, les suivants tous les `step`
                if (!held && maxOf(abs(dx), abs(dy)) > (if (moved) step else slop)) {
                    direction = if (abs(dx) > abs(dy)) { if (dx > 0) "DPAD_RIGHT" else "DPAD_LEFT" } else { if (dy > 0) "DPAD_DOWN" else "DPAD_UP" }
                    press(direction)
                    x = event.x; y = event.y; moved = true
                    count = 0
                    view.removeCallbacks(center)
                    view.removeCallbacks(again)
                    if (repeats) view.postDelayed(again, 450)
                }
                if (event.actionMasked == MotionEvent.ACTION_UP) {
                    release()
                    if (!moved && !held) press("DPAD_CENTER")
                }
            }
            MotionEvent.ACTION_CANCEL -> release()
        }
        true
    }
    return pad
}

internal fun ViewGroup.addAll(vararg views: View) = views.forEach { addView(it) }
