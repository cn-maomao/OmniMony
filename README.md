# OmniMony

> **Multi-Platform, Multi-OS Mobile Virtualization, Runtime & Foldable Studio** — evolved from [NarYuki/Droidmony](https://github.com/NarYuki/Droidmony).

[简体中文](README.zh.md) · [Deployment Guide](docs/multi-platform-deployment.md) · [Apple iOS & iPhone Fold Guide](docs/apple-ios-fold.md) · [How Droidmony Works](docs/how-it-works.md) · [Android Build](docs/building.md)

---

**OmniMony** expands **Droidmony** (running Huawei HarmonyOS natively on Android without root or VM) into a unified **multi-environment** (**Android · Windows Desktop · Linux Desktop · Docker Web UI**) and **multi-OS** (**Huawei HarmonyOS · Xiaomi HyperOS · vivo OriginOS · OPPO ColorOS · OnePlus OxygenOS · Samsung One UI · HONOR MagicOS · Google AOSP · Apple iOS · Apple iOS Fold**) mobile runtime & testing studio.

## Deployment Targets

| Platform | Entrypoint | Capabilities |
|---|---|---|
| **Android Phone (ARM64)** | `app/` + `shared/` + `runtime/` + `drivers/` | Original Droidmony rootless no-VM `msh` HarmonyOS runtime + extended Multi-OS catalog & foldable geometry in Kotlin Multiplatform (`shared/`). |
| **Windows Desktop (10/11)** | `desktop/` (`start-windows.bat`) | Native Electron Desktop Studio embedding the local Control Plane, WHPX/QEMU orchestration, ADB device streaming, and interactive multi-OS viewports. |
| **Linux Desktop (x86_64 & ARM64)** | `desktop/` (`start-linux.sh`) + `runtime/linux/launch-msh-linux.sh` | Electron Desktop App (`.AppImage` / `.deb` / `.tar.gz`), KVM/QEMU acceleration, Waydroid/LXC container bridge, and ARM64 native `msh` launcher. |
| **Docker Web UI (amd64 & arm64)** | `Dockerfile` + `docker-compose.yml` | Zero-install browser Studio on port `8787` with WebSocket live telemetry, REST API, optional QEMU/KVM (`docker-compose.kvm.yml`), and persistent volumes. |

## Supported Mobile Operating Systems & Execution Tiers

OmniMony is transparent about the underlying execution physics of every mobile OS:

| Brand / OS | Included Device Profiles | Form Factors | Execution Backends | Package / Firmware Support |
|---|---|---|---|---|
| **HUAWEI HarmonyOS** | Pura 70 Pro+, MateBook Pro (PC), Mate XT Ultimate Design (Tri-Fold) | Phone, Desktop PC, Tri-Fold | `msh-native` (ARM64 Android/Linux), `qemu-kvm`, `qemu-whpx`, `adb-bridge`, `sandbox` | `.hap`, `.hsp` (with local v3 signer), Huawei `UPDATE.APP` / OTA `.zip` |
| **Xiaomi HyperOS** | Xiaomi 15 Ultra, MIX Fold 4, Pad 7 Pro | Phone, Book Foldable, Tablet | `qemu-kvm`, `qemu-whpx`, `linux-container`, `adb-bridge`, `sandbox` | `.apk`, `.xapk`, Fastboot TGZ, `payload.bin`, GSI `.img` |
| **vivo OriginOS** | vivo X200 Pro, vivo X Fold3 Pro | Phone, Book Foldable | `qemu-kvm`, `qemu-whpx`, `linux-container`, `adb-bridge`, `sandbox` | `.apk`, `.xapk`, `payload.bin`, GSI `.img` |
| **OPPO ColorOS** | OPPO Find X8 Ultra, OPPO Find N5 | Phone, Book Foldable | `qemu-kvm`, `qemu-whpx`, `linux-container`, `adb-bridge`, `sandbox` | `.apk`, `.xapk`, OPlus `payload.bin`, GSI `.img` |
| **OnePlus OxygenOS** | OnePlus 13, OnePlus Open | Phone, Book Foldable | `qemu-kvm`, `qemu-whpx`, `linux-container`, `adb-bridge`, `sandbox` | `.apk`, `.xapk`, `payload.bin`, GSI `.img` |
| **Samsung One UI** | Galaxy S25 Ultra, Galaxy Z Fold6 | Phone, Book Foldable | `qemu-kvm`, `qemu-whpx`, `linux-container`, `adb-bridge`, `sandbox` | `.apk`, `.xapk`, GSI `.img` |
| **HONOR MagicOS** | HONOR Magic V3 | Book Foldable | `qemu-kvm`, `qemu-whpx`, `linux-container`, `adb-bridge`, `sandbox` | `.apk`, `.xapk`, GSI `.img` |
| **Google AOSP / Pixel** | Pixel 9 Pro (AOSP GSI) | Phone | `qemu-kvm`, `qemu-whpx`, `linux-container`, `adb-bridge`, `sandbox` | `.apk`, AOSP GSI / AVD `.img` |
| **Apple iOS** | iPhone 17 Pro (Dynamic Island) | Phone (`arm64e`) | `darwin-bridge` (macOS Xcode `simctl` local/SSH), experimental QEMU-T8030 plan, `sandbox` | `.ipa` (XML & `bplist00` + Mach-O arch parser), `.ipsw` (`BuildManifest.plist`) |
| **Apple iOS Fold** | **Apple iPhone Fold** (6.1" Cover ↔ 7.8" Inner) | Book Foldable (`arm64e`) | `darwin-bridge` + Xcode `.simdevicetype.plist` generator + `sandbox` | Continuous 0°–180° hinge, Flex Tabletop (75°–135°), App Continuity & Stage Manager Split View |

> **Technical Honesty Note on Apple iOS / iOS Fold:** Apple's production iOS kernelcache and Secure Enclave binaries are closed-source and hardware-signed. OmniMony never bundles any vendor firmware (Huawei, Xiaomi, vivo, OPPO, or Apple). For real Darwin/iOS execution, pair OmniMony's `darwin-bridge` with a local or networked macOS host running Xcode `simctl` (using our exported custom Apple Foldable `.simdevicetype.plist`), or use the built-in zero-dependency Interactive Runtime Sandbox for immediate cross-platform UI/continuity/package prototyping on Windows, Linux, and Docker.

## Built-in Studio Features

- **Multi-Device Side-by-Side Matrix & Sync Broadcast:** Run and view HarmonyOS, HyperOS, OriginOS, ColorOS, and Apple iOS Fold side by side, with synchronized key/action broadcasting.
- **Foldable Hinge & Posture Lab:** Real-time 0°–180° hinge slider, Cover Screen ↔ Flex Tabletop ↔ Unfolded Dual-Pane Stage Manager transitions, Tri-Fold 1/2/3-panel geometry (Mate XT), and toggleable crease guides.
- **Universal Binary Package & Firmware Inspector:** Pure-TypeScript binary parsers for `.hap`/`.hsp`, `.apk`/`.xapk` (including Android AXML string-pool decoding), `.ipa` (`Info.plist` + Mach-O `arm64`/`arm64e` detection), Huawei `UPDATE.APP`, Android `payload.bin` (`CrAU`), and Apple `.ipsw`.
- **Snapshots, Cloning & Portable Bundles:** Save/restore named container checkpoints, clone devices with fresh randomized serials/UDIDs, and export/import `.omnimony.json` bundles.
- **Hardware & Sensor Injection Deck:** Live Battery, Charging, 5G+/Wi-Fi 7/Airplane Mode, GPS Location Presets, Dark Mode, Brightness, Glass Material Level, HDR, Rotation, and PNG screenshot capture.
- **Device Shell, Structured Live Logs & Virtual Filesystem:** Interactive OS-aware shell (`param get`, `getprop`, `sw_vers`, `foldctl status`, `ps`, `ls`, `cat`, or real `adb shell`), filterable live logs over WebSocket, and virtual file explorer.
- **Host Capability Auto-Diagnostics & ADB Bridge:** Automatically detects Windows WHPX, Linux KVM, WSL2, QEMU, ADB, Waydroid, Docker, and connected Android phones for 1-click live screen streaming.
- **Tri-lingual UI:** Instant switching between **简体中文**, **English**, and **日本語**.

## Quick Start

### 1. Docker Web UI (Recommended for Servers / Quick Try)

```bash
docker compose up -d --build
# Open http://localhost:8787
```

With Linux KVM + QEMU bundled inside Docker:

```bash
docker compose -f docker-compose.yml -f docker-compose.kvm.yml up -d --build
```

### 2. Windows & Linux Desktop App

```bash
npm install
npm run build
npm run desktop:dev
```

Or double-click `start-windows.bat` on Windows / run `./start-linux.sh` on Linux.
Build distributable installers:

```bash
npm run desktop:dist:win    # Windows NSIS .exe + Portable
npm run desktop:dist:linux  # Linux .AppImage + .deb + .tar.gz
```

### 3. Android APK (Original Droidmony ARM64 Runtime)

See [docs/building.md](docs/building.md) and run `sh build.sh all` on Linux/macOS with Android SDK/NDK + JDK 21.

### 4. Run Tests

```bash
npm test
```

## Attribution & License

OmniMony is licensed under **[GNU AGPL-3.0](LICENSE)** and directly builds upon **[NarYuki/Droidmony](https://github.com/NarYuki/Droidmony)** (which was inspired by [tiann/iDroid](https://github.com/tiann/iDroid)). See [THIRD_PARTY.md](THIRD_PARTY.md) for all third-party component licenses. This repository contains **no proprietary vendor firmware**.
