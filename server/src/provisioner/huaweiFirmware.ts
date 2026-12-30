import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';

export interface HuaweiFirmwareOffer {
  id: string;
  name: string;
  version: string;
  kind: 'phone' | 'pc';
  model: string;
  url: string;
  sizeBytes: number;
}

const CDN_BASE = 'https://update.dbankcdn.com/download/data/pub_13/HWHOTA_hota_900_9';
const ALLOWED_HOSTS = ['dbankcdn.com', 'dbankcdn.cn', 'hicloud.com', 'huawei.com'];

/**
 * Official Huawei HarmonyOS 7 full OTA packages (directly aligned with upstream Droidmony shared/Firmware.kt).
 */
export const HUAWEI_HARMONYOS_OFFERS: HuaweiFirmwareOffer[] = [
  {
    id: 'pura70-7.0.0.107',
    name: 'HUAWEI Pura 70 Pro+ (HarmonyOS 7 Phone)',
    version: '7.0.0.107 SP8',
    kind: 'phone',
    model: 'HBN-AL00;HBN-AL10;HBN-AL80',
    url: `${CDN_BASE}/6e/v3/v8JuxUb2TBejup8P2vgrrQ/full/update_full_base.zip`,
    sizeBytes: 7050120690,
  },
  {
    id: 'matebook-7.0.0.105',
    name: 'HUAWEI MateBook Pro (HarmonyOS 7 PC)',
    version: '7.0.0.105 SP10',
    kind: 'pc',
    model: 'HAD-W24',
    url: `${CDN_BASE}/b3/v3/1T3Rl5lJSrmu4ysms3HOZw/full/update_full_base.zip`,
    sizeBytes: 11960779168,
  },
];

export function validateHuaweiFirmwareUrl(rawUrl: string): string {
  const u = new URL(rawUrl.trim());
  if (u.protocol !== 'https:' && u.protocol !== 'http:') {
    throw new Error('Only HTTP/HTTPS URLs are supported');
  }
  const host = u.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
    throw new Error(`Host ${host} is not an official Huawei CDN host`);
  }
  return `https://${u.host}${u.pathname}${u.search}`;
}

/**
 * Parse HarmonyOS `update.bin` TLV header table (ported from Droidmony Firmware.kt `parts()`).
 */
export function parseHarmonyUpdateBinParts(
  head: Buffer,
  totalSize: number
): Array<{ name: string; offset: number; size: number; sha256: string }> {
  let pos = 0;
  while (pos + 4 <= head.length) {
    const tag = head.readUInt16LE(pos);
    const len = head.readUInt16LE(pos + 2);
    if (tag === 0x0008 && len >= 87 && pos + 4 + len <= head.length) {
      const entries: Array<{ name: string; size: number; sha256: string }> = [];
      let q = pos + 4;
      const end = q + len;
      while (q + 87 <= end) {
        const name = head
          .subarray(q, q + 32)
          .toString('ascii')
          .replace(/\0.*$/, '')
          .trim()
          .replace(/^\//, '');
        const size = Number(head.readBigInt64LE(q + 39));
        const sha256 = head.subarray(q + 55, q + 87).toString('hex');
        if (name && size >= 0) entries.push({ name, size, sha256 });
        q += 87;
      }
      const totalParts = entries.reduce((acc, e) => acc + e.size, 0);
      let at = totalSize - totalParts;
      if (entries.length > 0 && at >= pos + 4 + len) {
        return entries.map((e) => {
          const item = { name: e.name, offset: at, size: e.size, sha256: e.sha256 };
          at += e.size;
          return item;
        });
      }
    }
    pos += 4 + len;
  }
  return [];
}

/**
 * Stream-download an official Huawei HarmonyOS 7 OTA package to local firmware storage with live progress.
 */
export function downloadHuaweiFirmware(options: {
  url: string;
  destPath: string;
  onProgress: (downloadedBytes: number, totalBytes: number, pct: number) => void;
  signal?: AbortSignal;
}): Promise<{ path: string; sizeBytes: number }> {
  const safeUrl = validateHuaweiFirmwareUrl(options.url);
  fs.mkdirSync(path.dirname(options.destPath), { recursive: true });
  const tmpPath = `${options.destPath}.part`;

  return new Promise((resolve, reject) => {
    const client = safeUrl.startsWith('https:') ? https : http;
    const req = client.get(safeUrl, { headers: { 'Accept-Encoding': 'identity' } }, (res) => {
      if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        reject(new Error(`Huawei CDN returned HTTP ${res.statusCode}`));
        return;
      }
      const total = Number(res.headers['content-length'] || 0);
      const out = fs.createWriteStream(tmpPath);
      let received = 0;
      let lastReport = 0;

      res.on('data', (chunk: Buffer) => {
        received += chunk.length;
        const now = Date.now();
        if (now - lastReport > 500) {
          lastReport = now;
          const pct = total > 0 ? Math.min(99, Math.round((received / total) * 100)) : 0;
          options.onProgress(received, total, pct);
        }
      });

      res.pipe(out);

      out.on('finish', () => {
        out.close(() => {
          fs.renameSync(tmpPath, options.destPath);
          options.onProgress(received, total || received, 100);
          resolve({ path: options.destPath, sizeBytes: received });
        });
      });

      out.on('error', (err) => {
        try {
          fs.unlinkSync(tmpPath);
        } catch {
          // Ignore cleanup errors
        }
        reject(err);
      });
    });

    req.on('error', reject);
    options.signal?.addEventListener('abort', () => {
      req.destroy(new Error('Download aborted'));
    });
  });
}
