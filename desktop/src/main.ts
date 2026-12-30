import { app, BrowserWindow, Menu, shell, dialog } from 'electron';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

let mainWindow: BrowserWindow | null = null;
let serverProc: ChildProcess | null = null;

// Avoid scoped package name "@omnimony/desktop" creating invalid/nested AppData paths
app.setName('OmniMony Studio');
if (!process.argv.some((a) => a.startsWith('--user-data-dir='))) {
  app.setPath('userData', path.join(app.getPath('appData'), 'OmniMony Studio'));
}

function findFreePort(preferred = 8787): Promise<number> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', () => {
      const fallback = net.createServer();
      fallback.listen(0, '127.0.0.1', () => {
        const addr = fallback.address();
        const port = typeof addr === 'object' && addr ? addr.port : 18787;
        fallback.close(() => resolve(port));
      });
    });
    srv.listen(preferred, '127.0.0.1', () => {
      srv.close(() => resolve(preferred));
    });
  });
}

function waitForServer(url: string, timeoutMs = 15000): Promise<boolean> {
  const start = Date.now();
  return new Promise((resolve) => {
    const tick = () => {
      const req = http.get(`${url}/api/health`, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) {
          resolve(true);
        } else if (Date.now() - start > timeoutMs) {
          resolve(false);
        } else {
          setTimeout(tick, 250);
        }
      });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) resolve(false);
        else setTimeout(tick, 250);
      });
    };
    tick();
  });
}

function resolveResourcePaths(): { serverEntry: string; webDist: string } {
  if (app.isPackaged) {
    return {
      serverEntry: path.join(process.resourcesPath, 'server', 'dist', 'index.js'),
      webDist: path.join(process.resourcesPath, 'web', 'dist'),
    };
  }
  const repoRoot = path.resolve(__dirname, '../..');
  return {
    serverEntry: path.join(repoRoot, 'server', 'dist', 'index.js'),
    webDist: path.join(repoRoot, 'web', 'dist'),
  };
}

function resolveWritableDataDir(): string {
  const candidates: Array<string | undefined> = [
    process.env.OMNIMONY_DATA_DIR,
    app.isPackaged ? path.join(app.getPath('userData'), 'data') : path.resolve(__dirname, '../..', 'data'),
    path.join(path.dirname(process.execPath), 'data'),
    path.join(app.getPath('userData'), 'data'),
    path.join(os.tmpdir(), 'omnimony-data'),
  ];
  for (const dir of candidates) {
    if (!dir) continue;
    try {
      fs.mkdirSync(dir, { recursive: true });
      const probe = path.join(dir, '.omnimony-write-check');
      fs.writeFileSync(probe, 'ok');
      fs.unlinkSync(probe);
      return dir;
    } catch {
      // Fallback if Controlled Folder Access or ACL blocks writing to this location
    }
  }
  throw new Error('Could not find a writable data directory for OmniMony.');
}

async function startEmbeddedControlPlane(): Promise<string> {
  const externalUrl = process.env.OMNIMONY_DESKTOP_URL;
  if (externalUrl) return externalUrl;

  const port = await findFreePort(8787);
  const dataDir = resolveWritableDataDir();
  const { serverEntry, webDist } = resolveResourcePaths();

  if (!fs.existsSync(serverEntry)) {
    throw new Error(`Server build missing at ${serverEntry}. Run "npm run build" first.`);
  }

  serverProc = spawn(process.execPath, [serverEntry], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      OMNIMONY_HOST: '127.0.0.1',
      OMNIMONY_PORT: String(port),
      OMNIMONY_DATA_DIR: dataDir,
      OMNIMONY_WEB_DIST: webDist,
    },
    stdio: 'inherit',
    windowsHide: true,
  });

  const url = `http://127.0.0.1:${port}`;
  const ready = await waitForServer(url);
  if (!ready) {
    throw new Error(`Timed out waiting for OmniMony control plane on ${url}`);
  }
  return url;
}

function buildMenu(): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: 'OmniMony',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        {
          label: 'Open Project Documentation',
          click: () => shell.openExternal('https://github.com/cn-maomao/OmniMony'),
        },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'View',
      submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createMainWindow() {
  try {
    const url = await startEmbeddedControlPlane();
    buildMenu();

    const smokeMs = Number(process.env.OMNIMONY_SMOKE_EXIT_MS || 0);
    mainWindow = new BrowserWindow({
      width: 1440,
      height: 900,
      minWidth: 1080,
      minHeight: 720,
      show: smokeMs <= 0,
      title: 'OmniMony Studio — Multi-OS Mobile Runtime',
      backgroundColor: '#020617',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    await mainWindow.loadURL(url);

    if (smokeMs > 0) {
      const title = await mainWindow.webContents.executeJavaScript('document.title');
      const rootLen = await mainWindow.webContents.executeJavaScript('document.getElementById("root")?.innerText?.length || 0');
      const desktopBridge = await mainWindow.webContents.executeJavaScript('Boolean(window.omnimonyDesktop && window.omnimonyDesktop.platform)');
      console.log(`[OmniMony Desktop Smoke] URL=${url} title="${title}" rootTextLen=${rootLen} desktopBridge=${desktopBridge}`);
      setTimeout(() => {
        mainWindow?.close();
        app.quit();
      }, smokeMs);
    }

    mainWindow.webContents.setWindowOpenHandler(({ url: target }) => {
      shell.openExternal(target);
      return { action: 'deny' };
    });

    mainWindow.on('closed', () => {
      mainWindow = null;
    });
  } catch (err) {
    if (Number(process.env.OMNIMONY_SMOKE_EXIT_MS || 0) > 0) {
      console.error('[OmniMony Desktop Smoke] Startup Error:', err);
      app.exit(1);
      return;
    }
    dialog.showErrorBox('OmniMony Startup Error', String(err));
    app.quit();
  }
}

app.whenReady().then(createMainWindow);

app.on('window-all-closed', () => {
  if (serverProc) {
    try {
      serverProc.kill();
    } catch {
      // Ignore
    }
    serverProc = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (serverProc) {
    try {
      serverProc.kill();
    } catch {
      // Ignore
    }
    serverProc = null;
  }
});
