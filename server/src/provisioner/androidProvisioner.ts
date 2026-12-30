import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AndroidSdkStatus, SystemProfile } from '../types.js';

export function resolveAndroidSdkRoot(): string | null {
  const candidates = [
    process.env.ANDROID_SDK_ROOT,
    process.env.ANDROID_HOME,
    process.platform === 'win32'
      ? path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk')
      : process.platform === 'darwin'
        ? path.join(os.homedir(), 'Library', 'Android', 'sdk')
        : path.join(os.homedir(), 'Android', 'Sdk'),
    '/opt/android-sdk',
  ].filter(Boolean) as string[];

  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return null;
}

function firstExisting(paths: string[]): string | null {
  for (const p of paths) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

export function listInstalledSystemImages(sdkRoot: string): string[] {
  const base = path.join(sdkRoot, 'system-images');
  if (!fs.existsSync(base)) return [];
  const results: string[] = [];
  for (const api of fs.readdirSync(base)) {
    const apiDir = path.join(base, api);
    if (!fs.statSync(apiDir).isDirectory()) continue;
    for (const tag of fs.readdirSync(apiDir)) {
      const tagDir = path.join(apiDir, tag);
      if (!fs.statSync(tagDir).isDirectory()) continue;
      for (const abi of fs.readdirSync(tagDir)) {
        const abiDir = path.join(tagDir, abi);
        if (!fs.statSync(abiDir).isDirectory()) continue;
        if (fs.existsSync(path.join(abiDir, 'system.img')) || fs.existsSync(path.join(abiDir, 'source.properties'))) {
          results.push(`system-images;${api};${tag};${abi}`);
        }
      }
    }
  }
  return results.sort();
}

export function listExistingAvds(avdHome?: string): string[] {
  const dir = avdHome || process.env.ANDROID_AVD_HOME || path.join(os.homedir(), '.android', 'avd');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.ini'))
    .map((f) => f.slice(0, -4))
    .sort();
}

export function inspectAndroidSdk(avdHome?: string): AndroidSdkStatus {
  const sdkRoot = resolveAndroidSdkRoot();
  if (!sdkRoot) {
    return {
      sdkRoot: null,
      adbPath: null,
      emulatorPath: null,
      sdkmanagerPath: null,
      avdmanagerPath: null,
      installedSystemImages: [],
      existingAvds: listExistingAvds(avdHome),
    };
  }
  const isWin = process.platform === 'win32';
  const extExe = isWin ? '.exe' : '';
  const extBat = isWin ? '.bat' : '';

  const adbPath = firstExisting([path.join(sdkRoot, 'platform-tools', `adb${extExe}`)]);
  const emulatorPath = firstExisting([path.join(sdkRoot, 'emulator', `emulator${extExe}`)]);
  const sdkmanagerPath = firstExisting([
    path.join(sdkRoot, 'cmdline-tools', 'latest', 'bin', `sdkmanager${extBat}`),
    path.join(sdkRoot, 'cmdline-tools', 'bin', `sdkmanager${extBat}`),
    path.join(sdkRoot, 'tools', 'bin', `sdkmanager${extBat}`),
  ]);
  const avdmanagerPath = firstExisting([
    path.join(sdkRoot, 'cmdline-tools', 'latest', 'bin', `avdmanager${extBat}`),
    path.join(sdkRoot, 'cmdline-tools', 'bin', `avdmanager${extBat}`),
  ]);

  return {
    sdkRoot,
    adbPath,
    emulatorPath,
    sdkmanagerPath,
    avdmanagerPath,
    installedSystemImages: listInstalledSystemImages(sdkRoot),
    existingAvds: listExistingAvds(avdHome),
  };
}

/**
 * Generate a real Android AVD directory (`<avdName>.ini` + `<avdName>.avd/config.ini`)
 * configured with real screen resolution, DPI, RAM, and real Foldable hinge sensors when applicable.
 */
export function createOrUpdateRealAvd(options: {
  avdHome: string;
  sdkRoot: string;
  avdName: string;
  systemImageId: string;
  profile: SystemProfile;
  memoryMb: number;
  cpuCores: number;
  customSystemImgPath?: string;
}): { avdIniPath: string; configIniPath: string; systemImageRelDir: string } {
  const safeName = options.avdName.replace(/[^A-Za-z0-9._-]/g, '_');
  const avdDir = path.join(options.avdHome, `${safeName}.avd`);
  fs.mkdirSync(avdDir, { recursive: true });

  // Convert "system-images;android-35;google_apis;x86_64" -> "system-images/android-35/google_apis/x86_64/"
  const parts = options.systemImageId.split(';');
  const systemImageRelDir = parts.join('/') + '/';
  const abi = parts[3] || (process.arch === 'arm64' ? 'arm64-v8a' : 'x86_64');
  const cpuArch = abi.startsWith('arm64') ? 'arm64' : abi === 'x86_64' ? 'x86_64' : 'x86';
  const apiTag = parts[2] || 'default';
  const targetApi = parts[1] || 'android-35';

  const d = options.profile.display;
  const isFoldable = options.profile.formFactor === 'foldable-book' || options.profile.formFactor === 'trifold';

  const lines: string[] = [
    `AvdId=${safeName}`,
    `PlayStore.enabled=false`,
    `abi.type=${abi}`,
    `avd.ini.displayname=${options.profile.name}`,
    `avd.ini.encoding=UTF-8`,
    `disk.dataPartition.size=6144M`,
    `fastboot.chosenSnapshotFile=`,
    `fastboot.forceChosenSnapshotBoot=no`,
    `fastboot.forceColdBoot=no`,
    `fastboot.forceFastBoot=yes`,
    `hw.accelerometer=yes`,
    `hw.arc=false`,
    `hw.audioInput=yes`,
    `hw.battery=yes`,
    `hw.camera.back=virtualscene`,
    `hw.camera.front=emulated`,
    `hw.cpu.arch=${cpuArch}`,
    `hw.cpu.ncore=${Math.max(2, options.cpuCores)}`,
    `hw.dPad=no`,
    `hw.device.manufacturer=${options.profile.vendor}`,
    `hw.device.name=${options.profile.id}`,
    `hw.gps=yes`,
    `hw.gpu.enabled=yes`,
    `hw.gpu.mode=auto`,
    `hw.initialOrientation=${options.profile.formFactor === 'tablet' || options.profile.formFactor === 'desktop' ? 'landscape' : 'Portrait'}`,
    `hw.keyboard=yes`,
    `hw.lcd.density=${d.dpi}`,
    `hw.lcd.height=${d.height}`,
    `hw.lcd.width=${d.width}`,
    `hw.mainKeys=no`,
    `hw.ramSize=${Math.max(2048, options.memoryMb)}`,
    `hw.sdCard=yes`,
    `hw.sensors.orientation=yes`,
    `hw.sensors.proximity=yes`,
    `image.sysdir.1=${systemImageRelDir}`,
    `runtime.network.latency=none`,
    `runtime.network.speed=full`,
    `showDeviceFrame=no`,
    `tag.display=${apiTag}`,
    `tag.id=${apiTag}`,
    `vm.heapSize=512`,
  ];

  // Real Android Emulator foldable hinge hardware definitions
  if (isFoldable) {
    const coverW = d.coverWidth ?? Math.round(d.width / 2);
    const coverH = d.coverHeight ?? d.height;
    lines.push(
      `hw.sensor.hinge=yes`,
      `hw.sensor.hinge.count=1`,
      `hw.sensor.hinge.type=1`,
      `hw.sensor.hinge.sub_type=1`,
      `hw.sensor.hinge.ranges=0-180`,
      `hw.sensor.hinge.defaults=180`,
      `hw.sensor.hinge.areas=50.0-0.0-0.0-100.0`,
      `hw.sensor.hinge.fold_to_displayRegion.0.1_at_posture=1`,
      `hw.sensor.posture_list=1,2,3`,
      `hw.sensor.hinge_angles_posture_definitions=0-30,30-150,150-180`,
      `hw.displayRegion.0.1.xOffset=0`,
      `hw.displayRegion.0.1.yOffset=0`,
      `hw.displayRegion.0.1.width=${coverW}`,
      `hw.displayRegion.0.1.height=${coverH}`
    );
  }

  const configIniPath = path.join(avdDir, 'config.ini');
  fs.writeFileSync(configIniPath, lines.join('\n') + '\n', 'utf8');

  const avdIniPath = path.join(options.avdHome, `${safeName}.ini`);
  const avdIniContent = [
    `avd.ini.encoding=UTF-8`,
    `path=${avdDir}`,
    `path.rel=avd/${safeName}.avd`,
    `target=${targetApi}`,
  ].join('\n') + '\n';
  fs.writeFileSync(avdIniPath, avdIniContent, 'utf8');

  return { avdIniPath, configIniPath, systemImageRelDir };
}

export function buildWindowsCmdLine(executable: string, args: string[]): string {
  const quote = (a: string) => `"${String(a).replace(/"/g, '\\"')}"`;
  return `"${[executable, ...args].map(quote).join(' ')}"`;
}

/** Run real `sdkmanager` to install Android Emulator and/or a real Android OS system image. */
export function runSdkManagerInstall(options: {
  sdkmanagerPath: string;
  sdkRoot: string;
  packages: string[];
  onProgress: (pct: number, line: string) => void;
}): Promise<{ ok: boolean; exitCode: number }> {
  return new Promise((resolve) => {
    const isWin = process.platform === 'win32';
    const rawArgs = [`--sdk_root=${options.sdkRoot}`, ...options.packages];
    const cmd = isWin ? 'cmd.exe' : options.sdkmanagerPath;
    // On Windows, cmd.exe splits unquoted semicolons (;) in package names like "system-images;android-35;..."
    // Using /d /s /c with an outer-quoted command line and windowsVerbatimArguments preserves semicolons verbatim.
    const args = isWin
      ? ['/d', '/s', '/c', buildWindowsCmdLine(options.sdkmanagerPath, rawArgs)]
      : rawArgs;

    const proc = spawn(cmd, args, {
      env: { ...process.env, ANDROID_SDK_ROOT: options.sdkRoot, ANDROID_HOME: options.sdkRoot },
      windowsHide: true,
      windowsVerbatimArguments: isWin,
    });

    const handleChunk = (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      if (/accept\?\s*\(y\/n\)/i.test(text) && proc.stdin && !proc.stdin.destroyed) {
        proc.stdin.write('y\n');
      }
      for (const raw of text.split(/[\r\n]+/)) {
        const line = raw.trim();
        if (!line) continue;
        const pctMatch = line.match(/(\d{1,3})%/);
        const pct = pctMatch ? Math.min(99, Number(pctMatch[1])) : -1;
        options.onProgress(pct, line);
      }
    };

    proc.stdout?.on('data', handleChunk);
    proc.stderr?.on('data', handleChunk);
    proc.on('close', (code) => {
      resolve({ ok: code === 0, exitCode: code ?? 1 });
    });
    proc.on('error', (err) => {
      options.onProgress(-1, `Spawn error: ${err.message}`);
      resolve({ ok: false, exitCode: 1 });
    });
  });
}
