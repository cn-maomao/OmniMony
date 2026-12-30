# OmniMony

> **Multi-Platform Real Mobile OS Virtualization & Runtime Studio** — evolved from [NarYuki/Droidmony](https://github.com/NarYuki/Droidmony). **Zero fake UI demos — 100% real kernels, hypervisors, containers, firmware tools, and live display streaming.**

[简体中文](README.zh.md) · [Deployment Guide](docs/multi-platform-deployment.md) · [Apple iOS & iPhone Fold Guide](docs/apple-ios-fold.md) · [How Droidmony Works](docs/how-it-works.md)

---

## Multi-Environment Deployment

| Target | Entrypoint | Real Runtime Capabilities |
|---|---|---|
| **Android Phone (ARM64)** | `app/` + `shared/` + `runtime/` + `drivers/` | Full upstream Droidmony rootless no-VM `msh` runtime booting real Huawei HarmonyOS 7 (Phone & MateBook Pro PC) on ARM64 Android. |
| **Windows Desktop (10/11)** | `start-windows.bat` / `desktop/` | Native Electron Desktop Client embedding the Control Plane: **WHPX-accelerated Android Emulator (Phone, Real Foldable Hinge, OEM GSI `system.img`)**, **QEMU (live RFB/VNC Canvas)**, **Docker Redroid**, and **ADB Device Streaming**. |
| **Linux Desktop (x86_64 / ARM64)** | `./start-linux.sh` / `runtime/linux/launch-msh-linux.sh` | **KVM-accelerated Android Emulator**, **QEMU-KVM (RFB/VNC)**, **Docker Redroid**, **ADB Bridge**, and ARM64 native `msh` launcher. |
| **Docker Web UI (amd64 / arm64)** | `Dockerfile` + `docker-compose.yml` | Browser Studio on port `8787` with pure-TypeScript **RFB 3.8 VNC Canvas**, **live ADB/simctl MJPEG frame streaming**, real guest shell, live `logcat`, 1-click engine provisioner, and binary package/firmware inspectors. |

## Supported Real Mobile Operating Systems

- **Google Android 15 (Phone & Real Foldable):** 1-click `sdkmanager` installation of Android Emulator + Android 15 system image; boots hardware-accelerated via WHPX/KVM with live `adb emu sensor set hinge-angle0` folding.
- **HUAWEI HarmonyOS 7 (Pura 70 Pro+, MateBook Pro PC, Mate XT):** Native ARM64 `msh` runtime + built-in official Huawei CDN (`update.dbankcdn.com`) OTA downloader & `update.bin` TLV parser; x86_64 hosts run OpenHarmony ARM64 images via `qemu-system` or bridge physical/Droidmony phones via ADB/HDC.
- **Xiaomi HyperOS, vivo OriginOS, OPPO ColorOS, OnePlus OxygenOS, Samsung One UI, HONOR MagicOS:** Boot real OEM GSI `system.img` images on `android-avd` (with automatic foldable hinge AVD configs for MIX Fold 4, X Fold3 Pro, Find N5, OnePlus Open, Z Fold6, Magic V3) or `qemu-system`, run `docker-redroid`, or bridge real physical devices over ADB.
- **Apple iOS & Apple iPhone Fold:** Connect `darwin-simctl` to a local or SSH-bridged macOS Xcode Simulator (with 1-click Apple iPhone Fold `.simdevicetype.plist` generator), or configure `qemu-system` with a `qemu-t8030` / `vphone` binary + decrypted `kernelcache` / `dtb` / `ramdisk` / `rootfs` streamed over RFB VNC.

## Quick Start

```bat
:: Windows Desktop
start-windows.bat
```
```bash
# Linux Desktop
./start-linux.sh

# Docker Web UI (http://localhost:8787)
docker compose up -d --build
```

## License & Attribution
Licensed under **[GNU AGPL-3.0](LICENSE)**, evolved from [NarYuki/Droidmony](https://github.com/NarYuki/Droidmony). No proprietary vendor firmware is included in this repository.
