import path from 'node:path';
import type { FirmwareInspectionResult, OsFamilyId } from '../types.js';
import { parseXmlPlistStrings } from './packageInspector.js';
import { ZipReader } from './zipReader.js';

/** Parse Huawei UPDATE.APP partition headers (magic 0xA55AAA55 LE: bytes 55 AA 5A A5). */
function parseHuaweiUpdateApp(buf: Buffer): Array<{ name: string; size: number }> {
  const parts: Array<{ name: string; size: number }> = [];
  let pos = 0;
  // Skip optional 92-byte preamble if needed
  const firstMagic = buf.indexOf(Buffer.from([0x55, 0xaa, 0x5a, 0xa5]));
  if (firstMagic >= 0) pos = firstMagic;

  while (pos + 98 <= buf.length && parts.length < 64) {
    if (buf[pos] !== 0x55 || buf[pos + 1] !== 0xaa || buf[pos + 2] !== 0x5a || buf[pos + 3] !== 0xa5) {
      break;
    }
    const headerLen = buf.readUInt32LE(pos + 4);
    const dataLen = buf.readUInt32LE(pos + 24);
    const rawName = buf.subarray(pos + 60, pos + 92).toString('ascii').replace(/\0.*$/, '').trim();
    if (rawName) parts.push({ name: rawName, size: dataLen });
    const step = headerLen + dataLen;
    if (step <= 0) break;
    // 4-byte aligned
    pos += Math.ceil(step / 4) * 4;
  }
  return parts;
}

function guessAndroidVendor(hints: string): OsFamilyId {
  const lower = hints.toLowerCase();
  if (lower.includes('miui') || lower.includes('hyperos') || lower.includes('xiaomi')) return 'hyperos';
  if (lower.includes('vivo') || lower.includes('originos') || lower.includes('funtouch')) return 'originos';
  if (lower.includes('oppo') || lower.includes('coloros') || lower.includes('oplus')) return 'coloros';
  if (lower.includes('oneplus') || lower.includes('oxygen')) return 'oxygenos';
  if (lower.includes('samsung') || lower.includes('oneui')) return 'oneui';
  if (lower.includes('honor') || lower.includes('magicos')) return 'magicos';
  return 'aosp';
}

export function inspectFirmwareBuffer(fileName: string, buf: Buffer): FirmwareInspectionResult {
  const ext = path.extname(fileName).toLowerCase();

  // 1. Huawei UPDATE.APP raw binary
  if (buf.length >= 98 && buf.indexOf(Buffer.from([0x55, 0xaa, 0x5a, 0xa5])) >= 0 && !ZipReader.isZip(buf)) {
    const partitions = parseHuaweiUpdateApp(buf);
    return {
      fileName,
      fileSize: buf.length,
      format: 'huawei-update-app',
      detectedFamily: 'harmonyos',
      partitions,
      notes: [
        'Huawei UPDATE.APP partition container detected.',
        'Compatible with Droidmony / OmniMony HarmonyOS container extractor (system, vendor, sys_prod, chip_prod).',
      ],
      canBootDirectlyWithQemu: false,
    };
  }

  // 2. Android A/B payload.bin (magic "CrAU")
  if (buf.length >= 24 && buf.subarray(0, 4).toString('ascii') === 'CrAU') {
    const majorVersion = Number(buf.readBigUInt64BE(4));
    const manifestSize = Number(buf.readBigUInt64BE(12));
    return {
      fileName,
      fileSize: buf.length,
      format: 'android-payload-bin',
      detectedFamily: guessAndroidVendor(fileName),
      version: `CrAU v${majorVersion}`,
      partitions: [{ name: 'manifest (protobuf)', size: manifestSize }],
      notes: [
        `Android A/B OTA payload.bin detected (CrAU format v${majorVersion}, manifest ${manifestSize} bytes).`,
        'Extract system/vendor/product images to boot under QEMU (KVM/WHPX) or Linux Waydroid container.',
      ],
      canBootDirectlyWithQemu: false,
    };
  }

  // 3. Raw disk/partition images (.img, .qcow2, .raw)
  if (ext === '.img' || ext === '.qcow2' || ext === '.raw') {
    const isQcow2 = buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === 'QFI\xfb';
    const isSparse = buf.length >= 4 && buf.readUInt32LE(0) === 0xed26ff3a;
    return {
      fileName,
      fileSize: buf.length,
      format: 'raw-disk-image',
      detectedFamily: guessAndroidVendor(fileName),
      partitions: [{ name: isQcow2 ? 'qcow2-disk' : isSparse ? 'android-sparse-img' : 'raw-img', size: buf.length }],
      notes: [
        isQcow2
          ? 'QEMU QCOW2 disk image ready for direct QEMU KVM/WHPX boot.'
          : isSparse
            ? 'Android sparse image (simg2img conversion needed before raw QEMU mount).'
            : 'Raw disk / GSI partition image ready for QEMU or Linux container mount.',
      ],
      canBootDirectlyWithQemu: isQcow2 || !isSparse,
    };
  }

  // 4. ZIP-based archives (.ipsw, Huawei OTA .zip, Android OTA .zip)
  if (ZipReader.isZip(buf)) {
    const zip = new ZipReader(buf);
    const names = zip.entries.map((e) => e.name);

    // Apple IPSW
    const buildManifest = zip.find((e) => e.name === 'BuildManifest.plist' || e.name === 'Restore.plist');
    if (ext === '.ipsw' || buildManifest) {
      const xml = buildManifest ? zip.readText(buildManifest, 512 * 1024) ?? '' : '';
      const props = parseXmlPlistStrings(xml);
      const dmgParts = zip.entries
        .filter((e) => e.name.endsWith('.dmg') || e.name.includes('kernelcache'))
        .slice(0, 12)
        .map((e) => ({ name: e.name, size: e.uncompressedSize }));
      const isFold = /fold/i.test(fileName) || /fold/i.test(xml);
      return {
        fileName,
        fileSize: buf.length,
        format: 'apple-ipsw',
        detectedFamily: isFold ? 'ios-fold' : 'ios',
        version: props.ProductVersion ? `iOS ${props.ProductVersion} (${props.ProductBuildVersion || 'build'})` : undefined,
        deviceModel: props.ProductType || undefined,
        partitions: dmgParts,
        notes: [
          'Apple IPSW restore archive detected.',
          'Apple production kernelcache/rootFS DMGs require macOS Xcode simctl or decrypted research images for QEMU-T8030.',
        ],
        canBootDirectlyWithQemu: false,
      };
    }

    // Huawei HarmonyOS Update ZIP
    if (names.some((n) => n.endsWith('UPDATE.APP') || n.includes('update_full') || n.includes('VERSION.mbn'))) {
      const parts = zip.entries.slice(0, 20).map((e) => ({ name: e.name, size: e.uncompressedSize }));
      return {
        fileName,
        fileSize: buf.length,
        format: 'huawei-update-zip',
        detectedFamily: 'harmonyos',
        partitions: parts,
        notes: [
          'Huawei HarmonyOS OTA update package detected.',
          'Compatible with Droidmony / OmniMony Firmware.kt streaming extraction and msh overlay.',
        ],
        canBootDirectlyWithQemu: false,
      };
    }

    // Android OTA ZIP (HyperOS / OriginOS / ColorOS / OxygenOS / One UI / MagicOS / AOSP)
    const hasPayload = names.includes('payload.bin');
    const metaProps = zip.find((e) => e.name === 'META-INF/com/android/metadata' || e.name === 'payload_properties.txt');
    const metaText = metaProps ? zip.readText(metaProps, 64 * 1024) ?? '' : '';
    const family = guessAndroidVendor(`${fileName}\n${metaText}\n${names.slice(0, 20).join(' ')}`);
    const deviceMatch = metaText.match(/pre-device=([^\r\n]+)/);
    return {
      fileName,
      fileSize: buf.length,
      format: 'android-ota-zip',
      detectedFamily: family,
      deviceModel: deviceMatch?.[1],
      partitions: zip.entries
        .filter((e) => e.name === 'payload.bin' || e.name.endsWith('.img') || e.name.endsWith('.br'))
        .slice(0, 20)
        .map((e) => ({ name: e.name, size: e.uncompressedSize })),
      notes: [
        hasPayload
          ? 'Android A/B OTA package with payload.bin detected.'
          : 'Android recovery/fastboot ZIP archive detected.',
        `Matched OS family: ${family}. Attach extracted system image or GSI to boot under QEMU / Linux container.`,
      ],
      canBootDirectlyWithQemu: false,
    };
  }

  return {
    fileName,
    fileSize: buf.length,
    format: 'unknown',
    detectedFamily: 'unknown',
    partitions: [],
    notes: ['Unrecognized firmware format. Supported: Huawei OTA ZIP / UPDATE.APP, Android payload.bin / OTA ZIP / GSI IMG, Apple IPSW.'],
    canBootDirectlyWithQemu: false,
  };
}
