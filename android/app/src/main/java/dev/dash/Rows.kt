package dev.dash

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject

/* Widgets à lignes, venus de alex-card : serveurs, interrupteurs, entités, synthèse, contrôles, étiquettes, scènes, onglets. */

private const val SOFT = 0xCCFFFFFF.toInt()
private const val GOOD = 0xFF4CAF50.toInt()
private const val BAD = 0xFFE53935.toInt()
private const val WARN = 0xFFFFA000.toInt()
private const val GREY = 0xFF9E9E9E.toInt()

/** Interrupteur à pilule, dessiné à la main : pas de widget Android à habiller. */
internal class Toggle(context: Context, private val onColor: Int, private val offColor: Int) : View(context) {
    var on = false
        set(value) { field = value; invalidate() }
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)

    override fun onMeasure(w: Int, h: Int) = setMeasuredDimension(context.dp(40), context.dp(24))

    override fun onDraw(canvas: Canvas) {
        val r = height / 2f
        paint.color = if (on) onColor else offColor
        canvas.drawRoundRect(RectF(0f, 0f, width.toFloat(), height.toFloat()), r, r, paint)
        paint.color = Color.WHITE
        val pad = context.dp(3).toFloat()
        canvas.drawCircle(if (on) width - r else r, r, r - pad, paint)
    }
}

/** Une ligne : pastille d'icône, deux textes et, à droite, un contrôle. */
internal class Line(val view: LinearLayout, val icon: IconView, val name: TextView, val sub: TextView)

internal fun Dashboard.line(iconName: String, color: Int, nameText: String, subText: String = ""): Line {
    val row = context.row().apply { setPadding(context.dp(2), context.dp(5), context.dp(2), context.dp(5)) }
    val icon = Mdi.view(context, iconName, 20, color).apply { background = round(alpha(color, 40), context.dp(99).toFloat()) }
    row.addView(icon, LinearLayout.LayoutParams(context.dp(36), context.dp(36)))
    val labels = context.column()
    val name = context.text(nameText, 14, bold = true)
    val sub = context.text(subText, 12, SOFT).apply { visibility = if (subText.isEmpty()) View.GONE else View.VISIBLE }
    labels.addView(name)
    labels.addView(sub)
    row.addView(labels, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = context.dp(10); rightMargin = context.dp(8) })
    return Line(row, icon, name, sub)
}

internal fun Dashboard.pill(label: String, color: Int, filled: Boolean, click: (() -> Unit)? = null) = context.text(label, 12, Color.WHITE, bold = true).apply {
    gravity = Gravity.CENTER
    setPadding(context.dp(10), context.dp(5), context.dp(10), context.dp(5))
    background = round(if (filled) alpha(color, 200) else 0x22FFFFFF, context.dp(99).toFloat())
    if (click != null) setOnClickListener { click() }
}

private fun Dashboard.header(widget: JSONObject, box: LinearLayout, counter: TextView? = null) {
    val name = widget.optString("name")
    if (name.isEmpty() && counter == null) return
    val row = context.row().apply { setPadding(context.dp(4), 0, context.dp(4), context.dp(6)) }
    row.addView(context.text(name, 15, bold = true), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
    counter?.let { row.addView(it) }
    box.addView(row, MATCH_PARENT, WRAP_CONTENT)
}

private fun Dashboard.friendly(entity: String, custom: String = "") =
    custom.ifEmpty { state(entity).text("friendly_name").ifEmpty { entity } }

private fun JSONObject.rows(key: String): List<JSONObject> = optJSONArray(key)?.objects() ?: emptyList()

private fun ago(since: Long): String {
    val seconds = (System.currentTimeMillis() / 1000 - since).coerceAtLeast(0)
    return when {
        since == 0L -> ""
        seconds < 60 -> "à l'instant"
        seconds < 3600 -> "il y a ${seconds / 60} min"
        seconds < 86400 -> "il y a ${seconds / 3600} h"
        else -> "il y a ${seconds / 86400} j"
    }
}

/* ---------- en-tête de pièce ---------- */

internal fun Dashboard.roomHeader(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val head = line(widget.optString("icon").ifEmpty { "sofa" }, accent, widget.optString("name").ifEmpty { "Pièce" }, widget.optString("secondary"))
    box.addView(head.view)
    val chips = context.row().apply { setPadding(0, context.dp(6), 0, 0) }
    box.addView(chips, MATCH_PARENT, WRAP_CONTENT)
    val temp = widget.optString("temp_entity")
    val hum = widget.optString("hum_entity")
    val window = widget.optString("window_entity")
    watch(listOf(temp, hum, window)) {
        chips.removeAllViews()
        fun add(view: View) = chips.addView(view, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = context.dp(6) })
        state(temp).state.toDoubleOrNull()?.let { add(pill("${formatNumber(it)} °C", accent, false)) }
        state(hum).state.toDoubleOrNull()?.let { add(pill("${formatNumber(it)} %", accent, false)) }
        if (window.isNotEmpty() && state(window).available) {
            val open = state(window).state in listOf("on", "open")
            add(pill(if (open) "Ouvert" else "Fermé", if (open) BAD else GOOD, true))
        }
    }
    gestures(box, widget)
    return box
}

/* ---------- serveurs et interrupteurs ---------- */

internal fun Dashboard.servers(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val rows = widget.rows("servers")
    val counter = context.text("", 12, SOFT)
    header(widget, box, counter)
    val online = parseColor(widget.optString("on_color"), GOOD)
    val offline = parseColor(widget.optString("off_color"), GREY)
    val list = context.column()
    box.addView(list, MATCH_PARENT, WRAP_CONTENT)
    watch(rows.map { it.optString("entity") }) {
        list.removeAllViews()
        var up = 0
        rows.forEach { r ->
            val entity = r.optString("entity")
            val on = state(entity).on
            if (on) up++
            val color = if (on) online else offline
            val l = line(r.optString("icon").ifEmpty { "server" }, color, r.optString("name").ifEmpty { friendly(entity) }, r.optString("secondary"))
            l.view.addView(Mdi.view(context, "power", 22, color).apply {
                background = round(alpha(color, 40), context.dp(99).toFloat())
                setOnClickListener { actions.send(widget, "toggle", JSONObject().put("entity", entity)) }
            }, LinearLayout.LayoutParams(context.dp(40), context.dp(40)))
            list.addView(l.view, MATCH_PARENT, WRAP_CONTENT)
        }
        counter.text = "$up/${rows.size} en ligne"
    }
    return box
}

internal fun Dashboard.toggles(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val rows = widget.rows("toggles")
    val counter = context.text("", 12, SOFT)
    header(widget, box, counter)
    val on = parseColor(widget.optString("on_color"), accent)
    val off = parseColor(widget.optString("off_color"), 0xFF666666.toInt())
    val list = context.column()
    box.addView(list, MATCH_PARENT, WRAP_CONTENT)
    watch(rows.map { it.optString("entity") }) {
        list.removeAllViews()
        var count = 0
        rows.forEach { r ->
            val entity = r.optString("entity")
            val active = state(entity).on
            if (active) count++
            val color = parseColor(r.optString("color"), on)
            val l = line(r.optString("icon").ifEmpty { "toggle-switch-outline" }, color, r.optString("name").ifEmpty { friendly(entity) })
            if (!active) l.view.alpha = .55f
            l.view.addView(Toggle(context, on, off).also { it.on = active })
            l.view.setOnClickListener { actions.send(widget, "toggle", JSONObject().put("entity", entity)) }
            list.addView(l.view, MATCH_PARENT, WRAP_CONTENT)
        }
        counter.text = "$count/${rows.size}"
    }
    return box
}

/* ---------- liste d'entités et synthèse ---------- */

private val ALARM_WORDS = mapOf(
    "disarmed" to "Désarmée", "armed_home" to "Armée (présent)", "armed_away" to "Armée (absent)", "armed_night" to "Armée (nuit)",
    "armed_vacation" to "Armée (vacances)", "pending" to "En attente", "arming" to "Activation", "triggered" to "Déclenchée",
)

/** Libellé, couleur et gravité d'un état selon le type de liste. */
private fun describe(type: String, s: State): Triple<String, Int, Boolean> {
    if (!s.available) return Triple("Indisponible", GREY, false)
    return when (type) {
        "lock" -> if (s.state == "locked") Triple("Verrouillé", GOOD, false) else Triple("Déverrouillé", BAD, true)
        "detector" -> if (s.on) Triple("Détecté", WARN, true) else Triple("Rien", GOOD, false)
        "boolean" -> if (s.on) Triple("Actif", GOOD, false) else Triple("Inactif", GREY, false)
        "alarm" -> Triple(ALARM_WORDS[s.state] ?: s.state, when (s.state) { "triggered" -> BAD; "disarmed" -> GREY; "pending", "arming" -> WARN; else -> GOOD }, s.state == "triggered")
        else -> if (s.state == "on" || s.state == "open") Triple("Ouvert", BAD, true) else Triple("Fermé", GOOD, false)
    }
}

internal fun Dashboard.entityLines(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val rows = widget.rows("lines")
    val counter = context.text("${rows.size} au total", 12, SOFT)
    header(widget, box, counter)
    val type = widget.optString("entity_type", "opening")
    val list = context.column()
    box.addView(list, MATCH_PARENT, WRAP_CONTENT)
    var areas = JSONObject()
    fun draw() {
        list.removeAllViews()
        rows.forEach { r ->
            val entity = r.optString("entity")
            val s = state(entity)
            val (word, color, _) = describe(type, s)
            val sub = listOf(areas.optString(entity), ago(s.since)).filter { it.isNotEmpty() }.joinToString(" · ")
            val l = line(r.optString("icon").ifEmpty { "circle-outline" }, parseColor(r.optString("color"), accent), r.optString("name").ifEmpty { friendly(entity) }, sub)
            l.view.addView(pill(word, color, true))
            list.addView(l.view, MATCH_PARENT, WRAP_CONTENT)
        }
    }
    watch(rows.map { it.optString("entity") }) { draw() }
    every(max(widget.optInt("refresh", 60), 1) * 60_000L) {
        actions.feedRaw(widget, null) { areas = it.optJSONObject("areas") ?: JSONObject(); draw() }
    }
    return box
}

internal fun Dashboard.sensorSummary(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    header(widget, box)
    val good = parseColor(widget.optString("on_color"), GOOD)
    val bad = parseColor(widget.optString("off_color"), BAD)
    val cats = widget.rows("categories")
    val list = context.column()
    box.addView(list, MATCH_PARENT, WRAP_CONTENT)
    watch(cats.flatMap { it.strings("entities") }) {
        list.removeAllViews()
        cats.forEach { c ->
            val states = c.strings("entities").map { state(it) }
            val type = c.optString("type", "opening")
            val active = states.count { it.state in listOf("on", "open", "unlocked") }
            val (text, color) = when (type) {
                "alarm" -> states.firstOrNull()?.let { (ALARM_WORDS[it.state] ?: it.state) to describe("alarm", it).second } ?: ("—" to GREY)
                "lock" -> if (active == 0) "Tout verrouillé" to good else "$active déverrouillé(s)" to bad
                "detector" -> if (active == 0) "Aucune détection" to good else "$active détecté(s)" to WARN
                "boolean" -> if (active == 0) "Tout inactif" to GREY else "$active actif(s)" to good
                else -> if (active == 0) "Tout fermé" to good else "$active ouvert(s)" to bad
            }
            val l = line(c.optString("icon").ifEmpty { "shield-outline" }, accent, c.optString("name").ifEmpty { "Catégorie" })
            l.sub.text = text
            l.sub.visibility = View.VISIBLE
            l.sub.setTextColor(color)
            l.view.addView(View(context).apply { background = round(color, context.dp(5).toFloat()) }, LinearLayout.LayoutParams(context.dp(10), context.dp(10)))
            list.addView(l.view, MATCH_PARENT, WRAP_CONTENT)
        }
    }
    return box
}

private fun max(a: Int, b: Int) = if (a > b) a else b

/* ---------- pile de graphiques ---------- */

internal fun Dashboard.multiGraph(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    header(widget, box)
    val entities = widget.strings("entities")
    val color = parseColor(widget.optString("color"), accent)
    entities.forEach { entity ->
        val head = context.row().apply { setPadding(context.dp(2), context.dp(6), context.dp(2), 0) }
        val name = context.text("", 13, bold = true)
        val value = context.text("", 13, SOFT)
        head.addView(name, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        head.addView(value)
        box.addView(head, MATCH_PARENT, WRAP_CONTENT)
        val chart = Chart(context, ink)
        box.addView(chart, MATCH_PARENT, context.dp(widget.optInt("height", 100)))
        watch(listOf(entity)) {
            val s = state(entity)
            name.text = friendly(entity)
            value.text = "${s.state} ${s.text("unit_of_measurement")}".trim()
        }
        every(300_000) { actions.history(widget, entity) { chart.series = listOf(color to it) } }
    }
    return box
}

/* ---------- contrôles (choix, nombres, boutons) ---------- */

internal fun Dashboard.inputs(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    header(widget, box)
    val rows = widget.rows("inputs")
    val list = context.column()
    box.addView(list, MATCH_PARENT, WRAP_CONTENT)
    val rail = widget.optString("chip_style", "separate") == "switch"
    watch(rows.map { it.optString("entity") }) {
        list.removeAllViews()
        rows.forEach { r ->
            val entity = r.optString("entity")
            val domain = entity.substringBefore(".")
            val s = state(entity)
            fun send(action: String, extra: JSONObject.() -> Unit = {}) = actions.send(widget, action, JSONObject().put("entity", entity).apply(extra))
            val l = line(r.optString("icon").ifEmpty { defaultIcon(domain) }, accent, r.optString("name").ifEmpty { friendly(entity) })
            when (domain) {
                "input_select", "select" -> {
                    val chips = context.row()
                    s.list("options").filter { it !in r.strings("exclude") }.forEach { option ->
                        chips.addView(pill(option, accent, option == s.state) { send("option") { put("option", option) } },
                            LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = context.dp(if (rail) 2 else 6) })
                    }
                    if (rail) chips.background = round(0x22FFFFFF, context.dp(99).toFloat())
                    l.view.addView(HorizontalScrollView(context).apply { isHorizontalScrollBarEnabled = false; addView(chips) }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1.4f))
                }
                "input_number", "number", "input_datetime" -> {
                    val shown = if (domain == "input_datetime") s.state.removeSuffix(":00").takeLast(if (s.attrs.optBoolean("has_time")) 5 else 10) else s.state
                    l.view.addView(pill("−", accent, false) { send("step") { put("dir", -1) } })
                    l.view.addView(context.text(shown, 14, bold = true).apply { gravity = Gravity.CENTER; minWidth = context.dp(54) })
                    l.view.addView(pill("+", accent, false) { send("step") { put("dir", 1) } })
                }
                "script", "input_button", "button" -> {
                    val text = r.optString("button_text")
                    l.view.addView(pill(text.ifEmpty { "▶" }, accent, true) { send("press") })
                }
                "switch", "automation", "input_boolean" -> {
                    l.view.addView(Toggle(context, accent, 0xFF666666.toInt()).also { it.on = s.on })
                    l.view.setOnClickListener { send("toggle") }
                }
                else -> l.view.addView(context.text(s.state, 13, SOFT))
            }
            list.addView(l.view, MATCH_PARENT, WRAP_CONTENT)
        }
    }
    return box
}

private fun defaultIcon(domain: String) = when (domain) {
    "script" -> "script-text-outline"; "switch" -> "toggle-switch-outline"; "input_datetime" -> "clock-outline"
    "input_number", "number" -> "numeric"; "input_select", "select" -> "format-list-bulleted"; else -> "tune-variant"
}

/* ---------- étiquettes (choix non exclusifs) ---------- */

internal fun Dashboard.labelChoices(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    header(widget, box)
    val labels = widget.rows("labels")
    val rows = widget.rows("lines")
    val list = context.column()
    box.addView(list, MATCH_PARENT, WRAP_CONTENT)
    var held = JSONObject()
    fun draw() {
        list.removeAllViews()
        rows.forEach { r ->
            val entity = r.optString("entity")
            val l = line(r.optString("icon").ifEmpty { "label-outline" }, accent, r.optString("name").ifEmpty { friendly(entity) })
            val mine = held.optJSONArray(entity)?.let { a -> (0 until a.length()).map { a.getString(it) } } ?: emptyList()
            val chips = context.row()
            labels.forEachIndexed { i, label ->
                val id = label.optString("label_id")
                val color = parseColor(label.optString("color"), PALETTE[i % PALETTE.size])
                chips.addView(pill(label.optString("name").ifEmpty { id }, color, id in mine) {
                    // la puce répond tout de suite ; le serveur confirme au rafraîchissement suivant
                    val now = (mine.toMutableList().also { if (id in it) it.remove(id) else it.add(id) })
                    held.put(entity, JSONArray(now))
                    draw()
                    actions.send(widget, "label", JSONObject().put("entity", entity).put("label", id))
                }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = context.dp(6) })
            }
            l.view.addView(HorizontalScrollView(context).apply { isHorizontalScrollBarEnabled = false; addView(chips) }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1.4f))
            list.addView(l.view, MATCH_PARENT, WRAP_CONTENT)
        }
    }
    draw()
    every(max(widget.optInt("refresh", 10), 1) * 60_000L) {
        actions.feedRaw(widget, null) { held = it.optJSONObject("labels") ?: JSONObject(); draw() }
    }
    return box
}

/* ---------- scènes de dégradé ---------- */

internal fun Dashboard.gradientScenes(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    header(widget, box)
    val list = context.row().apply { gravity = Gravity.CENTER_VERTICAL }
    val scroll = HorizontalScrollView(context).apply { isHorizontalScrollBarEnabled = false; addView(list) }
    box.addView(scroll, MATCH_PARENT, WRAP_CONTENT)
    watch(listOf("sensor.alex_light_studio_gradient_scenes")) {
        list.removeAllViews()
        val scenes = state("sensor.alex_light_studio_gradient_scenes").attrs.optJSONObject("scenes")
        if (scenes == null || scenes.length() == 0) {
            list.addView(context.text("Aucune scène : installe Alex Light Studio et enregistre-en.", 13, SOFT))
            return@watch
        }
        scenes.keys().forEach { name ->
            val stops = scenes.optJSONObject(name)?.optJSONArray("stops")?.objects() ?: emptyList()
            val colors = stops.map { parseColor(it.optString("color"), GREY) }.ifEmpty { listOf(GREY, GREY) }.let { if (it.size == 1) it + it else it }
            val view = context.text(name, 13, Color.WHITE, bold = true).apply {
                gravity = Gravity.CENTER
                setShadowLayer(4f, 0f, 1f, Color.BLACK)
                setPadding(context.dp(16), context.dp(10), context.dp(16), context.dp(10))
                background = GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, colors.toIntArray()).apply { cornerRadius = context.dp(99).toFloat() }
                setOnClickListener { actions.send(widget, "scene", JSONObject().put("name", name)) }
            }
            list.addView(view, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = context.dp(8) })
        }
    }
    return box
}

/* ---------- onglets ---------- */

internal fun Dashboard.tabs(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    header(widget, box)
    val tabs = widget.rows("tabs")
    val style = widget.optString("bar_style", "switch")
    val bar = context.row().apply { setPadding(0, 0, 0, context.dp(8)) }
    val frame = android.widget.FrameLayout(context)
    val pages = tabs.map { tab ->
        Flow(context, 6).also { flow -> tab.optJSONArray("items")?.objects()?.forEach { add(flow, it, true) } }
    }
    val labels = ArrayList<TextView>()
    fun select(index: Int) {
        pages.forEachIndexed { i, p -> p.visibility = if (i == index) View.VISIBLE else View.GONE }
        labels.forEachIndexed { i, l ->
            val on = i == index
            l.background = when (style) {
                "tabs" -> null
                "chips" -> round(if (on) alpha(accent, 200) else 0x22FFFFFF, context.dp(99).toFloat())
                else -> round(if (on) alpha(accent, 220) else 0, context.dp(99).toFloat())
            }
            l.alpha = if (on || style != "tabs") 1f else .6f
            l.paint.isUnderlineText = style == "tabs" && on
        }
    }
    tabs.forEachIndexed { i, tab ->
        val label = context.text(tab.optString("name").ifEmpty { "Onglet ${i + 1}" }, 13, Color.WHITE, bold = true).apply {
            gravity = Gravity.CENTER
            setPadding(context.dp(14), context.dp(7), context.dp(14), context.dp(7))
            setOnClickListener { select(i) }
        }
        labels.add(label)
        bar.addView(label, LinearLayout.LayoutParams(if (style == "switch") 0 else WRAP_CONTENT, WRAP_CONTENT, if (style == "switch") 1f else 0f).apply { rightMargin = context.dp(6) })
        frame.addView(pages[i], MATCH_PARENT, WRAP_CONTENT)
    }
    if (style == "switch") bar.background = round(0x22FFFFFF, context.dp(99).toFloat())
    box.addView(HorizontalScrollView(context).apply { isHorizontalScrollBarEnabled = false; isFillViewport = true; addView(bar) }, MATCH_PARENT, WRAP_CONTENT)
    box.addView(frame, MATCH_PARENT, WRAP_CONTENT)
    if (tabs.isNotEmpty()) select(0)
    return box
}
