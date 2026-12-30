import React, { useState } from 'react';
import { CheckCircle2, FileArchive, HardDrive, Package, ShieldAlert, ShieldCheck, Upload } from 'lucide-react';
import { api } from '../api';
import type { ContainerRecord, FirmwareInspectionResult, PackageInspectionResult } from '../types';

interface Props {
  containers: ContainerRecord[];
  t: (key: string) => string;
  onRefresh: () => void;
}

export const PackageStudioView: React.FC<Props> = ({ containers, t, onRefresh }) => {
  const [pkgResult, setPkgResult] = useState<PackageInspectionResult | null>(null);
  const [pkgFile, setPkgFile] = useState<File | null>(null);
  const [fwResult, setFwResult] = useState<FirmwareInspectionResult | null>(null);
  const [targetContainerId, setTargetContainerId] = useState(containers[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const onInspectPackage = async (file: File) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await api.inspectPackage(file);
      setPkgResult(res.inspection);
      setPkgFile(file);
    } catch (err) {
      setBanner(`Package parse error: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const onInspectFirmware = async (file: File) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await api.inspectFirmware(file);
      setFwResult(res.inspection);
    } catch (err) {
      setBanner(`Firmware parse error: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const installToTarget = async () => {
    if (!pkgFile || !targetContainerId) return;
    setBusy(true);
    try {
      const res = await api.installPackage(targetContainerId, pkgFile);
      setBanner(`Installed ${res.inspection.appName} into container ${targetContainerId}`);
      onRefresh();
    } catch (err) {
      setBanner(`Install error: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-white">{t('pkgStudioTitle')}</h1>
          <p className="mt-1 text-xs text-slate-400">{t('pkgStudioDesc')}</p>
        </div>

        {banner && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-4 py-2.5 text-xs text-emerald-200">
            {banner}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* App Package Analyzer */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Package size={16} className="text-indigo-400" /> App Package Inspector (.hap / .apk / .ipa)
            </div>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-700 bg-slate-950/60 p-7 text-center transition hover:border-indigo-500">
              <Upload size={22} className="text-indigo-400" />
              <span className="text-xs text-slate-300">{t('dropPackage')}</span>
              <span className="text-[11px] text-slate-500">
                HarmonyOS HAP/HSP · Android/HyperOS/OriginOS/ColorOS APK · Apple iOS/Fold IPA
              </span>
              <input
                type="file"
                accept=".hap,.hsp,.apk,.xapk,.ipa,.zip"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onInspectPackage(f);
                }}
                className="hidden"
              />
            </label>

            {pkgResult && (
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{pkgResult.appName}</span>
                  <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 font-mono text-[10px] uppercase text-indigo-300">
                    {pkgResult.format}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-slate-300">
                  <div>Package: {pkgResult.packageName}</div>
                  <div>Version: {pkgResult.versionName}</div>
                  <div>Arch: {pkgResult.architectures.join(', ') || 'universal'}</div>
                  <div>Entries: {pkgResult.entryCount}</div>
                </div>
                <div className="flex items-start gap-1.5 text-[11px]">
                  {pkgResult.signed ? (
                    <ShieldCheck size={14} className="shrink-0 text-emerald-400" />
                  ) : (
                    <ShieldAlert size={14} className="shrink-0 text-amber-400" />
                  )}
                  <span className="text-slate-300">{pkgResult.signatureNotes}</span>
                </div>
                {Object.keys(pkgResult.highlights).length > 0 && (
                  <div className="rounded-lg bg-slate-900 p-2 font-mono text-[10px] text-slate-300 space-y-0.5">
                    {Object.entries(pkgResult.highlights).map(([k, v]) => (
                      <div key={k}><span className="text-slate-500">{k}:</span> {v}</div>
                    ))}
                  </div>
                )}
                {containers.length > 0 && (
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                    <select
                      value={targetContainerId}
                      onChange={(e) => setTargetContainerId(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs"
                    >
                      {containers.map((c) => (
                        <option key={c.id} value={c.id}>{c.name} ({c.family})</option>
                      ))}
                    </select>
                    <button
                      disabled={busy}
                      onClick={installToTarget}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-500"
                    >
                      Install
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Firmware Archive Analyzer */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <FileArchive size={16} className="text-purple-400" /> System Firmware Inspector
            </div>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-700 bg-slate-950/60 p-7 text-center transition hover:border-purple-500">
              <HardDrive size={22} className="text-purple-400" />
              <span className="text-xs text-slate-300">{t('dropFirmware')}</span>
              <span className="text-[11px] text-slate-500">
                Huawei UPDATE.APP / OTA ZIP · Android payload.bin / GSI .img · Apple .ipsw
              </span>
              <input
                type="file"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onInspectFirmware(f);
                }}
                className="hidden"
              />
            </label>

            {fwResult && (
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white truncate">{fwResult.fileName}</span>
                  <span className="rounded-full bg-purple-500/20 px-2.5 py-0.5 font-mono text-[10px] text-purple-200">
                    {fwResult.format}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-slate-300">
                  <div>OS Family: {fwResult.detectedFamily}</div>
                  <div>QEMU Direct: {fwResult.canBootDirectlyWithQemu ? 'YES' : 'Extract first'}</div>
                  {fwResult.version && <div>Version: {fwResult.version}</div>}
                  {fwResult.deviceModel && <div>Model: {fwResult.deviceModel}</div>}
                </div>
                <div className="space-y-1 text-[11px] text-slate-300">
                  {fwResult.notes.map((n, i) => (
                    <div key={i} className="flex items-start gap-1.5">
                      <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-400" />
                      <span>{n}</span>
                    </div>
                  ))}
                </div>
                {fwResult.partitions.length > 0 && (
                  <div className="max-h-32 overflow-y-auto rounded-lg bg-slate-900 p-2 font-mono text-[10px] text-slate-400 space-y-0.5">
                    {fwResult.partitions.map((p, i) => (
                      <div key={i} className="flex justify-between">
                        <span>{p.name}</span>
                        <span>{p.size != null ? `${(p.size / (1024 * 1024)).toFixed(2)} MB` : ''}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
