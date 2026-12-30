import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Cpu,
  Download,
  Grid2x2,
  Layers,
  Package,
  Plus,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { api } from './api';
import { CreateContainerModal } from './components/CreateContainerModal';
import { DeviceViewport } from './components/DeviceViewport';
import { HostDiagnosticsView } from './components/HostDiagnosticsView';
import { InspectorPanel } from './components/InspectorPanel';
import { PackageStudioView } from './components/PackageStudioView';
import { useT } from './i18n';
import type {
  BackendId,
  ContainerRecord,
  HostCapabilities,
  HuaweiFirmwareOffer,
  LogEntry,
  OsFamilyMeta,
  ProvisionJob,
  SystemProfile,
} from './types';

type ActiveView = 'workspace' | 'matrix' | 'provision' | 'packages';

export function App() {
  const t = useT('zh-CN');
  const [view, setView] = useState<ActiveView>('workspace');
  const [families, setFamilies] = useState<OsFamilyMeta[]>([]);
  const [profiles, setProfiles] = useState<SystemProfile[]>([]);
  const [huaweiOffers, setHuaweiOffers] = useState<HuaweiFirmwareOffer[]>([]);
  const [containers, setContainers] = useState<ContainerRecord[]>([]);
  const [jobs, setJobs] = useState<ProvisionJob[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [host, setHost] = useState<HostCapabilities | null>(null);
  const [logsByContainer, setLogsByContainer] = useState<Record<string, LogEntry[]>>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [wsOnline, setWsOnline] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const refreshContainers = useCallback(async () => {
    const res = await api.containers();
    setContainers(res.containers);
    setSelectedId((cur) => (cur && res.containers.some((c) => c.id === cur) ? cur : res.containers[0]?.id ?? null));
  }, []);

  const refreshHost = useCallback(async (force = false) => {
    const h = await api.host(force);
    setHost(h);
  }, []);

  useEffect(() => {
    api.catalog().then((c) => {
      setFamilies(c.families);
      setProfiles(c.profiles);
      setHuaweiOffers(c.huaweiOffers);
    });
    api.provisionJobs().then((r) => setJobs(r.jobs)).catch(() => {});
    refreshContainers();
    refreshHost(false);
  }, [refreshContainers, refreshHost]);

  useEffect(() => {
    let closed = false;
    let ws: WebSocket | null = null;
    let retry: number | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      ws.onopen = () => setWsOnline(true);
      ws.onclose = () => {
        setWsOnline(false);
        if (!closed) retry = window.setTimeout(connect, 2500);
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'container:changed' && msg.container) {
            setContainers((prev) => {
              const idx = prev.findIndex((c) => c.id === msg.container.id);
              if (idx < 0) return [...prev, msg.container];
              const next = [...prev];
              next[idx] = { ...next[idx], ...msg.container };
              return next;
            });
          } else if (msg.type === 'container:deleted' && msg.id) {
            setContainers((prev) => prev.filter((c) => c.id !== msg.id));
          } else if (msg.type === 'log' && msg.containerId && msg.entry) {
            setLogsByContainer((prev) => ({
              ...prev,
              [msg.containerId]: [...(prev[msg.containerId] ?? []).slice(-220), msg.entry],
            }));
          } else if (msg.type === 'job:changed' && msg.job) {
            setJobs((prev) => {
              const idx = prev.findIndex((j) => j.id === msg.job.id);
              if (idx < 0) return [msg.job, ...prev];
              const next = [...prev];
              next[idx] = msg.job;
              return next;
            });
            if (msg.job.status === 'completed') {
              refreshHost(true);
              refreshContainers();
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };
    };
    connect();
    return () => {
      closed = true;
      if (retry) window.clearTimeout(retry);
      ws?.close();
    };
  }, [refreshContainers, refreshHost]);

  useEffect(() => {
    if (!selectedId) return;
    api.logs(selectedId).then((r) => {
      setLogsByContainer((prev) => ({ ...prev, [selectedId]: r.logs }));
    }).catch(() => {});
  }, [selectedId]);

  const familyMap = useMemo(() => new Map(families.map((f) => [f.id, f])), [families]);
  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const selectedContainer = useMemo(
    () => containers.find((c) => c.id === selectedId) ?? containers[0] ?? null,
    [containers, selectedId]
  );

  const runningCount = containers.filter((c) => c.stage === 'running').length;

  const handleStart = async (id: string) => {
    try {
      await api.start(id);
      await refreshContainers();
    } catch (err) {
      showToast(String(err));
      await refreshContainers();
    }
  };

  const handleStop = async (id: string) => {
    await api.stop(id);
    await refreshContainers();
  };

  const handleProvisionAndroid = async (packages?: string[]) => {
    try {
      await api.provisionAndroidSdk(packages);
      setView('provision');
      showToast('已开始后台下载安装真实 Android Emulator 与 Android 15 系统镜像');
    } catch (err) {
      showToast(String(err));
    }
  };

  const handleDownloadHuawei = async (offerId: string) => {
    try {
      const res = await api.provisionHuaweiFirmware(offerId);
      setView('provision');
      showToast(`已开始从华为官方 CDN 下载固件至 ${res.destPath}`);
    } catch (err) {
      showToast(String(err));
    }
  };

  const handlePullRedroid = async () => {
    try {
      await api.provisionDockerRedroid('redroid/redroid:15.0.0-latest');
      setView('provision');
      showToast('已开始拉取 redroid/redroid:15.0.0-latest 真实安卓容器镜像');
    } catch (err) {
      showToast(String(err));
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <header className="flex h-13 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950 px-4">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-emerald-500 text-white shadow-lg">
            <Layers size={17} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-white">OmniMony</span>
              <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                REAL OS ONLY · v2.0
              </span>
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ${wsOnline ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>
                <Wifi size={10} /> {wsOnline ? 'LIVE' : 'CONNECTING'}
              </span>
            </div>
            <div className="text-[11px] text-slate-400">真实手机系统虚拟化与多端部署工作台（无演示假界面）</div>
          </div>
        </div>

        <nav className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/70 p-1 text-xs">
          {([
            { id: 'workspace', label: '真实设备视口', icon: <Smartphone size={14} /> },
            { id: 'matrix', label: '多机矩阵', icon: <Grid2x2 size={14} /> },
            { id: 'provision', label: '引擎与镜像中心', icon: <Download size={14} /> },
            { id: 'packages', label: '包与固件解析', icon: <Package size={14} /> },
          ] as const).map((item) => (
            <button
              key={item.id}
              onClick={() => setView(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
                view === item.id ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
              }`}
            >
              {item.icon} {item.label}
              {item.id === 'provision' && jobs.some((j) => j.status === 'running') && (
                <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
              )}
            </button>
          ))}
        </nav>

        <button
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
        >
          <Plus size={14} /> 新建真实设备
        </button>
      </header>

      {toast && (
        <div className="border-b border-amber-500/30 bg-amber-500/15 px-4 py-2 text-xs text-amber-100">
          {toast}
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar */}
        <aside className="flex w-64 shrink-0 flex-col border-r border-slate-800 bg-slate-950/90">
          <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5 text-xs">
            <span className="font-semibold text-slate-400">设备实例 ({containers.length})</span>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
              {runningCount} 运行中
            </span>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {containers.map((c) => {
              const fm = familyMap.get(c.family);
              const active = selectedContainer?.id === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => {
                    setSelectedId(c.id);
                    if (view !== 'workspace' && view !== 'matrix') setView('workspace');
                  }}
                  className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
                    active ? 'border-indigo-500/60 bg-indigo-500/15' : 'border-slate-800/80 bg-slate-900/40 hover:border-slate-700'
                  }`}
                >
                  <div
                    className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white text-[10px] font-bold"
                    style={{ backgroundColor: fm?.accentColor ?? '#4f46e5' }}
                  >
                    {fm?.vendor.slice(0, 2).toUpperCase() ?? 'OS'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-semibold text-white">{c.name}</span>
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          c.stage === 'running'
                            ? 'bg-emerald-400'
                            : c.stage === 'booting'
                              ? 'animate-pulse bg-amber-400'
                              : c.stage === 'error'
                                ? 'bg-rose-500'
                                : 'bg-slate-600'
                        }`}
                      />
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                      {c.runtime.backend} · {c.launchPlan?.readyToBoot ? 'ready' : 'setup'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="border-t border-slate-800 p-2.5 text-[10px] text-slate-500 flex items-center gap-1.5">
            <Cpu size={12} />
            <span className="truncate">
              {host ? `${host.platform}/${host.arch} · WHPX/KVM=${host.virtualization.hypervisorPresent ? 'ON' : 'OFF'}` : 'Probing...'}
            </span>
          </div>
        </aside>

        <main className="flex flex-1 overflow-hidden">
          {view === 'workspace' && selectedContainer && (
            <>
              <section className="flex flex-1 flex-col items-center justify-center overflow-auto bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.08),_transparent_60%)] p-6">
                {profileMap.get(selectedContainer.profileId) && familyMap.get(selectedContainer.family) && (
                  <DeviceViewport
                    container={selectedContainer}
                    profile={profileMap.get(selectedContainer.profileId)!}
                    familyMeta={familyMap.get(selectedContainer.family)!}
                    launchPlan={selectedContainer.launchPlan}
                    host={host}
                    logs={logsByContainer[selectedContainer.id] ?? []}
                    onStart={handleStart}
                    onStop={handleStop}
                    onInput={(id, ev) => api.sendInput(id, ev).catch((e) => showToast(String(e)))}
                    onUpdateHardware={async (id, patch) => {
                      const res = await api.updateHardware(id, patch);
                      if (res.hardwareApply?.note) showToast(res.hardwareApply.note);
                      refreshContainers();
                    }}
                    onQuickProvisionAndroid={() => handleProvisionAndroid()}
                    onQuickDownloadHuawei={handleDownloadHuawei}
                    onQuickPullRedroid={handlePullRedroid}
                  />
                )}
              </section>

              <div className="w-[380px] shrink-0 overflow-hidden">
                {profileMap.get(selectedContainer.profileId) && familyMap.get(selectedContainer.family) && (
                  <InspectorPanel
                    container={selectedContainer}
                    profile={profileMap.get(selectedContainer.profileId)!}
                    familyMeta={familyMap.get(selectedContainer.family)!}
                    host={host}
                    logs={logsByContainer[selectedContainer.id] ?? []}
                    onRefresh={refreshContainers}
                    onUpdateHardware={async (id, patch) => {
                      const res = await api.updateHardware(id, patch);
                      if (res.hardwareApply?.note) showToast(res.hardwareApply.note);
                      refreshContainers();
                    }}
                    onUpdateRuntime={async (id, patch) => {
                      await api.updateRuntime(id, patch);
                      refreshContainers();
                    }}
                    onDelete={async (id) => {
                      await api.deleteContainer(id);
                      refreshContainers();
                    }}
                  />
                )}
              </div>
            </>
          )}

          {view === 'matrix' && (
            <div className="flex flex-1 flex-wrap items-start justify-center gap-6 overflow-y-auto p-6">
              {containers.map((c) => {
                const prof = profileMap.get(c.profileId);
                const fm = familyMap.get(c.family);
                if (!prof || !fm) return null;
                return (
                  <div key={c.id} onClick={() => setSelectedId(c.id)} className="rounded-3xl border border-slate-800 bg-slate-900/30 p-4">
                    <DeviceViewport
                      compact
                      container={c}
                      profile={prof}
                      familyMeta={fm}
                      launchPlan={c.launchPlan}
                      host={host}
                      logs={logsByContainer[c.id] ?? []}
                      onStart={handleStart}
                      onStop={handleStop}
                      onInput={(id, ev) => api.sendInput(id, ev).catch((e) => showToast(String(e)))}
                      onUpdateHardware={async (id, patch) => {
                        await api.updateHardware(id, patch);
                        refreshContainers();
                      }}
                      onQuickProvisionAndroid={() => handleProvisionAndroid()}
                      onQuickDownloadHuawei={handleDownloadHuawei}
                      onQuickPullRedroid={handlePullRedroid}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {view === 'provision' && (
            <div className="flex-1 overflow-hidden">
              <HostDiagnosticsView
                host={host}
                jobs={jobs}
                huaweiOffers={huaweiOffers}
                onRefreshHost={() => refreshHost(true)}
                onProvisionAndroid={handleProvisionAndroid}
                onDownloadHuawei={handleDownloadHuawei}
                onPullRedroid={handlePullRedroid}
                onBridgeAdb={async (serial, model) => {
                  const res = await api.createContainer({
                    name: `ADB 真机 · ${model || serial}`,
                    profileId: 'google-pixel9-pro-aosp',
                    backend: 'adb-bridge',
                    adbSerial: serial,
                  });
                  await handleStart(res.container.id);
                  setSelectedId(res.container.id);
                  setView('workspace');
                  refreshContainers();
                }}
              />
            </div>
          )}

          {view === 'packages' && (
            <div className="flex-1 overflow-hidden">
              <PackageStudioView containers={containers} t={t} onRefresh={refreshContainers} />
            </div>
          )}
        </main>
      </div>

      <CreateContainerModal
        open={createOpen}
        families={families}
        profiles={profiles}
        onClose={() => setCreateOpen(false)}
        onCreate={async (payload) => {
          const res = await api.createContainer(payload);
          setSelectedId(res.container.id);
          setView('workspace');
          refreshContainers();
        }}
      />
    </div>
  );
}

export default App;
