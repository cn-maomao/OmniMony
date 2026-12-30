import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import {
  clampHingeAngle,
  getProfileById,
  OS_FAMILIES,
  resolveFoldGeometry,
} from '../catalog/systems.js';
import type {
  BackendId,
  ContainerRecord,
  DeviceIdentity,
  HardwareState,
  InstalledApp,
  LogEntry,
  PackageInspectionResult,
  SnapshotRecord,
  VirtualFsEntry,
} from '../types.js';

function randomSerial(prefix = 'OMNY'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = prefix;
  for (let i = 0; i < 12; i++) {
    out += chars[crypto.randomInt(chars.length)];
  }
  return out;
}

function makeUdid(serial: string): string {
  return crypto.createHash('sha256').update(`omnimony:${serial}`).digest('hex').slice(0, 40).toUpperCase();
}

function makeDefaultFiles(profileId: string, identity: DeviceIdentity): VirtualFsEntry[] {
  const profile = getProfileById(profileId);
  const now = new Date().toISOString();
  const isApple = profile.family === 'ios' || profile.family === 'ios-fold';
  const isHarmony = profile.family === 'harmonyos';

  if (isApple) {
    return [
      { path: '/System', kind: 'dir', size: 0, modifiedAt: now },
      { path: '/Applications', kind: 'dir', size: 0, modifiedAt: now },
      { path: '/var', kind: 'dir', size: 0, modifiedAt: now },
      { path: '/var/mobile', kind: 'dir', size: 0, modifiedAt: now },
      {
        path: '/System/Library/CoreServices/SystemVersion.plist',
        kind: 'file',
        size: 320,
        modifiedAt: now,
        content: `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict>\n  <key>ProductName</key><string>${OS_FAMILIES[profile.family].name}</string>\n  <key>ProductVersion</key><string>${profile.osVersion}</string>\n  <key>ProductModel</key><string>${identity.model}</string>\n  <key>SerialNumber</key><string>${identity.serial}</string>\n</dict></plist>`,
      },
      {
        path: '/var/mobile/FoldContinuity.conf',
        kind: 'file',
        size: 164,
        modifiedAt: now,
        content: `continuity.enabled=true\nstagemanager.unfolded=true\nflexmode.angle_min=75\nflexmode.angle_max=135\n`,
      },
    ];
  }

  if (isHarmony) {
    return [
      { path: '/system', kind: 'dir', size: 0, modifiedAt: now },
      { path: '/vendor', kind: 'dir', size: 0, modifiedAt: now },
      { path: '/sys_prod', kind: 'dir', size: 0, modifiedAt: now },
      { path: '/data', kind: 'dir', size: 0, modifiedAt: now },
      {
        path: '/system/etc/param/ohos.para',
        kind: 'file',
        size: 240,
        modifiedAt: now,
        content: Object.entries(profile.defaultProps).map(([k, v]) => `${k}=${v}`).join('\n') + `\nohos.boot.sn=${identity.serial}\n`,
      },
      {
        path: '/vendor/etc/init.msh.cfg',
        kind: 'file',
        size: 180,
        modifiedAt: now,
        content: `# OmniMony / Droidmony msh runtime overlay\n# model=${identity.model}\nTU_DEBUG_FILE=/data/local/tmp/tu_debug\n`,
      },
    ];
  }

  return [
    { path: '/system', kind: 'dir', size: 0, modifiedAt: now },
    { path: '/vendor', kind: 'dir', size: 0, modifiedAt: now },
    { path: '/data', kind: 'dir', size: 0, modifiedAt: now },
    { path: '/sdcard', kind: 'dir', size: 0, modifiedAt: now },
    {
      path: '/system/build.prop',
      kind: 'file',
      size: 280,
      modifiedAt: now,
      content: Object.entries(profile.defaultProps).map(([k, v]) => `${k}=${v}`).join('\n') + `\nro.serialno=${identity.serial}\n`,
    },
    {
      path: '/sdcard/README.txt',
      kind: 'file',
      size: 96,
      modifiedAt: now,
      content: `OmniMony Virtual Storage for ${profile.name} (${profile.osVersion})\n`,
    },
  ];
}

export interface CreateContainerInput {
  name?: string;
  profileId: string;
  backend?: BackendId;
  firmwarePath?: string;
  adbSerial?: string;
  remoteDarwinHost?: string;
  remoteDarwinUser?: string;
  hingeAngle?: number;
}

export class ContainerStore extends EventEmitter {
  private readonly filePath: string;
  private readonly containers = new Map<string, ContainerRecord>();
  private readonly logs = new Map<string, LogEntry[]>();
  private readonly bootTimers = new Map<string, NodeJS.Timeout[]>();
  private telemetryInterval: NodeJS.Timeout | null = null;

  constructor(dataDir: string, options: { seedDefaults?: boolean; enableTelemetryTicker?: boolean } = {}) {
    super();
    fs.mkdirSync(dataDir, { recursive: true });
    this.filePath = path.join(dataDir, 'containers.json');
    this.load();
    if (this.containers.size === 0 && options.seedDefaults !== false) {
      this.seedShowcaseFleet();
    }
    if (options.enableTelemetryTicker !== false) {
      this.startTelemetryTicker();
    }
  }

  private load(): void {
    if (!fs.existsSync(this.filePath)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      if (Array.isArray(raw)) {
        for (const item of raw as ContainerRecord[]) {
          // Reset transient running states on server restart to stopped
          if (item.stage === 'booting' || item.stage === 'preparing' || item.stage === 'stopping') {
            item.stage = 'stopped';
            item.bootProgress = 0;
          }
          this.containers.set(item.id, item);
          this.logs.set(item.id, []);
        }
      }
    } catch {
      // Corrupted store file will be re-seeded safely
    }
  }

  private persist(): void {
    const arr = Array.from(this.containers.values());
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(arr, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  private seedShowcaseFleet(): void {
    const starters: Array<{ name: string; profileId: string; hingeAngle?: number; autoRun?: boolean }> = [
      { name: 'HUAWEI Pura 70 Pro+ · 鸿蒙7', profileId: 'huawei-pura70-pro-plus', autoRun: true },
      { name: 'Apple iPhone Fold · 苹果折叠屏', profileId: 'apple-iphone-fold', hingeAngle: 180, autoRun: true },
      { name: 'Xiaomi 15 Ultra · 澎湃OS 2', profileId: 'xiaomi-15-ultra', autoRun: false },
      { name: 'OPPO Find N5 · ColorOS 折叠', profileId: 'oppo-find-n5', hingeAngle: 180, autoRun: false },
      { name: 'vivo X200 Pro · OriginOS 5', profileId: 'vivo-x200-pro', autoRun: false },
    ];
    for (const s of starters) {
      const rec = this.create({ name: s.name, profileId: s.profileId, backend: 'sandbox', hingeAngle: s.hingeAngle });
      if (s.autoRun) {
        rec.stage = 'running';
        rec.bootProgress = 100;
        rec.bootMilestone = getProfileById(rec.profileId).bootMilestones.at(-1) || 'ready';
        rec.locked = false;
        this.appendLog(rec.id, 'INFO', 'runtime', 'boot', `${rec.name} ready in interactive sandbox runtime.`);
      }
    }
    this.persist();
  }

  private startTelemetryTicker(): void {
    this.telemetryInterval = setInterval(() => {
      for (const c of this.containers.values()) {
        if (c.stage !== 'running') continue;
        c.uptimeSec += 2;
        const profile = getProfileById(c.profileId);
        const geom = resolveFoldGeometry(profile, c.hardware.hingeAngle);
        const jitter = () => (Math.random() - 0.5) * 4;
        const targetFps = c.locked ? 30 : geom.refreshHz;
        const fps = Math.max(15, Math.min(geom.refreshHz, Math.round(targetFps - Math.random() * 3)));
        const cpuPercent = Math.max(2, Math.min(95, Number((12 + (c.activeAppId ? 14 : 0) + (c.secondaryAppId ? 9 : 0) + jitter()).toFixed(1))));
        const gpuPercent = Math.max(3, Math.min(92, Number((15 + (geom.splitPaneEnabled ? 12 : 0) + jitter()).toFixed(1))));
        const memTotal = profile.ramGb * 1024;
        const memoryMb = Math.min(memTotal - 256, Math.round(1450 + c.apps.length * 42 + (c.activeAppId ? 280 : 0) + (Math.random() * 60)));
        const tempC = Number((31.5 + cpuPercent * 0.14 + (c.hardware.charging ? 2.4 : 0)).toFixed(1));
        const sample = {
          timestamp: Date.now(),
          fps,
          cpuPercent,
          memoryMb,
          memoryTotalMb: memTotal,
          tempC,
          gpuPercent,
          processCount: profile.family === 'harmonyos' ? 132 : profile.family.startsWith('ios') ? 96 : 118,
        };
        c.telemetry = sample;
        c.telemetryHistory = [...c.telemetryHistory.slice(-29), sample];
        this.emit('telemetry', { containerId: c.id, sample });
      }
    }, 2000);
    this.telemetryInterval.unref?.();
  }

  dispose(): void {
    if (this.telemetryInterval) clearInterval(this.telemetryInterval);
    for (const timers of this.bootTimers.values()) {
      for (const t of timers) clearTimeout(t);
    }
    this.bootTimers.clear();
  }

  list(): ContainerRecord[] {
    return Array.from(this.containers.values());
  }

  get(id: string): ContainerRecord | undefined {
    return this.containers.get(id);
  }

  getLogs(id: string, limit = 200): LogEntry[] {
    const arr = this.logs.get(id) ?? [];
    return arr.slice(-limit);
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
    if (arr.length > 500) arr.splice(0, arr.length - 500);
    this.logs.set(containerId, arr);
    this.emit('log', { containerId, entry });
    return entry;
  }

  create(input: CreateContainerInput): ContainerRecord {
    const profile = getProfileById(input.profileId);
    const id = `c-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    const serialPrefix =
      profile.family === 'harmonyos'
        ? 'DRMY'
        : profile.family.startsWith('ios')
          ? 'F2L'
          : 'OMNY';
    const serial = randomSerial(serialPrefix);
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

    const hingeAngle = clampHingeAngle(
      input.hingeAngle ?? (profile.formFactor === 'foldable-book' || profile.formFactor === 'trifold' ? 180 : 180)
    );

    const hardware: HardwareState = {
      batteryLevel: 86,
      charging: false,
      wifiConnected: true,
      wifiSsid: 'OmniMony-WiFi7',
      cellularType: '5G+',
      signalBars: 4,
      airplaneMode: false,
      brightness: 82,
      volume: 65,
      rotation: 0,
      darkMode: true,
      hingeAngle,
      gpsLat: 39.9042,
      gpsLng: 116.4074,
      gpsLabel: 'Beijing',
      cameraEnabled: true,
      micEnabled: true,
      hdrEnabled: false,
      glassLevel: 0,
      showCreaseGuide: profile.formFactor === 'foldable-book' || profile.formFactor === 'trifold',
    };

    const apps: InstalledApp[] = profile.defaultApps.map((t) => ({
      ...t,
      format: 'builtin',
      signed: true,
      sizeBytes: 18 * 1024 * 1024,
      installedAt: now,
    }));

    const rec: ContainerRecord = {
      id,
      name: input.name?.trim() || profile.name,
      profileId: profile.id,
      family: profile.family,
      baseContainerId: null,
      stage: 'stopped',
      bootProgress: 0,
      bootMilestone: 'off',
      lastError: null,
      createdAt: now,
      updatedAt: now,
      uptimeSec: 0,
      identity,
      hardware,
      runtime: {
        backend: input.backend ?? 'sandbox',
        firmwarePath: input.firmwarePath,
        adbSerial: input.adbSerial,
        remoteDarwinHost: input.remoteDarwinHost,
        remoteDarwinUser: input.remoteDarwinUser,
        memoryMb: Math.min(profile.ramGb * 512, 4096),
        cpuCores: 4,
      },
      apps,
      activeAppId: null,
      secondaryAppId: null,
      locked: true,
      controlCenterOpen: false,
      snapshots: [],
      files: makeDefaultFiles(profile.id, identity),
      telemetry: {
        timestamp: Date.now(),
        fps: 0,
        cpuPercent: 0,
        memoryMb: 0,
        memoryTotalMb: profile.ramGb * 1024,
        tempC: 28,
        gpuPercent: 0,
        processCount: 0,
      },
      telemetryHistory: [],
    };

    this.containers.set(id, rec);
    this.logs.set(id, []);
    this.appendLog(id, 'INFO', 'store', 'create', `Container ${rec.name} created (${profile.id}, backend=${rec.runtime.backend}).`);
    this.persist();
    this.emit('container:changed', rec);
    return rec;
  }

  delete(id: string): boolean {
    this.clearBootTimers(id);
    const existed = this.containers.delete(id);
    this.logs.delete(id);
    if (existed) {
      this.persist();
      this.emit('container:deleted', { id });
    }
    return existed;
  }

  clone(sourceId: string, newName?: string): ContainerRecord | null {
    const src = this.containers.get(sourceId);
    if (!src) return null;
    const now = new Date().toISOString();
    const id = `c-${crypto.randomBytes(4).toString('hex')}`;
    const serial = randomSerial(src.family === 'harmonyos' ? 'DRMY' : src.family.startsWith('ios') ? 'F2L' : 'OMNY');
    const cloned: ContainerRecord = structuredClone(src);
    cloned.id = id;
    cloned.name = newName?.trim() || `${src.name} (Clone)`;
    cloned.baseContainerId = src.baseContainerId || src.id;
    cloned.stage = 'stopped';
    cloned.bootProgress = 0;
    cloned.bootMilestone = 'off';
    cloned.uptimeSec = 0;
    cloned.createdAt = now;
    cloned.updatedAt = now;
    cloned.identity.serial = serial;
    cloned.identity.udid = makeUdid(serial);
    cloned.snapshots = [];
    this.containers.set(id, cloned);
    this.logs.set(id, []);
    this.appendLog(id, 'INFO', 'store', 'clone', `Cloned from ${src.name} (${src.id}) with fresh serial ${serial}.`);
    this.persist();
    this.emit('container:changed', cloned);
    return cloned;
  }

  private clearBootTimers(id: string): void {
    const timers = this.bootTimers.get(id);
    if (timers) {
      for (const t of timers) clearTimeout(t);
      this.bootTimers.delete(id);
    }
  }

  startBootSequence(id: string, note?: string, fast = false): ContainerRecord | null {
    const c = this.containers.get(id);
    if (!c) return null;
    this.clearBootTimers(id);
    const profile = getProfileById(c.profileId);
    c.stage = 'booting';
    c.bootProgress = 12;
    c.bootMilestone = profile.bootMilestones[0] || 'init';
    c.lastError = null;
    c.uptimeSec = 0;
    c.updatedAt = new Date().toISOString();
    this.appendLog(id, 'INFO', c.runtime.backend, 'boot', note || `Booting ${profile.name} (${c.runtime.backend})...`);
    this.emit('container:changed', c);

    const stepDelay = fast ? 15 : 220;
    const timers: NodeJS.Timeout[] = [];
    profile.bootMilestones.forEach((ms, idx) => {
      const t = setTimeout(() => {
        const cur = this.containers.get(id);
        if (!cur || cur.stage !== 'booting') return;
        const pct = Math.round(((idx + 1) / profile.bootMilestones.length) * 100);
        cur.bootMilestone = ms;
        cur.bootProgress = pct;
        this.appendLog(id, 'INFO', 'init', 'milestone', `Reached ${ms} (${pct}%)`);
        if (idx === profile.bootMilestones.length - 1) {
          cur.stage = 'running';
          cur.locked = false;
          cur.updatedAt = new Date().toISOString();
          cur.telemetry.fps = profile.display.refreshHz;
          cur.telemetry.memoryMb = 1620;
          cur.telemetry.cpuPercent = 14.2;
          this.persist();
        }
        this.emit('container:changed', cur);
      }, stepDelay * (idx + 1));
      timers.push(t);
    });
    this.bootTimers.set(id, timers);
    return c;
  }

  stop(id: string): ContainerRecord | null {
    const c = this.containers.get(id);
    if (!c) return null;
    this.clearBootTimers(id);
    c.stage = 'stopped';
    c.bootProgress = 0;
    c.bootMilestone = 'off';
    c.activeAppId = null;
    c.secondaryAppId = null;
    c.controlCenterOpen = false;
    c.telemetry.fps = 0;
    c.telemetry.cpuPercent = 0;
    c.telemetry.gpuPercent = 0;
    c.telemetry.processCount = 0;
    c.updatedAt = new Date().toISOString();
    this.appendLog(id, 'INFO', c.runtime.backend, 'power', 'Container powered off cleanly.');
    this.persist();
    this.emit('container:changed', c);
    return c;
  }

  enterRecovery(id: string): ContainerRecord | null {
    const c = this.containers.get(id);
    if (!c) return null;
    this.clearBootTimers(id);
    c.stage = 'recovery';
    c.bootProgress = 100;
    c.bootMilestone = c.family.startsWith('ios') ? 'DFU / Recovery Mode' : 'updater/recovery';
    c.updatedAt = new Date().toISOString();
    this.appendLog(id, 'WARN', 'recovery', 'boot', `Entered ${c.bootMilestone}.`);
    this.persist();
    this.emit('container:changed', c);
    return c;
  }

  updateHardware(id: string, patch: Partial<HardwareState>): ContainerRecord | null {
    const c = this.containers.get(id);
    if (!c) return null;
    const prevAngle = c.hardware.hingeAngle;
    c.hardware = {
      ...c.hardware,
      ...patch,
      hingeAngle: patch.hingeAngle != null ? clampHingeAngle(patch.hingeAngle) : c.hardware.hingeAngle,
      batteryLevel: patch.batteryLevel != null ? Math.max(0, Math.min(100, Math.round(patch.batteryLevel))) : c.hardware.batteryLevel,
      brightness: patch.brightness != null ? Math.max(5, Math.min(100, Math.round(patch.brightness))) : c.hardware.brightness,
      volume: patch.volume != null ? Math.max(0, Math.min(100, Math.round(patch.volume))) : c.hardware.volume,
    };
    if (c.hardware.airplaneMode) {
      c.hardware.wifiConnected = false;
      c.hardware.cellularType = 'OFF';
    }
    if (patch.hingeAngle != null && patch.hingeAngle !== prevAngle) {
      const geom = resolveFoldGeometry(getProfileById(c.profileId), c.hardware.hingeAngle);
      this.appendLog(
        id,
        'INFO',
        'fold',
        'hinge',
        `Hinge angle ${prevAngle}° -> ${c.hardware.hingeAngle}° (${geom.posture}, ${geom.width}x${geom.height}, panels=${geom.activePanels})`
      );
      // Preserve active app on fold continuity, clear secondary app if folded to single cover screen
      if (geom.isCoverScreen) {
        c.secondaryAppId = null;
      }
    }
    c.updatedAt = new Date().toISOString();
    this.persist();
    this.emit('container:changed', c);
    return c;
  }

  updateIdentity(id: string, patch: Partial<DeviceIdentity> & { name?: string }): ContainerRecord | null {
    const c = this.containers.get(id);
    if (!c) return null;
    c.identity = {
      ...c.identity,
      ...patch,
      customProps: patch.customProps ? { ...c.identity.customProps, ...patch.customProps } : c.identity.customProps,
    };
    if (patch.name) c.name = patch.name;
    if (patch.serial) c.identity.udid = makeUdid(patch.serial);
    c.updatedAt = new Date().toISOString();
    this.appendLog(id, 'INFO', 'identity', 'update', `Updated device identity: model=${c.identity.model}, serial=${c.identity.serial}`);
    this.persist();
    this.emit('container:changed', c);
    return c;
  }

  updateRuntime(id: string, patch: Partial<ContainerRecord['runtime']>): ContainerRecord | null {
    const c = this.containers.get(id);
    if (!c) return null;
    c.runtime = { ...c.runtime, ...patch };
    c.updatedAt = new Date().toISOString();
    this.appendLog(id, 'INFO', 'runtime', 'config', `Updated runtime backend=${c.runtime.backend}`);
    this.persist();
    this.emit('container:changed', c);
    return c;
  }

  setUiState(
    id: string,
    patch: { activeAppId?: string | null; secondaryAppId?: string | null; locked?: boolean; controlCenterOpen?: boolean }
  ): ContainerRecord | null {
    const c = this.containers.get(id);
    if (!c) return null;
    if ('activeAppId' in patch) c.activeAppId = patch.activeAppId ?? null;
    if ('secondaryAppId' in patch) c.secondaryAppId = patch.secondaryAppId ?? null;
    if (typeof patch.locked === 'boolean') c.locked = patch.locked;
    if (typeof patch.controlCenterOpen === 'boolean') c.controlCenterOpen = patch.controlCenterOpen;
    c.updatedAt = new Date().toISOString();
    this.persist();
    this.emit('container:changed', c);
    return c;
  }

  installInspectedPackage(id: string, info: PackageInspectionResult): InstalledApp | null {
    const c = this.containers.get(id);
    if (!c) return null;
    const now = new Date().toISOString();
    const existingIdx = c.apps.findIndex((a) => a.packageName === info.packageName);
    const app: InstalledApp = {
      id: `app-${crypto.randomBytes(3).toString('hex')}`,
      name: info.appName || info.packageName,
      packageName: info.packageName,
      version: info.versionName || '1.0.0',
      format: info.format === 'unknown' ? 'apk' : info.format,
      icon: 'Box',
      color: OS_FAMILIES[c.family].accentColor,
      category: 'utility',
      system: false,
      signed: info.signed || info.format === 'hap',
      sizeBytes: info.fileSize,
      installedAt: now,
    };
    if (existingIdx >= 0) {
      c.apps[existingIdx] = app;
    } else {
      c.apps.push(app);
    }
    this.appendLog(
      id,
      'INFO',
      'installer',
      info.format,
      `Installed ${app.name} (${app.packageName} v${app.version})${!info.signed && info.format === 'hap' ? ' [locally self-signed]' : ''}`
    );
    c.updatedAt = now;
    this.persist();
    this.emit('container:changed', c);
    return app;
  }

  uninstallApp(containerId: string, appId: string): boolean {
    const c = this.containers.get(containerId);
    if (!c) return false;
    const app = c.apps.find((a) => a.id === appId);
    if (!app || app.system) return false;
    c.apps = c.apps.filter((a) => a.id !== appId);
    if (c.activeAppId === appId) c.activeAppId = null;
    if (c.secondaryAppId === appId) c.secondaryAppId = null;
    this.appendLog(containerId, 'INFO', 'installer', 'remove', `Uninstalled ${app.packageName}`);
    c.updatedAt = new Date().toISOString();
    this.persist();
    this.emit('container:changed', c);
    return true;
  }

  createSnapshot(id: string, name: string, note = ''): SnapshotRecord | null {
    const c = this.containers.get(id);
    if (!c) return null;
    const snap: SnapshotRecord = {
      id: `snap-${crypto.randomBytes(3).toString('hex')}`,
      name: name.trim() || `Snapshot ${c.snapshots.length + 1}`,
      note,
      createdAt: new Date().toISOString(),
      stage: c.stage,
      hingeAngle: c.hardware.hingeAngle,
      appCount: c.apps.length,
      state: structuredClone({
        identity: c.identity,
        hardware: c.hardware,
        apps: c.apps,
        activeAppId: c.activeAppId,
        secondaryAppId: c.secondaryAppId,
        files: c.files,
      }),
    };
    c.snapshots.unshift(snap);
    this.appendLog(id, 'INFO', 'snapshot', 'save', `Saved snapshot "${snap.name}" (${snap.id}).`);
    this.persist();
    this.emit('container:changed', c);
    return snap;
  }

  restoreSnapshot(containerId: string, snapshotId: string): ContainerRecord | null {
    const c = this.containers.get(containerId);
    if (!c) return null;
    const snap = c.snapshots.find((s) => s.id === snapshotId);
    if (!snap) return null;
    c.identity = structuredClone(snap.state.identity);
    c.hardware = structuredClone(snap.state.hardware);
    c.apps = structuredClone(snap.state.apps);
    c.activeAppId = snap.state.activeAppId;
    c.secondaryAppId = snap.state.secondaryAppId;
    c.files = structuredClone(snap.state.files);
    c.updatedAt = new Date().toISOString();
    this.appendLog(containerId, 'INFO', 'snapshot', 'restore', `Restored snapshot "${snap.name}" (${snap.id}).`);
    this.persist();
    this.emit('container:changed', c);
    return c;
  }

  deleteSnapshot(containerId: string, snapshotId: string): boolean {
    const c = this.containers.get(containerId);
    if (!c) return false;
    const before = c.snapshots.length;
    c.snapshots = c.snapshots.filter((s) => s.id !== snapshotId);
    if (c.snapshots.length === before) return false;
    this.persist();
    this.emit('container:changed', c);
    return true;
  }

  upsertVirtualFile(containerId: string, filePath: string, content: string): VirtualFsEntry | null {
    const c = this.containers.get(containerId);
    if (!c) return null;
    const normalized = '/' + filePath.replace(/^\/+/, '').replace(/\/+/g, '/');
    if (normalized.includes('..')) return null;
    const now = new Date().toISOString();
    const entry: VirtualFsEntry = {
      path: normalized,
      kind: 'file',
      size: Buffer.byteLength(content, 'utf8'),
      modifiedAt: now,
      content,
    };
    const idx = c.files.findIndex((f) => f.path === normalized);
    if (idx >= 0) c.files[idx] = entry;
    else c.files.push(entry);
    c.updatedAt = now;
    this.appendLog(containerId, 'INFO', 'fs', 'write', `Wrote ${normalized} (${entry.size} B).`);
    this.persist();
    this.emit('container:changed', c);
    return entry;
  }

  deleteVirtualFile(containerId: string, filePath: string): boolean {
    const c = this.containers.get(containerId);
    if (!c) return false;
    const before = c.files.length;
    c.files = c.files.filter((f) => f.path !== filePath);
    if (c.files.length === before) return false;
    this.persist();
    this.emit('container:changed', c);
    return true;
  }

  exportBundle(id: string): Record<string, unknown> | null {
    const c = this.containers.get(id);
    if (!c) return null;
    return {
      schema: 'omnimony.bundle.v1',
      exportedAt: new Date().toISOString(),
      container: {
        name: c.name,
        profileId: c.profileId,
        identity: c.identity,
        hardware: c.hardware,
        runtime: c.runtime,
        apps: c.apps,
        files: c.files,
      },
    };
  }

  importBundle(bundle: any): ContainerRecord | null {
    if (!bundle || bundle.schema !== 'omnimony.bundle.v1' || !bundle.container?.profileId) {
      return null;
    }
    const created = this.create({
      name: bundle.container.name,
      profileId: bundle.container.profileId,
      backend: bundle.container.runtime?.backend ?? 'sandbox',
      hingeAngle: bundle.container.hardware?.hingeAngle,
    });
    if (bundle.container.identity) {
      created.identity = { ...created.identity, ...bundle.container.identity };
    }
    if (bundle.container.hardware) {
      created.hardware = { ...created.hardware, ...bundle.container.hardware };
    }
    if (Array.isArray(bundle.container.apps)) {
      created.apps = bundle.container.apps;
    }
    if (Array.isArray(bundle.container.files)) {
      created.files = bundle.container.files;
    }
    this.persist();
    this.emit('container:changed', created);
    return created;
  }
}
