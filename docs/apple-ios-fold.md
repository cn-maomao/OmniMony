# Apple iOS & Apple Foldable (iPhone Fold) Support Architecture

OmniMony introduces dedicated profiles and tooling for **Apple iOS** (`apple-iphone-17-pro`) and **Apple Foldable iOS** (`apple-iphone-fold`, book-style dual-display foldable).

## 1. Apple iPhone Fold Display & Hinge Specification

| State | Hinge Angle | Active Display | Resolution & DPI | Multitasking Mode |
|---|---|---|---|---|
| **Folded (Cover)** | `0° – 24°` | 6.1" Cover Display | `1170 × 2532` @ 120Hz (460 dpi) | Single-screen with Dynamic Island & App Continuity |
| **Flex / Tabletop** | `75° – 135°` | 7.8" Split Flex | `2160 × 1920` @ 120Hz (420 dpi) | Top viewport + bottom Flex Touchpad & Quick Dock |
| **Half-Open / Unfolded** | `165° – 180°` | 7.8" Inner Display | `2160 × 1920` @ 120Hz (420 dpi) | **Stage Manager Dual-Pane Split View** (`52% / 48%`) |

All foldable geometry calculations are shared consistently across both Kotlin Multiplatform (`shared/src/commonMain/kotlin/Foldable.kt`) and the TypeScript Control Plane (`server/src/catalog/systems.ts`).

## 2. Execution Paths (Honest Technical Boundaries)

Because Apple's iOS / Darwin XNU `arm64e` kernelcache and Secure Enclave firmware are proprietary and cryptographically signed, OmniMony supports three clear modes without shipping any Apple firmware:

1. **Remote / Local macOS Xcode `simctl` Bridge (`darwin-bridge`)**
   - On macOS hosts (or from Windows/Linux/Docker over SSH to a macOS build machine), OmniMony coordinates `xcrun simctl` and generates an authentic CoreSimulator **`*.simdevicetype.plist`** for Apple iPhone Fold (`GET /api/containers/:id/darwin-profile`) encoding cover/inner screen geometry, `supportsFoldContinuity`, `supportsStageManager`, and Dynamic Island flags.
2. **Real Binary `.ipa` & `.ipsw` Inspection**
   - Upload any `.ipa` or `.ipsw` in **Package & Firmware Lab**: OmniMony parses `Payload/*.app/Info.plist` (both XML plist and Apple `bplist00`), detects Mach-O `arm64` / `arm64e` / `x86_64` headers, verifies `_CodeSignature/CodeResources`, checks Stage Manager / Fold Continuity compatibility (`UIRequiresFullScreen`), and inspects IPSW `BuildManifest.plist` metadata.
3. **Zero-Dependency Interactive iOS & iOS Fold Runtime Sandbox (`sandbox`)**
   - Runs immediately on Windows, Linux, and Docker without needing a Mac: lets you test Dynamic Island, continuous 0°–180° folding animations, Flex Tabletop mode, Stage Manager dual-pane multitasking, Darwin Shell commands (`sw_vers`, `sysctl`, `foldctl status`, `uname -a`), snapshots, and virtual files.
