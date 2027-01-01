// Fenêtres qui montent du bas : réglage d'une lumière, « Plus d'infos », liste de scènes.
package dev.dash

import android.graphics.Color
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.roundToInt

private val DEFAULT_STOPS = listOf(
    0xFFFFB454.toInt(), 0xFFFF6B6B.toInt(), 0xFFE879F9.toInt(), 0xFFA78BFA.toInt(), 0xFF62B6FF.toInt(),
    0xFF4FE3C1.toInt(), 0xFF8BE36B.toInt(), 0xFFF5E663.toInt(), 0xFFFFD1A1.toInt(),
)

private val ATTRIBUTE_NAMES = linkedMapOf(
    "device_class" to "Type", "unit_of_measurement" to "Unité", "current_temperature" to "Température actuelle",
    "current_humidity" to "Humidité actuelle", "temperature" to "Consigne", "hvac_action" to "Activité",
    "current_position" to "Position", "percentage" to "Vitesse", "preset_mode" to "Mode", "direction" to "Sens",
    "color_temp_kelvin" to "Blanc (K)", "media_title" to "Titre", "media_artist" to "Artiste", "source" to "Source",
    "battery_level" to "Batterie", "fan_speed" to "Puissance",
)

private val INFO_DOMAINS = mapOf("vacuum" to ::vacuumName, "climate" to ::modeName)

private fun stateText(domain: String, s: State): String {
    INFO_DOMAINS[domain]?.let { return it(s.state) }
    s.state.toDoubleOrNull()?.let { return "${formatNumber(it)} ${s.text("unit_of_measurement")}".trim() }
    return when (s.state) {
        "on" -> "Activé"; "off" -> "Désactivé"; "open" -> "Ouvert"; "closed" -> "Fermé"; "home" -> "À la maison"
        "not_home" -> "Absent"; "playing" -> "Lecture"; "paused" -> "En pause"; "idle" -> "Inactif"
        "unavailable" -> "Indisponible"; "unknown" -> "Inconnu"; else -> s.state
    }
}

private fun since(seconds: Long): String {
    val age = System.currentTimeMillis() / 1000 - seconds
    return when {
        seconds <= 0 -> ""
        age < 60 -> "à l'instant"
        age < 3600 -> "il y a ${age / 60} min"
        age < 86400 -> "il y a ${age / 3600} h"
        else -> "il y a ${age / 86400} j"
    }
}

private fun MainActivity.pill(text: String, on: Boolean = false, click: () -> Unit) =
    chip(text, click).apply { if (on) background = round(0x66FFFFFF, dp(99).toFloat()) }

private fun MainActivity.line(views: List<View>, weight: Boolean = true): LinearLayout {
    val row = row().apply { gravity = Gravity.CENTER; isBaselineAligned = false; setPadding(0, dp(10), 0, 0) }
    views.forEach {
        row.addView(it, LinearLayout.LayoutParams(if (weight) 0 else WRAP_CONTENT, WRAP_CONTENT, if (weight) 1f else 0f).apply { setMargins(dp(4), 0, dp(4), 0) })
    }
    return row
}

private fun MainActivity.wrapped(views: List<View>) = Flow(this, 8).apply {
    setPadding(0, dp(10), 0, 0)
    views.forEach { addView(it, Flow.Span(0)) }
}

/** Courbe avec minimum et maximum, rafraîchie à l'ouverture. */
private fun MainActivity.historyView(box: LinearLayout, widget: JSONObject, entity: String) {
    val shape = CardShape(0x12FFFFFF, dp(16).toFloat(), 0xFF29B6F6.toInt())
    shape.smooth = widget.optString("graph_style") == "smooth"
    val graph = View(this).apply { background = shape; visibility = View.GONE }
    val range = text("", 12, 0x99FFFFFF.toInt()).apply { visibility = View.GONE }
    box.addView(graph, LinearLayout.LayoutParams(MATCH_PARENT, dp(110)).apply { topMargin = dp(14) })
    box.addView(range)
    history(widget, entity) { values ->
        if (values.size < 2) return@history
        shape.values = values
        graph.visibility = View.VISIBLE
        val hours = widget.optInt("hours", 24)
        range.text = "Dernières $hours h · de ${formatNumber(values.min().toDouble())} à ${formatNumber(values.max().toDouble())}"
        range.visibility = View.VISIBLE
    }
}

/** « Plus d'infos », comme dans Home Assistant : état, historique, commandes, attributs. */
internal fun MainActivity.moreInfo(source: JSONObject, gesture: String) {
    val config = source.optJSONObject("${gesture}_action")
    val entity = config?.optString("entity").orEmpty()
        .ifEmpty { source.optString("entity") }
        .ifEmpty { source.optString("light_entity") }
        .ifEmpty { source.optString("temp_entity") }
    if (entity.isEmpty()) return
    // copie du widget portant le geste : le serveur en déduit la même entité
    val widget = JSONObject(source.toString()).put("more", gesture)
    val domain = entity.substringBefore('.')
    if (domain == "light") return lightSheet(widget, entity)

    fun current() = State(states[entity])
    val own = if (entity == source.optString("entity")) source.optString("name") else ""
    openSheet(own.ifEmpty { current().name.ifEmpty { entity } }) { box ->
        val value = text("", 34).apply { gravity = Gravity.CENTER; setPadding(0, dp(12), 0, 0) }
        val ago = text("", 13, 0x99FFFFFF.toInt()).apply { gravity = Gravity.CENTER }
        box.addView(value, MATCH_PARENT, WRAP_CONTENT)
        box.addView(ago, MATCH_PARENT, WRAP_CONTENT)

        var image: ImageView? = null
        if (domain == "camera" || domain == "image" || domain == "media_player") {
            val view = ImageView(this).apply { scaleType = ImageView.ScaleType.FIT_CENTER; adjustViewBounds = true }
            image = view
            box.addView(view, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(12) })
            picture(widget, entity) { view.setImageBitmap(it) }
        }

        val controls = column()
        box.addView(controls)
        val readOnly = widget.optString("perm") == "read"
        fun command(action: String, data: JSONObject = JSONObject()) = send(widget, action, data.put("more", gesture))

        fun buildControls() {
            controls.removeAllViews()
            if (readOnly) return
            val s = current()
            when (domain) {
                "switch", "input_boolean" -> controls.addView(line(listOf(pill(if (s.on) "Éteindre" else "Allumer", s.on) { command("toggle") })))
                "scene", "script", "button", "input_button" -> controls.addView(line(listOf(pill("Lancer") { command("toggle") })))
                "cover" -> {
                    controls.addView(line(listOf(pill("Ouvrir") { command("open") }, pill("Stop") { command("stop") }, pill("Fermer") { command("close") })))
                    s.number("current_position")?.let { position ->
                        val slider = Slider(this, false, 0xFF2196F3.toInt()).apply { this.value = (position / 100).toFloat() }
                        slider.onCommit = { command("position", JSONObject().put("position", (it * 100).roundToInt())) }
                        controls.addView(slider, LinearLayout.LayoutParams(MATCH_PARENT, dp(52)).apply { topMargin = dp(12) })
                    }
                }
                "fan" -> {
                    controls.addView(line(listOf(
                        pill(if (s.on) "Éteindre" else "Allumer", s.on) { command("toggle") },
                        pill("Oscillation", s.attrs.optBoolean("oscillating")) { command("oscillate") },
                    )))
                    val slider = Slider(this, false, 0xFF29B6F6.toInt()).apply { this.value = if (s.on) ((s.number("percentage") ?: 100.0) / 100).toFloat() else 0f }
                    slider.onCommit = { command("percentage", JSONObject().put("percentage", (it * 100).roundToInt())) }
                    controls.addView(slider, LinearLayout.LayoutParams(MATCH_PARENT, dp(52)).apply { topMargin = dp(12) })
                    controls.addView(wrapped(s.list("preset_modes").map { preset ->
                        pill(preset, preset == s.text("preset_mode")) { command("preset", JSONObject().put("preset", preset)) }
                    }))
                }
                "climate" -> {
                    val target = s.number("temperature")
                    val step = s.number("target_temp_step") ?: 0.5
                    if (target != null) {
                        val shown = text("%.1f °C".format(target), 26, bold = true)
                        controls.addView(line(listOf(
                            pill("−") { command("temperature", JSONObject().put("temperature", target - step)) },
                            shown,
                            pill("+") { command("temperature", JSONObject().put("temperature", target + step)) },
                        ), weight = false))
                    }
                    controls.addView(wrapped(s.list("hvac_modes").map { mode ->
                        pill(modeName(mode), mode == s.state) { command("mode", JSONObject().put("mode", mode)) }
                    }))
                }
                "media_player" -> {
                    controls.addView(line(listOf(
                        pill("Précédent") { command("previous") },
                        pill(if (s.state == "playing") "Pause" else "Lecture") { command("play_pause") },
                        pill("Suivant") { command("next") },
                        pill("Marche/arrêt") { command("power") },
                    )))
                    val slider = Slider(this, false, 0xFF2196F3.toInt()).apply { this.value = (s.number("volume_level") ?: 0.0).toFloat() }
                    slider.onCommit = { command("volume", JSONObject().put("volume", (it * 100).roundToInt())) }
                    controls.addView(slider, LinearLayout.LayoutParams(MATCH_PARENT, dp(52)).apply { topMargin = dp(12) })
                    controls.addView(wrapped(s.list("source_list").map { name ->
                        pill(name, name == s.text("source")) { command("source", JSONObject().put("source", name)) }
                    }))
                }
                "vacuum" -> controls.addView(line(listOf(
                    pill("Nettoyer") { command("start") }, pill("Pause") { command("pause") },
                    pill("Base") { command("dock") }, pill("Localiser") { command("locate") },
                )))
                "select", "input_select" -> controls.addView(wrapped(s.list("options").map { option ->
                    pill(option, option == s.state) { command("option", JSONObject().put("option", option)) }
                }))
            }
        }

        if (domain in listOf("sensor", "binary_sensor", "number", "input_number", "climate", "switch", "input_boolean", "cover", "fan", "person", "device_tracker"))
            historyView(box, widget, entity)

        val details = column().apply { setPadding(0, dp(12), 0, 0) }
        box.addView(details)

        var seen = ""
        fun refresh() {
            val s = current()
            value.text = stateText(domain, s)
            ago.text = since(s.since)
            val key = s.state + s.attrs
            if (key == seen) return
            seen = key
            buildControls()
            details.removeAllViews()
            ATTRIBUTE_NAMES.forEach { (name, label) ->
                if (s.attrs.has(name) && !s.attrs.isNull(name)) {
                    val row = row().apply { setPadding(dp(4), dp(4), dp(4), dp(4)) }
                    row.addView(text(label, 13, 0x99FFFFFF.toInt()), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
                    val shown = s.attrs.optString(name)
                    row.addView(text(shown, 13).apply { maxWidth = dp(280) })
                    details.addView(row)
                }
            }
        }
        refresh()
        sheetUpdate = { refresh() }
    }
    sheetEntity = entity
}

/** Réglage d'une lumière : intensité, couleur, blanc et, pour une bande, dégradé. */
internal fun MainActivity.openLight(source: JSONObject) {
    if (source.optString("perm") == "read") return toast("Lecture seule sur cette tablette.")
    val entity = source.optString("target").ifEmpty {
        if (source.getString("type") == "lightall") {
            val list = source.strings("entities")
            list.firstOrNull { State(states[it]).on } ?: list.firstOrNull().orEmpty()
        } else source.optString("entity")
    }
    if (entity.isNotEmpty()) lightSheet(source, entity)
}

private fun MainActivity.lightSheet(widget: JSONObject, entity: String) {
    fun current() = State(states[entity])
    val first = current()
    val more = widget.optString("more")
    // seulement le bandeau du widget lui-même, ouvert directement ou par « Plus d'infos »
    val type = widget.getString("type")
    val strip = !widget.has("target") && entity == widget.optString("entity") && (type == "strip" || (type == "light" && widget.optBoolean("gradient")))
    val readOnly = widget.optString("perm") == "read"
    // bandeau avec des membres : un point par membre, et chaque point règle sa lumière
    val segments = if (strip) widget.optJSONArray("members")?.objects().orEmpty().filter { it.optString("entity").startsWith("light.") } else emptyList()
    val ids = segments.map { it.optString("entity") }
    val modes = buildList {
        if (strip) add("grad" to "gradient-horizontal")
        if (first.dimmable) add("bri" to "brightness-6")
        if (first.hasColor) add("color" to "palette")
        if (first.hasTemperature) add("temp" to "thermometer")
        add("info" to "information-outline")
    }.filter { !readOnly || it.first == "info" }
    val low = first.number("min_color_temp_kelvin") ?: 2000.0
    val high = first.number("max_color_temp_kelvin") ?: 6500.0
    val together = widget.getString("type") == "lightall" && more.isEmpty()
    val title = if (together) widget.optString("name").ifEmpty { "Toutes les lumières" }
        else widget.optString("name").takeIf { !it.isNullOrEmpty() && (widget.has("target") || entity == widget.optString("entity")) } ?: first.name

    /** La cible du réglage : membre d'un groupe, entité de « Plus d'infos », ou le widget lui-même. */
    fun data() = JSONObject().apply {
        if (more.isNotEmpty()) put("more", more)
        if (widget.has("target")) put("target", widget.getString("target"))
    }

    openSheet(title) { box ->
        val value = text("", 38).apply { gravity = Gravity.CENTER; isSingleLine = true; ellipsize = android.text.TextUtils.TruncateAt.END }
        box.addView(value, MATCH_PARENT, dp(58))
        val stage = FrameLayout(this)
        val dial = minOf(dp(320), resources.displayMetrics.widthPixels - dp(56), resources.displayMetrics.heightPixels * 45 / 100).coerceAtLeast(dp(180))
        box.addView(stage, MATCH_PARENT, dial)
        val brightness = Slider(this, true, first.rgb)
        val wheel = Wheel(this)
        val temperature = Slider(this, true, 0, intArrayOf(0xFFFF8A1E.toInt(), 0xFFFFF4E8.toInt(), 0xFFC4DAFF.toInt()))
        val info = column().apply { gravity = Gravity.CENTER_HORIZONTAL }
        stage.addView(brightness, FrameLayout.LayoutParams(dial * 130 / 320, MATCH_PARENT, Gravity.CENTER))
        stage.addView(wheel, FrameLayout.LayoutParams(dial, dial, Gravity.CENTER))
        stage.addView(temperature, FrameLayout.LayoutParams(dial * 130 / 320, MATCH_PARENT, Gravity.CENTER))
        stage.addView(info, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))

        // dégradé : une pastille par point ; la roue règle le point choisi
        val count = widget.optInt("points", if (type == "strip") widget.optInt("segments", 3) else 5).coerceIn(2, 9)
        /** Couleur actuelle d'un membre, s'il en annonce une. */
        fun shade(i: Int) = State(states[ids[i]]).takeIf { it.on && it.attrs.has("rgb_color") }?.rgb
        val names = segments.mapIndexed { i, m -> m.optString("name").ifEmpty { State(states[ids[i]]).name.ifEmpty { ids[i] } } }
        val seen = MutableList(ids.size) { shade(it) }
        val stops = if (ids.isNotEmpty()) MutableList(ids.size) { seen[it] ?: DEFAULT_STOPS[it % DEFAULT_STOPS.size] }
            else gradients[entity]?.takeIf { it.size == count }
                ?: MutableList(count) { gradients[entity]?.getOrNull(it) ?: DEFAULT_STOPS[it % DEFAULT_STOPS.size] }.also { gradients[entity] = it }
        var point = 0
        val bar = View(this)
        val dots = column().apply { gravity = Gravity.CENTER_HORIZONTAL; setPadding(0, dp(10), 0, 0) }
        box.addView(bar, LinearLayout.LayoutParams(MATCH_PARENT, dp(28)).apply { topMargin = dp(10) })
        box.addView(dots)

        var mode = modes.first().first
        val buttons = row().apply { gravity = Gravity.CENTER; setPadding(0, dp(14), 0, 0) }
        val tabs = HashMap<String, TextView>()

        lateinit var refresh: () -> Unit
        fun drawStops() {
            // un dégradé demande au moins deux couleurs
            bar.background = Gradient((if (stops.size == 1) stops + stops else stops).toIntArray(), dp(12).toFloat())
            if (mode == "grad" && ids.isNotEmpty()) value.text = names[point]
            dots.removeAllViews()
            stops.forEachIndexed { i, color ->
                val dot = text("${i + 1}", 13, Color.BLACK, true).apply {
                    gravity = Gravity.CENTER
                    background = round(color, dp(99).toFloat(), if (i == point) dp(3) else 0, Color.WHITE)
                    setOnClickListener { point = i; wheel.selected = i; wheel.show(stops[i]); drawStops() }
                }
                // sept pastilles par ligne
                if (i % 7 == 0) dots.addView(row().apply { gravity = Gravity.CENTER; setPadding(0, if (i > 0) dp(6) else 0, 0, 0) })
                (dots.getChildAt(dots.childCount - 1) as LinearLayout).addView(dot, LinearLayout.LayoutParams(dp(38), dp(38)).apply { setMargins(dp(3), 0, dp(3), 0) })
            }
            if (mode == "grad") wheel.marks = stops
        }

        var shownInfo = false
        refresh = {
            val s = current()
            val busy = brightness.dragging || temperature.dragging || wheel.dragging
            // une couleur changée ailleurs déplace son point
            var moved = false
            if (!wheel.dragging) ids.indices.forEach { i ->
                val now = shade(i)
                if (now != seen[i]) {
                    seen[i] = now
                    if (now != null) { stops[i] = now; moved = true }
                }
            }
            if (moved) drawStops()
            value.textSize = if (mode == "grad" && ids.isNotEmpty()) 24f else 38f
            if (!busy) value.text = when {
                mode == "temp" -> s.number("color_temp_kelvin")?.let { "${it.roundToInt()} K" } ?: "Blanc"
                mode == "grad" -> if (ids.isEmpty()) "${stops.size} points" else names[point]
                s.on -> "${s.brightness} %"
                else -> "Éteint"
            }
            brightness.visibility = if (mode == "bri") View.VISIBLE else View.GONE
            wheel.visibility = if (mode == "color" || mode == "grad") View.VISIBLE else View.GONE
            temperature.visibility = if (mode == "temp") View.VISIBLE else View.GONE
            info.visibility = if (mode == "info") View.VISIBLE else View.GONE
            bar.visibility = if (mode == "grad") View.VISIBLE else View.GONE
            dots.visibility = bar.visibility
            wheel.marks = if (mode == "grad") stops else null
            wheel.selected = point
            brightness.color = s.rgb
            if (!brightness.dragging) brightness.value = s.brightness / 100f
            if (!wheel.dragging) wheel.show(if (mode == "grad") stops[point] else s.rgb)
            if (!temperature.dragging) temperature.value = (((s.number("color_temp_kelvin") ?: low) - low) / (high - low)).toFloat()
            tabs.forEach { (key, button) -> button.background = round(if (key == mode) 0x55FFFFFF else 0x14FFFFFF, dp(99).toFloat()) }
            if (mode == "info") {
                value.text = if (s.on) "Allumé" else if (s.available) "Éteint" else "Indisponible"
                if (!shownInfo) {
                    shownInfo = true
                    info.addView(text(since(s.since), 13, 0x99FFFFFF.toInt()).apply { gravity = Gravity.CENTER }, MATCH_PARENT, WRAP_CONTENT)
                    historyView(info, JSONObject(widget.toString()).apply { if (more.isEmpty()) put("more", "hold") }, entity)
                }
            }
        }

        fun dim(v: Float, released: Boolean) {
            val percent = (v * 100).roundToInt()
            value.text = "$percent %"
            if (percent > 0) live(widget, "on", data().put("brightness", percent), released)
            else if (released) live(widget, "off", data(), true)
        }
        fun white(v: Float, released: Boolean) {
            val kelvin = (low + v * (high - low)).roundToInt()
            value.text = "$kelvin K"
            live(widget, "on", data().put("kelvin", kelvin), released)
        }
        fun tint(c: Int, released: Boolean) {
            if (mode == "grad") {
                stops[point] = c
                drawStops()
                if (ids.isNotEmpty()) {
                    live(widget, "on", data().put("target", ids[point]).put("rgb", JSONArray(listOf(Color.red(c), Color.green(c), Color.blue(c)))), released)
                    return
                }
                // Zigbee2MQTT reçoit le dégradé complet : envoi au relâchement seulement
                if (released) send(widget, "gradient", data().put("colors", JSONArray(stops.map { "#%06x".format(it and 0xFFFFFF) })))
                return
            }
            live(widget, "on", data().put("rgb", JSONArray(listOf(Color.red(c), Color.green(c), Color.blue(c)))), released)
        }
        brightness.onMove = { dim(it, false) }
        brightness.onCommit = { dim(it, true) }
        temperature.onMove = { white(it, false) }
        temperature.onCommit = { white(it, true) }
        wheel.onPick = { point = it; drawStops() }
        wheel.onMove = { tint(it, false) }
        wheel.onCommit = { tint(it, true) }

        fun button(icon: String, click: () -> Unit) = Mdi.view(this, icon, 22).apply {
            setOnClickListener { click() }
            buttons.addView(this, LinearLayout.LayoutParams(dp(50), dp(50)).apply { setMargins(dp(6), 0, dp(6), 0) })
        }
        if (!readOnly) button("power") { send(widget, "toggle", data()) }.background = round(0x33FFFFFF, dp(99).toFloat())
        modes.forEach { (key, icon) -> tabs[key] = button(icon) { mode = key; refresh() } }
        box.addView(buttons)
        drawStops()
        refresh()
        sheetUpdate = { refresh() }
    }
    sheetEntity = entity
    sheetAlso = ids.toSet()
}

/** Toutes les scènes proposées par le widget. */
internal fun MainActivity.openScenes(widget: JSONObject) {
    val list = widget.strings("entities")
    openSheet(widget.optString("name").ifEmpty { "Scènes" }) { box ->
        if (list.isEmpty()) box.addView(text("Aucune scène choisie dans le panneau Dash.", 14))
        list.chunked(2).forEach { pair ->
            val views = pair.map { entity ->
                pill(State(states[entity]).name.ifEmpty { entity }) {
                    closeSheet()
                    send(widget, "scene", JSONObject().put("entity", entity))
                }
            }
            box.addView(line(views + if (pair.size < 2) listOf(View(this)) else emptyList()))
        }
    }
}
