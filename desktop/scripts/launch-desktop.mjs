import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(desktopDir, '..');

function ensureWritableDir(candidates) {
  for (const dir of candidates) {
    if (!dir) continue;
    try {
      fs.mkdirSync(dir, { recursive: true });
      const probe = path.join(dir, '.write-probe');
      fs.writeFileSync(probe, 'ok');
      fs.unlinkSync(probe);
      return dir;
    } catch {
      // Try next candidate
    }
  }
  return candidates[candidates.length - 1];
}

function resolveUserDataDir() {
  const localProfile = path.join(repoRoot, 'data', 'electron-profile');
  if (process.env.OMNIMONY_USER_DATA_DIR) {
    return ensureWritableDir([process.env.OMNIMONY_USER_DATA_DIR, localProfile]);
  }
  if (process.platform === 'win32') {
    // Prefer project-local data/electron-profile in workspace mode so Windows Controlled Folder Access
    // on C:\Users\... never blocks unsigned dev electron.exe binaries.
    return ensureWritableDir([
      localProfile,
      path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'OmniMony Studio'),
      path.join(os.tmpdir(), 'OmniMony-Studio-Profile'),
    ]);
  }
  if (process.platform === 'darwin') {
    return ensureWritableDir([
      localProfile,
      path.join(os.homedir(), 'Library', 'Application Support', 'OmniMony Studio'),
    ]);
  }
  return ensureWritableDir([
    localProfile,
    path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'OmniMony Studio'),
  ]);
}

function isRunningElevated() {
  if (process.env.OMNIMONY_NO_SANDBOX === '1') return true;
  if (process.platform === 'win32') {
    const user = (process.env.USERNAME || '').toLowerCase();
    if (user === 'administrator' || user === 'system') return true;
    const probe = spawnSync('net', ['session'], { stdio: 'ignore', windowsHide: true });
    return probe.status === 0;
  }
  return typeof process.getuid === 'function' && process.getuid() === 0;
}

// 1. Ensure Electron binary exists
const ensureRes = spawnSync(process.execPath, [path.join(__dirname, 'ensure-electron.mjs')], {
  stdio: 'inherit',
});
if (ensureRes.status !== 0) {
  process.exit(ensureRes.status ?? 1);
}

const electronBin = require('electron');
const userDataDir = resolveUserDataDir();
const dataDir = ensureWritableDir([
  process.env.OMNIMONY_DATA_DIR,
  path.join(repoRoot, 'data'),
  path.join(userDataDir, 'data'),
]);

const env = { ...process.env, OMNIMONY_DATA_DIR: dataDir };
// Unset IDE-inherited ELECTRON_RUN_AS_NODE so Electron boots as GUI app instead of Node CLI
delete env.ELECTRON_RUN_AS_NODE;

const args = [`--user-data-dir=${userDataDir}`];
if (isRunningElevated() || fs.existsSync('/.dockerenv')) {
  args.push('--no-sandbox');
}
args.push(desktopDir, ...process.argv.slice(2));

function launch(launchArgs) {
  return new Promise((resolve) => {
    const child = spawn(electronBin, launchArgs, {
      cwd: desktopDir,
      env,
      stdio: 'inherit',
    });
    child.on('exit', (code, signal) => {
      resolve({ code: code ?? (signal ? 1 : 0), signal });
    });
  });
}

let result = await launch(args);

// Fallback retry with --no-sandbox if Windows Chromium sandbox broker hit 0x80000003 (2147483651 / -2147483645)
if (
  !args.includes('--no-sandbox') &&
  (result.code === 2147483651 || result.code === -2147483645 || result.code === 133)
) {
  console.log('[OmniMony] Chromium sandbox broker rejected current session; retrying with --no-sandbox...');
  result = await launch(['--no-sandbox', ...args]);
}

process.exit(result.code);
