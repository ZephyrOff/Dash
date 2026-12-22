package dev.dash

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.max
import kotlin.math.min

/* Widgets d'information : heure, date, calendrier, agenda, météo, alarme, consommation, graphique. */

private val FR = Locale.FRANCE
private const val SOFT = 0xCCFFFFFF.toInt()
internal val PALETTE = intArrayOf(0xFF2196F3.toInt(), 0xFFFFC107.toInt(), 0xFF4CAF50.toInt(), 0xFFE91E63.toInt(), 0xFF9C27B0.toInt(), 0xFF00BCD4.toInt())

private val CONDITIONS = mapOf(
    "sunny" to "Ensoleillé", "clear-night" to "Nuit claire", "cloudy" to "Nuageux", "partlycloudy" to "Éclaircies",
    "rainy" to "Pluie", "pouring" to "Averses", "snowy" to "Neige", "snowy-rainy" to "Neige fondue", "fog" to "Brouillard",
    "lightning" to "Orage", "lightning-rainy" to "Orage et pluie", "windy" to "Vent", "windy-variant" to "Vent et nuages",
    "hail" to "Grêle", "exceptional" to "Exceptionnel",
)
private val CONDITION_ICONS = mapOf(
    "sunny" to "weather-sunny", "clear-night" to "weather-night", "cloudy" to "weather-cloudy", "partlycloudy" to "weather-partly-cloudy",
    "rainy" to "weather-rainy", "pouring" to "weather-pouring", "snowy" to "weather-snowy", "snowy-rainy" to "weather-snowy-rainy",
    "fog" to "weather-fog", "lightning" to "weather-lightning", "lightning-rainy" to "weather-lightning-rainy",
    "windy" to "weather-windy", "windy-variant" to "weather-windy-variant", "hail" to "weather-hail", "exceptional" to "alert-circle-outline",
)
private val ALARM_STATES = mapOf(
    "disarmed" to "Désarmée", "armed_home" to "Armée · présent", "armed_away" to "Armée · absent", "armed_night" to "Armée · nuit",
    "armed_vacation" to "Armée · vacances", "armed_custom_bypass" to "Armée", "pending" to "En attente", "arming" to "Activation…",
    "disarming" to "Désactivation…", "triggered" to "Déclenchée", "unavailable" to "Indisponible",
)
private val ALARM_MODES = listOf("arm_home" to "Présent", "arm_away" to "Absent", "arm_night" to "Nuit", "arm_vacation" to "Vacances")

internal fun JSONObject.items(): List<JSONObject> = optJSONArray("items")?.let { a -> (0 until a.length()).map { a.getJSONObject(it) } } ?: emptyList()

internal fun format(pattern: String, date: Date = Date()) = SimpleDateFormat(pattern, FR).format(date)

/** Début d'un événement, en date locale ; null si le texte est illisible. */
internal fun moment(text: String): LocalDateTime? = runCatching {
    when {
        text.length <= 10 -> LocalDate.parse(text).atStartOfDay()
        text.contains("+") || text.endsWith("Z") || text.lastIndexOf('-') > 10 -> OffsetDateTime.parse(text).atZoneSameInstant(ZoneId.systemDefault()).toLocalDateTime()
        else -> LocalDateTime.parse(text)
    }
}.getOrNull()

internal fun Dashboard.title(widget: JSONObject, box: LinearLayout) {
    val name = widget.optString("name")
    if (name.isNotEmpty()) box.addView(context.text(name, 14, bold = true).apply { setPadding(context.dp(4), 0, 0, context.dp(6)) })
}

private fun align(widget: JSONObject) = when (widget.optString("text_align")) {
    "left" -> Gravity.START; "right" -> Gravity.END; else -> Gravity.CENTER_HORIZONTAL
}

/* ---------- heure et date ---------- */

internal fun Dashboard.time(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    box.gravity = align(widget) or Gravity.CENTER_VERTICAL
    val seconds = widget.optBoolean("seconds")
    val pattern = (if (widget.optBoolean("hour12")) "h:mm" else "HH:mm") + (if (seconds) ":ss" else "")
    val view = context.text("", widget.optInt("text_size", 56)).apply {
        typeface = android.graphics.Typeface.create("sans-serif-light", android.graphics.Typeface.NORMAL)
        gravity = align(widget)
    }
    box.addView(view, MATCH_PARENT, WRAP_CONTENT)
    every(if (seconds) 1_000 else 5_000) { view.text = format(pattern) }
    gestures(box, widget)
    return box
}

internal fun Dashboard.date(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    box.gravity = align(widget) or Gravity.CENTER_VERTICAL
    val big = widget.optString("format") == "day"
    val view = context.text("", widget.optInt("text_size", if (big) 56 else 22), bold = !big).apply { gravity = align(widget) }
    val sub = context.text("", 14, SOFT).apply { gravity = align(widget); visibility = if (big) View.VISIBLE else View.GONE }
    box.addView(view, MATCH_PARENT, WRAP_CONTENT)
    box.addView(sub, MATCH_PARENT, WRAP_CONTENT)
    every(30_000) {
        val now = Date()
        when (widget.optString("format")) {
            "short" -> view.text = format("EEE d MMM", now)
            "numeric" -> view.text = format("dd/MM/yyyy", now)
            "weekday" -> view.text = format("EEEE", now).replaceFirstChar { it.uppercase() }
            "day" -> { view.text = format("d", now); sub.text = format("EEEE MMMM yyyy", now) }
            else -> view.text = format("EEEE d MMMM", now).replaceFirstChar { it.uppercase() }
        }
    }
    gestures(box, widget)
    return box
}

/* ---------- calendrier du mois ---------- */

internal fun Dashboard.calendar(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val head = context.text("", 16, bold = true).apply { gravity = Gravity.CENTER }
    box.addView(head, MATCH_PARENT, WRAP_CONTENT)
    val grid = context.column().apply { setPadding(0, context.dp(6), 0, 0) }
    box.addView(grid, MATCH_PARENT, WRAP_CONTENT)
    val busy = HashSet<String>()
    fun draw() {
        val now = Calendar.getInstance(FR)
        head.text = format("MMMM yyyy").replaceFirstChar { it.uppercase() }
        grid.removeAllViews()
        val monday = widget.optString("week_start", "mon") == "mon"
        val names = if (monday) listOf("L", "M", "M", "J", "V", "S", "D") else listOf("D", "L", "M", "M", "J", "V", "S")
        fun cells(texts: List<String>, make: (Int, String) -> TextView) {
            val line = context.row()
            texts.forEachIndexed { i, t -> line.addView(make(i, t), LinearLayout.LayoutParams(0, context.dp(32), 1f)) }
            grid.addView(line, MATCH_PARENT, WRAP_CONTENT)
        }
        cells(names) { _, t -> context.text(t, 12, 0x99FFFFFF.toInt(), bold = true).apply { gravity = Gravity.CENTER } }
        val first = Calendar.getInstance(FR).apply { set(Calendar.DAY_OF_MONTH, 1) }
        val offset = (first.get(Calendar.DAY_OF_WEEK) - (if (monday) Calendar.MONDAY else Calendar.SUNDAY) + 7) % 7
        val days = first.getActualMaximum(Calendar.DAY_OF_MONTH)
        val all = List(offset) { "" } + (1..days).map { it.toString() }
        all.chunked(7).forEach { week ->
            cells(week + List(7 - week.size) { "" }) { _, t ->
                val day = t.toIntOrNull()
                val today = day == now.get(Calendar.DAY_OF_MONTH)
                val key = if (day == null) "" else "%04d-%02d-%02d".format(now.get(Calendar.YEAR), now.get(Calendar.MONTH) + 1, day)
                context.text(t, 14, if (today) Color.WHITE else SOFT, bold = today).apply {
                    gravity = Gravity.CENTER
                    if (today) background = round(accent, context.dp(99).toFloat())
                    else if (key in busy) background = round(alpha(accent, 70), context.dp(99).toFloat())
                }
            }
        }
    }
    draw()
    every(60_000) { draw() }
    if (widget.strings("entities").isNotEmpty()) every(widget.optInt("refresh", 15) * 60_000L) {
        actions.feed(widget) { items ->
            busy.clear()
            items.forEach { e ->
                var d = moment(e.optString("s"))?.toLocalDate() ?: return@forEach
                val end = moment(e.optString("e"))?.toLocalDate() ?: d
                // un événement sur plusieurs jours marque chacun d'eux (la fin d'un événement d'une journée est exclusive)
                val last = if (e.optBoolean("all_day") && end > d) end.minusDays(1) else end
                while (d <= last && d <= end.plusDays(1)) { busy.add(d.toString()); d = d.plusDays(1) }
            }
            draw()
        }
    }
    gestures(box, widget)
    return box
}

/* ---------- agenda ---------- */

internal fun Dashboard.agenda(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    title(widget, box)
    val list = context.column()
    box.addView(list, MATCH_PARENT, WRAP_CONTENT)
    fun message(text: String) { list.removeAllViews(); list.addView(context.text(text, 13, SOFT).apply { setPadding(context.dp(4), context.dp(4), 0, context.dp(4)) }) }
    message("Chargement…")
    every(widget.optInt("refresh", 10) * 60_000L) {
        actions.feed(widget) { items ->
            list.removeAllViews()
            if (items.isEmpty()) return@feed message("Aucun événement à venir")
            val today = LocalDate.now()
            var lastDay: LocalDate? = null
            items.forEach { e ->
                val start = moment(e.optString("s")) ?: return@forEach
                val day = start.toLocalDate()
                if (day != lastDay) {
                    lastDay = day
                    val label = when (day) {
                        today -> "Aujourd'hui"; today.plusDays(1) -> "Demain"
                        else -> format("EEEE d MMMM", Date.from(day.atStartOfDay(ZoneId.systemDefault()).toInstant())).replaceFirstChar { it.uppercase() }
                    }
                    list.addView(context.text(label, 12, 0x99FFFFFF.toInt(), bold = true).apply { setPadding(context.dp(4), context.dp(8), 0, context.dp(2)) })
                }
                val line = context.row().apply { setPadding(context.dp(4), context.dp(3), context.dp(4), context.dp(3)) }
                val hour = if (e.optBoolean("all_day")) "Journée" else "%02d:%02d".format(start.hour, start.minute)
                line.addView(context.text(hour, 13, accent, bold = true), LinearLayout.LayoutParams(context.dp(64), WRAP_CONTENT))
                val labels = context.column()
                labels.addView(context.text(e.optString("t"), 14, bold = true))
                if (e.optString("where").isNotEmpty()) labels.addView(context.text(e.optString("where"), 12, SOFT))
                line.addView(labels, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                list.addView(line, MATCH_PARENT, WRAP_CONTENT)
            }
        }
    }
    gestures(box, widget)
    return box
}

/* ---------- météo ---------- */

internal fun Dashboard.weather(widget: JSONObject, inGroup: Boolean): View {
    val entity = widget.optString("entity")
    val box = card(inGroup)
    val top = context.row()
    val icon = Mdi.view(context, "weather-partly-cloudy", 52, 0xFFFFC107.toInt())
    top.addView(icon, LinearLayout.LayoutParams(context.dp(64), context.dp(64)))
    val labels = context.column()
    val temperature = context.text("", 34, bold = true)
    val condition = context.text("", 14, SOFT)
    labels.addView(temperature)
    labels.addView(condition)
    top.addView(labels, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = context.dp(10) })
    val extra = context.column().apply { gravity = Gravity.END }
    val humidity = context.text("", 13, SOFT)
    val wind = context.text("", 13, SOFT)
    if (widget.optBoolean("details", true)) { extra.addView(humidity); extra.addView(wind); top.addView(extra) }
    box.addView(top, MATCH_PARENT, WRAP_CONTENT)
    val layout = widget.optString("forecast_layout", "icons")
    val forecast = (if (layout == "icons") context.row() else context.column()).apply { setPadding(0, context.dp(10), 0, 0) }
    val mode = widget.optString("forecast", "none")
    if (mode != "none") box.addView(forecast, MATCH_PARENT, WRAP_CONTENT)
    watch(listOf(entity)) {
        val s = state(entity)
        Mdi.set(icon, CONDITION_ICONS[s.state] ?: "weather-partly-cloudy")
        temperature.text = s.number("temperature")?.let { "${formatNumber(it)} ${s.text("temperature_unit").ifEmpty { "°C" }}" } ?: "—"
        condition.text = widget.optString("name").ifEmpty { CONDITIONS[s.state] ?: s.state }
        humidity.text = s.number("humidity")?.let { "${formatNumber(it)} % d'humidité" } ?: ""
        wind.text = s.number("wind_speed")?.let { "${formatNumber(it)} ${s.text("wind_speed_unit").ifEmpty { "km/h" }}" } ?: ""
    }
    fun dayLabel(f: JSONObject): String {
        val at = moment(f.optString("d")) ?: return ""
        return if (mode == "hourly") "%02d h".format(at.hour) else format("EEE", Date.from(at.atZone(ZoneId.systemDefault()).toInstant()))
    }
    if (mode != "none") every(widget.optInt("refresh", 30) * 60_000L) {
        actions.feed(widget) { items ->
            forecast.removeAllViews()
            val highs = items.map { it.optDouble("t") }
            val lows = items.map { it.optDouble("l").takeIf { v -> !v.isNaN() } ?: it.optDouble("t") }
            val floor = (lows + highs).filter { !it.isNaN() }.minOrNull() ?: 0.0
            val ceil = (lows + highs).filter { !it.isNaN() }.maxOrNull() ?: 1.0
            val span = if (ceil > floor) ceil - floor else 1.0
            when (layout) {
                "bars" -> items.forEachIndexed { i, f ->
                    val row = context.row().apply { setPadding(0, context.dp(3), 0, context.dp(3)) }
                    row.addView(context.text(dayLabel(f), 12, SOFT), LinearLayout.LayoutParams(context.dp(40), WRAP_CONTENT))
                    row.addView(Mdi.view(context, CONDITION_ICONS[f.optString("c")] ?: "weather-partly-cloudy", 20, 0xFFFFC107.toInt()), LinearLayout.LayoutParams(context.dp(26), context.dp(26)))
                    row.addView(context.text(lows[i].takeIf { !it.isNaN() }?.let { "${formatNumber(it)}°" } ?: "", 12, SOFT).apply { gravity = Gravity.END }, LinearLayout.LayoutParams(context.dp(34), WRAP_CONTENT))
                    val track = android.widget.FrameLayout(context).apply { background = round(0x22FFFFFF, context.dp(4).toFloat()) }
                    val fill = View(context).apply { background = round(0xFFFFB74D.toInt(), context.dp(4).toFloat()) }
                    track.addView(fill, android.widget.FrameLayout.LayoutParams(0, context.dp(6)))
                    track.addOnLayoutChangeListener { _, l, _, r, _, _, _, _, _ ->
                        val w = r - l
                        val from = ((lows[i] - floor) / span * w).toInt().coerceAtLeast(0)
                        val to = (((highs[i].takeIf { v -> !v.isNaN() } ?: lows[i]) - floor) / span * w).toInt().coerceAtLeast(from + context.dp(6))
                        val lp = fill.layoutParams as android.widget.FrameLayout.LayoutParams
                        if (lp.leftMargin != from || lp.width != to - from) fill.post { fill.layoutParams = (fill.layoutParams as android.widget.FrameLayout.LayoutParams).apply { leftMargin = from; width = to - from } }
                    }
                    row.addView(track, LinearLayout.LayoutParams(0, context.dp(6), 1f).apply { leftMargin = context.dp(6); rightMargin = context.dp(6) })
                    row.addView(context.text(highs[i].takeIf { !it.isNaN() }?.let { "${formatNumber(it)}°" } ?: "", 12, bold = true), LinearLayout.LayoutParams(context.dp(34), WRAP_CONTENT))
                    forecast.addView(row, MATCH_PARENT, WRAP_CONTENT)
                }
                "chart" -> {
                    val chart = Chart(context, ink)
                    chart.series = listOf(0xFF2196F3.toInt() to highs.map { it.toFloat() }, 0xFFFF9800.toInt() to lows.map { it.toFloat() })
                    forecast.addView(chart, MATCH_PARENT, context.dp(110))
                    val days = context.row().apply { setPadding(context.dp(34), context.dp(2), 0, 0) }
                    items.forEach { f -> days.addView(context.text(dayLabel(f), 11, SOFT).apply { gravity = Gravity.CENTER }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f)) }
                    forecast.addView(days, MATCH_PARENT, WRAP_CONTENT)
                }
                else -> items.forEach { f ->
                    val cell = context.column().apply { gravity = Gravity.CENTER_HORIZONTAL }
                    cell.addView(context.text(dayLabel(f), 12, SOFT).apply { gravity = Gravity.CENTER })
                    cell.addView(Mdi.view(context, CONDITION_ICONS[f.optString("c")] ?: "weather-partly-cloudy", 24, 0xFFFFC107.toInt()), LinearLayout.LayoutParams(context.dp(30), context.dp(30)))
                    val high = f.optDouble("t").takeUnless { it.isNaN() }
                    val low = f.optDouble("l").takeUnless { it.isNaN() }
                    cell.addView(context.text(high?.let { "${formatNumber(it)}°" } ?: "", 13, bold = true).apply { gravity = Gravity.CENTER })
                    if (low != null) cell.addView(context.text("${formatNumber(low)}°", 12, SOFT).apply { gravity = Gravity.CENTER })
                    forecast.addView(cell, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                }
            }
        }
    }
    gestures(box, widget)
    return box
}

/* ---------- alarme ---------- */

internal fun Dashboard.alarm(widget: JSONObject, inGroup: Boolean): View {
    val entity = widget.optString("entity")
    val modeEntity = widget.optString("mode_entity")
    val box = card(inGroup)
    val head = context.row()
    val icon = Mdi.view(context, "shield-home", 28)
    val labels = context.column()
    val name = context.text(widget.optString("name").ifEmpty { "Alarme" }, 15, bold = true)
    val status = context.text("", 13, SOFT)
    labels.addView(name)
    labels.addView(status)
    head.addView(icon, LinearLayout.LayoutParams(context.dp(40), context.dp(40)))
    head.addView(labels, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = context.dp(10) })
    box.addView(head, MATCH_PARENT, WRAP_CONTENT)
    val buttons = context.row().apply { setPadding(0, context.dp(8), 0, 0) }
    val modes = context.row().apply { setPadding(0, context.dp(6), 0, 0) }
    box.addView(buttons, MATCH_PARENT, WRAP_CONTENT)
    if (modeEntity.isNotEmpty()) box.addView(modes, MATCH_PARENT, WRAP_CONTENT)
    val wanted = when (widget.optString("arming", "all")) {
        "home_away" -> listOf("arm_home", "arm_away"); "away" -> listOf("arm_away"); "none" -> emptyList()
        else -> ALARM_MODES.map { it.first }
    }
    fun press(action: String, mode: String? = null) {
        val needsCode = state(entity).attrs.let { !it.isNull("code_format") && it.optString("code_format").isNotEmpty() }
        fun go(code: String?) {
            val data = JSONObject()
            mode?.let { data.put("mode", it) }
            code?.let { data.put("code", it) }
            actions.send(widget, action, data)
        }
        if (needsCode) actions.code { go(it) } else go(null)
    }
    watch(listOf(entity, modeEntity)) {
        val s = state(entity)
        val color = when (s.state) { "triggered" -> 0xFFE53935.toInt(); "disarmed" -> 0xFF9E9E9E.toInt(); "pending", "arming", "disarming" -> 0xFFFFC107.toInt(); else -> 0xFF4CAF50.toInt() }
        icon.setTextColor(color)
        Mdi.set(icon, when (s.state) { "disarmed" -> "shield-off"; "triggered" -> "bell-ring"; "pending", "arming" -> "shield-sync"; else -> "shield-lock" })
        status.text = ALARM_STATES[s.state] ?: s.state
        status.setTextColor(color)
        buttons.removeAllViews()
        ALARM_MODES.filter { it.first in wanted }.forEach { (mode, label) ->
            buttons.addView(context.chip(label) { press("arm", mode) }.apply {
                background = round(if (s.state == "armed_${mode.removePrefix("arm_")}") alpha(color, 120) else 0x22FFFFFF, context.dp(99).toFloat()); gravity = Gravity.CENTER
            }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { setMargins(context.dp(2), 0, context.dp(2), 0) })
        }
        buttons.addView(context.chip("Désarmer") { press("disarm") }.apply {
            background = round(if (s.state == "disarmed") alpha(color, 120) else 0x22FFFFFF, context.dp(99).toFloat()); gravity = Gravity.CENTER
        }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { setMargins(context.dp(2), 0, context.dp(2), 0) })
        if (modeEntity.isNotEmpty()) {
            val select = state(modeEntity)
            modes.removeAllViews()
            select.list("options").forEach { option ->
                modes.addView(context.chip(option) { actions.send(widget, "mode", JSONObject().put("option", option)) }.apply {
                    background = round(if (option == select.state) alpha(accent, 150) else 0x22FFFFFF, context.dp(99).toFloat()); gravity = Gravity.CENTER
                }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { setMargins(context.dp(2), 0, context.dp(2), 0) })
            }
        }
    }
    gestures(box, widget)
    return box
}

/* ---------- consommation ---------- */

internal fun Dashboard.energy(widget: JSONObject, inGroup: Boolean): View {
    val total = widget.optString("entity")
    val day = widget.optString("energy_entity")
    val devices = widget.strings("entities")
    val box = card(inGroup)
    val head = context.row()
    head.addView(Mdi.view(context, widget.optString("icon").ifEmpty { "flash" }, 24, 0xFFFFC107.toInt()), LinearLayout.LayoutParams(context.dp(36), context.dp(36)))
    val labels = context.column()
    val value = context.text("", 24, bold = true)
    val sub = context.text(widget.optString("name").ifEmpty { "Consommation" }, 13, SOFT)
    labels.addView(value)
    labels.addView(sub)
    head.addView(labels, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = context.dp(10) })
    val today = context.text("", 14, SOFT)
    head.addView(today)
    if (total.isNotEmpty() || day.isNotEmpty()) box.addView(head, MATCH_PARENT, WRAP_CONTENT)
    val rows = context.column().apply { setPadding(0, context.dp(8), 0, 0) }
    box.addView(rows, MATCH_PARENT, WRAP_CONTENT)
    fun shown(entity: String): String {
        val s = state(entity)
        val n = s.number("value") ?: s.state.toDoubleOrNull()
        return if (!s.available || n == null) "—" else "${formatNumber(n)} ${s.text("unit_of_measurement")}".trim()
    }
    watch(listOf(total, day) + devices) {
        value.text = if (total.isEmpty()) shown(day) else shown(total)
        today.text = if (total.isNotEmpty() && day.isNotEmpty()) shown(day) else ""
        rows.removeAllViews()
        // les barres sont proportionnelles à l'appareil le plus gourmand, dans la même unité
        val numbers = devices.map { state(it).state.toDoubleOrNull() ?: 0.0 }
        val peak = max(numbers.maxOrNull() ?: 0.0, 0.0001)
        devices.forEachIndexed { i, entity ->
            val line = context.column().apply { setPadding(0, context.dp(3), 0, context.dp(3)) }
            val top = context.row()
            top.addView(context.text(state(entity).text("friendly_name").ifEmpty { entity }, 13), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            top.addView(context.text(shown(entity), 13, bold = true))
            line.addView(top, MATCH_PARENT, WRAP_CONTENT)
            val track = View(context).apply { background = round(0x22FFFFFF, context.dp(4).toFloat()) }
            val fill = View(context).apply { background = round(PALETTE[i % PALETTE.size], context.dp(4).toFloat()) }
            val bar = android.widget.FrameLayout(context)
            bar.addView(track, MATCH_PARENT, context.dp(5))
            bar.addView(fill, android.widget.FrameLayout.LayoutParams(0, context.dp(5)))
            bar.addOnLayoutChangeListener { _, l, _, r, _, _, _, _, _ ->
                val wanted = ((r - l) * (min(max(numbers[i], 0.0), peak) / peak)).toInt()
                if (fill.layoutParams.width != wanted) fill.post { fill.layoutParams = fill.layoutParams.apply { width = wanted } }
            }
            line.addView(bar, MATCH_PARENT, context.dp(5))
            rows.addView(line, MATCH_PARENT, WRAP_CONTENT)
        }
    }
    gestures(box, widget)
    return box
}

/* ---------- graphique d'historique ---------- */

internal class Chart(context: Context, private val ink: Int) : View(context) {
    var series: List<Pair<Int, List<Float>>> = emptyList()
        set(value) { field = value; invalidate() }
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { strokeWidth = context.dp(2).toFloat(); style = Paint.Style.STROKE; strokeJoin = Paint.Join.ROUND }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = context.dp(10).toFloat(); color = alpha(ink, 150) }

    override fun onDraw(canvas: Canvas) {
        val values = series.flatMap { it.second }
        if (values.isEmpty()) return
        val low = values.min()
        val high = values.max()
        val span = if (high > low) high - low else 1f
        val left = context.dp(34).toFloat()
        val w = width - left
        val h = height - context.dp(4).toFloat()
        paint.color = 0x22FFFFFF
        paint.strokeWidth = 1f
        for (i in 0..2) canvas.drawLine(left, h * i / 2, width.toFloat(), h * i / 2, paint)
        canvas.drawText(formatNumber(high.toDouble()), 0f, text.textSize, text)
        canvas.drawText(formatNumber(low.toDouble()), 0f, h, text)
        paint.strokeWidth = context.dp(2).toFloat()
        series.forEach { (color, data) ->
            if (data.size < 2) return@forEach
            val path = Path()
            data.forEachIndexed { i, v ->
                val x = left + w * i / (data.size - 1)
                val y = h - h * (v - low) / span
                if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
            }
            paint.color = color
            canvas.drawPath(path, paint)
        }
    }
}

internal fun Dashboard.historyGraph(widget: JSONObject, inGroup: Boolean): View {
    val entities = widget.strings("entities")
    val colors = listOf("color", "color2").map { parseColor(widget.optString(it), 0) }.map { if (it == 0) null else it }
    val box = card(inGroup)
    title(widget, box)
    val chart = Chart(context, ink)
    box.addView(chart, MATCH_PARENT, context.dp(widget.optInt("height", 130)))
    val legend = context.row().apply { setPadding(0, context.dp(6), 0, 0); gravity = Gravity.CENTER_VERTICAL }
    box.addView(legend, MATCH_PARENT, WRAP_CONTENT)
    fun color(i: Int) = colors.getOrNull(i) ?: PALETTE[i % PALETTE.size]
    val loaded = HashMap<Int, List<Float>>()
    fun redraw() { chart.series = loaded.toSortedMap().map { (i, v) -> color(i) to v } }
    every(300_000) {
        entities.forEachIndexed { i, entity -> actions.history(widget, entity) { loaded[i] = it; redraw() } }
    }
    watch(entities) {
        legend.removeAllViews()
        entities.forEachIndexed { i, entity ->
            val s = state(entity)
            legend.addView(View(context).apply { background = round(color(i), context.dp(5).toFloat()) }, LinearLayout.LayoutParams(context.dp(10), context.dp(10)).apply { rightMargin = context.dp(5) })
            legend.addView(context.text("${s.text("friendly_name").ifEmpty { entity }} ${s.state} ${s.text("unit_of_measurement")}".trim(), 12, SOFT, ), LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = context.dp(12) })
        }
    }
    gestures(box, widget)
    return box
}
