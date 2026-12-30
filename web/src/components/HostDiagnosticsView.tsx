import React from 'react';
import {
  CheckCircle2,
  Container,
  Cpu,
  Download,
  HardDrive,
  Loader2,
  Monitor,
  RefreshCw,
  Server,
  Smartphone,
  XCircle,
} from 'lucide-react';
import type { HostCapabilities, HuaweiFirmwareOffer, ProvisionJob } from '../types';

interface Props {
  host: HostCapabilities | null;
  jobs: ProvisionJob[];
  huaweiOffers: HuaweiFirmwareOffer[];
  onRefreshHost: () => void;
  onProvisionAndroid: (packages?: string[]) => void;
  onDownloadHuawei: (offerId: string) => void;
  onPullRedroid: () => void;
  onBridgeAdb: (serial: string, model?: string) => void;
}

export const HostDiagnosticsView: React.FC<Props> = ({
  host,
  jobs,
  huaweiOffers,
  onRefreshHost,
  onProvisionAndroid,
  onDownloadHuawei,
  onPullRedroid,
  onBridgeAdb,
}) => {
  if (!host) {
    return <div className="p-8 text-sm text-slate-400">正在探测宿主机虚拟化与引擎环境...</div>;
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-white">真实运行引擎与系统镜像中心</h1>
            <p className="mt-1 text-xs text-slate-400">
              {host.hostname} · {host.platform} ({host.release}) · {host.arch} {host.isDocker ? '· Docker' : ''}
            </p>
          </div>
          <button
            onClick={onRefreshHost}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <RefreshCw size={14} /> 重新探测
          </button>
        </div>

        {/* Host Hardware & Hypervisor Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center gap-2 text-xs text-slate-400"><Monitor size={14} /> 宿主机</div>
            <div className="mt-2 text-base font-bold text-white uppercase">{host.platform} / {host.arch}</div>
            <div className="mt-1 text-[11px] text-slate-400">{host.cpuCores} 线程 · {host.totalMemoryGb} GB RAM</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center gap-2 text-xs text-slate-400"><Server size={14} /> 硬件虚拟化</div>
            <div className="mt-2 text-xs font-mono space-y-0.5">
              <div className={host.virtualization.hypervisorPresent ? 'text-emerald-300' : 'text-amber-300'}>
                WHPX/KVM: {host.virtualization.hypervisorPresent ? '已开启' : '未检测到'}
              </div>
              <div className="text-slate-400">
                Docker: {host.virtualization.dockerDaemonRunning ? '运行中' : '未启动'} · ARM64 msh: {host.virtualization.arm64NativeMsh ? '支持' : '否'}
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center gap-2 text-xs text-slate-400"><Cpu size={14} /> Android SDK</div>
            <div className="mt-2 text-xs font-mono space-y-0.5">
              <div className={host.androidSdk.sdkRoot ? 'text-emerald-300' : 'text-rose-300'}>
                SDK: {host.androidSdk.sdkRoot ? '已就绪' : '未安装'}
              </div>
              <div className="text-slate-400">
                Emulator: {host.androidSdk.emulatorPath ? '已安装' : '未安装'} · 镜像: {host.androidSdk.installedSystemImages.length}
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center gap-2 text-xs text-slate-400"><HardDrive size={14} /> 已连接真机 (ADB)</div>
            <div className="mt-2 text-base font-bold text-white">{host.adbDevices.length} 台设备</div>
            <div className="mt-1 text-[11px] text-slate-400">支持 USB / 无线 ADB 实时投屏控制</div>
          </div>
        </div>

        {/* One-Click Real OS Engine Provisioning */}
        <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Download size={16} className="text-indigo-400" /> 一键部署真实手机操作系统与运行引擎
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
            <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
              <div>
                <div className="font-semibold text-emerald-300">1. 真实 Android 15 模拟器 (Windows WHPX / Linux KVM)</div>
                <p className="mt-1 text-[11px] text-slate-400">
                  自动通过 sdkmanager 下载 Google 官方 Android Emulator 与 Android 15 (x86_64) 系统镜像，支持直板机、折叠屏真实铰链及替换 Xiaomi/vivo/OPPO GSI system.img。
                </p>
              </div>
              <button
                disabled={!host.androidSdk.sdkmanagerPath}
                onClick={() => onProvisionAndroid(['emulator', 'system-images;android-35;google_apis;x86_64'])}
                className="rounded-lg bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                {host.androidSdk.emulatorPath && host.androidSdk.installedSystemImages.length > 0
                  ? '补充/更新 Android 15 镜像'
                  : '一键下载安装 Android 15 引擎'}
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
              <div>
                <div className="font-semibold text-blue-300">2. 华为官方 HarmonyOS 7 固件包 (Droidmony CDN)</div>
                <p className="mt-1 text-[11px] text-slate-400">
                  直接从华为官方服务器 (update.dbankcdn.com) 下载完整 HarmonyOS 7 OTA 包（与上游 Droidmony 相同来源）。
                </p>
              </div>
              <div className="space-y-1.5">
                {huaweiOffers.map((o) => (
                  <button
                    key={o.id}
                    onClick={() => onDownloadHuawei(o.id)}
                    className="flex w-full items-center justify-between rounded-lg bg-blue-600/25 border border-blue-500/40 px-3 py-1.5 text-[11px] text-blue-100 hover:bg-blue-600/40"
                  >
                    <span className="truncate">{o.name}</span>
                    <span className="font-mono shrink-0 ml-2">{(o.sizeBytes / 1e9).toFixed(1)} GB</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-950/80 p-4 space-y-3">
              <div>
                <div className="font-semibold text-sky-300">3. Docker 真实 Android 容器 (Redroid 15)</div>
                <p className="mt-1 text-[11px] text-slate-400">
                  拉取 redroid/redroid:15.0.0-latest 在 Docker/WSL2 中直接运行真实 Android 15 容器并通过 ADB 实时串流到 Web 界面。
                </p>
              </div>
              <button
                disabled={!host.virtualization.dockerDaemonRunning}
                onClick={onPullRedroid}
                className="rounded-lg bg-sky-600 py-2 font-semibold text-white hover:bg-sky-500 disabled:opacity-40"
              >
                {host.virtualization.dockerDaemonRunning ? '拉取 Redroid 15 镜像' : '请先启动 Docker Desktop'}
              </button>
            </div>
          </div>

          {/* Active & Recent Provisioning Jobs */}
          {jobs.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="text-xs font-semibold text-slate-300">实时下载 / 安装任务 ({jobs.length})</div>
              {jobs.map((j) => (
                <div key={j.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-white flex items-center gap-1.5">
                      {j.status === 'running' ? <Loader2 size={13} className="animate-spin text-indigo-400" /> : j.status === 'completed' ? <CheckCircle2 size={13} className="text-emerald-400" /> : <XCircle size={13} className="text-rose-400" />}
                      {j.label}
                    </span>
                    <span className="font-mono text-indigo-300">{j.progress}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div className="h-full bg-indigo-500 transition-all" style={{ width: `${j.progress}%` }} />
                  </div>
                  <div className="font-mono text-[10px] text-slate-400 truncate">{j.message}</div>
                  {j.logs && j.logs.length > 0 && (
                    <div className="max-h-28 overflow-y-auto rounded-lg bg-black/75 p-2 font-mono text-[10px] text-slate-300 space-y-0.5">
                      {j.logs.slice(-15).map((line, idx) => (
                        <div key={idx} className="break-all">{line}</div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Detected Binaries */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="mb-3 text-sm font-semibold text-white">宿主机底层工具探测</h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {Object.values(host.tools).map((tool) => (
              <div key={tool.name} className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                {tool.available ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" /> : <XCircle size={16} className="mt-0.5 shrink-0 text-slate-600" />}
                <div className="min-w-0">
                  <div className="font-mono text-xs font-semibold text-slate-200">{tool.name}</div>
                  <div className="truncate text-[10px] text-slate-400">{tool.version || (tool.available ? tool.path : '未安装')}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live Connected ADB Devices */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
            <Smartphone size={15} className="text-emerald-400" /> 已连接真机 / 模拟器 ADB 设备 ({host.adbDevices.length})
          </div>
          {host.adbDevices.length === 0 ? (
            <p className="text-xs text-slate-400">
              当前未检测到已连接的 USB/无线 ADB 设备。插入开启 USB 调试的手机（或启动本地 Android 模拟器/Redroid）后点击重新探测即可一键桥接真实画面与触控。
            </p>
          ) : (
            <div className="space-y-2">
              {host.adbDevices.map((dev) => (
                <div key={dev.serial} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs">
                  <div>
                    <div className="font-mono font-semibold text-white">{dev.serial} ({dev.state})</div>
                    <div className="text-slate-400">{dev.model || dev.product || 'Android Device'}</div>
                  </div>
                  <button
                    onClick={() => onBridgeAdb(dev.serial, dev.model)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-500"
                  >
                    <Container size={13} /> 一键桥接真机画面
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
