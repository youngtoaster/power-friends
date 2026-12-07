export type CitizenHeadwear =
  | 'beanie'
  | 'cap'
  | 'sunhat'
  | 'toque'
  | 'beret'
  | 'cat_ears'
  | 'visor'
  | 'none';

export type CitizenAccessory =
  | 'backpack'
  | 'headphones'
  | 'scarf'
  | 'camera'
  | 'apron'
  | 'tie'
  | 'none';

export interface CitizenArchetype {
  id: string;
  label: string;
  skin: number;
  hair: number;
  top: number;
  accent: number;
  bottom: number;
  shoes: number;
  headwear: CitizenHeadwear;
  headwearColor: number;
  accessory: CitizenAccessory;
  glasses: boolean;
  isDress: boolean;
}

export const CITIZEN_ARCHETYPES: readonly CitizenArchetype[] = [
  {
    id: 'barista',
    label: 'Cat Cafe Barista',
    skin: 0xf7cfa8,
    hair: 0x3b2417,
    top: 0x2ec4b6,
    accent: 0xfff3d6,
    bottom: 0x2b3a55,
    shoes: 0x4b2e1e,
    headwear: 'beanie',
    headwearColor: 0xe65f4c,
    accessory: 'apron',
    glasses: false,
    isDress: false,
  },
  {
    id: 'skater',
    label: 'Skater Kid',
    skin: 0xd99b6c,
    hair: 0x1b1d28,
    top: 0xff5a5f,
    accent: 0xffd23f,
    bottom: 0x284b7a,
    shoes: 0xffffff,
    headwear: 'cap',
    headwearColor: 0x2490ff,
    accessory: 'headphones',
    glasses: false,
    isDress: false,
  },
  {
    id: 'florist',
    label: 'Park Florist',
    skin: 0xfbe0c4,
    hair: 0xb85c28,
    top: 0xff9ec4,
    accent: 0x52d681,
    bottom: 0xff7eb3,
    shoes: 0xf6c95e,
    headwear: 'sunhat',
    headwearColor: 0xf6d58e,
    accessory: 'scarf',
    glasses: false,
    isDress: true,
  },
  {
    id: 'executive',
    label: 'Metro Designer',
    skin: 0x9b6543,
    hair: 0x1a1a24,
    top: 0x3659a8,
    accent: 0xffc83d,
    bottom: 0x1f2b47,
    shoes: 0x26262e,
    headwear: 'none',
    headwearColor: 0x1a1a24,
    accessory: 'tie',
    glasses: true,
    isDress: false,
  },
  {
    id: 'chef',
    label: 'Paw Pastry Chef',
    skin: 0xf5c8a2,
    hair: 0x5a3822,
    top: 0xffffff,
    accent: 0xe63946,
    bottom: 0x30384c,
    shoes: 0x1f2433,
    headwear: 'toque',
    headwearColor: 0xffffff,
    accessory: 'scarf',
    glasses: false,
    isDress: false,
  },
  {
    id: 'photographer',
    label: 'City Photographer',
    skin: 0xe3b186,
    hair: 0x2b2338,
    top: 0xf4a236,
    accent: 0x2a9d8f,
    bottom: 0x3c4b62,
    shoes: 0x7c482b,
    headwear: 'none',
    headwearColor: 0x2b2338,
    accessory: 'camera',
    glasses: true,
    isDress: false,
  },
  {
    id: 'artist',
    label: 'Plaza Painter',
    skin: 0xf9d8bc,
    hair: 0x723d28,
    top: 0x8b5cf6,
    accent: 0xfef08a,
    bottom: 0x2f3b58,
    shoes: 0xe11d48,
    headwear: 'beret',
    headwearColor: 0xe11d48,
    accessory: 'scarf',
    glasses: false,
    isDress: true,
  },
  {
    id: 'cat_fan',
    label: 'Power Friends Superfan',
    skin: 0xc98a5f,
    hair: 0x21192b,
    top: 0xffd23f,
    accent: 0xff497c,
    bottom: 0x2d6cdf,
    shoes: 0xff497c,
    headwear: 'cat_ears',
    headwearColor: 0xff497c,
    accessory: 'backpack',
    glasses: false,
    isDress: false,
  },
  {
    id: 'jogger',
    label: 'Park Runner',
    skin: 0x865436,
    hair: 0x14141c,
    top: 0x22c55e,
    accent: 0x38bdf8,
    bottom: 0x1e293b,
    shoes: 0xfacc15,
    headwear: 'visor',
    headwearColor: 0x38bdf8,
    accessory: 'headphones',
    glasses: false,
    isDress: false,
  },
  {
    id: 'musician',
    label: 'Street Musician',
    skin: 0xf2c29d,
    hair: 0x6b3a1e,
    top: 0x38bdf8,
    accent: 0xf97316,
    bottom: 0x2e4057,
    shoes: 0xf97316,
    headwear: 'beanie',
    headwearColor: 0xf97316,
    accessory: 'backpack',
    glasses: true,
    isDress: false,
  },
];

export function getCitizenArchetype(index: number): CitizenArchetype {
  const n = CITIZEN_ARCHETYPES.length;
  return CITIZEN_ARCHETYPES[((Math.floor(index) % n) + n) % n];
}

export type CitizenAnimMode = 'rescue' | 'stroll' | 'cheer';

export interface CitizenAnimPose {
  bounceY: number;
  torsoPitch: number;
  torsoYaw: number;
  headPitch: number;
  headYaw: number;
  armLX: number;
  armLZ: number;
  armRX: number;
  armRZ: number;
  legLX: number;
  legRX: number;
  eyeScaleY: number;
  beaconBobY: number;
  beaconSpinY: number;
}

/**
 * Pure deterministic animation solver for stylized citizens across
 * rescue waving, joyful cheering near heroes, and lively sidewalk strolling.
 */
export function computeCitizenAnimPose(
  t: number,
  phase: number,
  mode: CitizenAnimMode,
  heroDist: number
): CitizenAnimPose {
  const effectiveMode: CitizenAnimMode =
    mode === 'stroll' && heroDist < 9.5 ? 'cheer' : mode;

  // Natural periodic blink every ~3.8s
  const blinkCycle = (t + phase * 0.73) % 3.8;
  const eyeScaleY = blinkCycle < 0.13 ? Math.max(0.08, Math.abs(blinkCycle - 0.065) / 0.065) : 1.0;

  const beaconBobY = Math.sin(t * 3.6 + phase) * 0.16;
  const beaconSpinY = t * 2.2 + phase;

  if (effectiveMode === 'rescue') {
    const hop = Math.abs(Math.sin(t * 5.2 + phase));
    const wave = Math.sin(t * 9.5 + phase);
    return {
      bounceY: hop * 0.14,
      torsoPitch: -0.04 + hop * 0.06,
      torsoYaw: Math.sin(t * 2.4 + phase) * 0.08,
      headPitch: -0.10 + Math.sin(t * 4.2 + phase) * 0.05,
      headYaw: Math.sin(t * 2.1 + phase) * 0.18,
      armLX: -2.45 + wave * 0.25,
      armLZ: 0.42 + wave * 0.34,
      armRX: -2.45 - wave * 0.25,
      armRZ: -0.42 + wave * 0.34,
      legLX: Math.sin(t * 5.2 + phase) * 0.14,
      legRX: -Math.sin(t * 5.2 + phase) * 0.14,
      eyeScaleY,
      beaconBobY,
      beaconSpinY,
    };
  }

  if (effectiveMode === 'cheer') {
    const jump = Math.abs(Math.sin(t * 6.8 + phase));
    const wave = Math.sin(t * 11.0 + phase);
    return {
      bounceY: jump * 0.18,
      torsoPitch: -0.05,
      torsoYaw: Math.sin(t * 3.5 + phase) * 0.12,
      headPitch: -0.14,
      headYaw: Math.sin(t * 3.2 + phase) * 0.12,
      armLX: -2.65 + wave * 0.18,
      armLZ: 0.35 + wave * 0.28,
      armRX: -2.65 - wave * 0.18,
      armRZ: -0.35 - wave * 0.28,
      legLX: jump * 0.18,
      legRX: -jump * 0.12,
      eyeScaleY,
      beaconBobY,
      beaconSpinY,
    };
  }

  // Lively sidewalk / park strolling
  const stride = Math.sin(t * 6.2 + phase);
  const bob = Math.abs(Math.cos(t * 6.2 + phase)) * 0.055;
  return {
    bounceY: bob,
    torsoPitch: 0.06,
    torsoYaw: stride * 0.08,
    headPitch: Math.sin(t * 3.1 + phase) * 0.03,
    headYaw: Math.sin(t * 1.4 + phase) * 0.16,
    armLX: -stride * 0.56,
    armLZ: 0.12,
    armRX: stride * 0.56,
    armRZ: -0.12,
    legLX: stride * 0.62,
    legRX: -stride * 0.62,
    eyeScaleY,
    beaconBobY,
    beaconSpinY,
  };
}

export interface AmbientStrollRoute {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y: number;
  speed: number;
  archetypeIdx: number;
}

/**
 * 12 curated pedestrian stroll segments along Central Park walkways, Hero Plaza edges,
 * and Midtown shopfront sidewalks (clear of building footprints & central fountain).
 */
export const AMBIENT_STROLL_ROUTES: readonly AmbientStrollRoute[] = [
  // Central Park North/South & East/West paths (clear of fountain radius 8.5 around (0, -16))
  { x0: -1.8, z0: -6.2, x1: -1.8, z1: 8.2, y: 0.27, speed: 0.11, archetypeIdx: 0 },
  { x0: 1.8, z0: 8.2, x1: 1.8, z1: -6.2, y: 0.27, speed: 0.10, archetypeIdx: 2 },
  { x0: -24.0, z0: -14.2, x1: -9.8, z1: -14.2, y: 0.27, speed: 0.11, archetypeIdx: 4 },
  { x0: 9.8, z0: -17.8, x1: 24.0, z1: -17.8, y: 0.27, speed: 0.12, archetypeIdx: 6 },
  { x0: -1.8, z0: -40.0, x1: -1.8, z1: -25.8, y: 0.27, speed: 0.10, archetypeIdx: 8 },
  { x0: 1.8, z0: -25.8, x1: 1.8, z1: -40.0, y: 0.27, speed: 0.11, archetypeIdx: 9 },
  // Hero Plaza sidewalks
  { x0: -11.4, z0: 13.5, x1: -11.4, z1: 30.5, y: 0.28, speed: 0.095, archetypeIdx: 1 },
  { x0: 11.4, z0: 30.5, x1: 11.4, z1: 13.5, y: 0.28, speed: 0.095, archetypeIdx: 7 },
  // Midtown storefront sidewalks (west & east shop fronts at x = ±32.1)
  { x0: -32.2, z0: 29.0, x1: -32.2, z1: 42.0, y: 0.22, speed: 0.10, archetypeIdx: 3 },
  { x0: 32.2, z0: 42.0, x1: 32.2, z1: 29.0, y: 0.22, speed: 0.11, archetypeIdx: 5 },
  { x0: -32.2, z0: -17.0, x1: -32.2, z1: -3.0, y: 0.22, speed: 0.10, archetypeIdx: 1 },
  { x0: 32.2, z0: -3.0, x1: 32.2, z1: -17.0, y: 0.22, speed: 0.10, archetypeIdx: 4 },
];

export interface AmbientRoutePose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/**
 * Evaluates a smooth back-and-forth strolling position & facing yaw along an ambient route.
 */
export function sampleAmbientCitizenRoute(routeIndex: number, t: number): AmbientRoutePose {
  const n = AMBIENT_STROLL_ROUTES.length;
  const r = AMBIENT_STROLL_ROUTES[((Math.floor(routeIndex) % n) + n) % n];
  const cycle = (t * r.speed) % 2;
  const forward = cycle < 1;
  const frac = forward ? cycle : 2 - cycle;
  // Ease gently near turnarounds
  const u = frac * frac * (3 - 2 * frac);
  const x = r.x0 + (r.x1 - r.x0) * u;
  const z = r.z0 + (r.z1 - r.z0) * u;
  const dx = forward ? r.x1 - r.x0 : r.x0 - r.x1;
  const dz = forward ? r.z1 - r.z0 : r.z0 - r.z1;
  const yaw = Math.atan2(dx, dz);
  return { x, y: r.y, z, yaw };
}
