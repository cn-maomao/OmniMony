# Multi-Platform Deployment Guide

OmniMony supports four first-class deployment targets from a single repository.

## 1. Docker Web UI (Linux / Windows Docker Desktop / ARM64 Servers)

### Standard Deployment (Lightweight Web Studio + Package Lab + ADB/Darwin Bridge)

```bash
docker compose up -d --build
```

Access the Web Studio at `http://localhost:8787`.

### Full Virtualization Deployment (Linux + KVM + QEMU bundled)

```bash
docker compose -f docker-compose.yml -f docker-compose.kvm.yml up -d --build
```

Mount your extracted AOSP GSI / HyperOS / OriginOS / ColorOS `.img` or `.qcow2` images into `./firmware/` (mapped read-only to `/firmware` inside the container), then select `qemu-kvm` in the container's **Identity & Engine** tab and point `firmwarePath` to `/firmware/<image>.img`.

## 2. Windows Desktop (Windows 10 / 11 x64 & ARM64)

1. Install **Node.js 20+**.
2. Optional for hardware-accelerated VM / physical bridge:
   - Install QEMU for Windows (`winget install SoftwareFreedomConservancy.QEMU`) and enable Windows Hypervisor Platform (WHPX).
   - Install Android Platform Tools (`adb`) to bridge physical Android phones or Droidmony devices.
3. Run:
   ```bat
   start-windows.bat
   ```
   Pass `--web` to launch in browser mode instead of Electron desktop.
4. Package Windows installers (NSIS `.exe` + Portable):
   ```bash
   npm run build
   npm run desktop:dist:win
   ```

## 3. Linux Desktop (Ubuntu / Debian / Arch / Fedora — x86_64 & ARM64)

1. Install **Node.js 20+**.
2. Optional virtualization/runtime tooling:
   - x86_64 / ARM64 KVM: `sudo apt install qemu-system-arm qemu-system-x86 adb` and add your user to the `kvm` group.
   - Android Linux container: install `waydroid`.
   - ARM64 Native HarmonyOS `msh` runtime: build `runtime/build.sh` and use `runtime/linux/launch-msh-linux.sh`.
3. Launch Desktop Studio:
   ```bash
   chmod +x start-linux.sh
   ./start-linux.sh
   ```
4. Package Linux desktop artifacts (`.AppImage`, `.deb`, `.tar.gz`):
   ```bash
   npm run build
   npm run desktop:dist:linux
   ```

## 4. Android Phone (ARM64)

All upstream Droidmony Android modules (`:app`, `:shared`, `runtime/`, `drivers/`, `native/`, `protocol/`, `chip/`, `overlay/`) remain intact and extended with `SystemCatalog.kt` and `Foldable.kt` in `shared/`. Follow [docs/building.md](building.md) to build `build/droidmony.apk`.
