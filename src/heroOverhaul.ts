import * as THREE from 'three';
import type { CatId } from './types';
import {
  HERO_PALETTES,
  HERO_UPGRADE_SPECS,
  KITTY_ACCESSORY_SPECS,
  MEGA_ZORD_UPGRADE_SPEC,
  ZORD_UPGRADE_SPECS,
  classifyHeroSurface,
  computeOverhaulPulse,
  getHeroPbrRecipe,
  type HeroFormKind,
} from './heroOverhaulLogic';
import {
  applyHeroPhysicalRimShader,
  getArmorEmissiveSeamTexture,
  getHeroPbrMapsForBumpKind,
  getHexShieldTexture,
  getPlasmaPlumeTexture,
  getSleekArmorAlbedoTexture,
  getWingEnergyTexture,
} from './heroTextures';

type OverhaulAnimKind =
  | 'reactor_inner'
  | 'reactor_outer'
  | 'turbine_y'
  | 'turbine_z'
  | 'plume_z'
  | 'plume_y'
  | 'wing_energy'
  | 'shield_energy'
  | 'halo';

interface OverhaulAnimRef {
  kind: OverhaulAnimKind;
  obj: THREE.Object3D;
  mat?: THREE.MeshBasicMaterial;
  baseScale: THREE.Vector3;
}

const animRefsCache = new WeakMap<THREE.Object3D, OverhaulAnimRef[]>();
const defaultSunUniform = { value: new THREE.Vector3(44, 52, 18).normalize() };

function resolveTitanArmorHex(matName: string, catId: CatId | 'giant'): { base: number; accent: number } {
  const m = matName || '';
  if (m.includes('Red') || (catId === 'red' && !m.includes('White') && !m.includes('Secondary'))) {
    return { base: 0xd6182c, accent: 0xffd24a };
  }
  if (m.includes('Blue') || (catId === 'blue' && !m.includes('White') && !m.includes('Secondary'))) {
    return { base: 0x0e62e8, accent: 0x4ee8ff };
  }
  if (m.includes('Yellow') || (catId === 'yellow' && !m.includes('White') && !m.includes('Secondary'))) {
    return { base: 0xeaa60a, accent: 0xfff380 };
  }
  if (m.includes('Pink') || (catId === 'pink' && !m.includes('White') && !m.includes('Secondary'))) {
    return { base: 0xde2288, accent: 0xffa6e8 };
  }
  if (m.includes('Green') || (catId === 'green' && !m.includes('White') && !m.includes('Secondary'))) {
    return { base: 0x12aa48, accent: 0x7effa8 };
  }
  if (m.includes('White') || m.includes('Secondary')) {
    return { base: 0xedf2fc, accent: 0x56d8ff };
  }
  const pal = HERO_PALETTES[catId];
  return { base: pal.primaryHex, accent: pal.accentHex };
}

function isAnimatedPulseNodeName(meshName: string): boolean {
  return (
    meshName.includes('Core') ||
    meshName.includes('Gem') ||
    meshName.includes('Thruster') ||
    meshName.includes('Afterburner') ||
    meshName.includes('Jet') ||
    meshName.includes('Blade') ||
    meshName.includes('RibbonTip') ||
    meshName.includes('TailTip') ||
    meshName.includes('Vent') ||
    meshName.includes('CannonMuzzle') ||
    meshName.includes('MortarMuzzle')
  );
}

/**
 * Converts a GLB MeshStandardMaterial into a bespoke AAA Pixar / Super-Sentai MeshPhysicalMaterial
 * with Sobel tangent-space normal maps, dual-contrast roughness maps, anisotropic brushed chrome,
 * iridescent clearcoat visors, glowing armor circuit seams, and sun-aligned rim/velvet shading.
 */
export function convertHeroFormMaterial(
  srcMat: THREE.Material,
  form: HeroFormKind,
  meshName: string,
  catId: CatId | 'giant',
  sunDirUniform: { value: THREE.Vector3 } = defaultSunUniform
): THREE.Material {
  if (!(srcMat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
    return srcMat;
  }

  const std = srcMat as THREE.MeshStandardMaterial;
  const matName = std.name || '';
  const emissiveLum = std.emissive.r + std.emissive.g + std.emissive.b;
  const isEmissive = emissiveLum > 0.12 && std.emissiveIntensity > 0.2;
  const surfaceClass = classifyHeroSurface(form, meshName, matName, isEmissive);
  const recipe = getHeroPbrRecipe(form, surfaceClass, catId);
  const pal = HERO_PALETTES[catId];

  // 1. Luminous glowing cores, weapons, thrusters, collar gems & vents
  if (recipe.isUnlitGlow) {
    const isSubtleAccent =
      meshName.includes('Vent') ||
      meshName.includes('KneeCore') ||
      meshName.includes('BeltGem') ||
      meshName.includes('PodCore');
    const mult = isSubtleAccent ? Math.min(recipe.hdrMultiplier, 1.28) : recipe.hdrMultiplier;
    const baseHue =
      emissiveLum > 0.08
        ? std.emissive.clone().lerp(std.color, 0.22)
        : new THREE.Color(pal.energyHex);
    const glowColor = std.map
      ? new THREE.Color(mult, mult, mult)
      : baseHue.multiplyScalar(mult);

    const basic = new THREE.MeshBasicMaterial({
      name: matName,
      color: glowColor,
      map: std.map ?? null,
    });
    if (basic.map) {
      basic.map.colorSpace = THREE.SRGBColorSpace;
      basic.map.needsUpdate = true;
    }
    if (isAnimatedPulseNodeName(meshName)) {
      basic.userData.baseGlow = glowColor.clone();
    }
    return basic;
  }

  // Replace flat/noisy armor albedos with our high-detail AAA multi-plate metallic maps,
  // while preserving unique character textures (Kitty tabby fur/eyes/ears, Hero chest emblem & visor map).
  const shouldReplaceArmorMap =
    surfaceClass === 'mecha_armor' ||
    surfaceClass === 'pearl_white' ||
    (surfaceClass === 'hero_armor' && !matName.includes('Chest'));

  let finalMap: THREE.Texture | null = std.map ?? null;
  let color = std.color.clone();

  if (shouldReplaceArmorMap) {
    const { base, accent } = resolveTitanArmorHex(matName, catId);
    const style: 'hero' | 'mecha' | 'pearl' =
      surfaceClass === 'pearl_white' ? 'pearl' : form === 'hero' ? 'hero' : 'mecha';
    finalMap = getSleekArmorAlbedoTexture(`${form}_${matName}`, base, accent, style);
    color = new THREE.Color(0xffffff);
  } else if (surfaceClass !== 'ink_accent' && surfaceClass !== 'glossy_eye') {
    const hsl = { h: 0, s: 0, l: 0 };
    color.getHSL(hsl);
    color.setHSL(
      hsl.h,
      Math.min(1, hsl.s * recipe.saturationScale),
      Math.min(0.94, hsl.l * recipe.lightnessScale)
    );
  }

  if (surfaceClass === 'chrome_gold') {
    color.lerp(new THREE.Color(pal.trimGoldHex), 0.48);
  } else if (surfaceClass === 'chrome_steel') {
    color.lerp(new THREE.Color(0xd6e4f8), 0.34);
  } else if (surfaceClass === 'visor_glass' && !std.map) {
    const visorHue = meshName.includes('GiantVisor')
      ? new THREE.Color(0x00eeff)
      : emissiveLum > 0.08
        ? std.emissive.clone().lerp(std.color, 0.22)
        : new THREE.Color(pal.accentHex);
    color = visorHue.clone().multiplyScalar(0.26);
  }

  const pbrMaps = getHeroPbrMapsForBumpKind(recipe.bumpKind);

  let emissiveColor = new THREE.Color(0x000000);
  let emissiveIntensity = 0;
  let emissiveMap: THREE.Texture | null = null;

  if (surfaceClass === 'glossy_eye') {
    emissiveColor = new THREE.Color(0xffffff);
    emissiveMap = std.map ?? null;
    emissiveIntensity = Math.max(0.46, recipe.hdrMultiplier);
  } else if (surfaceClass === 'visor_glass') {
    const visorGlow = meshName.includes('GiantVisor')
      ? new THREE.Color(0x00eeff)
      : emissiveLum > 0.08
        ? std.emissive.clone().lerp(std.color, 0.20)
        : new THREE.Color(pal.accentHex);
    emissiveColor = visorGlow;
    emissiveMap = std.map ?? null;
    emissiveIntensity = meshName.includes('GiantVisor') ? 1.15 : recipe.hdrMultiplier * 0.92;
  } else if (shouldReplaceArmorMap) {
    const { accent } = resolveTitanArmorHex(matName, catId);
    const style: 'hero' | 'mecha' | 'pearl' =
      surfaceClass === 'pearl_white' ? 'pearl' : form === 'hero' ? 'hero' : 'mecha';
    emissiveColor = new THREE.Color(accent);
    emissiveMap = getArmorEmissiveSeamTexture(`${form}_${matName}`, accent, style);
    emissiveIntensity =
      form === 'giant'
        ? surfaceClass === 'pearl_white' ? 0.38 : 0.62
        : form === 'mech'
          ? surfaceClass === 'pearl_white' ? 0.34 : 0.54
          : 0.44;
  } else if (isEmissive) {
    emissiveColor = std.emissive.clone();
    emissiveIntensity = Math.min(1.1, std.emissiveIntensity);
  }

  const phys = new THREE.MeshPhysicalMaterial({
    name: matName,
    color,
    map: finalMap,
    normalMap: pbrMaps ? pbrMaps.normal : null,
    normalScale: pbrMaps ? new THREE.Vector2(recipe.normalScale, recipe.normalScale) : new THREE.Vector2(1, 1),
    roughnessMap: pbrMaps && recipe.useRoughnessMap ? pbrMaps.roughness : null,
    metalness: recipe.metalness,
    roughness: recipe.roughness,
    clearcoat: recipe.clearcoat,
    clearcoatRoughness: recipe.clearcoatRoughness,
    sheen: recipe.sheen,
    sheenRoughness: recipe.sheenRoughness,
    sheenColor: new THREE.Color(recipe.sheenColorHex),
    anisotropy: recipe.anisotropy,
    iridescence: recipe.iridescence,
    iridescenceIOR: recipe.iridescenceIOR,
    envMapIntensity: recipe.envMapIntensity,
    emissive: emissiveColor,
    emissiveMap,
    emissiveIntensity,
    transparent: std.transparent,
    opacity: std.opacity,
    side: std.side,
  });

  if (phys.map) {
    phys.map.colorSpace = THREE.SRGBColorSpace;
    phys.map.needsUpdate = true;
  }

  // Inject sun-aligned Pixar velvet fur wrap / anodized hero rim highlight
  applyHeroPhysicalRimShader(
    phys,
    recipe.rimColorHex,
    recipe.rimStrength,
    recipe.subsurfaceWarmth,
    sunDirUniform
  );

  return phys;
}

// ============================================================================
// SHARED SCULPTURAL MATERIALS & BEVELED GEOMETRY HELPERS
// ============================================================================

function makeGoldMat(hex: number): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: hex,
    metalness: 0.95,
    roughness: 0.14,
    clearcoat: 0.92,
    clearcoatRoughness: 0.06,
    anisotropy: 0.72,
    envMapIntensity: 1.72,
  });
}

function makeAlloyArmorMat(hex: number, accentHex: number, key: string): THREE.MeshPhysicalMaterial {
  const maps = getHeroPbrMapsForBumpKind('mecha_panel');
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: getSleekArmorAlbedoTexture(key, hex, accentHex, 'mecha'),
    normalMap: maps ? maps.normal : null,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: maps ? maps.roughness : null,
    metalness: 0.42,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    anisotropy: 0.42,
    iridescence: 0.22,
    envMapIntensity: 1.18,
  });
}

function makeVelvetClothMat(hex: number, sheenHex: number): THREE.MeshPhysicalMaterial {
  const furMaps = getHeroPbrMapsForBumpKind('fur');
  return new THREE.MeshPhysicalMaterial({
    color: hex,
    normalMap: furMaps ? furMaps.normal : null,
    normalScale: new THREE.Vector2(0.24, 0.24),
    metalness: 0.02,
    roughness: 0.80,
    sheen: 1.0,
    sheenRoughness: 0.40,
    sheenColor: new THREE.Color(sheenHex),
    envMapIntensity: 0.65,
    side: THREE.DoubleSide,
  });
}

function makeSteelMat(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xccd9ee,
    metalness: 0.92,
    roughness: 0.20,
    clearcoat: 0.55,
    anisotropy: 0.75,
    envMapIntensity: 1.55,
  });
}

function makeAdditiveEnergyMat(
  hex: number,
  opacity: number,
  hdrBoost = 1.22,
  alphaMap?: THREE.Texture
): THREE.MeshBasicMaterial {
  const c = new THREE.Color(hex).multiplyScalar(hdrBoost);
  return new THREE.MeshBasicMaterial({
    color: c,
    alphaMap: alphaMap ?? null,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function tagAnimNode(obj: THREE.Object3D, kind: OverhaulAnimKind): void {
  obj.userData.overhaulAnimKind = kind;
}

function markDetail(obj: THREE.Object3D, name: string): void {
  obj.name = name;
  obj.userData.isOverhaulDetail = true;
  obj.traverse((child) => {
    child.userData.isOverhaulDetail = true;
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = false;
      child.receiveShadow = false;
    }
  });
}

/**
 * Builds a beveled extruded chevron / swept fin blade in the XY plane (pointing +X, swept +Y).
 */
function buildBeveledFinGeometry(
  length: number,
  rootHeight: number,
  tipHeight: number,
  sweepY: number,
  depth: number,
  bevel: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -rootHeight * 0.35);
  shape.lineTo(length * 0.62, sweepY * 0.55 - tipHeight * 0.4);
  shape.lineTo(length, sweepY);
  shape.lineTo(length * 0.84, sweepY + tipHeight * 0.65);
  shape.lineTo(length * 0.22, rootHeight * 0.65);
  shape.lineTo(0, rootHeight * 0.45);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    steps: 1,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

/**
 * Builds a beveled hexagonal armored reactor housing ring (outer hex with circular bore).
 */
function buildHexBezelGeometry(outerRadius: number, innerRadius: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 6;
    const x = Math.cos(a) * outerRadius;
    const y = Math.sin(a) * outerRadius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0, innerRadius, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.28,
    bevelSize: outerRadius * 0.06,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

/**
 * Builds a 4-blade spinning glowing turbine rotor for thruster nozzles.
 */
function buildTurbineRotor(radius: number, energyHex: number, axis: 'y' | 'z'): THREE.Group {
  const group = new THREE.Group();
  const bladeMat = makeAdditiveEnergyMat(energyHex, 0.72, 1.24);
  const hubMat = makeSteelMat();
  const hubGeo = new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, radius * 0.14, 10);
  if (axis === 'z') hubGeo.rotateX(Math.PI * 0.5);
  group.add(new THREE.Mesh(hubGeo, hubMat));

  const bladeGeo = new THREE.BoxGeometry(radius * 0.78, radius * 0.08, radius * 0.20);
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI * 0.5) * i;
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    if (axis === 'y') {
      blade.position.set(Math.cos(a) * radius * 0.44, 0, Math.sin(a) * radius * 0.44);
      blade.rotation.set(0.28, -a, 0);
    } else {
      blade.position.set(Math.cos(a) * radius * 0.44, Math.sin(a) * radius * 0.44, 0);
      blade.rotation.set(0, 0.28, a);
    }
    group.add(blade);
  }
  return group;
}

function buildThrusterPlume(
  energyHex: number,
  radius: number,
  length: number,
  axis: 'negY' | 'negZ'
): THREE.Group {
  const group = new THREE.Group();
  const alphaTex = getPlasmaPlumeTexture();

  const outerGeo = new THREE.ConeGeometry(radius, length, 16, 1, true);
  outerGeo.rotateX(Math.PI);
  outerGeo.translate(0, -length * 0.5, 0);
  if (axis === 'negZ') {
    outerGeo.rotateX(Math.PI * 0.5);
  }
  const outerMat = makeAdditiveEnergyMat(energyHex, 0.58, 1.08, alphaTex);
  const outerCone = new THREE.Mesh(outerGeo, outerMat);

  const innerGeo = new THREE.ConeGeometry(radius * 0.38, length * 0.60, 14, 1, true);
  innerGeo.rotateX(Math.PI);
  innerGeo.translate(0, -length * 0.30, 0);
  if (axis === 'negZ') {
    innerGeo.rotateX(Math.PI * 0.5);
  }
  const innerMat = makeAdditiveEnergyMat(0xdcf8ff, 0.48, 1.08, alphaTex);
  const innerCone = new THREE.Mesh(innerGeo, innerMat);

  group.add(outerCone, innerCone);
  return group;
}

function buildSegmentedReactorRing(
  radius: number,
  tube: number,
  segments: number,
  mat: THREE.Material
): THREE.Group {
  const ringGroup = new THREE.Group();
  const arcLen = (Math.PI * 2) / segments;
  const solidArc = arcLen * 0.64;
  const geo = new THREE.TorusGeometry(radius, tube, 8, 10, solidArc);
  for (let i = 0; i < segments; i++) {
    const seg = new THREE.Mesh(geo, mat);
    seg.rotation.z = i * arcLen;
    ringGroup.add(seg);
  }
  return ringGroup;
}

// ============================================================================
// 1. THE 5 CATS (PIXAR VELVET FUR + SPARKLING EYES + SIGNATURE HERO ACCESSORIES)
// ============================================================================

export function attachKittyUpgrades(root: THREE.Object3D, catId: CatId): void {
  const pal = HERO_PALETTES[catId];
  const spec = KITTY_ACCESSORY_SPECS[catId];
  const goldMat = makeGoldMat(pal.trimGoldHex);
  const clothMat = makeVelvetClothMat(spec.clothHex, pal.sheenHex);

  // 1. Pixar dual-sparkle corneal catchlight glints mounted flush on Eye_L & Eye_R
  const glintMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  for (const eyeName of ['Eye_L', 'Eye_R'] as const) {
    const eye = root.getObjectByName(eyeName);
    if (eye && (eye as THREE.Mesh).isMesh) {
      const geo = (eye as THREE.Mesh).geometry;
      geo.computeBoundingBox();
      const bb = geo.boundingBox;
      if (bb) {
        const cx = (bb.min.x + bb.max.x) * 0.5;
        const cy = (bb.min.y + bb.max.y) * 0.5;
        const frontZ = bb.max.z + 0.004;
        const eyeW = Math.max(0.04, bb.max.x - bb.min.x);

        const eyeGlints = new THREE.Group();
        const mainSpark = new THREE.Mesh(new THREE.SphereGeometry(eyeW * 0.14, 10, 8), glintMat);
        mainSpark.scale.set(1.0, 1.15, 0.35);
        mainSpark.position.set(cx - eyeW * 0.16, cy + eyeW * 0.18, frontZ);

        const miniSpark = new THREE.Mesh(new THREE.SphereGeometry(eyeW * 0.065, 8, 6), glintMat);
        miniSpark.scale.set(1, 1, 0.35);
        miniSpark.position.set(cx + eyeW * 0.16, cy - eyeW * 0.16, frontZ);

        eyeGlints.add(mainSpark, miniSpark);
        markDetail(eyeGlints, `Overhaul_KittyEyeGlint_${eyeName}`);
        eye.add(eyeGlints);
      }
    }
  }

  // 2. Soft painterly warm rosy cheek blushes on Head
  const head = root.getObjectByName('Head');
  if (head) {
    const blushMat = new THREE.MeshBasicMaterial({
      color: spec.cheekBlushHex,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const blushGeo = new THREE.CircleGeometry(0.036, 14);
    for (const side of [-1, 1] as const) {
      const blush = new THREE.Mesh(blushGeo, blushMat);
      blush.scale.set(1.25, 0.72, 1);
      blush.position.set(side * 0.148, -0.028, 0.182);
      blush.rotation.y = side * 0.62;
      markDetail(blush, `Overhaul_KittyCheekBlush_${side}`);
      head.add(blush);
    }

    // 2b. Expressive Curved 3D Pixar Whiskers framing both cheeks
    const whiskerMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff8ec,
      roughness: 0.42,
      metalness: 0.04,
      clearcoat: 0.35,
    });
    const whiskerGeo = new THREE.CylinderGeometry(0.0022, 0.0046, 0.145, 6);
    whiskerGeo.rotateZ(Math.PI * 0.5);
    const whiskerGroup = new THREE.Group();
    for (const side of [-1, 1] as const) {
      for (let w = 0; w < 3; w++) {
        const whisk = new THREE.Mesh(whiskerGeo, whiskerMat);
        const yOff = -0.022 - w * 0.017;
        const zTilt = side * (0.18 - w * 0.16);
        whisk.position.set(side * 0.215, yOff, 0.145 - w * 0.008);
        whisk.rotation.set(0, side * -0.26, zTilt);
        whiskerGroup.add(whisk);
      }
    }
    markDetail(whiskerGroup, 'Overhaul_KittyWhiskers');
    head.add(whiskerGroup);

    // 2c. Dainty Beveled Gold Hero Ear-Cuffs on EarL & EarR
    for (const side of [-1, 1] as const) {
      const ear = root.getObjectByName(side < 0 ? 'EarL' : 'EarR');
      if (ear) {
        const earCuff = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 6, 12, Math.PI * 1.15), goldMat);
        earCuff.position.set(side * 0.030, 0.055, 0.012);
        earCuff.rotation.set(0.25, side * 0.55, side * -0.35);
        markDetail(earCuff, `Overhaul_KittyEarCuff_${side}`);
        ear.add(earCuff);
      }
    }

    // Pink's signature Pearl-Gold Starlight Tiara Jewel perched cleanly on EarBow
    if (spec.style === 'star_tiara') {
      const bow = root.getObjectByName('EarBow');
      if (bow) {
        const tiaraGroup = new THREE.Group();
        const starBezel = new THREE.Mesh(buildHexBezelGeometry(0.036, 0.018, 0.014), goldMat);
        starBezel.position.set(0, 0.012, 0.022);
        const gemCore = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.018, 0),
          makeAdditiveEnergyMat(0xff9ee8, 0.90, 1.24)
        );
        gemCore.position.set(0, 0.012, 0.026);
        const halo = new THREE.Mesh(
          new THREE.RingGeometry(0.026, 0.048, 16),
          makeAdditiveEnergyMat(0xff80dc, 0.52, 1.18)
        );
        halo.position.set(0, 0.012, 0.028);
        tiaraGroup.add(starBezel, gemCore, halo);
        markDetail(tiaraGroup, 'Overhaul_PinkStarTiara');
        tagAnimNode(halo, 'halo');
        bow.add(tiaraGroup);
      }
    }
  }

  // 3. Royal Beveled Hexagonal Medallion Bezel + Star Halo + Orbiting Motes on Collar Gem OR Bell
  const gemHost = root.getObjectByName('Glow_CollarGem') ?? root.getObjectByName('Metal_Bell');
  if (gemHost) {
    const bezel = new THREE.Mesh(buildHexBezelGeometry(0.046, 0.028, 0.014), goldMat);
    bezel.position.set(0, 0, spec.hasBellCharm ? 0.026 : 0.004);
    markDetail(bezel, 'Overhaul_KittyCollarBezel');
    gemHost.add(bezel);

    const haloMat = makeAdditiveEnergyMat(pal.energyHex, 0.50, 1.18);
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.038, 0.068, 20), haloMat);
    halo.position.set(0, 0, spec.hasBellCharm ? 0.030 : 0.008);
    markDetail(halo, 'Overhaul_KittyGemHalo');
    tagAnimNode(halo, 'halo');
    gemHost.add(halo);

    const moteOrbit = new THREE.Group();
    const moteGeo = new THREE.OctahedronGeometry(0.013, 0);
    const moteMat = makeAdditiveEnergyMat(pal.accentHex, 0.78, 1.22);
    for (let i = 0; i < 3; i++) {
      const a = (Math.PI * 2 * i) / 3;
      const mote = new THREE.Mesh(moteGeo, moteMat);
      mote.position.set(Math.cos(a) * 0.074, Math.sin(a) * 0.074, spec.hasBellCharm ? 0.034 : 0.016);
      moteOrbit.add(mote);
    }
    markDetail(moteOrbit, 'Overhaul_KittyStarMotes');
    tagAnimNode(moteOrbit, 'reactor_inner');
    gemHost.add(moteOrbit);
  }

  // 4. Plush 3D Velvet Chest Fluff Tuft & Per-Cat Signature Sculpted Hero Collar Mantle on Body
  const body = root.getObjectByName('Body');
  if (body) {
    // Soft sculpted 3-lobe plush chest tuft right beneath the collar medallion
    const fluffMat = makeVelvetClothMat(0xfff5e8, pal.sheenHex);
    const fluffGroup = new THREE.Group();
    fluffGroup.position.set(0, 0.035, 0.245);
    const centerTuft = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.115, 7), fluffMat);
    centerTuft.rotation.x = Math.PI - 0.18;
    fluffGroup.add(centerTuft);
    for (const side of [-1, 1] as const) {
      const sideTuft = new THREE.Mesh(new THREE.ConeGeometry(0.040, 0.088, 6), fluffMat);
      sideTuft.position.set(side * 0.044, 0.012, -0.010);
      sideTuft.rotation.set(Math.PI - 0.22, 0, side * 0.34);
      fluffGroup.add(sideTuft);
    }
    markDetail(fluffGroup, 'Overhaul_KittyChestFluff');
    body.add(fluffGroup);

    if (spec.style === 'leader_cape') {
      // Red: Sculpted crimson-and-gold Hero Leader Mini-Capelet draped across upper back
      const capeGroup = new THREE.Group();
      const capeShape = new THREE.Shape();
      capeShape.moveTo(-0.11, 0);
      capeShape.quadraticCurveTo(-0.16, -0.15, -0.18, -0.32);
      capeShape.quadraticCurveTo(0, -0.38, 0.18, -0.32);
      capeShape.quadraticCurveTo(0.16, -0.15, 0.11, 0);
      capeShape.closePath();
      const capeGeo = new THREE.ExtrudeGeometry(capeShape, {
        depth: 0.012,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.005,
        bevelSegments: 2,
      });
      const capeMesh = new THREE.Mesh(capeGeo, clothMat);
      capeMesh.position.set(0, 0.165, 0.14);
      capeMesh.rotation.x = -Math.PI * 0.5 + 0.18;
      capeGroup.add(capeMesh);

      // Gleaming twin gold cape clasp pins at shoulders
      for (const side of [-1, 1] as const) {
        const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 10), goldMat);
        clasp.position.set(side * 0.095, 0.165, 0.16);
        capeGroup.add(clasp);
      }
      markDetail(capeGroup, 'Overhaul_RedKittyCapelet');
      body.add(capeGroup);
    } else if (spec.style === 'hydro_bandana') {
      // Blue: Sculpted cobalt-and-aqua Hero Bandana Mantle & Aqua Crest Clasp
      const bandGroup = new THREE.Group();
      const tri = new THREE.Shape();
      tri.moveTo(-0.12, 0);
      tri.lineTo(0, -0.22);
      tri.lineTo(0.12, 0);
      tri.closePath();
      const triGeo = new THREE.ExtrudeGeometry(tri, {
        depth: 0.010,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
      });
      const bandana = new THREE.Mesh(triGeo, clothMat);
      bandana.position.set(0, 0.162, 0.15);
      bandana.rotation.x = -Math.PI * 0.5 + 0.16;
      bandGroup.add(bandana);

      const trimPip = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.024, 0),
        makeAdditiveEnergyMat(spec.trimHex, 0.85, 1.2)
      );
      trimPip.position.set(0, 0.165, 0.04);
      bandGroup.add(trimPip);
      markDetail(bandGroup, 'Overhaul_BlueKittyBandana');
      body.add(bandGroup);
    } else if (spec.style === 'bolt_wings') {
      // Yellow: Twin Swept Golden Lightning Collar Speed-Wings flaring from Collar flanks
      const wingGroup = new THREE.Group();
      const finGeo = buildBeveledFinGeometry(0.11, 0.044, 0.016, 0.048, 0.010, 0.003);
      for (const side of [-1, 1] as const) {
        const fin = new THREE.Mesh(finGeo, goldMat);
        fin.position.set(side * 0.11, 0.145, 0.19);
        fin.scale.x = side;
        fin.rotation.y = side * -0.58;
        wingGroup.add(fin);
      }
      markDetail(wingGroup, 'Overhaul_YellowKittySpeedWings');
      body.add(wingGroup);
    } else if (spec.style === 'terra_mantle') {
      // Green: Sturdy Emerald-Gold Shoulder Crest Guard Clasp
      const mantleGroup = new THREE.Group();
      const finGeo = buildBeveledFinGeometry(0.10, 0.056, 0.032, 0.015, 0.014, 0.004);
      for (const side of [-1, 1] as const) {
        const guard = new THREE.Mesh(finGeo, goldMat);
        guard.position.set(side * 0.115, 0.155, 0.16);
        guard.scale.x = side;
        guard.rotation.set(0.20, side * -0.42, side * -0.18);
        mantleGroup.add(guard);
      }
      markDetail(mantleGroup, 'Overhaul_GreenKittyMantle');
      body.add(mantleGroup);
    }
  }

  // 5. Luminous Hero Tail-Tip Starlight Sparkle
  const tailTip = root.getObjectByName('TailSeg3');
  if (tailTip) {
    const tipGroup = new THREE.Group();
    tipGroup.position.set(0, 0.06, -0.05);
    const tipSpark = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.030, 1),
      makeAdditiveEnergyMat(pal.accentHex, 0.42, 1.16)
    );
    const tipRing = buildSegmentedReactorRing(
      0.042,
      0.004,
      3,
      makeAdditiveEnergyMat(pal.energyHex, 0.48, 1.18)
    );
    tipGroup.add(tipSpark, tipRing);
    markDetail(tipGroup, 'Overhaul_KittyTailSpark');
    tagAnimNode(tipSpark, 'halo');
    tagAnimNode(tipRing, 'reactor_inner');
    tailTip.add(tipGroup);
  }
}

// ============================================================================
// 2. THE 5 MORPHED HEROES (SUPER-SENTAI V-CRESTS, BEVELED PAULDRONS, HOLO-WINGS & WEAPONS)
// ============================================================================

export function attachHeroUpgrades(root: THREE.Object3D, catId: CatId): void {
  const pal = HERO_PALETTES[catId];
  const spec = HERO_UPGRADE_SPECS[catId];
  const goldMat = makeGoldMat(pal.trimGoldHex);
  const armorMat = makeAlloyArmorMat(pal.primaryHex, pal.accentHex, `hero_add_${catId}`);
  const energyMat = makeAdditiveEnergyMat(pal.energyHex, 0.68, 1.26);
  const accentEnergyMat = makeAdditiveEnergyMat(pal.accentHex, 0.56, 1.24);
  const wingAlpha = getWingEnergyTexture();

  // 1. Hexagonal Armored Arc-Reactor Chest Crest on Glow_ChestCore
  const chestCore = root.getObjectByName('Glow_ChestCore');
  if (chestCore) {
    const hexHousing = new THREE.Mesh(buildHexBezelGeometry(0.082, 0.056, 0.018), goldMat);
    hexHousing.position.set(0, 0, 0.010);
    markDetail(hexHousing, 'Overhaul_HeroChestHex');
    chestCore.add(hexHousing);

    const innerRing = buildSegmentedReactorRing(0.072, 0.006, 4, goldMat);
    innerRing.position.set(0, 0, 0.016);
    markDetail(innerRing, 'Overhaul_HeroChestInner');
    tagAnimNode(innerRing, 'reactor_inner');
    chestCore.add(innerRing);

    const outerRing = buildSegmentedReactorRing(0.106, 0.0085, 6, energyMat);
    outerRing.position.set(0, 0, 0.022);
    markDetail(outerRing, 'Overhaul_HeroChestRing');
    tagAnimNode(outerRing, 'reactor_outer');
    chestCore.add(outerRing);
  }

  // 2. Sculpted Solid-Gold Swept Hero V-Crest Crown on Head (framing Glow_CrestGem)
  const crestGem = root.getObjectByName('Glow_CrestGem');
  if (crestGem) {
    const crestGroup = new THREE.Group();
    const vFinGeo = buildBeveledFinGeometry(0.115, 0.022, 0.008, 0.072, 0.010, 0.003);
    for (const side of [-1, 1] as const) {
      const fin = new THREE.Mesh(vFinGeo, goldMat);
      fin.position.set(side * 0.012, 0.002, 0.008);
      fin.scale.x = side;
      fin.rotation.y = side * -0.22;
      crestGroup.add(fin);
    }

    const crestBezel = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0055, 8, 4), goldMat);
    crestBezel.position.set(0, 0, 0.010);
    crestBezel.rotation.z = Math.PI * 0.25;
    crestGroup.add(crestBezel);

    const crestHalo = new THREE.Mesh(new THREE.RingGeometry(0.022, 0.048, 16), accentEnergyMat);
    crestHalo.position.set(0, 0, 0.014);
    crestGroup.add(crestHalo);

    markDetail(crestGroup, 'Overhaul_HeroVCrown');
    tagAnimNode(crestHalo, 'halo');
    crestGem.add(crestGroup);
  }

  // 2b. Sculpted Super-Sentai Chestplate V-Sash, Collar Gorget & Henshin Morpher Belt on Torso
  const torso = root.getObjectByName('Torso');
  if (torso) {
    const chestArmorGroup = new THREE.Group();
    const chestWingGeo = buildBeveledFinGeometry(0.195, 0.068, 0.022, 0.115, 0.018, 0.004);
    for (const side of [-1, 1] as const) {
      // Twin swept beveled metallic-gold pectoral V-sash armor plates framing the chest core
      const sash = new THREE.Mesh(chestWingGeo, goldMat);
      sash.position.set(side * 0.045, 0.34, 0.145);
      sash.scale.x = side;
      sash.rotation.set(0.08, side * -0.26, side * 0.12);
      chestArmorGroup.add(sash);

      // Raised collar gorget armor blades flanking the neck
      const collarBlade = new THREE.Mesh(
        buildBeveledFinGeometry(0.095, 0.045, 0.016, 0.062, 0.014, 0.003),
        armorMat
      );
      collarBlade.position.set(side * 0.115, 0.50, 0.04);
      collarBlade.scale.x = side;
      collarBlade.rotation.set(0.15, side * -0.42, side * 0.25);
      chestArmorGroup.add(collarBlade);
    }

    // Hexagonal Gold Henshin-Belt Morpher Buckle with glowing core at waist
    const beltGroup = new THREE.Group();
    beltGroup.position.set(0, 0.055, 0.155);
    const beltBezel = new THREE.Mesh(buildHexBezelGeometry(0.072, 0.044, 0.020), goldMat);
    const beltCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), energyMat);
    beltCore.position.z = 0.012;
    beltGroup.add(beltBezel, beltCore);
    chestArmorGroup.add(beltGroup);

    markDetail(chestArmorGroup, 'Overhaul_HeroChestPlate');
    torso.add(chestArmorGroup);
  }

  // 2c. Sculpted Helmet Ear-Fin Blades & Cheek Vent Guards on Head
  const heroHead = root.getObjectByName('Head');
  if (heroHead) {
    const helmExtras = new THREE.Group();
    const earBladeGeo = buildBeveledFinGeometry(0.11, 0.036, 0.010, 0.085, 0.012, 0.003);
    for (const side of [-1, 1] as const) {
      const eBlade = new THREE.Mesh(earBladeGeo, goldMat);
      eBlade.position.set(side * 0.145, 0.19, 0.01);
      eBlade.scale.x = side;
      eBlade.rotation.set(0.06, side * -0.45, side * 0.22);
      helmExtras.add(eBlade);

      const cheekVent = new THREE.Mesh(
        buildBeveledFinGeometry(0.068, 0.026, 0.010, -0.018, 0.010, 0.002),
        goldMat
      );
      cheekVent.position.set(side * 0.135, 0.02, 0.11);
      cheekVent.scale.x = side;
      cheekVent.rotation.y = side * -0.62;
      helmExtras.add(cheekVent);
    }
    markDetail(helmExtras, 'Overhaul_HeroHelmetArmor');
    heroHead.add(helmExtras);
  }

  // 3. Layered Beveled Hero Pauldron Wing-Fins on ArmL & ArmR
  const pauldronFinGeo = buildBeveledFinGeometry(0.145, 0.056, 0.018, 0.082, 0.018, 0.004);
  const pauldronTrimGeo = buildBeveledFinGeometry(0.115, 0.028, 0.010, 0.062, 0.010, 0.003);
  for (const side of [-1, 1] as const) {
    const arm = root.getObjectByName(side < 0 ? 'ArmL' : 'ArmR');
    if (arm) {
      const pGroup = new THREE.Group();
      const mainFin = new THREE.Mesh(pauldronFinGeo, armorMat);
      mainFin.position.set(side * 0.055, 0.065, 0.0);
      mainFin.scale.x = side;
      mainFin.rotation.set(0.08, side * -0.18, side * 0.14);
      pGroup.add(mainFin);

      const goldCrest = new THREE.Mesh(pauldronTrimGeo, goldMat);
      goldCrest.position.set(side * 0.065, 0.095, 0.016);
      goldCrest.scale.x = side;
      goldCrest.rotation.set(0.08, side * -0.14, side * 0.22);
      pGroup.add(goldCrest);

      markDetail(pGroup, `Overhaul_HeroPauldronFin_${side}`);
      arm.add(pGroup);
    }
  }

  // 4. Dual-Layer Machined Gold + Rotating Plasma Wrist Gauntlets & Signature Weapon Overhaul
  for (const side of [-1, 1] as const) {
    const armName = side < 0 ? 'ForearmL' : 'ForearmR';
    const forearm = root.getObjectByName(armName);
    if (forearm) {
      const wristGroup = new THREE.Group();
      wristGroup.position.set(0, -0.22, 0);
      const goldBand = new THREE.Mesh(new THREE.TorusGeometry(0.080, 0.011, 8, 18), goldMat);
      goldBand.rotation.x = Math.PI * 0.5;
      const energyBand = buildSegmentedReactorRing(0.092, 0.007, 4, energyMat);
      energyBand.rotation.x = Math.PI * 0.5;

      // Sculpted forearm vambrace blade fin along outer edge
      const vambraceFin = new THREE.Mesh(
        buildBeveledFinGeometry(0.065, 0.12, 0.04, -0.02, 0.012, 0.003),
        goldMat
      );
      vambraceFin.position.set(side * 0.064, 0.06, -0.01);
      vambraceFin.scale.x = side;
      wristGroup.add(goldBand, energyBand, vambraceFin);

      markDetail(wristGroup, `Overhaul_HeroWrist_${armName}`);
      tagAnimNode(energyBand, side < 0 ? 'reactor_inner' : 'reactor_outer');
      forearm.add(wristGroup);
    }
  }

  // Signature Per-Hero Supercharged Weapons!
  if (spec.weaponStyle === 'flame_sword') {
    const swordBlade = root.getObjectByName('Glow_SwordBlade') ?? root.getObjectByName('SwordHilt');
    if (swordBlade) {
      const auraGeo = new THREE.ConeGeometry(0.068, 0.72, 6, 1, true);
      auraGeo.rotateX(Math.PI * 0.5);
      auraGeo.translate(0, 0, 0.36);
      const flameSheath = new THREE.Mesh(auraGeo, makeAdditiveEnergyMat(0xff9228, 0.44, 1.24, getPlasmaPlumeTexture()));
      markDetail(flameSheath, 'Overhaul_RedFlameSwordAura');
      tagAnimNode(flameSheath, 'wing_energy');
      swordBlade.add(flameSheath);
    }
    const guard = root.getObjectByName('Metal_SwordGuard');
    if (guard) {
      const guardFinGeo = buildBeveledFinGeometry(0.11, 0.032, 0.010, 0.036, 0.012, 0.003);
      for (const side of [-1, 1] as const) {
        const gf = new THREE.Mesh(guardFinGeo, goldMat);
        gf.scale.x = side;
        markDetail(gf, `Overhaul_RedSwordGuardWing_${side}`);
        guard.add(gf);
      }
    }
  } else if (spec.weaponStyle === 'hydro_staff') {
    for (const tipName of ['Glow_StaffTip_-1', 'Glow_StaffTip_1']) {
      const tip = root.getObjectByName(tipName);
      if (tip) {
        const coil = buildSegmentedReactorRing(0.072, 0.007, 4, energyMat);
        markDetail(coil, `Overhaul_BlueStaffCoil_${tipName}`);
        tagAnimNode(coil, 'reactor_inner');
        tip.add(coil);
      }
    }
    const holoPad = root.getObjectByName('Glow_HoloPad');
    if (holoPad) {
      const shieldMat = makeAdditiveEnergyMat(pal.energyHex, 0.46, 1.22, getHexShieldTexture());
      const miniShield = new THREE.Mesh(new THREE.CircleGeometry(0.24, 6), shieldMat);
      miniShield.position.set(-0.08, 0, 0.02);
      miniShield.rotation.y = -Math.PI * 0.5;
      markDetail(miniShield, 'Overhaul_BlueHoloBuckler');
      tagAnimNode(miniShield, 'shield_energy');
      holoPad.add(miniShield);
    }
  } else if (spec.weaponStyle === 'bolt_claws') {
    for (const side of ['L', 'R'] as const) {
      const mount = root.getObjectByName(`Metal_ClawMount_${side}`);
      if (mount) {
        const bladeAura = new THREE.Mesh(
          new THREE.PlaneGeometry(0.14, 0.34),
          makeAdditiveEnergyMat(0xffe84a, 0.50, 1.24, wingAlpha)
        );
        bladeAura.position.set(0, -0.04, 0.18);
        bladeAura.rotation.set(Math.PI * 0.5, 0, Math.PI * 0.5);
        markDetail(bladeAura, `Overhaul_YellowClawBolt_${side}`);
        tagAnimNode(bladeAura, 'wing_energy');
        mount.add(bladeAura);
      }
    }
    for (const heelName of ['Glow_HeelJet_L', 'Glow_HeelJet_R']) {
      const heel = root.getObjectByName(heelName);
      if (heel) {
        const plume = buildThrusterPlume(pal.thrusterHex, 0.028, 0.22, 'negZ');
        plume.position.set(0, 0, -0.02);
        markDetail(plume, `Overhaul_YellowHeelPlume_${heelName}`);
        tagAnimNode(plume, 'plume_z');
        heel.add(plume);
      }
    }
  } else if (spec.weaponStyle === 'star_bow') {
    const bowGrip = root.getObjectByName('BowGrip');
    if (bowGrip) {
      const bowHalo = buildSegmentedReactorRing(0.14, 0.008, 6, energyMat);
      bowHalo.position.set(0, 0, 0.08);
      markDetail(bowHalo, 'Overhaul_PinkBowHalo');
      tagAnimNode(bowHalo, 'reactor_outer');
      bowGrip.add(bowHalo);
    }
  } else if (spec.weaponStyle === 'terra_gauntlets') {
    for (const side of ['L', 'R'] as const) {
      const gaunt = root.getObjectByName(`MegaGauntlet_${side}`);
      if (gaunt) {
        const knuckleGuard = new THREE.Mesh(buildHexBezelGeometry(0.11, 0.072, 0.028), goldMat);
        knuckleGuard.position.set(0, -0.02, 0.11);
        markDetail(knuckleGuard, `Overhaul_GreenKnuckleShield_${side}`);
        gaunt.add(knuckleGuard);
      }
      const pack = root.getObjectByName(`Glow_PackCore_${side}`);
      if (pack) {
        const plume = buildThrusterPlume(pal.thrusterHex, 0.042, 0.30, 'negZ');
        plume.position.set(0, 0, -0.02);
        markDetail(plume, `Overhaul_GreenFortressPlume_${side}`);
        tagAnimNode(plume, 'plume_z');
        pack.add(plume);
      }
    }
  }

  // 5. Machined Gold Dorsal Jet-Pack Shrouds, Spinning Micro-Turbines, Plumes & Holographic Speed-Wings
  for (const ventName of ['Glow_BackVent_L', 'Glow_BackVent_R']) {
    const vent = root.getObjectByName(ventName);
    if (vent) {
      const nozzleCollar = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.008, 8, 18), goldMat);
      nozzleCollar.position.set(0, 0, -0.01);
      markDetail(nozzleCollar, `Overhaul_HeroNozzle_${ventName}`);
      vent.add(nozzleCollar);

      const turbine = buildTurbineRotor(0.036, pal.thrusterHex, 'z');
      turbine.position.set(0, 0, -0.015);
      markDetail(turbine, `Overhaul_HeroTurbine_${ventName}`);
      tagAnimNode(turbine, 'turbine_z');
      vent.add(turbine);

      const group = buildThrusterPlume(pal.thrusterHex, 0.038, 0.30, 'negZ');
      group.position.set(0, 0, -0.022);
      markDetail(group, `Overhaul_HeroPlume_${ventName}`);
      tagAnimNode(group, 'plume_z');
      vent.add(group);
    }
  }

  // Sleek Holographic Energy Wing-Fins flaring behind BackPack
  const backPack = root.getObjectByName('BackPack');
  if (backPack && spec.hasHoloWingFins) {
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 2; i++) {
        const len = 0.42 - i * 0.10;
        const plane = new THREE.PlaneGeometry(len, 0.14 - i * 0.02);
        if (side < 0) {
          const uv = plane.attributes.uv;
          for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k));
        }
        plane.translate(side * (len * 0.5), 0, 0);
        const wingMat = makeAdditiveEnergyMat(i === 0 ? pal.energyHex : pal.accentHex, 0.52, 1.24, wingAlpha);
        const fin = new THREE.Mesh(plane, wingMat);
        fin.position.set(side * 0.09, 0.07 - i * 0.08, -0.06);
        fin.rotation.set(0.10, side * 0.42, side * (0.34 - i * 0.22));
        markDetail(fin, `Overhaul_HeroHoloWing_${side}_${i}`);
        tagAnimNode(fin, 'wing_energy');
        backPack.add(fin);
      }
    }
  }

  // 6. Knee Reactor Bezels & Ankle Stabilizer Aero-Fins on ShinL & ShinR
  const ankleFinGeo = buildBeveledFinGeometry(0.082, 0.044, 0.014, 0.036, 0.010, 0.003);
  for (const side of [-1, 1] as const) {
    const sLabel = side < 0 ? 'L' : 'R';
    const kneeCore = root.getObjectByName(`Glow_KneeCore_${sLabel}`);
    if (kneeCore) {
      const kBezel = new THREE.Mesh(buildHexBezelGeometry(0.044, 0.026, 0.012), goldMat);
      kBezel.position.set(0, 0, 0.006);
      markDetail(kBezel, `Overhaul_HeroKneeBezel_${sLabel}`);
      kneeCore.add(kBezel);
    }
    const shin = root.getObjectByName(`Shin${sLabel}`);
    if (shin) {
      // Sculpted beveled front shin greave armor plate with metallic gold ridge
      const greavePlate = new THREE.Mesh(
        buildBeveledFinGeometry(0.056, 0.28, 0.14, 0.03, 0.022, 0.005),
        armorMat
      );
      greavePlate.position.set(0, -0.22, 0.082);
      greavePlate.rotation.y = Math.PI * 0.5;
      markDetail(greavePlate, `Overhaul_HeroGreavePlate_${sLabel}`);
      shin.add(greavePlate);

      const aFin = new THREE.Mesh(ankleFinGeo, goldMat);
      aFin.position.set(side * 0.065, -0.35, -0.02);
      aFin.scale.x = side;
      aFin.rotation.y = side * -0.52;
      markDetail(aFin, `Overhaul_HeroAnkleFin_${sLabel}`);
      shin.add(aFin);
    }
  }
}

// ============================================================================
// 3. THE 5 INDIVIDUAL ZORDS (BEAST-MECHA ARCHETYPE ARMAMENTS, TURBINES & PLASMA CLAWS)
// ============================================================================

export function attachMechUpgrades(root: THREE.Object3D, catId: CatId): void {
  const pal = HERO_PALETTES[catId];
  const spec = ZORD_UPGRADE_SPECS[catId];
  const goldMat = makeGoldMat(pal.trimGoldHex);
  const armorMat = makeAlloyArmorMat(pal.primaryHex, pal.accentHex, `zord_add_${catId}`);
  const steelMat = makeSteelMat();
  const energyMat = makeAdditiveEnergyMat(pal.energyHex, 0.70, 1.28);
  const accentEnergyMat = makeAdditiveEnergyMat(pal.accentHex, 0.58, 1.24);
  const wingAlpha = getWingEnergyTexture();

  // 1. Tri-Layer Hexagonal Chest Core Reactor on Glow_ChestCore
  const chestCore = root.getObjectByName('Glow_ChestCore');
  if (chestCore) {
    const hexFrame = new THREE.Mesh(buildHexBezelGeometry(0.30, 0.20, 0.055), goldMat);
    hexFrame.position.set(0, 0, 0.05);
    markDetail(hexFrame, 'Overhaul_MechChestHex');
    chestCore.add(hexFrame);

    const innerRing = buildSegmentedReactorRing(0.26, 0.024, 4, goldMat);
    innerRing.position.set(0, 0, 0.085);
    markDetail(innerRing, 'Overhaul_MechReactorInner');
    tagAnimNode(innerRing, 'reactor_inner');
    chestCore.add(innerRing);

    const outerRing = buildSegmentedReactorRing(0.39, 0.022, 6, energyMat);
    outerRing.position.set(0, 0, 0.105);
    markDetail(outerRing, 'Overhaul_MechReactorOuter');
    tagAnimNode(outerRing, 'reactor_outer');
    chestCore.add(outerRing);
  }

  // 2. Sculpted Forehead V-Crest & Archetype Head Upgrades on Head
  const head = root.getObjectByName('Head');
  if (head) {
    const browVGeo = buildBeveledFinGeometry(0.34, 0.072, 0.024, 0.19, 0.032, 0.008);
    const crestGroup = new THREE.Group();
    crestGroup.position.set(0, 0.40, 0.44);
    for (const side of [-1, 1] as const) {
      const vHorn = new THREE.Mesh(browVGeo, goldMat);
      vHorn.position.set(side * 0.04, 0, 0);
      vHorn.scale.x = side;
      vHorn.rotation.y = side * -0.34;
      crestGroup.add(vHorn);
    }
    markDetail(crestGroup, 'Overhaul_MechHeadVCrest');
    head.add(crestGroup);

    // Archetype Head Specialties
    if (spec.archetype === 'solar_lion') {
      // Red Lion Zord: Glowing Solar Energy Mane Arc framing the 16 gold mane fins!
      const solarRing = buildSegmentedReactorRing(0.76, 0.026, 8, energyMat);
      solarRing.position.set(0, 0.10, -0.20);
      markDetail(solarRing, 'Overhaul_RedZordSolarMane');
      tagAnimNode(solarRing, 'reactor_outer');
      head.add(solarRing);
    } else if (spec.archetype === 'bolt_cheetah') {
      // Yellow Cheetah Zord: Crackling Golden Plasma Sabre-Fang Sheaths
      for (const fangName of ['Metal_SabreFang_-1', 'Metal_SabreFang_1']) {
        const fang = root.getObjectByName(fangName);
        if (fang) {
          const sheath = new THREE.Mesh(
            new THREE.ConeGeometry(0.055, 0.34, 6),
            makeAdditiveEnergyMat(0xfff060, 0.56, 1.24)
          );
          sheath.rotation.x = Math.PI;
          sheath.position.set(0, -0.10, 0.03);
          markDetail(sheath, `Overhaul_YellowFangPlasma_${fangName}`);
          tagAnimNode(sheath, 'halo');
          fang.add(sheath);
        }
      }
    } else if (spec.archetype === 'fortress_rhino') {
      // Green Rhino Zord: Monumental Beveled Emerald-Gold Forehead Battering-Horn Blade!
      const hornGeo = buildBeveledFinGeometry(0.56, 0.16, 0.03, 0.28, 0.06, 0.015);
      hornGeo.rotateY(Math.PI * 0.5);
      const horn = new THREE.Mesh(hornGeo, goldMat);
      horn.position.set(0, 0.24, 0.66);
      markDetail(horn, 'Overhaul_GreenZordBatteringHorn');
      head.add(horn);

      const hornEdge = new THREE.Mesh(
        new THREE.ConeGeometry(0.075, 0.54, 6),
        makeAdditiveEnergyMat(0x52ff96, 0.52, 1.24)
      );
      hornEdge.position.set(0, 0.42, 0.88);
      hornEdge.rotation.x = 0.62;
      markDetail(hornEdge, 'Overhaul_GreenZordHornAura');
      tagAnimNode(hornEdge, 'halo');
      head.add(hornEdge);
    }
  }

  // 3. Armored Canopy Roll-Bar Arch & Dorsal Aerospace Spoiler Wings on Body
  const body = root.getObjectByName('Body');
  if (body) {
    // Sleek metallic cockpit canopy roll-cage arch
    const rollBar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.034, 8, 18, Math.PI), goldMat);
    rollBar.position.set(0, 0.52, 0.26);
    markDetail(rollBar, 'Overhaul_MechCanopyArch');
    body.add(rollBar);

    // Sculpted 3D Beveled Dorsal Stabilizer Wings (Red/Blue/Yellow/Green; Pink has articulated WingL/R)
    if (spec.archetype !== 'sky_falcon') {
      const wingScale = spec.archetype === 'hydro_panther' ? 1.28 : 1.0;
      const dorsalFinGeo = buildBeveledFinGeometry(
        0.74 * wingScale,
        0.22,
        0.07,
        0.44 * wingScale,
        0.055,
        0.014
      );
      for (const side of [-1, 1] as const) {
        const finGroup = new THREE.Group();
        const solidFin = new THREE.Mesh(dorsalFinGeo, armorMat);
        solidFin.scale.x = side;
        finGroup.add(solidFin);

        const trimFin = new THREE.Mesh(
          buildBeveledFinGeometry(0.54 * wingScale, 0.09, 0.03, 0.34 * wingScale, 0.03, 0.008),
          goldMat
        );
        trimFin.position.set(side * 0.04, 0.08, 0.04);
        trimFin.scale.x = side;
        finGroup.add(trimFin);

        const energyTrail = new THREE.PlaneGeometry(0.62 * wingScale, 0.20);
        if (side < 0) {
          const uv = energyTrail.attributes.uv;
          for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k));
        }
        energyTrail.translate(side * 0.31 * wingScale, 0, 0);
        const trailMesh = new THREE.Mesh(
          energyTrail,
          makeAdditiveEnergyMat(pal.energyHex, 0.56, 1.24, wingAlpha)
        );
        trailMesh.position.set(side * 0.16, 0.12, -0.14);
        trailMesh.rotation.set(0.18, side * 0.32, side * 0.34);
        tagAnimNode(trailMesh, 'wing_energy');
        finGroup.add(trailMesh);

        finGroup.position.set(side * 0.54, 0.42, -0.78);
        finGroup.rotation.set(-0.22, side * -0.28, side * 0.16);
        markDetail(finGroup, `Overhaul_MechDorsalWing_${side}`);
        body.add(finGroup);
      }
    }

    // 3b. Sculpted Aerospace Side Intake Cowlings & Illuminated Plasma Rib Conduits on Body
    const podFinGeo = buildBeveledFinGeometry(0.28, 0.34, 0.14, 0.12, 0.48, 0.024);
    for (const side of [-1, 1] as const) {
      const sidePod = new THREE.Group();
      const cowling = new THREE.Mesh(podFinGeo, armorMat);
      cowling.scale.x = side;
      sidePod.add(cowling);

      const conduit = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.065, 0.92),
        energyMat
      );
      conduit.position.set(side * 0.16, 0.04, 0.18);
      sidePod.add(conduit);

      sidePod.position.set(side * 0.58, 0.14, -0.24);
      markDetail(sidePod, `Overhaul_MechSidePod_${side}`);
      body.add(sidePod);
    }
  }

  // 4. Supercharged Shoulder Cannons / Mortars (Red & Green) + Supersonic Turbo Blades (Yellow)
  for (const gunName of ['ShoulderCannon', 'ShoulderMortarL'] as const) {
    const gun = root.getObjectByName(gunName);
    if (gun) {
      const gunGroup = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22 - i * 0.02, 0.024, 8, 18), goldMat);
        ring.position.set(0, 0.05, 0.55 + i * 0.34);
        gunGroup.add(ring);
      }
      const targetHalo = buildSegmentedReactorRing(0.28, 0.018, 4, energyMat);
      targetHalo.position.set(0, 0.05, 1.48);
      tagAnimNode(targetHalo, 'reactor_outer');
      gunGroup.add(targetHalo);
      markDetail(gunGroup, `Overhaul_MechGunRings_${gunName}`);
      gun.add(gunGroup);
    }
  }

  for (const side of [-1, 1] as const) {
    const booster = root.getObjectByName(`TurboBooster_${side}`);
    if (booster) {
      const boltWing = new THREE.Mesh(
        buildBeveledFinGeometry(0.68, 0.14, 0.04, 0.36, 0.036, 0.010),
        goldMat
      );
      boltWing.position.set(side * 0.16, 0.08, -0.18);
      boltWing.scale.x = side;
      boltWing.rotation.set(-0.14, side * -0.22, side * 0.18);
      markDetail(boltWing, `Overhaul_YellowTurboWing_${side}`);
      booster.add(boltWing);
    }
  }

  // 5. Machined Gold Thruster Collars + SPINNING Plasma Turbine Rotors + Jet Plumes
  const thrusterNodes = [
    'Glow_Thruster_L',
    'Glow_Thruster_R',
    'Glow_Afterburner_-1',
    'Glow_Afterburner_1',
  ];
  for (const nodeName of thrusterNodes) {
    const nozzle = root.getObjectByName(nodeName);
    if (nozzle) {
      const isAfterburner = nodeName.includes('Afterburner');
      const r = isAfterburner ? 0.15 : 0.22;

      const collar = new THREE.Mesh(new THREE.TorusGeometry(r * 1.22, r * 0.16, 10, 22), goldMat);
      collar.rotation.x = Math.PI * 0.5;
      collar.position.set(0, -0.02, 0);
      markDetail(collar, `Overhaul_MechNozzleCollar_${nodeName}`);
      nozzle.add(collar);

      const outerShroud = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.30, r * 1.12, r * 0.55, 12, 1, true),
        steelMat
      );
      outerShroud.position.set(0, 0.05, 0);
      markDetail(outerShroud, `Overhaul_MechShroud_${nodeName}`);
      nozzle.add(outerShroud);

      const turbine = buildTurbineRotor(r * 0.92, pal.thrusterHex, 'y');
      turbine.position.set(0, -0.03, 0);
      markDetail(turbine, `Overhaul_MechTurbine_${nodeName}`);
      tagAnimNode(turbine, 'turbine_y');
      nozzle.add(turbine);

      const group = buildThrusterPlume(
        pal.thrusterHex,
        isAfterburner ? 0.14 : 0.21,
        isAfterburner ? 0.84 : 1.22,
        'negY'
      );
      group.position.set(0, -0.05, 0);
      markDetail(group, `Overhaul_MechPlume_${nodeName}`);
      tagAnimNode(group, 'plume_y');
      nozzle.add(group);
    }
  }

  // 6. Sculpted Tail Stabilizer Fins & Plasma Tail Blade Tip
  const tailGlow = root.getObjectByName('Glow_TailTip');
  if (tailGlow) {
    const tailGroup = new THREE.Group();
    const tailRing = buildSegmentedReactorRing(0.18, 0.016, 4, energyMat);
    tagAnimNode(tailRing, 'reactor_outer');
    tailGroup.add(tailRing);

    const bladeFinGeo = buildBeveledFinGeometry(0.32, 0.10, 0.02, 0.14, 0.024, 0.006);
    for (const side of [-1, 1] as const) {
      const f = new THREE.Mesh(bladeFinGeo, goldMat);
      f.scale.x = side;
      f.rotation.y = side * -0.45;
      tailGroup.add(f);
    }
    const tailBlade = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.52, 4),
      makeAdditiveEnergyMat(pal.energyHex, 0.62, 1.26)
    );
    tailBlade.rotation.x = -Math.PI * 0.5;
    tailBlade.position.set(0, 0.02, -0.26);
    tagAnimNode(tailBlade, 'halo');
    tailGroup.add(tailBlade);

    markDetail(tailGroup, 'Overhaul_MechTailBlade');
    tailGlow.add(tailGroup);
  }

  // 7. Sleek Zoids/Voltron Upper-Leg Pauldron Cowlings, Hydraulic Joint Hubs, Lower Spurs & Plasma Paw-Claws
  const kneeShieldGeo = buildBeveledFinGeometry(0.16, 0.14, 0.06, 0.08, 0.032, 0.008);
  const legPauldronGeo = buildBeveledFinGeometry(0.26, 0.36, 0.16, 0.14, 0.34, 0.022);
  const lowerSpurGeo = buildBeveledFinGeometry(0.20, 0.10, 0.03, 0.12, 0.04, 0.010);
  for (const legKey of ['LegFL', 'LegFR', 'LegBL', 'LegBR'] as const) {
    const side = legKey.endsWith('L') ? -1 : 1;
    const upperLeg = root.getObjectByName(legKey);
    if (upperLeg) {
      const legArmor = new THREE.Group();
      // Swept beveled alloy shoulder/haunch armor pauldron eliminating boxy upper-leg read
      const pauldron = new THREE.Mesh(legPauldronGeo, armorMat);
      pauldron.position.set(side * 0.16, 0.06, -0.16);
      pauldron.scale.x = side;
      pauldron.rotation.z = side * 0.12;
      legArmor.add(pauldron);

      // Glowing circular hydraulic servo joint hub mounted on the outer shoulder/hip pivot
      const hubBezel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.036, 8, 18), steelMat);
      hubBezel.position.set(side * 0.28, 0.04, 0.0);
      hubBezel.rotation.y = Math.PI * 0.5;
      const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 8, 16), goldMat);
      hubRing.position.set(side * 0.30, 0.04, 0.0);
      hubRing.rotation.y = Math.PI * 0.5;
      const hubCore = new THREE.Mesh(new THREE.CircleGeometry(0.095, 14), energyMat);
      hubCore.position.set(side * 0.315, 0.04, 0.0);
      hubCore.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      legArmor.add(hubBezel, hubRing, hubCore);

      markDetail(legArmor, `Overhaul_MechLegPauldron_${legKey}`);
      upperLeg.add(legArmor);
    }

    const lowerLeg = root.getObjectByName(`${legKey}_Lower`);
    if (lowerLeg) {
      const spur = new THREE.Mesh(lowerSpurGeo, goldMat);
      spur.position.set(0, -0.22, -0.18);
      spur.rotation.y = Math.PI * 0.5;
      markDetail(spur, `Overhaul_MechLowerSpur_${legKey}`);
      lowerLeg.add(spur);
    }

    const knee = root.getObjectByName(`${legKey}_KneeCap`);
    if (knee) {
      const crest = new THREE.Mesh(kneeShieldGeo, goldMat);
      crest.position.set(0, 0.04, 0.10);
      crest.rotation.y = Math.PI * 0.5;
      markDetail(crest, `Overhaul_MechKneeCrest_${legKey}`);
      knee.add(crest);
    }
    if (spec.hasPlasmaClaws && (legKey === 'LegFL' || legKey === 'LegFR')) {
      for (let c = 0; c < 3; c++) {
        const claw = root.getObjectByName(`Metal_${legKey}_Claw_${c}`);
        if (claw) {
          const sheath = new THREE.Mesh(
            new THREE.ConeGeometry(0.046, 0.24, 4),
            accentEnergyMat
          );
          sheath.rotation.x = Math.PI * 0.5;
          sheath.position.set(0, 0, 0.08);
          markDetail(sheath, `Overhaul_MechPlasmaClaw_${legKey}_${c}`);
          tagAnimNode(sheath, 'halo');
          claw.add(sheath);
        }
      }
    }
  }

  // 8. Pink Sky-Cat Zord: 3D Beveled Metallic-Gold Wing Spars + 5 Cascading Plasma Wing-Feathers!
  for (const side of [-1, 1] as const) {
    const wing = root.getObjectByName(side < 0 ? 'WingL' : 'WingR');
    if (wing) {
      const spar = new THREE.Mesh(
        buildBeveledFinGeometry(1.45, 0.22, 0.08, 0.18, 0.06, 0.015),
        goldMat
      );
      spar.position.set(side * 0.26, 0.10, -0.02);
      spar.scale.x = side;
      spar.rotation.set(Math.PI * 0.5, 0, side * -0.14);
      markDetail(spar, `Overhaul_PinkWingSpar_${side}`);
      wing.add(spar);

      for (let i = 0; i < spec.wingBladeCount; i++) {
        const len = 1.24 - i * 0.15;
        const plane = new THREE.PlaneGeometry(len, 0.28 - i * 0.025);
        if (side < 0) {
          const uv = plane.attributes.uv;
          for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k));
        }
        plane.translate(side * (len * 0.5), 0, 0);
        const wingMat = makeAdditiveEnergyMat(
          i % 2 === 0 ? pal.energyHex : pal.accentHex,
          0.68,
          1.28,
          wingAlpha
        );
        const bladeMesh = new THREE.Mesh(plane, wingMat);
        bladeMesh.position.set(side * 0.52, 0.07 - i * 0.04, -0.06 - i * 0.23);
        bladeMesh.rotation.set(Math.PI * 0.5, 0, side * (-0.14 - i * 0.04));
        markDetail(bladeMesh, `Overhaul_MechWingEnergy_${side}_${i}`);
        tagAnimNode(bladeMesh, 'wing_energy');
        wing.add(bladeMesh);
      }
    }
  }
}

// ============================================================================
// 4. THE COLOSSAL MEGA ZORD (SOVEREIGN V-CROWN, 12-SPEAR SOLAR LION MANE,
//    HOLOGRAPHIC AEGIS SHIELD, 3D GOLD-BACKED SERAPH WINGS, QUAD TURBINES & CALF THRUSTERS)
// ============================================================================

export function attachMegaZordUpgrades(root: THREE.Object3D): void {
  const pal = HERO_PALETTES.giant;
  const spec = MEGA_ZORD_UPGRADE_SPEC;
  const goldMat = makeGoldMat(pal.trimGoldHex);
  const steelMat = makeSteelMat();
  const pearlMat = makeAlloyArmorMat(0xedf2fc, 0x42eaff, 'giant_pearl_add');
  const blueArmorMat = makeAlloyArmorMat(0x0e62e8, 0x4ee8ff, 'giant_blue_add');
  const greenArmorMat = makeAlloyArmorMat(0x12aa48, 0x7effa8, 'giant_green_add');
  const cyanEnergyMat = makeAdditiveEnergyMat(pal.energyHex, 0.76, 1.32);
  const goldEnergyMat = makeAdditiveEnergyMat(0xffd24d, 0.64, 1.26);
  const wingAlpha = getWingEnergyTexture();

  // 1. Torso: 12-Spear Royal Solar Lion Mane Halo + Tri-Layer Hex Arc-Reactor + Sovereign Belt Arch
  const torso = root.getObjectByName('Torso');
  if (torso) {
    // 12 Sculpted Beveled Gold Solar Mane Spears arrayed cleanly around the outer perimeter
    // of the Chest Lion Head — compact swept-back royal mane collar with zero waist overlap!
    const maneHaloGroup = new THREE.Group();
    maneHaloGroup.position.set(0, 2.58, 1.02);
    const spearGeo = buildBeveledFinGeometry(0.42, 0.20, 0.04, 0.0, 0.09, 0.020);
    for (let i = 0; i < spec.solarManeSpearCount; i++) {
      const angle = (Math.PI * 2 * i) / spec.solarManeSpearCount;
      const radialHolder = new THREE.Group();
      radialHolder.rotation.z = angle;
      const spear = new THREE.Mesh(spearGeo, goldMat);
      const r = 1.04 + (i % 2 === 0 ? 0.05 : 0.0);
      spear.position.set(r, 0, 0);
      // Fan spears slightly backward along the chest silhouette like a royal Gundam/Super-Sentai mane
      spear.rotation.y = 0.26;
      spear.scale.set(i % 2 === 0 ? 1.06 : 0.84, 1, 1);
      radialHolder.add(spear);
      maneHaloGroup.add(radialHolder);
    }
    markDetail(maneHaloGroup, 'Overhaul_GiantSolarManeHalo');
    torso.add(maneHaloGroup);

    // Tri-Layer Rotating Hexagonal Chest Arc-Reactor tightly framing Glow_ChestCore
    const reactorAnchor = new THREE.Group();
    reactorAnchor.position.set(0, 2.26, 2.00);

    const hexHousing = new THREE.Mesh(buildHexBezelGeometry(0.42, 0.27, 0.09), goldMat);
    const innerRing = buildSegmentedReactorRing(0.46, 0.036, 4, goldMat);
    innerRing.position.z = 0.035;
    const outerRing = buildSegmentedReactorRing(0.64, 0.038, 6, cyanEnergyMat);
    outerRing.position.z = 0.060;
    const coreHalo = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.28, 20), goldEnergyMat);
    coreHalo.position.z = 0.048;

    reactorAnchor.add(hexHousing, innerRing, outerRing, coreHalo);
    markDetail(reactorAnchor, 'Overhaul_GiantChestReactor');
    tagAnimNode(innerRing, 'reactor_inner');
    tagAnimNode(outerRing, 'reactor_outer');
    tagAnimNode(coreHalo, 'halo');
    torso.add(reactorAnchor);

    // Sovereign Gold Belt Buckle Arch framing the 5 colored Zord belt gems
    const beltFrame = new THREE.Group();
    beltFrame.position.set(0, 0.42, 1.00);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.09, 0.14), goldMat);
    topBar.position.y = 0.20;
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.09, 0.14), goldMat);
    botBar.position.y = -0.20;
    const centerBuckle = new THREE.Mesh(buildHexBezelGeometry(0.28, 0.16, 0.10), goldMat);
    centerBuckle.position.z = 0.04;
    beltFrame.add(topBar, botBar, centerBuckle);
    markDetail(beltFrame, 'Overhaul_GiantBeltSovereignFrame');
    torso.add(beltFrame);

    // 1b. Master-Grade Sculpted Clavicle Collar Guards, Chest Side Aero-Cowlings & Waist Armor Skirts!
    const masterTorsoArmor = new THREE.Group();
    const clavicleGeo = buildBeveledFinGeometry(0.76, 0.28, 0.10, 0.44, 0.22, 0.045);
    const ribIntakeGeo = buildBeveledFinGeometry(0.32, 1.38, 0.64, 0.10, 0.36, 0.04);
    const frontSkirtGeo = buildBeveledFinGeometry(0.76, 0.86, 0.54, -0.18, 0.12, 0.028);
    const sideSkirtGeo = buildBeveledFinGeometry(0.46, 0.88, 0.48, -0.16, 0.56, 0.032);
    for (const side of [-1, 1] as const) {
      // Swept gold-trimmed clavicle collar plates rising cleanly at torso corners
      const clav = new THREE.Mesh(clavicleGeo, goldMat);
      clav.position.set(side * 1.18, 3.54, 0.58);
      clav.scale.x = side;
      clav.rotation.set(0.12, side * -0.22, side * 0.18);
      masterTorsoArmor.add(clav);

      // Angled mechanical side rib intake cowlings with glowing cyan plasma slits
      const ribCowl = new THREE.Mesh(ribIntakeGeo, steelMat);
      ribCowl.position.set(side * 1.72, 2.28, 0.42);
      ribCowl.scale.x = side;
      masterTorsoArmor.add(ribCowl);

      const ribSlit = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.14), cyanEnergyMat);
      ribSlit.position.set(side * 1.92, 2.28, 0.62);
      masterTorsoArmor.add(ribSlit);

      // Gundam-style Front Armored Waist Tassets hanging cleanly below the Sovereign Gold Belt
      const fSkirt = new THREE.Mesh(frontSkirtGeo, pearlMat);
      fSkirt.position.set(side * 0.34, -0.18, 0.96);
      fSkirt.scale.x = side;
      fSkirt.rotation.x = -0.14;
      masterTorsoArmor.add(fSkirt);

      const fSkirtTrim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.14), goldMat);
      fSkirtTrim.position.set(side * 0.70, -0.52, 1.04);
      masterTorsoArmor.add(fSkirtTrim);

      // Angled Side Hip Armor Skirts flanking the waist
      const sSkirt = new THREE.Mesh(sideSkirtGeo, goldMat);
      sSkirt.position.set(side * 1.24, -0.12, -0.22);
      sSkirt.scale.x = side;
      sSkirt.rotation.z = side * -0.16;
      masterTorsoArmor.add(sSkirt);
    }
    markDetail(masterTorsoArmor, 'Overhaul_GiantMasterTorsoArmor');
    torso.add(masterTorsoArmor);
  }

  // 2. Head: Monumental Sovereign Solid-Gold Swept V-Crown & Samurai Cheek/Ear Fins
  // Positioned cleanly in front of the brow (z = 0.94) so it NEVER clips with the perched Red Cat!
  const head = root.getObjectByName('Head');
  if (head && spec.hasCrownVCrest) {
    const crownGroup = new THREE.Group();
    const vWingGeo = buildBeveledFinGeometry(1.12, 0.24, 0.06, 0.62, 0.09, 0.022);
    for (const side of [-1, 1] as const) {
      const vHorn = new THREE.Mesh(vWingGeo, goldMat);
      vHorn.position.set(side * 0.12, 1.14, 0.94);
      vHorn.scale.x = side;
      vHorn.rotation.set(0.06, side * -0.26, side * 0.08);
      crownGroup.add(vHorn);

      // Sculpted gold ear-sensor antenna crests flanking HeadEar_L/R
      const earCrest = new THREE.Mesh(
        buildBeveledFinGeometry(0.46, 0.14, 0.04, 0.34, 0.06, 0.016),
        goldMat
      );
      earCrest.position.set(side * 0.72, 1.54, 0.06);
      earCrest.scale.x = side;
      earCrest.rotation.y = side * -0.52;
      crownGroup.add(earCrest);
    }

    const gemBezel = new THREE.Mesh(buildHexBezelGeometry(0.22, 0.12, 0.07), goldMat);
    gemBezel.position.set(0, 1.18, 0.94);
    crownGroup.add(gemBezel);

    const gemHaloMat = makeAdditiveEnergyMat(0x4ef2ff, 0.64, 1.30);
    const gemHalo = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.34, 6), gemHaloMat);
    gemHalo.position.set(0, 1.18, 0.98);
    crownGroup.add(gemHalo);

    markDetail(crownGroup, 'Overhaul_GiantSovereignCrown');
    tagAnimNode(gemHalo, 'halo');
    head.add(crownGroup);

    // Master-Grade Sculpted Cheek-Guard Armor Vents & Glowing Visor Brow Rim on Head
    const headDetailGroup = new THREE.Group();
    const cheekFinGeo = buildBeveledFinGeometry(0.32, 0.44, 0.20, -0.12, 0.10, 0.022);
    for (const side of [-1, 1] as const) {
      const cheek = new THREE.Mesh(cheekFinGeo, pearlMat);
      cheek.position.set(side * 0.64, 0.56, 0.58);
      cheek.scale.x = side;
      cheek.rotation.y = side * -0.58;
      headDetailGroup.add(cheek);
    }
    const browBar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.10, 0.16), goldMat);
    browBar.position.set(0, 0.94, 0.90);
    headDetailGroup.add(browBar);
    markDetail(headDetailGroup, 'Overhaul_GiantHeadCheekArmor');
    head.add(headDetailGroup);
  }

  // 3. Monumental 3D Sculpted Gold & Pearl Seraph Wing-Pack + 5-Layer Cascading Plasma Feathers!
  const primarySparGeo = buildBeveledFinGeometry(3.65, 0.62, 0.16, 0.92, 0.22, 0.045);
  const secondarySparGeo = buildBeveledFinGeometry(2.85, 0.42, 0.12, 0.36, 0.16, 0.035);
  for (const side of [-1, 1] as const) {
    const wing = root.getObjectByName(side < 0 ? 'WingL' : 'WingR');
    if (wing) {
      // Real 3D beveled architectural wing spars so the wings look thick and colossal from behind!
      const sparGroup = new THREE.Group();
      const topSpar = new THREE.Mesh(primarySparGeo, goldMat);
      topSpar.position.set(side * 0.36, 0.72, -0.14);
      topSpar.scale.x = side;
      topSpar.rotation.set(0.08, side * 0.24, side * 0.14);
      sparGroup.add(topSpar);

      const midSpar = new THREE.Mesh(secondarySparGeo, pearlMat);
      midSpar.position.set(side * 0.42, 0.16, -0.26);
      midSpar.scale.x = side;
      midSpar.rotation.set(0.08, side * 0.28, side * -0.04);
      sparGroup.add(midSpar);
      markDetail(sparGroup, `Overhaul_GiantWingSpars_${side}`);
      wing.add(sparGroup);

      // 5 Cascading Gradient Cyan & Gold Holographic Plasma Wing-Feathers
      for (let i = 0; i < spec.wingFeatherLayers; i++) {
        const len = 4.15 - i * 0.38;
        const width = 0.76 - i * 0.06;
        const plane = new THREE.PlaneGeometry(len, width);
        if (side < 0) {
          const uv = plane.attributes.uv;
          for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k));
        }
        plane.translate(side * (len * 0.5), 0, 0);

        const featherMat = makeAdditiveEnergyMat(
          i % 2 === 0 ? 0x3cecff : 0xffd24d,
          0.74,
          1.34,
          wingAlpha
        );
        const feather = new THREE.Mesh(plane, featherMat);
        feather.position.set(side * 0.56, 0.88 - i * 0.42, -0.24 - i * 0.10);
        feather.rotation.set(0.06, side * 0.26, side * (0.32 - i * 0.12));
        markDetail(feather, `Overhaul_GiantWingEnergy_${side}_${i}`);
        tagAnimNode(feather, 'wing_energy');
        wing.add(feather);
      }
    }
  }

  // 4. Quad Machined Gold Nozzle Shrouds + SPINNING Plasma Turbines + Afterburner Jet Plumes
  for (let i = 0; i < spec.dorsalThrusterCount; i++) {
    const thruster = root.getObjectByName(`Glow_BackThruster_${i}`);
    if (thruster) {
      const isMain = i < 2;
      const nozzleR = isMain ? 0.42 : 0.31;

      const shroud = new THREE.Mesh(
        new THREE.CylinderGeometry(nozzleR * 1.18, nozzleR * 1.0, nozzleR * 0.62, 14, 1, true),
        steelMat
      );
      shroud.position.set(0, 0.10, 0);
      markDetail(shroud, `Overhaul_GiantShroud_${i}`);
      thruster.add(shroud);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(nozzleR, nozzleR * 0.15, 10, 24), goldMat);
      collar.rotation.x = Math.PI * 0.5;
      collar.position.set(0, -0.02, 0);
      markDetail(collar, `Overhaul_GiantNozzleCollar_${i}`);
      thruster.add(collar);

      const turbine = buildTurbineRotor(nozzleR * 0.88, pal.thrusterHex, 'y');
      turbine.position.set(0, -0.03, 0);
      markDetail(turbine, `Overhaul_GiantTurbine_${i}`);
      tagAnimNode(turbine, 'turbine_y');
      thruster.add(turbine);

      const group = buildThrusterPlume(
        pal.thrusterHex,
        isMain ? 0.38 : 0.28,
        isMain ? 2.45 : 1.78,
        'negY'
      );
      group.position.set(0, -0.07, 0);
      markDetail(group, `Overhaul_GiantPlume_${i}`);
      tagAnimNode(group, 'plume_y');
      thruster.add(group);
    }
  }

  // 5. Colossal Heroic Shoulder Pauldron Crests & Signature Combiner Armaments
  const armL = root.getObjectByName('ArmL');
  if (armL) {
    const pauldronCrest = new THREE.Group();
    const wingPlate = new THREE.Mesh(
      buildBeveledFinGeometry(1.18, 0.48, 0.16, 0.66, 0.18, 0.04),
      blueArmorMat
    );
    wingPlate.position.set(-0.62, 0.96, 0);
    wingPlate.scale.x = -1;
    wingPlate.rotation.set(0.06, 0.22, -0.10);
    const goldEdge = new THREE.Mesh(
      buildBeveledFinGeometry(0.96, 0.20, 0.08, 0.54, 0.10, 0.025),
      goldMat
    );
    goldEdge.position.set(-0.68, 1.24, 0.12);
    goldEdge.scale.x = -1;
    goldEdge.rotation.set(0.06, 0.18, -0.16);
    pauldronCrest.add(wingPlate, goldEdge);
    markDetail(pauldronCrest, 'Overhaul_GiantPauldronL');
    armL.add(pauldronCrest);
  }

  const armR = root.getObjectByName('ArmR');
  if (armR) {
    const pauldronR = new THREE.Group();
    const crestPlate = new THREE.Mesh(
      buildBeveledFinGeometry(1.15, 0.48, 0.18, 0.62, 0.18, 0.04),
      greenArmorMat
    );
    crestPlate.position.set(0.66, 0.98, 0);
    crestPlate.rotation.set(0.06, -0.22, 0.10);
    pauldronR.add(crestPlate);

    // Gold target-lock frame around Right Shoulder 6-Tube Missile Pod
    const missileLock = buildSegmentedReactorRing(0.62, 0.042, 4, goldEnergyMat);
    missileLock.position.set(0.45, 1.82, 0.54);
    tagAnimNode(missileLock, 'reactor_outer');
    pauldronR.add(missileLock);
    markDetail(pauldronR, 'Overhaul_GiantPauldronR');
    armR.add(pauldronR);

    // Glowing Emerald-Gold Plasma Blade sheathing the Right Rhino Shoulder Horn
    const rhinoHorn = root.getObjectByName('Metal_ArmR_RhinoHorn');
    if (rhinoHorn) {
      const hornAura = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 1.05, 6),
        makeAdditiveEnergyMat(0x52ff96, 0.50, 1.26)
      );
      hornAura.rotation.x = Math.PI * 0.42;
      hornAura.position.set(0, 0.08, 0.36);
      markDetail(hornAura, 'Overhaul_GiantRhinoHornAura');
      tagAnimNode(hornAura, 'halo');
      rhinoHorn.add(hornAura);
    }
  }

  // Left Forearm: Projecting Holographic Hexagonal Aegis Energy Shield + Dual-Layer Power Gauntlet
  const forearmL = root.getObjectByName('ForearmL');
  if (forearmL) {
    if (spec.hasAegisShield) {
      const shieldGroup = new THREE.Group();
      shieldGroup.position.set(-1.12, -1.15, 0.12);
      shieldGroup.rotation.y = -Math.PI * 0.5;

      const shieldDisc = new THREE.Mesh(
        new THREE.CircleGeometry(1.42, 6),
        makeAdditiveEnergyMat(0x38e8ff, 0.48, 1.24, getHexShieldTexture())
      );
      const shieldOuterRing = buildSegmentedReactorRing(1.48, 0.048, 6, cyanEnergyMat);
      shieldOuterRing.position.z = 0.04;
      const shieldInnerHex = new THREE.Mesh(buildHexBezelGeometry(0.54, 0.38, 0.06), goldMat);
      shieldInnerHex.position.z = -0.02;

      shieldGroup.add(shieldDisc, shieldOuterRing, shieldInnerHex);
      markDetail(shieldGroup, 'Overhaul_GiantAegisShield');
      tagAnimNode(shieldDisc, 'shield_energy');
      tagAnimNode(shieldOuterRing, 'reactor_outer');
      forearmL.add(shieldGroup);
    }

    const goldCuff = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.064, 10, 24), goldMat);
    goldCuff.rotation.x = Math.PI * 0.5;
    goldCuff.position.set(0, -1.84, 0);
    markDetail(goldCuff, 'Overhaul_GiantGoldCuff_ForearmL');
    forearmL.add(goldCuff);

    const cuffRing = buildSegmentedReactorRing(0.84, 0.054, 4, cyanEnergyMat);
    cuffRing.rotation.x = Math.PI * 0.5;
    cuffRing.position.set(0, -1.96, 0);
    markDetail(cuffRing, 'Overhaul_GiantCuff_ForearmL');
    tagAnimNode(cuffRing, 'reactor_inner');
    forearmL.add(cuffRing);

    // Giant Glowing Circular Hydraulic Elbow Joint Hub on ForearmL
    const elbowHubL = new THREE.Group();
    elbowHubL.position.set(-0.68, -0.06, 0);
    const hubSteelL = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.085, 8, 20), steelMat);
    hubSteelL.rotation.y = Math.PI * 0.5;
    const hubGoldL = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 18), goldMat);
    hubGoldL.rotation.y = Math.PI * 0.5;
    hubGoldL.position.x = -0.04;
    const hubCoreL = new THREE.Mesh(new THREE.CircleGeometry(0.23, 16), cyanEnergyMat);
    hubCoreL.rotation.y = -Math.PI * 0.5;
    hubCoreL.position.x = -0.065;
    elbowHubL.add(hubSteelL, hubGoldL, hubCoreL);
    markDetail(elbowHubL, 'Overhaul_GiantElbowHubL');
    forearmL.add(elbowHubL);
  }

  // Right Forearm: Sleek Flush Vambrace Armor Ridge + Hydraulic Elbow Hub + Dual-Layer Gauntlet
  const forearmR = root.getObjectByName('ForearmR');
  if (forearmR) {
    const vambraceFin = new THREE.Mesh(
      buildBeveledFinGeometry(0.28, 1.04, 0.42, -0.10, 0.14, 0.030),
      goldMat
    );
    vambraceFin.position.set(0.52, -1.16, -0.06);
    markDetail(vambraceFin, 'Overhaul_GiantRightVambraceFin');
    forearmR.add(vambraceFin);

    const goldCuff = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.068, 10, 24), goldMat);
    goldCuff.rotation.x = Math.PI * 0.5;
    goldCuff.position.set(0, -1.86, 0);
    markDetail(goldCuff, 'Overhaul_GiantGoldCuff_ForearmR');
    forearmR.add(goldCuff);

    const cuffRing = buildSegmentedReactorRing(0.88, 0.056, 6, goldEnergyMat);
    cuffRing.rotation.x = Math.PI * 0.5;
    cuffRing.position.set(0, -1.98, 0);
    markDetail(cuffRing, 'Overhaul_GiantCuff_ForearmR');
    tagAnimNode(cuffRing, 'reactor_outer');
    forearmR.add(cuffRing);

    // Giant Glowing Circular Hydraulic Elbow Joint Hub on ForearmR
    const elbowHubR = new THREE.Group();
    elbowHubR.position.set(0.68, -0.06, 0);
    const hubSteelR = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.085, 8, 20), steelMat);
    hubSteelR.rotation.y = Math.PI * 0.5;
    const hubGoldR = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 18), goldMat);
    hubGoldR.rotation.y = Math.PI * 0.5;
    hubGoldR.position.x = 0.04;
    const hubCoreR = new THREE.Mesh(new THREE.CircleGeometry(0.23, 16), goldEnergyMat);
    hubCoreR.rotation.y = Math.PI * 0.5;
    hubCoreR.position.x = 0.065;
    elbowHubR.add(hubSteelR, hubGoldR, hubCoreR);
    markDetail(elbowHubR, 'Overhaul_GiantElbowHubR');
    forearmR.add(elbowHubR);
  }

  // 6. Legs: Integrated Armored Beast-Knee Brow Chevrons & Dual Rear Calf Stabilizer Thrusters!
  const kneeCrownGeo = buildBeveledFinGeometry(0.32, 0.14, 0.05, 0.10, 0.07, 0.018);
  for (const side of [-1, 1] as const) {
    const shin = root.getObjectByName(side < 0 ? 'ShinL' : 'ShinR');
    if (shin) {
      // Compact, flush beveled gold brow-plate chevrons hugging the knee heads cleanly
      const kneeCrestGroup = new THREE.Group();
      kneeCrestGroup.position.set(0, 0.22, 1.02);
      for (const s of [-1, 1] as const) {
        const horn = new THREE.Mesh(kneeCrownGeo, goldMat);
        horn.position.set(s * 0.04, 0, 0);
        horn.scale.x = s;
        horn.rotation.y = s * -0.48;
        kneeCrestGroup.add(horn);
      }
      markDetail(kneeCrestGroup, `Overhaul_GiantKneeCrest_${side}`);
      shin.add(kneeCrestGroup);

      // Sculpted Master-Grade Outer Calf Aero-Fins & Armored Ankle Collar Guards
      const calfFinGroup = new THREE.Group();
      const outerFin = new THREE.Mesh(
        buildBeveledFinGeometry(0.42, 1.32, 0.44, -0.22, 0.14, 0.032),
        side < 0 ? blueArmorMat : goldMat
      );
      outerFin.position.set(side * 0.72, -1.18, -0.06);
      outerFin.scale.x = side;
      outerFin.rotation.y = side * -0.18;
      calfFinGroup.add(outerFin);

      const ankleCollar = new THREE.Mesh(
        new THREE.BoxGeometry(1.56, 0.16, 1.62),
        goldMat
      );
      ankleCollar.position.set(0, -2.04, 0.06);
      calfFinGroup.add(ankleCollar);

      markDetail(calfFinGroup, `Overhaul_GiantShinGreaves_${side}`);
      shin.add(calfFinGroup);

      // Dual Rear Calf Maneuvering Thrusters with gold collars, spinning turbines & plasma plumes!
      if (spec.hasCalfThrusters) {
        const calfThruster = new THREE.Group();
        calfThruster.position.set(0, -1.16, -0.78);
        // Local -Y points backward & slightly downward!
        calfThruster.rotation.x = 1.05;

        const podBell = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.24, 0.34, 12),
          steelMat
        );
        const podCollar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 20), goldMat);
        podCollar.rotation.x = Math.PI * 0.5;
        podCollar.position.y = -0.17;
        const turbine = buildTurbineRotor(0.22, pal.thrusterHex, 'y');
        turbine.position.y = -0.18;
        const plume = buildThrusterPlume(pal.thrusterHex, 0.22, 1.32, 'negY');
        plume.position.y = -0.20;

        calfThruster.add(podBell, podCollar, turbine, plume);
        markDetail(calfThruster, `Overhaul_GiantCalfThruster_${side}`);
        tagAnimNode(turbine, 'turbine_y');
        tagAnimNode(plume, 'plume_y');
        shin.add(calfThruster);
      }
    }
  }
}

// ============================================================================
// ZERO-ALLOCATION PER-FRAME ANIMATOR
// ============================================================================

function resolveAnimRefs(root: THREE.Object3D): OverhaulAnimRef[] {
  const existing = animRefsCache.get(root);
  if (existing) return existing;
  const refs: OverhaulAnimRef[] = [];
  root.traverse((obj) => {
    const kind = obj.userData.overhaulAnimKind as OverhaulAnimKind | undefined;
    if (!kind) return;
    let mat: THREE.MeshBasicMaterial | undefined;
    if ((obj as THREE.Mesh).isMesh) {
      const m = (obj as THREE.Mesh).material;
      if (!Array.isArray(m) && (m as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
        mat = m as THREE.MeshBasicMaterial;
      }
    }
    refs.push({ kind, obj, mat, baseScale: obj.scale.clone() });
  });
  animRefsCache.set(root, refs);
  return refs;
}

/**
 * Allocation-free per-frame animator for all sculptural hero overhaul attachments
 * (rotating reactor rings, high-RPM thruster turbines, shimmering plumes, Aegis shields & energy wings).
 */
export function animateHeroOverhaulExtras(
  root: THREE.Object3D,
  t: number,
  moveAmt = 0,
  morphSurge = 0,
  phaseOffset = 0
): void {
  const refs = resolveAnimRefs(root);
  if (refs.length === 0) return;

  const anim = computeOverhaulPulse(t, moveAmt, morphSurge, phaseOffset);

  for (let i = 0; i < refs.length; i++) {
    const r = refs[i];
    if (r.kind === 'reactor_inner') {
      r.obj.rotation.z = anim.reactorSpinRad;
    } else if (r.kind === 'reactor_outer') {
      r.obj.rotation.z = anim.outerRingSpinRad;
    } else if (r.kind === 'turbine_y') {
      r.obj.rotation.y = anim.turbineSpinRad;
    } else if (r.kind === 'turbine_z') {
      r.obj.rotation.z = anim.turbineSpinRad;
    } else if (r.kind === 'plume_z') {
      const bs = r.baseScale;
      r.obj.scale.set(
        bs.x * anim.plumeRadiusScale,
        bs.y * anim.plumeRadiusScale,
        bs.z * anim.plumeLengthScale
      );
    } else if (r.kind === 'plume_y') {
      const bs = r.baseScale;
      r.obj.scale.set(
        bs.x * anim.plumeRadiusScale,
        bs.y * anim.plumeLengthScale,
        bs.z * anim.plumeRadiusScale
      );
    } else if (r.kind === 'wing_energy' && r.mat) {
      r.mat.opacity = anim.wingEnergyOpacity;
    } else if (r.kind === 'shield_energy' && r.mat) {
      r.mat.opacity = anim.shieldPulseOpacity;
    } else if (r.kind === 'halo') {
      const bs = r.baseScale;
      const s = anim.haloPulseScale;
      r.obj.scale.set(bs.x * s, bs.y * s, bs.z * s);
    }
  }
}
