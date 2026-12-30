import React, { useEffect, useState } from 'react';
import {
  Battery,
  BatteryCharging,
  Box,
  Camera,
  Columns2,
  Compass,
  Cpu,
  FileText,
  Folder,
  Globe,
  Home,
  Image as ImageIcon,
  Layers,
  Lock,
  Menu,
  Moon,
  Plane,
  Power,
  Radio,
  RotateCw,
  Settings,
  Signal,
  Smartphone,
  Sun,
  Terminal,
  Unlock,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { api } from '../api';
import type {
  ActiveDisplayGeometry,
  ContainerRecord,
  InstalledApp,
  OsFamilyMeta,
  SystemProfile,
} from '../types';

interface Props {
  container: ContainerRecord;
  profile: SystemProfile;
  familyMeta: OsFamilyMeta;
  compact?: boolean;
  t: (key: string) => string;
  onRefresh: () => void;
  onStart: (id: string) => void;
  onStop: (id: string) => void;
  onInput: (id: string, ev: Record<string, unknown>) => void;
  onUpdateUi: (id: string, patch: Record<string, unknown>) => void;
  onUpdateHardware: (id: string, patch: Record<string, unknown>) => void;
}

function resolveLocalGeometry(profile: SystemProfile, hingeAngle: number): ActiveDisplayGeometry {
  const d = profile.display;
  const a = Math.max(0, Math.min(180, Math.round(hingeAngle)));
  if (profile.formFactor === 'foldable-book') {
    const posture = a < 25 ? 'folded' : a < 75 ? 'half-open' : a <= 135 ? 'tabletop-flex' : a < 165 ? 'half-open' : 'unfolded';
    const isCover = posture === 'folded' && Boolean(d.coverWidth && d.coverHeight);
    const flex = posture === 'tabletop-flex';
    const split = !isCover && (posture === 'unfolded' || posture === 'half-open');
    return {
      width: isCover ? d.coverWidth! : d.width,
      height: isCover ? d.coverHeight! : d.height,
      dpi: isCover ? d.coverDpi ?? d.dpi : d.dpi,
      refreshHz: d.refreshHz,
      posture,
      isCoverScreen: isCover,
      splitPaneEnabled: split,
      flexModeEnabled: flex,
      activePanels: isCover ? 1 : 2,
      splitRatio: profile.family === 'ios-fold' ? 0.52 : 0.5,
    };
  }
  if (profile.formFactor === 'trifold') {
    const posture = a < 45 ? 'trifold-single' : a < 135 ? 'trifold-dual' : 'trifold-triple';
    if (posture === 'trifold-single') {
      return {
        width: d.coverWidth ?? Math.round(d.width / 3),
        height: d.coverHeight ?? d.height,
        dpi: d.coverDpi ?? d.dpi,
        refreshHz: d.refreshHz,
        posture,
        isCoverScreen: true,
        splitPaneEnabled: false,
        flexModeEnabled: false,
        activePanels: 1,
        splitRatio: 1,
      };
    }
    if (posture === 'trifold-dual') {
      return {
        width: Math.round((d.width * 2) / 3),
        height: d.height,
        dpi: d.dpi,
        refreshHz: d.refreshHz,
        posture,
        isCoverScreen: false,
        splitPaneEnabled: true,
        flexModeEnabled: false,
        activePanels: 2,
        splitRatio: 0.5,
      };
    }
    return {
      width: d.width,
      height: d.height,
      dpi: d.dpi,
      refreshHz: d.refreshHz,
      posture,
      isCoverScreen: false,
      splitPaneEnabled: true,
      flexModeEnabled: false,
      activePanels: 3,
      splitRatio: 0.5,
    };
  }
  return {
    width: d.width,
    height: d.height,
    dpi: d.dpi,
    refreshHz: d.refreshHz,
    posture: 'flat',
    isCoverScreen: false,
    splitPaneEnabled: profile.formFactor === 'desktop' || profile.formFactor === 'tablet',
    flexModeEnabled: false,
    activePanels: 1,
    splitRatio: 0.5,
  };
}

function renderAppIcon(icon: string, size = 20) {
  switch (icon) {
    case 'Settings': return <Settings size={size} />;
    case 'Globe': return <Globe size={size} />;
    case 'Compass': return <Compass size={size} />;
    case 'Image': return <ImageIcon size={size} />;
    case 'Camera': return <Camera size={size} />;
    case 'Terminal': return <Terminal size={size} />;
    case 'Folder': return <Folder size={size} />;
    case 'FileText': return <FileText size={size} />;
    case 'Cpu': return <Cpu size={size} />;
    case 'Radio': return <Radio size={size} />;
    case 'Layers': return <Layers size={size} />;
    default: return <Box size={size} />;
  }
}

function getWallpaperGradient(family: string, dark: boolean): string {
  if (!dark) {
    switch (family) {
      case 'harmonyos': return 'linear-gradient(145deg, #dbeafe 0%, #bfdbfe 45%, #e0e7ff 100%)';
      case 'hyperos': return 'linear-gradient(145deg, #ffedd5 0%, #fed7aa 48%, #fef3c7 100%)';
      case 'originos': return 'linear-gradient(145deg, #e0e7ff 0%, #c7d2fe 50%, #dbeafe 100%)';
      case 'coloros': return 'linear-gradient(145deg, #d1fae5 0%, #a7f3d0 50%, #ccfbf1 100%)';
      case 'ios-fold': return 'linear-gradient(145deg, #f3e8ff 0%, #e0e7ff 45%, #cffafe 100%)';
      case 'ios': return 'linear-gradient(145deg, #e0f2fe 0%, #dbeafe 50%, #f5d0fe 100%)';
      default: return 'linear-gradient(145deg, #e2e8f0 0%, #cbd5e1 100%)';
    }
  }
  switch (family) {
    case 'harmonyos': return 'radial-gradient(circle at 20% 20%, #1d4ed8 0%, #0f172a 55%, #020617 100%)';
    case 'hyperos': return 'radial-gradient(circle at 80% 18%, #ea580c 0%, #431407 42%, #0c0a09 100%)';
    case 'originos': return 'radial-gradient(circle at 25% 15%, #4338ca 0%, #1e1b4b 50%, #09090b 100%)';
    case 'coloros': return 'radial-gradient(circle at 75% 22%, #059669 0%, #064e3b 45%, #022c22 100%)';
    case 'oxygenos': return 'radial-gradient(circle at 30% 20%, #dc2626 0%, #450a0a 48%, #09090b 100%)';
    case 'oneui': return 'radial-gradient(circle at 70% 25%, #2563eb 0%, #172554 50%, #020617 100%)';
    case 'magicos': return 'radial-gradient(circle at 20% 25%, #0891b2 0%, #164e63 48%, #020617 100%)';
    case 'ios': return 'radial-gradient(circle at 50% 12%, #0284c7 0%, #1e1b4b 52%, #020617 100%)';
    case 'ios-fold': return 'radial-gradient(circle at 30% 18%, #7c3aed 0%, #1d4ed8 40%, #0f172a 78%, #020617 100%)';
    default: return 'radial-gradient(circle at 50% 20%, #15803d 0%, #052e16 55%, #020617 100%)';
  }
}

interface InnerAppPaneProps {
  app: InstalledApp;
  container: ContainerRecord;
  profile: SystemProfile;
  geom: ActiveDisplayGeometry;
  onClose: () => void;
  onUpdateHardware: (patch: Record<string, unknown>) => void;
}

const InnerAppPane: React.FC<InnerAppPaneProps> = ({
  app,
  container,
  profile,
  geom,
  onClose,
  onUpdateHardware,
}) => {
  const [shellInput, setShellInput] = useState('');
  const [shellLines, setShellLines] = useState<string[]>([
    `OmniMony ${profile.name} (${profile.osVersion})`,
    'Type "help", "uname -a", "foldctl status", or "apps".',
  ]);
  const [noteText, setNoteText] = useState(
    profile.family === 'ios-fold'
      ? 'Apple iPhone Fold Continuity Note\n\nFold or unfold the hinge slider (0°–180°) to see seamless Cover ↔ Inner transition and Stage Manager split-pane multitasking.'
      : `Welcome to ${profile.name} running on OmniMony Studio.`
  );
  const dark = container.hardware.darkMode;

  const runInScreenShell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shellInput.trim()) return;
    const cmd = shellInput.trim();
    setShellInput('');
    try {
      const res = await api.shell(container.id, cmd);
      setShellLines((prev) => [...prev.slice(-24), `$ ${cmd}`, (res.stdout || res.stderr || '(ok)').trimEnd()]);
    } catch (err) {
      setShellLines((prev) => [...prev.slice(-24), `$ ${cmd}`, `Error: ${String(err)}`]);
    }
  };

  return (
    <div
      className={`flex h-full flex-col overflow-hidden rounded-xl border ${
        dark ? 'border-white/10 bg-slate-950/92 text-slate-100' : 'border-slate-300 bg-white/95 text-slate-900'
      }`}
    >
      <div className={`flex items-center justify-between border-b px-3 py-2 ${dark ? 'border-white/10 bg-white/5' : 'border-slate-200 bg-slate-50'}`}>
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white"
            style={{ backgroundColor: app.color }}
          >
            {renderAppIcon(app.icon, 13)}
          </span>
          <div className="truncate text-xs font-semibold">{app.name}</div>
          <span className="hidden sm:inline truncate text-[10px] opacity-60">{app.packageName}</span>
        </div>
        <button
          onClick={onClose}
          className="rounded-md p-1 opacity-70 hover:bg-white/10 hover:opacity-100"
          title="Close"
        >
          <X size={13} />
        </button>
      </div>

      <div className="flex-1 overflow-auto p-3 text-xs">
        {app.id === 'settings' ? (
          <div className="space-y-2.5">
            <div className={`rounded-lg p-2.5 ${dark ? 'bg-white/5' : 'bg-slate-100'}`}>
              <div className="text-[10px] uppercase tracking-wider opacity-60">Device &amp; OS</div>
              <div className="mt-1 font-semibold">{container.identity.name}</div>
              <div className="opacity-75">{profile.osVersion} · {profile.arch}</div>
              <div className="mt-1 font-mono text-[10px] opacity-70">
                Model: {container.identity.model} · SN: {container.identity.serial}
              </div>
            </div>
            <div className={`rounded-lg p-2.5 ${dark ? 'bg-white/5' : 'bg-slate-100'}`}>
              <div className="text-[10px] uppercase tracking-wider opacity-60">Active Display</div>
              <div className="mt-1 font-mono text-[11px]">
                {geom.width}×{geom.height} @ {geom.refreshHz}Hz ({geom.dpi} dpi)
              </div>
              <div className="mt-0.5 text-[11px] opacity-75">
                Posture: <span className="font-semibold">{geom.posture}</span> · Hinge {container.hardware.hingeAngle}° · Panels {geom.activePanels}
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-white/10 px-2.5 py-2">
              <span>Dark Appearance</span>
              <button
                onClick={() => onUpdateHardware({ darkMode: !dark })}
                className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-medium text-white"
              >
                {dark ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        ) : app.id === 'hishell' || app.id === 'terminal' ? (
          <div className="flex h-full flex-col font-mono text-[11px]">
            <div className="flex-1 space-y-1 overflow-auto rounded-lg bg-black/80 p-2 text-emerald-300">
              {shellLines.map((line, i) => (
                <pre key={i} className="whitespace-pre-wrap break-all leading-relaxed">{line}</pre>
              ))}
            </div>
            <form onSubmit={runInScreenShell} className="mt-2 flex gap-1.5">
              <input
                value={shellInput}
                onChange={(e) => setShellInput(e.target.value)}
                placeholder="uname -a / foldctl status"
                className="flex-1 rounded-md border border-white/15 bg-black/50 px-2 py-1 text-[11px] text-white outline-none focus:border-emerald-400"
              />
              <button className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500">
                Run
              </button>
            </form>
          </div>
        ) : app.id === 'foldlab' || app.id === 'superdevice' || app.id === 'hyperconnect' ? (
          <div className="space-y-3">
            <div className="rounded-xl bg-gradient-to-br from-indigo-500/25 via-purple-500/20 to-cyan-500/20 p-3 border border-indigo-400/25">
              <div className="flex items-center justify-between">
                <span className="font-semibold">{app.name}</span>
                <span className="rounded-full bg-indigo-500/30 px-2 py-0.5 text-[10px] font-mono">
                  {container.hardware.hingeAngle}° · {geom.posture}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] opacity-80">
                {profile.family === 'ios-fold'
                  ? 'iOS Fold App Continuity & Stage Manager engine active. Drag hinge to test Cover (0°), Flex Tabletop (105°), and Unfolded Dual-Pane (180°).'
                  : 'Multi-screen Continuity & Distributed Device Bridge ready.'}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: '0° Fold', angle: 0 },
                { label: '105° Flex', angle: 105 },
                { label: '180° Open', angle: 180 },
              ].map((p) => (
                <button
                  key={p.angle}
                  onClick={() => onUpdateHardware({ hingeAngle: p.angle })}
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                    Math.abs(container.hardware.hingeAngle - p.angle) < 15
                      ? 'border-indigo-400 bg-indigo-500/30 text-white'
                      : 'border-white/10 bg-white/5 hover:bg-white/10'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="rounded-lg border border-white/10 p-2.5 text-[11px] space-y-1 opacity-85">
              <div>Resolution: <span className="font-mono">{geom.width}×{geom.height}</span></div>
              <div>Stage Manager / Split: <span className="font-semibold">{geom.splitPaneEnabled ? 'Active' : 'Single Screen'}</span></div>
              <div>Flex Tabletop: <span className="font-semibold">{geom.flexModeEnabled ? 'Active' : 'Inactive'}</span></div>
            </div>
          </div>
        ) : app.id === 'notes' || app.id === 'atomic' ? (
          <textarea
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            className={`h-full w-full resize-none rounded-lg border p-2.5 text-xs outline-none ${
              dark ? 'border-white/10 bg-white/5 text-slate-100' : 'border-slate-200 bg-amber-50/50 text-slate-900'
            }`}
          />
        ) : app.id === 'files' ? (
          <div className="space-y-1.5 font-mono text-[11px]">
            {container.files.map((f) => (
              <div key={f.path} className="flex items-center justify-between rounded-md bg-white/5 px-2 py-1.5">
                <span className="truncate">{f.kind === 'dir' ? '📁' : '📄'} {f.path}</span>
                <span className="opacity-60">{f.kind === 'dir' ? 'dir' : `${f.size}B`}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center opacity-85">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-lg"
              style={{ backgroundColor: app.color }}
            >
              {renderAppIcon(app.icon, 24)}
            </div>
            <div className="font-semibold">{app.name}</div>
            <div className="text-[11px] opacity-65">v{app.version} · {app.format.toUpperCase()} · {app.signed ? 'Signed' : 'Unsigned'}</div>
            <div className="mt-1 rounded-lg bg-white/5 px-3 py-1.5 text-[11px] opacity-75">
              GPS: {container.hardware.gpsLabel} ({container.hardware.gpsLat.toFixed(2)}, {container.hardware.gpsLng.toFixed(2)})
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const DeviceViewport: React.FC<Props> = ({
  container,
  profile,
  familyMeta,
  compact = false,
  t,
  onStart,
  onStop,
  onInput,
  onUpdateUi,
  onUpdateHardware,
}) => {
  const geom = container.geometry ?? resolveLocalGeometry(profile, container.hardware.hingeAngle);
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  const [adbTick, setAdbTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setClock(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 15000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (container.runtime.backend !== 'adb-bridge' || container.stage !== 'running' || !container.runtime.adbSerial) return;
    const id = setInterval(() => setAdbTick((n) => n + 1), 2000);
    return () => clearInterval(id);
  }, [container.runtime.backend, container.stage, container.runtime.adbSerial]);

  const isFoldable = profile.formFactor === 'foldable-book' || profile.formFactor === 'trifold';
  const isDesktop = profile.formFactor === 'desktop';
  const isTablet = profile.formFactor === 'tablet';
  const isLandscape = container.hardware.rotation === 90 || container.hardware.rotation === 270;
  const isApple = profile.family === 'ios' || profile.family === 'ios-fold';

  // Compute responsive viewport pixel dimensions in studio canvas
  let frameW = compact ? 250 : 316;
  let frameH = compact ? 500 : 636;

  if (isDesktop) {
    frameW = compact ? 420 : 680;
    frameH = compact ? 280 : 445;
  } else if (isTablet) {
    frameW = compact ? 390 : 590;
    frameH = compact ? 275 : 420;
  } else if (profile.formFactor === 'trifold') {
    if (geom.activePanels === 3) {
      frameW = compact ? 430 : 660;
      frameH = compact ? 305 : 475;
    } else if (geom.activePanels === 2) {
      frameW = compact ? 360 : 520;
      frameH = compact ? 365 : 535;
    } else {
      frameW = compact ? 245 : 304;
      frameH = compact ? 490 : 618;
    }
  } else if (profile.formFactor === 'foldable-book') {
    if (geom.isCoverScreen) {
      frameW = compact ? 244 : 302;
      frameH = compact ? 492 : 620;
    } else if (geom.flexModeEnabled) {
      frameW = compact ? 370 : 530;
      frameH = compact ? 410 : 565;
    } else {
      frameW = compact ? 385 : 565;
      frameH = compact ? 390 : 550;
    }
  } else if (isLandscape) {
    const tmp = frameW;
    frameW = Math.round(frameH * 0.92);
    frameH = Math.round(tmp * 1.02);
  }

  const primaryApp = container.apps.find((a) => a.id === container.activeAppId) ?? null;
  const secondaryApp = container.apps.find((a) => a.id === container.secondaryAppId) ?? null;
  const brightnessFilter = `brightness(${Math.max(0.35, container.hardware.brightness / 100)})`;

  const exportScreenshot = () => {
    const canvas = document.createElement('canvas');
    canvas.width = geom.width;
    canvas.height = geom.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const grad = ctx.createLinearGradient(0, 0, geom.width, geom.height);
    grad.addColorStop(0, familyMeta.accentColor);
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, geom.width, geom.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText(container.identity.name, 72, 160);
    ctx.font = '34px monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(`${profile.osVersion} | ${geom.width}x${geom.height} (${geom.posture})`, 72, 230);
    ctx.fillText(`Serial: ${container.identity.serial} | Hinge: ${container.hardware.hingeAngle}°`, 72, 290);
    ctx.fillText(`Captured by OmniMony Studio @ ${new Date().toISOString()}`, 72, geom.height - 90);
    const link = document.createElement('a');
    link.download = `${container.id}-${geom.posture}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleOpenApp = (app: InstalledApp, asSecondary = false) => {
    if (asSecondary && geom.splitPaneEnabled) {
      onUpdateUi(container.id, { secondaryAppId: app.id, locked: false, controlCenterOpen: false });
    } else {
      onUpdateUi(container.id, { activeAppId: app.id, locked: false, controlCenterOpen: false });
    }
  };

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      {/* Top Geometry / Status Pill */}
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        <span
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium"
          style={{ borderColor: `${familyMeta.accentColor}66`, backgroundColor: `${familyMeta.accentColor}20`, color: '#fff' }}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              container.stage === 'running'
                ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                : container.stage === 'booting'
                  ? 'animate-pulse bg-amber-400'
                  : container.stage === 'recovery'
                    ? 'bg-rose-400'
                    : 'bg-slate-500'
            }`}
          />
          {familyMeta.vendor} {familyMeta.name}
        </span>
        <span className="rounded-full border border-slate-700 bg-slate-900/80 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">
          {geom.width}×{geom.height} · {geom.refreshHz}Hz
        </span>
        {isFoldable && (
          <span className="rounded-full border border-purple-500/40 bg-purple-500/15 px-2.5 py-0.5 font-mono text-[11px] text-purple-200">
            {container.hardware.hingeAngle}° · {geom.posture}
          </span>
        )}
        {container.stage === 'running' && (
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
            {container.telemetry.fps} FPS · {container.telemetry.tempC}°C
          </span>
        )}
      </div>

      {/* Realistic Hardware Frame */}
      <div
        className="relative transition-all duration-300 ease-out shadow-[0_24px_70px_-15px_rgba(0,0,0,0.75)]"
        style={{
          width: `${frameW}px`,
          height: `${frameH}px`,
          borderRadius: isDesktop ? '18px' : isFoldable && !geom.isCoverScreen ? '28px' : '40px',
          padding: isDesktop ? '10px' : '11px',
          background: isApple
            ? 'linear-gradient(145deg, #334155 0%, #1e293b 50%, #0f172a 100%)'
            : 'linear-gradient(145deg, #27272a 0%, #18181b 60%, #09090b 100%)',
          border: '1px solid rgba(255,255,255,0.16)',
        }}
      >
        {/* Display Panel Surface */}
        <div
          className="relative flex h-full w-full flex-col overflow-hidden"
          style={{
            borderRadius: isDesktop ? '10px' : isFoldable && !geom.isCoverScreen ? '20px' : '30px',
            background:
              container.stage === 'running'
                ? getWallpaperGradient(profile.family, container.hardware.darkMode)
                : '#05070c',
            filter: container.stage === 'running' ? brightnessFilter : undefined,
          }}
        >
          {/* Crease Guide Overlay for Book Foldable & Tri-Fold */}
          {container.stage === 'running' && container.hardware.showCreaseGuide && isFoldable && !geom.isCoverScreen && (
            <>
              {geom.flexModeEnabled ? (
                <div className="crease-horizontal pointer-events-none absolute inset-x-0 top-1/2 z-30 h-5 -translate-y-1/2" />
              ) : profile.formFactor === 'trifold' && geom.activePanels === 3 ? (
                <>
                  <div className="crease-vertical pointer-events-none absolute inset-y-0 left-1/3 z-30 w-4 -translate-x-1/2" />
                  <div className="crease-vertical pointer-events-none absolute inset-y-0 left-2/3 z-30 w-4 -translate-x-1/2" />
                </>
              ) : (
                <div className="crease-vertical pointer-events-none absolute inset-y-0 left-1/2 z-30 w-5 -translate-x-1/2" />
              )}
            </>
          )}

          {/* STOPPED STATE */}
          {container.stage === 'stopped' && (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center text-slate-300">
              <div
                className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 shadow-lg"
                style={{ background: `linear-gradient(135deg, ${familyMeta.accentColor}, ${familyMeta.secondaryColor})` }}
              >
                <Smartphone size={30} className="text-white" />
              </div>
              <div>
                <div className="text-sm font-semibold text-white">{container.name}</div>
                <div className="mt-1 text-xs text-slate-400">{profile.osVersion}</div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                  Backend: {container.runtime.backend} · {profile.arch}
                </div>
              </div>
              <button
                onClick={() => onStart(container.id)}
                className="inline-flex items-center gap-2 rounded-full bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-600/30 transition hover:bg-indigo-500"
              >
                <Power size={14} /> {t('start')}
              </button>
            </div>
          )}

          {/* BOOTING STATE */}
          {container.stage === 'booting' && (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
              <div
                className="text-xl font-bold tracking-tight"
                style={{ color: familyMeta.secondaryColor }}
              >
                {familyMeta.vendor} {familyMeta.name}
              </div>
              <div className="w-48 overflow-hidden rounded-full bg-white/10 h-1.5">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${container.bootProgress}%`, backgroundColor: familyMeta.accentColor }}
                />
              </div>
              <div className="font-mono text-[11px] text-slate-400">
                {container.bootMilestone} ({container.bootProgress}%)
              </div>
            </div>
          )}

          {/* RECOVERY / DFU STATE */}
          {container.stage === 'recovery' && (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-slate-950 p-6 font-mono text-xs text-amber-300">
              <div className="rounded border border-amber-500/40 bg-amber-500/10 px-3 py-1 font-bold">
                {isApple ? 'Apple DFU / Recovery Mode' : `${familyMeta.name} System Recovery`}
              </div>
              <div className="text-[11px] text-slate-400 text-center">
                Model: {container.identity.model} · Serial: {container.identity.serial}
              </div>
              <div className="mt-2 flex gap-2">
                <button
                  onClick={() => onStart(container.id)}
                  className="rounded-md bg-emerald-600 px-3 py-1.5 text-white hover:bg-emerald-500"
                >
                  Reboot System
                </button>
                <button
                  onClick={() => onStop(container.id)}
                  className="rounded-md bg-slate-800 px-3 py-1.5 text-slate-200 hover:bg-slate-700"
                >
                  Power Off
                </button>
              </div>
            </div>
          )}

          {/* RUNNING STATE — ADB LIVE STREAM OR INTERACTIVE OS SURFACE */}
          {container.stage === 'running' && (
            <>
              {/* Status Bar + Notch / Dynamic Island */}
              <div className="relative z-20 flex items-center justify-between px-4 pt-2 pb-1 text-[11px] font-medium text-white drop-shadow">
                <span className="font-semibold tabular-nums">{clock}</span>

                {profile.display.notchStyle === 'dynamic-island' && (
                  <button
                    onClick={() => onUpdateUi(container.id, { controlCenterOpen: !container.controlCenterOpen })}
                    className="flex items-center gap-1.5 rounded-full bg-black px-3.5 py-1 text-[10px] text-white shadow-md ring-1 ring-white/15 transition hover:px-5"
                    title="Dynamic Island"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    <span>{profile.family === 'ios-fold' ? `Fold ${container.hardware.hingeAngle}°` : 'iOS 26'}</span>
                  </button>
                )}

                {profile.display.notchStyle === 'punch-hole' && (
                  <div className="h-3 w-3 rounded-full bg-black ring-1 ring-white/15" />
                )}

                {profile.display.notchStyle === 'pill' && (
                  <div className="h-3 w-11 rounded-full bg-black ring-1 ring-white/15" />
                )}

                <div className="flex items-center gap-1.5">
                  {container.hardware.airplaneMode ? (
                    <Plane size={11} />
                  ) : (
                    <>
                      {container.hardware.cellularType !== 'OFF' && (
                        <span className="text-[10px] font-bold">{container.hardware.cellularType}</span>
                      )}
                      <Signal size={11} />
                      {container.hardware.wifiConnected && <Wifi size={11} />}
                    </>
                  )}
                  <span className="inline-flex items-center gap-0.5 tabular-nums text-[10px]">
                    {container.hardware.charging ? <BatteryCharging size={12} className="text-emerald-300" /> : <Battery size={12} />}
                    {container.hardware.batteryLevel}%
                  </span>
                </div>
              </div>

              {/* Real ADB Screen Stream when adb-bridge active */}
              {container.runtime.backend === 'adb-bridge' && container.runtime.adbSerial ? (
                <div className="relative flex-1 overflow-hidden bg-black">
                  <img
                    src={`/api/containers/${container.id}/adb-screen?t=${adbTick}`}
                    alt="ADB Live Display"
                    className="h-full w-full object-contain cursor-crosshair"
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const rx = ((e.clientX - rect.left) / rect.width) * geom.width;
                      const ry = ((e.clientY - rect.top) / rect.height) * geom.height;
                      onInput(container.id, { type: 'tap', x: rx, y: ry });
                    }}
                  />
                </div>
              ) : container.locked ? (
                /* Lock Screen */
                <div
                  onClick={() => onUpdateUi(container.id, { locked: false })}
                  className="flex flex-1 cursor-pointer flex-col items-center justify-between py-10 px-4 text-white"
                >
                  <div className="text-center">
                    <Lock size={16} className="mx-auto mb-2 opacity-80" />
                    <div className="text-5xl font-light tracking-tight tabular-nums">{clock}</div>
                    <div className="mt-1 text-xs opacity-80">
                      {new Date().toLocaleDateString()} · {familyMeta.name}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-[11px] backdrop-blur-md">
                    <Unlock size={12} /> Click to Unlock
                  </div>
                </div>
              ) : (
                /* Active Interactive OS Workspace */
                <div className="relative flex flex-1 flex-col overflow-hidden px-3 pb-2 pt-1">
                  {/* Continuity / Posture Banner on Foldables */}
                  {isFoldable && !compact && (
                    <div className="mb-2 flex items-center justify-between rounded-xl bg-black/30 px-2.5 py-1 text-[10px] text-white/90 backdrop-blur-md border border-white/10">
                      <span className="truncate">
                        {profile.family === 'ios-fold'
                          ? `✦ ${t('continuityActive')} · ${geom.isCoverScreen ? 'Cover 6.1"' : geom.flexModeEnabled ? 'Flex Tabletop' : 'Stage Manager 7.8"'}`
                          : `${profile.name} · ${geom.posture} (${geom.activePanels}P)`}
                      </span>
                      {geom.splitPaneEnabled && (
                        <button
                          onClick={() => {
                            if (secondaryApp) {
                              onUpdateUi(container.id, { secondaryAppId: null });
                            } else {
                              const second = container.apps.find((a) => a.id !== primaryApp?.id) ?? container.apps[0];
                              onUpdateUi(container.id, {
                                activeAppId: primaryApp?.id ?? container.apps[0]?.id,
                                secondaryAppId: second?.id ?? null,
                              });
                            }
                          }}
                          className="ml-2 inline-flex shrink-0 items-center gap-1 rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] hover:bg-white/25"
                        >
                          <Columns2 size={10} /> {secondaryApp ? 'Single' : 'Split'}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Flex Tabletop Split: Top Screen + Bottom Flex Control Deck */}
                  {geom.flexModeEnabled ? (
                    <div className="flex flex-1 flex-col gap-3 overflow-hidden">
                      <div className="flex-1 overflow-hidden">
                        {primaryApp ? (
                          <InnerAppPane
                            app={primaryApp}
                            container={container}
                            profile={profile}
                            geom={geom}
                            onClose={() => onUpdateUi(container.id, { activeAppId: null })}
                            onUpdateHardware={(p) => onUpdateHardware(container.id, p)}
                          />
                        ) : (
                          <div className="flex h-full flex-col items-center justify-center rounded-xl bg-black/25 p-3 text-center text-white backdrop-blur-md">
                            <div className="text-sm font-semibold">{profile.name} · Flex Mode ({container.hardware.hingeAngle}°)</div>
                            <div className="mt-1 text-[11px] opacity-80">Top display active · Select an app below</div>
                          </div>
                        )}
                      </div>
                      <div className="flex h-[45%] flex-col justify-between rounded-xl border border-white/15 bg-black/45 p-3 text-white backdrop-blur-xl">
                        <div className="flex items-center justify-between text-[10px] uppercase tracking-wider opacity-75">
                          <span>Flex Tabletop Touchpad &amp; Quick Dock</span>
                          <span>{container.hardware.hingeAngle}°</span>
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                          {container.apps.slice(0, 4).map((app) => (
                            <button
                              key={app.id}
                              onClick={() => handleOpenApp(app, false)}
                              className="flex flex-col items-center gap-1 rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
                            >
                              <span
                                className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
                                style={{ backgroundColor: app.color }}
                              >
                                {renderAppIcon(app.icon, 16)}
                              </span>
                              <span className="truncate w-full text-center text-[10px]">{app.name}</span>
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <button
                            onClick={() => onUpdateHardware(container.id, { hingeAngle: 180 })}
                            className="flex-1 rounded-lg bg-indigo-500/35 py-1.5 font-medium hover:bg-indigo-500/55"
                          >
                            Unfold 180°
                          </button>
                          <button
                            onClick={() => onUpdateHardware(container.id, { hingeAngle: 0 })}
                            className="flex-1 rounded-lg bg-white/10 py-1.5 font-medium hover:bg-white/20"
                          >
                            Fold Cover 0°
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : primaryApp ? (
                    /* Running App(s): Single Pane OR Dual-Pane Stage Manager / Split View */
                    <div className="flex flex-1 gap-2 overflow-hidden">
                      <div style={{ flex: secondaryApp && geom.splitPaneEnabled ? geom.splitRatio : 1 }} className="min-w-0 overflow-hidden">
                        <InnerAppPane
                          app={primaryApp}
                          container={container}
                          profile={profile}
                          geom={geom}
                          onClose={() => onUpdateUi(container.id, { activeAppId: secondaryApp?.id ?? null, secondaryAppId: null })}
                          onUpdateHardware={(p) => onUpdateHardware(container.id, p)}
                        />
                      </div>
                      {secondaryApp && geom.splitPaneEnabled && (
                        <div style={{ flex: 1 - geom.splitRatio }} className="min-w-0 overflow-hidden">
                          <InnerAppPane
                            app={secondaryApp}
                            container={container}
                            profile={profile}
                            geom={geom}
                            onClose={() => onUpdateUi(container.id, { secondaryAppId: null })}
                            onUpdateHardware={(p) => onUpdateHardware(container.id, p)}
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Home Screen Launcher Grid */
                    <div className="flex flex-1 flex-col justify-between py-2">
                      {/* OS-Distinctive Top Widget Card */}
                      <div className="rounded-2xl border border-white/15 bg-white/12 p-3 text-white backdrop-blur-xl shadow-lg">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-[10px] uppercase tracking-wider opacity-75">
                              {familyMeta.vendor} · {familyMeta.uiFramework.split('/')[0].trim()}
                            </div>
                            <div className="mt-0.5 text-lg font-semibold leading-tight">{container.identity.name}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-xl font-light tabular-nums">{clock}</div>
                            <div className="text-[10px] opacity-75">{container.hardware.gpsLabel}</div>
                          </div>
                        </div>
                      </div>

                      {/* App Icons Grid */}
                      <div
                        className={`my-auto grid gap-3 py-3 ${
                          isDesktop || geom.activePanels >= 2 ? 'grid-cols-4 sm:grid-cols-5' : 'grid-cols-4'
                        }`}
                      >
                        {container.apps.map((app) => (
                          <div key={app.id} className="group flex flex-col items-center gap-1">
                            <div className="relative">
                              <button
                                onClick={() => handleOpenApp(app, false)}
                                className="flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-md transition group-hover:scale-105 active:scale-95"
                                style={{ backgroundColor: app.color }}
                                title={`${app.name} (${app.packageName})`}
                              >
                                {renderAppIcon(app.icon, 20)}
                              </button>
                              {geom.splitPaneEnabled && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenApp(app, true);
                                  }}
                                  title="Open in Split Pane"
                                  className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-indigo-600 text-[9px] text-white shadow group-hover:flex"
                                >
                                  +
                                </button>
                              )}
                            </div>
                            <span className="max-w-[60px] truncate text-[10px] font-medium text-white drop-shadow">
                              {app.name}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Bottom Dock / PC Taskbar */}
                      <div className="mx-auto flex items-center gap-2.5 rounded-2xl border border-white/15 bg-black/35 px-3 py-1.5 backdrop-blur-xl">
                        {container.apps.slice(0, isDesktop ? 6 : 4).map((app) => (
                          <button
                            key={app.id}
                            onClick={() => handleOpenApp(app, false)}
                            className="flex h-9 w-9 items-center justify-center rounded-xl text-white transition hover:-translate-y-0.5"
                            style={{ backgroundColor: app.color }}
                            title={app.name}
                          >
                            {renderAppIcon(app.icon, 17)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Control Center / Three-Finger Menu Overlay */}
                  {container.controlCenterOpen && (
                    <div className="absolute inset-x-2 top-2 z-40 rounded-2xl border border-white/20 bg-slate-950/90 p-3 text-white shadow-2xl backdrop-blur-2xl">
                      <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                        <span>{isApple ? 'Control Center' : `${familyMeta.name} Control Center`}</span>
                        <button
                          onClick={() => onUpdateUi(container.id, { controlCenterOpen: false })}
                          className="rounded p-0.5 hover:bg-white/10"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                        <button
                          onClick={() => onUpdateHardware(container.id, { wifiConnected: !container.hardware.wifiConnected })}
                          className={`flex items-center justify-center gap-1 rounded-xl py-2 ${container.hardware.wifiConnected ? 'bg-blue-600' : 'bg-white/10'}`}
                        >
                          <Wifi size={12} /> Wi-Fi
                        </button>
                        <button
                          onClick={() => onUpdateHardware(container.id, { airplaneMode: !container.hardware.airplaneMode })}
                          className={`flex items-center justify-center gap-1 rounded-xl py-2 ${container.hardware.airplaneMode ? 'bg-amber-600' : 'bg-white/10'}`}
                        >
                          <Plane size={12} /> Flight
                        </button>
                        <button
                          onClick={() => onUpdateHardware(container.id, { darkMode: !container.hardware.darkMode })}
                          className={`flex items-center justify-center gap-1 rounded-xl py-2 ${container.hardware.darkMode ? 'bg-indigo-600' : 'bg-white/10'}`}
                        >
                          {container.hardware.darkMode ? <Moon size={12} /> : <Sun size={12} />} Theme
                        </button>
                      </div>
                      <div className="mt-2.5 flex items-center gap-2 text-[11px]">
                        <Sun size={12} className="opacity-70" />
                        <input
                          type="range"
                          min={20}
                          max={100}
                          value={container.hardware.brightness}
                          onChange={(e) => onUpdateHardware(container.id, { brightness: Number(e.target.value) })}
                          className="flex-1 accent-indigo-500"
                        />
                        <Volume2 size={12} className="opacity-70" />
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={container.hardware.volume}
                          onChange={(e) => onUpdateHardware(container.id, { volume: Number(e.target.value) })}
                          className="flex-1 accent-emerald-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Home Gesture Indicator */}
                  <button
                    onClick={() => onInput(container.id, { type: 'home' })}
                    className="mx-auto mt-1 h-1 w-24 rounded-full bg-white/55 transition hover:bg-white"
                    title="Home"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Hardware Control Toolbar Beneath Frame */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 shadow-lg">
        {container.stage === 'running' ? (
          <button
            onClick={() => onStop(container.id)}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/25"
            title={t('stop')}
          >
            <Power size={13} /> {t('stop')}
          </button>
        ) : (
          <button
            onClick={() => onStart(container.id)}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/30"
            title={t('start')}
          >
            <Power size={13} /> {t('start')}
          </button>
        )}

        <button
          onClick={() => onInput(container.id, { type: 'home' })}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          title="Home"
        >
          <Home size={14} />
        </button>

        <button
          onClick={() => onInput(container.id, { type: 'power' })}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          title="Lock / Wake"
        >
          {container.locked ? <Unlock size={14} /> : <Lock size={14} />}
        </button>

        <button
          onClick={() => onInput(container.id, { type: 'three-finger' })}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
          title={t('threeFingerMenu')}
        >
          <Menu size={13} />
          {!compact && <span>{t('threeFingerMenu')}</span>}
        </button>

        <button
          onClick={() =>
            onUpdateHardware(container.id, {
              rotation: ((container.hardware.rotation + 90) % 360) as 0 | 90 | 180 | 270,
            })
          }
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          title={t('rotation')}
        >
          <RotateCw size={14} />
        </button>

        {isFoldable && (
          <button
            onClick={() =>
              onUpdateHardware(container.id, {
                hingeAngle: container.hardware.hingeAngle < 60 ? 180 : container.hardware.hingeAngle > 140 ? 105 : 0,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg bg-purple-500/20 px-2.5 py-1 text-xs font-medium text-purple-200 hover:bg-purple-500/30"
          >
            <Layers size={13} /> {container.hardware.hingeAngle}°
          </button>
        )}

        <button
          onClick={exportScreenshot}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          title={t('screenshot')}
        >
          <Camera size={14} />
        </button>
      </div>
    </div>
  );
};
