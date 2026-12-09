/**
 * Pure choreography, shockwave wave math, and particle burst budgets for the
 * Mega Zord Victory Destruction Animation (Math Monster & Word Monster finishers).
 * Decoupled from Three.js for deterministic unit testing and frame-rate-independent motion.
 */

export type DestructionPhase =
  | 'impact_freeze'
  | 'beam_overload'
  | 'chain_meltdown'
  | 'supernova_detonation'
  | 'victory_afterglow';

export interface DestructionTimelineSample {
  phase: DestructionPhase;
  normalizedProgress: number;
  knockbackProgress: number;
  meltdownIntensity: number;
  bossScalePulse: number;
  bossLiftY: number;
  cameraOrbitDeltaRad: number;
  cameraDistance: number;
  cameraHeight: number;
  cameraShake: number;
  finisherBeamIntensity: number;
  shouldDetonateNova: boolean;
  isComplete: boolean;
}

export interface ShockwaveRingPlan {
  colorHex: number;
  tiltX: number;
  tiltZ: number;
  heightOffset: number;
  startScale: number;
  endScale: number;
  duration: number;
  riseSpeed: number;
  spinSpeed: number;
  geometryKind: 'torus' | 'ring' | 'ink';
}

export interface ParticleBurstSpec {
  starSparkCount: number;
  prismaticShardCount: number;
  confettiSparkleCount: number;
  fireballPuffCount: number;
  lightningBoltCount: number;
  paletteHex: number[];
}

export const DESTRUCTION_TOTAL_DURATION = 3.15;
export const DESTRUCTION_DETONATION_TIME = 1.92;

/**
 * Evaluates the exact cinematic state of the Mega Zord victory destruction animation
 * at elapsed time `t` (in seconds).
 */
export function evaluateDestructionTimeline(
  t: number,
  alreadyDetonated: boolean
): DestructionTimelineSample {
  const clampedT = Math.max(0, t);
  const norm = Math.min(1, clampedT / DESTRUCTION_TOTAL_DURATION);

  let phase: DestructionPhase;
  if (clampedT < 0.24) {
    phase = 'impact_freeze';
  } else if (clampedT < 0.85) {
    phase = 'beam_overload';
  } else if (clampedT < DESTRUCTION_DETONATION_TIME) {
    phase = 'chain_meltdown';
  } else if (clampedT < 2.48) {
    phase = 'supernova_detonation';
  } else {
    phase = 'victory_afterglow';
  }

  const knockP = Math.min(1, clampedT / 0.58);
  const knockbackProgress = 1 - Math.pow(1 - knockP, 3);
  const meltdownIntensity =
    clampedT < 0.35
      ? 0
      : Math.min(1, (clampedT - 0.35) / (DESTRUCTION_DETONATION_TIME - 0.35));

  // Escalating resonant oscillation before detonation
  const bossScalePulse =
    clampedT < DESTRUCTION_DETONATION_TIME
      ? 1.0 +
        Math.sin(clampedT * (24 + meltdownIntensity * 22)) *
          (0.045 + meltdownIntensity * 0.14) +
        meltdownIntensity * 0.12
      : 1.0;

  const bossLiftY =
    clampedT < DESTRUCTION_DETONATION_TIME
      ? meltdownIntensity * 2.15 + Math.sin(clampedT * 26) * 0.18
      : 0;

  // Heroic finisher beam surges from Mega Zord chest through beam_overload & chain_meltdown
  let finisherBeamIntensity = 0;
  if (clampedT >= 0.18 && clampedT < DESTRUCTION_DETONATION_TIME + 0.14) {
    const rampIn = Math.min(1, (clampedT - 0.18) / 0.22);
    const rampOut =
      clampedT > DESTRUCTION_DETONATION_TIME
        ? Math.max(0, 1 - (clampedT - DESTRUCTION_DETONATION_TIME) / 0.14)
        : 1;
    finisherBeamIntensity = rampIn * rampOut;
  }

  // Sweeping dynamic camera framing: tightens slightly during overload, pulls wide at supernova!
  const postNovaP =
    clampedT >= DESTRUCTION_DETONATION_TIME
      ? Math.min(1, (clampedT - DESTRUCTION_DETONATION_TIME) / 0.65)
      : 0;
  const cameraOrbitDeltaRad = 0.52 + clampedT * 0.58 + postNovaP * 0.28;
  const cameraDistance =
    clampedT < DESTRUCTION_DETONATION_TIME
      ? 23.2 - meltdownIntensity * 1.6
      : 21.6 + postNovaP * 9.5;
  const cameraHeight =
    clampedT < DESTRUCTION_DETONATION_TIME
      ? 6.8 + meltdownIntensity * 1.4
      : 8.2 + postNovaP * 2.6;

  let cameraShake = 0.45;
  if (phase === 'impact_freeze') cameraShake = 1.45;
  else if (phase === 'beam_overload') cameraShake = 0.85 + meltdownIntensity * 0.45;
  else if (phase === 'chain_meltdown') cameraShake = 1.05 + meltdownIntensity * 0.65;
  else if (phase === 'supernova_detonation') cameraShake = 2.1 * (1 - postNovaP * 0.55);
  else cameraShake = Math.max(0.08, 0.55 * (1 - (clampedT - 2.48) / 0.67));

  const shouldDetonateNova = !alreadyDetonated && clampedT >= DESTRUCTION_DETONATION_TIME;
  const isComplete = clampedT >= DESTRUCTION_TOTAL_DURATION;

  return {
    phase,
    normalizedProgress: norm,
    knockbackProgress,
    meltdownIntensity,
    bossScalePulse,
    bossLiftY,
    cameraOrbitDeltaRad,
    cameraDistance,
    cameraHeight,
    cameraShake,
    finisherBeamIntensity,
    shouldDetonateNova,
    isComplete,
  };
}

/**
 * Generates the multi-axis shockwave ring choreography for the Supernova Victory Detonation:
 * ground seismic shockwaves, mid-air oblique plasma halos, and high-contrast comic ink collars.
 */
export function buildSupernovaShockwavePlan(
  accentHex: number,
  goldHex = 0xffd83b,
  cyanHex = 0x48f0ff
): ShockwaveRingPlan[] {
  return [
    // 1. Blinding white-hot equatorial plasma torus
    {
      colorHex: 0xffffff,
      tiltX: 0,
      tiltZ: 0,
      heightOffset: 4.8,
      startScale: 1.4,
      endScale: 21.5,
      duration: 0.72,
      riseSpeed: 0.6,
      spinSpeed: 8.5,
      geometryKind: 'torus',
    },
    // 2. Tilted golden celestial shockwave halo (+32 deg)
    {
      colorHex: goldHex,
      tiltX: 0.56,
      tiltZ: 0.24,
      heightOffset: 5.1,
      startScale: 1.6,
      endScale: 24.0,
      duration: 0.88,
      riseSpeed: 1.3,
      spinSpeed: -9.2,
      geometryKind: 'torus',
    },
    // 3. Counter-tilted monster-accent energy ring (-34 deg)
    {
      colorHex: accentHex,
      tiltX: -0.58,
      tiltZ: -0.28,
      heightOffset: 5.0,
      startScale: 1.8,
      endScale: 25.5,
      duration: 0.96,
      riseSpeed: 1.8,
      spinSpeed: 7.4,
      geometryKind: 'torus',
    },
    // 4. Electric cyan ion ring sweeping upward
    {
      colorHex: cyanHex,
      tiltX: 0.14,
      tiltZ: -0.36,
      heightOffset: 3.4,
      startScale: 1.9,
      endScale: 22.8,
      duration: 0.92,
      riseSpeed: 3.8,
      spinSpeed: -10.5,
      geometryKind: 'torus',
    },
    // 5. Blazing magma-orange ground blast wave
    {
      colorHex: 0xff5a22,
      tiltX: 0,
      tiltZ: 0,
      heightOffset: 0.34,
      startScale: 1.8,
      endScale: 26.0,
      duration: 0.94,
      riseSpeed: 0.16,
      spinSpeed: 4.2,
      geometryKind: 'ring',
    },
    // 6. Secondary golden ground ripple
    {
      colorHex: goldHex,
      tiltX: 0,
      tiltZ: 0,
      heightOffset: 0.24,
      startScale: 1.2,
      endScale: 30.0,
      duration: 1.08,
      riseSpeed: 0.10,
      spinSpeed: -3.6,
      geometryKind: 'ring',
    },
    // 7. Crisp comic-book ink impact ring grounding the blast silhouette
    {
      colorHex: 0x0b0f1d,
      tiltX: 0,
      tiltZ: 0,
      heightOffset: 0.18,
      startScale: 1.6,
      endScale: 28.0,
      duration: 0.98,
      riseSpeed: 0.08,
      spinSpeed: 0,
      geometryKind: 'ink',
    },
  ];
}

/**
 * Generates dazzling particle burst budgets and prismatic Power Friends hero palette
 * for the Mega Zord victory supernova.
 */
export function buildSupernovaParticleSpec(accentHex: number): ParticleBurstSpec {
  return {
    starSparkCount: 44,
    prismaticShardCount: 38,
    confettiSparkleCount: 36,
    fireballPuffCount: 16,
    lightningBoltCount: 8,
    paletteHex: [
      0xffffff,
      0xffd83b, // Gold
      accentHex, // Boss signature accent
      0xe8252c, // Red Cat
      0x1888ff, // Blue Cat
      0xffcc1a, // Yellow Cat
      0xff5ec4, // Pink Cat
      0x22e066, // Green Cat
      0x48f0ff, // Plasma Cyan
    ],
  };
}
