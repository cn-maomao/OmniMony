import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cpu,
  Globe,
  Grid2x2,
  Home,
  Layers,
  Lock,
  Package,
  Plus,
  Radio,
  Smartphone,
  Upload,
  Volume2,
  Wifi,
} from 'lucide-react';
import { api } from './api';
import { CreateContainerModal } from './components/CreateContainerModal';
import { DeviceViewport } from './components/DeviceViewport';
import { HostDiagnosticsView } from './components/HostDiagnosticsView';
import { InspectorPanel } from './components/InspectorPanel';
import { PackageStudioView } from './components/PackageStudioView';
import { type Locale, useT } from './i18n';
import type {
  BackendId,
  ContainerRecord,
  HostCapabilities,
  LogEntry,
  OsFamilyMeta,
  SystemProfile,
} from './types';

type ActiveView = 'workspace' | 'matrix' | 'packages' | 'host';

export function App() {
  const [locale, setLocale] = useState<Locale>('zh-CN');
  const t = useT(locale);

  const [view, setView] = useState<ActiveView>('workspace');
  const [families, setFamilies] = useState<OsFamilyMeta[]>([]);
  const [profiles, setProfiles] = useState<SystemProfile[]>([]);
  const [containers, setContainers] = useState<ContainerRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [host, setHost] = useState<HostCapabilities | null>(null);
  const [logsByContainer, setLogsByContainer] = useState<Record<string, LogEntry[]>>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [syncBroadcast, setSyncBroadcast] = useState(false);
  const [wsOnline, setWsOnline] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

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
    });
    refreshContainers();
    refreshHost(false);
  }, [refreshContainers, refreshHost]);

  // Real-time WebSocket stream
  useEffect(() => {
    let closed = false;
    let ws: WebSocket | null = null;
    let retryTimer: number | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      ws.onopen = () => setWsOnline(true);
      ws.onclose = () => {
        setWsOnline(false);
        if (!closed) retryTimer = window.setTimeout(connect, 2500);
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
          } else if (msg.type === 'telemetry' && msg.containerId && msg.sample) {
            setContainers((prev) =>
              prev.map((c) =>
                c.id === msg.containerId
                  ? { ...c, telemetry: msg.sample, telemetryHistory: [...c.telemetryHistory.slice(-29), msg.sample] }
                  : c
              )
            );
          } else if (msg.type === 'log' && msg.containerId && msg.entry) {
            setLogsByContainer((prev) => ({
              ...prev,
              [msg.containerId]: [...(prev[msg.containerId] ?? []).slice(-180), msg.entry],
            }));
          }
        } catch {
          // Ignore malformed frame
        }
      };
    };
    connect();
    return () => {
      closed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      ws?.close();
    };
  }, []);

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

  const runningIds = useMemo(() => containers.filter((c) => c.stage === 'running').map((c) => c.id), [containers]);

  const handleInput = async (id: string, ev: Record<string, unknown>) => {
    if (syncBroadcast && runningIds.length > 1) {
      await api.syncInput(runningIds, ev);
      refreshContainers();
    } else {
      await api.sendInput(id, ev);
    }
  };

  const handleImportBundle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await api.importBundle(JSON.parse(text));
      setSelectedId(res.container.id);
      refreshContainers();
    } catch (err) {
      alert(`Import failed: ${String(err)}`);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* Top Studio Bar */}
      <header className="flex h-13 shrink-0 items-center justify-between border-b border-slate-800/90 bg-slate-950 px-4">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 text-white shadow-lg shadow-indigo-600/25">
            <Layers size={17} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-white">OmniMony Studio</span>
              <span className="rounded-md bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300">
                v1.0
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ${
                  wsOnline ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                <Wifi size={10} /> {wsOnline ? 'LIVE' : 'SYNC'}
              </span>
            </div>
            <div className="text-[11px] text-slate-400">{t('brandSubtitle')}</div>
          </div>
        </div>

        {/* Navigation Switcher */}
        <nav className="hidden md:flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/70 p-1 text-xs">
          {([
            { id: 'workspace', label: t('navWorkspace'), icon: <Smartphone size={14} /> },
            { id: 'matrix', label: t('navMatrix'), icon: <Grid2x2 size={14} /> },
            { id: 'packages', label: t('navPackages'), icon: <Package size={14} /> },
            { id: 'host', label: t('navHost'), icon: <Cpu size={14} /> },
          ] as const).map((item) => (
            <button
              key={item.id}
              onClick={() => setView(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
                view === item.id
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100'
              }`}
            >
              {item.icon} {item.label}
            </button>
          ))}
        </nav>

        {/* Right Global Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSyncBroadcast((v) => !v)}
            title={t('syncInputDesc')}
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              syncBroadcast
                ? 'border-purple-400/60 bg-purple-600/25 text-purple-200'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radio size={13} className={syncBroadcast ? 'animate-pulse text-purple-300' : ''} />
            {t('syncInput')}
          </button>

          <button
            onClick={() => importInputRef.current?.click()}
            className="hidden lg:inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            <Upload size={13} /> {t('importBundle')}
          </button>
          <input ref={importInputRef} type="file" accept=".json" onChange={handleImportBundle} className="hidden" />

          <button
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow shadow-indigo-600/25 hover:bg-indigo-500"
          >
            <Plus size={14} /> {t('newDevice')}
          </button>

          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-xs">
            <Globe size={12} className="text-slate-400" />
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              className="bg-transparent text-xs text-slate-200 outline-none"
            >
              <option value="zh-CN" className="bg-slate-900">中文</option>
              <option value="en-US" className="bg-slate-900">EN</option>
              <option value="ja-JP" className="bg-slate-900">日本語</option>
            </select>
          </div>
        </div>
      </header>

      {/* Main Workspace Area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar: Container Fleet */}
        <aside className="flex w-64 shrink-0 flex-col border-r border-slate-800/90 bg-slate-950/90">
          <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5 text-xs">
            <span className="font-semibold uppercase tracking-wider text-slate-400">
              {t('containers')} ({containers.length})
            </span>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
              {runningIds.length} {t('running')}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {containers.map((c) => {
              const fm = familyMap.get(c.family);
              const prof = profileMap.get(c.profileId);
              const active = selectedContainer?.id === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => {
                    setSelectedId(c.id);
                    if (view !== 'workspace' && view !== 'matrix') setView('workspace');
                  }}
                  className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
                    active
                      ? 'border-indigo-500/60 bg-indigo-500/15'
                      : 'border-slate-800/80 bg-slate-900/40 hover:border-slate-700 hover:bg-slate-900'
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
                              : c.stage === 'recovery'
                                ? 'bg-rose-400'
                                : 'bg-slate-600'
                        }`}
                      />
                    </div>
                    <div className="mt-0.5 truncate text-[10px] text-slate-400">
                      {fm?.name ?? c.family} · {prof?.formFactor ?? 'phone'}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 font-mono text-[10px] text-slate-500">
                      <span>{c.runtime.backend}</span>
                      {(prof?.formFactor === 'foldable-book' || prof?.formFactor === 'trifold') && (
                        <span className="text-purple-300">{c.hardware.hingeAngle}°</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mobile / Compact Nav Bar */}
          <div className="grid grid-cols-4 border-t border-slate-800 p-1.5 md:hidden">
            {(['workspace', 'matrix', 'packages', 'host'] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`rounded-lg py-1.5 text-[10px] font-medium ${view === v ? 'bg-indigo-600 text-white' : 'text-slate-400'}`}
              >
                {v}
              </button>
            ))}
          </div>
        </aside>

        {/* Center + Right Content */}
        <main className="flex flex-1 overflow-hidden">
          {view === 'workspace' && selectedContainer && (
            <>
              <section className="relative flex flex-1 flex-col items-center justify-center overflow-auto bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.12),_transparent_60%)] p-6">
                {profileMap.get(selectedContainer.profileId) && familyMap.get(selectedContainer.family) && (
                  <DeviceViewport
                    container={selectedContainer}
                    profile={profileMap.get(selectedContainer.profileId)!}
                    familyMeta={familyMap.get(selectedContainer.family)!}
                    t={t}
                    onRefresh={refreshContainers}
                    onStart={(id) => api.start(id)}
                    onStop={(id) => api.stop(id)}
                    onInput={handleInput}
                    onUpdateUi={(id, patch) => api.updateUi(id, patch)}
                    onUpdateHardware={(id, patch) => api.updateHardware(id, patch)}
                  />
                )}
              </section>

              <div className="w-[370px] shrink-0 overflow-hidden">
                {profileMap.get(selectedContainer.profileId) && familyMap.get(selectedContainer.family) && (
                  <InspectorPanel
                    container={selectedContainer}
                    profile={profileMap.get(selectedContainer.profileId)!}
                    familyMeta={familyMap.get(selectedContainer.family)!}
                    host={host}
                    logs={logsByContainer[selectedContainer.id] ?? []}
                    t={t}
                    onRefresh={refreshContainers}
                    onUpdateHardware={(id, patch) => api.updateHardware(id, patch)}
                    onUpdateIdentity={(id, patch) => api.updateIdentity(id, patch)}
                    onUpdateRuntime={(id, patch) => api.updateRuntime(id, patch)}
                    onUpdateUi={(id, patch) => api.updateUi(id, patch)}
                    onClone={async (id) => {
                      const res = await api.cloneContainer(id);
                      setSelectedId(res.container.id);
                      refreshContainers();
                    }}
                    onDelete={async (id) => {
                      await api.deleteContainer(id);
                      refreshContainers();
                    }}
                    onRecovery={(id) => api.recovery(id)}
                  />
                )}
              </div>
            </>
          )}

          {view === 'matrix' && (
            <section className="flex flex-1 flex-col overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/50 px-5 py-2.5 text-xs">
                <div className="text-slate-300">
                  Side-by-Side Multi-OS Matrix · {containers.length} devices ({runningIds.length} active)
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Broadcast to all running:</span>
                  <button
                    onClick={() => api.syncInput(runningIds, { type: 'home' })}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 hover:bg-indigo-600"
                  >
                    <Home size={12} /> Home
                  </button>
                  <button
                    onClick={() => api.syncInput(runningIds, { type: 'power' })}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 hover:bg-indigo-600"
                  >
                    <Lock size={12} /> Lock/Wake
                  </button>
                  <button
                    onClick={() => api.syncInput(runningIds, { type: 'volume-up' })}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 hover:bg-indigo-600"
                  >
                    <Volume2 size={12} /> Vol+
                  </button>
                </div>
              </div>
              <div className="flex flex-1 flex-wrap items-start justify-center gap-6 overflow-y-auto p-6">
                {containers.map((c) => {
                  const prof = profileMap.get(c.profileId);
                  const fm = familyMap.get(c.family);
                  if (!prof || !fm) return null;
                  return (
                    <div
                      key={c.id}
                      onClick={() => setSelectedId(c.id)}
                      className={`rounded-3xl border p-4 transition ${
                        selectedContainer?.id === c.id
                          ? 'border-indigo-500/60 bg-indigo-500/5'
                          : 'border-slate-800/80 bg-slate-900/30'
                      }`}
                    >
                      <DeviceViewport
                        compact
                        container={c}
                        profile={prof}
                        familyMeta={fm}
                        t={t}
                        onRefresh={refreshContainers}
                        onStart={(id) => api.start(id)}
                        onStop={(id) => api.stop(id)}
                        onInput={handleInput}
                        onUpdateUi={(id, patch) => api.updateUi(id, patch)}
                        onUpdateHardware={(id, patch) => api.updateHardware(id, patch)}
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {view === 'packages' && (
            <div className="flex-1 overflow-hidden">
              <PackageStudioView containers={containers} t={t} onRefresh={refreshContainers} />
            </div>
          )}

          {view === 'host' && (
            <div className="flex-1 overflow-hidden">
              <HostDiagnosticsView
                host={host}
                t={t}
                onRefreshHost={() => refreshHost(true)}
                onBridgeAdb={async (serial, model) => {
                  const res = await api.createContainer({
                    name: `ADB · ${model || serial}`,
                    profileId: 'google-pixel9-pro-aosp',
                    backend: 'adb-bridge',
                    adbSerial: serial,
                  });
                  await api.start(res.container.id);
                  setSelectedId(res.container.id);
                  setView('workspace');
                  refreshContainers();
                }}
              />
            </div>
          )}
        </main>
      </div>

      <CreateContainerModal
        open={createOpen}
        families={families}
        profiles={profiles}
        t={t}
        onClose={() => setCreateOpen(false)}
        onCreate={async (payload: { name: string; profileId: string; backend: BackendId; hingeAngle: number }) => {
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
