import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AMBIENT_STROLL_ROUTES,
  CITIZEN_ARCHETYPES,
  computeCitizenAnimPose,
  getCitizenArchetype,
  sampleAmbientCitizenRoute,
} from './npcOverhaulLogic';

test('CITIZEN_ARCHETYPES provides 10 distinct stylized citizen identities', () => {
  assert.equal(CITIZEN_ARCHETYPES.length, 10);
  const ids = new Set(CITIZEN_ARCHETYPES.map((a) => a.id));
  assert.equal(ids.size, 10);
  // Safe wrapping for negative or large indices
  assert.equal(getCitizenArchetype(10).id, CITIZEN_ARCHETYPES[0].id);
  assert.equal(getCitizenArchetype(-1).id, CITIZEN_ARCHETYPES[9].id);
});

test('computeCitizenAnimPose produces waving arms in rescue mode and cheers when hero is close', () => {
  const rescue = computeCitizenAnimPose(1.2, 0.5, 'rescue', 20);
  assert.ok(rescue.armLX < -1.8, 'Rescue citizen raises left arm high to wave');
  assert.ok(rescue.armRX < -1.8, 'Rescue citizen raises right arm high to wave');
  assert.ok(rescue.bounceY >= 0);

  const strollFar = computeCitizenAnimPose(1.2, 0.0, 'stroll', 25);
  assert.ok(Math.abs(strollFar.armLX) < 1.0, 'Strolling citizen swings arms naturally');

  const strollNearHero = computeCitizenAnimPose(1.2, 0.0, 'stroll', 4.5);
  assert.ok(strollNearHero.armLX < -2.0, 'Ambient citizen switches to cheering when hero passes nearby');
  assert.ok(strollNearHero.armRX < -2.0);
});

test('computeCitizenAnimPose blinks periodically within [0.08, 1.0]', () => {
  let minEye = 1;
  let maxEye = 0;
  for (let i = 0; i < 400; i++) {
    const pose = computeCitizenAnimPose(i * 0.02, 0, 'stroll', 20);
    minEye = Math.min(minEye, pose.eyeScaleY);
    maxEye = Math.max(maxEye, pose.eyeScaleY);
  }
  assert.ok(minEye < 0.35, `Expected a blink dip, got minEye=${minEye}`);
  assert.equal(maxEye, 1.0);
});

test('AMBIENT_STROLL_ROUTES stay clear of Central Park fountain and turnaround smoothly', () => {
  assert.ok(AMBIENT_STROLL_ROUTES.length >= 10);
  for (let ri = 0; ri < AMBIENT_STROLL_ROUTES.length; ri++) {
    for (let s = 0; s <= 20; s++) {
      const p = sampleAmbientCitizenRoute(ri, s * 0.8);
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.yaw));
      const distToFountain = Math.hypot(p.x - 0, p.z + 16);
      assert.ok(
        distToFountain > 8.6,
        `Ambient route ${ri} clipped into fountain basin at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`
      );
    }
  }
});
