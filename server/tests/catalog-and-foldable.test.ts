import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyBookPosture,
  classifyTrifoldPosture,
  getProfileById,
  OS_FAMILIES,
  resolveFoldGeometry,
  SYSTEM_PROFILES,
} from '../src/catalog/systems.js';

test('Multi-OS catalog covers Huawei, Xiaomi, vivo, OPPO, OnePlus, Samsung, Honor, AOSP, Apple iOS & iOS Fold', () => {
  const familyIds = Object.keys(OS_FAMILIES);
  for (const required of [
    'harmonyos',
    'hyperos',
    'originos',
    'coloros',
    'oxygenos',
    'oneui',
    'magicos',
    'aosp',
    'ios',
    'ios-fold',
  ]) {
    assert.ok(familyIds.includes(required), `Missing OS family: ${required}`);
    assert.ok(
      SYSTEM_PROFILES.some((p) => p.family === required),
      `Missing device profile for OS family: ${required}`
    );
  }
  assert.ok(SYSTEM_PROFILES.length >= 16);
});

test('Apple iPhone Fold transitions cleanly between Cover (0°), Flex Tabletop (105°), and Unfolded Stage Manager (180°)', () => {
  const fold = getProfileById('apple-iphone-fold');
  assert.equal(fold.family, 'ios-fold');
  assert.equal(fold.formFactor, 'foldable-book');

  const cover = resolveFoldGeometry(fold, 0);
  assert.equal(cover.posture, 'folded');
  assert.equal(cover.isCoverScreen, true);
  assert.equal(cover.width, 1170);
  assert.equal(cover.height, 2532);
  assert.equal(cover.splitPaneEnabled, false);
  assert.equal(cover.activePanels, 1);

  const flex = resolveFoldGeometry(fold, 105);
  assert.equal(flex.posture, 'tabletop-flex');
  assert.equal(flex.isCoverScreen, false);
  assert.equal(flex.flexModeEnabled, true);
  assert.equal(flex.width, 2160);
  assert.equal(flex.height, 1920);

  const open = resolveFoldGeometry(fold, 180);
  assert.equal(open.posture, 'unfolded');
  assert.equal(open.splitPaneEnabled, true);
  assert.equal(open.activePanels, 2);
  assert.ok(open.splitRatio > 0.45 && open.splitRatio < 0.6);
});

test('Huawei Mate XT Tri-Fold resolves 1-panel, 2-panel, and 3-panel display widths', () => {
  const xt = getProfileById('huawei-mate-xt-trifold');
  const p1 = resolveFoldGeometry(xt, 10);
  const p2 = resolveFoldGeometry(xt, 90);
  const p3 = resolveFoldGeometry(xt, 180);

  assert.equal(classifyTrifoldPosture(10), 'trifold-single');
  assert.equal(classifyTrifoldPosture(90), 'trifold-dual');
  assert.equal(classifyTrifoldPosture(180), 'trifold-triple');

  assert.equal(p1.activePanels, 1);
  assert.equal(p2.activePanels, 2);
  assert.equal(p3.activePanels, 3);
  assert.ok(p1.width < p2.width && p2.width < p3.width);
});

test('Book posture classification clamps out-of-range angles safely', () => {
  assert.equal(classifyBookPosture(-20), 'folded');
  assert.equal(classifyBookPosture(260), 'unfolded');
});
