import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESTRUCTION_DETONATION_TIME,
  DESTRUCTION_TOTAL_DURATION,
  buildSupernovaParticleSpec,
  buildSupernovaShockwavePlan,
  evaluateDestructionTimeline,
} from './victoryDestructionLogic';

test('victory destruction timeline progresses cleanly through all 5 cinematic phases', () => {
  const s0 = evaluateDestructionTimeline(0.05, false);
  assert.equal(s0.phase, 'impact_freeze');
  assert.equal(s0.shouldDetonateNova, false);
  assert.equal(s0.isComplete, false);

  const s1 = evaluateDestructionTimeline(0.55, false);
  assert.equal(s1.phase, 'beam_overload');
  assert.ok(s1.finisherBeamIntensity > 0.9, 'Finisher beam should be at full intensity during beam_overload');
  assert.ok(s1.knockbackProgress > 0.95);

  const s2 = evaluateDestructionTimeline(1.45, false);
  assert.equal(s2.phase, 'chain_meltdown');
  assert.ok(s2.meltdownIntensity > 0.5 && s2.meltdownIntensity < 1.0);
  assert.ok(s2.bossLiftY > 0.8);

  const s3 = evaluateDestructionTimeline(DESTRUCTION_DETONATION_TIME + 0.02, false);
  assert.equal(s3.phase, 'supernova_detonation');
  assert.equal(s3.shouldDetonateNova, true);
  assert.ok(s3.cameraShake >= 1.8);

  const s3Already = evaluateDestructionTimeline(DESTRUCTION_DETONATION_TIME + 0.1, true);
  assert.equal(s3Already.shouldDetonateNova, false, 'Must only trigger detonation once');

  const s4 = evaluateDestructionTimeline(2.75, true);
  assert.equal(s4.phase, 'victory_afterglow');
  assert.equal(s4.finisherBeamIntensity, 0);
  assert.ok(s4.cameraDistance > 28, 'Camera pulls back dramatically after supernova');

  const sEnd = evaluateDestructionTimeline(DESTRUCTION_TOTAL_DURATION + 0.01, true);
  assert.equal(sEnd.isComplete, true);
});

test('supernova shockwave plan includes multi-axis tilted plasma rings and grounded seismic rings', () => {
  const plan = buildSupernovaShockwavePlan(0xa8ff3e);
  assert.ok(plan.length >= 6, 'Should include at least 6 layered shockwaves');

  const tilted = plan.filter((r) => Math.abs(r.tiltX) > 0.1 || Math.abs(r.tiltZ) > 0.1);
  assert.ok(tilted.length >= 3, 'Should include multi-axis 3D tilted plasma shockwaves');

  const ground = plan.filter((r) => r.geometryKind === 'ring' || r.geometryKind === 'ink');
  assert.ok(ground.length >= 2, 'Should include grounded seismic blast rings');

  for (const r of plan) {
    assert.ok(r.endScale > r.startScale * 5, 'Every shockwave should expand dramatically');
    assert.ok(r.duration >= 0.6 && r.duration <= 1.25);
  }
});

test('supernova particle spec provides rich dazzling particle counts and full 5-cat prismatic palette', () => {
  const spec = buildSupernovaParticleSpec(0xff9f1c);
  assert.ok(spec.starSparkCount >= 40);
  assert.ok(spec.prismaticShardCount >= 30);
  assert.ok(spec.confettiSparkleCount >= 30);
  assert.ok(spec.lightningBoltCount >= 8);
  assert.ok(spec.paletteHex.includes(0xff9f1c));
  assert.ok(spec.paletteHex.length >= 8);
});
