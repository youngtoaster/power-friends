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
  deepHex: number;
  accentHex: number;
  energyHex: number;
  thrusterHex: number;
  sheenHex: number;
  trimGoldHex: number;
  rimHex: number;
}

export interface HeroPbrRecipe {
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
  sheenRoughness: number;
  sheenColorHex: number;
  anisotropy: number;
  iridescence: number;
  iridescenceIOR: number;
  envMapIntensity: number;
  bumpKind: HeroBumpKind;
  bumpScale: number;
  normalScale: number;
  useRoughnessMap: boolean;
  rimStrength: number;
  rimColorHex: number;
  subsurfaceWarmth: number;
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

export interface KittyAccessorySpec {
  catId: CatId;
  style: 'leader_cape' | 'hydro_bandana' | 'bolt_wings' | 'star_tiara' | 'terra_mantle';
  clothHex: number;
  trimHex: number;
  cheekBlushHex: number;
  hasBellCharm: boolean;
}

export interface HeroUpgradeSpec {
  catId: CatId;
  weaponStyle: 'flame_sword' | 'hydro_staff' | 'bolt_claws' | 'star_bow' | 'terra_gauntlets';
  pauldronFinCount: number;
  hasHoloWingFins: boolean;
  hasHeelJets: boolean;
}

export interface ZordUpgradeSpec {
  catId: CatId;
  archetype: 'solar_lion' | 'hydro_panther' | 'bolt_cheetah' | 'sky_falcon' | 'fortress_rhino';
  wingBladeCount: number;
  hasDorsalSpoiler: boolean;
  hasPlasmaClaws: boolean;
}

export interface MegaZordUpgradeSpec {
  solarManeSpearCount: number;
  wingFeatherLayers: number;
  dorsalThrusterCount: number;
  hasCalfThrusters: boolean;
  hasAegisShield: boolean;
  hasCrownVCrest: boolean;
}

export interface OverhaulAnimState {
  reactorSpinRad: number;
  outerRingSpinRad: number;
  turbineSpinRad: number;
  plumeLengthScale: number;
  plumeRadiusScale: number;
  wingEnergyOpacity: number;
  shieldPulseOpacity: number;
  haloPulseScale: number;
}

export const HERO_PALETTES: Record<CatId | 'giant', HeroPalette> = {
  red: {
    primaryHex: 0xe62035,
    deepHex: 0x8f0d1e,
    accentHex: 0xffcc42,
    energyHex: 0xff8e24,
    thrusterHex: 0xffb342,
    sheenHex: 0xffd7b0,
    trimGoldHex: 0xffd048,
    rimHex: 0xffc268,
  },
  blue: {
    primaryHex: 0x126df2,
    deepHex: 0x093b94,
    accentHex: 0x4ae8ff,
    energyHex: 0x2cdfff,
    thrusterHex: 0x52ecff,
    sheenHex: 0xc2eeff,
    trimGoldHex: 0xdceeff,
    rimHex: 0x6ce6ff,
  },
  yellow: {
    primaryHex: 0xf5b30e,
    deepHex: 0xa66904,
    accentHex: 0xfff380,
    energyHex: 0xffe042,
    thrusterHex: 0xffef70,
    sheenHex: 0xfff6c4,
    trimGoldHex: 0xffe060,
    rimHex: 0xfff084,
  },
  pink: {
    primaryHex: 0xeb2e95,
    deepHex: 0x91105a,
    accentHex: 0xff9ee4,
    energyHex: 0xff5cd0,
    thrusterHex: 0xff88e4,
    sheenHex: 0xffd4f4,
    trimGoldHex: 0xffe6f7,
    rimHex: 0xffa6eb,
  },
  green: {
    primaryHex: 0x16b54f,
    deepHex: 0x0b662c,
    accentHex: 0x76ff9e,
    energyHex: 0x32f080,
    thrusterHex: 0x6effa8,
    sheenHex: 0xc6ffda,
    trimGoldHex: 0xf2d364,
    rimHex: 0x82ffad,
  },
  giant: {
    primaryHex: 0xdc1e34,
    deepHex: 0x7c0b1b,
    accentHex: 0x42eaff,
    energyHex: 0x36e6ff,
    thrusterHex: 0x54ecff,
    sheenHex: 0xffebb0,
    trimGoldHex: 0xffce3c,
    rimHex: 0xffe084,
  },
};

export const KITTY_ACCESSORY_SPECS: Record<CatId, KittyAccessorySpec> = {
  red: {
    catId: 'red',
    style: 'leader_cape',
    clothHex: 0xc8162c,
    trimHex: 0xffd048,
    cheekBlushHex: 0xff8c82,
    hasBellCharm: false,
  },
  blue: {
    catId: 'blue',
    style: 'hydro_bandana',
    clothHex: 0x0e5bd4,
    trimHex: 0x52ebff,
    cheekBlushHex: 0xff9cb4,
    hasBellCharm: false,
  },
  yellow: {
    catId: 'yellow',
    style: 'bolt_wings',
    clothHex: 0xe69808,
    trimHex: 0xfff278,
    cheekBlushHex: 0xff947a,
    hasBellCharm: true,
  },
  pink: {
    catId: 'pink',
    style: 'star_tiara',
    clothHex: 0xeb2e95,
    trimHex: 0xffe4f7,
    cheekBlushHex: 0xff80c0,
    hasBellCharm: false,
  },
  green: {
    catId: 'green',
    style: 'terra_mantle',
    clothHex: 0x109440,
    trimHex: 0xf2d364,
    cheekBlushHex: 0xff9a8a,
    hasBellCharm: false,
  },
};

export const HERO_UPGRADE_SPECS: Record<CatId, HeroUpgradeSpec> = {
  red: {
    catId: 'red',
    weaponStyle: 'flame_sword',
    pauldronFinCount: 2,
    hasHoloWingFins: true,
    hasHeelJets: false,
  },
  blue: {
    catId: 'blue',
    weaponStyle: 'hydro_staff',
    pauldronFinCount: 2,
    hasHoloWingFins: true,
    hasHeelJets: false,
  },
  yellow: {
    catId: 'yellow',
    weaponStyle: 'bolt_claws',
    pauldronFinCount: 2,
    hasHoloWingFins: true,
    hasHeelJets: true,
  },
  pink: {
    catId: 'pink',
    weaponStyle: 'star_bow',
    pauldronFinCount: 2,
    hasHoloWingFins: true,
    hasHeelJets: false,
  },
  green: {
    catId: 'green',
    weaponStyle: 'terra_gauntlets',
    pauldronFinCount: 2,
    hasHoloWingFins: true,
    hasHeelJets: false,
  },
};

export const ZORD_UPGRADE_SPECS: Record<CatId, ZordUpgradeSpec> = {
  red: {
    catId: 'red',
    archetype: 'solar_lion',
    wingBladeCount: 2,
    hasDorsalSpoiler: true,
    hasPlasmaClaws: true,
  },
  blue: {
    catId: 'blue',
    archetype: 'hydro_panther',
    wingBladeCount: 2,
    hasDorsalSpoiler: true,
    hasPlasmaClaws: true,
  },
  yellow: {
    catId: 'yellow',
    archetype: 'bolt_cheetah',
    wingBladeCount: 2,
    hasDorsalSpoiler: true,
    hasPlasmaClaws: true,
  },
  pink: {
    catId: 'pink',
    archetype: 'sky_falcon',
    wingBladeCount: 5,
    hasDorsalSpoiler: true,
    hasPlasmaClaws: true,
  },
  green: {
    catId: 'green',
    archetype: 'fortress_rhino',
    wingBladeCount: 2,
    hasDorsalSpoiler: true,
    hasPlasmaClaws: true,
  },
};

export const MEGA_ZORD_UPGRADE_SPEC: MegaZordUpgradeSpec = {
  solarManeSpearCount: 12,
  wingFeatherLayers: 5,
  dorsalThrusterCount: 4,
  hasCalfThrusters: true,
  hasAegisShield: true,
  hasCrownVCrest: true,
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

  // 2. Glowing visors & cockpit glass (distinct from flat solid emissive cores so they gleam with metallic clearcoat + iridescence)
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
    m.includes('Ribbon') ||
    m.includes('EarBow')
  ) {
    return 'velvet_cloth';
  }

  // 5. Royal gold trim, collars, lion mane crowns & V-crests
  if (
    mt.includes('Gold') ||
    m === 'Collar' ||
    m.includes('PawTag') ||
    m.includes('CollarTag') ||
    m.includes('Metal_Bell') ||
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
        roughness: 0.18,
        clearcoat: 0.0,
        clearcoatRoughness: 0.2,
        sheen: 0.0,
        sheenRoughness: 0.5,
        sheenColorHex: pal.energyHex,
        anisotropy: 0,
        iridescence: 0,
        iridescenceIOR: 1.3,
        envMapIntensity: 0.5,
        bumpKind: 'none',
        bumpScale: 0,
        normalScale: 0,
        useRoughnessMap: false,
        rimStrength: 0,
        rimColorHex: pal.energyHex,
        subsurfaceWarmth: 0,
        saturationScale: 1.08,
        lightnessScale: 1.0,
        isUnlitGlow: true,
        hdrMultiplier: form === 'giant' ? 1.22 : form === 'mech' ? 1.18 : 1.14,
        visorTintMix: 0,
      };

    case 'visor_glass':
      return {
        metalness: 0.28,
        roughness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        sheen: 0.0,
        sheenRoughness: 0.4,
        sheenColorHex: pal.accentHex,
        anisotropy: 0,
        iridescence: 0.88,
        iridescenceIOR: 1.52,
        envMapIntensity: 0.85,
        bumpKind: 'none',
        bumpScale: 0,
        normalScale: 0,
        useRoughnessMap: false,
        rimStrength: 0.28,
        rimColorHex: pal.accentHex,
        subsurfaceWarmth: 0,
        saturationScale: 1.34,
        lightnessScale: 0.86,
        isUnlitGlow: false,
        hdrMultiplier: form === 'giant' ? 1.20 : 1.14,
        visorTintMix: 0.94,
      };

    case 'glossy_eye':
      return {
        metalness: 0.05,
        roughness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        sheen: 0.0,
        sheenRoughness: 0.4,
        sheenColorHex: 0xffffff,
        anisotropy: 0,
        iridescence: 0.22,
        iridescenceIOR: 1.38,
        envMapIntensity: 1.48,
        bumpKind: 'none',
        bumpScale: 0,
        normalScale: 0,
        useRoughnessMap: false,
        rimStrength: 0.12,
        rimColorHex: 0xffffff,
        subsurfaceWarmth: 0,
        saturationScale: 1.18,
        lightnessScale: 1.06,
        isUnlitGlow: false,
        hdrMultiplier: 0.44,
        visorTintMix: 0,
      };

    case 'glossy_nose':
      return {
        metalness: 0.04,
        roughness: 0.12,
        clearcoat: 0.96,
        clearcoatRoughness: 0.06,
        sheen: 0.0,
        sheenRoughness: 0.5,
        sheenColorHex: 0xffffff,
        anisotropy: 0,
        iridescence: 0,
        iridescenceIOR: 1.3,
        envMapIntensity: 1.20,
        bumpKind: 'none',
        bumpScale: 0,
        normalScale: 0,
        useRoughnessMap: false,
        rimStrength: 0.14,
        rimColorHex: 0xffe6e6,
        subsurfaceWarmth: 0.12,
        saturationScale: 1.12,
        lightnessScale: 1.04,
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
        anisotropy: 0,
        iridescence: 0,
        iridescenceIOR: 1.3,
        envMapIntensity: 0.15,
        bumpKind: 'none',
        bumpScale: 0,
        normalScale: 0,
        useRoughnessMap: false,
        rimStrength: 0,
        rimColorHex: 0x161826,
        subsurfaceWarmth: 0,
        saturationScale: 1.0,
        lightnessScale: 0.92,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'fur_velvet':
      return {
        metalness: 0.0,
        roughness: 0.84,
        clearcoat: 0.0,
        clearcoatRoughness: 0.65,
        sheen: 1.0,
        sheenRoughness: 0.36,
        sheenColorHex: pal.sheenHex,
        anisotropy: 0,
        iridescence: 0,
        iridescenceIOR: 1.3,
        envMapIntensity: 0.64,
        bumpKind: 'fur',
        bumpScale: 0.022,
        normalScale: 0.42,
        useRoughnessMap: true,
        rimStrength: 0.36,
        rimColorHex: pal.sheenHex,
        subsurfaceWarmth: 0.24,
        saturationScale: 1.24,
        lightnessScale: 1.04,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'velvet_cloth':
      return {
        metalness: 0.02,
        roughness: 0.78,
        clearcoat: 0.0,
        clearcoatRoughness: 0.55,
        sheen: 0.94,
        sheenRoughness: 0.44,
        sheenColorHex: pal.sheenHex,
        anisotropy: 0,
        iridescence: 0,
        iridescenceIOR: 1.3,
        envMapIntensity: 0.66,
        bumpKind: 'fur',
        bumpScale: 0.014,
        normalScale: 0.28,
        useRoughnessMap: true,
        rimStrength: 0.26,
        rimColorHex: pal.rimHex,
        subsurfaceWarmth: 0.14,
        saturationScale: 1.20,
        lightnessScale: 1.04,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'chrome_gold':
      return {
        metalness: 0.94,
        roughness: 0.15,
        clearcoat: 0.82,
        clearcoatRoughness: 0.08,
        sheen: 0.0,
        sheenRoughness: 0.4,
        sheenColorHex: pal.trimGoldHex,
        anisotropy: 0.65,
        iridescence: 0.14,
        iridescenceIOR: 1.45,
        envMapIntensity: 1.65,
        bumpKind: form === 'kitty' ? 'none' : 'mecha_panel',
        bumpScale: form === 'kitty' ? 0 : 0.018,
        normalScale: form === 'kitty' ? 0 : 0.34,
        useRoughnessMap: false,
        rimStrength: 0.24,
        rimColorHex: 0xfff0b0,
        subsurfaceWarmth: 0,
        saturationScale: 1.16,
        lightnessScale: 1.06,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'chrome_steel':
      return {
        metalness: 0.92,
        roughness: 0.19,
        clearcoat: 0.54,
        clearcoatRoughness: 0.12,
        sheen: 0.0,
        sheenRoughness: 0.4,
        sheenColorHex: 0xdce8ff,
        anisotropy: 0.72,
        iridescence: 0.10,
        iridescenceIOR: 1.4,
        envMapIntensity: 1.56,
        bumpKind: 'mecha_panel',
        bumpScale: 0.022,
        normalScale: 0.40,
        useRoughnessMap: false,
        rimStrength: 0.22,
        rimColorHex: 0xd8ecff,
        subsurfaceWarmth: 0,
        saturationScale: 1.0,
        lightnessScale: 1.08,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'dark_frame':
      return {
        metalness: form === 'hero' ? 0.16 : 0.48,
        roughness: form === 'hero' ? 0.68 : 0.54,
        clearcoat: form === 'hero' ? 0.08 : 0.18,
        clearcoatRoughness: 0.38,
        sheen: form === 'hero' ? 0.42 : 0.0,
        sheenRoughness: 0.58,
        sheenColorHex: pal.sheenHex,
        anisotropy: form === 'hero' ? 0 : 0.32,
        iridescence: 0,
        iridescenceIOR: 1.3,
        envMapIntensity: form === 'hero' ? 0.76 : 1.02,
        bumpKind: form === 'hero' ? 'hex_armor' : 'mecha_panel',
        bumpScale: form === 'hero' ? 0.026 : 0.024,
        normalScale: form === 'hero' ? 0.55 : 0.48,
        useRoughnessMap: true,
        rimStrength: 0.16,
        rimColorHex: pal.rimHex,
        subsurfaceWarmth: 0,
        saturationScale: 1.06,
        lightnessScale: 1.06,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'pearl_white':
      return {
        metalness: form === 'giant' ? 0.26 : 0.20,
        roughness: 0.20,
        clearcoat: 0.96,
        clearcoatRoughness: 0.10,
        sheen: 0.14,
        sheenRoughness: 0.42,
        sheenColorHex: 0xe8f6ff,
        anisotropy: 0.18,
        iridescence: 0.26,
        iridescenceIOR: 1.38,
        envMapIntensity: 1.28,
        bumpKind: form === 'hero' ? 'hex_armor' : 'mecha_panel',
        bumpScale: 0.018,
        normalScale: 0.46,
        useRoughnessMap: true,
        rimStrength: 0.22,
        rimColorHex: 0xdcf4ff,
        subsurfaceWarmth: 0,
        saturationScale: 1.02,
        lightnessScale: 1.0,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'hero_armor':
      return {
        metalness: 0.36,
        roughness: 0.22,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        sheen: 0.18,
        sheenRoughness: 0.38,
        sheenColorHex: pal.sheenHex,
        anisotropy: 0.34,
        iridescence: 0.28,
        iridescenceIOR: 1.42,
        envMapIntensity: 1.10,
        bumpKind: 'hex_armor',
        bumpScale: 0.024,
        normalScale: 0.62,
        useRoughnessMap: true,
        rimStrength: 0.34,
        rimColorHex: pal.rimHex,
        subsurfaceWarmth: 0,
        saturationScale: 1.24,
        lightnessScale: 0.96,
        isUnlitGlow: false,
        hdrMultiplier: 0,
        visorTintMix: 0,
      };

    case 'mecha_armor':
    default:
      return {
        metalness: form === 'giant' ? 0.44 : 0.40,
        roughness: form === 'giant' ? 0.18 : 0.20,
        clearcoat: 1.0,
        clearcoatRoughness: form === 'giant' ? 0.06 : 0.08,
        sheen: 0.08,
        sheenRoughness: 0.38,
        sheenColorHex: pal.accentHex,
        anisotropy: form === 'giant' ? 0.48 : 0.42,
        iridescence: form === 'giant' ? 0.24 : 0.20,
        iridescenceIOR: 1.44,
        envMapIntensity: form === 'giant' ? 1.18 : 1.12,
        bumpKind: 'mecha_panel',
        bumpScale: form === 'giant' ? 0.026 : 0.024,
        normalScale: form === 'giant' ? 0.72 : 0.65,
        useRoughnessMap: true,
        rimStrength: form === 'giant' ? 0.36 : 0.32,
        rimColorHex: pal.rimHex,
        subsurfaceWarmth: 0,
        saturationScale: 1.24,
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
        outlineThickness: 0.0028,
        addPanelEdges: false,
        panelEdgeAngle: 48,
        panelEdgeOpacity: 0,
      };
    case 'hero':
      return {
        outlineThickness: 0.0052,
        addPanelEdges: false,
        panelEdgeAngle: 48,
        panelEdgeOpacity: 0,
      };
    case 'mech':
      return {
        outlineThickness: 0.0092,
        addPanelEdges: false,
        panelEdgeAngle: 48,
        panelEdgeOpacity: 0,
      };
    case 'giant':
      return {
        outlineThickness: 0.0165,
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
    reactorSpinRad: t * (1.45 + clampedMove * 0.95 + clampedSurge * 2.6) + phaseOffset,
    outerRingSpinRad: -t * (0.84 + clampedMove * 0.50) + phaseOffset * 0.5,
    turbineSpinRad: t * (7.5 + clampedMove * 11.0 + clampedSurge * 12.0) + phaseOffset,
    plumeLengthScale: Math.max(0.45, 0.80 + clampedMove * 0.65 + clampedSurge * 0.55 + shimmer),
    plumeRadiusScale: Math.max(0.7, 0.92 + clampedMove * 0.24 + breath * 0.08),
    wingEnergyOpacity: Math.min(0.88, 0.52 + clampedMove * 0.18 + clampedSurge * 0.22 + breath * 0.07),
    shieldPulseOpacity: Math.min(0.72, 0.36 + clampedMove * 0.14 + clampedSurge * 0.20 + breath * 0.06),
    haloPulseScale: 1.0 + breath * 0.055 + clampedSurge * 0.18,
  };
}
