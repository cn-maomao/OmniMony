import type {
  ActiveDisplayGeometry,
  DefaultAppTemplate,
  FoldPosture,
  OsFamilyId,
  OsFamilyMeta,
  SystemProfile,
} from '../types.js';

export const OS_FAMILIES: Record<OsFamilyId, OsFamilyMeta> = {
  harmonyos: {
    id: 'harmonyos',
    name: 'HarmonyOS',
    vendor: 'HUAWEI',
    accentColor: '#0A59F7',
    secondaryColor: '#38BDF8',
    packageExtensions: ['.hap', '.hsp', '.app'],
    firmwareFormats: ['Huawei UPDATE.APP / OTA ZIP', 'OpenHarmony System Images'],
    defaultBackend: 'msh-native',
    supportedBackends: ['msh-native', 'qemu-kvm', 'qemu-whpx', 'linux-container', 'adb-bridge', 'sandbox'],
    tier: 'native-runtime',
    kernelFamily: 'HongMeng / Linux-compatible user-space (msh)',
    uiFramework: 'ArkUI / Rosen / DDGR',
    notes: {
      zh: '继承 Droidmony 核心：ARM64 Android/Linux 支持 msh 原生无 VM 运行；Windows/Linux x86_64 与 Docker 支持 QEMU / 交互式容器沙箱与本地 HAP 签名。',
      en: 'Powered by Droidmony core: native rootless no-VM msh runtime on ARM64 Android/Linux; QEMU, ADB bridge, and interactive sandbox with local HAP signing on Windows/Linux/Docker.',
    },
  },
  hyperos: {
    id: 'hyperos',
    name: 'HyperOS',
    vendor: 'Xiaomi',
    accentColor: '#FF6900',
    secondaryColor: '#FB923C',
    packageExtensions: ['.apk', '.xapk', '.apex'],
    firmwareFormats: ['Xiaomi Fastboot TGZ', 'Android A/B payload.bin', 'GSI System IMG'],
    defaultBackend: 'qemu-kvm',
    supportedBackends: ['qemu-kvm', 'qemu-whpx', 'linux-container', 'adb-bridge', 'sandbox'],
    tier: 'vm-container',
    kernelFamily: 'Linux / Xiaomi Vela + Android 15',
    uiFramework: 'HyperOS Alive Design Pro',
    notes: {
      zh: '支持小米澎湃 OS 手机、MIX Fold 折叠屏与平板配置；可挂载 Fastboot/GSI/AVD 镜像通过 KVM/WHPX/Waydroid 或真机 ADB 桥接运行。',
      en: 'Xiaomi HyperOS phone, MIX Fold, and Pad profiles; runs GSI/Fastboot/AVD images via KVM/WHPX/Linux containers, ADB bridge, or interactive sandbox.',
    },
  },
  originos: {
    id: 'originos',
    name: 'OriginOS',
    vendor: 'vivo',
    accentColor: '#415FFF',
    secondaryColor: '#818CF8',
    packageExtensions: ['.apk', '.xapk'],
    firmwareFormats: ['vivo OTA ZIP / payload.bin', 'GSI System IMG'],
    defaultBackend: 'qemu-kvm',
    supportedBackends: ['qemu-kvm', 'qemu-whpx', 'linux-container', 'adb-bridge', 'sandbox'],
    tier: 'vm-container',
    kernelFamily: 'Linux / BlueOS-compatible + Android 15',
    uiFramework: 'OriginOS 5 Atomic Components / Origin Island',
    notes: {
      zh: '支持 vivo OriginOS 原子组件、原子岛与 X Fold3 Pro 折叠双屏形态；兼容 Android GSI/QEMU/Linux 容器与 ADB 真机桥接。',
      en: 'vivo OriginOS 5 with Atomic Components, Origin Island, and X Fold3 Pro dual-screen geometry via QEMU, Linux container, ADB bridge, or interactive sandbox.',
    },
  },
  coloros: {
    id: 'coloros',
    name: 'ColorOS',
    vendor: 'OPPO',
    accentColor: '#10B981',
    secondaryColor: '#34D399',
    packageExtensions: ['.apk', '.xapk'],
    firmwareFormats: ['OPlus payload.bin', 'OPPO OFP / OTA ZIP', 'GSI System IMG'],
    defaultBackend: 'qemu-kvm',
    supportedBackends: ['qemu-kvm', 'qemu-whpx', 'linux-container', 'adb-bridge', 'sandbox'],
    tier: 'vm-container',
    kernelFamily: 'Linux / OPlus + Android 15',
    uiFramework: 'ColorOS 15 Aquamorphic / Fluid Cloud',
    notes: {
      zh: '支持 OPPO ColorOS 流体云、Find X8 Ultra 与超薄折叠屏 Find N5 分屏与悬停形态；支持 QEMU/Linux 容器/ADB 桥接。',
      en: 'OPPO ColorOS 15 with Fluid Cloud, Find X8 Ultra, and ultra-thin Find N5 foldable workspace via QEMU, Linux container, ADB bridge, or sandbox.',
    },
  },
  oxygenos: {
    id: 'oxygenos',
    name: 'OxygenOS',
    vendor: 'OnePlus',
    accentColor: '#EF4444',
    secondaryColor: '#F87171',
    packageExtensions: ['.apk', '.xapk'],
    firmwareFormats: ['OnePlus payload.bin', 'GSI System IMG'],
    defaultBackend: 'qemu-kvm',
    supportedBackends: ['qemu-kvm', 'qemu-whpx', 'linux-container', 'adb-bridge', 'sandbox'],
    tier: 'vm-container',
    kernelFamily: 'Linux / OPlus + Android 15',
    uiFramework: 'OxygenOS 15 Open Canvas',
    notes: {
      zh: '支持一加 OxygenOS 及 OnePlus Open 全景虚拟屏多任务形态。',
      en: 'OnePlus OxygenOS 15 and OnePlus Open Canvas multitasking profiles.',
    },
  },
  oneui: {
    id: 'oneui',
    name: 'One UI',
    vendor: 'Samsung',
    accentColor: '#2563EB',
    secondaryColor: '#60A5FA',
    packageExtensions: ['.apk', '.xapk'],
    firmwareFormats: ['Samsung AP TAR/LZ4', 'GSI System IMG'],
    defaultBackend: 'qemu-kvm',
    supportedBackends: ['qemu-kvm', 'qemu-whpx', 'linux-container', 'adb-bridge', 'sandbox'],
    tier: 'vm-container',
    kernelFamily: 'Linux / Knox-stubbed + Android 15',
    uiFramework: 'One UI 7 / Flex Mode Panel',
    notes: {
      zh: '支持三星 One UI 7 及 Galaxy Z Fold6 旋停 Flex Mode 与多窗口任务栏。',
      en: 'Samsung One UI 7 & Galaxy Z Fold6 Flex Mode panel and taskbar profiles.',
    },
  },
  magicos: {
    id: 'magicos',
    name: 'MagicOS',
    vendor: 'HONOR',
    accentColor: '#06B6D4',
    secondaryColor: '#22D3EE',
    packageExtensions: ['.apk', '.xapk'],
    firmwareFormats: ['HONOR UPDATE.APP / ZIP', 'GSI System IMG'],
    defaultBackend: 'qemu-kvm',
    supportedBackends: ['qemu-kvm', 'qemu-whpx', 'linux-container', 'adb-bridge', 'sandbox'],
    tier: 'vm-container',
    kernelFamily: 'Linux / MagicLM-stubbed + Android 15',
    uiFramework: 'MagicOS 9 Magic Capsule & Portal',
    notes: {
      zh: '支持荣耀 MagicOS 灵动胶囊、任意门及 Magic V3 折叠屏形态。',
      en: 'HONOR MagicOS 9 Magic Capsule and Magic V3 ultra-thin foldable profiles.',
    },
  },
  aosp: {
    id: 'aosp',
    name: 'AOSP / Pixel',
    vendor: 'Google',
    accentColor: '#16A34A',
    secondaryColor: '#4ADE80',
    packageExtensions: ['.apk', '.apex'],
    firmwareFormats: ['AOSP GSI IMG', 'Android AVD System Image', 'payload.bin'],
    defaultBackend: 'qemu-kvm',
    supportedBackends: ['qemu-kvm', 'qemu-whpx', 'linux-container', 'adb-bridge', 'sandbox'],
    tier: 'vm-container',
    kernelFamily: 'Android Common Kernel (GKI)',
    uiFramework: 'Material You / Jetpack Compose',
    notes: {
      zh: '最易在 Windows WHPX / Linux KVM / Docker 中直接冷启动的开放 AOSP GSI 基线系统。',
      en: 'Open AOSP GSI baseline ready for direct cold boot under Windows WHPX, Linux KVM, Docker, or Waydroid.',
    },
  },
  ios: {
    id: 'ios',
    name: 'iOS',
    vendor: 'Apple',
    accentColor: '#007AFF',
    secondaryColor: '#5AC8FA',
    packageExtensions: ['.ipa'],
    firmwareFormats: ['Apple IPSW (BuildManifest.plist)', 'Xcode Simulator Runtime'],
    defaultBackend: 'darwin-bridge',
    supportedBackends: ['darwin-bridge', 'qemu-kvm', 'sandbox'],
    tier: 'bridge-sandbox',
    kernelFamily: 'Darwin / XNU (arm64e)',
    uiFramework: 'SpringBoard / SwiftUI / Liquid Glass',
    notes: {
      zh: '支持 IPA/IPSW 二进制解析、远程 macOS Xcode simctl 真模拟器桥接、实验性 QEMU-T8030 XNU 启动配置，以及开箱即用的交互式 iOS 灵动岛运行环境。',
      en: 'Includes real IPA/IPSW binary inspection, remote macOS Xcode simctl simulator streaming bridge, experimental QEMU-T8030 XNU launcher config, and an interactive iOS runtime sandbox.',
    },
  },
  'ios-fold': {
    id: 'ios-fold',
    name: 'iOS Fold',
    vendor: 'Apple',
    accentColor: '#AF52DE',
    secondaryColor: '#5E5CE6',
    packageExtensions: ['.ipa'],
    firmwareFormats: ['Apple IPSW (Foldable Profile)', 'Xcode Custom Foldable Simulator'],
    defaultBackend: 'darwin-bridge',
    supportedBackends: ['darwin-bridge', 'qemu-kvm', 'sandbox'],
    tier: 'bridge-sandbox',
    kernelFamily: 'Darwin / XNU (arm64e) + FoldContinuityDaemon',
    uiFramework: 'SpringBoard Fold / Stage Manager / Dynamic Island',
    notes: {
      zh: '苹果折叠屏系统（iPhone Fold）适配：支持 6.1" 外屏 ↔ 7.8" 内屏无缝连续性（App Continuity）、0°–180° 铰链角度、75°–135° Flex 悬停台式模式、展开态 Stage Manager 双栏分屏，以及自定义 Xcode 折叠屏模拟器配置导出。',
      en: 'Apple Foldable iOS (iPhone Fold) adaptation: 6.1" cover ↔ 7.8" inner App Continuity, continuous 0°–180° hinge angle, 75°–135° Flex Tabletop mode, unfolded Stage Manager dual-pane multitasking, plus custom Xcode foldable simulator profile export.',
    },
  },
};

function makeApps(family: OsFamilyId): DefaultAppTemplate[] {
  switch (family) {
    case 'harmonyos':
      return [
        { id: 'settings', name: '设置', packageName: 'com.ohos.settings', version: '7.0.1', icon: 'Settings', color: '#0A59F7', category: 'system', system: true },
        { id: 'browser', name: '华为浏览器', packageName: 'com.huawei.hmos.browser', version: '15.2.0', icon: 'Globe', color: '#0284C7', category: 'productivity', system: true },
        { id: 'gallery', name: '图库', packageName: 'com.huawei.hmos.photos', version: '7.0.4', icon: 'Image', color: '#EC4899', category: 'media', system: true },
        { id: 'camera', name: 'XMAGE 相机', packageName: 'com.huawei.hmos.camera', version: '7.0.2', icon: 'Camera', color: '#1E293B', category: 'media', system: true },
        { id: 'hishell', name: 'HiShell 终端', packageName: 'com.omnimony.hishell', version: '1.0.0', icon: 'Terminal', color: '#10B981', category: 'utility', system: true },
        { id: 'files', name: '文件管理', packageName: 'com.huawei.hmos.files', version: '7.0.1', icon: 'Folder', color: '#F59E0B', category: 'productivity', system: true },
        { id: 'notes', name: '备忘录', packageName: 'com.huawei.hmos.notepad', version: '7.0.3', icon: 'FileText', color: '#EAB308', category: 'productivity', system: true },
        { id: 'superdevice', name: '超级终端', packageName: 'com.huawei.hmos.deviceplus', version: '7.0.0', icon: 'Cpu', color: '#6366F1', category: 'continuity', system: true },
      ];
    case 'hyperos':
      return [
        { id: 'settings', name: '设置', packageName: 'com.android.settings', version: '2.0.12', icon: 'Settings', color: '#FF6900', category: 'system', system: true },
        { id: 'camera', name: 'Leica 相机', packageName: 'com.android.camera', version: '5.4.0', icon: 'Camera', color: '#DC2626', category: 'media', system: true },
        { id: 'browser', name: '小米浏览器', packageName: 'com.android.browser', version: '18.6.0', icon: 'Globe', color: '#2563EB', category: 'productivity', system: true },
        { id: 'gallery', name: '相册', packageName: 'com.miui.gallery', version: '3.7.2', icon: 'Image', color: '#F97316', category: 'media', system: true },
        { id: 'hyperconnect', name: '澎湃互联', packageName: 'com.xiaomi.mi_connect_service', version: '2.1.0', icon: 'Radio', color: '#8B5CF6', category: 'continuity', system: true },
        { id: 'files', name: '文件管理', packageName: 'com.android.fileexplorer', version: '6.1.0', icon: 'Folder', color: '#F59E0B', category: 'productivity', system: true },
        { id: 'notes', name: '小米笔记', packageName: 'com.miui.notes', version: '1.3.4', icon: 'FileText', color: '#EAB308', category: 'productivity', system: true },
        { id: 'terminal', name: 'ADB Shell', packageName: 'com.omnimony.shell', version: '1.0.0', icon: 'Terminal', color: '#10B981', category: 'utility', system: true },
      ];
    case 'originos':
      return [
        { id: 'settings', name: '设置', packageName: 'com.android.settings', version: '5.0.8', icon: 'Settings', color: '#415FFF', category: 'system', system: true },
        { id: 'camera', name: '蔡司影像', packageName: 'com.android.camera', version: '15.0.1', icon: 'Camera', color: '#1D4ED8', category: 'media', system: true },
        { id: 'atomic', name: '原子笔记', packageName: 'com.vivo.notes', version: '7.4.0', icon: 'FileText', color: '#6366F1', category: 'productivity', system: true },
        { id: 'browser', name: 'vivo 浏览器', packageName: 'com.vivo.browser', version: '19.1.0', icon: 'Globe', color: '#0EA5E9', category: 'productivity', system: true },
        { id: 'gallery', name: '相册', packageName: 'com.vivo.gallery', version: '11.2.0', icon: 'Image', color: '#EC4899', category: 'media', system: true },
        { id: 'files', name: '文件管理', packageName: 'com.android.filemanager', version: '7.0.1', icon: 'Folder', color: '#F59E0B', category: 'productivity', system: true },
        { id: 'terminal', name: 'Shell 终端', packageName: 'com.omnimony.shell', version: '1.0.0', icon: 'Terminal', color: '#10B981', category: 'utility', system: true },
      ];
    case 'coloros':
    case 'oxygenos':
      return [
        { id: 'settings', name: '设置', packageName: 'com.android.settings', version: '15.0.2', icon: 'Settings', color: family === 'coloros' ? '#10B981' : '#EF4444', category: 'system', system: true },
        { id: 'camera', name: '哈苏影像', packageName: 'com.oplus.camera', version: '5.2.0', icon: 'Camera', color: '#F97316', category: 'media', system: true },
        { id: 'browser', name: '浏览器', packageName: 'com.heytap.browser', version: '45.1.0', icon: 'Globe', color: '#0284C7', category: 'productivity', system: true },
        { id: 'gallery', name: '相册', packageName: 'com.coloros.gallery3d', version: '15.0.4', icon: 'Image', color: '#14B8A6', category: 'media', system: true },
        { id: 'notes', name: '便签', packageName: 'com.coloros.note', version: '15.0.1', icon: 'FileText', color: '#F59E0B', category: 'productivity', system: true },
        { id: 'files', name: '文件管理', packageName: 'com.coloros.filemanager', version: '15.0.0', icon: 'Folder', color: '#0EA5E9', category: 'productivity', system: true },
        { id: 'terminal', name: 'Shell 终端', packageName: 'com.omnimony.shell', version: '1.0.0', icon: 'Terminal', color: '#22C55E', category: 'utility', system: true },
      ];
    case 'ios':
    case 'ios-fold':
      return [
        { id: 'settings', name: 'Settings', packageName: 'com.apple.Preferences', version: '26.0', icon: 'Settings', color: '#64748B', category: 'system', system: true },
        { id: 'safari', name: 'Safari', packageName: 'com.apple.mobilesafari', version: '26.0', icon: 'Compass', color: '#007AFF', category: 'productivity', system: true },
        { id: 'photos', name: 'Photos', packageName: 'com.apple.mobileslideshow', version: '26.0', icon: 'Image', color: '#FF2D55', category: 'media', system: true },
        { id: 'camera', name: 'Camera', packageName: 'com.apple.camera', version: '26.0', icon: 'Camera', color: '#334155', category: 'media', system: true },
        { id: 'notes', name: 'Notes', packageName: 'com.apple.mobilenotes', version: '26.0', icon: 'FileText', color: '#FFCC00', category: 'productivity', system: true },
        { id: 'files', name: 'Files', packageName: 'com.apple.DocumentsApp', version: '26.0', icon: 'Folder', color: '#0A84FF', category: 'productivity', system: true },
        { id: 'foldlab', name: family === 'ios-fold' ? 'Fold Continuity' : 'Darwin Lab', packageName: 'com.omnimony.darwinlab', version: '1.0.0', icon: 'Layers', color: '#AF52DE', category: 'continuity', system: true },
        { id: 'terminal', name: 'Darwin Shell', packageName: 'com.omnimony.darwinshell', version: '1.0.0', icon: 'Terminal', color: '#30D158', category: 'utility', system: true },
      ];
    default:
      return [
        { id: 'settings', name: 'Settings', packageName: 'com.android.settings', version: '15.0', icon: 'Settings', color: '#3B82F6', category: 'system', system: true },
        { id: 'browser', name: 'Browser', packageName: 'org.chromium.webview_shell', version: '132.0', icon: 'Globe', color: '#0EA5E9', category: 'productivity', system: true },
        { id: 'camera', name: 'Camera', packageName: 'com.android.camera2', version: '15.0', icon: 'Camera', color: '#475569', category: 'media', system: true },
        { id: 'gallery', name: 'Gallery', packageName: 'com.android.gallery3d', version: '15.0', icon: 'Image', color: '#EC4899', category: 'media', system: true },
        { id: 'files', name: 'Files', packageName: 'com.android.documentsui', version: '15.0', icon: 'Folder', color: '#F59E0B', category: 'productivity', system: true },
        { id: 'terminal', name: 'Shell', packageName: 'com.omnimony.shell', version: '1.0.0', icon: 'Terminal', color: '#10B981', category: 'utility', system: true },
      ];
  }
}

const HARMONY_BOOT = [
  'msh.runtime.init',
  'bootevent.samgr.ready',
  'bootevent.hdf_devmgr.ready',
  'bootevent.render_service.ready',
  'bootevent.wms.ready',
  'bootevent.launcher.ready',
];

const ANDROID_BOOT = [
  'init.early_mount',
  'zygote64.started',
  'surfaceflinger.ready',
  'system_server.started',
  'sys.boot_completed',
];

const DARWIN_BOOT = [
  'darwin.xnu.handoff',
  'launchd.bootstrap',
  'backboardd.display.ready',
  'SpringBoard.home.ready',
];

const DARWIN_FOLD_BOOT = [
  'darwin.xnu.handoff',
  'launchd.bootstrap',
  'FoldContinuityDaemon.hinge.calibrated',
  'backboardd.dual_display.ready',
  'SpringBoard.StageManager.ready',
];

export const SYSTEM_PROFILES: SystemProfile[] = [
  // HUAWEI HarmonyOS
  {
    id: 'huawei-pura70-pro-plus',
    family: 'harmonyos',
    name: 'HUAWEI Pura 70 Pro+',
    vendor: 'HUAWEI',
    modelCode: 'HBN-AL10',
    osVersion: 'HarmonyOS 7.0.0.107 SP8',
    formFactor: 'phone',
    arch: 'arm64-v8a',
    display: { width: 1260, height: 2844, dpi: 460, refreshHz: 120, notchStyle: 'punch-hole' },
    storageGb: 13,
    ramGb: 16,
    soc: 'Kirin 9010 / ARM64 msh',
    defaultProps: {
      'const.product.brand': 'HUAWEI',
      'const.product.manufacturer': 'HUAWEI',
      'const.product.model': 'HBN-AL10',
      'const.product.name': 'HUAWEI Pura 70 Pro+',
      'const.ohos.fullname': 'OpenHarmony-7.0.0.107',
      'const.hds.immersive_material_level': '0',
    },
    bootMilestones: HARMONY_BOOT,
    defaultApps: makeApps('harmonyos'),
  },
  {
    id: 'huawei-matebook-pro',
    family: 'harmonyos',
    name: 'HUAWEI MateBook Pro',
    vendor: 'HUAWEI',
    modelCode: 'MRG-W76',
    osVersion: 'HarmonyOS PC 7.0',
    formFactor: 'desktop',
    arch: 'arm64-v8a',
    display: { width: 3120, height: 2080, dpi: 264, refreshHz: 120, notchStyle: 'none' },
    storageGb: 22,
    ramGb: 24,
    soc: 'Kirin X90 / ARM64 msh',
    defaultProps: {
      'const.product.brand': 'HUAWEI',
      'const.product.model': 'MRG-W76',
      'const.product.devicetype': '2in1',
      'const.ohos.fullname': 'OpenHarmony-PC-7.0',
    },
    bootMilestones: HARMONY_BOOT,
    defaultApps: makeApps('harmonyos'),
  },
  {
    id: 'huawei-mate-xt-trifold',
    family: 'harmonyos',
    name: 'HUAWEI Mate XT Ultimate Design',
    vendor: 'HUAWEI',
    modelCode: 'GRL-AL10',
    osVersion: 'HarmonyOS 7.0 Tri-Fold',
    formFactor: 'trifold',
    arch: 'arm64-v8a',
    display: {
      width: 2232,
      height: 3184,
      dpi: 382,
      refreshHz: 90,
      coverWidth: 1008,
      coverHeight: 2232,
      coverDpi: 382,
      notchStyle: 'punch-hole',
    },
    storageGb: 16,
    ramGb: 16,
    soc: 'Kirin 9010 / Tri-Fold Display',
    defaultProps: {
      'const.product.brand': 'HUAWEI',
      'const.product.model': 'GRL-AL10',
      'const.product.foldable': 'trifold',
      'const.window.multi_panel': '3',
    },
    bootMilestones: HARMONY_BOOT,
    defaultApps: makeApps('harmonyos'),
  },

  // Xiaomi HyperOS
  {
    id: 'xiaomi-15-ultra',
    family: 'hyperos',
    name: 'Xiaomi 15 Ultra',
    vendor: 'Xiaomi',
    modelCode: '25010PN30C',
    osVersion: 'HyperOS 2.0 (Android 15)',
    formFactor: 'phone',
    arch: 'arm64-v8a',
    display: { width: 1440, height: 3200, dpi: 522, refreshHz: 120, notchStyle: 'punch-hole' },
    storageGb: 12,
    ramGb: 16,
    soc: 'Snapdragon 8 Elite (SM8750)',
    defaultProps: {
      'ro.product.brand': 'Xiaomi',
      'ro.product.model': '25010PN30C',
      'ro.miui.ui.version.name': 'OS2.0',
      'ro.miui.ui.version.code': '15',
      'ro.build.version.release': '15',
    },
    bootMilestones: ANDROID_BOOT,
    defaultApps: makeApps('hyperos'),
  },
  {
    id: 'xiaomi-mix-fold4',
    family: 'hyperos',
    name: 'Xiaomi MIX Fold 4',
    vendor: 'Xiaomi',
    modelCode: '24072PX77C',
    osVersion: 'HyperOS 2.0 Fold (Android 15)',
    formFactor: 'foldable-book',
    arch: 'arm64-v8a',
    display: {
      width: 2224,
      height: 2488,
      dpi: 418,
      refreshHz: 120,
      coverWidth: 1080,
      coverHeight: 2520,
      coverDpi: 418,
      notchStyle: 'punch-hole',
    },
    storageGb: 14,
    ramGb: 16,
    soc: 'Snapdragon 8 Gen 3',
    defaultProps: {
      'ro.product.brand': 'Xiaomi',
      'ro.product.model': '24072PX77C',
      'ro.miui.ui.version.name': 'OS2.0',
      'persist.sys.muiltdisplay_type': '2',
    },
    bootMilestones: ANDROID_BOOT,
    defaultApps: makeApps('hyperos'),
  },
  {
    id: 'xiaomi-pad7-pro',
    family: 'hyperos',
    name: 'Xiaomi Pad 7 Pro',
    vendor: 'Xiaomi',
    modelCode: '24091RPADC',
    osVersion: 'HyperOS 2.0 Pad (Android 15)',
    formFactor: 'tablet',
    arch: 'arm64-v8a',
    display: { width: 3200, height: 2136, dpi: 345, refreshHz: 144, notchStyle: 'none' },
    storageGb: 14,
    ramGb: 12,
    soc: 'Snapdragon 8s Gen 3',
    defaultProps: {
      'ro.product.brand': 'Xiaomi',
      'ro.product.model': '24091RPADC',
      'ro.build.characteristics': 'tablet',
      'ro.miui.ui.version.name': 'OS2.0',
    },
    bootMilestones: ANDROID_BOOT,
    defaultApps: makeApps('hyperos'),
  },

  // vivo OriginOS
  {
    id: 'vivo-x200-pro',
    family: 'originos',
    name: 'vivo X200 Pro',
    vendor: 'vivo',
    modelCode: 'V2405A',
    osVersion: 'OriginOS 5 (Android 15)',
    formFactor: 'phone',
    arch: 'arm64-v8a',
    display: { width: 1260, height: 2800, dpi: 452, refreshHz: 120, notchStyle: 'punch-hole' },
    storageGb: 12,
    ramGb: 16,
    soc: 'Dimensity 9400 (MT6991)',
    defaultProps: {
      'ro.product.brand': 'vivo',
      'ro.product.model': 'V2405A',
      'ro.vivo.os.build.display.id': 'OriginOS 5',
      'ro.vivo.atomic.island': '1',
    },
    bootMilestones: ANDROID_BOOT,
    defaultApps: makeApps('originos'),
  },
  {
    id: 'vivo-x-fold3-pro',
    family: 'originos',
    name: 'vivo X Fold3 Pro',
    vendor: 'vivo',
    modelCode: 'V2337A',
    osVersion: 'OriginOS 5 Fold (Android 15)',
    formFactor: 'foldable-book',
    arch: 'arm64-v8a',
    display: {
      width: 2200,
      height: 2480,
      dpi: 412,
      refreshHz: 120,
      coverWidth: 1172,
      coverHeight: 2748,
      coverDpi: 457,
      notchStyle: 'punch-hole',
    },
    storageGb: 14,
    ramGb: 16,
    soc: 'Snapdragon 8 Gen 3',
    defaultProps: {
      'ro.product.brand': 'vivo',
      'ro.product.model': 'V2337A',
      'ro.vivo.os.build.display.id': 'OriginOS 5',
      'ro.vivo.product.solution': 'fold',
    },
    bootMilestones: ANDROID_BOOT,
    defaultApps: makeApps('originos'),
  },

  // OPPO ColorOS
  {
    id: 'oppo-find-x8-ultra',
    family: 'coloros',
    name: 'OPPO Find X8 Ultra',
    vendor: 'OPPO',
    modelCode: 'PKJ110',
    osVersion: 'ColorOS 15 (Android 15)',
    formFactor: 'phone',
    arch: 'arm64-v8a',
    display: { width: 1440, height: 3168, dpi: 510, refreshHz: 120, notchStyle: 'punch-hole' },
    storageGb: 12,
    ramGb: 16,
    soc: 'Snapdragon 8 Elite',
    defaultProps: {
      'ro.product.brand': 'OPPO',
      'ro.product.model': 'PKJ110',
      'ro.build.version.oplusrom': 'V15.0.0',
      'ro.oplus.fluid_cloud': '1',
    },
    bootMilestones: ANDROID_BOOT,
    defaultApps: makeApps('coloros'),
  },
  {
    id: 'oppo-find-n5',
    family: 'coloros',
    name: 'OPPO Find N5',
    vendor: 'OPPO',
    modelCode: 'PKH110',
    osVersion: 'ColorOS 15 Fold (Android 15)',
    formFactor: 'foldable-book',
    arch: 'arm64-v8a',
    display: {
      width: 2248,
      height: 2480,
      dpi: 412,
      refreshHz: 120,
      coverWidth: 1140,
      coverHeight: 2616,
      coverDpi: 431,
      notchStyle: 'punch-hole',
    },
    storageGb: 14,
    ramGb: 16,
    soc: 'Snapdragon 8 Elite (7-core)',
    defaultProps: {
      'ro.product.brand': 'OPPO',
      'ro.product.model': 'PKH110',
      'ro.build.version.oplusrom': 'V15.0.0',
      'ro.oplus.display.foldable': '1',
    },
    bootMilestones: ANDROID_BOOT,
    defaultApps: makeApps('coloros'),
  },

  // OnePlus OxygenOS
  {
    id: 'oneplus-13',
    family: 'oxygenos',
    name: 'OnePlus 13',
    vendor: 'OnePlus',
    modelCode: 'CPH2653',
    osVersion: 'OxygenOS 15 (Android 15)',
    formFactor: 'phone',
    arch: 'arm64-v8a',
    display: { width: 1440, height: 3168, dpi: 510, refreshHz: 120, notchStyle: 'punch-hole' },
    storageGb: 12,
    ramGb: 16,
    soc: 'Snapdragon 8 Elite',
    defaultProps: { 'ro.product.brand': 'OnePlus', 'ro.product.model': 'CPH2653', 'ro.oxygen.version': '15.0' },
    bootMilestones: ANDROID_BOOT,
    defaultApps: makeApps('oxygenos'),
  },
  {
    id: 'oneplus-open',
    family: 'oxygenos',
    name: 'OnePlus Open',
    vendor: 'OnePlus',
    modelCode: 'CPH2551',
    osVersion: 'OxygenOS 15 Open Canvas',
    formFactor: 'foldable-book',
    arch: 'arm64-v8a',
    display: {
      width: 2268,
      height: 2440,
      dpi: 426,
      refreshHz: 120,
      coverWidth: 1116,
      coverHeight: 2484,
      coverDpi: 431,
      notchStyle: 'punch-hole',
    },
    storageGb: 14,
    ramGb: 16,
    soc: 'Snapdragon 8 Gen 2',
    defaultProps: { 'ro.product.brand': 'OnePlus', 'ro.product.model': 'CPH2551', 'ro.oplus.open_canvas': '1' },
    bootMilestones: ANDROID_BOOT,
    defaultApps: makeApps('oxygenos'),
  },

  // Samsung One UI
  {
    id: 'samsung-s25-ultra',
    family: 'oneui',
    name: 'Samsung Galaxy S25 Ultra',
    vendor: 'Samsung',
    modelCode: 'SM-S9380',
    osVersion: 'One UI 7 (Android 15)',
    formFactor: 'phone',
    arch: 'arm64-v8a',
    display: { width: 1440, height: 3120, dpi: 505, refreshHz: 120, notchStyle: 'punch-hole' },
    storageGb: 12,
    ramGb: 12,
    soc: 'Snapdragon 8 Elite for Galaxy',
    defaultProps: { 'ro.product.brand': 'samsung', 'ro.product.model': 'SM-S9380', 'ro.build.version.oneui': '70000' },
    bootMilestones: ANDROID_BOOT,
    defaultApps: makeApps('oneui'),
  },
  {
    id: 'samsung-z-fold6',
    family: 'oneui',
    name: 'Samsung Galaxy Z Fold6',
    vendor: 'Samsung',
    modelCode: 'SM-F9560',
    osVersion: 'One UI 7 Fold (Android 15)',
    formFactor: 'foldable-book',
    arch: 'arm64-v8a',
    display: {
      width: 1856,
      height: 2160,
      dpi: 374,
      refreshHz: 120,
      coverWidth: 968,
      coverHeight: 2376,
      coverDpi: 410,
      notchStyle: 'punch-hole',
    },
    storageGb: 14,
    ramGb: 12,
    soc: 'Snapdragon 8 Gen 3 for Galaxy',
    defaultProps: { 'ro.product.brand': 'samsung', 'ro.product.model': 'SM-F9560', 'ro.build.version.oneui': '70000', 'ro.samsung.flexmode': '1' },
    bootMilestones: ANDROID_BOOT,
    defaultApps: makeApps('oneui'),
  },

  // HONOR MagicOS
  {
    id: 'honor-magic-v3',
    family: 'magicos',
    name: 'HONOR Magic V3',
    vendor: 'HONOR',
    modelCode: 'FCP-AN10',
    osVersion: 'MagicOS 9.0 (Android 15)',
    formFactor: 'foldable-book',
    arch: 'arm64-v8a',
    display: {
      width: 2156,
      height: 2344,
      dpi: 402,
      refreshHz: 120,
      coverWidth: 1060,
      coverHeight: 2376,
      coverDpi: 402,
      notchStyle: 'pill',
    },
    storageGb: 14,
    ramGb: 16,
    soc: 'Snapdragon 8 Gen 3',
    defaultProps: { 'ro.product.brand': 'HONOR', 'ro.product.model': 'FCP-AN10', 'ro.comp.real.hl.product_base_version': 'MagicOS 9.0' },
    bootMilestones: ANDROID_BOOT,
    defaultApps: makeApps('magicos'),
  },

  // Google AOSP
  {
    id: 'google-pixel9-pro-aosp',
    family: 'aosp',
    name: 'Google Pixel 9 Pro (AOSP GSI)',
    vendor: 'Google',
    modelCode: 'caiman',
    osVersion: 'Android 15 AOSP GSI',
    formFactor: 'phone',
    arch: 'arm64-v8a',
    display: { width: 1280, height: 2856, dpi: 495, refreshHz: 120, notchStyle: 'punch-hole' },
    storageGb: 8,
    ramGb: 12,
    soc: 'Google Tensor G4 / QEMU Virt',
    defaultProps: { 'ro.product.brand': 'google', 'ro.product.device': 'caiman', 'ro.build.flavor': 'aosp_arm64-userdebug' },
    bootMilestones: ANDROID_BOOT,
    defaultApps: makeApps('aosp'),
  },

  // Apple iOS
  {
    id: 'apple-iphone-17-pro',
    family: 'ios',
    name: 'Apple iPhone 17 Pro',
    vendor: 'Apple',
    modelCode: 'iPhone18,2',
    osVersion: 'iOS 26.0 (Darwin 25 / XNU)',
    formFactor: 'phone',
    arch: 'arm64e',
    display: { width: 1206, height: 2622, dpi: 460, refreshHz: 120, notchStyle: 'dynamic-island' },
    storageGb: 10,
    ramGb: 12,
    soc: 'Apple A19 Pro (arm64e)',
    defaultProps: {
      'hw.machine': 'iPhone18,2',
      'kern.ostype': 'Darwin',
      'kern.osrelease': '25.0.0',
      'ProductVersion': '26.0',
      'ui.island': 'dynamic',
    },
    bootMilestones: DARWIN_BOOT,
    defaultApps: makeApps('ios'),
  },

  // Apple Foldable iOS (iPhone Fold)
  {
    id: 'apple-iphone-fold',
    family: 'ios-fold',
    name: 'Apple iPhone Fold',
    vendor: 'Apple',
    modelCode: 'iPhoneFold1,1',
    osVersion: 'iOS Fold 26.0 (Continuity & Stage Manager)',
    formFactor: 'foldable-book',
    arch: 'arm64e',
    display: {
      width: 2160,
      height: 1920,
      dpi: 420,
      refreshHz: 120,
      coverWidth: 1170,
      coverHeight: 2532,
      coverDpi: 460,
      notchStyle: 'dynamic-island',
    },
    storageGb: 12,
    ramGb: 16,
    soc: 'Apple A19 Pro Fold (arm64e)',
    defaultProps: {
      'hw.machine': 'iPhoneFold1,1',
      'kern.ostype': 'Darwin',
      'kern.osrelease': '25.0.0',
      'ProductVersion': '26.0',
      'ui.island': 'dynamic',
      'ui.fold.continuity': '1',
      'ui.fold.stagemanager': '1',
      'ui.fold.flexmode': '1',
    },
    bootMilestones: DARWIN_FOLD_BOOT,
    defaultApps: makeApps('ios-fold'),
  },
];

export function getProfileById(id: string): SystemProfile {
  return SYSTEM_PROFILES.find((p) => p.id === id) ?? SYSTEM_PROFILES[0];
}

export function clampHingeAngle(angle: number): number {
  if (!Number.isFinite(angle)) return 180;
  return Math.max(0, Math.min(180, Math.round(angle)));
}

export function classifyBookPosture(angle: number): FoldPosture {
  const a = clampHingeAngle(angle);
  if (a < 25) return 'folded';
  if (a < 75) return 'half-open';
  if (a <= 135) return 'tabletop-flex';
  if (a < 165) return 'half-open';
  return 'unfolded';
}

export function classifyTrifoldPosture(angle: number): FoldPosture {
  const a = clampHingeAngle(angle);
  if (a < 45) return 'trifold-single';
  if (a < 135) return 'trifold-dual';
  return 'trifold-triple';
}

export function resolveFoldGeometry(profile: SystemProfile, hingeAngle: number): ActiveDisplayGeometry {
  const d = profile.display;
  const a = clampHingeAngle(hingeAngle);

  if (profile.formFactor === 'foldable-book') {
    const posture = classifyBookPosture(a);
    const hasCover = Boolean(d.coverWidth && d.coverHeight);
    const isCover = posture === 'folded' && hasCover;
    const width = isCover ? d.coverWidth! : d.width;
    const height = isCover ? d.coverHeight! : d.height;
    const dpi = isCover ? d.coverDpi ?? d.dpi : d.dpi;
    const flex = posture === 'tabletop-flex';
    const split = !isCover && (posture === 'unfolded' || posture === 'half-open');
    const splitRatio = profile.family === 'ios-fold'
      ? posture === 'unfolded' ? 0.52 : posture === 'tabletop-flex' ? 0.55 : 0.5
      : 0.5;
    return {
      width,
      height,
      dpi,
      refreshHz: d.refreshHz,
      posture,
      isCoverScreen: isCover,
      splitPaneEnabled: split,
      flexModeEnabled: flex,
      activePanels: isCover ? 1 : 2,
      splitRatio: split ? splitRatio : 1,
    };
  }

  if (profile.formFactor === 'trifold') {
    const posture = classifyTrifoldPosture(a);
    if (posture === 'trifold-single') {
      return {
        width: d.coverWidth ?? Math.round(d.width / 3),
        height: d.coverHeight ?? d.height,
        dpi: d.coverDpi ?? d.dpi,
        refreshHz: d.refreshHz,
        posture,
        isCoverScreen: true,
        splitPaneEnabled: false,
        flexModeEnabled: false,
        activePanels: 1,
        splitRatio: 1,
      };
    }
    if (posture === 'trifold-dual') {
      return {
        width: Math.round((d.width * 2) / 3),
        height: d.height,
        dpi: d.dpi,
        refreshHz: d.refreshHz,
        posture,
        isCoverScreen: false,
        splitPaneEnabled: true,
        flexModeEnabled: false,
        activePanels: 2,
        splitRatio: 0.5,
      };
    }
    return {
      width: d.width,
      height: d.height,
      dpi: d.dpi,
      refreshHz: d.refreshHz,
      posture: 'trifold-triple',
      isCoverScreen: false,
      splitPaneEnabled: true,
      flexModeEnabled: false,
      activePanels: 3,
      splitRatio: 0.5,
    };
  }

  return {
    width: d.width,
    height: d.height,
    dpi: d.dpi,
    refreshHz: d.refreshHz,
    posture: 'flat',
    isCoverScreen: false,
    splitPaneEnabled: profile.formFactor === 'desktop' || profile.formFactor === 'tablet',
    flexModeEnabled: false,
    activePanels: 1,
    splitRatio: profile.formFactor === 'desktop' ? 0.55 : 1,
  };
}
