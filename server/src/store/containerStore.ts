import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { clampHingeAngle, getProfileById, OS_FAMILIES } from '../catalog/systems.js';
import type {
  BackendId,
  ContainerRecord,
  DeviceIdentity,
  DisplayTransport,
  HardwareState,
  LogEntry,
  ProvisionJob,
} from '../types.js';

function randomSerial(prefix = 'OMNY'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = prefix;
  for (let i = 0; i < 12; i++) out += chars[crypto.randomInt(chars.length)];
  return out;
}

function makeUdid(serial: string): string {
  return crypto.createHash('sha256').update(`omnimony:${serial}`).digest('hex').slice(0, 40).toUpperCase();
}

export interface CreateContainerInput {
  name?: string;
  profileId: string;
  backend?: BackendId;
  systemImageId?: string;
  customSystemImgPath?: string;
  firmwarePath?: string;
  kernelPath?: string;
  dtbPath?: string;
  initrdPath?: string;
  qemuBinary?: string;
  qemuMachine?: string;
  dockerImage?: string;
  adbSerial?: string;
  remoteDarwinHost?: string;
  remoteDarwinUser?: string;
  remoteDarwinUdid?: string;
  hingeAngle?: number;
}

export class ContainerStore extends EventEmitter {
  private readonly filePath: string;
  private readonly containers = new Map<string, ContainerRecord>();
  private readonly logs = new Map<string, LogEntry[]>();
  private readonly jobs = new Map<string, ProvisionJob>();

  constructor(dataDir: string, options: { seedDefaults?: boolean } = {}) {
    super();
    fs.mkdirSync(dataDir, { recursive: true });
    this.filePath = path.join(dataDir, 'real-containers.json');
    this.load();
    if (this.containers.size === 0 && options.seedDefaults !== false) {
      this.seedStarterProfiles();
    }
  }

  private load(): void {
    if (!fs.existsSync(this.filePath)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      if (Array.isArray(raw)) {
        for (const item of raw as ContainerRecord[]) {
          // Real processes do not survive control plane restart; mark stopped cleanly
          item.stage = 'stopped';
          item.pid = null;
          item.displayTransport = 'none';
          item.activeAdbSerial = null;
          item.activeVncPort = null;
          item.statusMessage = 'Stopped';
          this.containers.set(item.id, item);
          this.logs.set(item.id, []);
        }
      }
    } catch {
      // Corrupt store file will be re-initialized
    }
  }

  private persist(): void {
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(Array.from(this.containers.values()), null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  /** Seed real-backend device configurations (all stopped until booted on real engines — never fake running). */
  private seedStarterProfiles(): void {
    const starters: CreateContainerInput[] = [
      { name: 'Android 15 · Pixel 9 Pro (WHPX/KVM)', profileId: 'google-pixel9-pro-aosp', backend: 'android-avd' },
      { name: 'Android 15 折叠屏 · Pixel Fold', profileId: 'google-pixel-fold-aosp', backend: 'android-avd', hingeAngle: 180 },
      { name: 'HUAWEI Pura 70 Pro+ · HarmonyOS 7', profileId: 'huawei-pura70-pro-plus', backend: 'msh-native' },
      { name: 'Xiaomi 15 Ultra · HyperOS 2 (GSI)', profileId: 'xiaomi-15-ultra', backend: 'android-avd' },
      { name: 'OPPO Find N5 · ColorOS 折叠 (GSI)', profileId: 'oppo-find-n5', backend: 'android-avd', hingeAngle: 180 },
      { name: 'vivo X200 Pro · OriginOS 5 (GSI)', profileId: 'vivo-x200-pro', backend: 'android-avd' },
      { name: 'Apple iPhone Fold · iOS Fold', profileId: 'apple-iphone-fold', backend: 'darwin-simctl', hingeAngle: 180 },
    ];
    for (const s of starters) this.create(s);
    this.persist();
  }

  list(): ContainerRecord[] {
    return Array.from(this.containers.values());
  }

  get(id: string): ContainerRecord | undefined {
    return this.containers.get(id);
  }

  getLogs(id: string, limit = 250): LogEntry[] {
    return (this.logs.get(id) ?? []).slice(-limit);
  }

  appendLog(containerId: string, level: LogEntry['level'], source: string, tag: string, message: string): LogEntry {
    const entry: LogEntry = {
      id: crypto.randomUUID().slice(0, 8),
      timestamp: new Date().toISOString(),
      level,
      source,
      tag,
      message,
    };
    const arr = this.logs.get(containerId) ?? [];
    arr.push(entry);
    if (arr.length > 600) arr.splice(0, arr.length - 600);
    this.logs.set(containerId, arr);
    this.emit('log', { containerId, entry });
    return entry;
  }

  create(input: CreateContainerInput): ContainerRecord {
    const profile = getProfileById(input.profileId);
    const meta = OS_FAMILIES[profile.family];
    const id = `c-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    const serial = randomSerial(profile.family === 'harmonyos' ? 'DRMY' : profile.family.startsWith('ios') ? 'F2L' : 'OMNY');

    const identity: DeviceIdentity = {
      name: input.name?.trim() || profile.name,
      model: profile.modelCode,
      brand: profile.vendor,
      manufacturer: profile.vendor,
      hardware: profile.soc,
      serial,
      udid: makeUdid(serial),
      region: 'CN',
      customProps: { ...profile.defaultProps },
    };

    const hardware: HardwareState = {
      batteryLevel: 85,
      charging: true,
      wifiConnected: true,
      airplaneMode: false,
      brightness: 80,
      volume: 60,
      rotation: 0,
      hingeAngle: clampHingeAngle(input.hingeAngle ?? 180),
      gpsLat: 39.9042,
      gpsLng: 116.4074,
      gpsLabel: 'Beijing',
    };

    const rec: ContainerRecord = {
      id,
      name: input.name?.trim() || profile.name,
      profileId: profile.id,
      family: profile.family,
      stage: 'stopped',
      statusMessage: 'Stopped — ready for real backend boot',
      lastError: null,
      pid: null,
      displayTransport: 'none',
      activeAdbSerial: null,
      activeVncPort: null,
      createdAt: now,
      updatedAt: now,
      identity,
      hardware,
      runtime: {
        backend: input.backend ?? meta.defaultBackend,
        systemImageId: input.systemImageId ?? profile.recommendedSystemImage,
        customSystemImgPath: input.customSystemImgPath,
        firmwarePath: input.firmwarePath,
        kernelPath: input.kernelPath,
        dtbPath: input.dtbPath,
        initrdPath: input.initrdPath,
        qemuBinary: input.qemuBinary,
        qemuMachine: input.qemuMachine,
        dockerImage: input.dockerImage ?? 'redroid/redroid:15.0.0-latest',
        adbSerial: input.adbSerial,
        remoteDarwinHost: input.remoteDarwinHost,
        remoteDarwinUser: input.remoteDarwinUser,
        remoteDarwinUdid: input.remoteDarwinUdid,
        memoryMb: Math.min(profile.ramGb * 1024, 4096),
        cpuCores: 4,
      },
    };

    this.containers.set(id, rec);
    this.logs.set(id, []);
    this.persist();
    this.emit('container:changed', rec);
    return rec;
  }

  delete(id: string): boolean {
    const ok = this.containers.delete(id);
    this.logs.delete(id);
    if (ok) {
      this.persist();
      this.emit('container:deleted', { id });
    }
    return ok;
  }

  setState(
    id: string,
    patch: Partial<Pick<ContainerRecord, 'stage' | 'statusMessage' | 'lastError' | 'pid' | 'displayTransport' | 'activeAdbSerial' | 'activeVncPort'>>
  ): ContainerRecord | null {
    const c = this.containers.get(id);
    if (!c) return null;
    Object.assign(c, patch);
    c.updatedAt = new Date().toISOString();
    this.persist();
    this.emit('container:changed', c);
    return c;
  }

  updateHardware(id: string, patch: Partial<HardwareState>): ContainerRecord | null {
    const c = this.containers.get(id);
    if (!c) return null;
    c.hardware = {
      ...c.hardware,
      ...patch,
      hingeAngle: patch.hingeAngle != null ? clampHingeAngle(patch.hingeAngle) : c.hardware.hingeAngle,
      batteryLevel: patch.batteryLevel != null ? Math.max(0, Math.min(100, Math.round(patch.batteryLevel))) : c.hardware.batteryLevel,
      brightness: patch.brightness != null ? Math.max(5, Math.min(100, Math.round(patch.brightness))) : c.hardware.brightness,
      volume: patch.volume != null ? Math.max(0, Math.min(100, Math.round(patch.volume))) : c.hardware.volume,
    };
    c.updatedAt = new Date().toISOString();
    this.persist();
    this.emit('container:changed', c);
    return c;
  }

  updateIdentity(id: string, patch: Partial<DeviceIdentity> & { name?: string }): ContainerRecord | null {
    const c = this.containers.get(id);
    if (!c) return null;
    c.identity = { ...c.identity, ...patch };
    if (patch.name) c.name = patch.name;
    if (patch.serial) c.identity.udid = makeUdid(patch.serial);
    c.updatedAt = new Date().toISOString();
    this.persist();
    this.emit('container:changed', c);
    return c;
  }

  updateRuntime(id: string, patch: Partial<ContainerRecord['runtime']>): ContainerRecord | null {
    const c = this.containers.get(id);
    if (!c) return null;
    c.runtime = { ...c.runtime, ...patch };
    c.updatedAt = new Date().toISOString();
    this.persist();
    this.emit('container:changed', c);
    return c;
  }

  // ---- Provisioning Jobs ----
  listJobs(): ProvisionJob[] {
    return Array.from(this.jobs.values()).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  createJob(kind: ProvisionJob['kind'], label: string): ProvisionJob {
    const job: ProvisionJob = {
      id: `job-${crypto.randomBytes(4).toString('hex')}`,
      kind,
      label,
      status: 'running',
      progress: 0,
      message: 'Starting...',
      startedAt: new Date().toISOString(),
      logs: [],
    };
    this.jobs.set(job.id, job);
    this.emit('job:changed', job);
    return job;
  }

  updateJob(id: string, patch: Partial<ProvisionJob>, logLine?: string): ProvisionJob | null {
    const j = this.jobs.get(id);
    if (!j) return null;
    Object.assign(j, patch);
    if (logLine) {
      j.logs.push(logLine);
      if (j.logs.length > 200) j.logs.splice(0, j.logs.length - 200);
    }
    this.emit('job:changed', j);
    return j;
  }
}
