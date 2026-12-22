// Apparence selon l'état d'une entité : même logique que frontend/schema.js.
package dev.dash

import org.json.JSONObject

private val CHANGES = listOf(
    "icon", "icon_color", "icon_bg", "anim", "card_color", "border_color", "text_color",
    "slider_color", "track_color", "button_color", "button_text_color",
)

fun ruleMatches(rule: JSONObject, state: String): Boolean {
    val value = rule.optString("value").trim().lowercase()
    val current = state.lowercase()
    val op = rule.optString("op", "eq")
    if (op == "lt" || op == "gt") {
        val a = current.toDoubleOrNull() ?: return false
        val b = value.replace(',', '.').toDoubleOrNull() ?: return false
        return if (op == "lt") a < b else a > b
    }
    return (current == value) != (op == "ne")
}

/** Le widget tel qu'il s'affiche quand la règle `index` est vraie (-1 : aucune). */
fun ruled(widget: JSONObject, index: Int): JSONObject {
    val rule = widget.optJSONArray("rules")?.optJSONObject(index) ?: return widget
    val out = JSONObject(widget.toString())
    CHANGES.forEach { key -> rule.optString(key).takeIf { it.isNotEmpty() }?.let { out.put(key, it) } }
    listOf("graph", "slider", "buttons").forEach { if (rule.optBoolean("hide_$it")) out.put(it, false) }
    val type = widget.getString("type")
    val tint = rule.optString("icon_color")
    if (tint.isNotEmpty() || rule.optString("icon_bg").isNotEmpty()) out.put("icon_always", true)
    if (tint.isNotEmpty() && type in listOf("pill", "sensor", "shortcut")) out.put("color", tint)
    if (rule.optString("card_color").isNotEmpty()) out.put("card_opacity", widget.optInt("card_opacity", 80))
    rule.optString("secondary").takeIf { it.isNotEmpty() }?.let {
        out.put(when (type) { "toggle" -> "secondary"; "pill" -> "name"; "notif" -> "text"; else -> "state_text" }, it)
    }
    return out
}
