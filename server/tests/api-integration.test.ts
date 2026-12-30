import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { WebSocket } from 'ws';
import { createOmniMonyServer } from '../src/app.js';
import { getProfileById } from '../src/catalog/systems.js';
import { buildWindowsCmdLine, createOrUpdateRealAvd } from '../src/provisioner/androidProvisioner.js';
import { parseHarmonyUpdateBinParts, validateHuaweiFirmwareUrl } from '../src/provisioner/huaweiFirmware.js';

test('Windows sdkmanager command line builder wraps semicolon-containing package IDs safely', () => {
  const line = buildWindowsCmdLine('C:\\Android\\Sdk\\cmdline-tools\\latest\\bin\\sdkmanager.bat', [
    '--sdk_root=C:\\Android\\Sdk',
    'emulator',
    'system-images;android-35;google_apis;x86_64',
  ]);
  assert.ok(line.startsWith('""C:\\Android\\Sdk'));
  assert.ok(line.includes('"system-images;android-35;google_apis;x86_64""'));
});

test('Real Android Foldable AVD config.ini generator emits authentic hinge sensor & cover display hardware keys', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'omnimony-avd-'));
  try {
    const foldProfile = getProfileById('oppo-find-n5');
    const out = createOrUpdateRealAvd({
      avdHome: tmp,
      sdkRoot: tmp,
      avdName: 'find_n5_test',
      systemImageId: 'system-images;android-35;google_apis;x86_64',
      profile: foldProfile,
      memoryMb: 4096,
      cpuCores: 4,
    });
    const cfg = fs.readFileSync(out.configIniPath, 'utf8');
    assert.ok(cfg.includes('hw.sensor.hinge=yes'));
    assert.ok(cfg.includes('hw.sensor.hinge.ranges=0-180'));
    assert.ok(cfg.includes(`hw.displayRegion.0.1.width=${foldProfile.display.coverWidth}`));
    assert.ok(cfg.includes('image.sysdir.1=system-images/android-35/google_apis/x86_64/'));
    assert.ok(fs.existsSync(out.avdIniPath));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Huawei HarmonyOS firmware validator enforces Huawei CDN hosts and parses update.bin TLV partition table', () => {
  assert.throws(() => validateHuaweiFirmwareUrl('https://evil.example.com/update.zip'));
  assert.ok(
    validateHuaweiFirmwareUrl('https://update.dbankcdn.com/download/data/pub_13/test.zip').startsWith('https://update.dbankcdn.com/')
  );

  // Build synthetic update.bin TLV tag 0x0008 with 1 partition entry (87 bytes)
  const head = Buffer.alloc(128);
  head.writeUInt16LE(0x0008, 0);
  head.writeUInt16LE(87, 2);
  head.write('system', 4, 'ascii');
  head.writeBigInt64LE(1048576n, 4 + 39);
  head.fill(0xab, 4 + 55, 4 + 87);
  const parts = parseHarmonyUpdateBinParts(head, 2000000);
  assert.equal(parts.length, 1);
  assert.equal(parts[0].name, 'system');
  assert.equal(parts[0].size, 1048576);
  assert.equal(parts[0].offset, 2000000 - 1048576);
});

test('Real-OS API strictly rejects unprovisioned starts (no fake boot), exports Apple Fold plist, and proxies live RFB VNC over WebSocket', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omnimony-real-api-'));
  const ctx = createOmniMonyServer({ dataDir: tmpDir, seedDefaults: false });
  await new Promise<void>((resolve) => ctx.server.listen(0, '127.0.0.1', resolve));
  const addr = ctx.server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  // Spin up an ephemeral TCP server mimicking a QEMU VNC RFB 3.8 banner
  const vncServer = net.createServer((sock) => {
    sock.write('RFB 003.008\n');
    sock.on('data', (d) => sock.write(d));
  });
  await new Promise<void>((resolve) => vncServer.listen(0, '127.0.0.1', resolve));
  const vncAddr = vncServer.address();
  assert.ok(vncAddr && typeof vncAddr === 'object');

  try {
    const health = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(health.status, 'ok');
    assert.equal(health.mode, 'real-os-only');

    // Create Apple iPhone Fold container
    const createRes = await fetch(`${baseUrl}/api/containers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Real iPhone Fold',
        profileId: 'apple-iphone-fold',
        backend: 'darwin-simctl',
      }),
    });
    assert.equal(createRes.status, 201);
    const { container } = await createRes.json();

    // Verify starting without a real macOS host fails honestly (HTTP 400), never fakes running
    if (process.platform !== 'darwin') {
      const startRes = await fetch(`${baseUrl}/api/containers/${container.id}/start`, { method: 'POST' });
      assert.equal(startRes.status, 400);
      const startBody = await startRes.json();
      assert.ok(startBody.error.includes('macOS'));
    }

    // Verify shell rejects when no real guest is booted (never returns fake uname)
    const shellRes = await (
      await fetch(`${baseUrl}/api/containers/${container.id}/shell`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: 'uname -a' }),
      })
    ).json();
    assert.equal(shellRes.exitCode, 1);
    assert.ok(shellRes.stderr.includes('No live guest shell session active'));

    // Verify Apple Fold Xcode CoreSimulator plist export
    const plistText = await (await fetch(`${baseUrl}/api/containers/${container.id}/darwin-profile`)).text();
    assert.ok(plistText.includes('supportsFoldContinuity'));
    assert.ok(plistText.includes('com.omnimony.CoreSimulator.DeviceType.apple-iphone-fold'));

    // Verify real RFB/VNC WebSocket binary proxy forwards raw TCP bytes cleanly
    ctx.store.setState(container.id, { activeVncPort: vncAddr.port, displayTransport: 'vnc-rfb', stage: 'running' });
    const received = await new Promise<string>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${addr.port}/ws/vnc/${container.id}`);
      ws.on('message', (data) => {
        const text = Buffer.from(data as Buffer).toString('utf8');
        ws.close();
        resolve(text);
      });
      ws.on('error', reject);
    });
    assert.equal(received, 'RFB 003.008\n');
  } finally {
    await new Promise<void>((resolve) => vncServer.close(() => resolve()));
    await ctx.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
