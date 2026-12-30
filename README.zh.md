# OmniMony

> **多系统移动虚拟化、跨平台运行与折叠屏形态实验室** —— 基于开源项目 [NarYuki/Droidmony](https://github.com/NarYuki/Droidmony) 全面演进。

[English](README.md) · [多平台部署指南](docs/multi-platform-deployment.md) · [苹果 iOS 与折叠屏适配说明](docs/apple-ios-fold.md) · [Droidmony 运行原理](docs/how-it-works.md) · [安卓构建指南](docs/building.zh.md)

---

**OmniMony** 将 **Droidmony**（无需 Root、无需虚拟机在 ARM64 安卓上原生运行华为鸿蒙 HarmonyOS 7）扩展为支持 **Android 手机 · Windows 桌面 · Linux 桌面 · Docker Web 界面** 四端部署的多系统移动容器工作台，并新增适配 **华为 HarmonyOS（手机 / PC / Mate XT 三折叠）、小米 HyperOS、vivo OriginOS、OPPO ColorOS、一加 OxygenOS、三星 One UI、荣耀 MagicOS、Google AOSP、苹果 iOS 以及苹果折叠屏系统（iOS Fold / iPhone Fold）**。

## 四端部署支持

| 部署环境 | 启动入口 | 核心能力 |
|---|---|---|
| **Android 手机 (ARM64)** | `app/` + `shared/` + `runtime/` + `drivers/` | 完整保留 Droidmony 无 VM/无 Root 的 `msh` 鸿蒙运行时、Mesa Turnip/PanVK GPU 加速与本地 `.hap` 签名，并在 Kotlin Multiplatform `shared/` 层扩展多系统与折叠屏模型。 |
| **Windows 桌面端 (10/11)** | `desktop/`（或运行 `start-windows.bat`） | 原生 Electron 桌面客户端，内置控制面服务、WHPX/QEMU 启动编排、ADB 真机画面桥接与多系统交互视口，支持打包 NSIS 安装包与绿色便携版。 |
| **Linux 桌面端 (x86_64 / ARM64)** | `desktop/`（或运行 `./start-linux.sh`）+ `runtime/linux/launch-msh-linux.sh` | 支持 `.AppImage` / `.deb` / `.tar.gz` 桌面端、KVM/QEMU 硬件加速、Waydroid/LXC 容器桥接，以及 ARM64 Linux 原生 `msh` 启动脚本。 |
| **Docker Web 界面 (amd64 / arm64)** | `Dockerfile` + `docker-compose.yml` | 一条命令在浏览器打开完整 Web 控制面（默认端口 `8787`），提供 WebSocket 实时遥测、REST API、持久化卷与可选 Linux KVM 直通（`docker-compose.kvm.yml`）。 |

## 多手机系统支持与执行层级说明

| 品牌 / 系统 | 内置机型预设 | 形态支持 | 支持的运行后端 | 应用包与固件解析 |
|---|---|---|---|---|
| **华为 HarmonyOS** | Pura 70 Pro+、MateBook Pro (PC)、Mate XT 非凡大师（三折叠） | 手机 / 桌面 PC / 三折叠 | `msh-native`（ARM64 安卓/Linux）、`qemu-kvm`、`qemu-whpx`、`adb-bridge`、`sandbox` | `.hap` / `.hsp`（含本地 v3 签名）、华为 `UPDATE.APP` / OTA `.zip` |
| **小米 HyperOS** | 小米 15 Ultra、MIX Fold 4、Pad 7 Pro | 手机 / 折叠屏 / 平板 | `qemu-kvm`、`qemu-whpx`、`linux-container`、`adb-bridge`、`sandbox` | `.apk` / `.xapk`、Fastboot TGZ、`payload.bin`、GSI `.img` |
| **vivo OriginOS** | vivo X200 Pro、vivo X Fold3 Pro | 手机 / 折叠屏 | `qemu-kvm`、`qemu-whpx`、`linux-container`、`adb-bridge`、`sandbox` | `.apk` / `.xapk`、`payload.bin`、GSI `.img` |
| **OPPO ColorOS** | OPPO Find X8 Ultra、OPPO Find N5 | 手机 / 超薄折叠屏 | `qemu-kvm`、`qemu-whpx`、`linux-container`、`adb-bridge`、`sandbox` | `.apk` / `.xapk`、OPlus `payload.bin`、GSI `.img` |
| **一加 OxygenOS** | OnePlus 13、OnePlus Open | 手机 / 全景虚拟屏折叠 | `qemu-kvm`、`qemu-whpx`、`linux-container`、`adb-bridge`、`sandbox` | `.apk` / `.xapk`、`payload.bin`、GSI `.img` |
| **三星 One UI** | Galaxy S25 Ultra、Galaxy Z Fold6 | 手机 / 旋停折叠屏 | `qemu-kvm`、`qemu-whpx`、`linux-container`、`adb-bridge`、`sandbox` | `.apk` / `.xapk`、GSI `.img` |
| **荣耀 MagicOS** | 荣耀 Magic V3 | 折叠屏 | `qemu-kvm`、`qemu-whpx`、`linux-container`、`adb-bridge`、`sandbox` | `.apk` / `.xapk`、GSI `.img` |
| **Google AOSP / Pixel** | Pixel 9 Pro (AOSP GSI) | 手机 | `qemu-kvm`、`qemu-whpx`、`linux-container`、`adb-bridge`、`sandbox` | `.apk`、AOSP GSI / AVD 镜像 |
| **苹果 iOS** | iPhone 17 Pro（灵动岛） | 手机 (`arm64e`) | `darwin-bridge`（远程/本地 macOS Xcode `simctl`）、实验性 QEMU-T8030 配置、`sandbox` | `.ipa`（XML / `bplist00` + Mach-O 架构识别）、`.ipsw`（`BuildManifest.plist`） |
| **苹果折叠屏 iOS Fold** | **Apple iPhone Fold**（6.1" 外屏 ↔ 7.8" 内屏） | 书本式双屏折叠 (`arm64e`) | `darwin-bridge` + 自定义 Xcode `.simdevicetype.plist` 导出 + `sandbox` | 0°–180° 连续铰链、75°–135° Flex 悬停模式、App Continuity 与 Stage Manager 双栏分屏 |

> **关于苹果 iOS / 折叠屏系统的透明说明：** 苹果正式版 iOS 内核与安全隔区依赖闭源硬件签名，本仓库不包含任何厂商专有固件。如需运行真实 Darwin/iOS 模拟器，可通过 `darwin-bridge` 连接局域网内的 macOS Xcode `simctl` 主机（并一键导出本项目生成的 Apple 折叠屏 `.simdevicetype.plist`）；在无 macOS 设备的 Windows/Linux/Docker 环境中，内置的零依赖交互运行时沙箱可立即体验折叠连续性、Stage Manager 双栏分屏、Darwin Shell 与 `.ipa`/`.ipsw` 二进制解析。

## 新增特色功能

1. **多机同屏矩阵与群控同步：** 打破原版一次只能运行单个容器的限制，支持同时在矩阵视图中并排运行多个系统，并支持一键向所有运行中的设备广播群控按键。
2. **折叠屏铰链与形态实验室：** 支持 0°–180° 连续铰链角度滑块，真实切换外屏、Flex 悬停上下分屏（上屏内容 + 下屏触控板控制区）、完全展开双栏分屏 / Apple Stage Manager 以及华为 Mate XT 三折叠（单屏/双屏/三屏）形态，可开关折痕参考线。
3. **全格式应用包与固件二进制解析器：** 纯 TypeScript 零原生依赖实现 `.hap`/`.hsp`、`.apk`/`.xapk`（含二进制 AXML 字符串池解码）、`.ipa`（XML/Binary Plist + Mach-O `arm64`/`arm64e` 识别）、华为 `UPDATE.APP`、Android `payload.bin`（`CrAU`）与 Apple `.ipsw` 解析。
4. **容器快照、克隆与便携配置包：** 支持随时保存/一键回滚容器快照、克隆出拥有独立随机序列号/UDID 的副本，以及导出/导入 `.omnimony.json` 便携配置包。
5. **虚拟硬件与传感器注入面板：** 实时调节电量、充电、5G+/Wi-Fi 7/飞行模式、虚拟 GPS 城市定位、亮度、深色外观、毛玻璃等级、HDR、屏幕旋转与 PNG 截屏导出。
6. **设备终端、实时日志与虚拟文件管理器：** 内置适配各系统习惯的交互终端（`param get`、`getprop`、`sw_vers`、`foldctl status`、`ps`、`ls`、`cat` 或直连 `adb shell`）、WebSocket 实时结构化日志筛选与虚拟文件读写。
7. **宿主机能力自动探测与 ADB 真机桥接：** 自动识别 Windows WHPX / Linux KVM / WSL2 / QEMU / ADB / Waydroid / Docker 与已连接的安卓真机，支持一键桥接真机画面与触控。
8. **三语界面切换：** 原生支持 **简体中文 / English / 日本語** 实时切换。

## 快速上手

### 方式一：Docker Web 界面（最快捷）

```bash
docker compose up -d --build
# 浏览器打开 http://localhost:8787
```

Linux 宿主机启用 KVM 硬件加速与内置 QEMU：

```bash
docker compose -f docker-compose.yml -f docker-compose.kvm.yml up -d --build
```

### 方式二：Windows / Linux 桌面客户端

```bash
npm install
npm run build
npm run desktop:dev
```

或直接运行 Windows 的 `start-windows.bat` / Linux 的 `./start-linux.sh`。打包桌面安装程序：

```bash
npm run desktop:dist:win    # Windows NSIS .exe + 绿色便携版
npm run desktop:dist:linux  # Linux .AppImage + .deb + .tar.gz
```

### 方式三：Android 手机端 APK

沿用 Droidmony 原生构建链路（Linux/macOS + JDK 21 + Android SDK/NDK），参见 [docs/building.zh.md](docs/building.zh.md) 并运行 `sh build.sh all`。

### 运行自动化测试

```bash
npm test
```

## 致谢与许可证

本项目采用 **[GNU AGPL-3.0](LICENSE)** 开源协议，基于 **[NarYuki/Droidmony](https://github.com/NarYuki/Droidmony)** 开发并致敬 [tiann/iDroid](https://github.com/tiann/iDroid)。第三方依赖许可见 [THIRD_PARTY.md](THIRD_PARTY.md)。本仓库**不包含任何手机厂商的专有固件文件**。
