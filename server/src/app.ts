import { spawn } from 'node:child_process';
import cors from 'cors';
import express, { type Express } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import multer from 'multer';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import { RuntimeOrchestrator } from './backends/orchestrator.js';
import { getProfileById, OS_FAMILIES, resolveFoldGeometry, SYSTEM_PROFILES } from './catalog/systems.js';
import { detectHostCapabilities } from './host/detector.js';
import { inspectFirmwareBuffer } from './inspectors/firmwareInspector.js';
import { inspectPackageBuffer } from './inspectors/packageInspector.js';
import { runSdkManagerInstall } from './provisioner/androidProvisioner.js';
import { downloadHuaweiFirmware, HUAWEI_HARMONYOS_OFFERS } from './provisioner/huaweiFirmware.js';
import { ContainerStore } from './store/containerStore.js';
import { captureAdbPngFrame, captureSimctlPngFrame, streamRealFrames } from './streaming/adbStream.js';
import { attachVncWebSocketProxy } from './streaming/vncProxy.js';
import type { HostCapabilities, InputEventPayload } from './types.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 256 * 1024 * 1024 },
});

export interface CreateAppOptions {
  dataDir: string;
  webDistDir?: string;
  seedDefaults?: boolean;
}

export interface OmniMonyServerContext {
  app: Express;
  server: http.Server;
  wssEvents: WebSocketServer;
  wssVnc: WebSocketServer;
  store: ContainerStore;
  orchestrator: RuntimeOrchestrator;
  close: () => Promise<void>;
}

const createContainerSchema = z.object({
  name: z.string().max(100).optional(),
  profileId: z.string().min(1),
  backend: z
    .enum(['android-avd', 'qemu-system', 'docker-redroid', 'msh-native', 'adb-bridge', 'darwin-simctl'])
    .optional(),
  systemImageId: z.string().optional(),
  customSystemImgPath: z.string().optional(),
  firmwarePath: z.string().optional(),
  kernelPath: z.string().optional(),
  dtbPath: z.string().optional(),
  initrdPath: z.string().optional(),
  qemuBinary: z.string().optional(),
  qemuMachine: z.string().optional(),
  dockerImage: z.string().optional(),
  adbSerial: z.string().optional(),
  remoteDarwinHost: z.string().optional(),
  remoteDarwinUser: z.string().optional(),
  remoteDarwinUdid: z.string().optional(),
  hingeAngle: z.number().min(0).max(180).optional(),
});

export function createOmniMonyServer(options: CreateAppOptions): OmniMonyServerContext {
  const app = express();
  const server = http.createServer(app);
  const wssEvents = new WebSocketServer({ noServer: true });
  const wssVnc = new WebSocketServer({ noServer: true });

  const avdHome = path.join(options.dataDir, 'avd');
  const firmwareDir = path.join(options.dataDir, 'firmware');
  fs.mkdirSync(avdHome, { recursive: true });
  fs.mkdirSync(firmwareDir, { recursive: true });

  const store = new ContainerStore(options.dataDir, { seedDefaults: options.seedDefaults });
  const orchestrator = new RuntimeOrchestrator();

  // Route WebSocket upgrades cleanly between /ws (events) and /ws/vnc/:id (raw RFB VNC proxy)
  server.on('upgrade', (req, socket, head) => {
    const urlPath = req.url || '';
    if (urlPath.startsWith('/ws/vnc/')) {
      wssVnc.handleUpgrade(req, socket, head, (ws) => {
        wssVnc.emit('connection', ws, req);
      });
    } else if (urlPath === '/ws' || urlPath.startsWith('/ws?')) {
      wssEvents.handleUpgrade(req, socket, head, (ws) => {
        wssEvents.emit('connection', ws, req);
      });
    } else {
      socket.destroy();
    }
  });

  attachVncWebSocketProxy(wssVnc, (containerId) => {
    const c = store.get(containerId);
    if (!c) return null;
    if (c.activeVncPort) {
      return { host: c.runtime.remoteVncHost || '127.0.0.1', port: c.activeVncPort };
    }
    return null;
  });

  let cachedHost: HostCapabilities | null = null;
  let hostCheckedAt = 0;

  async function getHost(forceRefresh = false): Promise<HostCapabilities> {
    if (!forceRefresh && cachedHost && Date.now() - hostCheckedAt < 10_000) {
      return cachedHost;
    }
    cachedHost = await detectHostCapabilities(avdHome);
    hostCheckedAt = Date.now();
    return cachedHost;
  }

  function broadcast(payload: unknown): void {
    const raw = JSON.stringify(payload);
    for (const client of wssEvents.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(raw);
    }
  }

  store.on('container:changed', (container) => broadcast({ type: 'container:changed', container }));
  store.on('container:deleted', (info) => broadcast({ type: 'container:deleted', ...info }));
  store.on('log', (payload) => broadcast({ type: 'log', ...payload }));
  store.on('job:changed', (job) => broadcast({ type: 'job:changed', job }));

  wssEvents.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'hello', containers: store.list(), jobs: store.listJobs(), timestamp: Date.now() }));
  });

  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  // ---- Health & Host Diagnostics ----
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      mode: 'real-os-only',
      service: 'OmniMony Real Mobile OS Runtime',
      version: '2.0.0',
      containers: store.list().length,
      running: store.list().filter((c) => c.stage === 'running').length,
      uptimeSec: Math.round(process.uptime()),
    });
  });

  app.get('/api/host', async (req, res) => {
    const host = await getHost(req.query.refresh === '1');
    res.json(host);
  });

  app.get('/api/catalog', (_req, res) => {
    res.json({
      families: Object.values(OS_FAMILIES),
      profiles: SYSTEM_PROFILES,
      huaweiOffers: HUAWEI_HARMONYOS_OFFERS,
    });
  });

  // ---- Real Engine & Firmware Provisioners ----
  app.get('/api/provision/jobs', (_req, res) => {
    res.json({ jobs: store.listJobs() });
  });

  app.post('/api/provision/android-sdk', async (req, res) => {
    const host = await getHost(true);
    const sdk = host.androidSdk;
    if (!sdk.sdkRoot || !sdk.sdkmanagerPath) {
      res.status(400).json({ error: 'Android SDK cmdline-tools (sdkmanager) not found on host.' });
      return;
    }
    const packages: string[] = Array.isArray(req.body?.packages) && req.body.packages.length > 0
      ? req.body.packages.map(String)
      : ['emulator', 'system-images;android-35;google_apis;x86_64'];

    const job = store.createJob('android-emulator', `Install Android SDK packages: ${packages.join(', ')}`);
    res.status(202).json({ job });

    void runSdkManagerInstall({
      sdkmanagerPath: sdk.sdkmanagerPath,
      sdkRoot: sdk.sdkRoot,
      packages,
      onProgress: (pct, line) => {
        store.updateJob(job.id, { progress: pct >= 0 ? pct : job.progress, message: line.slice(0, 140) }, line);
      },
    }).then(async (result) => {
      cachedHost = null;
      store.updateJob(
        job.id,
        {
          status: result.ok ? 'completed' : 'failed',
          progress: result.ok ? 100 : job.progress,
          message: result.ok ? 'Android SDK Emulator & System Image installed and ready to boot!' : `sdkmanager exited with code ${result.exitCode}`,
          finishedAt: new Date().toISOString(),
        }
      );
    });
  });

  app.post('/api/provision/huawei-firmware', (req, res) => {
    const offerId = String(req.body?.offerId || 'pura70-7.0.0.107');
    const offer = HUAWEI_HARMONYOS_OFFERS.find((o) => o.id === offerId);
    if (!offer) {
      res.status(404).json({ error: `Unknown Huawei offer: ${offerId}` });
      return;
    }
    const destPath = path.join(firmwareDir, `${offer.id}.zip`);
    const job = store.createJob('huawei-harmonyos', `Download ${offer.name} (${(offer.sizeBytes / 1e9).toFixed(2)} GB)`);
    res.status(202).json({ job, destPath });

    void downloadHuaweiFirmware({
      url: offer.url,
      destPath,
      onProgress: (down, total, pct) => {
        const msg = `${(down / 1e6).toFixed(1)} MB / ${(total / 1e6).toFixed(1)} MB (${pct}%)`;
        store.updateJob(job.id, { progress: pct, message: msg });
      },
    })
      .then((info) => {
        store.updateJob(
          job.id,
          {
            status: 'completed',
            progress: 100,
            outputPath: info.path,
            message: `Downloaded to ${info.path}`,
            finishedAt: new Date().toISOString(),
          },
          `Saved ${info.path} (${info.sizeBytes} bytes)`
        );
      })
      .catch((err) => {
        store.updateJob(
          job.id,
          {
            status: 'failed',
            message: String(err),
            finishedAt: new Date().toISOString(),
          },
          String(err)
        );
      });
  });

  app.post('/api/provision/docker-redroid', async (req, res) => {
    const host = await getHost(true);
    if (!host.virtualization.dockerDaemonRunning) {
      res.status(400).json({ error: 'Docker daemon is not running on this host.' });
      return;
    }
    const image = String(req.body?.image || 'redroid/redroid:15.0.0-latest');
    const job = store.createJob('docker-redroid-pull', `Docker pull ${image}`);
    res.status(202).json({ job });

    const proc = spawn(host.tools['docker']?.path || 'docker', ['pull', image], { windowsHide: true });
    proc.stdout?.on('data', (c: Buffer) => {
      const line = c.toString('utf8').trim();
      if (line) store.updateJob(job.id, { message: line.slice(0, 140) }, line);
    });
    proc.stderr?.on('data', (c: Buffer) => {
      const line = c.toString('utf8').trim();
      if (line) store.updateJob(job.id, { message: line.slice(0, 140) }, line);
    });
    proc.on('close', (code) => {
      store.updateJob(job.id, {
        status: code === 0 ? 'completed' : 'failed',
        progress: code === 0 ? 100 : 0,
        message: code === 0 ? `Pulled ${image} successfully` : `docker pull failed (exit ${code})`,
        finishedAt: new Date().toISOString(),
      });
    });
  });

  // ---- Containers CRUD ----
  app.get('/api/containers', async (_req, res) => {
    const host = await getHost();
    const items = store.list().map((c) => ({
      ...c,
      geometry: resolveFoldGeometry(getProfileById(c.profileId), c.hardware.hingeAngle),
      launchPlan: orchestrator.buildLaunchPlan(c, host, avdHome),
    }));
    res.json({ containers: items });
  });

  app.post('/api/containers', async (req, res) => {
    const parsed = createContainerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid container payload', details: parsed.error.flatten() });
      return;
    }
    const rec = store.create(parsed.data);
    const host = await getHost();
    res.status(201).json({
      container: rec,
      geometry: resolveFoldGeometry(getProfileById(rec.profileId), rec.hardware.hingeAngle),
      launchPlan: orchestrator.buildLaunchPlan(rec, host, avdHome),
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
      launchPlan: orchestrator.buildLaunchPlan(c, host, avdHome),
    });
  });

  app.delete('/api/containers/:id', (req, res) => {
    orchestrator.stopReal(req.params.id);
    const ok = store.delete(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    res.json({ deleted: true });
  });

  // ---- Real Lifecycle (Boot / Stop) ----
  app.post('/api/containers/:id/start', async (req, res) => {
    const c = store.get(req.params.id);
    if (!c) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    const host = await getHost(true);
    store.setState(c.id, { stage: 'booting', statusMessage: `Starting real ${c.runtime.backend}...`, lastError: null });

    const result = await orchestrator.startReal(c, host, avdHome, {
      onLog: (entry) => store.appendLog(c.id, entry.level, entry.source, entry.tag, entry.message),
      onRunning: (upd) => {
        store.setState(c.id, {
          stage: 'running',
          pid: upd.pid,
          displayTransport: upd.displayTransport,
          activeAdbSerial: upd.activeAdbSerial,
          activeVncPort: upd.activeVncPort,
          statusMessage: upd.statusMessage,
          lastError: null,
        });
      },
      onExited: (code, errorMsg) => {
        store.setState(c.id, {
          stage: errorMsg ? 'error' : 'stopped',
          pid: null,
          displayTransport: 'none',
          activeAdbSerial: null,
          activeVncPort: null,
          statusMessage: errorMsg || `Stopped (exit ${code ?? 0})`,
          lastError: errorMsg || null,
        });
      },
    });

    if (!result.ok) {
      const updated = store.setState(c.id, {
        stage: 'error',
        pid: null,
        displayTransport: 'none',
        activeAdbSerial: null,
        activeVncPort: null,
        statusMessage: result.message,
        lastError: result.error || result.message,
      });
      res.status(400).json({ error: result.error || result.message, container: updated, launchPlan: result.plan });
      return;
    }

    const cur = store.get(c.id)!;
    if (cur.stage === 'booting') {
      store.setState(c.id, {
        pid: result.pid,
        displayTransport: result.displayTransport,
        activeAdbSerial: result.activeAdbSerial,
        activeVncPort: result.activeVncPort,
        statusMessage: result.message,
      });
    }
    res.json({ container: store.get(c.id), launchPlan: result.plan });
  });

  app.post('/api/containers/:id/stop', async (req, res) => {
    const c = store.get(req.params.id);
    if (!c) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    const host = await getHost();
    orchestrator.stopReal(c.id, host.tools['docker']?.path || 'docker');
    const updated = store.setState(c.id, {
      stage: 'stopped',
      pid: null,
      displayTransport: 'none',
      activeAdbSerial: null,
      activeVncPort: null,
      statusMessage: 'Stopped',
      lastError: null,
    });
    res.json({ container: updated });
  });

  // ---- Real Live Display Streaming (MJPEG + PNG Frame) ----
  app.get('/api/containers/:id/stream.mjpeg', async (req, res) => {
    const c = store.get(req.params.id);
    if (!c) {
      res.status(404).end('Container not found');
      return;
    }
    const host = await getHost();
    if (c.displayTransport === 'adb-mjpeg' && c.activeAdbSerial) {
      const adbBin = host.tools['adb']?.path || host.androidSdk.adbPath || 'adb';
      await streamRealFrames(res, () => captureAdbPngFrame(adbBin, c.activeAdbSerial!), 180);
      return;
    }
    if (c.displayTransport === 'simctl-mjpeg') {
      const isLocalMac = host.platform === 'darwin' && Boolean(host.tools['xcrun']?.available);
      await streamRealFrames(
        res,
        () =>
          captureSimctlPngFrame({
            isLocalMac,
            sshPath: host.tools['ssh']?.path,
            remoteHost: c.runtime.remoteDarwinHost,
            remoteUser: c.runtime.remoteDarwinUser,
            udid: c.runtime.remoteDarwinUdid,
          }),
        350
      );
      return;
    }
    res.status(409).end('No active real MJPEG display stream for this container');
  });

  app.get('/api/containers/:id/frame.png', async (req, res) => {
    const c = store.get(req.params.id);
    if (!c) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    const host = await getHost();
    let png: Buffer | null = null;
    if (c.activeAdbSerial) {
      const adbBin = host.tools['adb']?.path || host.androidSdk.adbPath || 'adb';
      png = await captureAdbPngFrame(adbBin, c.activeAdbSerial);
    } else if (c.displayTransport === 'simctl-mjpeg') {
      const isLocalMac = host.platform === 'darwin' && Boolean(host.tools['xcrun']?.available);
      png = await captureSimctlPngFrame({
        isLocalMac,
        sshPath: host.tools['ssh']?.path,
        remoteHost: c.runtime.remoteDarwinHost,
        remoteUser: c.runtime.remoteDarwinUser,
        udid: c.runtime.remoteDarwinUdid,
      });
    }
    if (!png) {
      res.status(503).json({ error: 'Real display frame not ready yet' });
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store');
    res.send(png);
  });

  // ---- Real Hardware / Identity / Runtime / Input ----
  app.patch('/api/containers/:id/hardware', async (req, res) => {
    const updated = store.updateHardware(req.params.id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    const host = await getHost();
    const hwApply = await orchestrator.applyRealHardware(updated, host, req.body ?? {});
    res.json({
      container: updated,
      geometry: resolveFoldGeometry(getProfileById(updated.profileId), updated.hardware.hingeAngle),
      hardwareApply: hwApply,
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
    res.json({ container: updated, launchPlan: orchestrator.buildLaunchPlan(updated, host, avdHome) });
  });

  app.post('/api/containers/:id/input', async (req, res) => {
    const c = store.get(req.params.id);
    if (!c) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    const host = await getHost();
    const result = await orchestrator.sendRealInput(c, host, req.body as InputEventPayload);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  });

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

  // ---- Real Guest Shell & Logs ----
  app.post('/api/containers/:id/shell', async (req, res) => {
    const c = store.get(req.params.id);
    if (!c) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    const host = await getHost();
    const result = await orchestrator.executeRealShell(c, host, String(req.body?.command ?? ''));
    res.json(result);
  });

  app.get('/api/containers/:id/logs', (req, res) => {
    const c = store.get(req.params.id);
    if (!c) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    res.json({ logs: store.getLogs(c.id, Number(req.query.limit) || 250) });
  });

  // ---- Real Package & Firmware Inspection + Real App Install ----
  app.post('/api/packages/inspect', upload.single('file'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Upload a .hap, .hsp, .apk, .xapk, or .ipa file in field "file".' });
      return;
    }
    res.json({ inspection: inspectPackageBuffer(req.file.originalname, req.file.buffer) });
  });

  app.post('/api/containers/:id/apps/install', upload.single('file'), async (req, res) => {
    const c = store.get(String(req.params.id));
    if (!c) {
      res.status(404).json({ error: 'Container not found' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Package file required' });
      return;
    }
    const inspection = inspectPackageBuffer(req.file.originalname, req.file.buffer);
    const host = await getHost();
    const install = await orchestrator.installRealPackage(c, host, req.file.originalname, req.file.buffer);
    res.status(install.ok ? 200 : 400).json({ inspection, install });
  });

  app.post('/api/firmware/inspect', upload.single('file'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Upload a firmware file in field "file".' });
      return;
    }
    res.json({ inspection: inspectFirmwareBuffer(req.file.originalname, req.file.buffer) });
  });

  // ---- Serve Built Web Studio ----
  if (options.webDistDir && fs.existsSync(options.webDistDir)) {
    app.use(express.static(options.webDistDir));
    app.get(/^(?!\/api|\/ws).*/, (_req, res) => {
      res.sendFile(path.join(options.webDistDir!, 'index.html'));
    });
  }

  return {
    app,
    server,
    wssEvents,
    wssVnc,
    store,
    orchestrator,
    close: async () => {
      for (const c of store.list()) orchestrator.stopReal(c.id);
      for (const client of wssEvents.clients) client.close();
      for (const client of wssVnc.clients) client.close();
      wssEvents.close();
      wssVnc.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
