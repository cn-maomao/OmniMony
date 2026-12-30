export type OsFamilyId =
  | 'harmonyos'
  | 'hyperos'
  | 'originos'
  | 'coloros'
  | 'oxygenos'
  | 'oneui'
  | 'magicos'
  | 'aosp'
  | 'ios'
  | 'ios-fold';

export type ExecutionTier = 'native-runtime' | 'vm-container' | 'bridge-sandbox';

export type FormFactor = 'phone' | 'foldable-book' | 'trifold' | 'tablet' | 'desktop';

export type BackendId =
  | 'sandbox'
  | 'msh-native'
  | 'qemu-kvm'
  | 'qemu-whpx'
  | 'linux-container'
  | 'adb-bridge'
  | 'darwin-bridge';

export type FoldPosture =
  | 'flat'
  | 'folded'
  | 'tent'
  | 'tabletop-flex'
  | 'half-open'
  | 'unfolded'
  | 'trifold-single'
  | 'trifold-dual'
  | 'trifold-triple';

export type ContainerStage =
  | 'stopped'
  | 'preparing'
  | 'booting'
  | 'running'
  | 'sleeping'
  | 'recovery'
  | 'stopping'
  | 'error';

export interface DisplaySpec {
  width: number;
  height: number;
  dpi: number;
  refreshHz: number;
  coverWidth?: number;
  coverHeight?: number;
  coverDpi?: number;
  notchStyle: 'punch-hole' | 'pill' | 'dynamic-island' | 'none';
}

export interface ActiveDisplayGeometry {
  width: number;
  height: number;
  dpi: number;
  refreshHz: number;
  posture: FoldPosture;
  isCoverScreen: boolean;
  splitPaneEnabled: boolean;
  flexModeEnabled: boolean;
  activePanels: number;
  splitRatio: number;
}

export interface OsFamilyMeta {
  id: OsFamilyId;
  name: string;
  vendor: string;
  accentColor: string;
  secondaryColor: string;
  packageExtensions: string[];
  firmwareFormats: string[];
  defaultBackend: BackendId;
  supportedBackends: BackendId[];
  tier: ExecutionTier;
  kernelFamily: string;
  uiFramework: string;
  notes: {
    zh: string;
    en: string;
  };
}

export interface DefaultAppTemplate {
  id: string;
  name: string;
  packageName: string;
  version: string;
  icon: string;
  color: string;
  category: 'system' | 'productivity' | 'media' | 'utility' | 'continuity';
  system: boolean;
}

export interface SystemProfile {
  id: string;
  family: OsFamilyId;
  name: string;
  vendor: string;
  modelCode: string;
  osVersion: string;
  formFactor: FormFactor;
  arch: 'arm64-v8a' | 'arm64e' | 'x86_64';
  display: DisplaySpec;
  storageGb: number;
  ramGb: number;
  soc: string;
  defaultProps: Record<string, string>;
  bootMilestones: string[];
  defaultApps: DefaultAppTemplate[];
}

export interface DeviceIdentity {
  name: string;
  model: string;
  brand: string;
  manufacturer: string;
  hardware: string;
  serial: string;
  udid: string;
  region: string;
  customProps: Record<string, string>;
}

export interface HardwareState {
  batteryLevel: number;
  charging: boolean;
  wifiConnected: boolean;
  wifiSsid: string;
  cellularType: '5G+' | '5G' | 'LTE' | 'OFF';
  signalBars: number;
  airplaneMode: boolean;
  brightness: number;
  volume: number;
  rotation: 0 | 90 | 180 | 270;
  darkMode: boolean;
  hingeAngle: number;
  gpsLat: number;
  gpsLng: number;
  gpsLabel: string;
  cameraEnabled: boolean;
  micEnabled: boolean;
  hdrEnabled: boolean;
  glassLevel: 0 | 1 | 2;
  showCreaseGuide: boolean;
}

export interface TelemetrySample {
  timestamp: number;
  fps: number;
  cpuPercent: number;
  memoryMb: number;
  memoryTotalMb: number;
  tempC: number;
  gpuPercent: number;
  processCount: number;
}

export interface InstalledApp {
  id: string;
  name: string;
  packageName: string;
  version: string;
  format: 'hap' | 'hsp' | 'apk' | 'xapk' | 'ipa' | 'builtin';
  icon: string;
  color: string;
  category: 'system' | 'productivity' | 'media' | 'utility' | 'continuity';
  system: boolean;
  signed: boolean;
  sizeBytes: number;
  installedAt: string;
}

export interface SnapshotRecord {
  id: string;
  name: string;
  note: string;
  createdAt: string;
  stage: ContainerStage;
  hingeAngle: number;
  appCount: number;
  state: {
    identity: DeviceIdentity;
    hardware: HardwareState;
    apps: InstalledApp[];
    activeAppId: string | null;
    secondaryAppId: string | null;
    files: VirtualFsEntry[];
  };
}

export interface VirtualFsEntry {
  path: string;
  kind: 'dir' | 'file';
  size: number;
  modifiedAt: string;
  content?: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  level: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
  source: string;
  tag: string;
  message: string;
}

export interface BackendRuntimeConfig {
  backend: BackendId;
  firmwarePath?: string;
  kernelPath?: string;
  initrdPath?: string;
  adbSerial?: string;
  remoteDarwinHost?: string;
  remoteDarwinUser?: string;
  remoteDarwinUdid?: string;
  vncPort?: number;
  memoryMb?: number;
  cpuCores?: number;
}

export interface ContainerRecord {
  id: string;
  name: string;
  profileId: string;
  family: OsFamilyId;
  baseContainerId: string | null;
  stage: ContainerStage;
  bootProgress: number;
  bootMilestone: string;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  uptimeSec: number;
  identity: DeviceIdentity;
  hardware: HardwareState;
  runtime: BackendRuntimeConfig;
  apps: InstalledApp[];
  activeAppId: string | null;
  secondaryAppId: string | null;
  locked: boolean;
  controlCenterOpen: boolean;
  snapshots: SnapshotRecord[];
  files: VirtualFsEntry[];
  telemetry: TelemetrySample;
  telemetryHistory: TelemetrySample[];
}

export interface AdbDeviceInfo {
  serial: string;
  state: string;
  model?: string;
  product?: string;
  device?: string;
}

export interface HostToolStatus {
  name: string;
  available: boolean;
  path?: string;
  version?: string;
}

export interface HostCapabilities {
  platform: 'windows' | 'linux' | 'darwin' | 'other';
  release: string;
  arch: string;
  hostname: string;
  isDocker: boolean;
  cpuModel: string;
  cpuCores: number;
  totalMemoryGb: number;
  freeMemoryGb: number;
  virtualization: {
    kvmAvailable: boolean;
    whpxLikely: boolean;
    wslAvailable: boolean;
    arm64NativeMsh: boolean;
  };
  tools: Record<string, HostToolStatus>;
  adbDevices: AdbDeviceInfo[];
  recommendedBackends: BackendId[];
}

export interface PackageInspectionResult {
  fileName: string;
  fileSize: number;
  format: 'hap' | 'hsp' | 'apk' | 'xapk' | 'ipa' | 'unknown';
  targetFamilies: OsFamilyId[];
  packageName: string;
  appName: string;
  versionName: string;
  versionCode?: string;
  minOsVersion?: string;
  architectures: string[];
  permissions: string[];
  signed: boolean;
  signatureNotes: string;
  entryCount: number;
  highlights: Record<string, string>;
  warnings: string[];
}

export interface FirmwareInspectionResult {
  fileName: string;
  fileSize: number;
  format: 'huawei-update-zip' | 'huawei-update-app' | 'android-payload-bin' | 'android-ota-zip' | 'apple-ipsw' | 'raw-disk-image' | 'unknown';
  detectedFamily: OsFamilyId | 'unknown';
  version?: string;
  deviceModel?: string;
  partitions: Array<{ name: string; size?: number }>;
  notes: string[];
  canBootDirectlyWithQemu: boolean;
}

export interface InputEventPayload {
  type: 'tap' | 'swipe' | 'key' | 'text' | 'home' | 'back' | 'recents' | 'power' | 'volume-up' | 'volume-down' | 'three-finger';
  x?: number;
  y?: number;
  x2?: number;
  y2?: number;
  key?: string;
  text?: string;
  pane?: 'primary' | 'secondary';
}
