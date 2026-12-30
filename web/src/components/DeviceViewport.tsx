import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Download,
  Home,
  Layers,
  Loader2,
  Power,
  Send,
  Smartphone,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  BackendLaunchPlan,
  ContainerRecord,
  HostCapabilities,
  LogEntry,
  OsFamilyMeta,
  SystemProfile,
} from '../types';
import { VncCanvas } from './VncCanvas';

interface Props {
  container: ContainerRecord;
  profile: SystemProfile;
  familyMeta: OsFamilyMeta;
  launchPlan?: BackendLaunchPlan;
  host: HostCapabilities | null;
  logs: LogEntry[];
  compact?: boolean;
  onStart: (id: string) => void;
  onStop: (id: string) => void;
  onInput: (id: string, ev: Record<string, unknown>) => void;
  onUpdateHardware: (id: string, patch: Record<string, unknown>) => void;
  onQuickProvisionAndroid: () => void;
  onQuickDownloadHuawei: (offerId: string) => void;
  onQuickPullRedroid: () => void;
}

export const DeviceViewport: React.FC<Props> = ({
  container,
  profile,
  familyMeta,
  launchPlan,
  host,
  logs,
  compact = false,
  onStart,
  onStop,
  onInput,
  onUpdateHardware,
  onQuickProvisionAndroid,
  onQuickDownloadHuawei,
  onQuickPullRedroid,
}) => {
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const [textInput, setTextInput] = useState('');

  const geom = container.geometry ?? {
    width: profile.display.width,
    height: profile.display.height,
    dpi: profile.display.dpi,
    refreshHz: profile.display.refreshHz,
    posture: 'flat',
    isCoverScreen: false,
    splitPaneEnabled: false,
    flexModeEnabled: false,
    activePanels: 1,
    splitRatio: 1,
  };

  const isFoldable = profile.formFactor === 'foldable-book' || profile.formFactor === 'trifold';
  const isWide =
    profile.formFactor === 'desktop' ||
    profile.formFactor === 'tablet' ||
    (isFoldable && !geom.isCoverScreen);

  const frameW = compact ? (isWide ? 410 : 255) : isWide ? 560 : 340;
  const frameH = compact ? (isWide ? 360 : 500) : isWide ? 540 : 655;

  const mapCoords = (e: React.MouseEvent<HTMLImageElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(geom.width - 1, Math.round(((e.clientX - rect.left) / rect.width) * geom.width)));
    const y = Math.max(0, Math.min(geom.height - 1, Math.round(((e.clientY - rect.top) / rect.height) * geom.height)));
    return { x, y };
  };

  const handleImgDown = (e: React.MouseEvent<HTMLImageElement>) => {
    dragStartRef.current = mapCoords(e);
  };

  const handleImgUp = (e: React.MouseEvent<HTMLImageElement>) => {
    const end = mapCoords(e);
    const start = dragStartRef.current;
    dragStartRef.current = null;
    if (!start) return;
    const dist = Math.hypot(end.x - start.x, end.y - start.y);
    if (dist < 16) {
      onInput(container.id, { type: 'tap', x: end.x, y: end.y });
    } else {
      onInput(container.id, { type: 'swipe', x: start.x, y: start.y, x2: end.x, y2: end.y });
    }
  };

  const sendTypedText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    onInput(container.id, { type: 'text', text: textInput.trim() });
    setTextInput('');
  };

  const isStreamingAdbOrSimctl =
    container.stage === 'running' &&
    (container.displayTransport === 'adb-mjpeg' || container.displayTransport === 'simctl-mjpeg');
  const isStreamingVnc = container.stage === 'running' && container.displayTransport === 'vnc-rfb';

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      {/* Real Runtime Status Pills */}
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
                  : container.stage === 'error'
                    ? 'bg-rose-500'
                    : 'bg-slate-500'
            }`}
          />
          {familyMeta.vendor} {familyMeta.name}
        </span>
        <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">
          {container.runtime.backend}
        </span>
        <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">
          {geom.width}×{geom.height}
        </span>
        {container.activeAdbSerial && (
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] text-emerald-300">
            ADB: {container.activeAdbSerial}
          </span>
        )}
        {container.activeVncPort && (
          <span className="rounded-full border border-sky-500/40 bg-sky-500/10 px-2.5 py-0.5 font-mono text-[11px] text-sky-300">
            VNC: :{container.activeVncPort - 5900}
          </span>
        )}
      </div>

      {/* Hardware Display Bezel */}
      <div
        className="relative flex flex-col overflow-hidden shadow-[0_24px_70px_-15px_rgba(0,0,0,0.85)] transition-all duration-300"
        style={{
          width: `${frameW}px`,
          height: `${frameH}px`,
          borderRadius: isWide ? '24px' : '38px',
          padding: '10px',
          background: 'linear-gradient(145deg, #27272a 0%, #18181b 60%, #09090b 100%)',
          border: '1px solid rgba(255,255,255,0.16)',
        }}
      >
        <div
          className="relative flex h-full w-full flex-col overflow-hidden bg-black"
          style={{ borderRadius: isWide ? '16px' : '28px' }}
        >
          {/* 1. REAL LIVE VNC / RFB FRAMEBUFFER (QEMU / OpenHarmony / vphone XNU / macOS VNC) */}
          {isStreamingVnc && <VncCanvas containerId={container.id} />}

          {/* 2. REAL LIVE ADB / SIMCTL FRAME STREAM (Android AVD / OEM GSI / Redroid / Physical Phone / macOS simctl) */}
          {isStreamingAdbOrSimctl && (
            <div className="relative flex h-full w-full items-center justify-center bg-black">
              <img
                src={`/api/containers/${container.id}/stream.mjpeg`}
                alt={`${container.name} Real OS Display`}
                draggable={false}
                onMouseDown={handleImgDown}
                onMouseUp={handleImgUp}
                className="max-h-full max-w-full cursor-crosshair object-contain"
              />
            </div>
          )}

          {/* 3. REAL PROCESS RUNNING WITHOUT FRAME STREAM (e.g. native msh headless/Wayland) */}
          {container.stage === 'running' && container.displayTransport === 'none' && (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-xs text-slate-300">
              <CheckCircle2 size={28} className="text-emerald-400" />
              <div className="font-semibold text-white">{container.statusMessage}</div>
              {container.pid && <div className="font-mono text-slate-400">PID: {container.pid}</div>}
              <p className="text-[11px] text-slate-400">
                Real native process is running on the host display. Inspect live logs or open Shell on the right panel.
              </p>
            </div>
          )}

          {/* 4. REAL BOOTING IN PROGRESS (Live stdout / logcat from actual emulator/QEMU/Docker) */}
          {container.stage === 'booting' && (
            <div className="flex flex-1 flex-col justify-between p-5 text-xs">
              <div className="flex flex-col items-center gap-3 pt-8 text-center">
                <Loader2 size={30} className="animate-spin text-indigo-400" />
                <div className="text-sm font-semibold text-white">正在冷启动真实操作系统...</div>
                <div className="font-mono text-[11px] text-slate-400">{container.statusMessage}</div>
                {container.pid && <div className="font-mono text-[10px] text-slate-500">Process PID: {container.pid}</div>}
              </div>
              <div className="mt-4 max-h-48 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/90 p-2.5 font-mono text-[10px] text-slate-300 space-y-1">
                {logs.slice(-12).map((l) => (
                  <div key={l.id} className="truncate">[{l.source}] {l.message}</div>
                ))}
                {logs.length === 0 && <div className="text-slate-500">Waiting for real kernel / boot output...</div>}
              </div>
            </div>
          )}

          {/* 5. STOPPED OR ERROR — HONEST REAL PREREQUISITE CHECKLIST & 1-CLICK PROVISIONING (NO FAKE DEMO!) */}
          {(container.stage === 'stopped' || container.stage === 'error') && (
            <div className="flex flex-1 flex-col justify-between overflow-y-auto p-5 text-xs">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: familyMeta.accentColor }}
                  >
                    <Smartphone size={20} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">{container.name}</div>
                    <div className="text-[11px] text-slate-400">{profile.osVersion} · {container.runtime.backend}</div>
                  </div>
                </div>

                {container.lastError && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-[11px] text-rose-200 whitespace-pre-wrap">
                    <div className="mb-1 flex items-center gap-1 font-semibold"><AlertTriangle size={13} /> 启动未完成 / 缺少真实依赖</div>
                    {container.lastError}
                  </div>
                )}

                {launchPlan && (
                  <div
                    className={`rounded-xl border p-3 text-[11px] space-y-1.5 ${
                      launchPlan.readyToBoot
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                        : 'border-amber-500/35 bg-amber-500/10 text-amber-100'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      {launchPlan.readyToBoot ? <CheckCircle2 size={14} className="text-emerald-400" /> : <AlertTriangle size={14} className="text-amber-400" />}
                      {launchPlan.readyToBoot ? '真实运行环境已就绪，可直接启动' : '尚缺真实运行引擎或系统镜像'}
                    </div>
                    {launchPlan.missingRequirements.length > 0 ? (
                      <ul className="list-disc pl-4 space-y-1 text-[11px] text-amber-200/90">
                        {launchPlan.missingRequirements.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    ) : (
                      <div className="font-mono text-[10px] text-emerald-300/90 break-all">{launchPlan.summary}</div>
                    )}
                  </div>
                )}

                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-[11px] leading-relaxed text-slate-300">
                  {familyMeta.realBootGuide.zh}
                </div>
              </div>

              <div className="mt-4 space-y-2">
                {launchPlan?.readyToBoot ? (
                  <button
                    onClick={() => onStart(container.id)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white shadow-lg shadow-emerald-600/25 hover:bg-emerald-500"
                  >
                    <Power size={15} /> 启动真实操作系统
                  </button>
                ) : (
                  <>
                    {container.runtime.backend === 'android-avd' && host?.androidSdk.sdkmanagerPath && (
                      <button
                        onClick={onQuickProvisionAndroid}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500"
                      >
                        <Download size={14} /> 一键下载安装真实 Android 15 模拟器与镜像
                      </button>
                    )}
                    {profile.family === 'harmonyos' && profile.huaweiOfferId && (
                      <button
                        onClick={() => onQuickDownloadHuawei(profile.huaweiOfferId!)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"
                      >
                        <Download size={14} /> 下载华为官方 HarmonyOS 7 固件包 (CDN)
                      </button>
                    )}
                    {container.runtime.backend === 'docker-redroid' && host?.virtualization.dockerDaemonRunning && (
                      <button
                        onClick={onQuickPullRedroid}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 py-2.5 text-xs font-semibold text-white hover:bg-sky-500"
                      >
                        <Download size={14} /> 拉取 redroid/redroid:15.0.0-latest 真实容器镜像
                      </button>
                    )}
                    <button
                      onClick={() => onStart(container.id)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                    >
                      <Power size={14} /> 重新检测并尝试启动
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Real Hardware Keys + Live Text Input Bar */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/90 px-2.5 py-1.5">
        {container.stage === 'running' || container.stage === 'booting' ? (
          <button
            onClick={() => onStop(container.id)}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/30"
          >
            <Power size={13} /> 关机
          </button>
        ) : (
          <button
            onClick={() => onStart(container.id)}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/30"
          >
            <Power size={13} /> 开机
          </button>
        )}

        <button onClick={() => onInput(container.id, { type: 'back' })} className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800" title="Back">
          <ArrowLeft size={14} />
        </button>
        <button onClick={() => onInput(container.id, { type: 'home' })} className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800" title="Home">
          <Home size={14} />
        </button>
        <button onClick={() => onInput(container.id, { type: 'recents' })} className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800" title="Recents">
          <Square size={13} />
        </button>
        <button onClick={() => onInput(container.id, { type: 'volume-up' })} className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800" title="Vol+">
          <Volume2 size={14} />
        </button>
        <button onClick={() => onInput(container.id, { type: 'volume-down' })} className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800" title="Vol-">
          <VolumeX size={14} />
        </button>
        {isFoldable && (
          <button
            onClick={() =>
              onUpdateHardware(container.id, {
                hingeAngle: container.hardware.hingeAngle < 60 ? 180 : container.hardware.hingeAngle > 140 ? 105 : 0,
              })
            }
            className="inline-flex items-center gap-1 rounded-lg bg-purple-500/20 px-2 py-1 text-xs text-purple-200 hover:bg-purple-500/30"
            title="Toggle real foldable hinge angle"
          >
            <Layers size={13} /> {container.hardware.hingeAngle}°
          </button>
        )}
        {container.stage === 'running' && container.activeAdbSerial && (
          <a
            href={`/api/containers/${container.id}/frame.png`}
            download={`${container.id}.png`}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
            title="Download real PNG screenshot"
          >
            <Camera size={14} />
          </a>
        )}
      </div>

      {isStreamingAdbOrSimctl && !compact && (
        <form onSubmit={sendTypedText} className="flex w-full max-w-sm gap-1.5">
          <input
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="输入文字发送到真机/模拟器..."
            className="flex-1 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
          />
          <button className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500">
            <Send size={12} /> 发送
          </button>
        </form>
      )}
    </div>
  );
};
