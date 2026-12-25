package dev.dash

import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.FrameLayout
import android.widget.TextView
import org.json.JSONObject

/* Éditeur de carte : éléments réglés un à un. Même rendu que frontend/preview.js. */

private val COMPOSABLE = listOf("toggle", "source", "app", "shortcut", "scene", "sensor", "plug")

fun composable(widget: JSONObject) = widget.optJSONObject("look")?.optBoolean("composed") == true && widget.optString("type") in COMPOSABLE

private fun TextView.textLook(spec: JSONObject) {
    if (spec.has("size")) setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, spec.getInt("size").toFloat())
    if (spec.has("weight")) typeface = Typeface.create(Typeface.DEFAULT, spec.getInt("weight"), false)
    if (spec.has("color")) {
        setTextColor(parseColor(spec.getString("color"), Color.WHITE))
        tag = KEEP
    }
}

private fun Dashboard.halo(spec: JSONObject) = when (spec.optString("halo")) {
    "soft" -> 0x1FFFFFFF
    "solid" -> 0x55000000
    else -> Color.TRANSPARENT
}.let { round(it, context.dp(99).toFloat()) }

/** Applique les réglages aux éléments d'une carte ordinaire. */
fun Dashboard.applyLook(look: JSONObject, parts: List<Pair<String, TextView>>) {
    for ((part, view) in parts) {
        val spec = look.optJSONObject(part) ?: continue
        if (part != "icon") {
            view.textLook(spec)
            continue
        }
        if (spec.optBoolean("hide")) view.visibility = View.GONE
        if (spec.has("size")) {
            val size = spec.getInt("size")
            view.setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, size.toFloat())
            val params = view.layoutParams
            if (params != null && params.width > 0) {
                params.width = context.dp(size * 9 / 5)
                params.height = params.width
                view.layoutParams = params
            }
        }
        val color = spec.optString("color").takeIf { it.isNotEmpty() }?.let { parseColor(it, Color.WHITE) }
        val back = if (spec.has("halo")) halo(spec) else null
        if (color != null || back != null) (view as? IconView)?.force(color, back)
        if (color != null) view.tag = KEEP
    }
}

private fun Dashboard.placed(spec: JSONObject?, x: Int, y: Int, width: Int, height: Int): FrameLayout.LayoutParams {
    val across = spec?.optInt("x", x) ?: x
    val down = spec?.optInt("y", y) ?: y
    val gravity = listOf(Gravity.LEFT, Gravity.CENTER_HORIZONTAL, Gravity.RIGHT)[across] or
        listOf(Gravity.TOP, Gravity.CENTER_VERTICAL, Gravity.BOTTOM)[down]
    return FrameLayout.LayoutParams(width, height, gravity).apply {
        setMargins(context.dp(14), context.dp(12), context.dp(14), context.dp(12))
        // au centre, les marges ne doivent pas décaler
        if (across == 1) { leftMargin = 0; rightMargin = 0 }
        if (down == 1) { topMargin = 0; bottomMargin = 0 }
    }
}

private fun View.shift(spec: JSONObject?, dp: (Int) -> Int) {
    translationX = dp(spec?.optInt("dx") ?: 0).toFloat()
    translationY = dp(spec?.optInt("dy") ?: 0).toFloat()
}

/** Carte composée : icône et textes posés où on veut. */
fun Dashboard.composed(widget: JSONObject, inGroup: Boolean): View {
    val look = widget.getJSONObject("look")
    val type = widget.getString("type")
    val entity = widget.optString("entity")
    val active = look.optJSONObject("active") ?: JSONObject()
    val iconSpec = look.optJSONObject("icon") ?: JSONObject()
    val idle = CardShape(if (inGroup && !ownCard) Color.TRANSPARENT else cardColor, radius, 0, 55, border, cardSide)
    val box = FrameLayout(context)
    box.background = idle
    box.minimumHeight = context.dp(96)

    val fallback = mapOf("toggle" to "power", "source" to "video-input-hdmi", "app" to "apps", "shortcut" to "home", "scene" to "palette", "sensor" to "gauge", "plug" to "power-plug")
    val size = iconSpec.optInt("size", 40)
    val icon = Mdi.view(context, widget.optString("icon").ifEmpty { fallback[type] ?: "home" }, size)
    icon.background = halo(iconSpec)
    val side = if (iconSpec.optString("halo", "none") == "none") WRAP_CONTENT else context.dp(size * 3 / 2)
    if (!iconSpec.optBoolean("hide")) box.addView(icon, placed(iconSpec, 1, 1, side, side))
    icon.shift(iconSpec) { context.dp(it) }

    fun line(part: String, fallbackSize: Int): TextView {
        val spec = look.optJSONObject(part)
        val view = context.text("", fallbackSize)
        if (!widget.optBoolean("hide_$part")) box.addView(view, placed(spec, 1, 2, WRAP_CONTENT, WRAP_CONTENT))
        view.shift(spec) { context.dp(it) }
        return view
    }
    val name = line("primary", 15)
    val second = line("secondary", 12)
    gestures(box, widget)

    watch(listOf(entity)) {
        val s = state(entity)
        val on = if (type == "source") widget.optString("source").let { it.isNotEmpty() && it == s.text("source").ifEmpty { s.state } }
            else s.state in listOf("on", "open", "playing")
        name.text = widget.optString("name").ifEmpty {
            when { type == "source" -> widget.optString("source", "Source"); entity.isNotEmpty() -> label(widget, s); type == "app" -> "Application"; else -> "" }
        }
        second.text = when {
            type == "sensor" -> "${s.state} ${s.text("unit_of_measurement")}".trim()
            type == "source" -> widget.optString("secondary")
            widget.optString("secondary").isNotEmpty() -> widget.optString("secondary")
            entity.isEmpty() -> ""
            else -> if (on) "Activé" else "Désactivé"
        }
        val forced = active.optString("text").takeIf { on && it.isNotEmpty() }?.let { parseColor(it, ink) }
        for ((view, part) in listOf(name to "primary", second to "secondary")) {
            val spec = look.optJSONObject(part) ?: JSONObject()
            view.textLook(spec)
            val color = forced ?: parseColor(spec.optString("color"), ink)
            view.setTextColor(color)
            view.tag = KEEP
            view.typeface = Typeface.create(Typeface.DEFAULT, if (on && active.optBoolean("bold")) 700 else spec.optInt("weight", 400), false)
        }
        val chosen = iconSpec.optString(if (on) "on_color" else "color")
        icon.setTextColor(parseColor(chosen, if (on) Color.WHITE else ink))
        icon.tag = KEEP
        box.background = if (on && (active.optString("bg").isNotEmpty() || type == "source")) {
            val color = parseColor(active.optString("bg").ifEmpty { widget.optString("color") }, 0xFF4CAF50.toInt())
            round(alpha(color, active.optInt("bg_opacity", 45) * 255 / 100), radius, if (border != 0) context.dp(1) else 0, border)
        } else idle
        box.alpha = if (entity.isNotEmpty() && s.state == "unavailable") .45f else 1f
    }
    return box
}
