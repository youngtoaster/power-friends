import * as THREE from 'three';
import type { CatId } from './types';
import {
  HERO_PALETTES,
  classifyHeroSurface,
  computeOverhaulPulse,
  getHeroPbrRecipe,
  type HeroBumpKind,
  type HeroFormKind,
} from './heroOverhaulLogic';

type OverhaulAnimKind =
  | 'reactor_inner'
  | 'reactor_outer'
  | 'plume_z'
  | 'plume_y'
  | 'wing_energy'
  | 'halo';

interface OverhaulAnimRef {
  kind: OverhaulAnimKind;
  obj: THREE.Object3D;
  mat?: THREE.MeshBasicMaterial;
  baseScale: THREE.Vector3;
}

const animRefsCache = new WeakMap<THREE.Object3D, OverhaulAnimRef[]>();

interface TexturePair {
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
}

let furTexCache: TexturePair | null = null;
let hexTexCache: TexturePair | null = null;
let mechaTexCache: TexturePair | null = null;
let plasmaPlumeAlphaCache: THREE.CanvasTexture | null = null;
let wingEnergyAlphaCache: THREE.CanvasTexture | null = null;
const cleanArmorAlbedoCache = new Map<string, THREE.CanvasTexture>();

function createPlushFurTextures(): TexturePair {
  if (furTexCache) return furTexCache;
  const size = 256;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#d0d0d0';
  rCtx.fillRect(0, 0, size, size);

  let seed = 4217;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 14;
    const angle = Math.PI * 0.5 + (rand() - 0.5) * 0.30;
    const bright = rand() > 0.45 ? 162 + Math.floor(rand() * 52) : 72 + Math.floor(rand() * 42);
    bCtx.strokeStyle = `rgba(${bright},${bright},${bright},0.30)`;
    bCtx.lineWidth = 0.8 + rand() * 1.2;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    bCtx.stroke();

    const rVal = 185 + Math.floor(rand() * 55);
    rCtx.strokeStyle = `rgba(${rVal},${rVal},${rVal},0.25)`;
    rCtx.lineWidth = 1.1;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    rCtx.stroke();
  }

  const bump = new THREE.CanvasTexture(bCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(3.5, 3.5);

  const roughness = new THREE.CanvasTexture(rCanvas);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(3.5, 3.5);

  furTexCache = { bump, roughness };
  return furTexCache;
}

function createTacticalHexTextures(): TexturePair {
  if (hexTexCache) return hexTexCache;
  const size = 256;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#929292';
  bCtx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#525252';
  rCtx.fillRect(0, 0, size, size);

  const rad = 11;
  const dx = rad * 1.732;
  const dy = rad * 1.5;

  const drawHex = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  };

  bCtx.strokeStyle = 'rgba(64,64,64,0.48)';
  bCtx.lineWidth = 1.4;
  rCtx.strokeStyle = 'rgba(130,130,130,0.48)';
  rCtx.lineWidth = 1.4;

  for (let row = -1; row < size / dy + 2; row++) {
    for (let col = -1; col < size / dx + 2; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx * 0.5);
      const cy = row * dy;
      drawHex(bCtx, cx, cy, rad - 1.2);
      drawHex(rCtx, cx, cy, rad - 1.2);
    }
  }

  const bump = new THREE.CanvasTexture(bCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(3, 3);

  const roughness = new THREE.CanvasTexture(rCanvas);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(3, 3);

  hexTexCache = { bump, roughness };
  return hexTexCache;
}

function createAerospaceMechaTextures(): TexturePair {
  if (mechaTexCache) return mechaTexCache;
  const size = 256;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#969696';
  bCtx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#424242';
  rCtx.fillRect(0, 0, size, size);

  // Silky anisotropic brushed alloy grain
  let seed = 8831;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let y = 0; y < size; y += 2) {
    const shade = 142 + Math.floor(rand() * 24);
    bCtx.fillStyle = `rgba(${shade},${shade},${shade},0.18)`;
    bCtx.fillRect(0, y, size, 1.5);
    const rShade = 52 + Math.floor(rand() * 28);
    rCtx.fillStyle = `rgba(${rShade},${rShade},${rShade},0.22)`;
    rCtx.fillRect(0, y, size, 1.5);
  }

  // Clean recessed aerospace panel lines (subtle & high-tech, zero Voronoi cracks!)
  bCtx.strokeStyle = '#4e4e4e';
  bCtx.lineWidth = 1.8;
  bCtx.strokeRect(8, 8, size - 16, size - 16);
  bCtx.beginPath();
  bCtx.moveTo(8, size * 0.5);
  bCtx.lineTo(size - 8, size * 0.5);
  bCtx.moveTo(size * 0.5, 8);
  bCtx.lineTo(size * 0.5, size - 8);
  bCtx.stroke();

  // Subtle chamfer specular line
  bCtx.strokeStyle = 'rgba(240,240,240,0.42)';
  bCtx.lineWidth = 1.0;
  bCtx.beginPath();
  bCtx.moveTo(10, size * 0.5 + 2);
  bCtx.lineTo(size - 10, size * 0.5 + 2);
  bCtx.moveTo(size * 0.5 + 2, 10);
  bCtx.lineTo(size * 0.5 + 2, size - 10);
  bCtx.stroke();

  const bump = new THREE.CanvasTexture(bCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(2, 2);

  const roughness = new THREE.CanvasTexture(rCanvas);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(2, 2);

  mechaTexCache = { bump, roughness };
  return mechaTexCache;
}

/**
 * Brand-new sleek AAA anodized metallic armor albedo texture (512x512) that replaces
 * the old Voronoi-cracked GLB armor maps on Morphed Heroes, Individual Zords, and the Mega Zord.
 */
function getSleekArmorAlbedoTexture(
  key: string,
  baseHex: number,
  accentHex: number,
  style: 'hero' | 'mecha' | 'pearl'
): THREE.CanvasTexture {
  const cacheKey = `${key}_${style}_${baseHex.toString(16)}`;
  const cached = cleanArmorAlbedoCache.get(cacheKey);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const baseCol = new THREE.Color(baseHex);
  const brightCol = baseCol.clone().lerp(new THREE.Color(0xffffff), style === 'pearl' ? 0.14 : 0.22);
  const deepCol = baseCol.clone().multiplyScalar(style === 'pearl' ? 0.86 : 0.72);
  const trimCol = new THREE.Color(accentHex);

  // Smooth automotive studio metallic gradient
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, `#${brightCol.getHexString()}`);
  grad.addColorStop(0.48, `#${baseCol.getHexString()}`);
  grad.addColorStop(1, `#${deepCol.getHexString()}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Soft diagonal clearcoat sheen band
  const bandGrad = ctx.createLinearGradient(0, size * 0.12, size, size * 0.78);
  bandGrad.addColorStop(0, 'rgba(255,255,255,0)');
  bandGrad.addColorStop(0.45, 'rgba(255,255,255,0.12)');
  bandGrad.addColorStop(0.55, 'rgba(255,255,255,0.16)');
  bandGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(0, 0, size, size);

  if (style === 'hero') {
    // Sleek micro-hex tactical weave for Morphed Armored Heroes
    const rad = 16;
    const dx = rad * 1.732;
    const dy = rad * 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 1.4;
    for (let row = -1; row < size / dy + 2; row++) {
      for (let col = -1; col < size / dx + 2; col++) {
        const cx = col * dx + (row % 2 === 0 ? 0 : dx * 0.5);
        const cy = row * dy;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i - Math.PI / 6;
          const px = cx + Math.cos(a) * (rad - 1.5);
          const py = cy + Math.sin(a) * (rad - 1.5);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  } else {
    // Clean Gundam / Super-Sentai machined aerospace armor seams & metallic bevel strips
    ctx.strokeStyle = style === 'pearl' ? 'rgba(65,92,135,0.22)' : 'rgba(12,18,38,0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, size - 36, size - 36);

    // Chamfered inner armor sub-panel
    ctx.beginPath();
    ctx.moveTo(18, size * 0.5);
    ctx.lineTo(size * 0.36, size * 0.5);
    ctx.lineTo(size * 0.44, size * 0.42);
    ctx.lineTo(size - 18, size * 0.42);
    ctx.stroke();

    // Subtle specular bevel edge highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(21, size * 0.5 + 3);
    ctx.lineTo(size * 0.37, size * 0.5 + 3);
    ctx.lineTo(size * 0.45, size * 0.42 + 3);
    ctx.lineTo(size - 21, size * 0.42 + 3);
    ctx.stroke();

    // Crisp micro accent tech stripe
    ctx.fillStyle = `#${trimCol.getHexString()}`;
    ctx.globalAlpha = style === 'pearl' ? 0.20 : 0.24;
    ctx.fillRect(size * 0.08, size * 0.10, size * 0.28, 7);
    ctx.fillRect(size * 0.64, size * 0.84, size * 0.26, 7);
    ctx.globalAlpha = 1.0;

    // Tiny machined corner bolts
    const bolts: Array<[number, number]> = [
      [34, 34], [size - 34, 34], [34, size - 34], [size - 34, size - 34],
    ];
    for (const [bx, by] of bolts) {
      ctx.fillStyle = 'rgba(14,22,42,0.34)';
      ctx.beginPath();
      ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(bx - 1.2, by - 1.2, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  cleanArmorAlbedoCache.set(cacheKey, tex);
  return tex;
}

/**
 * Silky grayscale luminance alphaMap for plasma jet flames (Three.js alphaMap reads RGB luminance:
 * #ffffff at the nozzle = opaque hot core -> #000000 at the tip = smooth invisible feather fade!).
 */
function getPlasmaPlumeTexture(): THREE.CanvasTexture {
  if (plasmaPlumeAlphaCache) return plasmaPlumeAlphaCache;
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Solid black background so alphaMap luminance goes cleanly to 0 at the tip!
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  // ConeGeometry: v=0 (bottom of canvas, y=h) = base (nozzle), v=1 (top of canvas, y=0) = apex (tip)
  const grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0.0, '#ffffff');
  grad.addColorStop(0.22, '#cfcfcf');
  grad.addColorStop(0.55, '#525252');
  grad.addColorStop(0.84, '#141414');
  grad.addColorStop(1.0, '#000000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle plasma jet flame streaks
  for (let i = 0; i < 12; i++) {
    const x = (i + 0.5) * (w / 12);
    const sGrad = ctx.createLinearGradient(0, h, 0, 0);
    sGrad.addColorStop(0.0, 'rgba(255,255,255,0.45)');
    sGrad.addColorStop(0.5, 'rgba(180,180,180,0.20)');
    sGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = sGrad;
    ctx.fillRect(x - 2, 0, 4, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  plasmaPlumeAlphaCache = tex;
  return tex;
}

/**
 * Luminous grayscale luminance alphaMap for plasma energy wing-feathers
 * (bright #ffffff root fading cleanly to #000000 translucent tips and edges).
 */
function getWingEnergyTexture(): THREE.CanvasTexture {
  if (wingEnergyAlphaCache) return wingEnergyAlphaCache;
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, h * 0.5, w, h * 0.5);
  grad.addColorStop(0.0, '#ffffff');
  grad.addColorStop(0.35, '#b8b8b8');
  grad.addColorStop(0.72, '#3a3a3a');
  grad.addColorStop(1.0, '#000000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft black top/bottom edge fade so each energy feather tapers cleanly with zero hard quad edges
  const topFade = ctx.createLinearGradient(0, 0, 0, h * 0.32);
  topFade.addColorStop(0, 'rgba(0,0,0,1)');
  topFade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topFade;
  ctx.fillRect(0, 0, w, h * 0.34);

  const botFade = ctx.createLinearGradient(0, h * 0.68, 0, h);
  botFade.addColorStop(0, 'rgba(0,0,0,0)');
  botFade.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = botFade;
  ctx.fillRect(0, h * 0.66, w, h * 0.34);

  const tex = new THREE.CanvasTexture(canvas);
  wingEnergyAlphaCache = tex;
  return tex;
}

function getTexturePairForBumpKind(kind: HeroBumpKind): TexturePair | null {
  if (kind === 'fur') return createPlushFurTextures();
  if (kind === 'hex_armor') return createTacticalHexTextures();
  if (kind === 'mecha_panel') return createAerospaceMechaTextures();
  return null;
}

function resolveTitanArmorHex(matName: string, catId: CatId | 'giant'): { base: number; accent: number } {
  const m = matName || '';
  if (m.includes('Red') || (catId === 'red' && !m.includes('White') && !m.includes('Secondary'))) {
    return { base: 0xd4172b, accent: 0xffd24a };
  }
  if (m.includes('Blue') || (catId === 'blue' && !m.includes('White') && !m.includes('Secondary'))) {
    return { base: 0x0e62e6, accent: 0x4ee8ff };
  }
  if (m.includes('Yellow') || (catId === 'yellow' && !m.includes('White') && !m.includes('Secondary'))) {
    return { base: 0xe8a408, accent: 0xfff280 };
  }
  if (m.includes('Pink') || (catId === 'pink' && !m.includes('White') && !m.includes('Secondary'))) {
    return { base: 0xdc2286, accent: 0xffa6e8 };
  }
  if (m.includes('Green') || (catId === 'green' && !m.includes('White') && !m.includes('Secondary'))) {
    return { base: 0x12a846, accent: 0x7effa8 };
  }
  if (m.includes('White') || m.includes('Secondary')) {
    return { base: 0xeaf0fa, accent: 0x5ad4ff };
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
 * Converts a GLB MeshStandardMaterial into a bespoke Pixar/AAA-Sentai MeshPhysicalMaterial
 * with brand-new sleek anodized metallic textures (eliminating old Voronoi-cracked maps),
 * velvety Pixar kitty fur sheen, crystal-clear corneal eyes, and vivid glowing visors.
 */
export function convertHeroFormMaterial(
  srcMat: THREE.Material,
  form: HeroFormKind,
  meshName: string,
  catId: CatId | 'giant'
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

  // Pure HDR glowing cores, weapons, thrusters, collar gems & vents
  if (recipe.isUnlitGlow) {
    const isSubtleAccent =
      meshName.includes('Vent') ||
      meshName.includes('KneeCore') ||
      meshName.includes('BeltGem') ||
      meshName.includes('PodCore');
    const mult = isSubtleAccent ? Math.min(recipe.hdrMultiplier, 1.32) : recipe.hdrMultiplier;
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

  // Decide whether to replace the old noisy Voronoi GLB albedo map with our sleek AAA painted armor map!
  // Preserve unique character textures: Kitty fur/eyes/ears, Hero chest emblem & visor texture!
  const shouldReplaceVoronoiMap =
    (surfaceClass === 'mecha_armor' || surfaceClass === 'pearl_white') ||
    (surfaceClass === 'hero_armor' && !matName.includes('Chest'));

  let finalMap: THREE.Texture | null = std.map ?? null;
  let color = std.color.clone();

  if (shouldReplaceVoronoiMap) {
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
    color.lerp(new THREE.Color(pal.trimGoldHex), 0.42);
  } else if (surfaceClass === 'chrome_steel') {
    color.lerp(new THREE.Color(0xd2dff2), 0.28);
  } else if (surfaceClass === 'visor_glass' && !std.map) {
    // Deep jewel-dark glass base so the electric emissive glow burns cleanly against sunlit sky!
    const visorHue =
      meshName.includes('GiantVisor')
        ? new THREE.Color(0x00eaff)
        : emissiveLum > 0.08
          ? std.emissive.clone().lerp(std.color, 0.22)
          : new THREE.Color(pal.accentHex);
    color = visorHue.clone().multiplyScalar(0.28);
  }

  const texPair = getTexturePairForBumpKind(recipe.bumpKind);

  let emissiveColor = new THREE.Color(0x000000);
  let emissiveIntensity = 0;
  let emissiveMap: THREE.Texture | null = null;

  if (surfaceClass === 'glossy_eye') {
    emissiveColor = new THREE.Color(0xffffff);
    emissiveMap = std.map ?? null;
    emissiveIntensity = recipe.hdrMultiplier;
  } else if (surfaceClass === 'visor_glass') {
    const visorGlow =
      meshName.includes('GiantVisor')
        ? new THREE.Color(0x00eaff)
        : emissiveLum > 0.08
          ? std.emissive.clone().lerp(std.color, 0.20)
          : new THREE.Color(pal.accentHex);
    emissiveColor = visorGlow;
    emissiveMap = std.map ?? null;
    emissiveIntensity = meshName.includes('GiantVisor') ? 1.42 : recipe.hdrMultiplier * 0.98;
  } else if (isEmissive) {
    emissiveColor = std.emissive.clone();
    emissiveIntensity = Math.min(1.1, std.emissiveIntensity);
  }

  const phys = new THREE.MeshPhysicalMaterial({
    name: matName,
    color,
    map: finalMap,
    bumpMap: texPair ? texPair.bump : null,
    bumpScale: recipe.bumpScale,
    roughnessMap: texPair && !finalMap ? texPair.roughness : null,
    metalness: recipe.metalness,
    roughness: recipe.roughness,
    clearcoat: recipe.clearcoat,
    clearcoatRoughness: recipe.clearcoatRoughness,
    sheen: recipe.sheen,
    sheenRoughness: recipe.sheenRoughness,
    sheenColor: new THREE.Color(recipe.sheenColorHex),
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

  return phys;
}

function makeGoldMat(hex: number): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: hex,
    metalness: 0.94,
    roughness: 0.14,
    clearcoat: 0.88,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.65,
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
 * Silky alpha-gradient plasma jet plume oriented either along local '-Y' (for rotated GLB cylinder
 * thruster nozzles whose local -Y points backward along -Z!) or local '-Z' (for upright back vents).
 */
function buildThrusterPlume(
  energyHex: number,
  radius: number,
  length: number,
  axis: 'negY' | 'negZ'
): THREE.Group {
  const group = new THREE.Group();
  const alphaTex = getPlasmaPlumeTexture();

  // ConeGeometry default: apex at +Y (v=1 -> alpha 0), base at -Y (v=0 -> alpha 0.95).
  // Flip upside down (rotateX(PI)) so base sits at y=0 (nozzle) and apex points to -Y (tail)!
  const outerGeo = new THREE.ConeGeometry(radius, length, 16, 1, true);
  outerGeo.rotateX(Math.PI);
  outerGeo.translate(0, -length * 0.5, 0);
  if (axis === 'negZ') {
    outerGeo.rotateX(Math.PI * 0.5);
  }
  const outerMat = makeAdditiveEnergyMat(energyHex, 0.72, 1.18, alphaTex);
  const outerCone = new THREE.Mesh(outerGeo, outerMat);

  const innerGeo = new THREE.ConeGeometry(radius * 0.38, length * 0.58, 14, 1, true);
  innerGeo.rotateX(Math.PI);
  innerGeo.translate(0, -length * 0.29, 0);
  if (axis === 'negZ') {
    innerGeo.rotateX(Math.PI * 0.5);
  }
  const innerMat = makeAdditiveEnergyMat(0xd4f6ff, 0.58, 1.18, alphaTex);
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

/**
 * Adds delicate jewel-craft hero medallion bezel & soft star halo to each Kitty's CollarTag.
 */
export function attachKittyUpgrades(root: THREE.Object3D, catId: CatId): void {
  const pal = HERO_PALETTES[catId];
  const collarGem = root.getObjectByName('Glow_CollarGem');
  if (collarGem) {
    const bezelMat = makeGoldMat(pal.trimGoldHex);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0055, 10, 20), bezelMat);
    bezel.position.set(0, 0, 0.002);
    markDetail(bezel, 'Overhaul_KittyCollarBezel');
    collarGem.add(bezel);

    const haloMat = makeAdditiveEnergyMat(pal.energyHex, 0.42, 1.15);
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.034, 0.056, 20), haloMat);
    halo.position.set(0, 0, 0.004);
    markDetail(halo, 'Overhaul_KittyGemHalo');
    tagAnimNode(halo, 'halo');
    collarGem.add(halo);
  }
}

/**
 * Adds holographic chest emblem ring, crest starburst & sleek backward-streaming micro jet-vent plumes to Morphed Heroes.
 */
export function attachHeroUpgrades(root: THREE.Object3D, catId: CatId): void {
  const pal = HERO_PALETTES[catId];
  const goldMat = makeGoldMat(pal.trimGoldHex);
  const energyMat = makeAdditiveEnergyMat(pal.energyHex, 0.62, 1.24);

  const chestCore = root.getObjectByName('Glow_ChestCore');
  if (chestCore) {
    const outerRing = buildSegmentedReactorRing(0.092, 0.008, 4, energyMat);
    outerRing.position.set(0, 0, 0.016);
    markDetail(outerRing, 'Overhaul_HeroChestRing');
    tagAnimNode(outerRing, 'reactor_outer');
    chestCore.add(outerRing);

    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.070, 0.0085, 10, 24), goldMat);
    bezel.position.set(0, 0, 0.012);
    markDetail(bezel, 'Overhaul_HeroChestBezel');
    chestCore.add(bezel);
  }

  const crestGem = root.getObjectByName('Glow_CrestGem');
  if (crestGem) {
    const haloMat = makeAdditiveEnergyMat(pal.accentHex, 0.46, 1.20);
    const crestHalo = new THREE.Mesh(new THREE.RingGeometry(0.020, 0.040, 16), haloMat);
    crestHalo.position.set(0, 0, 0.012);
    markDetail(crestHalo, 'Overhaul_HeroCrestHalo');
    tagAnimNode(crestHalo, 'halo');
    crestGem.add(crestHalo);
  }

  // Hero backpack vents are upright (r ≈ 0) so plumes stream cleanly backward along local -Z!
  for (const ventName of ['Glow_BackVent_L', 'Glow_BackVent_R']) {
    const vent = root.getObjectByName(ventName);
    if (vent) {
      const group = buildThrusterPlume(pal.thrusterHex, 0.032, 0.24, 'negZ');
      group.position.set(0, 0, -0.02);
      markDetail(group, `Overhaul_HeroPlume_${ventName}`);
      tagAnimNode(group, 'plume_z');
      vent.add(group);
    }
  }
}

/**
 * Adds spinning chest reactor halo, sleek backward-streaming plasma thruster plumes,
 * and luminous gradient energy wing-feathers to all 5 Individual Zords.
 */
export function attachMechUpgrades(root: THREE.Object3D, catId: CatId): void {
  const pal = HERO_PALETTES[catId];
  const goldMat = makeGoldMat(pal.trimGoldHex);
  const energyMat = makeAdditiveEnergyMat(pal.energyHex, 0.68, 1.28);

  const chestCore = root.getObjectByName('Glow_ChestCore');
  if (chestCore) {
    const innerRing = buildSegmentedReactorRing(0.24, 0.022, 4, goldMat);
    innerRing.position.set(0, 0, 0.07);
    markDetail(innerRing, 'Overhaul_MechReactorInner');
    tagAnimNode(innerRing, 'reactor_inner');
    chestCore.add(innerRing);

    const outerRing = buildSegmentedReactorRing(0.34, 0.019, 6, energyMat);
    outerRing.position.set(0, 0, 0.09);
    markDetail(outerRing, 'Overhaul_MechReactorOuter');
    tagAnimNode(outerRing, 'reactor_outer');
    chestCore.add(outerRing);
  }

  // GLB thruster nozzles have r=[0.71,0,0,0.71] (+90° X), so local -Y points cleanly STRAIGHT BACK (-Z)!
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
      const group = buildThrusterPlume(
        pal.thrusterHex,
        isAfterburner ? 0.13 : 0.19,
        isAfterburner ? 0.72 : 1.05,
        'negY'
      );
      group.position.set(0, -0.04, 0);
      markDetail(group, `Overhaul_MechPlume_${nodeName}`);
      tagAnimNode(group, 'plume_y');
      nozzle.add(group);
    }
  }

  // Luminous gradient energy wing-edge feathers on winged Zords (Pink Sky-Cat Zord)
  const wingAlpha = getWingEnergyTexture();
  for (const side of [-1, 1] as const) {
    const wing = root.getObjectByName(side < 0 ? 'WingL' : 'WingR');
    if (wing) {
      const wingMat = makeAdditiveEnergyMat(pal.energyHex, 0.64, 1.25, wingAlpha);
      for (let i = 0; i < 3; i++) {
        const len = 0.92 - i * 0.16;
        const plane = new THREE.PlaneGeometry(len, 0.24 - i * 0.03);
        plane.translate(side * (len * 0.5), 0, 0);
        if (side < 0) plane.scale(1, 1, 1);
        const bladeMesh = new THREE.Mesh(plane, wingMat);
        bladeMesh.position.set(side * 0.48, 0.05 - i * 0.05, -0.14 - i * 0.28);
        bladeMesh.rotation.set(Math.PI * 0.5, 0, side * -0.16);
        markDetail(bladeMesh, `Overhaul_MechWingEnergy_${side}_${i}`);
        tagAnimNode(bladeMesh, 'wing_energy');
        wing.add(bladeMesh);
      }
    }
  }
}

/**
 * Adds AAA Super-Sentai Titan sculptural upgrades directly to the Mega Zord's articulated GLB bones:
 * 1. Crisp Dual-Ring Lion Chest Power Reactor tightly framing Glow_ChestCore (never obscures the Lion's snout!)
 * 2. Gleaming Royal Gold Forehead Gem Bezel & Subtle Starburst on Head (zero clipping with perched Red Cat!)
 * 3. Majestic Gradient Holographic Plasma Energy Wing-Feathers sweeping cleanly behind WingL & WingR
 * 4. Quad Dorsal Turbo-Thruster Plasma Jet Flames streaming cleanly BACKWARD (-Y in nozzle space)
 * 5. Supercharged Wrist Power Gauntlet Energy Cuffs on ForearmL & ForearmR
 */
export function attachMegaZordUpgrades(root: THREE.Object3D): void {
  const pal = HERO_PALETTES.giant;
  const goldMat = makeGoldMat(pal.trimGoldHex);
  const cyanEnergyMat = makeAdditiveEnergyMat(pal.energyHex, 0.72, 1.32);

  // 1. Crisp Dual-Ring Lion Chest Power Reactor tightly framing Glow_ChestCore (unobstructed Lion face!)
  const torso = root.getObjectByName('Torso');
  if (torso) {
    const reactorAnchor = new THREE.Group();
    reactorAnchor.position.set(0, 2.26, 1.98);

    const innerRing = buildSegmentedReactorRing(0.36, 0.036, 4, goldMat);
    const outerRing = buildSegmentedReactorRing(0.54, 0.032, 6, cyanEnergyMat);
    outerRing.position.z = 0.03;

    reactorAnchor.add(innerRing, outerRing);
    markDetail(reactorAnchor, 'Overhaul_GiantChestReactor');
    tagAnimNode(innerRing, 'reactor_inner');
    tagAnimNode(outerRing, 'reactor_outer');
    torso.add(reactorAnchor);
  }

  // 2. Gleaming Royal Gold Diamond Bezel & Cyan Starburst tightly around Glow_HeadGem
  const head = root.getObjectByName('Head');
  if (head) {
    const crownGroup = new THREE.Group();
    const gemBezel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 8, 4), goldMat);
    gemBezel.position.set(0, 1.18, 0.92);
    gemBezel.rotation.z = Math.PI * 0.25;
    crownGroup.add(gemBezel);

    const gemHaloMat = makeAdditiveEnergyMat(0x4ef2ff, 0.56, 1.28);
    const gemHalo = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.25, 6), gemHaloMat);
    gemHalo.position.set(0, 1.18, 0.94);
    crownGroup.add(gemHalo);

    markDetail(crownGroup, 'Overhaul_GiantCrownGemBezel');
    tagAnimNode(gemHalo, 'halo');
    head.add(crownGroup);
  }

  // 3. Majestic Gradient Holographic Plasma Energy Wing-Feathers on WingL & WingR
  const wingAlpha = getWingEnergyTexture();
  for (const side of [-1, 1] as const) {
    const wing = root.getObjectByName(side < 0 ? 'WingL' : 'WingR');
    if (wing) {
      const featherCount = 4;
      for (let i = 0; i < featherCount; i++) {
        const len = 3.2 - i * 0.34;
        const width = 0.62 - i * 0.06;
        const plane = new THREE.PlaneGeometry(len, width);
        // Flip UVs for left side so bright root sits near the wing mount and fades to the tip!
        if (side < 0) {
          const uv = plane.attributes.uv;
          for (let k = 0; k < uv.count; k++) {
            uv.setX(k, 1 - uv.getX(k));
          }
        }
        plane.translate(side * (len * 0.5), 0, 0);

        const featherMat = makeAdditiveEnergyMat(
          i % 2 === 0 ? 0x3cecff : 0xffd24d,
          0.68,
          1.32,
          wingAlpha
        );
        const feather = new THREE.Mesh(plane, featherMat);
        feather.position.set(side * 0.58, 0.68 - i * 0.44, -0.24 - i * 0.12);
        feather.rotation.set(0.06, side * 0.26, side * (0.28 - i * 0.13));
        markDetail(feather, `Overhaul_GiantWingEnergy_${side}_${i}`);
        tagAnimNode(feather, 'wing_energy');
        wing.add(feather);
      }
    }
  }

  // 4. Quad Dorsal Turbo-Thruster Plasma Plumes streaming cleanly BACKWARD (-Y in nozzle space!)
  for (let i = 0; i < 4; i++) {
    const thruster = root.getObjectByName(`Glow_BackThruster_${i}`);
    if (thruster) {
      const isMain = i < 2;
      const group = buildThrusterPlume(
        pal.thrusterHex,
        isMain ? 0.34 : 0.25,
        isMain ? 2.1 : 1.55,
        'negY'
      );
      group.position.set(0, -0.06, 0);
      markDetail(group, `Overhaul_GiantPlume_${i}`);
      tagAnimNode(group, 'plume_y');
      thruster.add(group);
    }
  }

  // 5. Supercharged Power Gauntlet Energy Cuffs on ForearmL & ForearmR wrist cuffs
  for (const armName of ['ForearmL', 'ForearmR'] as const) {
    const forearm = root.getObjectByName(armName);
    if (forearm) {
      const cuffMat = makeAdditiveEnergyMat(pal.energyHex, 0.64, 1.3);
      const cuffRing = buildSegmentedReactorRing(0.78, 0.048, 4, cuffMat);
      cuffRing.rotation.x = Math.PI * 0.5;
      cuffRing.position.set(0, -1.96, 0);
      markDetail(cuffRing, `Overhaul_GiantCuff_${armName}`);
      tagAnimNode(cuffRing, armName === 'ForearmL' ? 'reactor_inner' : 'reactor_outer');
      forearm.add(cuffRing);
    }
  }
}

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
 * (rotating reactor rings, shimmering backward-streaming thruster plumes, breathing wing blades & halos).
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
    } else if (r.kind === 'halo') {
      const bs = r.baseScale;
      const s = anim.haloPulseScale;
      r.obj.scale.set(bs.x * s, bs.y * s, bs.z * s);
    }
  }
}
