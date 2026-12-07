import type { CatId } from './types';

export type HeroFormKind = 'kitty' | 'hero' | 'mech' | 'giant';

export type HeroSurfaceClass =
  | 'emissive_core'
  | 'visor_glass'
  | 'glossy_eye'
  | 'glossy_nose'
  | 'ink_accent'
  | 'fur_velvet'
  | 'velvet_cloth'
  | 'chrome_gold'
  | 'chrome_steel'
  | 'pearl_white'
  | 'dark_frame'
  | 'hero_armor'
  | 'mecha_armor';

export type HeroBumpKind = 'none' | 'fur' | 'hex_armor' | 'mecha_panel';

export interface HeroPalette {
  primaryHex: number;
  accentHex: number;
  energyHex: number;
  thrusterHex: number;
  sheenHex: number;
  trimGoldHex: number;
}

export interface HeroPbrRecipe {
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
  sheenRoughness: number;
  sheenColorHex: number;
  envMapIntensity: number;
  bumpKind: HeroBumpKind;
  bumpScale: number;
  saturationScale: number;
  lightnessScale: number;
  isUnlitGlow: boolean;
  hdrMultiplier: number;
  visorTintMix: number;
}

export interface HeroOutlineProfile {
  outlineThickness: number;
  addPanelEdges: boolean;
  panelEdgeAngle: number;
  panelEdgeOpacity: number;
}

export interface OverhaulAnimState {
  reactorSpinRad: number;
  outerRingSpinRad: number;
  plumeLengthScale: number;
  plumeRadiusScale: number;
  wingEnergyOpacity: number;
  haloPulseScale: number;
}

export const HERO_PALETTES: Record<CatId | 'giant', HeroPalette> = {
  red: {
    primaryHex: 0xef2b3d,
    accentHex: 0xffc63a,
    energyHex: 0xff9a2e,
    thrusterHex: 0xffb84d,
    sheenHex: 0xffd2a8,
    trimGoldHex: 0xffd24c,
  },
  blue: {
    primaryHex: 0x1978ff,
    accentHex: 0x56e4ff,
    energyHex: 0x3ce6ff,
    thrusterHex: 0x5ceeff,
    sheenHex: 0xbfeaff,
    trimGoldHex: 0xdceeff,
  },
  yellow: {
    primaryHex: 0xffbf1a,
    accentHex: 0xfff07a,
    energyHex: 0xffe44d,
    thrusterHex: 0xfff078,
    sheenHex: 0xfff4bd,
    trimGoldHex: 0xffe066,
  },
  pink: {
    primaryHex: 0xf43fa0,
    accentHex: 0xff9ae0,
    energyHex: 0xff62d4,
    thrusterHex: 0xff8ce6,
    sheenHex: 0xffcef2,
    trimGoldHex: 0xffe4f7,
  },
  green: {
    primaryHex: 0x1fc45a,
    accentHex: 0x7eff9e,
    energyHex: 0x3ef586,
    thrusterHex: 0x78ffae,
    sheenHex: 0xc2ffd8,
    trimGoldHex: 0xf5d66b,
  },
  giant: {
    primaryHex: 0xe6293d,
    accentHex: 0x4ae8ff,
    energyHex: 0x42e8ff,
    thrusterHex: 0x5cecff,
    sheenHex: 0xffe9a8,
    trimGoldHex: 0xffcf40,
  },
};

export function classifyHeroSurface(
  form: HeroFormKind,
  meshName: string,
  matName: string,
  isEmissive: boolean
): HeroSurfaceClass {
  const m = meshName || '';
  const mt = matName || '';

  // 1. Kitty anatomical accents first (eyes, nose, ink lashes/mouth/whiskers)
  if (form === 'kitty') {
    if (m.startsWith('Eye_') || mt.endsWith('_Eye')) return 'glossy_eye';
    if (m === 'Nose' || mt.endsWith('_Nose')) return 'glossy_nose';
    if (m.includes('Lash') || m === 'Mouth' || m === 'Whiskers' || mt.endsWith('_Ink')) {
      return 'ink_accent';
    }
  }

  // 2. Glowing visors & cockpit glass (distinct from flat solid emissive cores so they gleam with metallic clearcoat + HDR)
  if (
    m.includes('Visor') ||
    m.includes('Cockpit') ||
    mt.includes('Visor') ||
    m.includes('LionEye')
  ) {
    return 'visor_glass';
  }

  // 3. Emissive power cores, weapons, gems, vents, thrusters
  if (isEmissive || m.startsWith('Glow_') || mt.includes('Glow') || mt.endsWith('_Gem')) {
    return 'emissive_core';
  }

  // 4. Plush fabric capes, scarves, ribbons
  if (
    mt.includes('Cloth') ||
    m.includes('Cape') ||
    m.includes('Scarf') ||
    m.includes('Ribbon')
  ) {
    return 'velvet_cloth';
  }

  // 5. Royal gold trim, collars, lion mane crowns & V-crests
  if (
    mt.includes('Gold') ||
    m === 'Collar' ||
    m.includes('PawTag') ||
    m.includes('CollarTag') ||
    m.includes('LionCrown') ||
    m.includes('LionMane') ||
    m.includes('HeadVCrest') ||
    m.includes('BeltTrim') ||
    mt.endsWith('_Collar') ||
    mt.endsWith('_Metal')
  ) {
    return 'chrome_gold';
  }

  // 6. Machined steel/titanium joints, pistons, thrusters, claws, knuckles, fangs, weapons hardware
  if (
    m.startsWith('Metal_') ||
    mt.includes('Steel') ||
    mt.includes('MetalTrim') ||
    m.includes('ThrusterNozzle') ||
    m.includes('Piston') ||
    m.includes('Knuckle') ||
    m.includes('Fang') ||
    m.includes('ChestCoreBezel')
  ) {
    return 'chrome_steel';
  }

  // 7. Dark mechanical inner frames & tactical undersuits
  if (
    mt.includes('Undersuit') ||
    mt.endsWith('_Dark') ||
    mt === 'Titan_Dark' ||
    m === 'Abs' ||
    m === 'Neck' ||
    m === 'CockpitFrame' ||
    m.startsWith('UpperArm_') ||
    m.startsWith('Thigh_')
  ) {
    return 'dark_frame';
  }

  // 8. Pearl-white ceramic armor plates
  if (mt.endsWith('_White') || mt === 'Titan_White' || mt.endsWith('ArmorSecondary')) {
    return 'pearl_white';
  }

  // 9. Form-default primary body surface
  if (form === 'kitty') return 'fur_velvet';
  if (form === 'hero') return 'hero_armor';
  return 'mecha_armor';
}

export function getHeroPbrRecipe(
  form: HeroFormKind,
  surfaceClass: HeroSurfaceClass,
  catId: CatId | 'giant'
): HeroPbrRecipe {
  const pal = HERO_PALETTES[catId];

  switch (surfaceClass) {
    case 'emissive_core':
      return {
        metalness: 0.0,
        roughness: 0.2,
        clearcoat: 0.0,
        clearcoatRoughness: 0.2,
        sheen: 0.0,
        sheenRoughness: 0.5,
        sheenColorHex: pal.energyHex,
        envMapIntensity: 0.5,
        bumpKind: 'none',
        bumpScale: 0,
        saturationScale: 1.05,
        lightnessScale: 1.0,
        isUnlitGlow: true,
        hdrMultiplier: form === 'giant' ? 1.48 : form === 'mech' ? 1.44 : 1.38,
        visorTintMix: 0,
      };

    case 'visor_glass':
      return {
        metalness: 0.24,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        sheen: 0.0,
        sheenRoughness: 0.4,
        sheenColorHex: pal.accentHex,
        envMapIntensity: 0.72,
        bumpKind: 'none',
        bumpScale: 0,
        saturationScale: 1.32,
        lightnessScale: 0.85,
        isUnlitGlow: false,
        hdrMultiplier: form === 'giant' ? 1.52 : 1.42,
        visorTintMix: 0.92,
      };

    case 'glossy_eye':
      return {
        metalness: 0.04,
        roughness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        sheen: 0.0,
        sheenRoughness: 0.4,
        sheenColorHex: 0xffffff,
        envMapIntensity: 1.35,
        bumpKind: 'none',
        bumpScale: 0,
        saturationScale: 1.14,
        lightnessScale: 1.06,
        isUnlitGlow: false,
        hdrMultiplier: 0.36,
        visorTintMix: 0,
      };

    case 'glossy_nose':
      return {
        metalness: 0.05,
        roughness: 0.14,
        clearcoat: 0.92,
        clearcoatRoughness: 0.08,
        sheen: 0.0,
        sheenRoughness: 0.5,
        sheenColorHex: 0xffffff,
        envMapIntensity: 1.15,
        bumpKind: 'none',
        bumpScale: 0,
        saturationScale: 1.08,
        lightnessScale: 1.02,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'ink_accent':
      return {
        metalness: 0.0,
        roughness: 0.92,
        clearcoat: 0.0,
        clearcoatRoughness: 0.8,
        sheen: 0.0,
        sheenRoughness: 0.9,
        sheenColorHex: 0x161826,
        envMapIntensity: 0.15,
        bumpKind: 'none',
        bumpScale: 0,
        saturationScale: 1.0,
        lightnessScale: 0.92,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'fur_velvet':
      return {
        metalness: 0.0,
        roughness: 0.80,
        clearcoat: 0.0,
        clearcoatRoughness: 0.6,
        sheen: 1.0,
        sheenRoughness: 0.44,
        sheenColorHex: pal.sheenHex,
        envMapIntensity: 0.66,
        bumpKind: 'fur',
        bumpScale: 0.018,
        saturationScale: 1.22,
        lightnessScale: 1.03,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'velvet_cloth':
      return {
        metalness: 0.02,
        roughness: 0.74,
        clearcoat: 0.0,
        clearcoatRoughness: 0.5,
        sheen: 0.88,
        sheenRoughness: 0.52,
        sheenColorHex: pal.sheenHex,
        envMapIntensity: 0.68,
        bumpKind: 'fur',
        bumpScale: 0.012,
        saturationScale: 1.16,
        lightnessScale: 1.04,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'chrome_gold':
      return {
        metalness: 0.90,
        roughness: 0.17,
        clearcoat: 0.72,
        clearcoatRoughness: 0.10,
        sheen: 0.0,
        sheenRoughness: 0.4,
        sheenColorHex: pal.trimGoldHex,
        envMapIntensity: 1.55,
        bumpKind: form === 'kitty' ? 'none' : 'mecha_panel',
        bumpScale: form === 'kitty' ? 0 : 0.016,
        saturationScale: 1.12,
        lightnessScale: 1.06,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'chrome_steel':
      return {
        metalness: 0.88,
        roughness: 0.21,
        clearcoat: 0.48,
        clearcoatRoughness: 0.14,
        sheen: 0.0,
        sheenRoughness: 0.4,
        sheenColorHex: 0xdce8ff,
        envMapIntensity: 1.48,
        bumpKind: 'mecha_panel',
        bumpScale: 0.020,
        saturationScale: 1.0,
        lightnessScale: 1.08,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'dark_frame':
      return {
        metalness: form === 'hero' ? 0.14 : 0.44,
        roughness: form === 'hero' ? 0.66 : 0.42,
        clearcoat: form === 'hero' ? 0.10 : 0.22,
        clearcoatRoughness: 0.35,
        sheen: form === 'hero' ? 0.38 : 0.0,
        sheenRoughness: 0.62,
        sheenColorHex: pal.sheenHex,
        envMapIntensity: form === 'hero' ? 0.75 : 1.05,
        bumpKind: form === 'hero' ? 'hex_armor' : 'mecha_panel',
        bumpScale: form === 'hero' ? 0.024 : 0.022,
        saturationScale: 1.06,
        lightnessScale: 1.08,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'pearl_white':
      return {
        metalness: form === 'giant' ? 0.22 : 0.16,
        roughness: 0.22,
        clearcoat: 0.92,
        clearcoatRoughness: 0.12,
        sheen: 0.12,
        sheenRoughness: 0.45,
        sheenColorHex: 0xe8f6ff,
        envMapIntensity: 1.24,
        bumpKind: form === 'hero' ? 'hex_armor' : 'mecha_panel',
        bumpScale: 0.015,
        saturationScale: 1.02,
        lightnessScale: 1.02,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'hero_armor':
      return {
        metalness: 0.30,
        roughness: 0.24,
        clearcoat: 0.96,
        clearcoatRoughness: 0.10,
        sheen: 0.16,
        sheenRoughness: 0.40,
        sheenColorHex: pal.sheenHex,
        envMapIntensity: 0.98,
        bumpKind: 'hex_armor',
        bumpScale: 0.020,
        saturationScale: 1.22,
        lightnessScale: 0.96,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'mecha_armor':
    default:
      return {
        metalness: form === 'giant' ? 0.36 : 0.34,
        roughness: form === 'giant' ? 0.22 : 0.24,
        clearcoat: form === 'giant' ? 1.0 : 0.96,
        clearcoatRoughness: form === 'giant' ? 0.08 : 0.10,
        sheen: 0.08,
        sheenRoughness: 0.4,
        sheenColorHex: pal.accentHex,
        envMapIntensity: form === 'giant' ? 1.05 : 1.02,
        bumpKind: 'mecha_panel',
        bumpScale: form === 'giant' ? 0.022 : 0.020,
        saturationScale: 1.22,
        lightnessScale: 0.96,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };
  }
}

export function getHeroOutlineProfile(form: HeroFormKind): HeroOutlineProfile {
  switch (form) {
    case 'kitty':
      return {
        outlineThickness: 0.0032,
        addPanelEdges: false,
        panelEdgeAngle: 48,
        panelEdgeOpacity: 0,
      };
    case 'hero':
      return {
        outlineThickness: 0.0058,
        addPanelEdges: false,
        panelEdgeAngle: 48,
        panelEdgeOpacity: 0,
      };
    case 'mech':
      return {
        outlineThickness: 0.010,
        addPanelEdges: false,
        panelEdgeAngle: 48,
        panelEdgeOpacity: 0,
      };
    case 'giant':
      return {
        outlineThickness: 0.018,
        addPanelEdges: false,
        panelEdgeAngle: 48,
        panelEdgeOpacity: 0,
      };
  }
}

export function computeOverhaulPulse(
  t: number,
  moveAmt: number,
  morphSurge: number,
  phaseOffset = 0
): OverhaulAnimState {
  const clampedMove = Math.max(0, Math.min(1, moveAmt));
  const clampedSurge = Math.max(0, Math.min(1, morphSurge));
  const shimmer = Math.sin(t * 14.0 + phaseOffset) * 0.12 + Math.cos(t * 23.0 + phaseOffset) * 0.06;
  const breath = Math.sin(t * 4.4 + phaseOffset);

  return {
    reactorSpinRad: t * (1.35 + clampedMove * 0.9 + clampedSurge * 2.5) + phaseOffset,
    outerRingSpinRad: -t * (0.78 + clampedMove * 0.45) + phaseOffset * 0.5,
    plumeLengthScale: Math.max(0.45, 0.78 + clampedMove * 0.62 + clampedSurge * 0.55 + shimmer),
    plumeRadiusScale: Math.max(0.7, 0.92 + clampedMove * 0.22 + breath * 0.08),
    wingEnergyOpacity: Math.min(0.88, 0.48 + clampedMove * 0.18 + clampedSurge * 0.24 + breath * 0.08),
    haloPulseScale: 1.0 + breath * 0.055 + clampedSurge * 0.18,
  };
}
