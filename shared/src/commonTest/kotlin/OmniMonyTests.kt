package droidmony

import kotlin.test.*

class OmniMonyTests {

    @Test fun multiOsCatalogCoversAllRequestedVendors() {
        val families = SystemCatalog.profiles.map { it.family }.toSet()
        assertTrue(OsFamily.HARMONYOS in families)
        assertTrue(OsFamily.HYPEROS in families)
        assertTrue(OsFamily.ORIGINOS in families)
        assertTrue(OsFamily.COLOROS in families)
        assertTrue(OsFamily.OXYGENOS in families)
        assertTrue(OsFamily.ONEUI in families)
        assertTrue(OsFamily.MAGICOS in families)
        assertTrue(OsFamily.AOSP in families)
        assertTrue(OsFamily.IOS in families)
        assertTrue(OsFamily.IOS_FOLD in families)
        assertTrue(SystemCatalog.foldables().size >= 6)
    }

    @Test fun appleFoldableGeometryAndContinuity() {
        val fold = SystemCatalog.byId("apple-iphone-fold")
        assertEquals(OsFamily.IOS_FOLD, fold.family)
        assertEquals(FormFactor.FOLDABLE_BOOK, fold.formFactor)

        val closed = Foldable.resolveGeometry(fold, 0)
        assertTrue(closed.isCoverScreen)
        assertEquals(FoldPosture.FOLDED, closed.posture)
        assertEquals(1170, closed.width)
        assertEquals(2532, closed.height)
        assertFalse(closed.splitPaneEnabled)
        assertEquals(1.0f, Foldable.iosFoldSplitRatio(closed.posture))

        val flex = Foldable.resolveGeometry(fold, 105)
        assertFalse(flex.isCoverScreen)
        assertEquals(FoldPosture.TABLETOP_FLEX, flex.posture)
        assertTrue(flex.flexModeEnabled)
        assertEquals(2160, flex.width)

        val open = Foldable.resolveGeometry(fold, 180)
        assertFalse(open.isCoverScreen)
        assertEquals(FoldPosture.UNFOLDED, open.posture)
        assertTrue(open.splitPaneEnabled)
        assertEquals(2, open.activePanels)
        assertTrue(Foldable.iosFoldSplitRatio(open.posture) in 0.45f..0.6f)
    }

    @Test fun trifoldPosturesResolveAllThreeStates() {
        val xt = SystemCatalog.byId("huawei-mate-xt-trifold")
        val single = Foldable.resolveGeometry(xt, 10)
        val dual = Foldable.resolveGeometry(xt, 90)
        val triple = Foldable.resolveGeometry(xt, 180)
        assertEquals(1, single.activePanels)
        assertEquals(2, dual.activePanels)
        assertEquals(3, triple.activePanels)
        assertTrue(single.width < dual.width && dual.width < triple.width)
    }

    @Test fun settingsRemainBackwardCompatibleWithDroidmony() {
        val s = Settings("name=My Fold\nos.family=ios-fold\nos.profile=apple-iphone-fold\nfold.angle=110\n")
        val d = Device("d1", s)
        assertEquals(OsFamily.IOS_FOLD, d.osFamily)
        assertEquals("apple-iphone-fold", d.profile.id)
        assertEquals(110, d.foldAngle)

        val legacy = Settings("name=Pura\n")
        val legacyDev = Device("msh", legacy)
        assertEquals(OsFamily.HARMONYOS, legacyDev.osFamily)
        assertEquals("huawei-pura70-pro-plus", legacyDev.profile.id)
    }
}
