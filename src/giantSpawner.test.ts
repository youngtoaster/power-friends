import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GIANT_SPAWN_POINTS,
  INITIAL_SPAWN_MAX_SEC,
  INITIAL_SPAWN_MIN_SEC,
  MIN_PLAYER_SPAWN_DIST,
  RESPAWN_MAX_SEC,
  RESPAWN_MIN_SEC,
  createGiantSpawnerState,
  scheduleNextGiantSpawn,
  tickGiantSpawner,
} from './giantSpawner';

function makeSeededRng(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('createGiantSpawnerState initializes a randomized delay within bounds', () => {
  const low = createGiantSpawnerState(() => 0);
  const high = createGiantSpawnerState(() => 0.999);
  assert.ok(low.nextSpawnTimer >= INITIAL_SPAWN_MIN_SEC);
  assert.ok(high.nextSpawnTimer <= INITIAL_SPAWN_MAX_SEC);
  assert.equal(low.spawnCount, 0);
  assert.equal(low.lastSpawnedKind, null);
});

test('tickGiantSpawner NEVER spawns a second monster while one clash boss is already active', () => {
  const rng = makeSeededRng(101);
  const state = createGiantSpawnerState(rng);
  state.nextSpawnTimer = 0;

  for (let i = 0; i < 60; i++) {
    const evt = tickGiantSpawner(state, 1.0, true, 0, 24, rng);
    assert.equal(evt, null, 'Must never spawn while another clash boss is active');
  }
  assert.equal(state.spawnCount, 0);
});

test('tickGiantSpawner spawns randomly between math_boss and word_boss one at a time', () => {
  const seenFirst = new Set<string>();
  for (let seed = 1; seed <= 30; seed++) {
    const rng = makeSeededRng(seed * 7919);
    const state = createGiantSpawnerState(rng);
    let spawned = null;
    for (let t = 0; t < 20 && !spawned; t++) {
      spawned = tickGiantSpawner(state, 1.0, false, 0, 24, rng);
    }
    assert.ok(spawned, `Expected a spawn within 20s for seed ${seed}`);
    seenFirst.add(spawned.kind);
  }
  assert.ok(seenFirst.has('math_boss'), 'Should randomly pick math_boss on first spawn');
  assert.ok(seenFirst.has('word_boss'), 'Should randomly pick word_boss on first spawn');
});

test('spawn locations stay well clear of player and vary across sequential spawns', () => {
  const rng = makeSeededRng(2026);
  const state = createGiantSpawnerState(rng);
  const playerX = 0;
  const playerZ = 24;

  let prevPointIndex = -1;
  const pointIndices = new Set<number>();
  for (let wave = 0; wave < 8; wave++) {
    state.nextSpawnTimer = 0.01;
    const evt = tickGiantSpawner(state, 0.1, false, playerX, playerZ, rng);
    assert.ok(evt);
    assert.notEqual(evt.pointIndex, prevPointIndex, 'Sequential spawns should vary spawn location');
    prevPointIndex = evt.pointIndex;
    pointIndices.add(evt.pointIndex);

    const anchor = GIANT_SPAWN_POINTS[evt.pointIndex];
    const distToPlayer = Math.hypot(anchor.x - playerX, anchor.z - playerZ);
    assert.ok(distToPlayer >= MIN_PLAYER_SPAWN_DIST, `Spawn point too close to player: ${distToPlayer}`);

    // Simulate defeat and cooldown scheduling
    scheduleNextGiantSpawn(state, evt.kind, rng);
    assert.ok(state.nextSpawnTimer >= RESPAWN_MIN_SEC && state.nextSpawnTimer <= RESPAWN_MAX_SEC);
  }
  assert.ok(pointIndices.size >= 3, 'Should spread spawns across multiple open city locations');
});

test('scheduleNextGiantSpawn tracks defeats and delays next spawn cleanly', () => {
  const rng = makeSeededRng(55);
  const state = createGiantSpawnerState(rng);
  scheduleNextGiantSpawn(state, 'math_boss', rng, 10, 15);
  assert.equal(state.defeatedKinds.math_boss, 1);
  assert.equal(state.defeatedKinds.word_boss, 0);
  assert.ok(state.nextSpawnTimer >= 10 && state.nextSpawnTimer <= 15);

  // Should not spawn before timer elapses
  const early = tickGiantSpawner(state, 5, false, 0, 24, rng);
  assert.equal(early, null);
  // Should spawn once timer finishes
  const ready = tickGiantSpawner(state, 12, false, 0, 24, rng);
  assert.ok(ready);
});
