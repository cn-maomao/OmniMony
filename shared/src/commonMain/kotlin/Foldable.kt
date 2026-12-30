package droidmony

/**
 * Hinge physics, foldable screen geometry, and Apple iOS Fold / Android / HarmonyOS Tri-Fold posture calculations.
 */
enum class FoldPosture(val id: String) {
    FLAT("flat"),
    FOLDED("folded"),
    TENT("tent"),
    TABLETOP_FLEX("tabletop-flex"),
    HALF_OPEN("half-open"),
    UNFOLDED("unfolded"),
    TRIFOLD_SINGLE("trifold-single"),
    TRIFOLD_DUAL("trifold-dual"),
    TRIFOLD_TRIPLE("trifold-triple")
}

data class ActiveDisplayGeometry(
    val width: Int,
    val height: Int,
    val dpi: Int,
    val posture: FoldPosture,
    val isCoverScreen: Boolean,
    val splitPaneEnabled: Boolean,
    val flexModeEnabled: Boolean,
    val activePanels: Int
)

object Foldable {
    fun clampAngle(angle: Int): Int = angle.coerceIn(0, 180)

    /** Classify a book-style foldable posture from its hinge angle (0° closed .. 180° completely flat). */
    fun bookPosture(angle: Int): FoldPosture {
        val a = clampAngle(angle)
        return when {
            a < 25 -> FoldPosture.FOLDED
            a < 75 -> FoldPosture.HALF_OPEN
            a <= 135 -> FoldPosture.TABLETOP_FLEX
            a < 165 -> FoldPosture.HALF_OPEN
            else -> FoldPosture.UNFOLDED
        }
    }

    /** Classify tri-fold panel configuration (1 = cover single, 2 = dual book, 3 = full triple tablet). */
    fun trifoldPosture(angle: Int): FoldPosture {
        val a = clampAngle(angle)
        return when {
            a < 45 -> FoldPosture.TRIFOLD_SINGLE
            a < 135 -> FoldPosture.TRIFOLD_DUAL
            else -> FoldPosture.TRIFOLD_TRIPLE
        }
    }

    /** Compute the active viewport geometry for any system profile at a given hinge angle. */
    fun resolveGeometry(profile: SystemProfile, hingeAngle: Int): ActiveDisplayGeometry {
        val d = profile.display
        val a = clampAngle(hingeAngle)
        return when (profile.formFactor) {
            FormFactor.FOLDABLE_BOOK -> {
                val posture = bookPosture(a)
                val cover = posture == FoldPosture.FOLDED && d.hasCoverDisplay
                val w = if (cover) d.coverWidth else d.width
                val h = if (cover) d.coverHeight else d.height
                val dpi = if (cover) d.coverDpi else d.dpi
                val flex = posture == FoldPosture.TABLETOP_FLEX
                val split = !cover && (posture == FoldPosture.UNFOLDED || posture == FoldPosture.HALF_OPEN)
                ActiveDisplayGeometry(w, h, dpi, posture, cover, split, flex, if (cover) 1 else 2)
            }
            FormFactor.TRIFOLD -> {
                val posture = trifoldPosture(a)
                when (posture) {
                    FoldPosture.TRIFOLD_SINGLE -> ActiveDisplayGeometry(
                        width = if (d.hasCoverDisplay) d.coverWidth else d.width / 3,
                        height = if (d.hasCoverDisplay) d.coverHeight else d.height,
                        dpi = if (d.hasCoverDisplay) d.coverDpi else d.dpi,
                        posture = posture,
                        isCoverScreen = true,
                        splitPaneEnabled = false,
                        flexModeEnabled = false,
                        activePanels = 1
                    )
                    FoldPosture.TRIFOLD_DUAL -> ActiveDisplayGeometry(
                        width = (d.width * 2) / 3,
                        height = d.height,
                        dpi = d.dpi,
                        posture = posture,
                        isCoverScreen = false,
                        splitPaneEnabled = true,
                        flexModeEnabled = false,
                        activePanels = 2
                    )
                    else -> ActiveDisplayGeometry(
                        width = d.width,
                        height = d.height,
                        dpi = d.dpi,
                        posture = FoldPosture.TRIFOLD_TRIPLE,
                        isCoverScreen = false,
                        splitPaneEnabled = true,
                        flexModeEnabled = false,
                        activePanels = 3
                    )
                }
            }
            else -> ActiveDisplayGeometry(
                width = d.width,
                height = d.height,
                dpi = d.dpi,
                posture = FoldPosture.FLAT,
                isCoverScreen = false,
                splitPaneEnabled = profile.formFactor == FormFactor.DESKTOP || profile.formFactor == FormFactor.TABLET,
                flexModeEnabled = false,
                activePanels = 1
            )
        }
    }

    /** Apple iOS Fold Stage Manager split ratio (primary pane fraction) based on posture and orientation. */
    fun iosFoldSplitRatio(posture: FoldPosture): Float = when (posture) {
        FoldPosture.UNFOLDED -> 0.52f
        FoldPosture.HALF_OPEN -> 0.50f
        FoldPosture.TABLETOP_FLEX -> 0.55f
        else -> 1.0f
    }
}
