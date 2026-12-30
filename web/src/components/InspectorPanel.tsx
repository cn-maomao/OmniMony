import React, { useEffect, useState } from 'react';
import {
  Activity,
  Camera,
  Copy,
  Cpu,
  Download,
  FileCode2,
  FolderOpen,
  History,
  Layers,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  Shield,
  Sliders,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import type {
  BackendId,
  BackendLaunchPlan,
  ContainerRecord,
  HostCapabilities,
  LogEntry,
  OsFamilyMeta,
  SystemProfile,
} from '../types';

interface Props {
  container: ContainerRecord;
  profile: SystemProfile;
  familyMeta: OsFamilyMeta;
  host: HostCapabilities | null;
  logs: LogEntry[];
  t: (key: string) => string;
  onRefresh: () => void;
  onUpdateHardware: (id: string, patch: Record<string, unknown>) => void;
  onUpdateIdentity: (id: string, patch: Record<string, unknown>) => void;
  onUpdateRuntime: (id: string, patch: Record<string, unknown>) => void;
  onUpdateUi: (id: string, patch: Record<string, unknown>) => void;
  onClone: (id: string) => void;
  onDelete: (id: string) => void;
  onRecovery: (id: string) => void;
}

type TabKey = 'fold' | 'hardware' | 'identity' | 'apps' | 'dev';

const GPS_PRESETS = [
  { label: 'Beijing', lat: 39.9042, lng: 116.4074 },
  { label: 'Shenzhen', lat: 22.5431, lng: 114.0579 },
  { label: 'Cupertino', lat: 37.3346, lng: -122.009 },
  { label: 'Tokyo', lat: 35.6762, lng: 139.6503 },
  { label: 'London', lat: 51.5072, lng: -0.1276 },
];

export const InspectorPanel: React.FC<Props> = ({
  container,
  profile,
  familyMeta,
  host,
  logs,
  t,
  onRefresh,
  onUpdateHardware,
  onUpdateIdentity,
  onUpdateRuntime,
  onUpdateUi,
  onClone,
  onDelete,
  onRecovery,
}) => {
  const [tab, setTab] = useState<TabKey>('fold');
  const [launchPlan, setLaunchPlan] = useState<BackendLaunchPlan | null>(null);
  const [idForm, setIdForm] = useState({
    name: container.identity.name,
    model: container.identity.model,
    brand: container.identity.brand,
    manufacturer: container.identity.manufacturer,
    serial: container.identity.serial,
  });
  const [rtForm, setRtForm] = useState({
    backend: container.runtime.backend,
    firmwarePath: container.runtime.firmwarePath ?? '',
    adbSerial: container.runtime.adbSerial ?? '',
    remoteDarwinHost: container.runtime.remoteDarwinHost ?? '',
    remoteDarwinUser: container.runtime.remoteDarwinUser ?? '',
  });
  const [snapName, setSnapName] = useState('');
  const [shellCmd, setShellCmd] = useState('');
  const [shellHistory, setShellHistory] = useState<Array<{ cmd: string; out: string; err: string }>>([]);
  const [logFilter, setLogFilter] = useState<'ALL' | 'INFO' | 'WARN' | 'ERROR' | 'DEBUG'>('ALL');
  const [newFilePath, setNewFilePath] = useState('/data/local/tmp/test.txt');
  const [newFileContent, setNewFileContent] = useState('Hello from OmniMony');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setIdForm({
      name: container.identity.name,
      model: container.identity.model,
      brand: container.identity.brand,
      manufacturer: container.identity.manufacturer,
      serial: container.identity.serial,
    });
    setRtForm({
      backend: container.runtime.backend,
      firmwarePath: container.runtime.firmwarePath ?? '',
      adbSerial: container.runtime.adbSerial ?? '',
      remoteDarwinHost: container.runtime.remoteDarwinHost ?? '',
      remoteDarwinUser: container.runtime.remoteDarwinUser ?? '',
    });
    api.containerDetail(container.id).then((d) => setLaunchPlan(d.launchPlan)).catch(() => {});
  }, [container.id, container.runtime.backend, container.hardware.hingeAngle, container.identity.serial]);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 2600);
  };

  const isFoldable = profile.formFactor === 'foldable-book' || profile.formFactor === 'trifold';
  const isApple = profile.family === 'ios' || profile.family === 'ios-fold';

  const handleInstallFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await api.installPackage(container.id, file);
      flash(`Installed ${res.inspection.appName} (${res.inspection.format.toUpperCase()})`);
      onRefresh();
    } catch (err) {
      flash(`Install failed: ${String(err)}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleRunShell = async (cmdOverride?: string) => {
    const cmd = (cmdOverride ?? shellCmd).trim();
    if (!cmd) return;
    if (!cmdOverride) setShellCmd('');
    try {
      const res = await api.shell(container.id, cmd);
      setShellHistory((prev) => [...prev.slice(-20), { cmd, out: res.stdout, err: res.stderr }]);
    } catch (err) {
      setShellHistory((prev) => [...prev.slice(-20), { cmd, out: '', err: String(err) }]);
    }
  };

  const handleExportBundle = async () => {
    const bundle = await api.exportBundle(container.id);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${container.id}.omnimony.json`;
    a.click();
  };

  const filteredLogs = logs.filter((l) => logFilter === 'ALL' || l.level === logFilter);

  const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: 'fold', label: t('tabFold'), icon: <Layers size={14} /> },
    { key: 'hardware', label: t('tabHardware'), icon: <Sliders size={14} /> },
    { key: 'identity', label: t('tabIdentity'), icon: <Cpu size={14} /> },
    { key: 'apps', label: t('tabApps'), icon: <Package size={14} /> },
    { key: 'dev', label: t('tabDev'), icon: <Terminal size={14} /> },
  ];

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-800 bg-slate-950/85">
      {/* Tabs */}
      <div className="grid grid-cols-5 border-b border-slate-800 bg-slate-900/60 p-1 gap-1">
        {tabs.map((tb) => (
          <button
            key={tb.key}
            onClick={() => setTab(tb.key)}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium transition ${
              tab === tb.key
                ? 'bg-indigo-600/25 text-indigo-200 ring-1 ring-indigo-500/40'
                : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
            }`}
          >
            {tb.icon}
            <span className="truncate max-w-full px-1">{tb.label}</span>
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="border-b border-emerald-500/30 bg-emerald-500/15 px-3 py-1.5 text-xs text-emerald-200">
          {statusMsg}
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {/* TAB 1: FOLD & DISPLAY */}
        {tab === 'fold' && (
          <>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">{t('hingeAngle')}</span>
                <span className="rounded-md bg-purple-500/20 px-2 py-0.5 font-mono text-purple-200">
                  {container.hardware.hingeAngle}°
                </span>
              </div>

              {isFoldable ? (
                <>
                  <input
                    type="range"
                    min={0}
                    max={180}
                    value={container.hardware.hingeAngle}
                    onChange={(e) => onUpdateHardware(container.id, { hingeAngle: Number(e.target.value) })}
                    className="w-full accent-purple-500"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    {profile.formFactor === 'trifold' ? (
                      <>
                        <button
                          onClick={() => onUpdateHardware(container.id, { hingeAngle: 15 })}
                          className="rounded-lg border border-slate-700 bg-slate-800/80 py-1.5 text-[11px] hover:border-purple-400"
                        >
                          {t('trifoldSingle')}
                        </button>
                        <button
                          onClick={() => onUpdateHardware(container.id, { hingeAngle: 90 })}
                          className="rounded-lg border border-slate-700 bg-slate-800/80 py-1.5 text-[11px] hover:border-purple-400"
                        >
                          {t('trifoldDual')}
                        </button>
                        <button
                          onClick={() => onUpdateHardware(container.id, { hingeAngle: 180 })}
                          className="rounded-lg border border-slate-700 bg-slate-800/80 py-1.5 text-[11px] hover:border-purple-400"
                        >
                          {t('trifoldTriple')}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => onUpdateHardware(container.id, { hingeAngle: 0 })}
                          className="rounded-lg border border-slate-700 bg-slate-800/80 py-1.5 text-[11px] hover:border-purple-400"
                        >
                          {t('foldedCover')}
                        </button>
                        <button
                          onClick={() => onUpdateHardware(container.id, { hingeAngle: 105 })}
                          className="rounded-lg border border-slate-700 bg-slate-800/80 py-1.5 text-[11px] hover:border-purple-400"
                        >
                          {t('flexMode')}
                        </button>
                        <button
                          onClick={() => onUpdateHardware(container.id, { hingeAngle: 180 })}
                          className="rounded-lg border border-slate-700 bg-slate-800/80 py-1.5 text-[11px] hover:border-purple-400"
                        >
                          {t('unfoldedInner')}
                        </button>
                      </>
                    )}
                  </div>
                  <label className="flex items-center justify-between pt-1 text-slate-300">
                    <span>{t('creaseOverlay')}</span>
                    <input
                      type="checkbox"
                      checked={container.hardware.showCreaseGuide}
                      onChange={(e) => onUpdateHardware(container.id, { showCreaseGuide: e.target.checked })}
                      className="accent-purple-500"
                    />
                  </label>
                </>
              ) : (
                <p className="text-[11px] text-slate-400">
                  {profile.name} is a {profile.formFactor} device. Create a Foldable (iPhone Fold / MIX Fold 4 / Find N5 / X Fold3 Pro / Mate XT) to test live hinge angles.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span>{t('darkMode')}</span>
                <button
                  onClick={() => onUpdateHardware(container.id, { darkMode: !container.hardware.darkMode })}
                  className={`rounded-full px-3 py-0.5 text-[11px] font-medium ${
                    container.hardware.darkMode ? 'bg-indigo-600 text-white' : 'bg-slate-700 text-slate-200'
                  }`}
                >
                  {container.hardware.darkMode ? 'Dark' : 'Light'}
                </button>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-slate-300">
                  <span>{t('brightness')}</span>
                  <span className="font-mono">{container.hardware.brightness}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  value={container.hardware.brightness}
                  onChange={(e) => onUpdateHardware(container.id, { brightness: Number(e.target.value) })}
                  className="w-full accent-indigo-500"
                />
              </div>
              <div className="flex items-center justify-between">
                <span>Glass Material / HDR</span>
                <div className="flex gap-1.5">
                  {([0, 1, 2] as const).map((lvl) => (
                    <button
                      key={lvl}
                      onClick={() => onUpdateHardware(container.id, { glassLevel: lvl })}
                      className={`rounded px-2 py-0.5 text-[11px] ${
                        container.hardware.glassLevel === lvl ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      L{lvl}
                    </button>
                  ))}
                  <button
                    onClick={() => onUpdateHardware(container.id, { hdrEnabled: !container.hardware.hdrEnabled })}
                    className={`rounded px-2 py-0.5 text-[11px] ${
                      container.hardware.hdrEnabled ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    HDR
                  </button>
                </div>
              </div>
            </div>

            {isApple && (
              <a
                href={`/api/containers/${container.id}/darwin-profile`}
                className="flex items-center justify-center gap-2 rounded-xl border border-purple-500/40 bg-purple-500/15 px-3 py-2.5 text-center font-medium text-purple-200 hover:bg-purple-500/25"
              >
                <FileCode2 size={15} /> {t('exportXcodeFold')}
              </a>
            )}
          </>
        )}

        {/* TAB 2: HARDWARE & SENSORS */}
        {tab === 'hardware' && (
          <>
            {/* Live Telemetry Grid */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
                <div className="flex items-center gap-1 text-[10px] text-slate-400"><Activity size={11} /> FPS / GPU</div>
                <div className="mt-1 font-mono text-sm font-bold text-emerald-300">
                  {container.telemetry.fps} Hz · {container.telemetry.gpuPercent}%
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
                <div className="flex items-center gap-1 text-[10px] text-slate-400"><Cpu size={11} /> CPU / Temp</div>
                <div className="mt-1 font-mono text-sm font-bold text-sky-300">
                  {container.telemetry.cpuPercent}% · {container.telemetry.tempC}°C
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 col-span-2">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>RAM Usage ({container.telemetry.processCount} procs)</span>
                  <span className="font-mono">{container.telemetry.memoryMb} / {container.telemetry.memoryTotalMb} MB</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-indigo-500 transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((container.telemetry.memoryMb / Math.max(1, container.telemetry.memoryTotalMb)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-3">
              <div>
                <div className="mb-1 flex justify-between">
                  <span>{t('battery')}</span>
                  <span className="font-mono">{container.hardware.batteryLevel}%</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={container.hardware.batteryLevel}
                  onChange={(e) => onUpdateHardware(container.id, { batteryLevel: Number(e.target.value) })}
                  className="w-full accent-emerald-500"
                />
              </div>
              <div className="flex items-center justify-between">
                <span>{t('charging')}</span>
                <input
                  type="checkbox"
                  checked={container.hardware.charging}
                  onChange={(e) => onUpdateHardware(container.id, { charging: e.target.checked })}
                  className="accent-emerald-500"
                />
              </div>
              <div className="flex items-center justify-between">
                <span>{t('network')}</span>
                <select
                  value={container.hardware.cellularType}
                  onChange={(e) => onUpdateHardware(container.id, { cellularType: e.target.value, airplaneMode: false })}
                  className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-slate-200"
                >
                  <option value="5G+">5G+</option>
                  <option value="5G">5G</option>
                  <option value="LTE">LTE</option>
                  <option value="OFF">OFF</option>
                </select>
              </div>
              <div className="flex items-center justify-between">
                <span>{t('airplane')}</span>
                <input
                  type="checkbox"
                  checked={container.hardware.airplaneMode}
                  onChange={(e) => onUpdateHardware(container.id, { airplaneMode: e.target.checked })}
                  className="accent-amber-500"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1"><Camera size={12} /> Camera &amp; Mic</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => onUpdateHardware(container.id, { cameraEnabled: !container.hardware.cameraEnabled })}
                    className={`rounded px-2 py-0.5 ${container.hardware.cameraEnabled ? 'bg-emerald-600/30 text-emerald-200' : 'bg-slate-800 text-slate-400'}`}
                  >
                    CAM
                  </button>
                  <button
                    onClick={() => onUpdateHardware(container.id, { micEnabled: !container.hardware.micEnabled })}
                    className={`rounded px-2 py-0.5 ${container.hardware.micEnabled ? 'bg-emerald-600/30 text-emerald-200' : 'bg-slate-800 text-slate-400'}`}
                  >
                    MIC
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <MapPin size={13} /> {t('gpsLocation')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {GPS_PRESETS.map((city) => (
                  <button
                    key={city.label}
                    onClick={() =>
                      onUpdateHardware(container.id, { gpsLabel: city.label, gpsLat: city.lat, gpsLng: city.lng })
                    }
                    className={`rounded-lg px-2.5 py-1 text-[11px] ${
                      container.hardware.gpsLabel === city.label
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {city.label}
                  </button>
                ))}
              </div>
              <div className="font-mono text-[11px] text-slate-400">
                {container.hardware.gpsLabel}: {container.hardware.gpsLat.toFixed(4)}, {container.hardware.gpsLng.toFixed(4)}
              </div>
            </div>
          </>
        )}

        {/* TAB 3: IDENTITY & BACKEND */}
        {tab === 'identity' && (
          <>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5"><Shield size={13} /> Device Identity</span>
                <button
                  onClick={() => {
                    const rand = (profile.family === 'harmonyos' ? 'DRMY' : isApple ? 'F2L' : 'OMNY') + Math.random().toString(36).slice(2, 12).toUpperCase();
                    setIdForm((f) => ({ ...f, serial: rand }));
                  }}
                  className="text-[11px] text-indigo-400 hover:text-indigo-300"
                >
                  {t('randomSerial')}
                </button>
              </div>
              {(['name', 'model', 'brand', 'serial'] as const).map((field) => (
                <div key={field}>
                  <label className="text-[10px] uppercase text-slate-400">{field}</label>
                  <input
                    value={idForm[field]}
                    onChange={(e) => setIdForm((f) => ({ ...f, [field]: e.target.value }))}
                    className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-indigo-500"
                  />
                </div>
              ))}
              <button
                onClick={() => {
                  onUpdateIdentity(container.id, idForm);
                  flash('Identity updated');
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-1.5 font-medium text-white hover:bg-indigo-500"
              >
                <Save size={13} /> {t('saveIdentity')}
              </button>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2.5">
              <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Settings2 size={13} /> {t('backendEngine')}
              </div>
              <select
                value={rtForm.backend}
                onChange={(e) => setRtForm((r) => ({ ...r, backend: e.target.value as BackendId }))}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
              >
                {familyMeta.supportedBackends.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>

              {(rtForm.backend === 'qemu-kvm' || rtForm.backend === 'qemu-whpx' || rtForm.backend === 'msh-native') && (
                <div>
                  <label className="text-[10px] uppercase text-slate-400">Firmware / Disk Image Path</label>
                  <input
                    value={rtForm.firmwarePath}
                    onChange={(e) => setRtForm((r) => ({ ...r, firmwarePath: e.target.value }))}
                    placeholder="/firmware/system.img or C:\\images\\aosp.qcow2"
                    className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
              )}

              {rtForm.backend === 'adb-bridge' && (
                <div>
                  <label className="text-[10px] uppercase text-slate-400">ADB Device Serial</label>
                  <input
                    value={rtForm.adbSerial}
                    onChange={(e) => setRtForm((r) => ({ ...r, adbSerial: e.target.value }))}
                    placeholder={host?.adbDevices[0]?.serial || 'emulator-5554 or USB serial'}
                    className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
              )}

              {rtForm.backend === 'darwin-bridge' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] uppercase text-slate-400">macOS Host</label>
                    <input
                      value={rtForm.remoteDarwinHost}
                      onChange={(e) => setRtForm((r) => ({ ...r, remoteDarwinHost: e.target.value }))}
                      placeholder="192.168.1.20"
                      className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase text-slate-400">SSH User</label>
                    <input
                      value={rtForm.remoteDarwinUser}
                      onChange={(e) => setRtForm((r) => ({ ...r, remoteDarwinUser: e.target.value }))}
                      placeholder="mac"
                      className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>
              )}

              <button
                onClick={() => {
                  onUpdateRuntime(container.id, rtForm);
                  flash(`Runtime set to ${rtForm.backend}`);
                }}
                className="w-full rounded-lg bg-slate-800 py-1.5 font-medium text-slate-100 hover:bg-slate-700"
              >
                Apply Backend Config
              </button>

              {launchPlan && (
                <div className="rounded-lg bg-black/60 p-2.5 font-mono text-[10px] text-slate-300 space-y-1">
                  <div className="text-indigo-300">{t('launchPlan')}</div>
                  <div className="break-all text-emerald-300">
                    {launchPlan.executable} {launchPlan.args.join(' ')}
                  </div>
                  <div className="text-slate-400">{launchPlan.reason}</div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => onRecovery(container.id)}
                className="rounded-lg border border-amber-500/30 bg-amber-500/10 py-1.5 text-[11px] text-amber-200 hover:bg-amber-500/20"
              >
                Recovery
              </button>
              <button
                onClick={() => onClone(container.id)}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 py-1.5 text-[11px] hover:bg-slate-700"
              >
                <Copy size={12} /> {t('clone')}
              </button>
              <button
                onClick={() => onDelete(container.id)}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 py-1.5 text-[11px] text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 size={12} /> {t('delete')}
              </button>
            </div>
          </>
        )}

        {/* TAB 4: APPS & SNAPSHOTS */}
        {tab === 'apps' && (
          <>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">Apps ({container.apps.length})</span>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500">
                  <Upload size={12} /> {t('installPkg')}
                  <input type="file" accept=".hap,.hsp,.apk,.xapk,.ipa" onChange={handleInstallFile} className="hidden" />
                </label>
              </div>
              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                {container.apps.map((app) => (
                  <div key={app.id} className="flex items-center justify-between rounded-lg bg-slate-950/70 px-2.5 py-1.5">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-200">{app.name}</div>
                      <div className="truncate font-mono text-[10px] text-slate-500">{app.packageName} · v{app.version}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => onUpdateUi(container.id, { activeAppId: app.id, locked: false })}
                        className="rounded bg-slate-800 px-2 py-0.5 text-[10px] hover:bg-indigo-600 hover:text-white"
                      >
                        Open
                      </button>
                      {!app.system && (
                        <button
                          onClick={async () => {
                            await api.uninstallApp(container.id, app.id);
                            onRefresh();
                          }}
                          className="rounded p-1 text-rose-400 hover:bg-rose-500/20"
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                  <History size={13} /> {t('snapshots')} ({container.snapshots.length})
                </span>
                <button
                  onClick={handleExportBundle}
                  className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
                >
                  <Download size={12} /> {t('exportBundle')}
                </button>
              </div>
              <div className="flex gap-1.5">
                <input
                  value={snapName}
                  onChange={(e) => setSnapName(e.target.value)}
                  placeholder="Checkpoint name..."
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs outline-none focus:border-indigo-500"
                />
                <button
                  onClick={async () => {
                    await api.createSnapshot(container.id, snapName || `Snap ${container.snapshots.length + 1}`);
                    setSnapName('');
                    flash('Snapshot saved');
                    onRefresh();
                  }}
                  className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  {t('createSnapshot')}
                </button>
              </div>
              <div className="space-y-1.5">
                {container.snapshots.map((s) => (
                  <div key={s.id} className="flex items-center justify-between rounded-lg bg-slate-950/70 px-2.5 py-2">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-200">{s.name}</div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {s.hingeAngle}° · {s.appCount} apps · {new Date(s.createdAt).toLocaleTimeString()}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={async () => {
                          await api.restoreSnapshot(container.id, s.id);
                          flash(`Restored ${s.name}`);
                          onRefresh();
                        }}
                        className="inline-flex items-center gap-1 rounded bg-indigo-600/30 px-2 py-1 text-[10px] text-indigo-200 hover:bg-indigo-600/50"
                      >
                        <RotateCcw size={10} /> {t('restore')}
                      </button>
                      <button
                        onClick={async () => {
                          await api.deleteSnapshot(container.id, s.id);
                          onRefresh();
                        }}
                        className="rounded p-1 text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* TAB 5: TERMINAL, LOGS & FILES */}
        {tab === 'dev' && (
          <>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">Device Shell</span>
                <div className="flex gap-1">
                  {['uname -a', 'foldctl status', isApple ? 'sw_vers' : profile.family === 'harmonyos' ? 'param get' : 'getprop', 'ps'].map((q) => (
                    <button
                      key={q}
                      onClick={() => handleRunShell(q)}
                      className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 hover:bg-indigo-600 hover:text-white"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-36 overflow-y-auto rounded-lg bg-black/80 p-2 font-mono text-[11px] text-emerald-300 space-y-1.5">
                {shellHistory.length === 0 && <div className="text-slate-500">$ ready — click a preset or type a command</div>}
                {shellHistory.map((item, idx) => (
                  <div key={idx}>
                    <div className="text-sky-400">$ {item.cmd}</div>
                    {item.out && <pre className="whitespace-pre-wrap break-all text-emerald-200">{item.out}</pre>}
                    {item.err && <pre className="whitespace-pre-wrap break-all text-rose-400">{item.err}</pre>}
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleRunShell();
                }}
                className="flex gap-1.5"
              >
                <input
                  value={shellCmd}
                  onChange={(e) => setShellCmd(e.target.value)}
                  placeholder={t('shellPlaceholder')}
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-indigo-500"
                />
                <button className="rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500">
                  {t('runCmd')}
                </button>
              </form>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">{t('logs')} ({filteredLogs.length})</span>
                <div className="flex gap-1">
                  {(['ALL', 'INFO', 'WARN', 'ERROR', 'DEBUG'] as const).map((lv) => (
                    <button
                      key={lv}
                      onClick={() => setLogFilter(lv)}
                      className={`rounded px-1.5 py-0.5 text-[10px] ${
                        logFilter === lv ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {lv}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-36 overflow-y-auto rounded-lg bg-black/75 p-2 font-mono text-[10px] space-y-1">
                {filteredLogs.slice(-60).map((l) => (
                  <div key={l.id} className="leading-snug">
                    <span className="text-slate-500">{l.timestamp.slice(11, 19)}</span>{' '}
                    <span
                      className={
                        l.level === 'ERROR'
                          ? 'text-rose-400'
                          : l.level === 'WARN'
                            ? 'text-amber-300'
                            : l.level === 'DEBUG'
                              ? 'text-slate-400'
                              : 'text-sky-300'
                      }
                    >
                      [{l.level}]
                    </span>{' '}
                    <span className="text-purple-300">{l.tag}</span>: <span className="text-slate-200">{l.message}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <FolderOpen size={13} /> {t('files')}
              </div>
              <div className="flex gap-1.5">
                <input
                  value={newFilePath}
                  onChange={(e) => setNewFilePath(e.target.value)}
                  className="w-1/2 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px]"
                />
                <input
                  value={newFileContent}
                  onChange={(e) => setNewFileContent(e.target.value)}
                  className="flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px]"
                />
                <button
                  onClick={async () => {
                    await api.upsertFile(container.id, newFilePath, newFileContent);
                    flash(`Saved ${newFilePath}`);
                    onRefresh();
                  }}
                  className="rounded bg-slate-700 px-2 py-1 text-[11px] hover:bg-indigo-600"
                >
                  Write
                </button>
              </div>
              <div className="max-h-28 overflow-y-auto font-mono text-[10px] space-y-1 text-slate-300">
                {container.files.map((f) => (
                  <div key={f.path} className="flex justify-between rounded bg-slate-950/60 px-2 py-1">
                    <span className="truncate">{f.path}</span>
                    <span className="text-slate-500">{f.kind === 'dir' ? 'dir' : `${f.size}B`}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
