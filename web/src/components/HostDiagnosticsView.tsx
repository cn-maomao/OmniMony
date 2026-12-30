import React from 'react';
import { CheckCircle2, Container, Cpu, HardDrive, Monitor, RefreshCw, Server, Smartphone, XCircle } from 'lucide-react';
import type { HostCapabilities } from '../types';

interface Props {
  host: HostCapabilities | null;
  t: (key: string) => string;
  onRefreshHost: () => void;
  onBridgeAdb: (serial: string, model?: string) => void;
}

export const HostDiagnosticsView: React.FC<Props> = ({ host, t, onRefreshHost, onBridgeAdb }) => {
  if (!host) {
    return <div className="p-8 text-sm text-slate-400">Probing host capabilities...</div>;
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-white">{t('hostTitle')}</h1>
            <p className="mt-1 text-xs text-slate-400">
              {host.hostname} · {host.platform} ({host.release}) · {host.arch} {host.isDocker ? '· Docker Container' : ''}
            </p>
          </div>
          <button
            onClick={onRefreshHost}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <RefreshCw size={14} /> {t('refreshHost')}
          </button>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center gap-2 text-xs text-slate-400"><Monitor size={14} /> Platform</div>
            <div className="mt-2 text-base font-bold text-white uppercase">{host.platform} / {host.arch}</div>
            <div className="mt-1 text-[11px] text-slate-400">{host.isDocker ? 'Docker Web Runtime' : 'Native Host'}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center gap-2 text-xs text-slate-400"><Cpu size={14} /> Compute</div>
            <div className="mt-2 text-base font-bold text-white">{host.cpuCores} Threads</div>
            <div className="mt-1 truncate text-[11px] text-slate-400">{host.cpuModel}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center gap-2 text-xs text-slate-400"><HardDrive size={14} /> Memory</div>
            <div className="mt-2 text-base font-bold text-white">{host.totalMemoryGb} GB RAM</div>
            <div className="mt-1 text-[11px] text-slate-400">{host.freeMemoryGb} GB available</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-center gap-2 text-xs text-slate-400"><Server size={14} /> Virtualization</div>
            <div className="mt-2 text-xs font-mono text-emerald-300 space-y-0.5">
              <div>KVM: {host.virtualization.kvmAvailable ? 'READY' : 'N/A'} · WHPX: {host.virtualization.whpxLikely ? 'HOST' : 'N/A'}</div>
              <div>WSL2: {host.virtualization.wslAvailable ? 'YES' : 'NO'} · ARM64 msh: {host.virtualization.arm64NativeMsh ? 'YES' : 'NO'}</div>
            </div>
          </div>
        </div>

        {/* Detected Tooling Matrix */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="mb-3 text-sm font-semibold text-white">Runtime Backends &amp; CLI Tools</h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {Object.values(host.tools).map((tool) => (
              <div key={tool.name} className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                {tool.available ? (
                  <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" />
                ) : (
                  <XCircle size={16} className="mt-0.5 shrink-0 text-slate-600" />
                )}
                <div className="min-w-0">
                  <div className="font-mono text-xs font-semibold text-slate-200">{tool.name}</div>
                  <div className="truncate text-[10px] text-slate-400">{tool.version || (tool.available ? tool.path : 'Not installed')}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live Connected ADB Devices */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
            <Smartphone size={15} className="text-emerald-400" /> Connected ADB Android / Droidmony Devices ({host.adbDevices.length})
          </div>
          {host.adbDevices.length === 0 ? (
            <p className="text-xs text-slate-400">
              No USB/Wi-Fi ADB devices currently attached. Connect an Android phone running USB debugging (or OmniMony APK) and click Re-probe to stream its screen directly into OmniMony Studio.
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
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-500"
                  >
                    {t('bridgeAdb')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Multi-Platform Deployment Quick Reference */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Container size={15} className="text-sky-400" /> Multi-Platform Deployment Quickstart
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs font-mono">
            <div className="rounded-xl bg-slate-950 p-3 border border-slate-800">
              <div className="text-sky-300 font-sans font-semibold mb-1">Docker Web UI (amd64 / arm64)</div>
              <div className="text-slate-300">docker compose up -d --build</div>
              <div className="text-slate-500 mt-1"># Open http://localhost:8787</div>
            </div>
            <div className="rounded-xl bg-slate-950 p-3 border border-slate-800">
              <div className="text-emerald-300 font-sans font-semibold mb-1">Windows &amp; Linux Desktop App</div>
              <div className="text-slate-300">npm run build &amp;&amp; npm run desktop:dev</div>
              <div className="text-slate-500 mt-1"># Or start-windows.bat / ./start-linux.sh</div>
            </div>
            <div className="rounded-xl bg-slate-950 p-3 border border-slate-800">
              <div className="text-amber-300 font-sans font-semibold mb-1">Android Phone (Droidmony msh APK)</div>
              <div className="text-slate-300">sh build.sh all</div>
              <div className="text-slate-500 mt-1"># Native ARM64 HarmonyOS runtime without VM/root</div>
            </div>
            <div className="rounded-xl bg-slate-950 p-3 border border-slate-800">
              <div className="text-purple-300 font-sans font-semibold mb-1">Apple iOS / iPhone Fold Bridge</div>
              <div className="text-slate-300">Backend: darwin-bridge (macOS simctl)</div>
              <div className="text-slate-500 mt-1"># Export custom .simdevicetype.plist from Fold tab</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
