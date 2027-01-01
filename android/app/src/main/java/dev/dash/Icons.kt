// Icônes : la police Material Design Icons, et les dessins SVG des packs ajoutés à Home Assistant.
package dev.dash

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.text.SpannableString
import android.text.style.ReplacementSpan
import android.view.Gravity
import android.view.ViewGroup
import android.widget.TextView
import org.json.JSONObject
import java.util.WeakHashMap
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

/** Vue d'icône dont une règle d'état peut imposer la couleur et le fond. */
class IconView(context: Context) : TextView(context) {
    private var forcedColor: Int? = null
    private var forcedBackground: Drawable? = null

    fun force(color: Int?, back: Drawable?) {
        forcedColor = color
        forcedBackground = back
        color?.let { setTextColor(it) }
        back?.let { background = it }
    }

    /* Une icône garde sa taille même dans une case trop petite : écrasée, elle se dessinerait
       décalée vers le bas et coupée. Elle déborde alors autour de son centre, comme dans l'aperçu. */
    override fun onMeasure(widthSpec: Int, heightSpec: Int) {
        val free = MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED)
        val params = layoutParams
        super.onMeasure(
            if (params?.width == ViewGroup.LayoutParams.WRAP_CONTENT) free else widthSpec,
            if (params?.height == ViewGroup.LayoutParams.WRAP_CONTENT) free else heightSpec,
        )
    }

    override fun setTextColor(color: Int) = super.setTextColor(forcedColor ?: color)
    override fun setBackground(background: Drawable?) = super.setBackground(forcedBackground ?: background)
}

object Mdi {
    private var font: Typeface? = null
    private val codes = HashMap<String, String>()
    private val shapes = HashMap<String, Shape>()

    fun load(context: Context) {
        if (font != null) return
        font = Typeface.createFromAsset(context.assets, "mdi.ttf")
        context.assets.open("mdi.txt").bufferedReader().forEachLine {
            val (name, code) = it.split(' ')
            codes[name] = String(Character.toChars(code.toInt(16)))
        }
    }

    /** Dessins envoyés avec le profil : la clé est « pack:nom ». */
    fun register(icons: JSONObject?) {
        icons ?: return
        icons.keys().forEach { name -> shape(name, icons.optJSONObject(name)) }
    }

    fun shape(name: String, json: JSONObject?) {
        json ?: return
        runCatching { Shape.parse(json) }.onSuccess { shapes[name] = it }
    }

    private fun glyph(name: String): CharSequence? = codes[name]
        ?: shapes[name]?.let { shape -> SpannableString("\u25a1").apply { setSpan(ShapeSpan(shape), 0, 1, 0) } }
        ?: codes["help-circle-outline"]

    /** Va chercher une image de Home Assistant (/local/…) ; branché par l'activité. */
    var loader: ((String, (Bitmap) -> Unit) -> Unit)? = null
    private val waiting = WeakHashMap<TextView, String>()

    private fun picture(bitmap: Bitmap?) = SpannableString("\u25a1").apply { setSpan(PictureSpan(bitmap), 0, 1, 0) }

    private fun show(view: TextView, name: String) {
        if (!name.startsWith("/local/")) {
            waiting.remove(view)
            view.text = glyph(name)
            return
        }
        waiting[view] = name
        view.text = picture(null)
        loader?.invoke(name) { if (waiting[view] == name) view.text = picture(it) }
    }

    fun view(context: Context, name: String, size: Int, color: Int = Color.WHITE) = IconView(context).apply {
        load(context)
        typeface = font
        setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, size.toFloat())
        setTextColor(color)
        gravity = Gravity.CENTER
        includeFontPadding = false
        show(this, name)
    }

    fun set(view: TextView, name: String) = show(view, name)
}

/** Image à la place d'un caractère : à la taille du texte, avec ses propres couleurs. */
private class PictureSpan(private val bitmap: Bitmap?) : ReplacementSpan() {
    override fun getSize(paint: Paint, text: CharSequence?, start: Int, end: Int, fm: Paint.FontMetricsInt?): Int {
        val size = paint.textSize.toInt()
        fm?.let { it.ascent = -size; it.top = -size; it.descent = 0; it.bottom = 0 }
        return size
    }

    override fun draw(canvas: Canvas, text: CharSequence?, start: Int, end: Int, x: Float, top: Int, y: Int, bottom: Int, paint: Paint) {
        val image = bitmap ?: return
        val size = paint.textSize
        val scale = size / max(image.width, image.height)
        val width = image.width * scale
        val height = image.height * scale
        val left = x + (size - width) / 2
        val upper = (top + bottom) / 2f - height / 2
        canvas.drawBitmap(image, null, RectF(left, upper, left + width, upper + height), Paint(Paint.FILTER_BITMAP_FLAG).apply { alpha = paint.alpha })
    }
}

class Shape(val path: Path, val secondary: Path?, val box: RectF) {
    companion object {
        fun parse(json: JSONObject): Shape {
            val v = json.optString("viewBox", "0 0 24 24").trim().split(Regex("\\s+")).map { it.toFloat() }
            return Shape(
                svgPath(json.getString("path")),
                json.optString("secondary").takeIf { it.isNotEmpty() }?.let(::svgPath),
                RectF(v[0], v[1], v[0] + v[2], v[1] + v[3]),
            )
        }
    }
}

/** Dessine l'icône à la place d'un caractère : elle suit la taille et la couleur du texte. */
private class ShapeSpan(private val shape: Shape) : ReplacementSpan() {
    override fun getSize(paint: Paint, text: CharSequence?, start: Int, end: Int, fm: Paint.FontMetricsInt?): Int {
        val size = paint.textSize.toInt()
        fm?.let { it.ascent = -size; it.top = -size; it.descent = 0; it.bottom = 0 }
        return size
    }

    override fun draw(canvas: Canvas, text: CharSequence?, start: Int, end: Int, x: Float, top: Int, y: Int, bottom: Int, paint: Paint) {
        val size = paint.textSize
        val scale = size / max(shape.box.width(), shape.box.height())
        val matrix = Matrix()
        matrix.postTranslate(-shape.box.centerX(), -shape.box.centerY())
        matrix.postScale(scale, scale)
        matrix.postTranslate(x + size / 2, (top + bottom) / 2f)
        canvas.save()
        canvas.concat(matrix)
        shape.secondary?.let {
            val alpha = paint.alpha
            paint.alpha = alpha / 2
            canvas.drawPath(it, paint)
            paint.alpha = alpha
        }
        canvas.drawPath(shape.path, paint)
        canvas.restore()
    }
}

/** Lecture d'un attribut `d` de SVG (Android n'expose pas la sienne). */
fun svgPath(d: String): Path {
    val path = Path()
    var i = 0
    fun skip() { while (i < d.length && (d[i].isWhitespace() || d[i] == ',')) i++ }
    fun more(): Boolean { skip(); return i < d.length && (d[i].isDigit() || d[i] in "+-.") }
    fun number(): Float {
        skip()
        val start = i
        if (i < d.length && d[i] in "+-") i++
        var dot = false
        while (i < d.length && (d[i].isDigit() || (d[i] == '.' && !dot))) { if (d[i] == '.') dot = true; i++ }
        if (i < d.length && d[i] in "eE") {
            i++
            if (i < d.length && d[i] in "+-") i++
            while (i < d.length && d[i].isDigit()) i++
        }
        return d.substring(start, i).toFloat()
    }
    // les drapeaux d'un arc peuvent être collés : « 0 01 2 2 »
    fun flag(): Boolean { skip(); return d[i++] == '1' }

    var command = ' '
    var x = 0f
    var y = 0f
    var startX = 0f
    var startY = 0f
    var cubicX = 0f
    var cubicY = 0f
    var quadX = 0f
    var quadY = 0f
    var last = ' '
    while (true) {
        skip()
        if (i >= d.length) break
        if (d[i].isLetter()) command = d[i++] else require(more())
        val relative = command.isLowerCase()
        val ox = if (relative) x else 0f
        val oy = if (relative) y else 0f
        val kind = command.uppercaseChar()
        when (kind) {
            'M' -> {
                x = ox + number(); y = oy + number()
                path.moveTo(x, y)
                startX = x; startY = y
                command = if (relative) 'l' else 'L'
            }
            'L' -> { x = ox + number(); y = oy + number(); path.lineTo(x, y) }
            'H' -> { x = ox + number(); path.lineTo(x, y) }
            'V' -> { y = oy + number(); path.lineTo(x, y) }
            'C', 'S' -> {
                val x1: Float
                val y1: Float
                if (kind == 'C') { x1 = ox + number(); y1 = oy + number() }
                else if (last == 'C' || last == 'S') { x1 = 2 * x - cubicX; y1 = 2 * y - cubicY }
                else { x1 = x; y1 = y }
                cubicX = ox + number(); cubicY = oy + number()
                x = ox + number(); y = oy + number()
                path.cubicTo(x1, y1, cubicX, cubicY, x, y)
            }
            'Q', 'T' -> {
                if (kind == 'Q') { quadX = ox + number(); quadY = oy + number() }
                else if (last == 'Q' || last == 'T') { quadX = 2 * x - quadX; quadY = 2 * y - quadY }
                else { quadX = x; quadY = y }
                x = ox + number(); y = oy + number()
                path.quadTo(quadX, quadY, x, y)
            }
            'A' -> {
                val rx = abs(number())
                val ry = abs(number())
                val angle = number()
                val large = flag()
                val sweep = flag()
                val toX = ox + number()
                val toY = oy + number()
                arc(path, x, y, toX, toY, rx, ry, angle, large, sweep)
                x = toX; y = toY
            }
            'Z' -> { path.close(); x = startX; y = startY }
            else -> throw IllegalArgumentException("commande SVG inconnue")
        }
        last = kind
    }
    return path
}

/** Arc d'ellipse SVG, approché par des courbes de Bézier (annexe F de la norme SVG). */
private fun arc(path: Path, x0: Float, y0: Float, x: Float, y: Float, radiusX: Float, radiusY: Float, degrees: Float, large: Boolean, sweep: Boolean) {
    if (radiusX == 0f || radiusY == 0f) { path.lineTo(x, y); return }
    if (x0 == x && y0 == y) return
    val phi = Math.toRadians(degrees.toDouble())
    val cosPhi = cos(phi)
    val sinPhi = sin(phi)
    val dx = (x0 - x) / 2.0
    val dy = (y0 - y) / 2.0
    val px = cosPhi * dx + sinPhi * dy
    val py = -sinPhi * dx + cosPhi * dy
    var rx = radiusX.toDouble()
    var ry = radiusY.toDouble()
    val excess = px * px / (rx * rx) + py * py / (ry * ry)
    if (excess > 1) { rx *= sqrt(excess); ry *= sqrt(excess) }
    val below = rx * rx * py * py + ry * ry * px * px
    var factor = sqrt(max(0.0, (rx * rx * ry * ry - below) / below))
    if (large == sweep) factor = -factor
    val cxp = factor * rx * py / ry
    val cyp = -factor * ry * px / rx
    val cx = cosPhi * cxp - sinPhi * cyp + (x0 + x) / 2.0
    val cy = sinPhi * cxp + cosPhi * cyp + (y0 + y) / 2.0
    val start = atan2((py - cyp) / ry, (px - cxp) / rx)
    var delta = atan2((-py - cyp) / ry, (-px - cxp) / rx) - start
    if (sweep && delta < 0) delta += 2 * Math.PI
    if (!sweep && delta > 0) delta -= 2 * Math.PI
    val pieces = max(1, kotlin.math.ceil(abs(delta) / (Math.PI / 2)).toInt())
    val step = delta / pieces
    val k = 4.0 / 3.0 * tan(step / 4)
    var t = start
    repeat(pieces) {
        val next = t + step
        fun point(u: Double, v: Double) = (cx + rx * u * cosPhi - ry * v * sinPhi).toFloat() to (cy + rx * u * sinPhi + ry * v * cosPhi).toFloat()
        val a = point(cos(t) - k * sin(t), sin(t) + k * cos(t))
        val b = point(cos(next) + k * sin(next), sin(next) - k * cos(next))
        val end = point(cos(next), sin(next))
        path.cubicTo(a.first, a.second, b.first, b.second, end.first, end.second)
        t = next
    }
}
