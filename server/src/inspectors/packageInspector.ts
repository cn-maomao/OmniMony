import path from 'node:path';
import type { OsFamilyId, PackageInspectionResult } from '../types.js';
import { ZipReader } from './zipReader.js';

/** Extract UTF-8 / UTF-16LE strings from Android binary XML (AXML) string pool. */
function extractAxmlStrings(buf: Buffer): string[] {
  if (buf.length < 32) return [];
  const results: string[] = [];
  // Locate RES_STRING_POOL_TYPE (0x0001) header starting at offset 8
  let pos = 8;
  while (pos + 28 <= buf.length) {
    const type = buf.readUInt16LE(pos);
    const chunkSize = buf.readUInt32LE(pos + 4);
    if (chunkSize < 8 || pos + chunkSize > buf.length) break;
    if (type === 0x0001) {
      const stringCount = buf.readUInt32LE(pos + 8);
      const flags = buf.readUInt32LE(pos + 16);
      const stringsStart = buf.readUInt32LE(pos + 20);
      const isUtf8 = (flags & (1 << 8)) !== 0;
      const offsetsBase = pos + 28;
      const dataBase = pos + stringsStart;
      for (let i = 0; i < Math.min(stringCount, 600); i++) {
        if (offsetsBase + i * 4 + 4 > buf.length) break;
        const strOff = dataBase + buf.readUInt32LE(offsetsBase + i * 4);
        if (strOff >= buf.length - 2) continue;
        if (isUtf8) {
          let p = strOff;
          let charLen = buf[p++];
          if (charLen & 0x80) p++;
          let byteLen = buf[p++];
          if (byteLen & 0x80) byteLen = ((byteLen & 0x7f) << 8) | buf[p++];
          if (p + byteLen <= buf.length) {
            results.push(buf.subarray(p, p + byteLen).toString('utf8'));
          }
        } else {
          let len = buf.readUInt16LE(strOff);
          let p = strOff + 2;
          if (len & 0x8000) {
            len = ((len & 0x7fff) << 16) | buf.readUInt16LE(p);
            p += 2;
          }
          const byteLen = len * 2;
          if (p + byteLen <= buf.length) {
            results.push(buf.subarray(p, p + byteLen).toString('utf16le'));
          }
        }
      }
      break;
    }
    pos += chunkSize;
  }
  return results;
}

/** Parse simple key-string pairs from XML plist text (Info.plist / BuildManifest.plist). */
export function parseXmlPlistStrings(xml: string): Record<string, string> {
  const out: Record<string, string> = {};
  const regex = /<key>([^<]+)<\/key>\s*<(string|integer|real|true|false)>([^<]*)<\/\2>|<key>([^<]+)<\/key>\s*<(true|false)\s*\/>/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    if (match[1]) {
      out[match[1]] = match[3] || match[2];
    } else if (match[4]) {
      out[match[4]] = match[5];
    }
  }
  return out;
}

/** Best-effort ASCII/UTF-8 metadata extraction from binary plist (bplist00) when XML plist is not used. */
function extractBinaryPlistHints(buf: Buffer): Record<string, string> {
  const out: Record<string, string> = {};
  if (buf.subarray(0, 8).toString('ascii') !== 'bplist00') return out;
  const ascii = buf.toString('latin1');
  const keys = [
    'CFBundleIdentifier',
    'CFBundleDisplayName',
    'CFBundleName',
    'CFBundleShortVersionString',
    'CFBundleVersion',
    'MinimumOSVersion',
    'DTPlatformName',
  ];
  // Extract printable tokens near known plist keys
  const tokens = ascii.match(/[A-Za-z0-9._\-\/ ]{2,80}/g) ?? [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].trim();
    if (keys.includes(t) && i + 1 < tokens.length) {
      const candidate = tokens[i + 1].trim();
      if (!keys.includes(candidate)) out[t] = candidate;
    }
  }
  return out;
}

function detectMachOArch(buf: Buffer): string[] {
  if (buf.length < 16) return [];
  const magic = buf.readUInt32BE(0);
  const archs: string[] = [];
  // 64-bit little-endian Mach-O: CF FA ED FE (0xFEEDFACF in LE)
  if (magic === 0xcffaedfe) {
    const cpuType = buf.readUInt32LE(4);
    const cpuSub = buf.readUInt32LE(8) & 0x00ffffff;
    if (cpuType === 0x0100000c) {
      archs.push(cpuSub === 2 ? 'arm64e' : 'arm64');
    } else if (cpuType === 0x01000007) {
      archs.push('x86_64');
    }
  } else if (magic === 0xcafebabe) {
    const nfat = Math.min(buf.readUInt32BE(4), 8);
    for (let i = 0; i < nfat && 8 + (i + 1) * 20 <= buf.length; i++) {
      const cpuType = buf.readUInt32BE(8 + i * 20);
      const cpuSub = buf.readUInt32BE(12 + i * 20) & 0x00ffffff;
      if (cpuType === 0x0100000c) archs.push(cpuSub === 2 ? 'arm64e' : 'arm64');
      else if (cpuType === 0x01000007) archs.push('x86_64');
    }
  }
  return Array.from(new Set(archs));
}

export function inspectPackageBuffer(fileName: string, buf: Buffer): PackageInspectionResult {
  const ext = path.extname(fileName).toLowerCase();
  const baseName = path.basename(fileName, ext);
  const warnings: string[] = [];

  if (!ZipReader.isZip(buf)) {
    return {
      fileName,
      fileSize: buf.length,
      format: 'unknown',
      targetFamilies: [],
      packageName: baseName,
      appName: baseName,
      versionName: 'unknown',
      architectures: [],
      permissions: [],
      signed: false,
      signatureNotes: 'File is not a valid ZIP-based mobile application package.',
      entryCount: 0,
      highlights: {},
      warnings: ['Unrecognized binary format (expected .hap, .hsp, .apk, .xapk, or .ipa).'],
    };
  }

  const zip = new ZipReader(buf);
  const names = zip.entries.map((e) => e.name);

  // Detect HarmonyOS HAP / HSP
  const hasModuleJson = names.includes('module.json');
  const hasConfigJson = names.includes('config.json');
  if (ext === '.hap' || ext === '.hsp' || hasModuleJson || hasConfigJson) {
    const rawJson = zip.readText('module.json') ?? zip.readText('config.json') ?? '{}';
    let parsed: Record<string, any> = {};
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      warnings.push('Could not parse module.json/config.json as JSON.');
    }
    const appObj = parsed.app ?? {};
    const modObj = parsed.module ?? {};
    const bundleName = appObj.bundleName || `com.ohos.${baseName.toLowerCase().replace(/[^a-z0-9]+/g, '')}`;
    const versionName = appObj.versionName || '1.0.0';
    const versionCode = appObj.versionCode != null ? String(appObj.versionCode) : undefined;
    const minApi = appObj.minAPIVersion != null ? `API ${appObj.minAPIVersion}` : undefined;
    const perms: string[] = Array.isArray(modObj.requestPermissions)
      ? modObj.requestPermissions.map((p: any) => String(p.name || p)).slice(0, 30)
      : [];
    const archs = Array.from(
      new Set(
        names
          .filter((n) => n.startsWith('libs/') && n.endsWith('.so'))
          .map((n) => n.split('/')[1])
          .filter(Boolean)
      )
    );
    // HAP signing block sits before central directory with magic "HAP Sig Block 42" or signature header
    const signed = buf.includes(Buffer.from('HAP Sig Block')) || names.some((n) => n.endsWith('.p7b'));
    return {
      fileName,
      fileSize: buf.length,
      format: ext === '.hsp' ? 'hsp' : 'hap',
      targetFamilies: ['harmonyos'],
      packageName: bundleName,
      appName: modObj.name || baseName,
      versionName,
      versionCode,
      minOsVersion: minApi,
      architectures: archs.length ? archs : ['arm64-v8a'],
      permissions: perms,
      signed,
      signatureNotes: signed
        ? 'HAP signature block detected.'
        : 'Unsigned HAP — OmniMony / Droidmony local Signer can self-sign v3 + fs-verity tree before installation.',
      entryCount: zip.entries.length,
      highlights: {
        moduleType: String(modObj.type || 'entry'),
        deviceTypes: Array.isArray(modObj.deviceTypes) ? modObj.deviceTypes.join(', ') : 'phone',
      },
      warnings,
    };
  }

  // Detect Apple IPA
  const infoPlistEntry = zip.find((e) => /^Payload\/[^/]+\.app\/Info\.plist$/.test(e.name));
  if (ext === '.ipa' || infoPlistEntry) {
    let props: Record<string, string> = {};
    let isBinaryPlist = false;
    if (infoPlistEntry) {
      const plistBuf = zip.readEntry(infoPlistEntry);
      if (plistBuf) {
        if (plistBuf.subarray(0, 8).toString('ascii') === 'bplist00') {
          isBinaryPlist = true;
          props = extractBinaryPlistHints(plistBuf);
        } else {
          props = parseXmlPlistStrings(plistBuf.toString('utf8'));
        }
      }
    } else {
      warnings.push('No Payload/*.app/Info.plist found inside IPA archive.');
    }

    const execName = props.CFBundleExecutable;
    let archs: string[] = [];
    if (execName && infoPlistEntry) {
      const appDir = infoPlistEntry.name.slice(0, infoPlistEntry.name.lastIndexOf('/') + 1);
      const binEntry = zip.find((e) => e.name === `${appDir}${execName}`);
      if (binEntry) {
        const binHead = zip.readEntry(binEntry, 4096);
        if (binHead) archs = detectMachOArch(binHead);
      }
    }

    const hasCodeSig = names.some((n) => n.includes('_CodeSignature/CodeResources'));
    const supportsFold = !props.UIRequiresFullScreen || props.UIRequiresFullScreen === 'false';
    const permissions = Object.keys(props).filter((k) => k.startsWith('NS') && k.endsWith('UsageDescription'));

    return {
      fileName,
      fileSize: buf.length,
      format: 'ipa',
      targetFamilies: ['ios', 'ios-fold'],
      packageName: props.CFBundleIdentifier || `com.apple.app.${baseName.toLowerCase().replace(/[^a-z0-9]+/g, '')}`,
      appName: props.CFBundleDisplayName || props.CFBundleName || baseName,
      versionName: props.CFBundleShortVersionString || '1.0',
      versionCode: props.CFBundleVersion,
      minOsVersion: props.MinimumOSVersion ? `iOS ${props.MinimumOSVersion}` : undefined,
      architectures: archs.length ? archs : ['arm64'],
      permissions,
      signed: hasCodeSig,
      signatureNotes: hasCodeSig
        ? 'Apple _CodeSignature/CodeResources present (requires macOS simctl / re-signing for real Darwin execution).'
        : 'No _CodeSignature detected.',
      entryCount: zip.entries.length,
      highlights: {
        plistFormat: isBinaryPlist ? 'Binary Plist (bplist00)' : 'XML Plist',
        foldContinuityReady: supportsFold ? 'Yes (Adaptive / Stage Manager compatible)' : 'Full-screen locked',
        platform: props.DTPlatformName || 'iphoneos',
      },
      warnings,
    };
  }

  // Detect Android APK / XAPK (HyperOS, OriginOS, ColorOS, OxygenOS, One UI, MagicOS, AOSP)
  const manifestEntry = zip.find((e) => e.name === 'AndroidManifest.xml');
  if (ext === '.apk' || ext === '.xapk' || manifestEntry) {
    let packageName = `com.android.${baseName.toLowerCase().replace(/[^a-z0-9]+/g, '')}`;
    let versionName = '1.0.0';
    let appName = baseName;
    const permissions: string[] = [];

    if (manifestEntry) {
      const mBuf = zip.readEntry(manifestEntry);
      if (mBuf) {
        if (mBuf.subarray(0, 5).toString('utf8').startsWith('<?xml') || mBuf.includes(Buffer.from('<manifest'))) {
          const text = mBuf.toString('utf8');
          const pkgM = text.match(/package="([^"]+)"/);
          const verM = text.match(/versionName="([^"]+)"/);
          if (pkgM) packageName = pkgM[1];
          if (verM) versionName = verM[1];
          for (const pm of text.matchAll(/android\.permission\.[A-Z0-9_]+/g)) {
            permissions.push(pm[0]);
          }
        } else {
          const strings = extractAxmlStrings(mBuf);
          const pkgCandidate = strings.find(
            (s) => /^[a-z][a-z0-9_]*(\.[a-z0-9_]+){2,}$/.test(s) && !s.startsWith('android.') && !s.startsWith('http')
          );
          if (pkgCandidate) packageName = pkgCandidate;
          const verCandidate = strings.find((s) => /^\d+\.\d+(\.\d+)?([-+.\w]*)?$/.test(s));
          if (verCandidate) versionName = verCandidate;
          for (const s of strings) {
            if (s.startsWith('android.permission.')) permissions.push(s);
          }
        }
      }
    }

    const archs = Array.from(
      new Set(
        names
          .filter((n) => n.startsWith('lib/') && n.endsWith('.so'))
          .map((n) => n.split('/')[1])
          .filter(Boolean)
      )
    );
    const hasDex = names.some((n) => /^classes\d*\.dex$/.test(n));
    const signed =
      names.some((n) => /^META-INF\/.*\.(RSA|DSA|EC|SF)$/i.test(n)) ||
      buf.includes(Buffer.from('APK Sig Block 42'));

    return {
      fileName,
      fileSize: buf.length,
      format: ext === '.xapk' ? 'xapk' : 'apk',
      targetFamilies: ['hyperos', 'originos', 'coloros', 'oxygenos', 'oneui', 'magicos', 'aosp'],
      packageName,
      appName,
      versionName,
      architectures: archs.length ? archs : ['noarch (DEX)'],
      permissions: Array.from(new Set(permissions)).slice(0, 30),
      signed,
      signatureNotes: signed
        ? 'APK v1/v2+ signature metadata found.'
        : 'Unsigned APK (can be installed in debug/test mode or signed with debug keystore).',
      entryCount: zip.entries.length,
      highlights: {
        dexBytecode: hasDex ? 'Present' : 'Native/Split only',
        targetOs: 'HyperOS / OriginOS / ColorOS / OxygenOS / One UI / MagicOS / AOSP',
      },
      warnings,
    };
  }

  return {
    fileName,
    fileSize: buf.length,
    format: 'unknown',
    targetFamilies: [],
    packageName: baseName,
    appName: baseName,
    versionName: 'unknown',
    architectures: [],
    permissions: [],
    signed: false,
    signatureNotes: 'ZIP archive recognized, but no HAP/APK/IPA manifest was found.',
    entryCount: zip.entries.length,
    highlights: { sampleEntries: names.slice(0, 6).join(', ') },
    warnings: ['Unrecognized mobile package layout inside ZIP.'],
  };
}
