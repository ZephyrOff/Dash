package dev.dash

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.SweepGradient
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

val Context.density get() = resources.displayMetrics.density
fun Context.dp(value: Int) = (value * density).roundToInt()

fun round(color: Int, radius: Float, stroke: Int = 0, strokeColor: Int = 0) = GradientDrawable().apply {
    setColor(color)
    cornerRadius = radius
    if (stroke > 0) setStroke(stroke, strokeColor)
}

fun alpha(color: Int, a: Int) = Color.argb(a, Color.red(color), Color.green(color), Color.blue(color))

fun Context.text(value: String, size: Int, color: Int = Color.WHITE, bold: Boolean = false) = TextView(this).apply {
    text = value
    setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, size.toFloat())
    setTextColor(color)
    if (bold) typeface = Typeface.DEFAULT_BOLD
    maxLines = 1
    ellipsize = TextUtils.TruncateAt.END
}

fun Context.row() = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
fun Context.column() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

/** Pastille cliquable (texte ou icône). */
fun Context.chip(label: String, onClick: () -> Unit) = text(label, 14, bold = true).apply {
    gravity = Gravity.CENTER
    background = round(0x22FFFFFF, dp(99).toFloat())
    setPadding(dp(16), dp(11), dp(16), dp(11))
    setOnClickListener { onClick() }
}

/** Widgets côte à côte, largeur en douzièmes de la colonne (0 : selon le contenu). */
class Flow(context: Context, spacing: Int = 9) : ViewGroup(context) {
    private val gap = context.dp(spacing)

    /** Largeur en douzièmes, et marges propres au widget. */
    class Span(val span: Int, val top: Int = 0, val bottom: Int = 0) : LayoutParams(MATCH_PARENT, WRAP_CONTENT)

    override fun onMeasure(widthSpec: Int, heightSpec: Int) {
        val width = MeasureSpec.getSize(widthSpec) - paddingLeft - paddingRight
        var x = 0
        var y = 0
        var line = 0
        places.clear()
        for (i in 0 until childCount) {
            val child = getChildAt(i)
            if (child.visibility == GONE) {
                places.add(intArrayOf(0, 0))
                continue
            }
            val span = (child.layoutParams as? Span)?.span ?: 12
            val height = MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED)
            if (span == 0) child.measure(MeasureSpec.makeMeasureSpec(width, MeasureSpec.AT_MOST), height)
            else child.measure(MeasureSpec.makeMeasureSpec((width + gap) * span / 12 - gap, MeasureSpec.EXACTLY), height)
            if (x > 0 && x + child.measuredWidth > width + 2) {
                x = 0; y += line + gap; line = 0
            }
            val margins = child.layoutParams as? Span
            val top = margins?.top ?: 0
            places.add(intArrayOf(x, y + top))
            x += child.measuredWidth + gap
            line = maxOf(line, child.measuredHeight + top + (margins?.bottom ?: 0))
        }
        setMeasuredDimension(MeasureSpec.getSize(widthSpec), y + line + paddingTop + paddingBottom)
    }

    private val places = ArrayList<IntArray>()

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
        for (i in 0 until childCount) {
            val child = getChildAt(i)
            if (child.visibility == GONE) continue
            val (x, y) = places[i]
            child.layout(paddingLeft + x, paddingTop + y, paddingLeft + x + child.measuredWidth, paddingTop + y + child.measuredHeight)
        }
    }
}

/** Grosse glissière pleine, horizontale ou verticale. La valeur n'est envoyée qu'au relâchement. */
class Slider(context: Context, private val vertical: Boolean, var color: Int, private val colors: IntArray? = null) : View(context) {
    var value = 0f
        set(v) { field = v.coerceIn(0f, 1f); invalidate() }
    /** Couleurs choisies dans le panneau : remplissage et fond. */
    var fill: Int? = null
    var track: Int? = null
    var onMove: (Float) -> Unit = {}
    var onCommit: (Float) -> Unit = {}
    var dragging = false
        private set
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val box = RectF()
    private val slop = ViewConfiguration.get(context).scaledTouchSlop
    private var downX = 0f
    private var downY = 0f

    override fun onDraw(canvas: Canvas) {
        val radius = context.dp(if (vertical) 34 else 12).toFloat()
        box.set(0f, 0f, width.toFloat(), height.toFloat())
        paint.shader = colors?.let { android.graphics.LinearGradient(0f, height.toFloat(), 0f, 0f, it, null, Shader.TileMode.CLAMP) }
        paint.color = if (colors != null) Color.WHITE else track ?: 0x22FFFFFF
        canvas.drawRoundRect(box, radius, radius, paint)
        paint.shader = null
        canvas.save()
        val path = android.graphics.Path().apply { addRoundRect(box, radius, radius, android.graphics.Path.Direction.CW) }
        canvas.clipPath(path)
        if (colors == null) {
            paint.color = fill ?: color
            if (vertical) canvas.drawRect(0f, height * (1 - value), width.toFloat(), height.toFloat(), paint)
            else canvas.drawRect(0f, 0f, width * value, height.toFloat(), paint)
        }
        if (colors == null) { canvas.restore(); return }
        paint.color = Color.WHITE
        val thick = context.dp(2).toFloat()
        val inset = context.dp(9).toFloat()
        if (vertical) {
            val y = (height * (1 - value)).coerceIn(inset, height - inset)
            canvas.drawRoundRect(width * .35f, y - thick, width * .65f, y + thick, thick, thick, paint)
        } else {
            val x = (width * value).coerceIn(inset, width - inset)
            canvas.drawRoundRect(x - thick, height * .28f, x + thick, height * .72f, thick, thick, paint)
        }
        canvas.restore()
    }

    private fun at(e: MotionEvent) = (if (vertical) 1 - e.y / height else e.x / width).coerceIn(0f, 1f)

    override fun onTouchEvent(e: MotionEvent): Boolean {
        if (!isEnabled) return false
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                downX = e.x; downY = e.y; dragging = false
                if (vertical) { dragging = true; parent.requestDisallowInterceptTouchEvent(true); move(e) }
            }
            MotionEvent.ACTION_MOVE -> {
                // horizontale dans une liste : on ne prend la main que si le geste est horizontal
                if (!dragging && abs(e.x - downX) > slop && abs(e.x - downX) > abs(e.y - downY)) {
                    dragging = true
                    parent.requestDisallowInterceptTouchEvent(true)
                }
                if (dragging) move(e)
            }
            MotionEvent.ACTION_UP -> {
                move(e)
                dragging = false
                onCommit(value)
            }
            MotionEvent.ACTION_CANCEL -> dragging = false
        }
        return true
    }

    private fun move(e: MotionEvent) { value = at(e); onMove(value) }
}

/**
 * Roue des couleurs : angle = teinte, rayon = saturation.
 * Avec `marks`, elle porte une pastille numérotée par point d'un dégradé.
 */
class Wheel(context: Context) : View(context) {
    var onCommit: (Int) -> Unit = {}
    var onMove: (Int) -> Unit = {}
    var onPick: (Int) -> Unit = {}
    var dragging = false
        private set
    var marks: List<Int>? = null
        set(v) { field = v?.toList(); invalidate() }
    var selected = 0
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private var hue = 0f
    private var saturation = 0f
    private var downX = 0f
    private var downY = 0f
    private var moved = false
    private val slop = ViewConfiguration.get(context).scaledTouchSlop

    fun show(color: Int) {
        val hsv = FloatArray(3)
        Color.colorToHSV(color, hsv)
        hue = hsv[0]; saturation = hsv[1]
        invalidate()
    }

    private val color get() = Color.HSVToColor(floatArrayOf(hue, saturation, 1f))
    private val radius get() = min(width, height) / 2f - context.dp(18)

    private fun place(of: Int): Pair<Float, Float> {
        val hsv = FloatArray(3)
        Color.colorToHSV(of, hsv)
        return spot(hsv[0], hsv[1])
    }

    private fun spot(h: Float, s: Float): Pair<Float, Float> {
        val a = Math.toRadians(h.toDouble())
        return width / 2f + (cos(a) * s * radius).toFloat() to height / 2f + (sin(a) * s * radius).toFloat()
    }

    private fun handle(canvas: Canvas, at: Pair<Float, Float>, fill: Int, size: Int, label: String?) {
        paint.color = Color.WHITE
        canvas.drawCircle(at.first, at.second, context.dp(size).toFloat(), paint)
        paint.color = fill
        canvas.drawCircle(at.first, at.second, context.dp(size - 3).toFloat(), paint)
        if (label == null) return
        paint.color = Color.BLACK
        paint.textSize = context.dp(13).toFloat()
        paint.textAlign = Paint.Align.CENTER
        paint.isFakeBoldText = true
        canvas.drawText(label, at.first, at.second - (paint.ascent() + paint.descent()) / 2, paint)
    }

    override fun onDraw(canvas: Canvas) {
        val cx = width / 2f
        val cy = height / 2f
        val r = radius
        val hues = IntArray(13) { Color.HSVToColor(floatArrayOf(it % 12 * 30f, 1f, 1f)) }
        paint.shader = SweepGradient(cx, cy, hues, null)
        canvas.drawCircle(cx, cy, r, paint)
        paint.shader = RadialGradient(cx, cy, r, Color.WHITE, 0x00FFFFFF, Shader.TileMode.CLAMP)
        canvas.drawCircle(cx, cy, r, paint)
        paint.shader = null
        val points = marks
        if (points == null) return handle(canvas, spot(hue, saturation), color, 17, null)
        points.forEachIndexed { i, c -> if (i != selected) handle(canvas, place(c), c, 14, "${i + 1}") }
        handle(canvas, spot(hue, saturation), color, 20, "${selected + 1}")
    }

    override fun onTouchEvent(e: MotionEvent): Boolean {
        parent.requestDisallowInterceptTouchEvent(true)
        val points = marks
        if (e.actionMasked == MotionEvent.ACTION_DOWN) {
            downX = e.x; downY = e.y; moved = points == null
            // toucher une pastille la choisit sans la déplacer
            val near = points?.indices?.minByOrNull { place(points[it]).let { p -> hypot(p.first - e.x, p.second - e.y) } }
            if (near != null && place(points[near]).let { hypot(it.first - e.x, it.second - e.y) } < context.dp(28)) {
                if (near != selected) { selected = near; show(points[near]); onPick(near) }
            } else moved = true
        }
        if (!moved && hypot(e.x - downX, e.y - downY) > slop) moved = true
        dragging = e.actionMasked != MotionEvent.ACTION_UP && e.actionMasked != MotionEvent.ACTION_CANCEL
        if (!moved) return true
        val dx = e.x - width / 2f
        val dy = e.y - height / 2f
        hue = ((Math.toDegrees(atan2(dy, dx).toDouble()) + 360) % 360).toFloat()
        saturation = (hypot(dx, dy) / radius).coerceAtMost(1f)
        invalidate()
        if (dragging) onMove(color)
        if (e.actionMasked == MotionEvent.ACTION_UP) onCommit(color)
        return true
    }
}
