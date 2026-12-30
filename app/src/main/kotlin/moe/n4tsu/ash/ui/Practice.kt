package moe.n4tsu.ash.ui

import android.content.res.Configuration
import android.view.*
import androidx.activity.compose.BackHandler
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.*
import moe.n4tsu.ash.*
import moe.n4tsu.ash.R
import droidmony.*

/** Why three fingers did not open the menu: another number of them, begun too far from the edge, moved too little, or Android took them for a gesture of its own. */
private enum class Miss { NUMBER, PLACE, SHORT, ANDROID }

/** The gesture for the menu, tried out: the same judge as over HarmonyOS (droidmony.Swipe), on the whole window. */
class Practice(private val home: Home, private val done: () -> Unit) {
    var open by mutableStateOf(false); var knob by mutableStateOf<Knob?>(null); private var miss by mutableStateOf<Miss?>(null); private var most = 0; private var far = false
    private val swipe = Swipe(home.resources.displayMetrics.density)
    /** Every touch of the window comes by here first; true: it belongs to the gesture. */
    fun touch(e: MotionEvent): Boolean {
        if (open && !swipe.taken) return false
        val a = e.actionMasked; val n = e.pointerCount; val v = home.window.decorView; val wide = v.width > v.height; val x = FloatArray(n) { e.getX(it) }; val y = FloatArray(n) { e.getY(it) }; val end = a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_CANCEL
        if (a == MotionEvent.ACTION_DOWN) { most = 0; far = false }; most = maxOf(most, n); if (a == MotionEvent.ACTION_POINTER_DOWN && n == 3) far = if (wide) x.any { it >= v.width * .4f } else y.any { it >= v.height * .4f }
        val was = swipe.taken
        if (swipe.see(x, y, v.width, v.height, a != MotionEvent.ACTION_MOVE, end) == Swipe.Turn.OPEN) { v.performHapticFeedback(HapticFeedbackConstants.GESTURE_START); miss = null; open = true; done(); return true }
        if (end && !was && most > 1) miss = if (most != 3) Miss.NUMBER else if (a == MotionEvent.ACTION_CANCEL) Miss.ANDROID else if (far) Miss.PLACE else Miss.SHORT
        return was
    }
    @Composable fun hint(wide: Boolean): String? = when (miss) { null -> null
        Miss.NUMBER -> LocalLive.current.say.count(R.plurals.that_was_fingers_swipe_with, most)
        Miss.PLACE -> if (wide) t(R.string.begin_further_to_the_left) else t(R.string.begin_further_up_on_the)
        Miss.SHORT -> if (wide) t(R.string.swipe_a_little_further_straight) else t(R.string.swipe_a_little_further_straight_practice)
        Miss.ANDROID -> t(R.string.android_used_the_three_fingers) }
}
/** While `on`, the window's touches go to the practice first, or the button lies over the pages. */
@Composable fun rememberPractice(on: Boolean, way: String, done: () -> Unit): Practice? { val home = androidx.activity.compose.LocalActivity.current as? Home ?: return null; val now by rememberUpdatedState(done); val p = remember(home) { Practice(home) { now() } }
    DisposableEffect(on, way) { if (on && way != "button") home.first = p::touch; val k = if (on && way != "swipe") Knob(home) { p.open = true; now() } else null; k?.let { home.addContentView(it, it.layoutParams) }; p.knob = k; onDispose { home.first = null; p.knob = null; (k?.parent as? ViewGroup)?.removeView(k) } }
    LaunchedEffect(p.open, p.knob) { p.knob?.visibility = if (p.open) View.GONE else View.VISIBLE }; return p }

@Composable fun PracticePage(p: Practice?, tried: Boolean, way: String, set: (String) -> Unit) { val wide = LocalConfiguration.current.orientation == Configuration.ORIENTATION_LANDSCAPE; val l = LocalLive.current; val swipe = way != "button"; val hint = if (tried || !swipe) null else p?.hint(wide)
    // on its side the page shows little more than its head: there the hint takes the place of the explanation
    Question(R.drawable.ic_menu, if (swipe) t(R.string.open_the_menu_with_three) else t(R.string.open_the_menu_with_the), if (wide && hint != null) hint else if (swipe) t(R.string.while_harmonyos_runs_this_gesture) else t(R.string.while_harmonyos_runs_this_button)) {
        Standing(tried, t(R.string.done_practice), t(R.string.try_it_now), if (tried) (if (swipe) t(R.string.the_same_swipe_opens_the) else t(R.string.the_same_button_is_there)) else if (!swipe) t(R.string.tap_the_round_button_on) else if (wide) t(R.string.put_three_fingers_on_the) else t(R.string.put_three_fingers_on_the_practice), R.drawable.ic_menu)
        if (!wide && hint != null) Notice(R.drawable.ic_info, hint)
        if (swipe) Fingers(wide)
        Group(t(R.string.does_the_gesture_get_in), t(R.string.if_three_fingers_already_do)) {
            switch(R.drawable.ic_menu, l.t(R.string.use_a_button_on_the), null, way != "swipe") { set(if (it) "button" else "swipe") } } } }
/** Three fingers on a small phone, over and over, and the menu that follows them. */
@Composable private fun Fingers(wide: Boolean) { val s = MaterialTheme.colorScheme; val at by rememberInfiniteTransition(label = "fingers").animateFloat(0f, 1f, infiniteRepeatable(tween(2600, easing = LinearEasing)), label = "at")
    Box(Modifier.fillMaxWidth().padding(vertical = 4.dp), Alignment.Center) { Canvas(if (wide) Modifier.size(168.dp, 92.dp) else Modifier.size(92.dp, 168.dp)) {
        val r = CornerRadius(16.dp.toPx()); val move = FastOutSlowInEasing.transform(((at - .12f) / .4f).coerceIn(0f, 1f)); val menu = FastOutSlowInEasing.transform(((at - .34f) / .22f).coerceIn(0f, 1f)); val seen = (at / .1f).coerceAtMost(1f) * ((.64f - at) / .1f).coerceIn(0f, 1f); val rest = ((1f - at) / .08f).coerceAtMost(1f)
        val body = Path().apply { addRoundRect(androidx.compose.ui.geometry.RoundRect(Rect(Offset.Zero, size), r)) }; drawPath(body, s.surfaceBright)
        clipPath(body) { val long = (if (wide) size.width else size.height) * .5f; val out = (menu - 1) * long; drawRoundRect(s.primaryContainer, if (wide) Offset(out - r.x, 0f) else Offset(0f, out - r.y), if (wide) Size(long + r.x, size.height) else Size(size.width, long + r.y), r, alpha = rest) }
        drawPath(body, s.outlineVariant, style = Stroke(2.dp.toPx()))
        for (i in -1..1) { val along = .14f + .5f * move; val across = .5f + i * .2f; val c = if (wide) Offset(size.width * along, size.height * across) else Offset(size.width * across, size.height * (along + if (i == 0) -.03f else 0f)); drawCircle(s.primary, 7.dp.toPx(), c, seen) }
    } } }
/** The menu as it comes over HarmonyOS, with nothing behind its buttons yet. */
@Composable fun PracticeMenu(p: Practice) { val wide = LocalConfiguration.current.orientation == Configuration.ORIENTATION_LANDSCAPE; val m = MaterialTheme.motionScheme; val close = { p.open = false }; BackHandler(p.open) { close() }
    val dim by animateFloatAsState(if (p.open) .32f else 0f, m.defaultEffectsSpec(), label = "dim"); if (dim > 0f) Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = dim)).then(if (p.open) Modifier.clickable(remember { MutableInteractionSource() }, null) { close() } else Modifier))
    Box(Modifier.fillMaxSize()) { AnimatedVisibility(p.open, Modifier.align(if (wide) Alignment.CenterStart else Alignment.TopCenter), enter = if (wide) slideInHorizontally(m.defaultSpatialSpec()) { -it } else slideInVertically(m.defaultSpatialSpec()) { -it }, exit = if (wide) slideOutHorizontally(m.fastEffectsSpec()) { -it } else slideOutVertically(m.fastEffectsSpec()) { -it }) {
        Surface(if (wide) Modifier.fillMaxHeight().width(400.dp) else Modifier.fillMaxWidth().widthIn(max = 560.dp), if (wide) RoundedCornerShape(topEnd = 36.dp, bottomEnd = 36.dp) else RoundedCornerShape(bottomStart = 36.dp, bottomEnd = 36.dp), MaterialTheme.colorScheme.surfaceContainer) {
            Column(Modifier.verticalScroll(rememberScrollState()).safeDrawingPadding().padding(20.dp), Arrangement.spacedBy(20.dp)) {
                Head(t(R.string.the_menu_is_open), t(R.string.these_buttons_work_while_harmonyos), { Logo(64.dp) })
                Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) { Quick(R.drawable.ic_arrow_back, t(R.string.back)); Quick(R.drawable.ic_lock, t(R.string.lock)); Quick(R.drawable.ic_keyboard, t(R.string.keyboard)); Quick(R.drawable.ic_speed, t(R.string.meter)); Quick(R.drawable.ic_visibility, t(R.string.stay_on)) }
                val h = ButtonDefaults.MediumContainerHeight; Row { Onward(t(R.string.close), h) { close() } } } } } } }
