# OmniMony

> **多系统真实手机操作系统虚拟化与跨平台部署工作台** —— 基于开源项目 [NarYuki/Droidmony](https://github.com/NarYuki/Droidmony) 演进。**无演示假界面，全部对接真实操作系统内核、虚拟机、容器与真机串流。**

[English](README.md) · [多平台部署指南](docs/multi-platform-deployment.md) · [苹果 iOS 与折叠屏适配说明](docs/apple-ios-fold.md) · [Droidmony 运行原理](docs/how-it-works.md)

---

## 四端真实部署环境

| 部署平台 | 入口 | 真实执行能力 |
|---|---|---|
| **Android 手机 (ARM64)** | `app/` + `shared/` + `runtime/` + `drivers/` | 保留完整 Droidmony 无 VM / 无 Root 的 `msh` 运行时，在 ARM64 安卓上直接启动真实华为鸿蒙 HarmonyOS 7（支持手机 Pura 70 Pro+ 与桌面 MateBook Pro）。 |
| **Windows 桌面端 (10/11)** | `start-windows.bat` / `desktop/` | 原生 Electron 客户端，内置控制面服务：支持 **Windows WHPX 硬件加速 Android Emulator（直板/折叠屏真实铰链/OEM GSI 镜像）**、**QEMU (VNC RFB 实时画布)**、**Docker Redroid** 与 **ADB 真机画面投屏控制**。 |
| **Linux 桌面端 (x86_64 / ARM64)** | `./start-linux.sh` / `runtime/linux/launch-msh-linux.sh` | 支持 **Linux KVM Android Emulator**、**QEMU-KVM (VNC RFB)**、**Docker Redroid**、**ADB 真机桥接**，以及 ARM64 Linux 原生 `msh` 启动脚本。 |
| **Docker Web 界面 (amd64 / arm64)** | `Dockerfile` + `docker-compose.yml` | 浏览器访问 `http://localhost:8787`：提供真实 **HTML5 RFB 3.8 VNC 画布**、**ADB/simctl 实时 MJPEG 画面串流**、真实 `adb shell` 终端、真实 `logcat` 日志、一键引擎/固件下载器与包解析器。 |

## 多手机系统真实启动方案（无模拟演示）

| 手机系统 | 内置机型预设 | 真实启动引擎与方式 |
|---|---|---|
| **华为 HarmonyOS 7** | Pura 70 Pro+、MateBook Pro (PC)、Mate XT 非凡大师 | ① ARM64 Android APK / ARM64 Linux 原生 `msh`（内置华为官方 CDN `update.dbankcdn.com` 固件一键下载器与 `update.bin` 解包解析）；② x86_64 宿主经 `qemu-system` 启动 OpenHarmony ARM64 镜像；③ ADB/HDC 桥接真机。 |
| **Google Android 15 / 折叠屏** | Pixel 9 Pro、Pixel Fold（真实折叠铰链） | Windows/Linux 一键通过 `sdkmanager` 下载官方 Android Emulator + Android 15 系统镜像，WHPX/KVM 硬件加速冷启动；支持真实 `adb emu sensor set hinge-angle0` 实时折叠。 |
| **小米 HyperOS / vivo OriginOS / OPPO ColorOS / 一加 OxygenOS / 三星 One UI / 荣耀 MagicOS** | 小米 15 Ultra / MIX Fold 4、vivo X200 Pro / X Fold3 Pro、OPPO Find X8 Ultra / Find N5、OnePlus Open、Galaxy Z Fold6、HONOR Magic V3 | ① 在 `android-avd` 或 `qemu-system` 中挂载对应品牌的 **OEM GSI `system.img`**（或解包后的系统镜像）直接启动真实 ROM，折叠屏机型自动生成真实铰链传感器 AVD 配置；② Docker `redroid/redroid` 容器；③ ADB 真机实时投屏与操控。 |
| **苹果 iOS & 苹果折叠屏 (iOS Fold)** | iPhone 17 Pro、**Apple iPhone Fold** | ① `darwin-simctl` 连接本地或局域网 macOS 主机运行真实 Xcode iOS Simulator（支持一键导出本项目生成的 Apple iPhone Fold `.simdevicetype.plist` 自定义折叠屏机型）并实时串流画面；② `qemu-system` 指定自定义 `qemu-t8030` / `vphone` 二进制与解密的 `kernelcache` / `devicetree` / `ramdisk` / `rootfs` 启动真实 XNU 并经 VNC RFB 实时显示。 |

## 核心真实引擎能力

- **真实画面串流与触控**：纯 TypeScript HTML5 **RFB 3.8 VNC 客户端**（`/ws/vnc/:id`）+ **ADB / simctl 实时 MJPEG 帧流**（`/api/containers/:id/stream.mjpeg`），点击/滑动/键盘输入直接转为真实 RFB Pointer/Key 或 `adb shell input tap/swipe/text`。
- **真实折叠屏硬件注入**：自动生成带 `hw.sensor.hinge=yes` 与双屏 `hw.displayRegion.0.1` 的折叠屏 AVD 配置，运行时实时调用 `adb emu sensor set hinge-angle0`、`emu fold/unfold`、`emu power`、`emu geo fix`。
- **一键引擎与固件部署中心**：内置 `sdkmanager` 后台安装器（一键装 Android 15 模拟器与系统镜像）、华为官方 CDN HarmonyOS 7 下载器（7.05 GB 手机 / 11.96 GB PC）与 Docker Redroid 15 拉取器。
- **真实二进制应用包/固件解析与安装**：解析 `.hap`/`.hsp`、`.apk`/`.xapk`（含二进制 AXML）、`.ipa`（XML/`bplist00` + Mach-O `arm64`/`arm64e`）、`UPDATE.APP`、`payload.bin`、`ipsw`，并通过真实 `adb install -r` / `xcrun simctl install` 安装到运行中的真实系统。

## 快速开始

### Windows 桌面端
```bat
start-windows.bat
```
（打开后进入「引擎与镜像中心」，点击「一键下载安装 Android 15 引擎」即可在本机 WHPX 硬件加速下冷启动真实 Android 15 手机与折叠屏；也可挂载小米/vivo/OPPO GSI `system.img` 或连接 USB/无线 ADB 真机。）

### Linux 桌面端 / Docker Web
```bash
./start-linux.sh
# 或 Docker Web 部署：
docker compose up -d --build
```

### Android 手机端（原版 Droidmony HarmonyOS 7 APK）
参见 [docs/building.zh.md](docs/building.zh.md)，执行 `sh build.sh all`。

## 许可证与致谢
遵循 **[GNU AGPL-3.0](LICENSE)**，基于 [NarYuki/Droidmony](https://github.com/NarYuki/Droidmony) 演化。本仓库不包含任何厂商专有固件文件。
