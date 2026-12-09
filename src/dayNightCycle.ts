export type DayNightMode = 'auto' | 'day' | 'sunset' | 'night' | 'dawn';

export type DayNightPhase = 'dawn' | 'morning' | 'day' | 'sunset' | 'twilight' | 'night';

export interface DayNightState {
  timeHours: number;
  mode: DayNightMode;
  cycleDurationSec: number;
}

export interface DayNightSample {
  timeHours: number;
  timeLabel: string;
  phase: DayNightPhase;
  phaseLabel: string;
  mode: DayNightMode;
  sunDir: [number, number, number];
  moonDir: [number, number, number];
  keyLightDir: [number, number, number];
  sunVisibility: number;
  moonVisibility: number;
  starOpacity: number;
  nightMix: number;
  skyTopHex: number;
  skyMidHex: number;
  skyHorizonHex: number;
  sunGlowHex: number;
  cloudTopHex: number;
  cloudShadeHex: number;
  cloudRimHex: number;
  oceanDeepHex: number;
  oceanMidHex: number;
  oceanHorizonHex: number;
  sunColorHex: number;
  sunIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  rimColorHex: number;
  rimIntensity: number;
  bounceColorHex: number;
  bounceIntensity: number;
  fogColorHex: number;
  envIntensity: number;
  exposure: number;
  streetLampIntensity: number;
  lampHaloOpacity: number;
  heroNightEmissiveBoost: number;
}

export const DEFAULT_DAY_NIGHT_START_HOURS = 10.5;
export const DEFAULT_CYCLE_DURATION_SEC = 180;

export const DAY_NIGHT_PRESET_HOURS: Record<Exclude<DayNightMode, 'auto'>, number> = {
  dawn: 6.3,
  day: 11.5,
  sunset: 18.15,
  night: 22.5,
};

interface Keyframe {
  hour: number;
  skyTopHex: number;
  skyMidHex: number;
  skyHorizonHex: number;
  sunGlowHex: number;
  cloudTopHex: number;
  cloudShadeHex: number;
  cloudRimHex: number;
  oceanDeepHex: number;
  oceanMidHex: number;
  oceanHorizonHex: number;
  sunColorHex: number;
  sunIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  rimColorHex: number;
  rimIntensity: number;
  bounceColorHex: number;
  bounceIntensity: number;
  fogColorHex: number;
  envIntensity: number;
  exposure: number;
  streetLampIntensity: number;
  lampHaloOpacity: number;
  nightMix: number;
  starOpacity: number;
}

const KEYFRAMES: Keyframe[] = [
  {
    // 00:00 — Deep Starlight Night (crisp moonlit visibility, never pitch-black)
    hour: 0.0,
    skyTopHex: 0x060b1f,
    skyMidHex: 0x101e45,
    skyHorizonHex: 0x1f3669,
    sunGlowHex: 0x7cb8ff,
    cloudTopHex: 0x5670a8,
    cloudShadeHex: 0x273866,
    cloudRimHex: 0xb6dcff,
    oceanDeepHex: 0x051530,
    oceanMidHex: 0x0d2b57,
    oceanHorizonHex: 0x264b80,
    sunColorHex: 0x9cc4ff,
    sunIntensity: 0.64,
    hemiSkyHex: 0x3f64a8,
    hemiGroundHex: 0x1c2540,
    hemiIntensity: 0.36,
    rimColorHex: 0x56c8ff,
    rimIntensity: 0.42,
    bounceColorHex: 0xffa852,
    bounceIntensity: 0.18,
    fogColorHex: 0x182b54,
    envIntensity: 0.24,
    exposure: 0.82,
    streetLampIntensity: 7.8,
    lampHaloOpacity: 0.36,
    nightMix: 1.0,
    starOpacity: 1.0,
  },
  {
    // 04:30 — Pre-Dawn Night
    hour: 4.5,
    skyTopHex: 0x080f28,
    skyMidHex: 0x152550,
    skyHorizonHex: 0x2d3f72,
    sunGlowHex: 0x89beff,
    cloudTopHex: 0x5d76ad,
    cloudShadeHex: 0x2c3d6c,
    cloudRimHex: 0xbcdfff,
    oceanDeepHex: 0x071a38,
    oceanMidHex: 0x103160,
    oceanHorizonHex: 0x315284,
    sunColorHex: 0xa6cbff,
    sunIntensity: 0.64,
    hemiSkyHex: 0x466ab0,
    hemiGroundHex: 0x202944,
    hemiIntensity: 0.36,
    rimColorHex: 0x62cbff,
    rimIntensity: 0.40,
    bounceColorHex: 0xffab59,
    bounceIntensity: 0.18,
    fogColorHex: 0x22335e,
    envIntensity: 0.24,
    exposure: 0.82,
    streetLampIntensity: 7.2,
    lampHaloOpacity: 0.34,
    nightMix: 0.94,
    starOpacity: 0.88,
  },
  {
    // 06:18 — Rosy Golden Dawn
    hour: 6.3,
    skyTopHex: 0x243a7a,
    skyMidHex: 0x9b6486,
    skyHorizonHex: 0xffab6c,
    sunGlowHex: 0xffcf78,
    cloudTopHex: 0xffdfd0,
    cloudShadeHex: 0x7b638a,
    cloudRimHex: 0xffc67d,
    oceanDeepHex: 0x0d3866,
    oceanMidHex: 0x2e6e96,
    oceanHorizonHex: 0xf4a87e,
    sunColorHex: 0xffc680,
    sunIntensity: 1.06,
    hemiSkyHex: 0xf2b59a,
    hemiGroundHex: 0x3a3b5c,
    hemiIntensity: 0.46,
    rimColorHex: 0xffb37c,
    rimIntensity: 0.34,
    bounceColorHex: 0xff9b66,
    bounceIntensity: 0.20,
    fogColorHex: 0xdca48f,
    envIntensity: 0.31,
    exposure: 0.84,
    streetLampIntensity: 3.6,
    lampHaloOpacity: 0.22,
    nightMix: 0.24,
    starOpacity: 0.16,
  },
  {
    // 08:30 — Crisp Morning Sunlight
    hour: 8.5,
    skyTopHex: 0x1674dc,
    skyMidHex: 0x4db7f7,
    skyHorizonHex: 0xc2eaff,
    sunGlowHex: 0xfff1be,
    cloudTopHex: 0xffffff,
    cloudShadeHex: 0x90b6d9,
    cloudRimHex: 0xfff8dc,
    oceanDeepHex: 0x0a539e,
    oceanMidHex: 0x148cd8,
    oceanHorizonHex: 0x8fe3ff,
    sunColorHex: 0xfff0cc,
    sunIntensity: 1.32,
    hemiSkyHex: 0x98d2f8,
    hemiGroundHex: 0x384972,
    hemiIntensity: 0.52,
    rimColorHex: 0x5cc8f5,
    rimIntensity: 0.28,
    bounceColorHex: 0xf2b97e,
    bounceIntensity: 0.13,
    fogColorHex: 0xb8e2f8,
    envIntensity: 0.36,
    exposure: 0.86,
    streetLampIntensity: 1.0,
    lampHaloOpacity: 0.10,
    nightMix: 0.0,
    starOpacity: 0.0,
  },
  {
    // 12:30 — High Midday Sun (strictly non-blinding!)
    hour: 12.5,
    skyTopHex: 0x116ad4,
    skyMidHex: 0x46b0f5,
    skyHorizonHex: 0xbce6ff,
    sunGlowHex: 0xfff4c9,
    cloudTopHex: 0xffffff,
    cloudShadeHex: 0x8db2d6,
    cloudRimHex: 0xfff8e2,
    oceanDeepHex: 0x084f9a,
    oceanMidHex: 0x128bd6,
    oceanHorizonHex: 0x8be2ff,
    sunColorHex: 0xfff1d2,
    sunIntensity: 1.36,
    hemiSkyHex: 0x98d4f8,
    hemiGroundHex: 0x394b74,
    hemiIntensity: 0.54,
    rimColorHex: 0x5ac8f5,
    rimIntensity: 0.28,
    bounceColorHex: 0xf0b57a,
    bounceIntensity: 0.12,
    fogColorHex: 0xb8e2f8,
    envIntensity: 0.38,
    exposure: 0.86,
    streetLampIntensity: 0.8,
    lampHaloOpacity: 0.08,
    nightMix: 0.0,
    starOpacity: 0.0,
  },
  {
    // 16:00 — Warm Afternoon
    hour: 16.0,
    skyTopHex: 0x1970cb,
    skyMidHex: 0x5ab0eb,
    skyHorizonHex: 0xdce8e4,
    sunGlowHex: 0xffe4a0,
    cloudTopHex: 0xfff8ee,
    cloudShadeHex: 0x8fa8cc,
    cloudRimHex: 0xffe8b0,
    oceanDeepHex: 0x0a4d92,
    oceanMidHex: 0x1884c8,
    oceanHorizonHex: 0xa6dcf0,
    sunColorHex: 0xffe4b3,
    sunIntensity: 1.28,
    hemiSkyHex: 0xa6d2f0,
    hemiGroundHex: 0x40496c,
    hemiIntensity: 0.51,
    rimColorHex: 0x70c6f2,
    rimIntensity: 0.30,
    bounceColorHex: 0xf4ae6e,
    bounceIntensity: 0.16,
    fogColorHex: 0xc8deea,
    envIntensity: 0.35,
    exposure: 0.85,
    streetLampIntensity: 1.4,
    lampHaloOpacity: 0.12,
    nightMix: 0.04,
    starOpacity: 0.0,
  },
  {
    // 18:10 — Dramatic Golden Hour Sunset
    hour: 18.15,
    skyTopHex: 0x20275e,
    skyMidHex: 0xc85554,
    skyHorizonHex: 0xff9a44,
    sunGlowHex: 0xffbe59,
    cloudTopHex: 0xffcfa6,
    cloudShadeHex: 0x6f436b,
    cloudRimHex: 0xffb85c,
    oceanDeepHex: 0x182552,
    oceanMidHex: 0x5c4770,
    oceanHorizonHex: 0xf59256,
    sunColorHex: 0xff9f54,
    sunIntensity: 1.16,
    hemiSkyHex: 0xee9c78,
    hemiGroundHex: 0x393152,
    hemiIntensity: 0.46,
    rimColorHex: 0xff9c66,
    rimIntensity: 0.36,
    bounceColorHex: 0xff8c48,
    bounceIntensity: 0.22,
    fogColorHex: 0xd88868,
    envIntensity: 0.30,
    exposure: 0.84,
    streetLampIntensity: 4.5,
    lampHaloOpacity: 0.26,
    nightMix: 0.34,
    starOpacity: 0.24,
  },
  {
    // 19:50 — Royal Blue Hour / Twilight
    hour: 19.8,
    skyTopHex: 0x0e1840,
    skyMidHex: 0x2f346b,
    skyHorizonHex: 0x875072,
    sunGlowHex: 0xc97b9e,
    cloudTopHex: 0x6f5a87,
    cloudShadeHex: 0x272a52,
    cloudRimHex: 0xc789b0,
    oceanDeepHex: 0x0a1c42,
    oceanMidHex: 0x1c3768,
    oceanHorizonHex: 0x694e7a,
    sunColorHex: 0x9eb6ff,
    sunIntensity: 0.72,
    hemiSkyHex: 0x5c6db0,
    hemiGroundHex: 0x222645,
    hemiIntensity: 0.38,
    rimColorHex: 0x72b6ff,
    rimIntensity: 0.40,
    bounceColorHex: 0xff9b54,
    bounceIntensity: 0.20,
    fogColorHex: 0x3f3c68,
    envIntensity: 0.26,
    exposure: 0.83,
    streetLampIntensity: 6.8,
    lampHaloOpacity: 0.33,
    nightMix: 0.76,
    starOpacity: 0.72,
  },
  {
    // 21:30 — Starlight Night
    hour: 21.5,
    skyTopHex: 0x060b1f,
    skyMidHex: 0x101e45,
    skyHorizonHex: 0x1f3669,
    sunGlowHex: 0x7cb8ff,
    cloudTopHex: 0x5670a8,
    cloudShadeHex: 0x273866,
    cloudRimHex: 0xb6dcff,
    oceanDeepHex: 0x051530,
    oceanMidHex: 0x0d2b57,
    oceanHorizonHex: 0x264b80,
    sunColorHex: 0x9cc4ff,
    sunIntensity: 0.64,
    hemiSkyHex: 0x3f64a8,
    hemiGroundHex: 0x1c2540,
    hemiIntensity: 0.36,
    rimColorHex: 0x56c8ff,
    rimIntensity: 0.42,
    bounceColorHex: 0xffa852,
    bounceIntensity: 0.18,
    fogColorHex: 0x182b54,
    envIntensity: 0.24,
    exposure: 0.82,
    streetLampIntensity: 7.8,
    lampHaloOpacity: 0.36,
    nightMix: 1.0,
    starOpacity: 1.0,
  },
];

export function normalizeHours(hours: number): number {
  if (!Number.isFinite(hours)) return DEFAULT_DAY_NIGHT_START_HOURS;
  const mod = hours % 24;
  return mod < 0 ? mod + 24 : mod;
}

export function createDayNightState(
  startHours = DEFAULT_DAY_NIGHT_START_HOURS,
  mode: DayNightMode = 'auto',
  cycleDurationSec = DEFAULT_CYCLE_DURATION_SEC
): DayNightState {
  return {
    timeHours: normalizeHours(startHours),
    mode,
    cycleDurationSec: Math.max(20, cycleDurationSec),
  };
}

export function advanceDayNight(state: DayNightState, dtSec: number): void {
  if (dtSec <= 0 || !Number.isFinite(dtSec)) return;
  if (state.mode !== 'auto') {
    const target = DAY_NIGHT_PRESET_HOURS[state.mode];
    let diff = target - state.timeHours;
    if (diff > 12) diff -= 24;
    if (diff < -12) diff += 24;
    // Smoothly glide time of day when user selects a preset (about ~0.8s transition)
    if (Math.abs(diff) < 0.02) {
      state.timeHours = target;
    } else {
      state.timeHours = normalizeHours(state.timeHours + diff * Math.min(1, dtSec * 4.2));
    }
    return;
  }
  const hoursPerSec = 24 / state.cycleDurationSec;
  state.timeHours = normalizeHours(state.timeHours + dtSec * hoursPerSec);
}

export function formatClock12h(hours: number): string {
  const hNorm = normalizeHours(hours);
  const totalMins = Math.floor(hNorm * 60 + 0.0001) % (24 * 60);
  const h24 = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const mStr = mins < 10 ? `0${mins}` : `${mins}`;
  return `${h12}:${mStr} ${suffix}`;
}

export function classifyDayNightPhase(hours: number): { phase: DayNightPhase; label: string } {
  const h = normalizeHours(hours);
  if (h >= 5.2 && h < 7.5) return { phase: 'dawn', label: 'Dawn' };
  if (h >= 7.5 && h < 11.0) return { phase: 'morning', label: 'Morning' };
  if (h >= 11.0 && h < 16.8) return { phase: 'day', label: 'Midday' };
  if (h >= 16.8 && h < 19.2) return { phase: 'sunset', label: 'Golden Hour' };
  if (h >= 19.2 && h < 20.8) return { phase: 'twilight', label: 'Twilight' };
  return { phase: 'night', label: 'Starlight Night' };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function lerpHexColor(hexA: number, hexB: number, t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const rA = (hexA >> 16) & 0xff;
  const gA = (hexA >> 8) & 0xff;
  const bA = hexA & 0xff;
  const rB = (hexB >> 16) & 0xff;
  const gB = (hexB >> 8) & 0xff;
  const bB = hexB & 0xff;
  const r = Math.round(rA + (rB - rA) * c) & 0xff;
  const g = Math.round(gA + (gB - gA) * c) & 0xff;
  const b = Math.round(bA + (bB - bA) * c) & 0xff;
  return (r << 16) | (g << 8) | b;
}

function normalizeVec3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

export function sampleDayNight(timeHours: number, mode: DayNightMode = 'auto'): DayNightSample {
  const h = normalizeHours(timeHours);

  // Locate surrounding keyframes cyclically across [0, 24)
  let kA = KEYFRAMES[KEYFRAMES.length - 1];
  let kB = KEYFRAMES[0];
  let span = 24 - kA.hour + kB.hour;
  let offset = h >= kA.hour ? h - kA.hour : 24 - kA.hour + h;

  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (h >= KEYFRAMES[i].hour && h < KEYFRAMES[i + 1].hour) {
      kA = KEYFRAMES[i];
      kB = KEYFRAMES[i + 1];
      span = kB.hour - kA.hour;
      offset = h - kA.hour;
      break;
    }
  }

  const rawT = span > 0 ? offset / span : 0;
  const t = smoothstep01(rawT);

  // Celestial arc: Sun sweeps across the scenic skyline hemisphere (-Z) so Sunrise, Midday, and Golden Sunset
  // shine right behind the city skyscrapers; Moon sweeps opposite arc so Starlight Night frames a luminous hero moon!
  const sunAngle = ((h - 6.0) / 24.0) * Math.PI * 2;
  const sunElevation = Math.sin(sunAngle);
  const sunHorizontal = Math.cos(sunAngle);
  const sunDir = normalizeVec3(
    sunHorizontal * 0.78,
    sunElevation * 0.64 + 0.10,
    -0.58
  );

  const moonAngle = sunAngle + Math.PI;
  const moonElevation = Math.sin(moonAngle);
  const moonHorizontal = Math.cos(moonAngle);
  const moonDir = normalizeVec3(
    moonHorizontal * 0.72,
    moonElevation * 0.56 + 0.14,
    -0.64
  );

  const sunVisibility = smoothstep01((sunElevation + 0.14) / 0.34);
  const moonVisibility = smoothstep01((moonElevation + 0.10) / 0.34);

  // Key directional light illuminates hero front faces (+Z bias) cleanly while following sun/moon azimuth & elevation
  const useMoon = moonVisibility > sunVisibility;
  const activeBody = useMoon ? moonDir : sunDir;
  const keyLightDir = normalizeVec3(
    activeBody[0],
    Math.max(0.32, Math.abs(activeBody[1]) * 0.88 + 0.18),
    0.34
  );

  const nightMix = lerp(kA.nightMix, kB.nightMix, t);
  const { phase, label } = classifyDayNightPhase(h);

  return {
    timeHours: h,
    timeLabel: formatClock12h(h),
    phase,
    phaseLabel: label,
    mode,
    sunDir,
    moonDir,
    keyLightDir,
    sunVisibility,
    moonVisibility,
    starOpacity: lerp(kA.starOpacity, kB.starOpacity, t),
    nightMix,
    skyTopHex: lerpHexColor(kA.skyTopHex, kB.skyTopHex, t),
    skyMidHex: lerpHexColor(kA.skyMidHex, kB.skyMidHex, t),
    skyHorizonHex: lerpHexColor(kA.skyHorizonHex, kB.skyHorizonHex, t),
    sunGlowHex: lerpHexColor(kA.sunGlowHex, kB.sunGlowHex, t),
    cloudTopHex: lerpHexColor(kA.cloudTopHex, kB.cloudTopHex, t),
    cloudShadeHex: lerpHexColor(kA.cloudShadeHex, kB.cloudShadeHex, t),
    cloudRimHex: lerpHexColor(kA.cloudRimHex, kB.cloudRimHex, t),
    oceanDeepHex: lerpHexColor(kA.oceanDeepHex, kB.oceanDeepHex, t),
    oceanMidHex: lerpHexColor(kA.oceanMidHex, kB.oceanMidHex, t),
    oceanHorizonHex: lerpHexColor(kA.oceanHorizonHex, kB.oceanHorizonHex, t),
    sunColorHex: lerpHexColor(kA.sunColorHex, kB.sunColorHex, t),
    sunIntensity: lerp(kA.sunIntensity, kB.sunIntensity, t),
    hemiSkyHex: lerpHexColor(kA.hemiSkyHex, kB.hemiSkyHex, t),
    hemiGroundHex: lerpHexColor(kA.hemiGroundHex, kB.hemiGroundHex, t),
    hemiIntensity: lerp(kA.hemiIntensity, kB.hemiIntensity, t),
    rimColorHex: lerpHexColor(kA.rimColorHex, kB.rimColorHex, t),
    rimIntensity: lerp(kA.rimIntensity, kB.rimIntensity, t),
    bounceColorHex: lerpHexColor(kA.bounceColorHex, kB.bounceColorHex, t),
    bounceIntensity: lerp(kA.bounceIntensity, kB.bounceIntensity, t),
    fogColorHex: lerpHexColor(kA.fogColorHex, kB.fogColorHex, t),
    envIntensity: lerp(kA.envIntensity, kB.envIntensity, t),
    exposure: lerp(kA.exposure, kB.exposure, t),
    streetLampIntensity: lerp(kA.streetLampIntensity, kB.streetLampIntensity, t),
    lampHaloOpacity: lerp(kA.lampHaloOpacity, kB.lampHaloOpacity, t),
    heroNightEmissiveBoost: 1.0 + nightMix * 0.32,
  };
}
