import React, { useEffect, useState } from 'react';
import {
  Cpu,
  FileCode2,
  Layers,
  MapPin,
  Package,
  Save,
  Settings2,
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
  onRefresh: () => void;
  onUpdateHardware: (id: string, patch: Record<string, unknown>) => Promise<void>;
  onUpdateRuntime: (id: string, patch: Record<string, unknown>) => Promise<void>;
  onDelete: (id: string) => void;
}

type TabKey = 'engine' | 'hardware' | 'shell' | 'apps';

const GPS_PRESETS = [
  { label: 'Beijing', lat: 39.9042, lng: 116.4074 },
  { label: 'Shenzhen', lat: 22.5431, lng: 114.0579 },
  { label: 'Cupertino', lat: 37.3346, lng: -122.009 },
  { label: 'Tokyo', lat: 35.6762, lng: 139.6503 },
];

export const InspectorPanel: React.FC<Props> = ({
  container,
  profile,
  familyMeta,
  host,
  logs,
  onRefresh,
  onUpdateHardware,
  onUpdateRuntime,
  onDelete,
}) => {
  const [tab, setTab] = useState<TabKey>('engine');
  const [launchPlan, setLaunchPlan] = useState<BackendLaunchPlan | null>(container.launchPlan ?? null);
  const [rt, setRt] = useState({
    backend: container.runtime.backend,
    systemImageId: container.runtime.systemImageId ?? '',
    customSystemImgPath: container.runtime.customSystemImgPath ?? '',
    qemuBinary: container.runtime.qemuBinary ?? '',
    qemuMachine: container.runtime.qemuMachine ?? '',
    firmwarePath: container.runtime.firmwarePath ?? '',
    kernelPath: container.runtime.kernelPath ?? '',
    dtbPath: container.runtime.dtbPath ?? '',
    initrdPath: container.runtime.initrdPath ?? '',
    extraQemuArgs: container.runtime.extraQemuArgs ?? '',
    dockerImage: container.runtime.dockerImage ?? 'redroid/redroid:15.0.0-latest',
    adbSerial: container.runtime.adbSerial ?? '',
    remoteDarwinHost: container.runtime.remoteDarwinHost ?? '',
    remoteDarwinUser: container.runtime.remoteDarwinUser ?? 'mac',
    remoteDarwinUdid: container.runtime.remoteDarwinUdid ?? 'booted',
    remoteVncHost: container.runtime.remoteVncHost ?? '',
    remoteVncPort: container.runtime.remoteVncPort ? String(container.runtime.remoteVncPort) : '',
    memoryMb: String(container.runtime.memoryMb ?? 4096),
    cpuCores: String(container.runtime.cpuCores ?? 4),
  });
  const [shellCmd, setShellCmd] = useState('');
  const [shellHistory, setShellHistory] = useState<Array<{ cmd: string; out: string; err: string }>>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [installOutput, setInstallOutput] = useState<string | null>(null);

  useEffect(() => {
    setRt({
      backend: container.runtime.backend,
      systemImageId: container.runtime.systemImageId ?? '',
      customSystemImgPath: container.runtime.customSystemImgPath ?? '',
      qemuBinary: container.runtime.qemuBinary ?? '',
      qemuMachine: container.runtime.qemuMachine ?? '',
      firmwarePath: container.runtime.firmwarePath ?? '',
      kernelPath: container.runtime.kernelPath ?? '',
      dtbPath: container.runtime.dtbPath ?? '',
      initrdPath: container.runtime.initrdPath ?? '',
      extraQemuArgs: container.runtime.extraQemuArgs ?? '',
      dockerImage: container.runtime.dockerImage ?? 'redroid/redroid:15.0.0-latest',
      adbSerial: container.runtime.adbSerial ?? '',
      remoteDarwinHost: container.runtime.remoteDarwinHost ?? '',
      remoteDarwinUser: container.runtime.remoteDarwinUser ?? 'mac',
      remoteDarwinUdid: container.runtime.remoteDarwinUdid ?? 'booted',
      remoteVncHost: container.runtime.remoteVncHost ?? '',
      remoteVncPort: container.runtime.remoteVncPort ? String(container.runtime.remoteVncPort) : '',
      memoryMb: String(container.runtime.memoryMb ?? 4096),
      cpuCores: String(container.runtime.cpuCores ?? 4),
    });
    api.containerDetail(container.id).then((d) => setLaunchPlan(d.launchPlan)).catch(() => {});
  }, [container.id, container.runtime.backend, container.updatedAt]);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 3200);
  };

  const applyRuntime = async () => {
    await onUpdateRuntime(container.id, {
      backend: rt.backend,
      systemImageId: rt.systemImageId || undefined,
      customSystemImgPath: rt.customSystemImgPath || undefined,
      qemuBinary: rt.qemuBinary || undefined,
      qemuMachine: rt.qemuMachine || undefined,
      firmwarePath: rt.firmwarePath || undefined,
      kernelPath: rt.kernelPath || undefined,
      dtbPath: rt.dtbPath || undefined,
      initrdPath: rt.initrdPath || undefined,
      extraQemuArgs: rt.extraQemuArgs || undefined,
      dockerImage: rt.dockerImage || undefined,
      adbSerial: rt.adbSerial || undefined,
      remoteDarwinHost: rt.remoteDarwinHost || undefined,
      remoteDarwinUser: rt.remoteDarwinUser || undefined,
      remoteDarwinUdid: rt.remoteDarwinUdid || undefined,
      remoteVncHost: rt.remoteVncHost || undefined,
      remoteVncPort: rt.remoteVncPort ? Number(rt.remoteVncPort) : undefined,
      memoryMb: Number(rt.memoryMb) || 4096,
      cpuCores: Number(rt.cpuCores) || 4,
    });
    const d = await api.containerDetail(container.id);
    setLaunchPlan(d.launchPlan);
    flash('已更新真实引擎配置');
  };

  const runShell = async (override?: string) => {
    const cmd = (override ?? shellCmd).trim();
    if (!cmd) return;
    if (!override) setShellCmd('');
    try {
      const res = await api.shell(container.id, cmd);
      setShellHistory((prev) => [...prev.slice(-24), { cmd, out: res.stdout, err: res.stderr }]);
    } catch (err) {
      setShellHistory((prev) => [...prev.slice(-24), { cmd, out: '', err: String(err) }]);
    }
  };

  const handleInstallPkg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setInstallOutput('Installing package onto real OS...');
    try {
      const res = await api.installPackage(container.id, file);
      setInstallOutput(`Parsed: ${res.inspection.packageName} (${res.inspection.format})\nResult: ${res.install.output}`);
      onRefresh();
    } catch (err) {
      setInstallOutput(`Install failed: ${String(err)}`);
    } finally {
      e.target.value = '';
    }
  };

  const isFoldable = profile.formFactor === 'foldable-book' || profile.formFactor === 'trifold';
  const isApple = profile.family === 'ios' || profile.family === 'ios-fold';

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-800 bg-slate-950/90">
      <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-900/70 p-1 gap-1">
        {([
          { k: 'engine', label: '真实引擎', icon: <Cpu size={13} /> },
          { k: 'hardware', label: '折叠与硬件', icon: <Sliders size={13} /> },
          { k: 'shell', label: 'Shell与日志', icon: <Terminal size={13} /> },
          { k: 'apps', label: '真机安装', icon: <Package size={13} /> },
        ] as const).map((t) => (
          <button
            key={t.k}
            onClick={() => setTab(t.k)}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium transition ${
              tab === t.k ? 'bg-indigo-600/25 text-indigo-200 ring-1 ring-indigo-500/40' : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="border-b border-emerald-500/30 bg-emerald-500/15 px-3 py-1.5 text-xs text-emerald-200">
          {statusMsg}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {tab === 'engine' && (
          <>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 font-semibold text-white">
                <Settings2 size={14} /> 真实执行后端 (Backend)
              </div>
              <select
                value={rt.backend}
                onChange={(e) => setRt((p) => ({ ...p, backend: e.target.value as BackendId }))}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100"
              >
                {familyMeta.supportedBackends.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>

              {rt.backend === 'android-avd' && (
                <>
                  <div>
                    <label className="text-[10px] text-slate-400">Android SDK System Image</label>
                    <select
                      value={rt.systemImageId}
                      onChange={(e) => setRt((p) => ({ ...p, systemImageId: e.target.value }))}
                      className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px]"
                    >
                      {(host?.androidSdk.installedSystemImages.length
                        ? host.androidSdk.installedSystemImages
                        : ['system-images;android-35;google_apis;x86_64', 'system-images;android-34;default;x86_64']
                      ).map((img) => (
                        <option key={img} value={img}>{img}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400">可选 OEM GSI system.img (HyperOS / OriginOS / ColorOS)</label>
                    <input
                      value={rt.customSystemImgPath}
                      onChange={(e) => setRt((p) => ({ ...p, customSystemImgPath: e.target.value }))}
                      placeholder="D:\roms\hyperos-gsi-system.img"
                      className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px]"
                    />
                  </div>
                </>
              )}

              {rt.backend === 'qemu-system' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400">QEMU 二进制 (可选 qemu-t8030)</label>
                      <input
                        value={rt.qemuBinary}
                        onChange={(e) => setRt((p) => ({ ...p, qemuBinary: e.target.value }))}
                        placeholder="自动探测 qemu-system-*"
                        className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">Machine (virt / q35 / t8030)</label>
                      <input
                        value={rt.qemuMachine}
                        onChange={(e) => setRt((p) => ({ ...p, qemuMachine: e.target.value }))}
                        placeholder="virt"
                        className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-[11px]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400">磁盘/系统镜像路径 (.img / .qcow2)</label>
                    <input
                      value={rt.firmwarePath}
                      onChange={(e) => setRt((p) => ({ ...p, firmwarePath: e.target.value }))}
                      placeholder="D:\images\openharmony-arm64.img 或 rootfs.img"
                      className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400">内核路径 (Image / kernelcache)</label>
                    <input
                      value={rt.kernelPath}
                      onChange={(e) => setRt((p) => ({ ...p, kernelPath: e.target.value }))}
                      placeholder="可选：Linux Image 或解密后的 XNU kernelcache"
                      className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400">DeviceTree (.dtb)</label>
                      <input
                        value={rt.dtbPath}
                        onChange={(e) => setRt((p) => ({ ...p, dtbPath: e.target.value }))}
                        className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">Ramdisk / initrd</label>
                      <input
                        value={rt.initrdPath}
                        onChange={(e) => setRt((p) => ({ ...p, initrdPath: e.target.value }))}
                        className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-[11px]"
                      />
                    </div>
                  </div>
                </>
              )}

              {rt.backend === 'docker-redroid' && (
                <div>
                  <label className="text-[10px] text-slate-400">Redroid Docker 镜像</label>
                  <input
                    value={rt.dockerImage}
                    onChange={(e) => setRt((p) => ({ ...p, dockerImage: e.target.value }))}
                    className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px]"
                  />
                </div>
              )}

              {rt.backend === 'msh-native' && (
                <div>
                  <label className="text-[10px] text-slate-400">已解包的 HarmonyOS root/ 目录</label>
                  <input
                    value={rt.firmwarePath}
                    onChange={(e) => setRt((p) => ({ ...p, firmwarePath: e.target.value }))}
                    placeholder="/var/lib/omnimony/harmonyos/root"
                    className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px]"
                  />
                </div>
              )}

              {rt.backend === 'adb-bridge' && (
                <div>
                  <label className="text-[10px] text-slate-400">ADB 设备序列号或无线 IP:端口</label>
                  <input
                    value={rt.adbSerial}
                    onChange={(e) => setRt((p) => ({ ...p, adbSerial: e.target.value }))}
                    placeholder={host?.adbDevices[0]?.serial || '192.168.1.50:5555'}
                    className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px]"
                  />
                </div>
              )}

              {rt.backend === 'darwin-simctl' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400">远程 macOS IP/主机</label>
                      <input
                        value={rt.remoteDarwinHost}
                        onChange={(e) => setRt((p) => ({ ...p, remoteDarwinHost: e.target.value }))}
                        placeholder="192.168.1.20"
                        className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">SSH 用户名</label>
                      <input
                        value={rt.remoteDarwinUser}
                        onChange={(e) => setRt((p) => ({ ...p, remoteDarwinUser: e.target.value }))}
                        className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-[11px]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400">Simulator UDID (默认 booted)</label>
                    <input
                      value={rt.remoteDarwinUdid}
                      onChange={(e) => setRt((p) => ({ ...p, remoteDarwinUdid: e.target.value }))}
                      className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px]"
                    />
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400">内存 (MB)</label>
                  <input
                    value={rt.memoryMb}
                    onChange={(e) => setRt((p) => ({ ...p, memoryMb: e.target.value }))}
                    className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400">CPU 核数</label>
                  <input
                    value={rt.cpuCores}
                    onChange={(e) => setRt((p) => ({ ...p, cpuCores: e.target.value }))}
                    className="mt-0.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-[11px]"
                  />
                </div>
              </div>

              <button
                onClick={applyRuntime}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2 font-medium text-white hover:bg-indigo-500"
              >
                <Save size={13} /> 保存引擎配置
              </button>
            </div>

            {launchPlan && (
              <div className="rounded-xl border border-slate-800 bg-black/70 p-3 font-mono text-[10px] space-y-1.5">
                <div className="text-indigo-300">实际执行命令</div>
                <div className="break-all text-emerald-300">
                  {launchPlan.executable} {launchPlan.args.join(' ')}
                </div>
              </div>
            )}

            {isApple && (
              <a
                href={`/api/containers/${container.id}/darwin-profile`}
                className="flex items-center justify-center gap-2 rounded-xl border border-purple-500/40 bg-purple-500/15 px-3 py-2.5 text-center font-medium text-purple-200 hover:bg-purple-500/25"
              >
                <FileCode2 size={15} /> 导出 Apple Xcode 折叠屏配置 (.plist)
              </a>
            )}

            <button
              onClick={() => onDelete(container.id)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 py-2 text-rose-300 hover:bg-rose-500/20"
            >
              <Trash2 size={13} /> 删除此设备配置
            </button>
          </>
        )}

        {tab === 'hardware' && (
          <>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-3">
              <div className="flex items-center justify-between font-semibold text-white">
                <span className="flex items-center gap-1.5"><Layers size={14} /> 真实折叠铰链注入 (ADB Emu)</span>
                <span className="font-mono text-purple-300">{container.hardware.hingeAngle}°</span>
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
                    {[
                      { label: '0° 折叠外屏', a: 0 },
                      { label: '105° 悬停', a: 105 },
                      { label: '180° 展开', a: 180 },
                    ].map((p) => (
                      <button
                        key={p.a}
                        onClick={() => onUpdateHardware(container.id, { hingeAngle: p.a })}
                        className="rounded-lg border border-slate-700 bg-slate-800 py-1.5 text-[11px] hover:border-purple-400"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="text-[11px] text-slate-400">当前机型为直板形态；折叠屏机型启动后会实时注入 `emu sensor set hinge-angle0`。</div>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-3">
              <div>
                <div className="mb-1 flex justify-between">
                  <span>真实电池电量注入</span>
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
              <label className="flex items-center justify-between">
                <span>充电器状态 (AC Power)</span>
                <input
                  type="checkbox"
                  checked={container.hardware.charging}
                  onChange={(e) => onUpdateHardware(container.id, { charging: e.target.checked })}
                  className="accent-emerald-500"
                />
              </label>
              <div>
                <div className="mb-1 flex justify-between">
                  <span>系统亮度</span>
                  <span className="font-mono">{container.hardware.brightness}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={container.hardware.brightness}
                  onChange={(e) => onUpdateHardware(container.id, { brightness: Number(e.target.value) })}
                  className="w-full accent-indigo-500"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-white"><MapPin size={13} /> GPS 经纬度注入 (`emu geo fix`)</div>
              <div className="flex flex-wrap gap-1.5">
                {GPS_PRESETS.map((c) => (
                  <button
                    key={c.label}
                    onClick={() => onUpdateHardware(container.id, { gpsLabel: c.label, gpsLat: c.lat, gpsLng: c.lng })}
                    className={`rounded-lg px-2.5 py-1 text-[11px] ${
                      container.hardware.gpsLabel === c.label ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === 'shell' && (
          <>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">真实系统 Shell (ADB / simctl)</span>
                <div className="flex gap-1">
                  {['uname -a', 'getprop ro.build.version.release', 'wm size', 'pm list packages -3'].map((q) => (
                    <button
                      key={q}
                      onClick={() => runShell(q)}
                      className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] hover:bg-indigo-600"
                    >
                      {q.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-44 overflow-y-auto rounded-lg bg-black/85 p-2 font-mono text-[11px] space-y-1.5">
                {shellHistory.length === 0 && (
                  <div className="text-slate-500">启动真实设备后，此处命令会直接执行在真实的 Guest OS 内核/Shell 中。</div>
                )}
                {shellHistory.map((h, i) => (
                  <div key={i}>
                    <div className="text-sky-400">$ {h.cmd}</div>
                    {h.out && <pre className="whitespace-pre-wrap break-all text-emerald-300">{h.out}</pre>}
                    {h.err && <pre className="whitespace-pre-wrap break-all text-rose-400">{h.err}</pre>}
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runShell();
                }}
                className="flex gap-1.5"
              >
                <input
                  value={shellCmd}
                  onChange={(e) => setShellCmd(e.target.value)}
                  placeholder="输入真实 adb shell / darwin 命令..."
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-indigo-500"
                />
                <button className="rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500">执行</button>
              </form>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2">
              <div className="font-semibold text-white">真实进程与 Logcat 实时日志 ({logs.length})</div>
              <div className="h-48 overflow-y-auto rounded-lg bg-black/85 p-2 font-mono text-[10px] space-y-1">
                {logs.slice(-80).map((l) => (
                  <div key={l.id} className="break-all">
                    <span className="text-slate-500">{l.timestamp.slice(11, 19)}</span>{' '}
                    <span className={l.level === 'ERROR' ? 'text-rose-400' : l.level === 'WARN' ? 'text-amber-300' : 'text-sky-300'}>
                      [{l.source}]
                    </span>{' '}
                    <span className="text-slate-200">{l.message}</span>
                  </div>
                ))}
                {logs.length === 0 && <div className="text-slate-500">暂无运行日志</div>}
              </div>
            </div>
          </>
        )}

        {tab === 'apps' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <div className="font-semibold text-white">向真实运行中的系统安装应用包</div>
            <p className="text-[11px] text-slate-400">
              上传 `.apk` / `.hap` / `.ipa` 后会先进行真实二进制解析，再调用真实 `adb install -r` 或 `xcrun simctl install` 写入正在运行的操作系统。
            </p>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-700 bg-slate-950 p-6 text-center hover:border-indigo-500">
              <Upload size={20} className="text-indigo-400" />
              <span className="text-xs text-slate-300">点击选择 .apk / .hap / .ipa 安装到真机/虚拟机</span>
              <input type="file" accept=".apk,.hap,.hsp,.ipa" onChange={handleInstallPkg} className="hidden" />
            </label>
            {installOutput && (
              <pre className="whitespace-pre-wrap break-all rounded-lg bg-black/80 p-3 font-mono text-[11px] text-emerald-300">
                {installOutput}
              </pre>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
