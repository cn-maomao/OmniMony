import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);

function resolveElectronPkgDir() {
  const pkgJson = require.resolve('electron/package.json');
  return path.dirname(pkgJson);
}

function isElectronBinaryReady(electronDir) {
  const pathTxt = path.join(electronDir, 'path.txt');
  if (!fs.existsSync(pathTxt)) return false;
  const rel = fs.readFileSync(pathTxt, 'utf8').trim();
  if (!rel) return false;
  const binPath = path.join(electronDir, 'dist', rel);
  return fs.existsSync(binPath);
}

function runInstaller(installScript, extraEnv = {}) {
  const env = { ...process.env, ...extraEnv };
  delete env.ELECTRON_SKIP_BINARY_DOWNLOAD;
  const res = spawnSync(process.execPath, [installScript], {
    stdio: 'inherit',
    env,
  });
  return res.status === 0;
}

const electronDir = resolveElectronPkgDir();
if (isElectronBinaryReady(electronDir)) {
  process.exit(0);
}

console.log('[OmniMony] Electron binary missing (often skipped by npm allow-scripts). Installing now...');
const installScript = path.join(electronDir, 'install.js');

const preferredMirror = process.env.ELECTRON_MIRROR;
let ok = false;

if (preferredMirror) {
  ok = runInstaller(installScript, { ELECTRON_MIRROR: preferredMirror });
} else {
  // Try official mirror first, then fallback to npmmirror for regions where GitHub Releases is slow/blocked
  ok = runInstaller(installScript);
  if (!ok || !isElectronBinaryReady(electronDir)) {
    console.log('[OmniMony] Retrying Electron download via https://npmmirror.com/mirrors/electron/ ...');
    ok = runInstaller(installScript, {
      ELECTRON_MIRROR: 'https://npmmirror.com/mirrors/electron/',
    });
  }
}

if (!ok || !isElectronBinaryReady(electronDir)) {
  console.error('[OmniMony] Failed to download Electron binary automatically.');
  console.error('[OmniMony] Tip: Run "start-windows.bat --web" (or "./start-linux.sh --web") to open Web Studio in your browser.');
  process.exit(1);
}

console.log('[OmniMony] Electron binary verified and ready.');
