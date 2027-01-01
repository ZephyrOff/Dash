package dev.dash

import android.content.Context
import android.view.View
import android.view.ViewGroup
import org.json.JSONObject

/** Placement libre : grille de 24 cases, hauteur par pas de 8 dp. Même calcul que frontend/grid.js. */
object Grid {
    const val COLS = 24
    const val ROW = 8

    class Place(val x: Int, val y: Int, val w: Int, val h: Int) {
        fun clashes(o: Place) = x < o.x + o.w && o.x < x + w && y < o.y + o.h && o.y < y + h
    }

    private val heights = mapOf(
        "clock" to 14, "date" to 8, "pill" to 6, "title" to 6, "banner" to 10, "sensor" to 18, "camera" to 28, "media" to 44,
        "remote" to 40, "src_nav" to 36, "src_keyboard" to 10, "src_player" to 24, "volume" to 10, "light" to 14, "strip" to 14, "toggle" to 10, "shortcut" to 12, "app" to 12, "source" to 12, "scene" to 12,
        "cover" to 16, "weather" to 24, "calendar" to 36, "agenda" to 24, "alarm" to 30, "historygraph" to 24, "room" to 16,
    )
    private val narrow = listOf("shortcut", "app", "source", "scene", "pill")

    private fun size(w: JSONObject): Pair<Int, Int> {
        val type = w.optString("type")
        if (type == "media" && w.optString("media_mode") == "volume") return 8 to 8
        return (if (type in narrow) 4 else 8) to (heights[type] ?: 16)
    }

    /** Première place libre, de haut en bas puis de gauche à droite. */
    private fun spot(placed: Collection<Place>, w: Int, h: Int): Place {
        val bottom = placed.maxOfOrNull { it.y + it.h } ?: 0
        for (y in 0 until bottom) for (x in 0..COLS - w) {
            val wanted = Place(x, y, w, h)
            if (placed.none { it.clashes(wanted) }) return wanted
        }
        return Place(0, bottom, w, h)
    }

    /** Fenêtre d'un popup en % de l'écran [gauche, haut, largeur, hauteur] ; rien si elle suit sa position prédéfinie. */
    fun popupRect(popup: JSONObject, format: String, squash: Float = 1f): FloatArray? {
        val window = popup.optJSONObject("window") ?: return null
        fun read(a: org.json.JSONArray) = FloatArray(4) { a.getDouble(it).toFloat() }
        window.optJSONArray(format)?.let { return read(it) }
        // plus allongé que la tablette : la fenêtre garde sa forme, la place en trop reste en bas
        if (format == "phone") return popupRect(popup, "portrait")?.let { floatArrayOf(it[0], it[1] * squash, it[2], it[3] * squash) }
        val base = window.optJSONArray("landscape")?.let { read(it) } ?: return null
        val width = maxOf(base[2], 80f)
        return floatArrayOf((100 - width) / 2, base[1], width, base[3])
    }

    /** Position de chaque widget : celle enregistrée pour ce format, sinon calculée. */
    private fun conditional(widget: JSONObject) = widget.optJSONObject("visible")?.optString("entity").orEmpty().isNotEmpty()

    /** Paire qui a le droit de se recouvrir (même règle que grid.js). */
    private fun stackable(a: JSONObject, b: JSONObject) =
        a.optBoolean("overlap") || b.optBoolean("overlap") || (conditional(a) && conditional(b))

    fun resolve(page: JSONObject, format: String): LinkedHashMap<String, Place> {
        // le téléphone non réglé est la version verticale, à l'identique
        if (format == "phone" && page.optJSONObject("layout")?.has("phone") != true) return resolve(page, "portrait")
        val cols = page.getJSONArray("cols")
        val widgets = (0 until cols.length()).flatMap { cols.getJSONArray(it).objects() }
        val stored = page.optJSONObject("layout")?.optJSONObject(format)
        val out = LinkedHashMap<String, Place>()
        for (w in widgets) {
            val id = w.getString("id")
            stored?.optJSONArray(id)?.let { out[id] = Place(it.getInt(0), it.getInt(1), it.getInt(2), it.getInt(3)) }
        }
        var missing = widgets.filter { it.getString("id") !in out }
        if (missing.isEmpty()) return out
        val base = if (format == "landscape") null else resolve(page, if (format == "phone") "portrait" else "landscape")
        if (base != null) missing = missing.sortedWith(compareBy({ base[it.getString("id")]!!.y }, { base[it.getString("id")]!!.x }))
        for (widget in missing) {
            val id = widget.getString("id")
            var (w, h) = size(widget)
            if (base != null) {
                val from = base[id]!!
                w = if (format == "phone") from.w else if (from.w <= 12) 12 else COLS
                h = from.h
            }
            // superposée sur le format d'origine : elle reste superposée ici
            val twin = if (base != null) widgets.firstOrNull {
                val other = it.getString("id")
                other != id && stackable(widget, it) && other in out && base[other]!!.clashes(base[id]!!)
            } else null
            out[id] = twin?.let {
                // le décalage entre les deux cartes est conservé
                val other = it.getString("id")
                val place = out[other]!!
                Place((place.x + base!![id]!!.x - base[other]!!.x).coerceIn(0, COLS - w), maxOf(0, place.y + base[id]!!.y - base[other]!!.y), w, h)
            } ?: spot(out.values, w, h)
        }
        return out
    }
}

/** La page libre elle-même : chaque carte remplit sa case. */
class Board(context: Context, private val open: (Set<String>) -> Boolean) : ViewGroup(context) {
    class Spot(val place: Grid.Place, val ids: Set<String>) : LayoutParams(MATCH_PARENT, WRAP_CONTENT)

    private val inset = context.dp(9) / 2
    private val row get() = context.dp(Grid.ROW)

    private fun left(p: Grid.Place, width: Int) = p.x * width / Grid.COLS

    override fun onMeasure(widthSpec: Int, heightSpec: Int) {
        val width = MeasureSpec.getSize(widthSpec) - paddingLeft - paddingRight
        var bottom = 0
        for (i in 0 until childCount) {
            val child = getChildAt(i)
            if (child.visibility == GONE) continue
            val spot = child.layoutParams as Spot
            val p = spot.place
            val w = MeasureSpec.makeMeasureSpec(maxOf(0, left(Grid.Place(p.x + p.w, 0, 0, 0), width) - left(p, width) - 2 * inset), MeasureSpec.EXACTLY)
            val h = maxOf(0, p.h * row - 2 * inset)
            child.measure(w, MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY))
            // une liste de lumières dépliée dépasse de sa case le temps qu'elle reste ouverte
            if (open(spot.ids)) {
                child.measure(w, MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED))
                if (child.measuredHeight < h) child.measure(w, MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY))
                else if (child.measuredHeight > h) child.bringToFront()
            }
            bottom = maxOf(bottom, p.y * row + child.measuredHeight + 2 * inset)
        }
        setMeasuredDimension(MeasureSpec.getSize(widthSpec), bottom + paddingTop + paddingBottom)
    }

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
        val width = r - l - paddingLeft - paddingRight
        for (i in 0 until childCount) {
            val child: View = getChildAt(i)
            if (child.visibility == GONE) continue
            val p = (child.layoutParams as Spot).place
            val x = paddingLeft + left(p, width) + inset
            val y = paddingTop + p.y * row + inset
            child.layout(x, y, x + child.measuredWidth, y + child.measuredHeight)
        }
    }
}
