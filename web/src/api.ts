import type {
  BackendLaunchPlan,
  ContainerRecord,
  FirmwareInspectionResult,
  HostCapabilities,
  HuaweiFirmwareOffer,
  LogEntry,
  OsFamilyMeta,
  PackageInspectionResult,
  ProvisionJob,
  SystemProfile,
} from './types';

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: init?.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    ...init,
  });
  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  health: () => jsonFetch<{ status: string; mode: string; version: string; containers: number; running: number }>('/api/health'),
  host: (refresh = false) => jsonFetch<HostCapabilities>(`/api/host${refresh ? '?refresh=1' : ''}`),
  catalog: () =>
    jsonFetch<{ families: OsFamilyMeta[]; profiles: SystemProfile[]; huaweiOffers: HuaweiFirmwareOffer[] }>('/api/catalog'),
  containers: () => jsonFetch<{ containers: ContainerRecord[] }>('/api/containers'),
  containerDetail: (id: string) =>
    jsonFetch<{ container: ContainerRecord; launchPlan: BackendLaunchPlan }>(`/api/containers/${id}`),
  createContainer: (payload: Record<string, unknown>) =>
    jsonFetch<{ container: ContainerRecord; launchPlan: BackendLaunchPlan }>('/api/containers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteContainer: (id: string) => jsonFetch<{ deleted: boolean }>(`/api/containers/${id}`, { method: 'DELETE' }),
  start: (id: string) =>
    jsonFetch<{ container: ContainerRecord; launchPlan: BackendLaunchPlan }>(`/api/containers/${id}/start`, {
      method: 'POST',
    }),
  stop: (id: string) => jsonFetch<{ container: ContainerRecord }>(`/api/containers/${id}/stop`, { method: 'POST' }),
  updateHardware: (id: string, patch: Record<string, unknown>) =>
    jsonFetch<{ container: ContainerRecord; hardwareApply?: { applied: boolean; note: string } }>(
      `/api/containers/${id}/hardware`,
      { method: 'PATCH', body: JSON.stringify(patch) }
    ),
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
  sendInput: (id: string, event: Record<string, unknown>) =>
    jsonFetch<{ ok: boolean }>(`/api/containers/${id}/input`, {
      method: 'POST',
      body: JSON.stringify(event),
    }),
  shell: (id: string, command: string) =>
    jsonFetch<{ command: string; exitCode: number; stdout: string; stderr: string }>(
      `/api/containers/${id}/shell`,
      { method: 'POST', body: JSON.stringify({ command }) }
    ),
  logs: (id: string) => jsonFetch<{ logs: LogEntry[] }>(`/api/containers/${id}/logs`),
  provisionJobs: () => jsonFetch<{ jobs: ProvisionJob[] }>('/api/provision/jobs'),
  provisionAndroidSdk: (packages?: string[]) =>
    jsonFetch<{ job: ProvisionJob }>('/api/provision/android-sdk', {
      method: 'POST',
      body: JSON.stringify({ packages }),
    }),
  provisionHuaweiFirmware: (offerId: string) =>
    jsonFetch<{ job: ProvisionJob; destPath: string }>('/api/provision/huawei-firmware', {
      method: 'POST',
      body: JSON.stringify({ offerId }),
    }),
  provisionDockerRedroid: (image?: string) =>
    jsonFetch<{ job: ProvisionJob }>('/api/provision/docker-redroid', {
      method: 'POST',
      body: JSON.stringify({ image }),
    }),
  inspectPackage: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return jsonFetch<{ inspection: PackageInspectionResult }>('/api/packages/inspect', { method: 'POST', body: fd });
  },
  installPackage: (id: string, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return jsonFetch<{ inspection: PackageInspectionResult; install: { ok: boolean; output: string } }>(
      `/api/containers/${id}/apps/install`,
      { method: 'POST', body: fd }
    );
  },
  inspectFirmware: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return jsonFetch<{ inspection: FirmwareInspectionResult }>('/api/firmware/inspect', { method: 'POST', body: fd });
  },
};
