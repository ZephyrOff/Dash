package dev.dash

import android.graphics.Color
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject
import java.time.Instant

/* Widgets Atom (résolveur DNS filtrant) : les données viennent des entités de l'intégration Atom. */

private const val SOFT = 0xCCFFFFFF.toInt()
private const val GOOD = 0xFF4CAF50.toInt()
private const val BAD = 0xFFE53935.toInt()
private const val WARN = 0xFFFFA000.toInt()
private const val GREY = 0xFF9E9E9E.toInt()
private const val ATOM = 0xFF0B9BC4.toInt()

private fun count(n: Double?, digits: Int = 0) = if (n == null) "–" else "%,.${digits}f".format(java.util.Locale.FRANCE, n)

private fun left(ms: Long): String {
    val s = (ms / 1000).coerceAtLeast(0)
    return when {
        s < 90 -> "$s s"; s < 5400 -> "${(s + 30) / 60} min"; s < 129600 -> "${(s + 1800) / 3600} h"; else -> "${(s + 43200) / 86400} j"
    }
}

private fun Dashboard.pausedUntil(): Long? {
    val text = state("sensor.atom_pause_until").state
    val at = runCatching { Instant.parse(text).toEpochMilli() }.getOrNull() ?: return null
    return at.takeIf { it > System.currentTimeMillis() }
}

private fun Dashboard.press(widget: JSONObject, button: String) = actions.send(widget, "press", JSONObject().put("entity", button))

private fun Dashboard.heading(widget: JSONObject, box: LinearLayout, fallback: String, sub: String = ""): TextView {
    val title = if (widget.has("name")) widget.optString("name") else fallback
    val right = context.text(sub, 12, SOFT)
    if (title.isNotEmpty()) {
        val row = context.row().apply { setPadding(context.dp(2), 0, context.dp(2), context.dp(8)) }
        row.addView(context.text(title, 15, bold = true), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        row.addView(right)
        box.addView(row, MATCH_PARENT, WRAP_CONTENT)
    }
    return right
}

private fun Dashboard.dot(color: Int) = View(context).apply { background = round(color, context.dp(5).toFloat()) }

private fun Dashboard.tile(value: String, label: String) = context.column().apply {
    background = round(0x22FFFFFF, context.dp(8).toFloat())
    setPadding(context.dp(10), context.dp(8), context.dp(10), context.dp(8))
    addView(context.text(value, 20, bold = true))
    addView(context.text(label, 12, SOFT))
}

/* ---------- statistiques ---------- */

internal fun Dashboard.atomStats(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    heading(widget, box, "Atom", "dernières 24 h")
    val tiles = context.row()
    box.addView(tiles, MATCH_PARENT, WRAP_CONTENT)
    val chart = object : View(context) {
        var hours: List<Pair<Double, Double>> = emptyList()
        val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
        override fun onDraw(canvas: android.graphics.Canvas) {
            if (hours.isEmpty()) return
            val peak = maxOf(10.0, hours.maxOf { it.first })
            val w = width / hours.size.toFloat()
            hours.forEachIndexed { i, (total, blocked) ->
                val h = (height * (total / peak)).toFloat().coerceAtLeast(2f)
                paint.color = alpha(ATOM, 200)
                canvas.drawRect(i * w + 1, height - h, (i + 1) * w - 1, height.toFloat(), paint)
                paint.color = alpha(BAD, 220)
                if (total > 0) canvas.drawRect(i * w + 1, height - h * (blocked / total).toFloat(), (i + 1) * w - 1, height.toFloat(), paint)
            }
        }
    }
    val compact = widget.optBoolean("compact")
    if (widget.optBoolean("show_chart", true) && !compact) box.addView(chart, LinearLayout.LayoutParams(MATCH_PARENT, context.dp(64)).apply { topMargin = context.dp(10) })
    watch(listOf("sensor.atom_queries", "sensor.atom_blocked_percent", "sensor.atom_latency", "sensor.atom_cache_hit", "sensor.atom_hourly")) {
        tiles.removeAllViews()
        fun number(id: String) = state(id).state.toDoubleOrNull()
        val items = buildList {
            add(count(number("sensor.atom_queries")) to "requêtes")
            add((number("sensor.atom_blocked_percent")?.let { count(it, 1) + " %" } ?: "–") to "bloquées")
            if (!compact) {
                add((number("sensor.atom_latency")?.let { count(it) + " ms" } ?: "–") to "latence")
                add((number("sensor.atom_cache_hit")?.let { count(it) + " %" } ?: "–") to "du cache")
            }
        }
        items.forEach { (v, l) -> tiles.addView(tile(v, l), LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { rightMargin = context.dp(6) }) }
        val hours = state("sensor.atom_hourly").attrs.optJSONArray("hours")
        chart.hours = hours?.let { a -> (0 until a.length()).map { i -> a.getJSONArray(i).let { it.getDouble(0) to it.getDouble(1) } } } ?: emptyList()
        chart.invalidate()
    }
    return box
}

/* ---------- cluster, santé, upstreams ---------- */

internal fun Dashboard.atomCluster(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val right = heading(widget, box, "Cluster Atom")
    val list = context.column()
    box.addView(list, MATCH_PARENT, WRAP_CONTENT)
    watch(listOf("sensor.atom_nodes_online")) {
        list.removeAllViews()
        val s = state("sensor.atom_nodes_online")
        val nodes = s.attrs.optJSONArray("nodes")?.objects() ?: emptyList()
        right.text = if (s.attrs.has("total")) "${s.state}/${s.attrs.optInt("total")} en ligne" else ""
        val latest = nodes.map { it.optString("version") }.filter { it.isNotEmpty() }.maxWithOrNull(compareBy { v -> v.split(".").map { it.toIntOrNull() ?: 0 }.fold(0L) { a, b -> a * 1000 + b } })
        nodes.forEach { n ->
            val ok = n.optBoolean("ok")
            val color = if (!ok) BAD else if (n.has("dns_ok") && !n.optBoolean("dns_ok")) WARN else GOOD
            val bits = mutableListOf(if (n.optBoolean("self")) "ce nœud" else if (ok) "${n.optInt("latency_ms")} ms" else "injoignable")
            if (ok && n.optInt("behind_ops") > 0) bits.add("${n.optInt("behind_ops")} modif. en attente")
            if (n.has("dns_ok") && !n.optBoolean("dns_ok")) bits.add("DNS arrêté")
            val l = line("server", color, n.optString("name"), bits.joinToString(" · "))
            n.optString("version").takeIf { it.isNotEmpty() }?.let { v -> l.view.addView(pill(v, if (v != latest) WARN else GREY, v != latest)) }
            list.addView(l.view, MATCH_PARENT, WRAP_CONTENT)
        }
        if (nodes.isEmpty()) list.addView(context.text("Aucune donnée", 13, SOFT))
    }
    return box
}

internal fun Dashboard.atomHealth(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val right = heading(widget, box, "Santé")
    val list = context.column()
    box.addView(list, MATCH_PARENT, WRAP_CONTENT)
    watch(listOf("sensor.atom_problems")) {
        list.removeAllViews()
        val problems = state("sensor.atom_problems").attrs.optJSONArray("problems")?.objects() ?: emptyList()
        right.text = if (problems.isEmpty()) "" else "${problems.size} alerte${if (problems.size > 1) "s" else ""}"
        box.visibility = if (widget.optBoolean("hide_when_ok") && problems.isEmpty()) View.GONE else View.VISIBLE
        problems.forEach { p ->
            val bad = p.optString("level") == "bad"
            val l = line(if (bad) "alert-circle" else "alert", if (bad) BAD else WARN, p.optString("scope"), p.optString("text"))
            l.view.addView(pill(if (bad) "important" else "à surveiller", if (bad) BAD else WARN, true))
            list.addView(l.view, MATCH_PARENT, WRAP_CONTENT)
        }
        if (problems.isEmpty()) list.addView(pill("Tout va bien", GOOD, true), LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
    }
    return box
}

internal fun Dashboard.atomUpstreams(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    heading(widget, box, "Upstreams", "ordre de priorité")
    val list = context.column()
    box.addView(list, MATCH_PARENT, WRAP_CONTENT)
    // les upstreams sont repérés par leur attribut atom_role : on relit leurs états à intervalle régulier
    every(5_000) {
        list.removeAllViews()
        val ups = upstreams().sortedBy { it.second.attrs.optInt("order") }
        ups.forEach { (_, s) ->
            val a = s.attrs
            val on = s.on
            val color = if (!a.optBoolean("enabled", true)) GREY else if (on) GOOD else BAD
            val l = line("arrow-up-bold-network-outline", color, a.optString("name"), a.optString("address") + if (a.optBoolean("enabled", true)) "" else " · désactivé")
            if (a.optBoolean("backup")) l.view.addView(pill("secours", WARN, true), LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = context.dp(6) })
            l.view.addView(pill(if (on && a.has("latency_ms")) "${a.optInt("latency_ms")} ms" else "–", GREY, false))
            list.addView(l.view, MATCH_PARENT, WRAP_CONTENT)
        }
        if (ups.isEmpty()) list.addView(context.text("Aucun upstream", 13, SOFT))
    }
    return box
}

/* ---------- filtrage, pastilles ---------- */

internal fun Dashboard.atomPause(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    val head = context.row()
    val icon = Mdi.view(context, "shield-check", 24, GOOD).apply { gravity = Gravity.CENTER }
    val labels = context.column()
    val title = context.text("", 16, bold = true)
    val sub = context.text("", 12, SOFT)
    labels.addView(title)
    labels.addView(sub)
    val toggle = Toggle(context, ATOM, 0xFF666666.toInt())
    head.addView(icon, LinearLayout.LayoutParams(context.dp(44), context.dp(44)))
    head.addView(labels, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = context.dp(10) })
    head.addView(toggle)
    box.addView(head, MATCH_PARENT, WRAP_CONTENT)
    val buttons = context.row().apply { setPadding(0, context.dp(10), 0, 0) }
    box.addView(buttons, MATCH_PARENT, WRAP_CONTENT)
    toggle.setOnClickListener { actions.send(widget, "pause_toggle") }
    fun draw() {
        val on = state("switch.atom_filtering").on
        val until = pausedUntil()
        val color = if (until != null) WARN else if (on) GOOD else BAD
        icon.setTextColor(color)
        icon.background = round(alpha(color, 45), context.dp(99).toFloat())
        Mdi.set(icon, if (until != null) "shield-off-outline" else if (on) "shield-check" else "shield-off")
        title.text = if (until != null) "Filtrage en pause" else if (on) "Filtrage actif" else "Filtrage désactivé"
        sub.text = if (until != null) "reprend dans ${left(until - System.currentTimeMillis())}"
        else state("sensor.atom_blocked_percent").state.toDoubleOrNull()?.let { "${count(it, 1)} % des requêtes bloquées" } ?: ""
        toggle.on = on
        buttons.removeAllViews()
        fun add(view: View) = buttons.addView(view, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = context.dp(6) })
        if (until != null) add(pill("Reprendre maintenant", ATOM, true) { press(widget, "button.atom_resume") })
        else listOf(5, 30, 60).forEach { m -> add(pill("Pause $m min", ATOM, false) { if (on) press(widget, "button.atom_pause_$m") }.apply { alpha = if (on) 1f else .4f }) }
    }
    watch(listOf("switch.atom_filtering", "sensor.atom_pause_until", "sensor.atom_blocked_percent")) { draw() }
    every(1_000) { if (pausedUntil() != null) draw() }
    return box
}

internal fun Dashboard.atomChips(widget: JSONObject, inGroup: Boolean): View {
    val row = context.column()
    val wanted = widget.strings("chips").ifEmpty { listOf("toggle", "pct", "cluster", "alert", "paused", "dns", "latency", "cut") }.toSet()
    val flow = Flow(context, 6)
    row.addView(flow, MATCH_PARENT, WRAP_CONTENT)
    fun draw() {
        flow.removeAllViews()
        fun chip(id: String, color: Int, text: String, sub: String = "", click: (() -> Unit)? = null) {
            if (id !in wanted) return
            val view = context.text(if (sub.isEmpty()) text else "$text · $sub", 13, Color.WHITE, bold = true).apply {
                setPadding(context.dp(12), context.dp(6), context.dp(12), context.dp(6))
                background = round(alpha(cardColor, 230), context.dp(99).toFloat(), context.dp(2), alpha(color, 200))
                if (click != null) setOnClickListener { click() }
            }
            flow.addView(view, Flow.Span(0))
        }
        val on = state("switch.atom_filtering").on
        val until = pausedUntil()
        chip("toggle", if (!on) BAD else if (until != null) WARN else GOOD, if (!on) "Filtrage désactivé" else if (until != null) "Filtrage en pause" else "Filtrage actif") {
            if (!on) actions.send(widget, "pause_toggle") else press(widget, if (until != null) "button.atom_resume" else "button.atom_pause_30")
        }
        state("sensor.atom_blocked_percent").state.toDoubleOrNull()?.let { chip("pct", ATOM, "${count(it, 1)} % bloquées") }
        val s = state("sensor.atom_nodes_online")
        val total = s.attrs.optInt("total")
        s.state.toIntOrNull()?.let { if (total > 0) chip("cluster", if (it == total) GOOD else if (it > 1) WARN else BAD, "$it/$total nœud${if (total > 1) "s" else ""}") }
        val problems = state("sensor.atom_problems").attrs.optJSONArray("problems")?.objects() ?: emptyList()
        if (problems.isNotEmpty()) chip("alert", if (problems.any { it.optString("level") == "bad" }) BAD else WARN, "${problems.size} alerte${if (problems.size > 1) "s" else ""}", problems[0].optString("scope"))
        if (until != null) chip("paused", WARN, "Pause", left(until - System.currentTimeMillis())) { press(widget, "button.atom_resume") }
        if (state("binary_sensor.atom_dns").state == "off") chip("dns", BAD, "DNS arrêté")
        state("sensor.atom_latency").state.toDoubleOrNull()?.let { chip("latency", ATOM, "${count(it)} ms") }
        val cut = cutClients()
        if (cut > 0) chip("cut", WARN, "Internet coupé", cut.toString())
    }
    watch(listOf("switch.atom_filtering", "sensor.atom_pause_until", "sensor.atom_blocked_percent", "sensor.atom_nodes_online", "sensor.atom_problems", "binary_sensor.atom_dns", "sensor.atom_latency")) { draw() }
    every(1_000) { if (pausedUntil() != null) draw() }
    every(30_000) { draw() }
    return row
}

/* ---------- classements, clients, journal, testeur ---------- */

internal fun Dashboard.atomTop(widget: JSONObject, inGroup: Boolean): View {
    val kind = widget.optString("ranking", "blocked")
    val box = card(inGroup)
    heading(widget, box, mapOf("blocked" to "Plus bloqués", "domains" to "Plus demandés", "clients" to "Clients les plus actifs")[kind] ?: "Classement", "24 h")
    val list = context.column()
    box.addView(list, MATCH_PARENT, WRAP_CONTENT)
    watch(listOf("sensor.atom_hourly")) {
        list.removeAllViews()
        val key = mapOf("blocked" to "top_blocked", "domains" to "top_domains", "clients" to "top_clients")[kind] ?: "top_blocked"
        val rows = (state("sensor.atom_hourly").attrs.optJSONArray(key)?.objects() ?: emptyList()).take(widget.optInt("limit", 5))
        val peak = maxOf(1.0, rows.maxOfOrNull { it.optDouble("count") } ?: 1.0)
        val color = if (kind == "blocked") BAD else ATOM
        rows.forEach { r ->
            val top = context.row()
            top.addView(context.text(r.optString("name"), 13).apply { maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            top.addView(context.text(count(r.optDouble("count")), 12, SOFT))
            list.addView(top, MATCH_PARENT, WRAP_CONTENT)
            val bar = View(context).apply { background = round(color, context.dp(2).toFloat()) }
            val track = android.widget.FrameLayout(context)
            track.addView(bar, android.widget.FrameLayout.LayoutParams(0, context.dp(4)))
            track.addOnLayoutChangeListener { _, l, _, rr, _, _, _, _, _ ->
                val wanted = ((rr - l) * (r.optDouble("count") / peak)).toInt()
                if (bar.layoutParams.width != wanted) bar.post { bar.layoutParams = bar.layoutParams.apply { width = wanted } }
            }
            list.addView(track, LinearLayout.LayoutParams(MATCH_PARENT, context.dp(4)).apply { topMargin = context.dp(2); bottomMargin = context.dp(6) })
        }
        if (rows.isEmpty()) list.addView(context.text("Aucune donnée", 13, SOFT))
    }
    return box
}

internal fun Dashboard.atomClients(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    heading(widget, box, "Clients", "accès Internet")
    val list = context.column()
    box.addView(list, MATCH_PARENT, WRAP_CONTENT)
    var data = JSONObject()
    fun row(r: JSONObject): View {
        val entity = r.optString("entity")
        val on = if (entity.isNotEmpty() && state(entity).available) state(entity).on else !r.optBoolean("block_internet")
        val sub = listOf(r.optString("group").ifEmpty { if (r.has("members")) "${r.optInt("members")} appareil(s)" else "" },
            if (widget.optBoolean("show_queries", true)) "${count(r.optDouble("queries"))} requêtes" else "").filter { it.isNotEmpty() }.joinToString(" · ")
        val l = line(if (r.has("members") && r.isNull("group")) "account-group" else "laptop", if (on) GOOD else BAD, r.optString("name"), sub)
        if (on) listOf(1, 4, 24).forEach { h ->
            l.view.addView(pill("$h h", ATOM, false) { if (entity.isNotEmpty()) actions.send(widget, "client_block", JSONObject().put("entity", entity).put("minutes", h * 60)) },
                LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = context.dp(4) })
        } else l.view.addView(pill("coupé", BAD, true), LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = context.dp(6) })
        l.view.addView(Toggle(context, GOOD, BAD).also { it.on = on })
        l.view.setOnClickListener { if (entity.isNotEmpty()) actions.send(widget, "client_toggle", JSONObject().put("entity", entity)) }
        return l.view
    }
    fun draw() {
        list.removeAllViews()
        if (data.has("error")) return list.addView(context.text(data.optString("error"), 13, SOFT))
        val clients = data.optJSONArray("clients")?.objects() ?: emptyList()
        val groups = if (widget.optBoolean("show_groups", true)) data.optJSONArray("groups")?.objects() ?: emptyList() else emptyList()
        if (!data.has("clients")) return list.addView(context.text("Chargement…", 13, SOFT))
        clients.forEach { list.addView(row(it), MATCH_PARENT, WRAP_CONTENT) }
        if (groups.isNotEmpty()) list.addView(context.text("Groupes", 12, SOFT).apply { setPadding(0, context.dp(8), 0, context.dp(2)) })
        groups.forEach { list.addView(row(it), MATCH_PARENT, WRAP_CONTENT) }
        if (clients.isEmpty() && groups.isEmpty()) list.addView(context.text("Aucun client enregistré dans Atom", 13, SOFT))
    }
    watch(emptyList()) { draw() }
    every(maxOf(widget.optInt("refresh", 1), 1) * 60_000L) { actions.feedRaw(widget, null) { data = it; draw() } }
    // les interrupteurs de clients sont des entités : on redessine à leur changement
    every(4_000) { if (data.has("clients")) draw() }
    return box
}

private val RESULTS = mapOf("blocked" to ("bloquée" to BAD), "allowed" to ("ok" to GOOD), "rewritten" to ("réécrite" to GREY), "zone" to ("zone" to GREY), "error" to ("erreur" to WARN))

internal fun Dashboard.atomLog(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    heading(widget, box, "Journal", if (widget.optBoolean("only_blocked")) "bloquées" else "dernières requêtes")
    val list = context.column()
    box.addView(list, MATCH_PARENT, WRAP_CONTENT)
    every(maxOf(widget.optInt("refresh", 1), 1) * 60_000L) {
        actions.feedRaw(widget, null) { m ->
            list.removeAllViews()
            if (m.has("error")) return@feedRaw list.addView(context.text(m.optString("error"), 13, SOFT))
            val rows = m.optJSONArray("rows")?.objects() ?: emptyList()
            rows.forEach { r ->
                val (word, color) = RESULTS[r.optString("result")] ?: (r.optString("result") to GREY)
                val seconds = (System.currentTimeMillis() / 1000 - r.optLong("ts")).coerceAtLeast(0)
                val ago = if (seconds < 60) "à l'instant" else if (seconds < 3600) "il y a ${seconds / 60} min" else "il y a ${seconds / 3600} h"
                val l = line("dns", color, r.optString("name"), "${r.optString("client")} · $ago${if (r.optBoolean("cached")) " · cache" else ""}")
                l.name.maxLines = 1
                l.name.ellipsize = android.text.TextUtils.TruncateAt.END
                l.view.addView(pill(word, color, true))
                if (r.optString("result") == "blocked") l.view.addView(pill("1 h", ATOM, false) {
                    actions.send(widget, "allow", JSONObject().put("domain", r.optString("name")).put("minutes", 60))
                }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { leftMargin = context.dp(6) })
                list.addView(l.view, MATCH_PARENT, WRAP_CONTENT)
            }
            if (rows.isEmpty()) list.addView(context.text("Aucune requête", 13, SOFT))
        }
    }
    return box
}

internal fun Dashboard.atomCheck(widget: JSONObject, inGroup: Boolean): View {
    val box = card(inGroup)
    heading(widget, box, "Tester un domaine")
    val row = context.row()
    val field = EditText(context).apply {
        hint = "www.exemple.com"
        setTextColor(Color.WHITE)
        setHintTextColor(0x88FFFFFF.toInt())
        inputType = android.text.InputType.TYPE_TEXT_VARIATION_URI or android.text.InputType.TYPE_CLASS_TEXT
        setSingleLine()
        textSize = 14f
    }
    val out = context.column().apply { setPadding(0, context.dp(8), 0, 0) }
    fun go() {
        val domain = field.text.toString().trim()
        if (domain.isEmpty()) return
        out.removeAllViews()
        out.addView(context.text("Test en cours…", 13, SOFT))
        actions.feedRaw(widget, JSONObject().put("domain", domain)) { m ->
            out.removeAllViews()
            if (m.has("error")) return@feedRaw out.addView(pill(m.optString("error"), BAD, true))
            val result = m.optString("result")
            val (word, color) = when (result) { "blocked" -> "Bloquée" to BAD; "allowed" -> "Autorisée" to GOOD; else -> result to GREY }
            val line = context.row()
            line.addView(pill(word, color, true))
            val why = listOf(m.optString("rule").takeIf { it.isNotEmpty() && it != "null" }?.let { "par $it" }, m.optString("list").takeIf { it.isNotEmpty() && it != "null" }).filterNotNull().joinToString(" · ")
            line.addView(context.text(why, 12, SOFT), LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { leftMargin = context.dp(8) })
            out.addView(line)
            if (result == "blocked") {
                val buttons = context.row().apply { setPadding(0, context.dp(8), 0, 0) }
                listOf(15 to "Autoriser 15 min", 60 to "Autoriser 1 h").forEach { (m2, label) ->
                    buttons.addView(pill(label, ATOM, false) { actions.send(widget, "allow", JSONObject().put("domain", domain).put("minutes", m2)) }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { rightMargin = context.dp(6) })
                }
                out.addView(buttons)
            }
        }
    }
    row.addView(field, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
    row.addView(pill("Tester", ATOM, true) { go() })
    field.setOnEditorActionListener { _, _, _ -> go(); true }
    box.addView(row, MATCH_PARENT, WRAP_CONTENT)
    box.addView(out, MATCH_PARENT, WRAP_CONTENT)
    return box
}
