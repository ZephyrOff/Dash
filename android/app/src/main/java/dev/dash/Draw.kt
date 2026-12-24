package dev.dash

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.drawable.Drawable
import kotlin.math.max

abstract class Painted : Drawable() {
    protected val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    override fun setAlpha(alpha: Int) {}
    override fun setColorFilter(colorFilter: ColorFilter?) {}
    @Deprecated("Deprecated in Java")
    override fun getOpacity() = PixelFormat.TRANSLUCENT
}

/** Fonds du dashboard : mêmes taches de couleur que dans l'aperçu du panneau. */
class Backdrop(name: String, private val image: Bitmap? = null, style: org.json.JSONObject? = null) : Painted() {
    private class Spot(val x: Float, val y: Float, val r: Float, val color: Int)

    private val base: Int
    private val spots: List<Spot>

    init {
        fun spot(x: Double, y: Double, r: Double, color: Long) = Spot(x.toFloat(), y.toFloat(), r.toFloat(), color.toInt())
        val (b, s) = when (name) {
            "ocean" -> 0xFF0B2038 to listOf(spot(1.0, 0.0, 0.9, 0xFF1D7A74), spot(0.0, 1.0, 0.9, 0xFF3B3F8F))
            "braise" -> 0xFF22101C to listOf(spot(1.0, 1.0, 0.8, 0xFFA8481F), spot(0.0, 0.0, 0.8, 0xFF5A1638))
            "foret" -> 0xFF0E1F18 to listOf(spot(0.9, 0.1, 0.8, 0xFF2F6B45), spot(0.0, 1.0, 0.9, 0xFF1F4F5C))
            "noir" -> 0xFF08080A to emptyList()
            else -> 0xFF3A1C55 to listOf(spot(0.0, 0.55, 0.9, 0xFF46607C), spot(1.0, 0.35, 0.8, 0xFF8F3449), spot(0.0, 0.0, 1.0, 0xFF22064F))
        }
        // dégradé à deux côtés : mêmes valeurs par défaut que le panneau
        fun halo(side: String, x: Double, color: String, size: Int, y: Int): Spot {
            val tone = parseColor(style!!.optString("halo_$side"), parseColor(color, 0))
            return spot(x, style.optInt("halo_${side}_y", y) / 100.0, style.optInt("halo_${side}_size", size) / 100.0,
                alpha(tone, style.optInt("halo_${side}_power", 100).coerceAtMost(100) * 255 / 100).toLong())
        }
        if (name == "halo" && style != null) {
            base = parseColor(style.optString("halo_base"), parseColor("#22064f", 0))
            spots = listOf(halo("left", 0.0, "#46607c", 90, 55), halo("right", 1.0, "#8f3449", 80, 35))
        } else {
            base = b.toInt()
            spots = s
        }
    }

    /** Le fond est peint une fois, en plus petit : à l'écran ce n'est plus qu'une image, pas plusieurs dégradés plein écran à chaque image. */
    private var baked: Bitmap? = null

    override fun onBoundsChange(bounds: android.graphics.Rect) {
        baked?.recycle()
        baked = null
    }

    private fun bake(): Bitmap? {
        val full = bounds
        if (full.width() < 2 || full.height() < 2) return null
        val scale = if (image != null) .5f else .3f
        val width = (full.width() * scale).toInt().coerceAtLeast(2)
        val height = (full.height() * scale).toInt().coerceAtLeast(2)
        val out = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        val brush = Paint(Paint.ANTI_ALIAS_FLAG).apply { isDither = true; isFilterBitmap = true }
        if (image != null) {
            drawCover(canvas, image, RectF(0f, 0f, width.toFloat(), height.toFloat()), brush)
            canvas.drawColor(0x77000000)
            return out
        }
        canvas.drawColor(base)
        spots.forEach { s ->
            brush.shader = RadialGradient(s.x * width, s.y * height, s.r * width * .7f, s.color, s.color and 0x00FFFFFF, Shader.TileMode.CLAMP)
            canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), brush)
        }
        return out
    }

    override fun draw(canvas: Canvas) {
        val picture = baked ?: bake().also { baked = it } ?: return
        paint.isFilterBitmap = true
        canvas.drawBitmap(picture, null, bounds, paint)
    }
}

/** Image recadrée pour remplir un rectangle. */
fun drawCover(canvas: Canvas, image: Bitmap, box: RectF, paint: Paint) {
    val scale = max(box.width() / image.width, box.height() / image.height)
    val shader = android.graphics.BitmapShader(image, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
    shader.setLocalMatrix(Matrix().apply {
        setScale(scale, scale)
        postTranslate(box.left + (box.width() - image.width * scale) / 2, box.top + (box.height() - image.height * scale) / 2)
    })
    paint.shader = shader
    paint.isFilterBitmap = true
    canvas.drawRect(box, paint)
    paint.shader = null
}

/** Fond de carte, avec en option une courbe discrète dans le bas. */
class CardShape(private val color: Int, private val radius: Float, private val curveColor: Int = 0, private val opacity: Int = 55, private val border: Int = 0, private val side: String = "all") : Painted() {
    var values: List<Float> = emptyList()
        set(v) { field = v; curve = null; invalidateSelf() }
    /** Courbe lissée : moyennes sur quelques tranches, reliées par des arcs. */
    var smooth = false
        set(v) { field = v; curve = null }

    private fun averaged(count: Int = 14): List<Float> =
        if (!smooth || values.size <= count) values
        else List(count) { values.subList(it * values.size / count, (it + 1) * values.size / count).average().toFloat() }

    private val box = RectF()
    private val inner = RectF()
    private val clip = Path()
    private var fade: Shader? = null
    private var curve: Path? = null
    private var area: Path? = null

    override fun onBoundsChange(bounds: android.graphics.Rect) {
        box.set(bounds)
        clip.rewind()
        clip.addRoundRect(box, radius, radius, Path.Direction.CW)
        fade = if (side == "left" || side == "right") {
            val clear = alpha(color, 0)
            val (from, to) = if (side == "left") box.left to box.right else box.right to box.left
            LinearGradient(from, 0f, to, 0f, intArrayOf(color, color, clear), floatArrayOf(0f, .35f, 1f), Shader.TileMode.CLAMP)
        } else null
        curve = null
    }

    /** Les tracés de la courbe ne sont recalculés que si les valeurs ou la taille changent. */
    private fun trace() {
        val shown = averaged()
        val low = shown.min()
        val range = shown.max() - low
        // Valeur constante : la ligne passe au milieu plutôt que de se coller en bas.
        fun level(v: Float) = if (range > 0f) (v - low) / range else .5f
        val line = Path()
        val xs = FloatArray(shown.size) { box.width() * it / (shown.size - 1) }
        val ys = FloatArray(shown.size) { box.height() * (.25f + .75f * (36 - level(shown[it]) * 30) / 40) }
        line.moveTo(xs[0], ys[0])
        for (i in 1 until shown.size) {
            if (!smooth) line.lineTo(xs[i], ys[i])
            else if (i < shown.size - 1) line.quadTo(xs[i], ys[i], (xs[i] + xs[i + 1]) / 2, (ys[i] + ys[i + 1]) / 2)
            else line.lineTo(xs[i], ys[i])
        }
        curve = line
        area = Path(line).apply { lineTo(box.width(), box.height()); lineTo(0f, box.height()); close() }
    }

    override fun draw(canvas: Canvas) {
        paint.style = Paint.Style.FILL
        paint.color = color
        // fond limité à un côté : plein sur 35 % puis fondu vers l'autre bord
        paint.shader = fade
        canvas.drawRoundRect(box, radius, radius, paint)
        paint.shader = null
        if (border != 0) {
            paint.style = Paint.Style.STROKE
            paint.strokeWidth = (radius / 14).coerceAtLeast(2f)
            paint.color = border
            val half = paint.strokeWidth / 2
            inner.set(box.left + half, box.top + half, box.right - half, box.bottom - half)
            canvas.drawRoundRect(inner, radius, radius, paint)
            paint.style = Paint.Style.FILL
        }
        if (values.size < 2 || curveColor == 0) return
        if (curve == null) trace()
        canvas.save()
        canvas.clipPath(clip)
        paint.color = alpha(curveColor, opacity * 66 / 100)
        canvas.drawPath(area!!, paint)
        paint.style = Paint.Style.STROKE
        paint.strokeWidth = radius.coerceAtLeast(20f) / 14
        paint.color = alpha(curveColor, opacity * 255 / 100)
        canvas.drawPath(curve!!, paint)
        paint.style = Paint.Style.FILL
        canvas.restore()
    }
}

/** Dégradé horizontal en pilule, pour les scènes et les bandes à dégradé. */
class Gradient(private val colors: IntArray, private val radius: Float) : Painted() {
    private val box = RectF()

    override fun onBoundsChange(bounds: android.graphics.Rect) {
        box.set(bounds)
        val list = if (colors.size < 2) intArrayOf(colors.firstOrNull() ?: Color.GRAY, colors.firstOrNull() ?: Color.GRAY) else colors
        paint.shader = LinearGradient(box.left, 0f, box.right, 0f, list, null, Shader.TileMode.CLAMP)
    }

    override fun draw(canvas: Canvas) {
        canvas.drawRoundRect(box, radius, radius, paint)
    }
}

/** Image posée sur le fond d'une carte : rognée, adaptée, étirée ou à taille réelle, avec position, zoom et voile. */
class CardImage(
    private val image: Bitmap, private val fit: String, private val x: Float, private val y: Float, private val zoom: Float,
    private val opacity: Int, private val shade: Int, private val radius: Float,
) : Painted() {
    private val box = RectF()
    private val shadePaint = Paint().apply { color = 0 }
    private var shader: android.graphics.BitmapShader? = null

    override fun onBoundsChange(bounds: android.graphics.Rect) {
        box.set(bounds)
        shader = null
    }

    private fun prepare(): android.graphics.BitmapShader? {
        if (box.width() < 1f || box.height() < 1f) return null
        val iw = image.width.toFloat()
        val ih = image.height.toFloat()
        var sx = max(box.width() / iw, box.height() / ih)
        var sy = sx
        when (fit) {
            "contain" -> { sx = minOf(box.width() / iw, box.height() / ih); sy = sx }
            "fill" -> { sx = box.width() / iw; sy = box.height() / ih }
            "none" -> { sx = 1f; sy = 1f }
        }
        sx *= zoom
        sy *= zoom
        val left = box.left + (box.width() - iw * sx) * x
        val top = box.top + (box.height() - ih * sy) * y
        val tile = if (android.os.Build.VERSION.SDK_INT >= 31) Shader.TileMode.DECAL else Shader.TileMode.CLAMP
        return android.graphics.BitmapShader(image, tile, tile).apply {
            setLocalMatrix(Matrix().apply { setScale(sx, sy); postTranslate(left, top) })
        }
    }

    override fun draw(canvas: Canvas) {
        val brush = shader ?: prepare().also { shader = it } ?: return
        paint.shader = brush
        paint.isFilterBitmap = true
        paint.alpha = (opacity.coerceIn(0, 100) * 255 / 100)
        // le shader ne peint que là où l'image existe : pas de découpe, donc pas de passe supplémentaire
        canvas.drawRoundRect(box, radius, radius, paint)
        paint.shader = null
        paint.alpha = 255
        if (shade > 0) {
            shadePaint.color = (shade.coerceIn(0, 90) * 255 / 100) shl 24
            canvas.drawRoundRect(box, radius, radius, shadePaint)
        }
    }
}
