import { execFile } from 'node:child_process';
import type { Response } from 'express';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/** Capture a real live PNG screenshot directly from a running Android/AVD/Redroid/Droidmony device via ADB. */
export async function captureAdbPngFrame(adbPath: string, serial: string): Promise<Buffer | null> {
  try {
    const { stdout } = await execFileAsync(adbPath, ['-s', serial, 'exec-out', 'screencap', '-p'], {
      encoding: 'buffer',
      maxBuffer: 25 * 1024 * 1024,
      timeout: 5000,
      windowsHide: true,
    });
    const buf = stdout as unknown as Buffer;
    // Validate PNG magic header (89 50 4E 47)
    if (buf.length < 24 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
      return null;
    }
    return buf;
  } catch {
    return null;
  }
}

/** Capture a real live PNG frame from a local or SSH-bridged macOS Xcode iOS Simulator (`xcrun simctl`). */
export async function captureSimctlPngFrame(options: {
  isLocalMac: boolean;
  sshPath?: string;
  remoteHost?: string;
  remoteUser?: string;
  udid?: string;
}): Promise<Buffer | null> {
  const targetUdid = options.udid || 'booted';
  try {
    if (options.isLocalMac) {
      const { stdout } = await execFileAsync('xcrun', ['simctl', 'io', targetUdid, 'screenshot', '--type=png', '-'], {
        encoding: 'buffer',
        maxBuffer: 25 * 1024 * 1024,
        timeout: 6000,
      });
      return stdout as unknown as Buffer;
    }
    if (options.remoteHost) {
      const sshBin = options.sshPath || 'ssh';
      const target = `${options.remoteUser || 'mac'}@${options.remoteHost}`;
      const { stdout } = await execFileAsync(
        sshBin,
        ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=4', target, `xcrun simctl io ${targetUdid} screenshot --type=png -`],
        {
          encoding: 'buffer',
          maxBuffer: 25 * 1024 * 1024,
          timeout: 8000,
          windowsHide: true,
        }
      );
      return stdout as unknown as Buffer;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Stream real frames over HTTP `multipart/x-mixed-replace` (MJPEG-compatible PNG frame stream)
 * directly to `<img src="/api/containers/:id/stream.mjpeg">` in Browser / Electron.
 */
export async function streamRealFrames(
  res: Response,
  captureFn: () => Promise<Buffer | null>,
  intervalMs = 220
): Promise<void> {
  const boundary = 'omnimonyframe';
  res.setHeader('Content-Type', `multipart/x-mixed-replace; boundary=${boundary}`);
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let closed = false;
  res.on('close', () => {
    closed = true;
  });

  while (!closed) {
    const start = Date.now();
    const frame = await captureFn();
    if (closed) break;
    if (frame && frame.length > 0) {
      try {
        res.write(`--${boundary}\r\nContent-Type: image/png\r\nContent-Length: ${frame.length}\r\n\r\n`);
        res.write(frame);
        res.write('\r\n');
      } catch {
        break;
      }
    }
    const elapsed = Date.now() - start;
    const wait = Math.max(40, intervalMs - elapsed);
    await new Promise((r) => setTimeout(r, wait));
  }
}
