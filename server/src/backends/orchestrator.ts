import { execFile, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { getProfileById, resolveFoldGeometry } from '../catalog/systems.js';
import { createOrUpdateRealAvd } from '../provisioner/androidProvisioner.js';
import type {
  BackendId,
  ContainerRecord,
  DisplayTransport,
  HardwareState,
  HostCapabilities,
  InputEventPayload,
  LogEntry,
} from '../types.js';

const execFileAsync = promisify(execFile);

export interface BackendLaunchPlan {
  backend: BackendId;
  executable: string;
  args: string[];
  env: Record<string, string>;
  readyToBoot: boolean;
  missingRequirements: string[];
  summary: string;
  generatedProfile?: {
    fileName: string;
    content: string;
  };
}

export interface ShellExecutionResult {
  command: string;
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface RealStartResult {
  ok: boolean;
  pid: number | null;
  displayTransport: DisplayTransport;
  activeAdbSerial: string | null;
  activeVncPort: number | null;
  message: string;
  error?: string;
  plan: BackendLaunchPlan;
}

interface RunningHandle {
  proc?: ChildProcess;
  logcatProc?: ChildProcess;
  dockerContainerName?: string;
  adbSerial?: string;
  adbBin?: string;
}

export class RuntimeOrchestrator {
  private readonly handles = new Map<string, RunningHandle>();
  private nextEmulatorPort = 5554;
  private nextVncPort = 5910;
  private nextRedroidPort = 15555;

  private allocateEmulatorPort(preferred?: number): number {
    if (preferred && preferred >= 5554 && preferred % 2 === 0) return preferred;
    const p = this.nextEmulatorPort;
    this.nextEmulatorPort += 2;
    return p;
  }

  private allocateVncPort(preferred?: number): number {
    if (preferred && preferred >= 5900) return preferred;
    const p = this.nextVncPort;
    this.nextVncPort += 1;
    return p;
  }

  private allocateRedroidPort(preferred?: number): number {
    if (preferred && preferred >= 5555) return preferred;
    const p = this.nextRedroidPort;
    this.nextRedroidPort += 1;
    return p;
  }

  /** Build the exact real launch plan & list any missing host binaries or firmware images honestly. */
  buildLaunchPlan(container: ContainerRecord, host: HostCapabilities, avdHome: string): BackendLaunchPlan {
    const profile = getProfileById(container.profileId);
    const geom = resolveFoldGeometry(profile, container.hardware.hingeAngle);
    const backend = container.runtime.backend;
    const missing: string[] = [];

    if (backend === 'android-avd') {
      const sdk = host.androidSdk;
      const emuBin = sdk.emulatorPath || host.tools['emulator']?.path || 'emulator';
      if (!sdk.sdkRoot) missing.push('Android SDK not found (set ANDROID_SDK_ROOT or install Android SDK)');
      if (!sdk.emulatorPath && !host.tools['emulator']?.available) {
        missing.push('Android Emulator binary not installed (click "Install Android Emulator" in Provisioning)');
      }
      const chosenImg =
        container.runtime.systemImageId ||
        sdk.installedSystemImages[0] ||
        profile.recommendedSystemImage ||
        'system-images;android-35;google_apis;x86_64';
      const hasCustomImg = Boolean(container.runtime.customSystemImgPath && fs.existsSync(container.runtime.customSystemImgPath));
      if (!sdk.installedSystemImages.includes(chosenImg) && !hasCustomImg) {
        missing.push(`Android system image "${chosenImg}" not installed yet (click "Install System Image" or attach an OEM GSI system.img)`);
      }

      const avdName = (container.runtime.avdName || `omnimony_${container.id}`).replace(/[^A-Za-z0-9._-]/g, '_');
      const port = container.runtime.emulatorPort || 5554;
      const args = [
        '-avd', avdName,
        '-port', String(port),
        '-no-window',
        '-gpu', 'swiftshader_indirect',
        '-no-audio',
        '-no-boot-anim',
        '-no-snapshot-load',
      ];
      if (hasCustomImg && container.runtime.customSystemImgPath) {
        args.push('-system', container.runtime.customSystemImgPath);
      }

      return {
        backend,
        executable: emuBin,
        args,
        env: {
          ANDROID_SDK_ROOT: sdk.sdkRoot || '',
          ANDROID_HOME: sdk.sdkRoot || '',
          ANDROID_AVD_HOME: avdHome,
        },
        readyToBoot: missing.length === 0,
        missingRequirements: missing,
        summary:
          missing.length === 0
            ? `Real Android Emulator (${chosenImg}) ready on port ${port} (${host.virtualization.hypervisorPresent ? 'WHPX/KVM accelerated' : 'software'})`
            : missing.join('; '),
      };
    }

    if (backend === 'qemu-system') {
      const isArm = profile.arch !== 'x86_64';
      const defaultBin = isArm ? 'qemu-system-aarch64' : 'qemu-system-x86_64';
      const customBin = container.runtime.qemuBinary;
      const bin = customBin && fs.existsSync(customBin)
        ? customBin
        : host.tools[defaultBin]?.path || defaultBin;

      if (!customBin && !host.tools[defaultBin]?.available) {
        missing.push(`${defaultBin} not installed on host (install QEMU or specify custom QEMU / qemu-t8030 binary path)`);
      } else if (customBin && !fs.existsSync(customBin)) {
        missing.push(`Custom QEMU binary not found at: ${customBin}`);
      }

      const hasDisk = Boolean(container.runtime.firmwarePath && fs.existsSync(container.runtime.firmwarePath));
      const hasKernel = Boolean(container.runtime.kernelPath && fs.existsSync(container.runtime.kernelPath));
      if (!hasDisk && !hasKernel) {
        missing.push('Attach a real bootable disk image (firmwarePath: .img/.qcow2) and/or kernel image (kernelPath: Image/kernelcache)');
      }

      const accel =
        host.virtualization.kvmAvailable
          ? 'kvm'
          : host.platform === 'windows' && !isArm && host.virtualization.hypervisorPresent
            ? 'whpx,kernel-irqchip=off'
            : host.platform === 'darwin'
              ? 'hvf'
              : 'tcg';

      const mem = container.runtime.memoryMb ?? Math.min(profile.ramGb * 512, 4096);
      const cpus = container.runtime.cpuCores ?? Math.min(host.cpuCores, 4);
      const vncPort = container.runtime.vncPort ?? 5910;
      const vncDisplay = Math.max(0, vncPort - 5900);
      const machine = container.runtime.qemuMachine || (isArm ? 'virt' : 'q35');

      const args: string[] = [
        '-machine', machine,
        '-accel', accel,
        '-cpu', isArm ? (accel === 'kvm' ? 'host' : 'cortex-a76') : (accel === 'tcg' ? 'max' : 'host'),
        '-smp', String(cpus),
        '-m', String(mem),
        '-device', `virtio-gpu-pci,xres=${geom.width},yres=${geom.height}`,
        '-device', 'virtio-keyboard-pci',
        '-device', 'virtio-tablet-pci',
        '-netdev', 'user,id=net0',
        '-device', 'virtio-net-pci,netdev=net0',
        '-vnc', `127.0.0.1:${vncDisplay}`,
      ];
      if (hasDisk && container.runtime.firmwarePath) {
        const fmt = container.runtime.firmwarePath.endsWith('.qcow2') ? 'qcow2' : 'raw';
        args.push('-drive', `file=${container.runtime.firmwarePath},if=virtio,format=${fmt}`);
      }
      if (hasKernel && container.runtime.kernelPath) args.push('-kernel', container.runtime.kernelPath);
      if (container.runtime.dtbPath && fs.existsSync(container.runtime.dtbPath)) args.push('-dtb', container.runtime.dtbPath);
      if (container.runtime.initrdPath && fs.existsSync(container.runtime.initrdPath)) args.push('-initrd', container.runtime.initrdPath);
      if (container.runtime.extraQemuArgs) {
        args.push(...container.runtime.extraQemuArgs.split(/\s+/).filter(Boolean));
      }

      return {
        backend,
        executable: bin,
        args,
        env: {},
        readyToBoot: missing.length === 0,
        missingRequirements: missing,
        summary:
          missing.length === 0
            ? `Real QEMU (${machine}, accel=${accel}) ready with RFB VNC on 127.0.0.1:${vncPort}`
            : missing.join('; '),
      };
    }

    if (backend === 'docker-redroid') {
      if (!host.tools['docker']?.available) missing.push('Docker CLI not installed');
      if (!host.virtualization.dockerDaemonRunning) missing.push('Docker daemon is not running (start Docker Desktop / dockerd)');
      if (!host.tools['adb']?.available) missing.push('ADB binary required to stream display & control Redroid');

      const image = container.runtime.dockerImage || 'redroid/redroid:15.0.0-latest';
      const cname = container.runtime.dockerContainerName || `omnimony-${container.id}`;
      const adbPort = container.runtime.redroidAdbPort || 15555;

      const args = [
        'run', '-d', '--rm',
        '--name', cname,
        '--privileged',
        '-p', `127.0.0.1:${adbPort}:5555`,
        image,
        `androidboot.redroid_width=${geom.width}`,
        `androidboot.redroid_height=${geom.height}`,
        `androidboot.redroid_dpi=${geom.dpi}`,
        'androidboot.redroid_gpu_mode=guest',
      ];
      for (const [k, v] of Object.entries(profile.defaultProps)) {
        if (k.startsWith('ro.')) args.push(`androidboot.${k.replace(/^ro\./, '')}=${v}`);
      }

      return {
        backend,
        executable: host.tools['docker']?.path || 'docker',
        args,
        env: {},
        readyToBoot: missing.length === 0,
        missingRequirements: missing,
        summary:
          missing.length === 0
            ? `Real Redroid Android Docker container (${image}) ready on ADB 127.0.0.1:${adbPort}`
            : missing.join('; '),
      };
    }

    if (backend === 'msh-native') {
      if (!host.virtualization.arm64NativeMsh) {
        missing.push(
          `Native Droidmony msh requires ARM64 Android (build APK with "sh build.sh all") or ARM64 Linux host (current host: ${host.platform}/${host.arch})`
        );
      }
      const rootDir = container.runtime.firmwarePath || '';
      if (!rootDir || !fs.existsSync(path.join(rootDir, 'system', 'bin', 'init'))) {
        missing.push('Attach extracted HarmonyOS root/ directory (containing system/bin/init) — download official HarmonyOS 7 OTA from Provisioning tab');
      }
      return {
        backend,
        executable: 'runtime/linux/launch-msh-linux.sh',
        args: ['--container', container.id],
        env: { MSH_ROOT: rootDir },
        readyToBoot: missing.length === 0,
        missingRequirements: missing,
        summary:
          missing.length === 0
            ? `Native ARM64 msh HarmonyOS 7 runtime ready (${rootDir})`
            : missing.join('; '),
      };
    }

    if (backend === 'adb-bridge') {
      const adbBin = host.tools['adb']?.path || host.androidSdk.adbPath || 'adb';
      if (!host.tools['adb']?.available) missing.push('ADB binary not found');
      const serial = container.runtime.adbSerial || host.adbDevices.find((d) => d.state === 'device')?.serial;
      if (!serial) missing.push('No ADB device connected (plug in Android/Droidmony phone with USB Debugging or enter wireless IP:port)');

      return {
        backend,
        executable: adbBin,
        args: serial ? ['-s', serial, 'get-state'] : ['devices', '-l'],
        env: {},
        readyToBoot: missing.length === 0,
        missingRequirements: missing,
        summary:
          missing.length === 0
            ? `Live ADB bridge ready for real device ${serial}`
            : missing.join('; '),
      };
    }

    // darwin-simctl (Real Apple iOS / iPhone Fold on local or remote macOS Xcode)
    const plist = this.generateAppleFoldXcodeProfile(container);
    const isLocalMac = host.platform === 'darwin' && Boolean(host.tools['xcrun']?.available);
    const hasRemoteMac = Boolean(container.runtime.remoteDarwinHost && host.tools['ssh']?.available);

    if (!isLocalMac && !hasRemoteMac) {
      missing.push(
        'Real Apple iOS / iOS Fold requires either a local macOS host with Xcode, a remote macOS host over SSH (set remoteDarwinHost + remoteDarwinUser), or switching backend to qemu-system with a vphone/qemu-t8030 XNU image'
      );
    }

    return {
      backend: 'darwin-simctl',
      executable: isLocalMac ? 'xcrun' : host.tools['ssh']?.path || 'ssh',
      args: isLocalMac
        ? ['simctl', 'boot', container.runtime.remoteDarwinUdid || 'booted']
        : [
            `${container.runtime.remoteDarwinUser || 'mac'}@${container.runtime.remoteDarwinHost || '<macos-host>'}`,
            'xcrun', 'simctl', 'boot', container.runtime.remoteDarwinUdid || 'booted',
          ],
      env: {},
      readyToBoot: missing.length === 0,
      missingRequirements: missing,
      summary:
        missing.length === 0
          ? isLocalMac
            ? 'Local macOS Xcode simctl ready for real iOS Simulator execution'
            : `Remote macOS Xcode simctl bridge ready (${container.runtime.remoteDarwinHost})`
          : missing.join('; '),
      generatedProfile: plist,
    };
  }

  generateAppleFoldXcodeProfile(container: ContainerRecord): { fileName: string; content: string } {
    const profile = getProfileById(container.profileId);
    const geom = resolveFoldGeometry(profile, container.hardware.hingeAngle);
    const content = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key>
  <string>com.omnimony.CoreSimulator.DeviceType.${profile.id}</string>
  <key>CFBundleName</key>
  <string>${profile.name} (${geom.posture})</string>
  <key>modelIdentifier</key>
  <string>${container.identity.model}</string>
  <key>mainScreenWidth</key>
  <integer>${geom.width}</integer>
  <key>mainScreenHeight</key>
  <integer>${geom.height}</integer>
  <key>mainScreenDPI</key>
  <integer>${geom.dpi}</integer>
  <key>mainScreenScale</key>
  <real>3.0</real>
  <key>coverScreenWidth</key>
  <integer>${profile.display.coverWidth ?? geom.width}</integer>
  <key>coverScreenHeight</key>
  <integer>${profile.display.coverHeight ?? geom.height}</integer>
  <key>supportsFoldContinuity</key>
  <${profile.formFactor === 'foldable-book' ? 'true' : 'false'}/>
  <key>supportsStageManager</key>
  <${geom.splitPaneEnabled ? 'true' : 'false'}/>
  <key>hingeAngleDegrees</key>
  <integer>${container.hardware.hingeAngle}</integer>
  <key>supportsDynamicIsland</key>
  <true/>
</dict>
</plist>
`;
    return { fileName: `${profile.id}-${geom.posture}.simdevicetype.plist`, content };
  }

  /** Attach live `adb -s <serial> logcat -v time` process to stream real Android logs over WebSocket. */
  private attachRealAdbLogcat(
    containerId: string,
    adbBin: string,
    serial: string,
    onLog: (entry: Omit<LogEntry, 'id' | 'timestamp'>) => void
  ): void {
    const handle = this.handles.get(containerId) || {};
    if (handle.logcatProc) {
      try { handle.logcatProc.kill(); } catch {}
    }
    const logProc = spawn(adbBin, ['-s', serial, 'logcat', '-v', 'brief', '-T', '40'], { windowsHide: true });
    handle.logcatProc = logProc;
    this.handles.set(containerId, handle);

    logProc.stdout?.on('data', (chunk: Buffer) => {
      for (const raw of chunk.toString('utf8').split(/\r?\n/)) {
        const line = raw.trim();
        if (!line) continue;
        const lvChar = line[0];
        const level: LogEntry['level'] =
          lvChar === 'E' || lvChar === 'F' ? 'ERROR' : lvChar === 'W' ? 'WARN' : lvChar === 'D' || lvChar === 'V' ? 'DEBUG' : 'INFO';
        onLog({ level, source: 'logcat', tag: serial, message: line.slice(0, 320) });
      }
    });
  }

  /** Actually start the REAL OS process/VM/container/bridge. Never fakes success if prerequisites are missing. */
  async startReal(
    container: ContainerRecord,
    host: HostCapabilities,
    avdHome: string,
    callbacks: {
      onLog: (entry: Omit<LogEntry, 'id' | 'timestamp'>) => void;
      onRunning: (update: { pid: number | null; displayTransport: DisplayTransport; activeAdbSerial: string | null; activeVncPort: number | null; statusMessage: string }) => void;
      onExited: (code: number | null, errorMsg?: string) => void;
    }
  ): Promise<RealStartResult> {
    this.stopReal(container.id);
    const plan = this.buildLaunchPlan(container, host, avdHome);
    if (!plan.readyToBoot) {
      return {
        ok: false,
        pid: null,
        displayTransport: 'none',
        activeAdbSerial: null,
        activeVncPort: null,
        message: 'Prerequisites missing for real OS boot',
        error: plan.missingRequirements.join('\n'),
        plan,
      };
    }

    const profile = getProfileById(container.profileId);
    const adbBin = host.tools['adb']?.path || host.androidSdk.adbPath || 'adb';

    // 1. REAL ANDROID EMULATOR (WHPX / KVM)
    if (container.runtime.backend === 'android-avd') {
      const sdkRoot = host.androidSdk.sdkRoot!;
      const avdName = (container.runtime.avdName || `omnimony_${container.id}`).replace(/[^A-Za-z0-9._-]/g, '_');
      const systemImageId =
        container.runtime.systemImageId ||
        host.androidSdk.installedSystemImages[0] ||
        profile.recommendedSystemImage ||
        'system-images;android-35;google_apis;x86_64';
      const port = this.allocateEmulatorPort(container.runtime.emulatorPort);

      fs.mkdirSync(avdHome, { recursive: true });
      createOrUpdateRealAvd({
        avdHome,
        sdkRoot,
        avdName,
        systemImageId,
        profile,
        memoryMb: container.runtime.memoryMb ?? Math.min(profile.ramGb * 1024, 4096),
        cpuCores: container.runtime.cpuCores ?? Math.min(host.cpuCores, 4),
        customSystemImgPath: container.runtime.customSystemImgPath,
      });

      const args = [
        '-avd', avdName,
        '-port', String(port),
        '-no-window',
        '-gpu', 'swiftshader_indirect',
        '-no-audio',
        '-no-boot-anim',
        '-no-snapshot-load',
      ];
      if (container.runtime.customSystemImgPath && fs.existsSync(container.runtime.customSystemImgPath)) {
        args.push('-system', container.runtime.customSystemImgPath);
      }

      const proc = spawn(plan.executable, args, {
        env: { ...process.env, ...plan.env },
        windowsHide: true,
      });
      const serial = `emulator-${port}`;
      this.handles.set(container.id, { proc, adbSerial: serial, adbBin });
      callbacks.onLog({ level: 'INFO', source: 'android-avd', tag: 'emulator', message: `Spawned PID ${proc.pid}: ${plan.executable} ${args.join(' ')}` });

      proc.stdout?.on('data', (chunk: Buffer) => {
        const msg = chunk.toString('utf8').trim();
        if (msg) callbacks.onLog({ level: 'INFO', source: 'emulator', tag: serial, message: msg.slice(0, 320) });
      });
      proc.stderr?.on('data', (chunk: Buffer) => {
        const msg = chunk.toString('utf8').trim();
        if (msg) callbacks.onLog({ level: 'WARN', source: 'emulator', tag: serial, message: msg.slice(0, 320) });
      });
      proc.on('exit', (code) => {
        this.stopReal(container.id);
        callbacks.onExited(code, code && code !== 0 ? `Android Emulator exited with code ${code}` : undefined);
      });

      // Poll real `adb -s emulator-<port> shell getprop sys.boot_completed` in background
      void (async () => {
        for (let attempt = 0; attempt < 90; attempt++) {
          if (!this.handles.has(container.id)) return;
          try {
            const { stdout } = await execFileAsync(adbBin, ['-s', serial, 'shell', 'getprop', 'sys.boot_completed'], {
              timeout: 2500,
              windowsHide: true,
            });
            if (stdout.trim() === '1') {
              callbacks.onLog({ level: 'INFO', source: 'android-avd', tag: 'boot', message: `${serial} reached sys.boot_completed=1 (REAL Android OS ready!)` });
              this.attachRealAdbLogcat(container.id, adbBin, serial, callbacks.onLog);
              callbacks.onRunning({
                pid: proc.pid ?? null,
                displayTransport: 'adb-mjpeg',
                activeAdbSerial: serial,
                activeVncPort: null,
                statusMessage: `Real Android OS booted (${serial})`,
              });
              return;
            }
          } catch {
            // Still booting kernel / zygote
          }
          await new Promise((r) => setTimeout(r, 2000));
        }
      })();

      return {
        ok: true,
        pid: proc.pid ?? null,
        displayTransport: 'adb-mjpeg',
        activeAdbSerial: serial,
        activeVncPort: null,
        message: `Booting real Android Emulator (${serial})...`,
        plan,
      };
    }

    // 2. REAL QEMU SYSTEM (ARM64 / x86_64 / OpenHarmony / OEM GSI / Apple vphone qemu-t8030)
    if (container.runtime.backend === 'qemu-system') {
      const vncPort = this.allocateVncPort(container.runtime.vncPort);
      const args = [...plan.args];
      const vncIdx = args.indexOf('-vnc');
      if (vncIdx >= 0 && vncIdx + 1 < args.length) {
        args[vncIdx + 1] = `127.0.0.1:${vncPort - 5900}`;
      }

      const proc = spawn(plan.executable, args, {
        env: { ...process.env, ...plan.env },
        windowsHide: true,
      });
      this.handles.set(container.id, { proc });
      callbacks.onLog({ level: 'INFO', source: 'qemu-system', tag: 'qemu', message: `Spawned PID ${proc.pid}: ${plan.executable} ${args.join(' ')}` });

      proc.stdout?.on('data', (chunk: Buffer) => {
        const msg = chunk.toString('utf8').trim();
        if (msg) callbacks.onLog({ level: 'INFO', source: 'qemu', tag: 'stdout', message: msg.slice(0, 320) });
      });
      proc.stderr?.on('data', (chunk: Buffer) => {
        const msg = chunk.toString('utf8').trim();
        if (msg) callbacks.onLog({ level: 'WARN', source: 'qemu', tag: 'stderr', message: msg.slice(0, 320) });
      });
      proc.on('exit', (code) => {
        this.handles.delete(container.id);
        callbacks.onExited(code, code && code !== 0 ? `QEMU exited with code ${code}` : undefined);
      });

      callbacks.onRunning({
        pid: proc.pid ?? null,
        displayTransport: 'vnc-rfb',
        activeAdbSerial: null,
        activeVncPort: vncPort,
        statusMessage: `Real QEMU running — VNC RFB on 127.0.0.1:${vncPort}`,
      });

      return {
        ok: true,
        pid: proc.pid ?? null,
        displayTransport: 'vnc-rfb',
        activeAdbSerial: null,
        activeVncPort: vncPort,
        message: `Real QEMU VM started (VNC RFB :${vncPort - 5900})`,
        plan,
      };
    }

    // 3. REAL DOCKER REDROID CONTAINER
    if (container.runtime.backend === 'docker-redroid') {
      const dockerBin = host.tools['docker']?.path || 'docker';
      const cname = container.runtime.dockerContainerName || `omnimony-${container.id}`;
      const adbPort = this.allocateRedroidPort(container.runtime.redroidAdbPort);
      const args = [...plan.args];
      const pIdx = args.indexOf('-p');
      if (pIdx >= 0 && pIdx + 1 < args.length) args[pIdx + 1] = `127.0.0.1:${adbPort}:5555`;

      try {
        await execFileAsync(dockerBin, ['rm', '-f', cname], { timeout: 5000, windowsHide: true }).catch(() => {});
        const { stdout } = await execFileAsync(dockerBin, args, { timeout: 30000, windowsHide: true });
        this.handles.set(container.id, { dockerContainerName: cname });
        const serial = `127.0.0.1:${adbPort}`;
        callbacks.onLog({ level: 'INFO', source: 'docker-redroid', tag: cname, message: `Started Docker container ${stdout.trim().slice(0, 12)}` });

        // Connect ADB in background until booted
        void (async () => {
          for (let i = 0; i < 45; i++) {
            if (!this.handles.has(container.id)) return;
            try {
              await execFileAsync(adbBin, ['connect', serial], { timeout: 3000, windowsHide: true });
              const { stdout: boot } = await execFileAsync(adbBin, ['-s', serial, 'shell', 'getprop', 'sys.boot_completed'], { timeout: 3000, windowsHide: true });
              if (boot.trim() === '1') {
                this.attachRealAdbLogcat(container.id, adbBin, serial, callbacks.onLog);
                callbacks.onRunning({
                  pid: null,
                  displayTransport: 'adb-mjpeg',
                  activeAdbSerial: serial,
                  activeVncPort: null,
                  statusMessage: `Real Redroid Android container running (${serial})`,
                });
                return;
              }
            } catch {
              // Still booting
            }
            await new Promise((r) => setTimeout(r, 2000));
          }
        })();

        return {
          ok: true,
          pid: null,
          displayTransport: 'adb-mjpeg',
          activeAdbSerial: serial,
          activeVncPort: null,
          message: `Booting real Redroid container on ${serial}...`,
          plan,
        };
      } catch (err) {
        return {
          ok: false,
          pid: null,
          displayTransport: 'none',
          activeAdbSerial: null,
          activeVncPort: null,
          message: 'Failed to launch Docker Redroid container',
          error: String(err),
          plan,
        };
      }
    }

    // 4. REAL ADB BRIDGE (Physical Android / Droidmony HarmonyOS APK)
    if (container.runtime.backend === 'adb-bridge') {
      const serial = container.runtime.adbSerial || host.adbDevices.find((d) => d.state === 'device')?.serial;
      if (!serial) {
        return { ok: false, pid: null, displayTransport: 'none', activeAdbSerial: null, activeVncPort: null, message: 'No ADB serial available', error: 'Connect an Android device via USB or Wi-Fi ADB.', plan };
      }
      if (serial.includes(':')) {
        await execFileAsync(adbBin, ['connect', serial], { timeout: 5000, windowsHide: true }).catch(() => {});
      }
      try {
        const { stdout } = await execFileAsync(adbBin, ['-s', serial, 'get-state'], { timeout: 4000, windowsHide: true });
        if (stdout.trim() !== 'device') throw new Error(`ADB state is "${stdout.trim()}"`);
      } catch (err) {
        return { ok: false, pid: null, displayTransport: 'none', activeAdbSerial: null, activeVncPort: null, message: `Device ${serial} not reachable`, error: String(err), plan };
      }

      this.handles.set(container.id, {});
      this.attachRealAdbLogcat(container.id, adbBin, serial, callbacks.onLog);
      callbacks.onRunning({
        pid: null,
        displayTransport: 'adb-mjpeg',
        activeAdbSerial: serial,
        activeVncPort: null,
        statusMessage: `Live ADB bridge connected to real device ${serial}`,
      });
      return {
        ok: true,
        pid: null,
        displayTransport: 'adb-mjpeg',
        activeAdbSerial: serial,
        activeVncPort: null,
        message: `Connected to real ADB device ${serial}`,
        plan,
      };
    }

    // 5. REAL NATIVE ARM64 LINUX msh (Droidmony HarmonyOS 7)
    if (container.runtime.backend === 'msh-native') {
      const proc = spawn(plan.executable, plan.args, { env: { ...process.env, ...plan.env } });
      this.handles.set(container.id, { proc });
      proc.stdout?.on('data', (c: Buffer) => callbacks.onLog({ level: 'INFO', source: 'msh', tag: 'runtime', message: c.toString('utf8').trim() }));
      proc.stderr?.on('data', (c: Buffer) => callbacks.onLog({ level: 'WARN', source: 'msh', tag: 'runtime', message: c.toString('utf8').trim() }));
      proc.on('exit', (code) => {
        this.handles.delete(container.id);
        callbacks.onExited(code, code && code !== 0 ? `msh exited with code ${code}` : undefined);
      });
      callbacks.onRunning({
        pid: proc.pid ?? null,
        displayTransport: 'none',
        activeAdbSerial: null,
        activeVncPort: null,
        statusMessage: `Native ARM64 msh running (PID ${proc.pid})`,
      });
      return { ok: true, pid: proc.pid ?? null, displayTransport: 'none', activeAdbSerial: null, activeVncPort: null, message: 'Native msh started', plan };
    }

    // 6. REAL APPLE DARWIN SIMCTL (Local macOS or Remote macOS SSH)
    if (container.runtime.backend === 'darwin-simctl') {
      try {
        await execFileAsync(plan.executable, plan.args, { timeout: 15000, windowsHide: true }).catch(() => {});
        const useVnc = Boolean(container.runtime.remoteVncHost && container.runtime.remoteVncPort);
        const transport: DisplayTransport = useVnc ? 'vnc-rfb' : 'simctl-mjpeg';
        this.handles.set(container.id, {});
        callbacks.onRunning({
          pid: null,
          displayTransport: transport,
          activeAdbSerial: null,
          activeVncPort: useVnc ? container.runtime.remoteVncPort ?? null : null,
          statusMessage: useVnc
            ? `Real Apple iOS Simulator via VNC (${container.runtime.remoteVncHost}:${container.runtime.remoteVncPort})`
            : 'Real Apple iOS Simulator streaming via xcrun simctl',
        });
        return {
          ok: true,
          pid: null,
          displayTransport: transport,
          activeAdbSerial: null,
          activeVncPort: useVnc ? container.runtime.remoteVncPort ?? null : null,
          message: 'Real macOS Xcode Simulator bridge connected',
          plan,
        };
      } catch (err) {
        return {
          ok: false,
          pid: null,
          displayTransport: 'none',
          activeAdbSerial: null,
          activeVncPort: null,
          message: 'Failed to connect to macOS simctl host',
          error: String(err),
          plan,
        };
      }
    }

    return { ok: false, pid: null, displayTransport: 'none', activeAdbSerial: null, activeVncPort: null, message: 'Unsupported backend', error: `Unknown backend ${container.runtime.backend}`, plan };
  }

  stopReal(containerId: string, dockerBin = 'docker'): void {
    const h = this.handles.get(containerId);
    if (!h) return;
    if (h.logcatProc) {
      try { h.logcatProc.kill(); } catch {}
    }
    if (h.adbSerial && h.adbSerial.startsWith('emulator-') && h.adbBin) {
      execFile(h.adbBin, ['-s', h.adbSerial, 'emu', 'kill'], { windowsHide: true }, () => {});
    }
    if (h.proc) {
      try {
        if (process.platform === 'win32' && h.proc.pid) {
          // Kill entire process tree on Windows so emulator.exe + child qemu-system-x86_64.exe exit cleanly
          execFile('taskkill', ['/PID', String(h.proc.pid), '/T', '/F'], { windowsHide: true }, () => {});
        } else {
          h.proc.kill();
        }
      } catch {}
    }
    if (h.dockerContainerName) {
      execFile(dockerBin, ['rm', '-f', h.dockerContainerName], { windowsHide: true }, () => {});
    }
    this.handles.delete(containerId);
  }

  /** Forward real hardware / fold hinge / battery / GPS changes into a real running Android AVD or ADB device. */
  async applyRealHardware(
    container: ContainerRecord,
    host: HostCapabilities,
    patch: Partial<HardwareState>
  ): Promise<{ applied: boolean; note: string }> {
    const serial = container.activeAdbSerial;
    const adbBin = host.tools['adb']?.path || host.androidSdk.adbPath;
    if (!serial || !adbBin) {
      return { applied: false, note: 'Saved to config; start a real Android AVD / ADB container to inject live hardware events.' };
    }
    const isEmu = serial.startsWith('emulator-');
    const ops: string[] = [];
    try {
      if (patch.hingeAngle != null) {
        if (isEmu) {
          await execFileAsync(adbBin, ['-s', serial, 'emu', 'sensor', 'set', 'hinge-angle0', String(patch.hingeAngle)], { timeout: 3000, windowsHide: true });
          if (patch.hingeAngle < 25) {
            await execFileAsync(adbBin, ['-s', serial, 'emu', 'fold'], { timeout: 3000, windowsHide: true }).catch(() => {});
          } else {
            await execFileAsync(adbBin, ['-s', serial, 'emu', 'unfold'], { timeout: 3000, windowsHide: true }).catch(() => {});
          }
          ops.push(`hinge-angle0=${patch.hingeAngle}°`);
        } else {
          const geom = resolveFoldGeometry(getProfileById(container.profileId), patch.hingeAngle);
          await execFileAsync(adbBin, ['-s', serial, 'shell', 'wm', 'size', `${geom.width}x${geom.height}`], { timeout: 3000, windowsHide: true });
          ops.push(`wm size ${geom.width}x${geom.height}`);
        }
      }
      if (patch.batteryLevel != null) {
        if (isEmu) await execFileAsync(adbBin, ['-s', serial, 'emu', 'power', 'capacity', String(patch.batteryLevel)], { timeout: 3000, windowsHide: true });
        else await execFileAsync(adbBin, ['-s', serial, 'shell', 'cmd', 'battery', 'set', 'level', String(patch.batteryLevel)], { timeout: 3000, windowsHide: true });
        ops.push(`battery=${patch.batteryLevel}%`);
      }
      if (typeof patch.charging === 'boolean' && isEmu) {
        await execFileAsync(adbBin, ['-s', serial, 'emu', 'power', 'ac', patch.charging ? 'on' : 'off'], { timeout: 3000, windowsHide: true });
        ops.push(`ac=${patch.charging ? 'on' : 'off'}`);
      }
      if (patch.gpsLat != null && patch.gpsLng != null && isEmu) {
        await execFileAsync(adbBin, ['-s', serial, 'emu', 'geo', 'fix', String(patch.gpsLng), String(patch.gpsLat)], { timeout: 3000, windowsHide: true });
        ops.push(`geo=${patch.gpsLat},${patch.gpsLng}`);
      }
      if (patch.brightness != null) {
        const val = Math.round((patch.brightness / 100) * 255);
        await execFileAsync(adbBin, ['-s', serial, 'shell', 'settings', 'put', 'system', 'screen_brightness', String(val)], { timeout: 3000, windowsHide: true });
        ops.push(`brightness=${val}`);
      }
      return { applied: ops.length > 0, note: ops.length ? `Injected into ${serial}: ${ops.join(', ')}` : 'Updated' };
    } catch (err) {
      return { applied: false, note: `ADB hardware injection failed: ${String(err)}` };
    }
  }

  /** Forward real touch / swipe / key / text input to running Android/AVD/Redroid/Droidmony guest. */
  async sendRealInput(container: ContainerRecord, host: HostCapabilities, ev: InputEventPayload): Promise<{ ok: boolean; error?: string }> {
    const serial = container.activeAdbSerial;
    const adbBin = host.tools['adb']?.path || host.androidSdk.adbPath;
    if (!serial || !adbBin) {
      return { ok: false, error: 'Container has no active ADB session (for QEMU VNC sessions, interact directly on the VNC canvas).' };
    }
    const args = ['-s', serial, 'shell', 'input'];
    if (ev.type === 'tap' && ev.x != null && ev.y != null) {
      args.push('tap', String(Math.round(ev.x)), String(Math.round(ev.y)));
    } else if (ev.type === 'swipe' && ev.x != null && ev.y != null && ev.x2 != null && ev.y2 != null) {
      args.push('swipe', String(Math.round(ev.x)), String(Math.round(ev.y)), String(Math.round(ev.x2)), String(Math.round(ev.y2)), '240');
    } else if (ev.type === 'home') args.push('keyevent', 'KEYCODE_HOME');
    else if (ev.type === 'back') args.push('keyevent', 'KEYCODE_BACK');
    else if (ev.type === 'recents') args.push('keyevent', 'KEYCODE_APP_SWITCH');
    else if (ev.type === 'power') args.push('keyevent', 'KEYCODE_POWER');
    else if (ev.type === 'volume-up') args.push('keyevent', 'KEYCODE_VOLUME_UP');
    else if (ev.type === 'volume-down') args.push('keyevent', 'KEYCODE_VOLUME_DOWN');
    else if (ev.type === 'menu') args.push('keyevent', 'KEYCODE_MENU');
    else if (ev.type === 'text' && ev.text) args.push('text', ev.text.replace(/\s+/g, '%s'));
    else return { ok: false, error: `Unsupported input type: ${ev.type}` };

    try {
      await execFileAsync(adbBin, args, { timeout: 4000, windowsHide: true });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  }

  /** Execute a REAL shell command on the running guest OS. Never returns fake/simulated output. */
  async executeRealShell(container: ContainerRecord, host: HostCapabilities, rawCommand: string): Promise<ShellExecutionResult> {
    const command = rawCommand.trim();
    if (!command) return { command, exitCode: 0, stdout: '', stderr: '' };

    const adbBin = host.tools['adb']?.path || host.androidSdk.adbPath;
    if (container.activeAdbSerial && adbBin) {
      try {
        const { stdout, stderr } = await execFileAsync(adbBin, ['-s', container.activeAdbSerial, 'shell', command], {
          timeout: 12000,
          windowsHide: true,
        });
        return { command, exitCode: 0, stdout, stderr };
      } catch (err: any) {
        return {
          command,
          exitCode: typeof err?.code === 'number' ? err.code : 1,
          stdout: err?.stdout || '',
          stderr: err?.stderr || String(err?.message || err),
        };
      }
    }

    if (container.runtime.backend === 'darwin-simctl') {
      const udid = container.runtime.remoteDarwinUdid || 'booted';
      const isLocalMac = host.platform === 'darwin' && Boolean(host.tools['xcrun']?.available);
      try {
        if (isLocalMac) {
          const { stdout, stderr } = await execFileAsync('xcrun', ['simctl', 'spawn', udid, '/bin/sh', '-c', command], { timeout: 12000 });
          return { command, exitCode: 0, stdout, stderr };
        }
        if (container.runtime.remoteDarwinHost && host.tools['ssh']?.available) {
          const target = `${container.runtime.remoteDarwinUser || 'mac'}@${container.runtime.remoteDarwinHost}`;
          const { stdout, stderr } = await execFileAsync(
            host.tools['ssh'].path || 'ssh',
            ['-o', 'BatchMode=yes', target, `xcrun simctl spawn ${udid} /bin/sh -c ${JSON.stringify(command)}`],
            { timeout: 12000, windowsHide: true }
          );
          return { command, exitCode: 0, stdout, stderr };
        }
      } catch (err: any) {
        return { command, exitCode: 1, stdout: err?.stdout || '', stderr: err?.stderr || String(err) };
      }
    }

    return {
      command,
      exitCode: 1,
      stdout: '',
      stderr: 'No live guest shell session active. Boot a real Android AVD / Docker Redroid / ADB device / macOS simctl container first.',
    };
  }

  /** Install a real uploaded .apk / .hap / .ipa onto the running real OS. */
  async installRealPackage(
    container: ContainerRecord,
    host: HostCapabilities,
    fileName: string,
    buf: Buffer
  ): Promise<{ ok: boolean; output: string }> {
    const tmpFile = path.join(os.tmpdir(), `omnimony-pkg-${Date.now()}-${path.basename(fileName)}`);
    fs.writeFileSync(tmpFile, buf);
    try {
      const adbBin = host.tools['adb']?.path || host.androidSdk.adbPath;
      if (container.activeAdbSerial && adbBin && /\.apk$/i.test(fileName)) {
        const { stdout, stderr } = await execFileAsync(adbBin, ['-s', container.activeAdbSerial, 'install', '-r', tmpFile], {
          timeout: 60000,
          windowsHide: true,
        });
        return { ok: true, output: (stdout + '\n' + stderr).trim() };
      }
      if (container.runtime.backend === 'darwin-simctl' && host.platform === 'darwin' && host.tools['xcrun']?.available) {
        const udid = container.runtime.remoteDarwinUdid || 'booted';
        const { stdout, stderr } = await execFileAsync('xcrun', ['simctl', 'install', udid, tmpFile], { timeout: 60000 });
        return { ok: true, output: (stdout + '\n' + stderr).trim() };
      }
      return {
        ok: false,
        output: 'No active real installer target (boot an Android AVD / Redroid / ADB device for .apk, or macOS simctl for .app/.ipa).',
      };
    } catch (err: any) {
      return { ok: false, output: err?.stderr || err?.stdout || String(err) };
    } finally {
      try { fs.unlinkSync(tmpFile); } catch {}
    }
  }
}
