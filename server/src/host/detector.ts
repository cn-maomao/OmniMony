import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { AdbDeviceInfo, BackendId, HostCapabilities, HostToolStatus } from '../types.js';

const execFileAsync = promisify(execFile);

async function probeBinary(
  name: string,
  versionArgs: string[],
  extraPaths: string[] = []
): Promise<HostToolStatus> {
  const candidates = [name, ...extraPaths.filter((p) => fs.existsSync(p))];
  for (const candidate of candidates) {
    try {
      const { stdout, stderr } = await execFileAsync(candidate, versionArgs, {
        timeout: 2500,
        windowsHide: true,
      });
      const firstLine = (stdout || stderr || '').split(/\r?\n/).find((l) => l.trim().length > 0)?.trim();
      return {
        name,
        available: true,
        path: candidate,
        version: firstLine?.slice(0, 120),
      };
    } catch {
      // Try next candidate
    }
  }
  return { name, available: false };
}

function detectDocker(): boolean {
  if (fs.existsSync('/.dockerenv')) return true;
  if (process.env.OMNIMONY_DOCKER === '1') return true;
  try {
    const cgroup = fs.readFileSync('/proc/1/cgroup', 'utf8');
    return /docker|containerd|kubepods|podman/i.test(cgroup);
  } catch {
    return false;
  }
}

export async function listAdbDevices(adbPath?: string): Promise<AdbDeviceInfo[]> {
  const bin = adbPath || 'adb';
  try {
    const { stdout } = await execFileAsync(bin, ['devices', '-l'], {
      timeout: 3000,
      windowsHide: true,
    });
    const devices: AdbDeviceInfo[] = [];
    for (const rawLine of stdout.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('List of devices') || line.startsWith('*')) continue;
      const parts = line.split(/\s+/);
      if (parts.length < 2) continue;
      const [serial, state, ...rest] = parts;
      const kv: Record<string, string> = {};
      for (const token of rest) {
        const idx = token.indexOf(':');
        if (idx > 0) kv[token.slice(0, idx)] = token.slice(idx + 1);
      }
      devices.push({
        serial,
        state,
        model: kv.model,
        product: kv.product,
        device: kv.device,
      });
    }
    return devices;
  } catch {
    return [];
  }
}

export async function detectHostCapabilities(): Promise<HostCapabilities> {
  const rawPlatform = process.platform;
  const platform: HostCapabilities['platform'] =
    rawPlatform === 'win32'
      ? 'windows'
      : rawPlatform === 'linux'
        ? 'linux'
        : rawPlatform === 'darwin'
          ? 'darwin'
          : 'other';

  const localAppData = process.env.LOCALAPPDATA || '';
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';

  const extraAdbPaths = platform === 'windows'
    ? [
        path.join(localAppData, 'Android', 'Sdk', 'platform-tools', 'adb.exe'),
        'C:\\Android\\platform-tools\\adb.exe',
      ]
    : ['/usr/bin/adb', '/usr/local/bin/adb'];

  const extraQemuAarch64 = platform === 'windows'
    ? [path.join(programFiles, 'qemu', 'qemu-system-aarch64.exe')]
    : ['/usr/bin/qemu-system-aarch64', '/usr/local/bin/qemu-system-aarch64'];

  const extraQemuX64 = platform === 'windows'
    ? [path.join(programFiles, 'qemu', 'qemu-system-x86_64.exe')]
    : ['/usr/bin/qemu-system-x86_64', '/usr/local/bin/qemu-system-x86_64'];

  const [qemuAarch64, qemuX64, adb, hdc, waydroid, docker, ssh, xcrun, wsl] = await Promise.all([
    probeBinary('qemu-system-aarch64', ['--version'], extraQemuAarch64),
    probeBinary('qemu-system-x86_64', ['--version'], extraQemuX64),
    probeBinary('adb', ['version'], extraAdbPaths),
    probeBinary('hdc', ['-v']),
    probeBinary('waydroid', ['--version']),
    probeBinary('docker', ['--version']),
    probeBinary('ssh', ['-V']),
    platform === 'darwin' ? probeBinary('xcrun', ['simctl', 'help']) : Promise.resolve<HostToolStatus>({ name: 'xcrun', available: false }),
    platform === 'windows' ? probeBinary('wsl', ['--status']) : Promise.resolve<HostToolStatus>({ name: 'wsl', available: false }),
  ]);

  const isDocker = detectDocker();
  const kvmAvailable = platform === 'linux' && fs.existsSync('/dev/kvm');
  const whpxLikely = platform === 'windows';
  const arm64NativeMsh = platform === 'linux' && process.arch === 'arm64';

  const adbDevices = adb.available ? await listAdbDevices(adb.path) : [];

  const recommendedBackends: BackendId[] = [];
  if (arm64NativeMsh) recommendedBackends.push('msh-native');
  if (platform === 'linux' && (kvmAvailable || qemuAarch64.available || qemuX64.available)) {
    recommendedBackends.push('qemu-kvm');
  }
  if (platform === 'windows' && (qemuAarch64.available || qemuX64.available)) {
    recommendedBackends.push('qemu-whpx');
  }
  if (platform === 'linux' && waydroid.available) {
    recommendedBackends.push('linux-container');
  }
  if (adb.available && adbDevices.length > 0) {
    recommendedBackends.push('adb-bridge');
  }
  if (xcrun.available || ssh.available) {
    recommendedBackends.push('darwin-bridge');
  }
  recommendedBackends.push('sandbox');

  const cpus = os.cpus();
  return {
    platform,
    release: os.release(),
    arch: process.arch,
    hostname: os.hostname(),
    isDocker,
    cpuModel: cpus[0]?.model?.trim() || 'Unknown CPU',
    cpuCores: cpus.length || 1,
    totalMemoryGb: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
    freeMemoryGb: Math.round((os.freemem() / 1024 ** 3) * 10) / 10,
    virtualization: {
      kvmAvailable,
      whpxLikely,
      wslAvailable: wsl.available,
      arm64NativeMsh,
    },
    tools: {
      'qemu-system-aarch64': qemuAarch64,
      'qemu-system-x86_64': qemuX64,
      adb,
      hdc,
      waydroid,
      docker,
      ssh,
      xcrun,
      wsl,
    },
    adbDevices,
    recommendedBackends,
  };
}
