import * as THREE from 'three';
import type { HeroBumpKind } from './heroOverhaulLogic';

export interface HeroPbrMapSet {
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
}

const ANISO = 8;

let furMapsCache: HeroPbrMapSet | null = null;
let hexMapsCache: HeroPbrMapSet | null = null;
let mechaMapsCache: HeroPbrMapSet | null = null;
let plasmaPlumeAlphaCache: THREE.CanvasTexture | null = null;
let wingEnergyAlphaCache: THREE.CanvasTexture | null = null;
let hexShieldTexCache: THREE.CanvasTexture | null = null;
const cleanArmorAlbedoCache = new Map<string, THREE.CanvasTexture>();
const armorEmissiveSeamCache = new Map<string, THREE.CanvasTexture>();

/**
 * Converts a grayscale height canvas into a crisp linear tangent-space normal map via a 3x3 Sobel filter.
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const nCanvas = document.createElement('canvas');
  nCanvas.width = w;
  nCanvas.height = h;
  const nCtx = nCanvas.getContext('2d')!;
  const dstImg = nCtx.createImageData(w, h);
  const dst = dstImg.data;

  const sample = (x: number, y: number): number => {
    const wx = (x + w) % w;
    const wy = (y + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);

      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  nCtx.putImageData(dstImg, 0, 0);

  const tex = new THREE.CanvasTexture(nCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = ANISO;
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTex(canvas: HTMLCanvasElement, repeatX: number, repeatY: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = ANISO;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 512x512 Pixar-grade plush directional fur normal + roughness map set for all 5 Kitties.
 */
function createPlushFurMaps(): HeroPbrMapSet {
  if (furMapsCache) return furMapsCache;
  const size = 512;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  let seed = 4217;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Soft undercoat clumping tufts
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 10 + rand() * 18;
    const val = 112 + Math.floor(rand() * 34);
    const g = hCtx.createRadialGradient(x, y, 1, x, y, rad);
    g.addColorStop(0, `rgba(${val},${val},${val},0.22)`);
    g.addColorStop(1, 'rgba(128,128,128,0)');
    hCtx.fillStyle = g;
    hCtx.beginPath();
    hCtx.arc(x, y, rad, 0, Math.PI * 2);
    hCtx.fill();
  }

  // Silky directional fur strands
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 12 + rand() * 24;
    const angle = Math.PI * 0.5 + (rand() - 0.5) * 0.34;
    const bright = rand() > 0.42 ? 172 + Math.floor(rand() * 68) : 52 + Math.floor(rand() * 48);
    hCtx.strokeStyle = `rgba(${bright},${bright},${bright},0.34)`;
    hCtx.lineWidth = 1.0 + rand() * 1.6;
    hCtx.lineCap = 'round';
    hCtx.beginPath();
    hCtx.moveTo(x, y);
    hCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    hCtx.stroke();

    const rVal = 178 + Math.floor(rand() * 64);
    rCtx.strokeStyle = `rgba(${rVal},${rVal},${rVal},0.30)`;
    rCtx.lineWidth = 1.4;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    rCtx.stroke();
  }

  furMapsCache = {
    normal: heightCanvasToNormalTexture(hCanvas, 1.5, 3.0, 3.0),
    roughness: finalizeDataTex(rCanvas, 3.0, 3.0),
  };
  return furMapsCache;
}

/**
 * 512x512 Tactical Nano-Hex Weave normal + high-contrast roughness map for Morphed Heroes.
 */
function createTacticalHexMaps(): HeroPbrMapSet {
  if (hexMapsCache) return hexMapsCache;
  const size = 512;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.fillStyle = '#a8a8a8';
  hCtx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  // Smooth glossy armor cells (low roughness value -> multiplied by material.roughness)
  rCtx.fillStyle = '#929292';
  rCtx.fillRect(0, 0, size, size);

  const rad = 18;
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

  hCtx.strokeStyle = '#3c3c3c';
  hCtx.lineWidth = 2.6;
  rCtx.strokeStyle = '#f0f0f0';
  rCtx.lineWidth = 3.0;

  for (let row = -1; row < size / dy + 2; row++) {
    for (let col = -1; col < size / dx + 2; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx * 0.5);
      const cy = row * dy;
      drawHex(hCtx, cx, cy, rad - 1.6);
      drawHex(rCtx, cx, cy, rad - 1.6);
    }
  }

  // Deep beveled tactical armor seam chevron across the tile
  hCtx.strokeStyle = '#242424';
  hCtx.lineWidth = 5;
  hCtx.beginPath();
  hCtx.moveTo(0, size * 0.25);
  hCtx.lineTo(size * 0.35, size * 0.25);
  hCtx.lineTo(size * 0.45, size * 0.35);
  hCtx.lineTo(size, size * 0.35);
  hCtx.stroke();

  rCtx.strokeStyle = '#ffffff';
  rCtx.lineWidth = 6;
  rCtx.beginPath();
  rCtx.moveTo(0, size * 0.25);
  rCtx.lineTo(size * 0.35, size * 0.25);
  rCtx.lineTo(size * 0.45, size * 0.35);
  rCtx.lineTo(size, size * 0.35);
  rCtx.stroke();

  hexMapsCache = {
    normal: heightCanvasToNormalTexture(hCanvas, 2.2, 2.0, 2.0),
    roughness: finalizeDataTex(rCanvas, 2.0, 2.0),
  };
  return hexMapsCache;
}

/**
 * 512x512 Gundam / Super-Sentai Machined Aerospace Mecha Armor normal + roughness map set.
 */
function createAerospaceMechaMaps(): HeroPbrMapSet {
  if (mechaMapsCache) return mechaMapsCache;
  const size = 512;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.fillStyle = '#b4b4b4';
  hCtx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  // Gleaming clearcoated primary armor plate
  rCtx.fillStyle = '#888888';
  rCtx.fillRect(0, 0, size, size);

  // Fine brushed titanium micro-grain
  let seed = 8831;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let y = 0; y < size; y += 2) {
    const shade = 170 + Math.floor(rand() * 20);
    hCtx.fillStyle = `rgba(${shade},${shade},${shade},0.22)`;
    hCtx.fillRect(0, y, size, 1.5);
  }

  // Recessed mechanical sub-panel hatch (matte gunmetal roughness contrast!)
  hCtx.fillStyle = '#848484';
  hCtx.fillRect(size * 0.56, size * 0.52, size * 0.36, size * 0.34);
  rCtx.fillStyle = '#e8e8e8';
  rCtx.fillRect(size * 0.56, size * 0.52, size * 0.36, size * 0.34);

  // Air-intake cooling louvre slots
  for (let i = 0; i < 4; i++) {
    const ly = size * 0.58 + i * 28;
    hCtx.fillStyle = '#383838';
    hCtx.fillRect(size * 0.61, ly, size * 0.26, 12);
    hCtx.fillStyle = '#e6e6e6';
    hCtx.fillRect(size * 0.61, ly + 12, size * 0.26, 4);
    rCtx.fillStyle = '#ffffff';
    rCtx.fillRect(size * 0.61, ly, size * 0.26, 12);
  }

  // Crisp deep chamfered armor panel seams
  hCtx.strokeStyle = '#262626';
  hCtx.lineWidth = 6;
  hCtx.strokeRect(16, 16, size - 32, size - 32);
  hCtx.beginPath();
  hCtx.moveTo(16, size * 0.5);
  hCtx.lineTo(size * 0.36, size * 0.5);
  hCtx.lineTo(size * 0.44, size * 0.42);
  hCtx.lineTo(size - 16, size * 0.42);
  hCtx.moveTo(size * 0.52, 16);
  hCtx.lineTo(size * 0.52, size * 0.42);
  hCtx.stroke();

  rCtx.strokeStyle = '#ffffff';
  rCtx.lineWidth = 7;
  rCtx.strokeRect(16, 16, size - 32, size - 32);
  rCtx.beginPath();
  rCtx.moveTo(16, size * 0.5);
  rCtx.lineTo(size * 0.36, size * 0.5);
  rCtx.lineTo(size * 0.44, size * 0.42);
  rCtx.lineTo(size - 16, size * 0.42);
  rCtx.moveTo(size * 0.52, 16);
  rCtx.lineTo(size * 0.52, size * 0.42);
  rCtx.stroke();

  // Raised chamfer highlights next to seams
  hCtx.strokeStyle = '#ececec';
  hCtx.lineWidth = 3;
  hCtx.beginPath();
  hCtx.moveTo(22, size * 0.5 + 5);
  hCtx.lineTo(size * 0.37, size * 0.5 + 5);
  hCtx.lineTo(size * 0.45, size * 0.42 + 5);
  hCtx.lineTo(size - 22, size * 0.42 + 5);
  hCtx.stroke();

  // Countersunk machined hex rivets
  const bolts: Array<[number, number]> = [
    [36, 36], [size - 36, 36], [36, size - 36], [size - 36, size - 36],
    [size * 0.48, 36], [36, size * 0.56], [size - 36, size * 0.48],
  ];
  for (const [bx, by] of bolts) {
    hCtx.fillStyle = '#323232';
    hCtx.beginPath();
    hCtx.arc(bx, by, 7, 0, Math.PI * 2);
    hCtx.fill();
    hCtx.fillStyle = '#dcdcdc';
    hCtx.beginPath();
    hCtx.arc(bx, by, 3.8, 0, Math.PI * 2);
    hCtx.fill();
  }

  mechaMapsCache = {
    normal: heightCanvasToNormalTexture(hCanvas, 2.6, 1.5, 1.5),
    roughness: finalizeDataTex(rCanvas, 1.5, 1.5),
  };
  return mechaMapsCache;
}

export function getHeroPbrMapsForBumpKind(kind: HeroBumpKind): HeroPbrMapSet | null {
  if (kind === 'fur') return createPlushFurMaps();
  if (kind === 'hex_armor') return createTacticalHexMaps();
  if (kind === 'mecha_panel') return createAerospaceMechaMaps();
  return null;
}

/**
 * High-detail 512x512 AAA anodized metallic armor albedo texture for Morphed Heroes,
 * Individual Zords, and the Mega Zord — bold multi-tone sub-plates, crisp bevels,
 * hero racing stripes, recessed carbon/gunmetal vents, and countersunk rivets.
 */
export function getSleekArmorAlbedoTexture(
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
  const brightCol = baseCol.clone().lerp(new THREE.Color(0xffffff), style === 'pearl' ? 0.14 : 0.24);
  const deepCol = baseCol.clone().multiplyScalar(style === 'pearl' ? 0.84 : 0.66);
  const subPlateCol = baseCol.clone().multiplyScalar(style === 'pearl' ? 0.88 : 0.78);
  const trimCol = new THREE.Color(accentHex);

  // Deep automotive metallic gradient
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, `#${brightCol.getHexString()}`);
  grad.addColorStop(0.45, `#${baseCol.getHexString()}`);
  grad.addColorStop(1, `#${deepCol.getHexString()}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Diagonal anisotropic studio clearcoat sheen band
  const bandGrad = ctx.createLinearGradient(0, size * 0.10, size, size * 0.80);
  bandGrad.addColorStop(0, 'rgba(255,255,255,0)');
  bandGrad.addColorStop(0.45, 'rgba(255,255,255,0.14)');
  bandGrad.addColorStop(0.54, 'rgba(255,255,255,0.22)');
  bandGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(0, 0, size, size);

  if (style === 'hero') {
    // Rich visible tactical carbon-hex nano-weave for Morphed Armored Heroes
    const rad = 18;
    const dx = rad * 1.732;
    const dy = rad * 1.5;
    for (let row = -1; row < size / dy + 2; row++) {
      for (let col = -1; col < size / dx + 2; col++) {
        const cx = col * dx + (row % 2 === 0 ? 0 : dx * 0.5);
        const cy = row * dy;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i - Math.PI / 6;
          const px = cx + Math.cos(a) * (rad - 1.8);
          const py = cy + Math.sin(a) * (rad - 1.8);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = 'rgba(8,14,32,0.24)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 1.0;
        ctx.stroke();
      }
    }

    // Contrasting shoulder/chest tactical sub-panel + bold metallic accent chevron stripe
    ctx.fillStyle = `#${subPlateCol.getHexString()}`;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.25);
    ctx.lineTo(size * 0.35, size * 0.25);
    ctx.lineTo(size * 0.45, size * 0.35);
    ctx.lineTo(size, size * 0.35);
    ctx.lineTo(size, size * 0.54);
    ctx.lineTo(0, size * 0.54);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1.0;

    // Crisp recessed dark tactical seam + bright specular bevel
    ctx.strokeStyle = 'rgba(10,16,34,0.52)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.25);
    ctx.lineTo(size * 0.35, size * 0.25);
    ctx.lineTo(size * 0.45, size * 0.35);
    ctx.lineTo(size, size * 0.35);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.36)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.25 + 4);
    ctx.lineTo(size * 0.35, size * 0.25 + 4);
    ctx.lineTo(size * 0.45, size * 0.35 + 4);
    ctx.lineTo(size, size * 0.35 + 4);
    ctx.stroke();

    // Accent hero speed-chevron bar
    ctx.fillStyle = `#${trimCol.getHexString()}`;
    ctx.globalAlpha = 0.58;
    ctx.fillRect(size * 0.08, size * 0.14, size * 0.30, 10);
    ctx.fillRect(size * 0.62, size * 0.80, size * 0.28, 9);
    ctx.globalAlpha = 1.0;
  } else {
    // Gundam / Super-Sentai multi-tone machined aerospace armor plates
    // Secondary tonal sub-plate for unmistakable multi-layered mechanical depth
    ctx.fillStyle = `#${subPlateCol.getHexString()}`;
    ctx.fillRect(18, 18, size * 0.48, size * 0.38);

    // Recessed dark mechanical louver hatch
    ctx.fillStyle = style === 'pearl' ? 'rgba(46,66,104,0.22)' : 'rgba(10,16,32,0.34)';
    ctx.fillRect(size * 0.56, size * 0.52, size * 0.36, size * 0.34);

    // Air-intake cooling louvre vents
    for (let i = 0; i < 4; i++) {
      const ly = size * 0.58 + i * 28;
      ctx.fillStyle = style === 'pearl' ? 'rgba(22,34,62,0.48)' : 'rgba(6,10,22,0.62)';
      ctx.fillRect(size * 0.61, ly, size * 0.26, 11);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(size * 0.61, ly + 11, size * 0.26, 3);
    }

    // Crisp recessed dark aerospace panel lines
    ctx.strokeStyle = style === 'pearl' ? 'rgba(42,64,104,0.44)' : 'rgba(8,14,32,0.56)';
    ctx.lineWidth = 4.5;
    ctx.strokeRect(16, 16, size - 32, size - 32);

    ctx.beginPath();
    ctx.moveTo(16, size * 0.5);
    ctx.lineTo(size * 0.36, size * 0.5);
    ctx.lineTo(size * 0.44, size * 0.42);
    ctx.lineTo(size - 16, size * 0.42);
    ctx.moveTo(size * 0.52, 16);
    ctx.lineTo(size * 0.52, size * 0.42);
    ctx.stroke();

    // Gleaming specular chamfer highlight along panel seams
    ctx.strokeStyle = 'rgba(255,255,255,0.40)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(21, size * 0.5 + 4);
    ctx.lineTo(size * 0.37, size * 0.5 + 4);
    ctx.lineTo(size * 0.45, size * 0.42 + 4);
    ctx.lineTo(size - 21, size * 0.42 + 4);
    ctx.stroke();

    // High-contrast racing / squadron accent stripes
    ctx.fillStyle = `#${trimCol.getHexString()}`;
    ctx.globalAlpha = style === 'pearl' ? 0.52 : 0.62;
    ctx.fillRect(size * 0.08, size * 0.10, size * 0.32, 11);
    ctx.fillRect(size * 0.08, size * 0.135, size * 0.18, 5);
    ctx.fillRect(size * 0.60, size * 0.88, size * 0.30, 9);
    ctx.globalAlpha = 1.0;

    // Precision countersunk hex bolts
    const bolts: Array<[number, number]> = [
      [36, 36], [size - 36, 36], [36, size - 36], [size - 36, size - 36],
      [size * 0.48, 36], [36, size * 0.56], [size - 36, size * 0.48],
    ];
    for (const [bx, by] of bolts) {
      ctx.fillStyle = 'rgba(10,16,32,0.52)';
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.beginPath();
      ctx.arc(bx - 1.4, by - 1.4, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = ANISO;
  tex.needsUpdate = true;
  cleanArmorAlbedoCache.set(cacheKey, tex);
  return tex;
}

/**
 * Crisp black-background glowing armor micro-seam emissiveMap (512x512).
 * Subtle in daylight, glowing aerospace energy conduits at Sunset and Starlight Night.
 */
export function getArmorEmissiveSeamTexture(
  key: string,
  glowHex: number,
  style: 'hero' | 'mecha' | 'pearl'
): THREE.CanvasTexture {
  const cacheKey = `em_${key}_${style}_${glowHex.toString(16)}`;
  const cached = armorEmissiveSeamCache.get(cacheKey);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const glowCol = new THREE.Color(glowHex);
  const cssHex = `#${glowCol.getHexString()}`;

  if (style === 'hero') {
    ctx.strokeStyle = cssHex;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(22, size * 0.25);
    ctx.lineTo(size * 0.35, size * 0.25);
    ctx.lineTo(size * 0.45, size * 0.35);
    ctx.lineTo(size - 22, size * 0.35);
    ctx.stroke();

    ctx.fillStyle = cssHex;
    ctx.globalAlpha = 0.56;
    ctx.fillRect(size * 0.08, size * 0.14, size * 0.30, 6);
    ctx.fillRect(size * 0.62, size * 0.80, size * 0.28, 6);
    ctx.globalAlpha = 1.0;
  } else {
    ctx.strokeStyle = cssHex;
    ctx.globalAlpha = style === 'pearl' ? 0.58 : 0.82;
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(20, size * 0.5);
    ctx.lineTo(size * 0.36, size * 0.5);
    ctx.lineTo(size * 0.44, size * 0.42);
    ctx.lineTo(size - 20, size * 0.42);
    ctx.stroke();

    // Glowing louver core slits + power bars
    ctx.fillStyle = cssHex;
    ctx.globalAlpha = style === 'pearl' ? 0.48 : 0.72;
    ctx.fillRect(size * 0.08, size * 0.10, size * 0.30, 7);
    ctx.fillRect(size * 0.60, size * 0.88, size * 0.28, 6);
    ctx.globalAlpha = style === 'pearl' ? 0.36 : 0.58;
    for (let i = 0; i < 4; i++) {
      const ly = size * 0.58 + i * 28;
      ctx.fillRect(size * 0.63, ly + 3, size * 0.22, 4);
    }

    ctx.globalAlpha = 0.88;
    const pips: Array<[number, number]> = [
      [36, 36], [size - 36, 36], [36, size - 36], [size - 36, size - 36],
    ];
    for (const [px, py] of pips) {
      ctx.beginPath();
      ctx.arc(px, py, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = ANISO;
  tex.needsUpdate = true;
  armorEmissiveSeamCache.set(cacheKey, tex);
  return tex;
}

/**
 * Silky grayscale luminance alphaMap for plasma jet flames.
 */
export function getPlasmaPlumeTexture(): THREE.CanvasTexture {
  if (plasmaPlumeAlphaCache) return plasmaPlumeAlphaCache;
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0.0, '#ffffff');
  grad.addColorStop(0.24, '#d8d8d8');
  grad.addColorStop(0.56, '#585858');
  grad.addColorStop(0.84, '#161616');
  grad.addColorStop(1.0, '#000000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 14; i++) {
    const x = (i + 0.5) * (w / 14);
    const sGrad = ctx.createLinearGradient(0, h, 0, 0);
    sGrad.addColorStop(0.0, 'rgba(255,255,255,0.52)');
    sGrad.addColorStop(0.5, 'rgba(180,180,180,0.22)');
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
 * Luminous grayscale luminance alphaMap for plasma energy wing-feathers.
 */
export function getWingEnergyTexture(): THREE.CanvasTexture {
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
  grad.addColorStop(0.38, '#c4c4c4');
  grad.addColorStop(0.74, '#444444');
  grad.addColorStop(1.0, '#000000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle plasma feather veins
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2.0;
  for (let i = 1; i <= 5; i++) {
    const y = (h / 6) * i;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.quadraticCurveTo(w * 0.45, y, w * 0.92, y);
    ctx.stroke();
  }

  const topFade = ctx.createLinearGradient(0, 0, 0, h * 0.30);
  topFade.addColorStop(0, 'rgba(0,0,0,1)');
  topFade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topFade;
  ctx.fillRect(0, 0, w, h * 0.32);

  const botFade = ctx.createLinearGradient(0, h * 0.70, 0, h);
  botFade.addColorStop(0, 'rgba(0,0,0,0)');
  botFade.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = botFade;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  const tex = new THREE.CanvasTexture(canvas);
  wingEnergyAlphaCache = tex;
  return tex;
}

/**
 * Hexagonal hard-light Aegis energy shield alphaMap for Mega Zord & Blue Hero Holo-Shields.
 */
export function getHexShieldTexture(): THREE.CanvasTexture {
  if (hexShieldTexCache) return hexShieldTexCache;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.5;

  // Radial bright energy rim + subtle translucent interior
  const radGrad = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, size * 0.49);
  radGrad.addColorStop(0.0, '#7a7a7a');
  radGrad.addColorStop(0.68, '#464646');
  radGrad.addColorStop(0.88, '#ffffff');
  radGrad.addColorStop(0.96, '#d0d0d0');
  radGrad.addColorStop(1.0, '#000000');
  ctx.fillStyle = radGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.49, 0, Math.PI * 2);
  ctx.fill();

  // Crisp holographic honeycomb lattice clipped to shield disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.46, 0, Math.PI * 2);
  ctx.clip();
  const r = 16;
  const dx = r * 1.732;
  const dy = r * 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.72)';
  ctx.lineWidth = 2.0;
  for (let row = -1; row < size / dy + 2; row++) {
    for (let col = -1; col < size / dx + 2; col++) {
      const hx = col * dx + (row % 2 === 0 ? 0 : dx * 0.5);
      const hy = row * dy;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = hx + Math.cos(a) * (r - 1);
        const py = hy + Math.sin(a) * (r - 1);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  hexShieldTexCache = tex;
  return tex;
}

/**
 * Injects sun-aligned Pixar velvet fur rim / anodized hero silhouette rim lighting into
 * MeshPhysicalMaterial via onBeforeCompile while preserving full PBR, IBL, normal maps,
 * clearcoat, anisotropy, iridescence, and shadows — strictly capped to stay non-blinding!
 */
export function applyHeroPhysicalRimShader(
  mat: THREE.MeshPhysicalMaterial,
  rimColorHex: number,
  rimStrength: number,
  subsurfaceWarmth: number,
  sunDirUniform: { value: THREE.Vector3 }
): void {
  if (rimStrength <= 0.005 && subsurfaceWarmth <= 0.005) return;

  const rimCol = new THREE.Color(rimColorHex);
  // Constant cache key: all per-material parameters are uniforms, so Three.js compiles the shader ONCE and reuses it across every hero, kitty, zord, and Mega Zord!
  mat.customProgramCacheKey = () => 'hero_phys_rim_v1';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHeroRimColor = { value: rimCol };
    shader.uniforms.uHeroRimStrength = { value: rimStrength };
    shader.uniforms.uHeroSubsurface = { value: subsurfaceWarmth };
    shader.uniforms.uHeroSunDir = sunDirUniform;

    shader.fragmentShader =
      `uniform vec3 uHeroRimColor;\nuniform float uHeroRimStrength;\nuniform float uHeroSubsurface;\nuniform vec3 uHeroSunDir;\n` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        vec3 hN = normalize(normal);
        vec3 hV = normalize(vViewPosition);
        vec3 hSunV = normalize((viewMatrix * vec4(uHeroSunDir, 0.0)).xyz);
        float hNdotV = clamp(dot(hN, hV), 0.0, 1.0);
        float hFresnel = pow(1.0 - hNdotV, uHeroSubsurface > 0.01 ? 2.1 : 2.6);
        float hSunWrap = clamp(dot(hN, hSunV) * 0.5 + 0.5, 0.0, 1.0);

        // Sun-side heroic rim + cool sky-side edge contour so silhouette always pops crisply
        vec3 hRim = uHeroRimColor * hFresnel * uHeroRimStrength * (0.45 + 0.75 * hSunWrap);
        hRim += vec3(0.32, 0.72, 1.0) * hFresnel * (uHeroRimStrength * 0.32) * (1.0 - hSunWrap);

        // Warm Pixar velvet subsurface fur scatter for plush kitties & capes
        if (uHeroSubsurface > 0.01) {
          float sssWrap = pow(1.0 - hNdotV, 1.35) * (0.35 + 0.65 * hSunWrap);
          hRim += mix(uHeroRimColor, vec3(1.0, 0.94, 0.84), 0.45) * sssWrap * (uHeroSubsurface * 0.55);
        }

        gl_FragColor.rgb = min(gl_FragColor.rgb + hRim, vec3(1.18));
        #include <dithering_fragment>
        `
      );
  };
}
