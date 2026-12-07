export type GiantClashBossKind = 'math_boss' | 'word_boss';

export interface GiantSpawnPoint {
  x: number;
  z: number;
  label: string;
}

/**
 * Curated open-sky city locations (Central Park quadrants & wide avenue intersections)
 * so Giant Math Monster and Giant Word Monster always appear cleanly in open space.
 */
export const GIANT_SPAWN_POINTS: ReadonlyArray<GiantSpawnPoint> = [
  { x: -16, z: -24, label: 'WEST PARK' },
  { x: 16, z: -24, label: 'EAST PARK' },
  { x: -16, z: -6, label: 'SOUTH-WEST PARK' },
  { x: 16, z: -6, label: 'SOUTH-EAST PARK' },
  { x: 0, z: -48, label: 'NORTH BOULEVARD' },
  { x: -30, z: -16, label: 'WEST AVENUE' },
  { x: 30, z: -16, label: 'EAST AVENUE' },
  { x: -30, z: 14, label: 'WEST CROSSING' },
  { x: 30, z: 14, label: 'EAST CROSSING' },
  { x: 0, z: 49, label: 'SOUTH AVENUE' },
];

export interface GiantSpawnerState {
  nextSpawnTimer: number;
  lastSpawnedKind: GiantClashBossKind | null;
  lastPointIndex: number;
  spawnCount: number;
  defeatedKinds: Record<GiantClashBossKind, number>;
}

export interface GiantSpawnEvent {
  kind: GiantClashBossKind;
  x: number;
  z: number;
  yaw: number;
  pointIndex: number;
  locationLabel: string;
}

export const INITIAL_SPAWN_MIN_SEC = 5;
export const INITIAL_SPAWN_MAX_SEC = 12;
export const RESPAWN_MIN_SEC = 10;
export const RESPAWN_MAX_SEC = 20;
export const MIN_PLAYER_SPAWN_DIST = 24;

function clampUnit(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.max(0, Math.min(0.999999, v));
}

export function createGiantSpawnerState(rng: () => number = Math.random): GiantSpawnerState {
  const t = clampUnit(rng());
  return {
    nextSpawnTimer: INITIAL_SPAWN_MIN_SEC + t * (INITIAL_SPAWN_MAX_SEC - INITIAL_SPAWN_MIN_SEC),
    lastSpawnedKind: null,
    lastPointIndex: -1,
    spawnCount: 0,
    defeatedKinds: {
      math_boss: 0,
      word_boss: 0,
    },
  };
}

export function pickNextClashBossKind(
  state: Readonly<GiantSpawnerState>,
  rng: () => number = Math.random
): GiantClashBossKind {
  const r = clampUnit(rng());
  if (!state.lastSpawnedKind) {
    return r < 0.5 ? 'math_boss' : 'word_boss';
  }
  const otherKind: GiantClashBossKind = state.lastSpawnedKind === 'math_boss' ? 'word_boss' : 'math_boss';
  // Keep spawns genuinely random while favoring variety so both monsters show up across play
  return r < 0.72 ? otherKind : state.lastSpawnedKind;
}

export function pickGiantSpawnPoint(
  playerX: number,
  playerZ: number,
  lastPointIndex: number,
  rng: () => number = Math.random
): { x: number; z: number; yaw: number; pointIndex: number; locationLabel: string } {
  const indexed = GIANT_SPAWN_POINTS.map((pt, index) => {
    const dx = pt.x - playerX;
    const dz = pt.z - playerZ;
    return { pt, index, dist: Math.hypot(dx, dz) };
  });

  let candidates = indexed.filter((c) => c.dist >= MIN_PLAYER_SPAWN_DIST && c.index !== lastPointIndex);
  if (candidates.length === 0) {
    candidates = indexed.filter((c) => c.dist >= 16 && c.index !== lastPointIndex);
  }
  if (candidates.length === 0) {
    candidates = indexed.filter((c) => c.index !== lastPointIndex);
  }
  if (candidates.length === 0) {
    candidates = indexed;
  }

  const pickIdx = Math.floor(clampUnit(rng()) * candidates.length);
  const chosen = candidates[pickIdx];
  const jitterX = (clampUnit(rng()) - 0.5) * 3.0;
  const jitterZ = (clampUnit(rng()) - 0.5) * 3.0;
  const x = chosen.pt.x + jitterX;
  const z = chosen.pt.z + jitterZ;
  const yaw = Math.atan2(playerX - x, playerZ - z);

  return {
    x,
    z,
    yaw,
    pointIndex: chosen.index,
    locationLabel: chosen.pt.label,
  };
}

/**
 * Advances the giant monster spawner by dt seconds.
 * Hard invariant: NEVER spawns a giant monster while another clash boss is already active.
 */
export function tickGiantSpawner(
  state: GiantSpawnerState,
  dt: number,
  hasActiveClashBoss: boolean,
  playerX: number,
  playerZ: number,
  rng: () => number = Math.random
): GiantSpawnEvent | null {
  if (hasActiveClashBoss) {
    return null;
  }

  state.nextSpawnTimer = Math.max(0, state.nextSpawnTimer - Math.max(0, dt));
  if (state.nextSpawnTimer > 0) {
    return null;
  }

  const kind = pickNextClashBossKind(state, rng);
  const spot = pickGiantSpawnPoint(playerX, playerZ, state.lastPointIndex, rng);

  state.lastSpawnedKind = kind;
  state.lastPointIndex = spot.pointIndex;
  state.spawnCount += 1;
  state.nextSpawnTimer =
    RESPAWN_MIN_SEC + clampUnit(rng()) * (RESPAWN_MAX_SEC - RESPAWN_MIN_SEC);

  return {
    kind,
    x: spot.x,
    z: spot.z,
    yaw: spot.yaw,
    pointIndex: spot.pointIndex,
    locationLabel: spot.locationLabel,
  };
}

/**
 * Called when the active Giant Math Monster or Giant Word Monster is defeated,
 * scheduling a fresh randomized cooldown before the next single giant monster arrives.
 */
export function scheduleNextGiantSpawn(
  state: GiantSpawnerState,
  defeatedKind: GiantClashBossKind,
  rng: () => number = Math.random,
  minSec = RESPAWN_MIN_SEC,
  maxSec = RESPAWN_MAX_SEC
): void {
  state.defeatedKinds[defeatedKind] = (state.defeatedKinds[defeatedKind] ?? 0) + 1;
  state.lastSpawnedKind = defeatedKind;
  const lo = Math.max(1, minSec);
  const hi = Math.max(lo, maxSec);
  state.nextSpawnTimer = lo + clampUnit(rng()) * (hi - lo);
}
