import React, { useState } from 'react';
import { Check, Layers, Laptop, Smartphone, Tablet, X } from 'lucide-react';
import type { BackendId, OsFamilyId, OsFamilyMeta, SystemProfile } from '../types';

interface Props {
  open: boolean;
  families: OsFamilyMeta[];
  profiles: SystemProfile[];
  onClose: () => void;
  onCreate: (payload: { name: string; profileId: string; backend: BackendId; hingeAngle: number }) => Promise<void>;
}

export const CreateContainerModal: React.FC<Props> = ({ open, families, profiles, onClose, onCreate }) => {
  const [selectedFamily, setSelectedFamily] = useState<OsFamilyId | 'all'>('all');
  const [foldablesOnly, setFoldablesOnly] = useState(false);
  const [selectedProfileId, setSelectedProfileId] = useState(profiles[0]?.id ?? 'google-pixel9-pro-aosp');
  const [name, setName] = useState('');
  const [backend, setBackend] = useState<BackendId>('android-avd');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const filtered = profiles.filter((p) => {
    if (selectedFamily !== 'all' && p.family !== selectedFamily) return false;
    if (foldablesOnly && p.formFactor !== 'foldable-book' && p.formFactor !== 'trifold') return false;
    return true;
  });

  const activeProfile = profiles.find((p) => p.id === selectedProfileId) ?? filtered[0] ?? profiles[0];
  const activeFamily = families.find((f) => f.id === activeProfile?.family);

  const selectProfile = (p: SystemProfile) => {
    setSelectedProfileId(p.id);
    setName(p.name);
    const fm = families.find((f) => f.id === p.family);
    if (fm) setBackend(fm.defaultBackend);
  };

  const submit = async () => {
    if (!activeProfile) return;
    setSubmitting(true);
    try {
      await onCreate({
        name: name.trim() || activeProfile.name,
        profileId: activeProfile.id,
        backend,
        hingeAngle: 180,
      });
      setName('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-white">新建真实手机系统实例</h2>
            <p className="text-xs text-slate-400">
              全部基于真实运行引擎（Android WHPX/KVM · QEMU RFB · Docker Redroid · Droidmony msh · ADB · macOS simctl）
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 bg-slate-900/50 px-5 py-2.5 text-xs">
          <button
            onClick={() => setSelectedFamily('all')}
            className={`rounded-full px-3 py-1 font-medium ${selectedFamily === 'all' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-300'}`}
          >
            全部 ({profiles.length})
          </button>
          {families.map((f) => (
            <button
              key={f.id}
              onClick={() => setSelectedFamily(f.id)}
              className={`rounded-full px-3 py-1 font-medium ${selectedFamily === f.id ? 'text-white' : 'bg-slate-800 text-slate-300'}`}
              style={selectedFamily === f.id ? { backgroundColor: f.accentColor } : undefined}
            >
              {f.vendor} {f.name}
            </button>
          ))}
          <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 text-purple-300">
            <input type="checkbox" checked={foldablesOnly} onChange={(e) => setFoldablesOnly(e.target.checked)} className="accent-purple-500" />
            仅看折叠屏
          </label>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => {
            const fm = families.find((f) => f.id === p.family);
            const selected = activeProfile?.id === p.id;
            return (
              <button
                key={p.id}
                onClick={() => selectProfile(p)}
                className={`flex flex-col rounded-xl border p-3.5 text-left transition ${
                  selected ? 'border-indigo-400 bg-indigo-500/15 ring-1 ring-indigo-400/50' : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-md px-2 py-0.5 text-[10px] font-bold text-white" style={{ backgroundColor: fm?.accentColor ?? '#6366f1' }}>
                    {fm?.vendor} {fm?.name}
                  </span>
                  {selected && <Check size={15} className="text-indigo-300" />}
                </div>
                <div className="mt-2 font-semibold text-sm text-white">{p.name}</div>
                <div className="text-[11px] text-slate-400">{p.osVersion}</div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-slate-400">
                  <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5">
                    {p.formFactor === 'desktop' ? <Laptop size={10} /> : p.formFactor === 'tablet' ? <Tablet size={10} /> : p.formFactor === 'phone' ? <Smartphone size={10} /> : <Layers size={10} className="text-purple-300" />}
                    {p.formFactor}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5">{p.display.width}×{p.display.height}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5">{p.arch}</span>
                </div>
              </button>
            );
          })}
        </div>

        {activeProfile && activeFamily && (
          <div className="border-t border-slate-800 bg-slate-900/80 px-5 py-3.5 space-y-2.5">
            <div className="text-[11px] text-slate-300">{activeFamily.realBootGuide.zh}</div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={activeProfile.name}
                className="min-w-[200px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
              />
              <select
                value={backend}
                onChange={(e) => setBackend(e.target.value as BackendId)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
              >
                {activeFamily.supportedBackends.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
              <button onClick={onClose} className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800">
                取消
              </button>
              <button disabled={submitting} onClick={submit} className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500">
                创建真实设备
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
