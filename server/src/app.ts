import cors from 'cors';
import express, { type Express } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import multer from 'multer';
import { WebSocketServer, WebSocket } from 'ws';
import { z } from 'zod';
import { RuntimeOrchestrator } from './backends/orchestrator.js';
import { getProfileById, OS_FAMILIES, resolveFoldGeometry, SYSTEM_PROFILES } from './catalog/systems.js';
import { detectHostCapabilities } from './host/detector.js';
import { inspectFirmwareBuffer } from './inspectors/firmwareInspector.js';
import { inspectPackageBuffer } from './inspectors/packageInspector.js';
import { ContainerStore } from './store/containerStore.js';
import type { HostCapabilities, InputEventPayload } from './types.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 128 * 1024 * 1024 },
});

export interface CreateAppOptions {
  dataDir: string;
  webDistDir?: string;
  seedDefaults?: boolean;
  fastBoot?: boolean;
  enableTelemetryTicker?: boolean;
}

export interface OmniMonyServerContext {
  app: Express;
  server: http.Server;
  wss: WebSocketServer;
  store: ContainerStore;
  orchestrator: RuntimeOrchestrator;
  close: () => Promise<void>;
}

const createContainerSchema = z.object({
  name: z.string().max(80).optional(),
  profileId: z.string().min(1),
  backend: z
    .enum(['sandbox', 'msh-native', 'qemu-kvm', 'qemu-whpx', 'linux-container', 'adb-bridge', 'darwin-bridge'])
    .optional(),
  firmwarePath: z.string().optional(),
  adbSerial: z.string().optional(),
  remoteDarwinHost: z.string().optional(),
  remoteDarwinUser: z.string().optional(),
  hingeAngle: z.number().min(0).max(180).optional(),
});

export function createOmniMonyServer(options: CreateAppOptions): OmniMonyServerContext {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const store = new ContainerStore(options.dataDir, {
    seedDefaults: options.seedDefaults,
    enableTelemetryTicker: options.enableTelemetryTicker,
  });
  const orchestrator = new RuntimeOrchestrator();

  let cachedHost: HostCapabilities | null = null;
  let hostCheckedAt = 0;

  async function getHost(forceRefresh = false): Promise<HostCapabilities> {
    if (!forceRefresh && cachedHost && Date.now() - hostCheckedAt < 15_000) {
      return cachedHost;
    }
    cachedHost = await detectHostCapabilities();
    hostCheckedAt = Date.now();
    return cachedHost;
  }

  function broadcast(payload: unknown): void {
    const raw = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  }

  store.on('container:changed', (container) => broadcast({ type: 'container:changed', container }));
  store.on('container:deleted', (info) => broadcast({ type: 'container:deleted', ...info }));
  store.on('log', (payload) => broadcast({ type: 'log', ...payload }));
  store.on('telemetry', (payload) => broadcast({ type: 'telemetry', ...payload }));

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'hello', containers: store.list(), timestamp: Date.now() }));
  });

  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  // ---- Health & Host Capabilities ----
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'OmniMony Control Plane',
      version: '1.0.0',
      containers: store.list().length,
      running: store.list().filter((c) => c.stage === 'running').length,
      uptimeSec: Math.round(process.uptime()),
    });
  });

  app.get('/api/host', async (req, res) => {
    const host = await getHost(req.query.refresh === '1');
    res.json(host);
  });

  // ---- Multi-OS Catalog ----
  app.get('/api/catalog', (_req, res) => {
    res.json({
      families: Object.values(OS_FAMILIES),
      profiles: SYSTEM_PROFILES,
    });
  });

  // ---- Containers CRUD ----
  app.get('/api/containers', (_req, res) => {
    const items = store.list().map((c) => ({
      ...c,
      geometry: resolveFoldGeometry(getProfileById(c.profileId), c.hardware.hingeAngle),
    }));
    res.json({ containers: items });
  });

  app.post('/api/containers', (req, res) => {
    const parsed = createContainerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid container payload', details: parsed.error.flatten() });
      return;
    }
    const rec = store.create(parsed.data);
    res.status(201).json({
      container: rec,
      geometry: resolveFoldGeometry(getProfileById(rec.profileId), rec.hardware.hingeAngle),
    });
  });

  app.get('/api/containers/:id', async (req, res) => {
    const c = store.get(req.params.id);
    if (!c) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    const host = await getHost();
    res.json({
      container: c,
      geometry: resolveFoldGeometry(getProfileById(c.profileId), c.hardware.hingeAngle),
      launchPlan: orchestrator.buildLaunchPlan(c, host),
    });
  });

  app.delete('/api/containers/:id', (req, res) => {
    orchestrator.stopExternal(req.params.id);
    const ok = store.delete(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/containers/:id/clone', (req, res) => {
    const cloned = store.clone(req.params.id, typeof req.body?.name === 'string' ? req.body.name : undefined);
    if (!cloned) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    res.status(201).json({ container: cloned });
  });

  // ---- Lifecycle ----
  app.post('/api/containers/:id/start', async (req, res) => {
    const c = store.get(req.params.id);
    if (!c) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    const host = await getHost();
    const { startedExternal, plan } = orchestrator.startExternalIfReady(c, host, (entry) => {
      store.appendLog(c.id, entry.level, entry.source, entry.tag, entry.message);
    });
    const updated = store.startBootSequence(c.id, plan.reason, Boolean(options.fastBoot));
    res.json({ container: updated, startedExternal, launchPlan: plan });
  });

  app.post('/api/containers/:id/stop', (req, res) => {
    orchestrator.stopExternal(req.params.id);
    const updated = store.stop(req.params.id);
    if (!updated) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    res.json({ container: updated });
  });

  app.post('/api/containers/:id/restart', async (req, res) => {
    orchestrator.stopExternal(req.params.id);
    store.stop(req.params.id);
    const updated = store.startBootSequence(req.params.id, 'Rebooting container...', Boolean(options.fastBoot));
    if (!updated) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    res.json({ container: updated });
  });

  app.post('/api/containers/:id/recovery', (req, res) => {
    orchestrator.stopExternal(req.params.id);
    const updated = store.enterRecovery(req.params.id);
    if (!updated) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    res.json({ container: updated });
  });

  // ---- Hardware, Fold Hinge, Identity, Runtime, UI State ----
  app.patch('/api/containers/:id/hardware', (req, res) => {
    const updated = store.updateHardware(req.params.id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    res.json({
      container: updated,
      geometry: resolveFoldGeometry(getProfileById(updated.profileId), updated.hardware.hingeAngle),
    });
  });

  app.patch('/api/containers/:id/identity', (req, res) => {
    const updated = store.updateIdentity(req.params.id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    res.json({ container: updated });
  });

  app.patch('/api/containers/:id/runtime', async (req, res) => {
    const updated = store.updateRuntime(req.params.id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    const host = await getHost();
    res.json({ container: updated, launchPlan: orchestrator.buildLaunchPlan(updated, host) });
  });

  app.patch('/api/containers/:id/ui', (req, res) => {
    const updated = store.setUiState(req.params.id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    res.json({ container: updated });
  });

  // ---- Input Injection & Multi-Device Sync Broadcast ----
  app.post('/api/containers/:id/input', async (req, res) => {
    const c = store.get(req.params.id);
    if (!c) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    const ev = req.body as InputEventPayload;
    const host = await getHost();
    let forwardedAdb = false;
    if (c.runtime.backend === 'adb-bridge' && host.tools['adb']?.available && c.runtime.adbSerial) {
      forwardedAdb = await orchestrator.sendAdbInput(host.tools['adb'].path || 'adb', c.runtime.adbSerial, ev);
    }

    if (ev.type === 'home') {
      store.setUiState(c.id, { activeAppId: null, controlCenterOpen: false });
    } else if (ev.type === 'power') {
      store.setUiState(c.id, { locked: !c.locked, controlCenterOpen: false });
    } else if (ev.type === 'volume-up') {
      store.updateHardware(c.id, { volume: Math.min(100, c.hardware.volume + 10) });
    } else if (ev.type === 'volume-down') {
      store.updateHardware(c.id, { volume: Math.max(0, c.hardware.volume - 10) });
    } else if (ev.type === 'three-finger') {
      store.setUiState(c.id, { controlCenterOpen: !c.controlCenterOpen });
    }
    store.appendLog(c.id, 'DEBUG', 'input', ev.type, `Input event ${ev.type}${ev.x != null ? ` (${Math.round(ev.x)},${Math.round(ev.y ?? 0)})` : ''}`);
    res.json({ ok: true, forwardedAdb, container: store.get(c.id) });
  });

  app.post('/api/sync/input', async (req, res) => {
    const { containerIds, event } = req.body as { containerIds?: string[]; event?: InputEventPayload };
    if (!Array.isArray(containerIds) || !event) {
      res.status(400).json({ error: 'containerIds[] and event are required' });
      return;
    }
    const results: Array<{ id: string; ok: boolean }> = [];
    for (const id of containerIds) {
      const c = store.get(id);
      if (!c) {
        results.push({ id, ok: false });
        continue;
      }
      if (event.type === 'home') store.setUiState(id, { activeAppId: null, controlCenterOpen: false });
      else if (event.type === 'power') store.setUiState(id, { locked: !c.locked });
      else if (event.type === 'volume-up') store.updateHardware(id, { volume: Math.min(100, c.hardware.volume + 10) });
      else if (event.type === 'volume-down') store.updateHardware(id, { volume: Math.max(0, c.hardware.volume - 10) });
      store.appendLog(id, 'DEBUG', 'sync-input', event.type, `Broadcast sync event: ${event.type}`);
      results.push({ id, ok: true });
    }
    res.json({ results });
  });

  // ---- Real ADB Screenshot Stream ----
  app.get('/api/containers/:id/adb-screen', async (req, res) => {
    const c = store.get(req.params.id);
    if (!c || !c.runtime.adbSerial) {
      res.status(404).json({ error: 'ADB device not configured for container' });
      return;
    }
    const host = await getHost();
    if (!host.tools['adb']?.available) {
      res.status(503).json({ error: 'ADB binary not available on host' });
      return;
    }
    const png = await orchestrator.captureAdbScreenshot(host.tools['adb'].path || 'adb', c.runtime.adbSerial);
    if (!png) {
      res.status(502).json({ error: 'Failed to capture screen from ADB device' });
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store');
    res.send(png);
  });

  // ---- Apple Xcode Foldable Profile Export ----
  app.get('/api/containers/:id/darwin-profile', (req, res) => {
    const c = store.get(req.params.id);
    if (!c) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    const profile = orchestrator.generateAppleFoldXcodeProfile(c);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${profile.fileName}"`);
    res.send(profile.content);
  });

  // ---- Shell, Logs, Virtual FS ----
  app.post('/api/containers/:id/shell', async (req, res) => {
    const c = store.get(req.params.id);
    if (!c) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    const cmd = String(req.body?.command ?? '');
    const host = await getHost();
    const result = await orchestrator.executeShell(c, host, cmd);
    store.appendLog(c.id, 'DEBUG', 'shell', 'exec', `$ ${cmd}`);
    res.json(result);
  });

  app.get('/api/containers/:id/logs', (req, res) => {
    const c = store.get(req.params.id);
    if (!c) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    const limit = Math.min(500, Math.max(10, Number(req.query.limit) || 200));
    res.json({ logs: store.getLogs(c.id, limit) });
  });

  app.post('/api/containers/:id/files', (req, res) => {
    const filePath = String(req.body?.path ?? '');
    const content = String(req.body?.content ?? '');
    if (!filePath) {
      res.status(400).json({ error: 'path is required' });
      return;
    }
    const entry = store.upsertVirtualFile(req.params.id, filePath, content);
    if (!entry) {
      res.status(400).json({ error: 'Container not found or invalid path' });
      return;
    }
    res.status(201).json({ file: entry });
  });

  app.delete('/api/containers/:id/files', (req, res) => {
    const filePath = String(req.query.path ?? '');
    const ok = store.deleteVirtualFile(req.params.id, filePath);
    if (!ok) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    res.json({ deleted: true });
  });

  // ---- Snapshots & Portable Bundle Export/Import ----
  app.post('/api/containers/:id/snapshots', (req, res) => {
    const snap = store.createSnapshot(
      req.params.id,
      String(req.body?.name ?? ''),
      String(req.body?.note ?? '')
    );
    if (!snap) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    res.status(201).json({ snapshot: snap });
  });

  app.post('/api/containers/:id/snapshots/:snapId/restore', (req, res) => {
    const updated = store.restoreSnapshot(req.params.id, req.params.snapId);
    if (!updated) {
      res.status(404).json({ error: 'Container or snapshot not found' });
      return;
    }
    res.json({ container: updated });
  });

  app.delete('/api/containers/:id/snapshots/:snapId', (req, res) => {
    const ok = store.deleteSnapshot(req.params.id, req.params.snapId);
    if (!ok) {
      res.status(404).json({ error: 'Snapshot not found' });
      return;
    }
    res.json({ deleted: true });
  });

  app.get('/api/containers/:id/export', (req, res) => {
    const bundle = store.exportBundle(req.params.id);
    if (!bundle) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    res.json(bundle);
  });

  app.post('/api/containers/import', (req, res) => {
    const created = store.importBundle(req.body);
    if (!created) {
      res.status(400).json({ error: 'Invalid omnimony.bundle.v1 payload' });
      return;
    }
    res.status(201).json({ container: created });
  });

  // ---- Apps & Universal Package / Firmware Inspection ----
  app.post('/api/packages/inspect', upload.single('file'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Upload a .hap, .hsp, .apk, .xapk, or .ipa file in field "file".' });
      return;
    }
    const result = inspectPackageBuffer(req.file.originalname, req.file.buffer);
    res.json({ inspection: result });
  });

  app.post('/api/containers/:id/apps/install', upload.single('file'), (req, res) => {
    const c = store.get(String(req.params.id));
    if (!c) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Package file is required' });
      return;
    }
    const inspection = inspectPackageBuffer(req.file.originalname, req.file.buffer);
    const appRec = store.installInspectedPackage(c.id, inspection);
    res.status(201).json({ inspection, app: appRec, container: store.get(c.id) });
  });

  app.delete('/api/containers/:id/apps/:appId', (req, res) => {
    const ok = store.uninstallApp(req.params.id, req.params.appId);
    if (!ok) {
      res.status(400).json({ error: 'Cannot uninstall system app or app not found' });
      return;
    }
    res.json({ deleted: true, container: store.get(req.params.id) });
  });

  app.post('/api/firmware/inspect', upload.single('file'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Upload a firmware header/archive in field "file".' });
      return;
    }
    const result = inspectFirmwareBuffer(req.file.originalname, req.file.buffer);
    res.json({ inspection: result });
  });

  // ---- Serve Built Web Studio in Production / Desktop / Docker ----
  if (options.webDistDir && fs.existsSync(options.webDistDir)) {
    app.use(express.static(options.webDistDir));
    app.get(/^(?!\/api|\/ws).*/, (_req, res) => {
      res.sendFile(path.join(options.webDistDir!, 'index.html'));
    });
  }

  return {
    app,
    server,
    wss,
    store,
    orchestrator,
    close: async () => {
      store.dispose();
      for (const c of store.list()) orchestrator.stopExternal(c.id);
      for (const client of wss.clients) client.close();
      wss.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
