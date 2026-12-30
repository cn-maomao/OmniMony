package droidmony

/**
 * Execution tier describing how a mobile OS profile runs on a given host platform.
 *
 * - NATIVE_RUNTIME: Direct user-space kernel/syscall/binder runtime (msh) on ARM64 Android/Linux.
 * - VM_OR_CONTAINER: QEMU (KVM / WHPX / HVF / TCG), Linux LXC/Waydroid container, or ADB bridge.
 * - BRIDGE_OR_SANDBOX: Remote macOS Xcode simctl bridge, experimental XNU/QEMU-T8030, or interactive runtime sandbox.
 */
enum class ExecutionTier(val id: String) {
    NATIVE_RUNTIME("native-runtime"),
    VM_OR_CONTAINER("vm-container"),
    BRIDGE_OR_SANDBOX("bridge-sandbox")
}

enum class FormFactor(val id: String) {
    PHONE("phone"),
    FOLDABLE_BOOK("foldable-book"),
    TRIFOLD("trifold"),
    TABLET("tablet"),
    DESKTOP("desktop")
}

enum class OsFamily(
    val id: String,
    val displayName: String,
    val vendor: String,
    val packageExtensions: List<String>,
    val firmwareFormats: List<String>,
    val defaultBackend: String,
    val tier: ExecutionTier
) {
    HARMONYOS(
        id = "harmonyos",
        displayName = "HarmonyOS",
        vendor = "HUAWEI",
        packageExtensions = listOf(".hap", ".hsp", ".app"),
        firmwareFormats = listOf("Huawei UPDATE.APP / OTA ZIP", "OpenHarmony System Images"),
        defaultBackend = "msh-native",
        tier = ExecutionTier.NATIVE_RUNTIME
    ),
    HYPEROS(
        id = "hyperos",
        displayName = "HyperOS",
        vendor = "Xiaomi",
        packageExtensions = listOf(".apk", ".xapk", ".apex"),
        firmwareFormats = listOf("Fastboot TGZ", "Android A/B payload.bin", "GSI System IMG"),
        defaultBackend = "qemu-kvm",
        tier = ExecutionTier.VM_OR_CONTAINER
    ),
    ORIGINOS(
        id = "originos",
        displayName = "OriginOS",
        vendor = "vivo",
        packageExtensions = listOf(".apk", ".xapk"),
        firmwareFormats = listOf("Android A/B payload.bin", "vivo OTA ZIP", "GSI System IMG"),
        defaultBackend = "qemu-kvm",
        tier = ExecutionTier.VM_OR_CONTAINER
    ),
    COLOROS(
        id = "coloros",
        displayName = "ColorOS",
        vendor = "OPPO",
        packageExtensions = listOf(".apk", ".xapk"),
        firmwareFormats = listOf("OPlus payload.bin", "OPPO OFP/ZIP", "GSI System IMG"),
        defaultBackend = "qemu-kvm",
        tier = ExecutionTier.VM_OR_CONTAINER
    ),
    OXYGENOS(
        id = "oxygenos",
        displayName = "OxygenOS",
        vendor = "OnePlus",
        packageExtensions = listOf(".apk", ".xapk"),
        firmwareFormats = listOf("OnePlus payload.bin", "GSI System IMG"),
        defaultBackend = "qemu-kvm",
        tier = ExecutionTier.VM_OR_CONTAINER
    ),
    ONEUI(
        id = "oneui",
        displayName = "One UI",
        vendor = "Samsung",
        packageExtensions = listOf(".apk", ".xapk"),
        firmwareFormats = listOf("Samsung AP TAR/LZ4", "GSI System IMG"),
        defaultBackend = "qemu-kvm",
        tier = ExecutionTier.VM_OR_CONTAINER
    ),
    MAGICOS(
        id = "magicos",
        displayName = "MagicOS",
        vendor = "HONOR",
        packageExtensions = listOf(".apk", ".xapk"),
        firmwareFormats = listOf("HONOR UPDATE.APP / ZIP", "GSI System IMG"),
        defaultBackend = "qemu-kvm",
        tier = ExecutionTier.VM_OR_CONTAINER
    ),
    AOSP(
        id = "aosp",
        displayName = "AOSP / Pixel",
        vendor = "Google",
        packageExtensions = listOf(".apk", ".apex"),
        firmwareFormats = listOf("AOSP GSI IMG", "Android AVD System Image", "payload.bin"),
        defaultBackend = "qemu-kvm",
        tier = ExecutionTier.VM_OR_CONTAINER
    ),
    IOS(
        id = "ios",
        displayName = "iOS",
        vendor = "Apple",
        packageExtensions = listOf(".ipa"),
        firmwareFormats = listOf("Apple IPSW (BuildManifest.plist)", "Xcode Simulator Runtime"),
        defaultBackend = "darwin-bridge",
        tier = ExecutionTier.BRIDGE_OR_SANDBOX
    ),
    IOS_FOLD(
        id = "ios-fold",
        displayName = "iOS Fold",
        vendor = "Apple",
        packageExtensions = listOf(".ipa"),
        firmwareFormats = listOf("Apple IPSW (Fold Profile)", "Xcode Custom Foldable Runtime"),
        defaultBackend = "darwin-bridge",
        tier = ExecutionTier.BRIDGE_OR_SANDBOX
    );

    companion object {
        fun byId(id: String): OsFamily = entries.firstOrNull { it.id == id } ?: HARMONYOS
    }
}

data class DisplaySpec(
    val width: Int,
    val height: Int,
    val dpi: Int,
    val refreshHz: Int = 120,
    val coverWidth: Int = 0,
    val coverHeight: Int = 0,
    val coverDpi: Int = 0
) {
    val hasCoverDisplay: Boolean get() = coverWidth > 0 && coverHeight > 0
}

data class SystemProfile(
    val id: String,
    val family: OsFamily,
    val name: String,
    val modelCode: String,
    val osVersion: String,
    val formFactor: FormFactor,
    val arch: String,
    val display: DisplaySpec,
    val storageGb: Int,
    val defaultProps: Map<String, String> = emptyMap()
)

object SystemCatalog {
    val profiles: List<SystemProfile> = listOf(
        // Huawei HarmonyOS
        SystemProfile(
            id = "huawei-pura70-pro-plus",
            family = OsFamily.HARMONYOS,
            name = "HUAWEI Pura 70 Pro+",
            modelCode = "HBN-AL10",
            osVersion = "HarmonyOS 7.0",
            formFactor = FormFactor.PHONE,
            arch = "arm64-v8a",
            display = DisplaySpec(1260, 2844, 460, 120),
            storageGb = 13,
            defaultProps = mapOf("const.product.brand" to "HUAWEI", "const.product.model" to "HBN-AL10")
        ),
        SystemProfile(
            id = "huawei-matebook-pro",
            family = OsFamily.HARMONYOS,
            name = "HUAWEI MateBook Pro",
            modelCode = "MRG-W76",
            osVersion = "HarmonyOS PC 7.0",
            formFactor = FormFactor.DESKTOP,
            arch = "arm64-v8a",
            display = DisplaySpec(3120, 2080, 264, 120),
            storageGb = 22,
            defaultProps = mapOf("const.product.brand" to "HUAWEI", "const.product.devicetype" to "2in1")
        ),
        SystemProfile(
            id = "huawei-mate-xt-trifold",
            family = OsFamily.HARMONYOS,
            name = "HUAWEI Mate XT Ultimate Design",
            modelCode = "GRL-AL10",
            osVersion = "HarmonyOS 7.0 Tri-Fold",
            formFactor = FormFactor.TRIFOLD,
            arch = "arm64-v8a",
            display = DisplaySpec(2232, 3184, 382, 90, coverWidth = 1008, coverHeight = 2232, coverDpi = 382),
            storageGb = 16,
            defaultProps = mapOf("const.product.brand" to "HUAWEI", "const.product.foldable" to "trifold")
        ),
        // Xiaomi HyperOS
        SystemProfile(
            id = "xiaomi-15-ultra",
            family = OsFamily.HYPEROS,
            name = "Xiaomi 15 Ultra",
            modelCode = "25010PN30C",
            osVersion = "HyperOS 2.0 (Android 15)",
            formFactor = FormFactor.PHONE,
            arch = "arm64-v8a",
            display = DisplaySpec(1440, 3200, 522, 120),
            storageGb = 12,
            defaultProps = mapOf("ro.product.brand" to "Xiaomi", "ro.miui.ui.version.name" to "OS2.0")
        ),
        SystemProfile(
            id = "xiaomi-mix-fold4",
            family = OsFamily.HYPEROS,
            name = "Xiaomi MIX Fold 4",
            modelCode = "24072PX77C",
            osVersion = "HyperOS 2.0 Fold",
            formFactor = FormFactor.FOLDABLE_BOOK,
            arch = "arm64-v8a",
            display = DisplaySpec(2224, 2488, 418, 120, coverWidth = 1080, coverHeight = 2520, coverDpi = 418),
            storageGb = 14,
            defaultProps = mapOf("ro.product.brand" to "Xiaomi", "ro.miui.ui.version.name" to "OS2.0", "persist.sys.muiltdisplay_type" to "2")
        ),
        SystemProfile(
            id = "xiaomi-pad7-pro",
            family = OsFamily.HYPEROS,
            name = "Xiaomi Pad 7 Pro",
            modelCode = "24091RPADC",
            osVersion = "HyperOS 2.0 Pad",
            formFactor = FormFactor.TABLET,
            arch = "arm64-v8a",
            display = DisplaySpec(3200, 2136, 345, 144),
            storageGb = 14,
            defaultProps = mapOf("ro.product.brand" to "Xiaomi", "ro.build.characteristics" to "tablet")
        ),
        // vivo OriginOS
        SystemProfile(
            id = "vivo-x200-pro",
            family = OsFamily.ORIGINOS,
            name = "vivo X200 Pro",
            modelCode = "V2405A",
            osVersion = "OriginOS 5 (Android 15)",
            formFactor = FormFactor.PHONE,
            arch = "arm64-v8a",
            display = DisplaySpec(1260, 2800, 452, 120),
            storageGb = 12,
            defaultProps = mapOf("ro.product.brand" to "vivo", "ro.vivo.os.build.display.id" to "OriginOS 5")
        ),
        SystemProfile(
            id = "vivo-x-fold3-pro",
            family = OsFamily.ORIGINOS,
            name = "vivo X Fold3 Pro",
            modelCode = "V2337A",
            osVersion = "OriginOS 5 Fold",
            formFactor = FormFactor.FOLDABLE_BOOK,
            arch = "arm64-v8a",
            display = DisplaySpec(2200, 2480, 412, 120, coverWidth = 1172, coverHeight = 2748, coverDpi = 457),
            storageGb = 14,
            defaultProps = mapOf("ro.product.brand" to "vivo", "ro.vivo.product.solution" to "fold")
        ),
        // OPPO ColorOS
        SystemProfile(
            id = "oppo-find-x8-ultra",
            family = OsFamily.COLOROS,
            name = "OPPO Find X8 Ultra",
            modelCode = "PKJ110",
            osVersion = "ColorOS 15 (Android 15)",
            formFactor = FormFactor.PHONE,
            arch = "arm64-v8a",
            display = DisplaySpec(1440, 3168, 510, 120),
            storageGb = 12,
            defaultProps = mapOf("ro.product.brand" to "OPPO", "ro.build.version.oplusrom" to "V15.0.0")
        ),
        SystemProfile(
            id = "oppo-find-n5",
            family = OsFamily.COLOROS,
            name = "OPPO Find N5",
            modelCode = "PKH110",
            osVersion = "ColorOS 15 Fold",
            formFactor = FormFactor.FOLDABLE_BOOK,
            arch = "arm64-v8a",
            display = DisplaySpec(2248, 2480, 412, 120, coverWidth = 1140, coverHeight = 2616, coverDpi = 431),
            storageGb = 14,
            defaultProps = mapOf("ro.product.brand" to "OPPO", "ro.oplus.display.foldable" to "1")
        ),
        // OnePlus OxygenOS
        SystemProfile(
            id = "oneplus-13",
            family = OsFamily.OXYGENOS,
            name = "OnePlus 13",
            modelCode = "CPH2653",
            osVersion = "OxygenOS 15 (Android 15)",
            formFactor = FormFactor.PHONE,
            arch = "arm64-v8a",
            display = DisplaySpec(1440, 3168, 510, 120),
            storageGb = 12,
            defaultProps = mapOf("ro.product.brand" to "OnePlus", "ro.oxygen.version" to "15.0")
        ),
        // Samsung One UI
        SystemProfile(
            id = "samsung-z-fold6",
            family = OsFamily.ONEUI,
            name = "Samsung Galaxy Z Fold6",
            modelCode = "SM-F9560",
            osVersion = "One UI 7 (Android 15)",
            formFactor = FormFactor.FOLDABLE_BOOK,
            arch = "arm64-v8a",
            display = DisplaySpec(1856, 2160, 374, 120, coverWidth = 968, coverHeight = 2376, coverDpi = 410),
            storageGb = 14,
            defaultProps = mapOf("ro.product.brand" to "samsung", "ro.build.version.oneui" to "70000")
        ),
        // Honor MagicOS
        SystemProfile(
            id = "honor-magic-v3",
            family = OsFamily.MAGICOS,
            name = "HONOR Magic V3",
            modelCode = "FCP-AN10",
            osVersion = "MagicOS 9.0",
            formFactor = FormFactor.FOLDABLE_BOOK,
            arch = "arm64-v8a",
            display = DisplaySpec(2156, 2344, 402, 120, coverWidth = 1060, coverHeight = 2376, coverDpi = 402),
            storageGb = 14,
            defaultProps = mapOf("ro.product.brand" to "HONOR", "ro.comp.real.hl.product_base_version" to "MagicOS 9.0")
        ),
        // Google AOSP
        SystemProfile(
            id = "google-pixel9-pro-aosp",
            family = OsFamily.AOSP,
            name = "Google Pixel 9 Pro (AOSP GSI)",
            modelCode = "caiman",
            osVersion = "Android 15 AOSP",
            formFactor = FormFactor.PHONE,
            arch = "arm64-v8a",
            display = DisplaySpec(1280, 2856, 495, 120),
            storageGb = 8,
            defaultProps = mapOf("ro.product.brand" to "google", "ro.product.device" to "caiman")
        ),
        // Apple iOS
        SystemProfile(
            id = "apple-iphone-17-pro",
            family = OsFamily.IOS,
            name = "Apple iPhone 17 Pro",
            modelCode = "iPhone18,2",
            osVersion = "iOS 26 (Darwin / XNU arm64e)",
            formFactor = FormFactor.PHONE,
            arch = "arm64e",
            display = DisplaySpec(1206, 2622, 460, 120),
            storageGb = 10,
            defaultProps = mapOf("hw.machine" to "iPhone18,2", "kern.ostype" to "Darwin", "ui.island" to "dynamic")
        ),
        // Apple Foldable iOS (iPhone Fold)
        SystemProfile(
            id = "apple-iphone-fold",
            family = OsFamily.IOS_FOLD,
            name = "Apple iPhone Fold",
            modelCode = "iPhoneFold1,1",
            osVersion = "iOS Fold 26 (Continuity Dual-Display)",
            formFactor = FormFactor.FOLDABLE_BOOK,
            arch = "arm64e",
            display = DisplaySpec(2160, 1920, 420, 120, coverWidth = 1170, coverHeight = 2532, coverDpi = 460),
            storageGb = 12,
            defaultProps = mapOf(
                "hw.machine" to "iPhoneFold1,1",
                "kern.ostype" to "Darwin",
                "ui.fold.continuity" to "1",
                "ui.fold.stagemanager" to "1",
                "ui.island" to "dynamic"
            )
        )
    )

    fun byId(id: String): SystemProfile = profiles.firstOrNull { it.id == id } ?: profiles.first()
    fun byFamily(family: OsFamily): List<SystemProfile> = profiles.filter { it.family == family }
    fun foldables(): List<SystemProfile> = profiles.filter { it.formFactor == FormFactor.FOLDABLE_BOOK || it.formFactor == FormFactor.TRIFOLD }
}
