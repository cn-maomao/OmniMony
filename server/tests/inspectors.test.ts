import assert from 'node:assert/strict';
import test from 'node:test';
import zlib from 'node:zlib';
import { inspectFirmwareBuffer } from '../src/inspectors/firmwareInspector.js';
import { inspectPackageBuffer } from '../src/inspectors/packageInspector.js';

/** Build a valid minimal ZIP archive (Stored or Deflated) in memory for deterministic binary parser testing. */
function buildZip(entries: Array<{ name: string; data: Buffer; deflate?: boolean }>): Buffer {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const method = e.deflate ? 8 : 0;
    const payload = e.deflate ? zlib.deflateRawSync(e.data) : e.data;

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(e.data.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);

    localParts.push(lfh, nameBuf, payload);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(payload.length, 20);
    cd.writeUInt32LE(e.data.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);

    cdParts.push(cd, nameBuf);
    offset += lfh.length + nameBuf.length + payload.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

test('Package inspector parses HarmonyOS .hap module.json and detects unsigned status', () => {
  const hap = buildZip([
    {
      name: 'module.json',
      deflate: true,
      data: Buffer.from(
        JSON.stringify({
          app: { bundleName: 'com.omnimony.demo', versionName: '2.1.0', versionCode: 210, minAPIVersion: 12 },
          module: { name: 'DemoHarmony', type: 'entry', deviceTypes: ['phone', '2in1'] },
        })
      ),
    },
    { name: 'libs/arm64-v8a/libdemo.so', data: Buffer.from([0x7f, 0x45, 0x4c, 0x46]) },
  ]);

  const res = inspectPackageBuffer('demo.hap', hap);
  assert.equal(res.format, 'hap');
  assert.equal(res.packageName, 'com.omnimony.demo');
  assert.equal(res.versionName, '2.1.0');
  assert.equal(res.signed, false);
  assert.deepEqual(res.architectures, ['arm64-v8a']);
  assert.deepEqual(res.targetFamilies, ['harmonyos']);
});

test('Package inspector parses Apple iOS / iOS Fold .ipa Info.plist & Mach-O arm64e header', () => {
  // 64-bit little-endian Mach-O header: magic 0xFEEDFACF, cpuType ARM64 (0x0100000C), subtype arm64e (2)
  const macho = Buffer.alloc(32);
  macho.writeUInt32BE(0xcffaedfe, 0);
  macho.writeUInt32LE(0x0100000c, 4);
  macho.writeUInt32LE(2, 8);

  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>com.apple.fold.demo</string>
  <key>CFBundleDisplayName</key><string>Fold Notes</string>
  <key>CFBundleShortVersionString</key><string>3.4.0</string>
  <key>CFBundleExecutable</key><string>FoldNotes</string>
  <key>MinimumOSVersion</key><string>18.0</string>
</dict></plist>`;

  const ipa = buildZip([
    { name: 'Payload/FoldNotes.app/Info.plist', deflate: true, data: Buffer.from(plist) },
    { name: 'Payload/FoldNotes.app/FoldNotes', data: macho },
    { name: 'Payload/FoldNotes.app/_CodeSignature/CodeResources', data: Buffer.from('<plist/>') },
  ]);

  const res = inspectPackageBuffer('FoldNotes.ipa', ipa);
  assert.equal(res.format, 'ipa');
  assert.equal(res.packageName, 'com.apple.fold.demo');
  assert.equal(res.appName, 'Fold Notes');
  assert.equal(res.signed, true);
  assert.deepEqual(res.architectures, ['arm64e']);
  assert.ok(res.targetFamilies.includes('ios-fold'));
});

test('Package inspector parses Android/HyperOS/ColorOS .apk metadata & signature', () => {
  const apk = buildZip([
    {
      name: 'AndroidManifest.xml',
      deflate: true,
      data: Buffer.from('<manifest package="com.xiaomi.demoapp" versionName="4.2.1"><uses-permission android:name="android.permission.INTERNET"/></manifest>'),
    },
    { name: 'classes.dex', data: Buffer.from('dex\n039\0') },
    { name: 'META-INF/CERT.RSA', data: Buffer.from('sig') },
  ]);

  const res = inspectPackageBuffer('xiaomi-demo.apk', apk);
  assert.equal(res.format, 'apk');
  assert.equal(res.packageName, 'com.xiaomi.demoapp');
  assert.equal(res.signed, true);
  assert.ok(res.targetFamilies.includes('hyperos'));
  assert.ok(res.targetFamilies.includes('coloros'));
  assert.ok(res.targetFamilies.includes('originos'));
});

test('Firmware inspector recognizes Huawei UPDATE.APP, Android payload.bin, and Apple IPSW', () => {
  // 1. Huawei UPDATE.APP
  const huawei = Buffer.alloc(128);
  huawei[0] = 0x55;
  huawei[1] = 0xaa;
  huawei[2] = 0x5a;
  huawei[3] = 0xa5;
  huawei.writeUInt32LE(98, 4);
  huawei.writeUInt32LE(16, 24);
  huawei.write('SYSTEM', 60, 'ascii');
  const hwRes = inspectFirmwareBuffer('UPDATE.APP', huawei);
  assert.equal(hwRes.format, 'huawei-update-app');
  assert.equal(hwRes.detectedFamily, 'harmonyos');
  assert.equal(hwRes.partitions[0]?.name, 'SYSTEM');

  // 2. Android payload.bin (CrAU)
  const payload = Buffer.alloc(32);
  payload.write('CrAU', 0, 'ascii');
  payload.writeBigUInt64BE(2n, 4);
  payload.writeBigUInt64BE(4096n, 12);
  const andRes = inspectFirmwareBuffer('xiaomi_hyperos_payload.bin', payload);
  assert.equal(andRes.format, 'android-payload-bin');
  assert.equal(andRes.detectedFamily, 'hyperos');

  // 3. Apple IPSW
  const ipsw = buildZip([
    {
      name: 'BuildManifest.plist',
      deflate: true,
      data: Buffer.from(
        '<plist><dict><key>ProductVersion</key><string>26.0</string><key>ProductBuildVersion</key><string>23A100</string><key>ProductType</key><string>iPhoneFold1,1</string></dict></plist>'
      ),
    },
    { name: 'kernelcache.release.iphonefold', data: Buffer.from('IM4P') },
  ]);
  const appleRes = inspectFirmwareBuffer('iPhoneFold_26.0_Restore.ipsw', ipsw);
  assert.equal(appleRes.format, 'apple-ipsw');
  assert.equal(appleRes.detectedFamily, 'ios-fold');
  assert.equal(appleRes.deviceModel, 'iPhoneFold1,1');
});
