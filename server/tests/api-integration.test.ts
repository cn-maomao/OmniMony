import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createOmniMonyServer } from '../src/app.js';

test('Full REST API lifecycle: create, boot, fold hinge, shell, snapshots, clone, export/import, Apple plist', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omnimony-test-'));
  const ctx = createOmniMonyServer({
    dataDir: tmpDir,
    seedDefaults: false,
    fastBoot: true,
    enableTelemetryTicker: false,
  });

  await new Promise<void>((resolve) => ctx.server.listen(0, '127.0.0.1', resolve));
  const addr = ctx.server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 1. Health & Catalog
    const health = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(health.status, 'ok');

    const catalog = await (await fetch(`${baseUrl}/api/catalog`)).json();
    assert.ok(catalog.families.length >= 10);
    assert.ok(catalog.profiles.some((p: any) => p.id === 'apple-iphone-fold'));
    assert.ok(catalog.profiles.some((p: any) => p.id === 'xiaomi-mix-fold4'));
    assert.ok(catalog.profiles.some((p: any) => p.id === 'vivo-x-fold3-pro'));
    assert.ok(catalog.profiles.some((p: any) => p.id === 'oppo-find-n5'));

    // 2. Create Apple iPhone Fold container
    const createRes = await fetch(`${baseUrl}/api/containers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test iPhone Fold',
        profileId: 'apple-iphone-fold',
        backend: 'darwin-bridge',
        hingeAngle: 180,
      }),
    });
    assert.equal(createRes.status, 201);
    const { container } = await createRes.json();
    assert.equal(container.family, 'ios-fold');

    // 3. Boot container and wait briefly for fastBoot milestones
    await fetch(`${baseUrl}/api/containers/${container.id}/start`, { method: 'POST' });
    await new Promise((r) => setTimeout(r, 150));
    const detail = await (await fetch(`${baseUrl}/api/containers/${container.id}`)).json();
    assert.equal(detail.container.stage, 'running');
    assert.ok(detail.launchPlan.generatedProfile.content.includes('supportsFoldContinuity'));

    // 4. Download Apple Xcode Foldable Profile plist
    const plistRes = await fetch(`${baseUrl}/api/containers/${container.id}/darwin-profile`);
    assert.equal(plistRes.status, 200);
    const plistText = await plistRes.text();
    assert.ok(plistText.includes('com.omnimony.CoreSimulator.DeviceType.apple-iphone-fold'));

    // 5. Fold hinge to 105° Flex Tabletop & run foldctl shell
    const hwRes = await (
      await fetch(`${baseUrl}/api/containers/${container.id}/hardware`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hingeAngle: 105 }),
      })
    ).json();
    assert.equal(hwRes.geometry.posture, 'tabletop-flex');

    const shellRes = await (
      await fetch(`${baseUrl}/api/containers/${container.id}/shell`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: 'foldctl status' }),
      })
    ).json();
    assert.equal(shellRes.exitCode, 0);
    assert.ok(shellRes.stdout.includes('tabletop-flex'));

    // 6. Save Snapshot, mutate hinge to 0°, then Restore Snapshot
    const snapRes = await (
      await fetch(`${baseUrl}/api/containers/${container.id}/snapshots`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Flex Checkpoint' }),
      })
    ).json();
    assert.ok(snapRes.snapshot.id);

    await fetch(`${baseUrl}/api/containers/${container.id}/hardware`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hingeAngle: 0 }),
    });

    const restored = await (
      await fetch(`${baseUrl}/api/containers/${container.id}/snapshots/${snapRes.snapshot.id}/restore`, {
        method: 'POST',
      })
    ).json();
    assert.equal(restored.container.hardware.hingeAngle, 105);

    // 7. Clone & Bundle Export/Import
    const cloned = await (
      await fetch(`${baseUrl}/api/containers/${container.id}/clone`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Cloned Fold' }),
      })
    ).json();
    assert.notEqual(cloned.container.id, container.id);
    assert.notEqual(cloned.container.identity.serial, container.identity.serial);

    const exported = await (await fetch(`${baseUrl}/api/containers/${container.id}/export`)).json();
    assert.equal(exported.schema, 'omnimony.bundle.v1');

    const imported = await (
      await fetch(`${baseUrl}/api/containers/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(exported),
      })
    ).json();
    assert.equal(imported.container.profileId, 'apple-iphone-fold');
  } finally {
    await ctx.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
