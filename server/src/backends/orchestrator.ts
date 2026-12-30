import { execFile, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import { getProfileById, OS_FAMILIES, resolveFoldGeometry } from '../catalog/systems.js';
import type {
  BackendId,
  ContainerRecord,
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
  canExecuteDirectly: boolean;
  reason: string;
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
  cwd: string;
}

export class RuntimeOrchestrator {
  private readonly processes = new Map<string, ChildProcess>();

  /** Build the exact command line / bridge plan for any container & backend. */
  buildLaunchPlan(container: ContainerRecord, host: HostCapabilities): BackendLaunchPlan {
    const profile = getProfileById(container.profileId);
    const geom = resolveFoldGeometry(profile, container.hardware.hingeAngle);
    const backend = container.runtime.backend;

    if (backend === 'qemu-kvm' || backend === 'qemu-whpx') {
      const isArm = profile.arch !== 'x86_64';
      const toolKey = isArm ? 'qemu-system-aarch64' : 'qemu-system-x86_64';
      const tool = host.tools[toolKey];
      const accel =
        backend === 'qemu-kvm' && host.virtualization.kvmAvailable
          ? 'kvm'
          : backend === 'qemu-whpx' && host.platform === 'windows'
            ? 'whpx,kernel-irqchip=off'
            : host.platform === 'darwin'
              ? 'hvf'
              : 'tcg';
      const mem = container.runtime.memoryMb ?? Math.min(profile.ramGb * 512, 4096);
      const cpus = container.runtime.cpuCores ?? Math.min(host.cpuCores, 4);
      const vncDisplay = Math.max(0, (container.runtime.vncPort ?? 5900) - 5900);

      const args: string[] = [
        '-machine', isArm ? 'virt' : 'q35',
        '-accel', accel,
        '-cpu', isArm ? (accel === 'kvm' ? 'host' : 'cortex-a76') : (accel === 'tcg' ? 'max' : 'host'),
        '-smp', String(cpus),
        '-m', String(mem),
        '-device', 'virtio-gpu-pci,xres=' + geom.width + ',yres=' + geom.height,
        '-device', 'virtio-keyboard-pci',
        '-device', 'virtio-tablet-pci',
        '-netdev', 'user,id=net0',
        '-device', 'virtio-net-pci,netdev=net0',
        '-vnc', `127.0.0.1:${vncDisplay}`,
      ];

      if (container.runtime.firmwarePath) {
        args.push('-drive', `file=${container.runtime.firmwarePath},if=virtio,format=raw`);
      }
      if (container.runtime.kernelPath) {
        args.push('-kernel', container.runtime.kernelPath);
      }
      if (container.runtime.initrdPath) {
        args.push('-initrd', container.runtime.initrdPath);
      }

      const hasFirmware = Boolean(container.runtime.firmwarePath && fs.existsSync(container.runtime.firmwarePath));
      const canExec = Boolean(tool?.available && hasFirmware);

      return {
        backend,
        executable: tool?.path || toolKey,
        args,
        env: { OMNIMONY_CONTAINER_ID: container.id, OMNIMONY_PROFILE: profile.id },
        canExecuteDirectly: canExec,
        reason: !tool?.available
          ? `${toolKey} not found on host; running interactive sandbox fallback.`
          : !hasFirmware
            ? 'No bootable firmware/disk image attached yet; configure firmwarePath to launch live QEMU.'
            : `Ready to boot ${profile.name} via QEMU (${accel}).`,
      };
    }

    if (backend === 'msh-native') {
      const canExec = host.virtualization.arm64NativeMsh && Boolean(container.runtime.firmwarePath);
      return {
        backend,
        executable: 'runtime/linux/launch-msh-linux.sh',
        args: ['--container', container.id, '--profile', profile.id, '--width', String(geom.width), '--height', String(geom.height)],
        env: {
          OMNIMONY_CONTAINER: container.id,
          MSH_ROOT: container.runtime.firmwarePath || `/var/lib/omnimony/${container.id}/root`,
        },
        canExecuteDirectly: canExec,
        reason: host.virtualization.arm64NativeMsh
          ? 'ARM64 Linux host detected; attach extracted HarmonyOS rootfs to execute msh natively.'
          : 'msh native user-space runtime requires an ARM64 Android or ARM64 Linux host; running interactive sandbox on this host.',
      };
    }

    if (backend === 'linux-container') {
      const waydroid = host.tools['waydroid'];
      return {
        backend,
        executable: waydroid?.path || 'waydroid',
        args: ['session', 'start'],
        env: { OMNIMONY_PROFILE: profile.id, OMNIMONY_CONTAINER_ID: container.id },
        canExecuteDirectly: Boolean(host.platform === 'linux' && waydroid?.available),
        reason: host.platform === 'linux' && waydroid?.available
          ? 'Waydroid Linux container runtime detected.'
          : 'Linux container backend requires Linux + Waydroid/LXC; running interactive sandbox.',
      };
    }

    if (backend === 'adb-bridge') {
      const adb = host.tools['adb'];
      const serial = container.runtime.adbSerial || host.adbDevices[0]?.serial;
      const canExec = Boolean(adb?.available && serial);
      return {
        backend,
        executable: adb?.path || 'adb',
        args: serial ? ['-s', serial, 'shell', 'getprop', 'ro.product.model'] : ['devices', '-l'],
        env: {},
        canExecuteDirectly: canExec,
        reason: canExec
          ? `Bridged to physical/emulated Android device ${serial} via ADB.`
          : 'No connected ADB device found; connect an Android phone with USB debugging enabled or use interactive sandbox.',
      };
    }

    if (backend === 'darwin-bridge') {
      const plist = this.generateAppleFoldXcodeProfile(container);
      const isLocalMac = host.platform === 'darwin' && Boolean(host.tools['xcrun']?.available);
      const hasRemote = Boolean(container.runtime.remoteDarwinHost && host.tools['ssh']?.available);
      if (isLocalMac) {
        return {
          backend,
          executable: 'xcrun',
          args: ['simctl', 'boot', container.runtime.remoteDarwinUdid || 'booted'],
          env: {},
          canExecuteDirectly: true,
          reason: 'macOS Xcode simctl detected locally.',
          generatedProfile: plist,
        };
      }
      if (hasRemote) {
        const target = `${container.runtime.remoteDarwinUser || 'mac'}@${container.runtime.remoteDarwinHost}`;
        return {
          backend,
          executable: host.tools['ssh']?.path || 'ssh',
          args: [target, 'xcrun', 'simctl', 'list', 'devices', '--json'],
          env: {},
          canExecuteDirectly: true,
          reason: `Remote macOS Xcode simctl bridge configured for ${target}.`,
          generatedProfile: plist,
        };
      }
      return {
        backend,
        executable: 'xcrun',
        args: ['simctl', 'list', 'devices'],
        env: {},
        canExecuteDirectly: false,
        reason: 'Apple iOS / iOS Fold native execution requires a local or remote macOS host with Xcode simctl; running built-in iOS / iOS Fold Interactive Runtime & Xcode Foldable Profile generator.',
        generatedProfile: plist,
      };
    }

    return {
      backend: 'sandbox',
      executable: 'omnimony-sandbox',
      args: ['--container', container.id, '--profile', profile.id],
      env: {},
      canExecuteDirectly: true,
      reason: `Interactive multi-OS runtime sandbox active for ${profile.name}.`,
    };
  }

  /** Generate an authentic Xcode CoreSimulator custom DeviceType plist for Apple iPhone Fold / iOS. */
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

  /** Attempt to launch external process if QEMU / real backend is executable directly. */
  startExternalIfReady(
    container: ContainerRecord,
    host: HostCapabilities,
    onLog: (entry: Omit<LogEntry, 'id' | 'timestamp'>) => void
  ): { startedExternal: boolean; plan: BackendLaunchPlan } {
    const plan = this.buildLaunchPlan(container, host);
    if (!plan.canExecuteDirectly || container.runtime.backend === 'sandbox' || container.runtime.backend === 'adb-bridge') {
      return { startedExternal: false, plan };
    }
    if (container.runtime.backend === 'qemu-kvm' || container.runtime.backend === 'qemu-whpx') {
      try {
        const proc = spawn(plan.executable, plan.args, {
          env: { ...process.env, ...plan.env },
          windowsHide: true,
        });
        this.processes.set(container.id, proc);
        proc.stdout?.on('data', (chunk: Buffer) => {
          onLog({ level: 'INFO', source: container.runtime.backend, tag: 'qemu', message: chunk.toString('utf8').trim() });
        });
        proc.stderr?.on('data', (chunk: Buffer) => {
          onLog({ level: 'WARN', source: container.runtime.backend, tag: 'qemu', message: chunk.toString('utf8').trim() });
        });
        proc.on('exit', (code) => {
          this.processes.delete(container.id);
          onLog({ level: 'INFO', source: container.runtime.backend, tag: 'qemu', message: `QEMU exited with code ${code}` });
        });
        return { startedExternal: true, plan };
      } catch (err) {
        onLog({
          level: 'WARN',
          source: container.runtime.backend,
          tag: 'launcher',
          message: `Failed to spawn external backend (${String(err)}), continuing in interactive sandbox.`,
        });
      }
    }
    return { startedExternal: false, plan };
  }

  stopExternal(containerId: string): void {
    const proc = this.processes.get(containerId);
    if (proc) {
      try {
        proc.kill();
      } catch {
        // Ignore already-dead processes
      }
      this.processes.delete(containerId);
    }
  }

  /** Capture a real PNG screenshot from an ADB-bridged device when available. */
  async captureAdbScreenshot(adbPath: string, serial: string): Promise<Buffer | null> {
    try {
      const { stdout } = await execFileAsync(adbPath, ['-s', serial, 'exec-out', 'screencap', '-p'], {
        encoding: 'buffer',
        maxBuffer: 20 * 1024 * 1024,
        timeout: 6000,
        windowsHide: true,
      });
      return stdout as unknown as Buffer;
    } catch {
      return null;
    }
  }

  /** Forward touch/swipe/key events to an ADB-bridged Android device. */
  async sendAdbInput(adbPath: string, serial: string, ev: InputEventPayload): Promise<boolean> {
    const args = ['-s', serial, 'shell', 'input'];
    if (ev.type === 'tap' && ev.x != null && ev.y != null) {
      args.push('tap', String(Math.round(ev.x)), String(Math.round(ev.y)));
    } else if (ev.type === 'swipe' && ev.x != null && ev.y != null && ev.x2 != null && ev.y2 != null) {
      args.push('swipe', String(Math.round(ev.x)), String(Math.round(ev.y)), String(Math.round(ev.x2)), String(Math.round(ev.y2)), '240');
    } else if (ev.type === 'home') {
      args.push('keyevent', 'KEYCODE_HOME');
    } else if (ev.type === 'back') {
      args.push('keyevent', 'KEYCODE_BACK');
    } else if (ev.type === 'recents') {
      args.push('keyevent', 'KEYCODE_APP_SWITCH');
    } else if (ev.type === 'power') {
      args.push('keyevent', 'KEYCODE_POWER');
    } else if (ev.type === 'volume-up') {
      args.push('keyevent', 'KEYCODE_VOLUME_UP');
    } else if (ev.type === 'volume-down') {
      args.push('keyevent', 'KEYCODE_VOLUME_DOWN');
    } else if (ev.type === 'text' && ev.text) {
      args.push('text', ev.text.replace(/\s+/g, '%s'));
    } else {
      return false;
    }
    try {
      await execFileAsync(adbPath, args, { timeout: 3000, windowsHide: true });
      return true;
    } catch {
      return false;
    }
  }

  /** Execute a shell command either via live ADB bridge or the authentic multi-OS virtual shell. */
  async executeShell(
    container: ContainerRecord,
    host: HostCapabilities,
    rawCommand: string
  ): Promise<ShellExecutionResult> {
    const command = rawCommand.trim();
    if (!command) {
      return { command, exitCode: 0, stdout: '', stderr: '', cwd: '/' };
    }

    // Forward to real ADB device if configured and connected
    if (container.runtime.backend === 'adb-bridge' && host.tools['adb']?.available && container.runtime.adbSerial) {
      try {
        const { stdout, stderr } = await execFileAsync(
          host.tools['adb'].path || 'adb',
          ['-s', container.runtime.adbSerial, 'shell', command],
          { timeout: 6000, windowsHide: true }
        );
        return { command, exitCode: 0, stdout, stderr, cwd: '/' };
      } catch (err: any) {
        return {
          command,
          exitCode: typeof err?.code === 'number' ? err.code : 1,
          stdout: err?.stdout || '',
          stderr: err?.stderr || String(err?.message || err),
          cwd: '/',
        };
      }
    }

    const profile = getProfileById(container.profileId);
    const meta = OS_FAMILIES[container.family];
    const geom = resolveFoldGeometry(profile, container.hardware.hingeAngle);
    const parts = command.split(/\s+/);
    const cmd = parts[0];
    const rest = parts.slice(1);
    const isApple = container.family === 'ios' || container.family === 'ios-fold';
    const isHarmony = container.family === 'harmonyos';

    if (cmd === 'help') {
      const cmds = isApple
        ? ['sw_vers', 'sysctl', 'uname -a', 'ps', 'ls [path]', 'cat <file>', 'df -h', 'foldctl status', 'apps', 'ip addr', 'id', 'date']
        : isHarmony
          ? ['param get [key]', 'bm dump -a', 'hidumper -s Display', 'uname -a', 'ps', 'ls [path]', 'cat <file>', 'df -h', 'free -m', 'foldctl status', 'ip addr', 'id']
          : ['getprop [key]', 'pm list packages', 'wm size', 'wm density', 'uname -a', 'ps', 'ls [path]', 'cat <file>', 'df -h', 'free -m', 'foldctl status', 'ip addr', 'id'];
      return {
        command,
        exitCode: 0,
        stdout: `OmniMony ${meta.name} Shell (${profile.name})\nAvailable commands: ${cmds.join(', ')}\n`,
        stderr: '',
        cwd: '/',
      };
    }

    if (cmd === 'uname') {
      const out = isApple
        ? `Darwin ${container.identity.model} 25.0.0 Darwin Kernel Version 25.0.0: XNU-11215.41.3 ${profile.arch}`
        : isHarmony
          ? `Linux ${container.identity.model} 6.6.30-msh #1 SMP PREEMPT ${profile.arch} OpenHarmony`
          : `Linux ${container.identity.model} 6.6.46-android15-gki #1 SMP PREEMPT ${profile.arch} Android`;
      return { command, exitCode: 0, stdout: out + '\n', stderr: '', cwd: '/' };
    }

    if (cmd === 'id' || cmd === 'whoami') {
      const out = cmd === 'whoami'
        ? (isApple ? 'mobile' : 'root')
        : isApple
          ? 'uid=501(mobile) gid=501(mobile) groups=501(mobile),250(_analyticsusers)'
          : 'uid=0(root) gid=0(root) context=u:r:su:s0';
      return { command, exitCode: 0, stdout: out + '\n', stderr: '', cwd: '/' };
    }

    if (cmd === 'date') {
      return { command, exitCode: 0, stdout: new Date().toISOString() + '\n', stderr: '', cwd: '/' };
    }

    if (cmd === 'sw_vers') {
      return {
        command,
        exitCode: 0,
        stdout: `ProductName:\t\t${meta.name}\nProductVersion:\t\t${profile.osVersion}\nBuildVersion:\t\t23A5297m\nHardwareModel:\t\t${container.identity.model}\n`,
        stderr: '',
        cwd: '/',
      };
    }

    if (cmd === 'sysctl' || cmd === 'getprop' || (cmd === 'param' && rest[0] === 'get')) {
      const merged: Record<string, string> = {
        ...profile.defaultProps,
        ...container.identity.customProps,
        'omnimony.container.id': container.id,
        'omnimony.serial': container.identity.serial,
        'omnimony.udid': container.identity.udid,
        'omnimony.display.size': `${geom.width}x${geom.height}`,
        'omnimony.display.dpi': String(geom.dpi),
        'omnimony.fold.angle': String(container.hardware.hingeAngle),
        'omnimony.fold.posture': geom.posture,
      };
      const filterKey = cmd === 'param' ? rest[1] : rest[0] === '-a' ? undefined : rest[0];
      if (filterKey) {
        const val = merged[filterKey] ?? '';
        return { command, exitCode: 0, stdout: val + '\n', stderr: '', cwd: '/' };
      }
      const lines = Object.entries(merged).map(([k, v]) =>
        cmd === 'getprop' ? `[${k}]: [${v}]` : `${k} = ${v}`
      );
      return { command, exitCode: 0, stdout: lines.join('\n') + '\n', stderr: '', cwd: '/' };
    }

    if (cmd === 'wm' && (rest[0] === 'size' || rest[0] === 'density')) {
      const out = rest[0] === 'size'
        ? `Physical size: ${geom.width}x${geom.height} (${geom.posture}, ${geom.refreshHz}Hz)`
        : `Physical density: ${geom.dpi}`;
      return { command, exitCode: 0, stdout: out + '\n', stderr: '', cwd: '/' };
    }

    if (cmd === 'foldctl') {
      const out = [
        `Device:         ${profile.name} (${profile.formFactor})`,
        `Hinge Angle:    ${container.hardware.hingeAngle} deg`,
        `Posture:        ${geom.posture}`,
        `Active Display: ${geom.width}x${geom.height} @ ${geom.refreshHz}Hz (${geom.dpi} dpi)`,
        `Cover Screen:   ${geom.isCoverScreen ? 'ACTIVE' : 'INACTIVE'}`,
        `Split / Stage:  ${geom.splitPaneEnabled ? `ENABLED (ratio ${(geom.splitRatio * 100).toFixed(0)}%)` : 'DISABLED'}`,
        `Flex Mode:      ${geom.flexModeEnabled ? 'ACTIVE (75-135 deg)' : 'OFF'}`,
        `Active Panels:  ${geom.activePanels}`,
      ].join('\n');
      return { command, exitCode: 0, stdout: out + '\n', stderr: '', cwd: '/' };
    }

    if (cmd === 'apps' || (cmd === 'pm' && rest[0] === 'list') || (cmd === 'bm' && rest[0] === 'dump')) {
      const lines = container.apps.map((a) => `package:${a.packageName} (${a.name} v${a.version}, ${a.format})`);
      return { command, exitCode: 0, stdout: lines.join('\n') + '\n', stderr: '', cwd: '/' };
    }

    if (cmd === 'ps') {
      const procs = isApple
        ? ['    1 root     /sbin/launchd', '   42 root     /usr/libexec/backboardd', '   88 mobile   /System/Library/CoreServices/SpringBoard.app/SpringBoard', '  104 root     /usr/libexec/FoldContinuityDaemon', '  160 mobile   /usr/libexec/omnimony-agent']
        : isHarmony
          ? ['    1 root     /system/bin/init', '   24 system   /system/bin/samgr', '   39 graphics /system/bin/render_service', '   51 system   /system/bin/foundation', '   78 system   /system/bin/appspawn', '  112 root     /vendor/bin/msh_follow']
          : ['    1 root     /system/bin/init', '   31 system   /system/bin/servicemanager', '   44 system   /system/bin/surfaceflinger', '   62 root     zygote64', '   95 system   system_server', '  142 u0_a100  com.android.systemui'];
      return { command, exitCode: 0, stdout: '  PID USER     COMMAND\n' + procs.join('\n') + '\n', stderr: '', cwd: '/' };
    }

    if (cmd === 'df') {
      return {
        command,
        exitCode: 0,
        stdout: `Filesystem      Size  Used Avail Use% Mounted on\n/dev/root        ${profile.storageGb}G  4.2G  ${Math.max(1, profile.storageGb - 4.2).toFixed(1)}G  32% /\ntmpfs            ${Math.round(profile.ramGb / 2)}G   18M  ${Math.round(profile.ramGb / 2)}G   1% /dev\n/data           128G  8.6G  119G   7% /data\n`,
        stderr: '',
        cwd: '/',
      };
    }

    if (cmd === 'free') {
      const total = profile.ramGb * 1024;
      const used = Math.round(container.telemetry.memoryMb);
      return {
        command,
        exitCode: 0,
        stdout: `              total        used        free\nMem:          ${total}       ${used}       ${Math.max(128, total - used)}\n`,
        stderr: '',
        cwd: '/',
      };
    }

    if (cmd === 'ip') {
      const ipLine = container.hardware.airplaneMode
        ? '1: lo: <LOOPBACK,UP> inet 127.0.0.1/8\n(Airplane Mode ON — wlan0 / rmnet0 down)'
        : `1: lo: <LOOPBACK,UP> inet 127.0.0.1/8\n2: wlan0: <UP,LOWER_UP> inet 10.0.2.15/24 ssid "${container.hardware.wifiSsid}"\n3: rmnet0: <UP> ${container.hardware.cellularType} signal=${container.hardware.signalBars}/4`;
      return { command, exitCode: 0, stdout: ipLine + '\n', stderr: '', cwd: '/' };
    }

    if (cmd === 'ls') {
      const target = (rest[0] || '/').replace(/\/+$/, '') || '/';
      const matched = container.files.filter((f) => {
        if (target === '/') return f.path.split('/').filter(Boolean).length === 1;
        return f.path.startsWith(target + '/') && f.path.slice(target.length + 1).indexOf('/') === -1;
      });
      if (matched.length === 0) {
        return { command, exitCode: 0, stdout: '(empty directory)\n', stderr: '', cwd: target };
      }
      const out = matched.map((f) => `${f.kind === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--'}  ${String(f.size).padStart(7)}  ${f.path}`).join('\n');
      return { command, exitCode: 0, stdout: out + '\n', stderr: '', cwd: target };
    }

    if (cmd === 'cat') {
      const target = rest[0];
      if (!target) return { command, exitCode: 1, stdout: '', stderr: 'cat: missing file operand\n', cwd: '/' };
      const entry = container.files.find((f) => f.path === target);
      if (!entry) return { command, exitCode: 1, stdout: '', stderr: `cat: ${target}: No such file or directory\n`, cwd: '/' };
      if (entry.kind === 'dir') return { command, exitCode: 1, stdout: '', stderr: `cat: ${target}: Is a directory\n`, cwd: '/' };
      return { command, exitCode: 0, stdout: (entry.content ?? '') + '\n', stderr: '', cwd: '/' };
    }

    return {
      command,
      exitCode: 0,
      stdout: `[${meta.name}@${container.identity.model}] executed: ${command}\n(Tip: run "help" for built-in OS inspection commands, or switch backend to ADB/QEMU for raw guest shell.)\n`,
      stderr: '',
      cwd: '/',
    };
  }
}
