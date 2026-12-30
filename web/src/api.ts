import type {
  BackendLaunchPlan,
  ContainerRecord,
  FirmwareInspectionResult,
  HostCapabilities,
  LogEntry,
  OsFamilyMeta,
  PackageInspectionResult,
  SystemProfile,
} from './types';

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: init?.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => jsonFetch<{ status: string; version: string; containers: number; running: number }>('/api/health'),
  host: (refresh = false) => jsonFetch<HostCapabilities>(`/api/host${refresh ? '?refresh=1' : ''}`),
  catalog: () => jsonFetch<{ families: OsFamilyMeta[]; profiles: SystemProfile[] }>('/api/catalog'),
  containers: () => jsonFetch<{ containers: ContainerRecord[] }>('/api/containers'),
  containerDetail: (id: string) =>
    jsonFetch<{ container: ContainerRecord; launchPlan: BackendLaunchPlan }>(`/api/containers/${id}`),
  createContainer: (payload: Record<string, unknown>) =>
    jsonFetch<{ container: ContainerRecord }>('/api/containers', { method: 'POST', body: JSON.stringify(payload) }),
  deleteContainer: (id: string) => jsonFetch<{ deleted: boolean }>(`/api/containers/${id}`, { method: 'DELETE' }),
  cloneContainer: (id: string, name?: string) =>
    jsonFetch<{ container: ContainerRecord }>(`/api/containers/${id}/clone`, {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  start: (id: string) =>
    jsonFetch<{ container: ContainerRecord; launchPlan: BackendLaunchPlan }>(`/api/containers/${id}/start`, {
      method: 'POST',
    }),
  stop: (id: string) => jsonFetch<{ container: ContainerRecord }>(`/api/containers/${id}/stop`, { method: 'POST' }),
  restart: (id: string) =>
    jsonFetch<{ container: ContainerRecord }>(`/api/containers/${id}/restart`, { method: 'POST' }),
  recovery: (id: string) =>
    jsonFetch<{ container: ContainerRecord }>(`/api/containers/${id}/recovery`, { method: 'POST' }),
  updateHardware: (id: string, patch: Record<string, unknown>) =>
    jsonFetch<{ container: ContainerRecord }>(`/api/containers/${id}/hardware`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  updateIdentity: (id: string, patch: Record<string, unknown>) =>
    jsonFetch<{ container: ContainerRecord }>(`/api/containers/${id}/identity`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  updateRuntime: (id: string, patch: Record<string, unknown>) =>
    jsonFetch<{ container: ContainerRecord; launchPlan: BackendLaunchPlan }>(`/api/containers/${id}/runtime`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  updateUi: (id: string, patch: Record<string, unknown>) =>
    jsonFetch<{ container: ContainerRecord }>(`/api/containers/${id}/ui`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  sendInput: (id: string, event: Record<string, unknown>) =>
    jsonFetch<{ ok: boolean; container: ContainerRecord }>(`/api/containers/${id}/input`, {
      method: 'POST',
      body: JSON.stringify(event),
    }),
  syncInput: (containerIds: string[], event: Record<string, unknown>) =>
    jsonFetch<{ results: Array<{ id: string; ok: boolean }> }>('/api/sync/input', {
      method: 'POST',
      body: JSON.stringify({ containerIds, event }),
    }),
  shell: (id: string, command: string) =>
    jsonFetch<{ command: string; exitCode: number; stdout: string; stderr: string; cwd: string }>(
      `/api/containers/${id}/shell`,
      { method: 'POST', body: JSON.stringify({ command }) }
    ),
  logs: (id: string) => jsonFetch<{ logs: LogEntry[] }>(`/api/containers/${id}/logs`),
  upsertFile: (id: string, path: string, content: string) =>
    jsonFetch<{ file: unknown }>(`/api/containers/${id}/files`, {
      method: 'POST',
      body: JSON.stringify({ path, content }),
    }),
  createSnapshot: (id: string, name: string, note = '') =>
    jsonFetch<{ snapshot: unknown }>(`/api/containers/${id}/snapshots`, {
      method: 'POST',
      body: JSON.stringify({ name, note }),
    }),
  restoreSnapshot: (id: string, snapId: string) =>
    jsonFetch<{ container: ContainerRecord }>(`/api/containers/${id}/snapshots/${snapId}/restore`, { method: 'POST' }),
  deleteSnapshot: (id: string, snapId: string) =>
    jsonFetch<{ deleted: boolean }>(`/api/containers/${id}/snapshots/${snapId}`, { method: 'DELETE' }),
  exportBundle: (id: string) => jsonFetch<Record<string, unknown>>(`/api/containers/${id}/export`),
  importBundle: (bundle: unknown) =>
    jsonFetch<{ container: ContainerRecord }>('/api/containers/import', {
      method: 'POST',
      body: JSON.stringify(bundle),
    }),
  inspectPackage: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return jsonFetch<{ inspection: PackageInspectionResult }>('/api/packages/inspect', { method: 'POST', body: fd });
  },
  installPackage: (id: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return jsonFetch<{ inspection: PackageInspectionResult; container: ContainerRecord }>(
      `/api/containers/${id}/apps/install`,
      { method: 'POST', body: fd }
    );
  },
  uninstallApp: (id: string, appId: string) =>
    jsonFetch<{ deleted: boolean; container: ContainerRecord }>(`/api/containers/${id}/apps/${appId}`, {
      method: 'DELETE',
    }),
  inspectFirmware: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return jsonFetch<{ inspection: FirmwareInspectionResult }>('/api/firmware/inspect', { method: 'POST', body: fd });
  },
};
