import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { inspectAndroidSdk } from '../provisioner/androidProvisioner.js';
import type { AdbDeviceInfo, BackendId, HostCapabilities, HostToolStatus } from '../types.js';

const execFileAsync = promisify(execFile);

async function probeBinary(
  name: string,
  versionArgs: string[],
  extraPaths: string[] = []
): Promise<HostToolStatus> {
  const candidates = [name, ...extraPaths.filter((p) => p && fs.existsSync(p))];
  for (const candidate of candidates) {
    try {
      const { stdout, stderr } = await execFileAsync(candidate, versionArgs, {
        timeout: 3000,
        windowsHide: true,
      });
      const firstLine = (stdout || stderr || '')
        .split(/\r?\n/)
        .find((l: string) => l.trim().length > 0)
        ?.trim();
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

export async function listAdbDevices(adbPath?: string | null): Promise<AdbDeviceInfo[]> {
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
      devices.push({ serial, state, model: kv.model, product: kv.product, device: kv.device });
    }
    return devices;
  } catch {
    return [];
  }
}

export async function detectHostCapabilities(avdHome?: string): Promise<HostCapabilities> {
  const rawPlatform = process.platform;
  const platform: HostCapabilities['platform'] =
    rawPlatform === 'win32'
      ? 'windows'
      : rawPlatform === 'linux'
        ? 'linux'
        : rawPlatform === 'darwin'
          ? 'darwin'
          : 'other';

  const androidSdk = inspectAndroidSdk(avdHome);
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';

  const extraAdbPaths = [androidSdk.adbPath || '', 'C:\\Android\\platform-tools\\adb.exe', '/usr/bin/adb', '/usr/local/bin/adb'];
  const extraEmulatorPaths = [androidSdk.emulatorPath || ''];
  const extraQemuAarch64 = platform === 'windows'
    ? [path.join(programFiles, 'qemu', 'qemu-system-aarch64.exe'), 'C:\\msys64\\ucrt64\\bin\\qemu-system-aarch64.exe']
    : ['/usr/bin/qemu-system-aarch64', '/usr/local/bin/qemu-system-aarch64'];
  const extraQemuX64 = platform === 'windows'
    ? [path.join(programFiles, 'qemu', 'qemu-system-x86_64.exe'), 'C:\\msys64\\ucrt64\\bin\\qemu-system-x86_64.exe']
    : ['/usr/bin/qemu-system-x86_64', '/usr/local/bin/qemu-system-x86_64'];

  const [emulator, qemuAarch64, qemuX64, adb, hdc, docker, ssh, xcrun, wsl, dockerInfo, winHypervisor] = await Promise.all([
    probeBinary('emulator', ['-version'], extraEmulatorPaths),
    probeBinary('qemu-system-aarch64', ['--version'], extraQemuAarch64),
    probeBinary('qemu-system-x86_64', ['--version'], extraQemuX64),
    probeBinary('adb', ['version'], extraAdbPaths),
    probeBinary('hdc', ['-v']),
    probeBinary('docker', ['--version']),
    probeBinary('ssh', ['-V']),
    platform === 'darwin' ? probeBinary('xcrun', ['simctl', 'help']) : Promise.resolve<HostToolStatus>({ name: 'xcrun', available: false }),
    platform === 'windows' ? probeBinary('wsl', ['--status']) : Promise.resolve<HostToolStatus>({ name: 'wsl', available: false }),
    execFileAsync('docker', ['info', '--format', '{{.ServerVersion}}'], { timeout: 2500, windowsHide: true })
      .then(() => true)
      .catch(() => false),
    platform === 'windows'
      ? execFileAsync('powershell', ['-NoProfile', '-Command', '(Get-CimInstance Win32_ComputerSystem).HypervisorPresent'], {
          timeout: 3000,
          windowsHide: true,
        })
          .then((r) => /true/i.test(r.stdout))
          .catch(() => false)
      : Promise.resolve(false),
  ]);

  const isDocker = detectDocker();
  const kvmAvailable = platform === 'linux' && fs.existsSync('/dev/kvm');
  const arm64NativeMsh = platform === 'linux' && process.arch === 'arm64';
  const adbDevices = adb.available ? await listAdbDevices(adb.path) : [];

  const recommendedBackends: BackendId[] = [];
  if (androidSdk.emulatorPath || androidSdk.sdkmanagerPath) recommendedBackends.push('android-avd');
  if (qemuAarch64.available || qemuX64.available) recommendedBackends.push('qemu-system');
  if (dockerInfo) recommendedBackends.push('docker-redroid');
  if (arm64NativeMsh) recommendedBackends.push('msh-native');
  if (adb.available) recommendedBackends.push('adb-bridge');
  if (xcrun.available || ssh.available) recommendedBackends.push('darwin-simctl');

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
      hypervisorPresent: winHypervisor || kvmAvailable || platform === 'darwin',
      wslAvailable: wsl.available,
      arm64NativeMsh,
      dockerDaemonRunning: dockerInfo,
    },
    androidSdk,
    tools: {
      emulator,
      'qemu-system-aarch64': qemuAarch64,
      'qemu-system-x86_64': qemuX64,
      adb,
      hdc,
      docker,
      ssh,
      xcrun,
      wsl,
    },
    adbDevices,
    recommendedBackends,
  };
}
