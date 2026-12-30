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

export type ExecutionTier = 'native-runtime' | 'vm-container' | 'bridge-external';

export type FormFactor = 'phone' | 'foldable-book' | 'trifold' | 'tablet' | 'desktop';

export type BackendId =
  | 'android-avd'
  | 'qemu-system'
  | 'docker-redroid'
  | 'msh-native'
  | 'adb-bridge'
  | 'darwin-simctl';

export type DisplayTransport = 'none' | 'adb-mjpeg' | 'vnc-rfb' | 'simctl-mjpeg';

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

export type ContainerStage = 'stopped' | 'provisioning' | 'booting' | 'running' | 'error';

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
  realBootGuide: {
    zh: string;
    en: string;
  };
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
  recommendedSystemImage?: string;
  huaweiOfferId?: string;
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
  airplaneMode: boolean;
  brightness: number;
  volume: number;
  rotation: 0 | 90 | 180 | 270;
  hingeAngle: number;
  gpsLat: number;
  gpsLng: number;
  gpsLabel: string;
}

export interface BackendRuntimeConfig {
  backend: BackendId;
  avdName?: string;
  systemImageId?: string;
  customSystemImgPath?: string;
  emulatorPort?: number;
  qemuBinary?: string;
  qemuMachine?: string;
  firmwarePath?: string;
  kernelPath?: string;
  dtbPath?: string;
  initrdPath?: string;
  vncPort?: number;
  extraQemuArgs?: string;
  dockerImage?: string;
  dockerContainerName?: string;
  redroidAdbPort?: number;
  adbSerial?: string;
  remoteDarwinHost?: string;
  remoteDarwinUser?: string;
  remoteDarwinUdid?: string;
  remoteVncHost?: string;
  remoteVncPort?: number;
  memoryMb?: number;
  cpuCores?: number;
}

export interface ContainerRecord {
  id: string;
  name: string;
  profileId: string;
  family: OsFamilyId;
  stage: ContainerStage;
  statusMessage: string;
  lastError: string | null;
  pid: number | null;
  displayTransport: DisplayTransport;
  activeAdbSerial: string | null;
  activeVncPort: number | null;
  createdAt: string;
  updatedAt: string;
  identity: DeviceIdentity;
  hardware: HardwareState;
  runtime: BackendRuntimeConfig;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  level: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
  source: string;
  tag: string;
  message: string;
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

export interface AndroidSdkStatus {
  sdkRoot: string | null;
  adbPath: string | null;
  emulatorPath: string | null;
  sdkmanagerPath: string | null;
  avdmanagerPath: string | null;
  installedSystemImages: string[];
  existingAvds: string[];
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
    hypervisorPresent: boolean;
    wslAvailable: boolean;
    arm64NativeMsh: boolean;
    dockerDaemonRunning: boolean;
  };
  androidSdk: AndroidSdkStatus;
  tools: Record<string, HostToolStatus>;
  adbDevices: AdbDeviceInfo[];
  recommendedBackends: BackendId[];
}

export interface ProvisionJob {
  id: string;
  kind: 'android-emulator' | 'android-sysimage' | 'huawei-harmonyos' | 'docker-redroid-pull';
  label: string;
  status: 'running' | 'completed' | 'failed';
  progress: number;
  message: string;
  outputPath?: string;
  startedAt: string;
  finishedAt?: string;
  logs: string[];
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
  type: 'tap' | 'swipe' | 'key' | 'text' | 'home' | 'back' | 'recents' | 'power' | 'volume-up' | 'volume-down' | 'menu';
  x?: number;
  y?: number;
  x2?: number;
  y2?: number;
  key?: string;
  text?: string;
}
