import { helmets, order, teams, type Team } from './squad';
import * as THREE from 'three';
import { BuildingBox, DestructibleProp, PropKind } from './types';
import type { DayNightSample } from './dayNightCycle';
import { applyComicRimShader, createContactShadowMesh, getComicGradientMap, LoadedModels } from './models';
import {
  createFacadeBumpTexture,
  createOverhauledArtDecoFacade,
  createOverhauledBrickFacade,
  createOverhauledClassicFacade,
  createOverhauledGlassFacade,
  createOverhauledGrassTexture,
  createOverhauledMedallionTexture,
  createOverhauledPlazaTexture,
  createOverhauledRoadTexture,
  createOverhauledRooftopTexture,
  createOverhauledSkylineTexture,
  createOverhauledStorefrontFacade,
  createOverhauledStorefrontTheme,
  createRoadBumpTexture,
} from './artOverhaul';

export interface CollectibleRing {
  pos: THREE.Vector3;
  collected: boolean;
  mesh: THREE.Mesh;
}

export interface DestructionFeedback {
  onPropHit?: (pos: THREE.Vector3, color: number, kind: PropKind, destroyed: boolean, impulseDir?: THREE.Vector3) => void;
  onBuildingHit?: (pos: THREE.Vector3, color: number, collapsed: boolean, height: number, width: number, impulseDir?: THREE.Vector3) => void;
}

export interface TownWorld {
  group: THREE.Group;
  buildings: BuildingBox[];
  props: DestructibleProp[];
  rings: CollectibleRing[];
  bounds: number;
  getFloorHeightAt(x: number, z: number, currentY: number): number;
  resolveHorizontalCollision(pos: THREE.Vector3, radius: number, height: number, isGiantOrBoss?: boolean): THREE.Vector3 | null;
  applyDestructionRadius(
    center: THREE.Vector3,
    radius: number,
    damage: number,
    impulseDir?: THREE.Vector3,
    feedback?: DestructionFeedback
  ): number;
  applyDestructionBeam(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    length: number,
    beamRadius: number,
    damage: number,
    feedback?: DestructionFeedback
  ): number;
  resetDestruction(): void;
  getDestroyedCounts(): { buildings: number; props: number };
  applyDayNight(sample: DayNightSample): void;
  update(elapsed: number, dt: number, onSmoke?: (pos: THREE.Vector3, withFire: boolean) => void): void;
}

const WORLD_SUN_DIR = new THREE.Vector3(44, 52, 18).normalize();

function loadTiledTexture(
  path: string,
  repeatX: number,
  repeatY: number,
  maxAnisotropy = 8
): THREE.Texture {
  const loader = new THREE.TextureLoader();
  const tex = loader.load(path);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function addInkEdges(mesh: THREE.Mesh, thresholdAngle = 38, opacity = 0.34): void {
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: 0x16223e, transparent: true, opacity })
  );
  mesh.add(line);
}

/**
 * Adds subtle procedural specular/roughness variation to road asphalt, plaza stone,
 * and sidewalks so broad ground surfaces catch sunlight naturally under cel shading.
 */
function applyComicSurfaceShader(
  mat: THREE.MeshToonMaterial,
  kind: 'road' | 'plaza' | 'sidewalk'
): THREE.MeshToonMaterial {
  const modeId = kind === 'road' ? 1 : kind === 'plaza' ? 2 : 3;
  mat.customProgramCacheKey = () => `comic_surf_v1_${kind}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = { value: WORLD_SUN_DIR };
    shader.uniforms.uSurfMode = { value: modeId };
    shader.vertexShader =
      `varying vec3 vSurfWorldPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vSurfWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `
      );
    shader.fragmentShader =
      `uniform vec3 uSunDir;\nuniform float uSurfMode;\nvarying vec3 vSurfWorldPos;\n` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 sN = normalize(vNormal);
        vec3 sV = normalize(vViewPosition);
        vec3 sL = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
        vec3 sH = normalize(sL + sV);
        float sNdoth = max(dot(sN, sH), 0.0);

        if (uSurfMode < 1.5) {
          // Asphalt road: subtle glossy tire-track sheen + fine mineral micro-glint
          float trackBand = smoothstep(0.35, 0.85, sin(vSurfWorldPos.x * 0.45) * 0.5 + 0.5) * 0.55 +
                            smoothstep(0.35, 0.85, sin(vSurfWorldPos.z * 0.45) * 0.5 + 0.5) * 0.45;
          float micro = fract(sin(dot(floor(vSurfWorldPos.xz * 6.0), vec2(12.9898, 78.233))) * 43758.5453);
          float specRoad = pow(sNdoth, mix(18.0, 42.0, trackBand)) * (0.08 + 0.10 * trackBand + 0.06 * step(0.84, micro));
          outgoingLight += vec3(0.88, 0.94, 1.0) * specRoad;
        } else {
          // Plaza & sidewalk pavers: gentle polished travertine sheen variation per stone
          float tileVar = fract(sin(dot(floor(vSurfWorldPos.xz * 0.65), vec2(37.1, 91.7))) * 24634.6345);
          float specStone = pow(sNdoth, mix(16.0, 34.0, tileVar)) * (0.06 + 0.09 * tileVar);
          outgoingLight += vec3(1.0, 0.97, 0.88) * specStone;
        }
        #include <opaque_fragment>
        `
      );
  };
  return mat;
}

/**
 * Deterministic PRNG for procedural comic surface textures.
 */
function makeSeededRng(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates seamless stylized comic-book asphalt texture with aggregate grain & subtle weathering.
 */
function createRichRoadTexture(repeatX: number, repeatY: number, maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rnd = makeSeededRng(4201);

  // Rich slate-charcoal asphalt base
  ctx.fillStyle = '#242f42';
  ctx.fillRect(0, 0, size, size);

  // Subtle tonal patches (seamless tiled 3x3 wrap)
  for (let i = 0; i < 65; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 18 + rnd() * 42;
    const shade = rnd() > 0.5 ? 'rgba(54, 68, 92, 0.22)' : 'rgba(18, 24, 36, 0.22)';
    ctx.fillStyle = shade;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Fine mineral aggregate speckles
  for (let i = 0; i < 2400; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const sz = 1 + rnd() * 2.0;
    const bright = rnd();
    ctx.fillStyle =
      bright > 0.78
        ? 'rgba(130, 148, 178, 0.30)'
        : bright > 0.35
          ? 'rgba(72, 86, 112, 0.32)'
          : 'rgba(14, 18, 28, 0.40)';
    ctx.fillRect(x, y, sz, sz);
  }

  // Subtle comic ink hairline cracks (seamless)
  ctx.strokeStyle = 'rgba(12, 16, 28, 0.32)';
  ctx.lineWidth = 1.3;
  for (let c = 0; c < 6; c++) {
    const cx = rnd() * size;
    const cy = rnd() * size;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.moveTo(cx + ox, cy + oy);
        let px = cx;
        let py = cy;
        for (let s = 0; s < 5; s++) {
          px += (rnd() - 0.5) * 28;
          py += (rnd() - 0.5) * 28;
          ctx.lineTo(px + ox, py + oy);
        }
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

/**
 * Generates seamless painterly comic meadow texture with soft mowing bands, clover clusters & tiny wildflowers.
 */
function createRichGrassTexture(repeatX: number, repeatY: number, maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rnd = makeSeededRng(7719);

  // Lush vibrant comic emerald base
  ctx.fillStyle = '#38c254';
  ctx.fillRect(0, 0, size, size);

  // Subtle wide park-lawn mowing bands
  ctx.fillStyle = 'rgba(104, 232, 112, 0.14)';
  for (let b = 0; b < 4; b++) {
    ctx.fillRect(b * (size / 2), 0, size / 4, size);
  }

  // Soft painterly organic sunlit & shaded meadow patches (seamless wrapped)
  for (let i = 0; i < 85; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = 24 + rnd() * 58;
    const col =
      rnd() > 0.45
        ? 'rgba(102, 224, 96, 0.22)'
        : rnd() > 0.2
          ? 'rgba(30, 152, 62, 0.20)'
          : 'rgba(165, 240, 108, 0.14)';
    ctx.fillStyle = col;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Soft stylized grass blade strokes
  for (let i = 0; i < 200; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const dark = rnd() > 0.5;
    ctx.strokeStyle = dark ? 'rgba(20, 108, 42, 0.36)' : 'rgba(155, 248, 124, 0.38)';
    ctx.lineWidth = 1.6;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox - 2.5, y + oy - 6.5);
        ctx.moveTo(x + ox + 2.5, y + oy);
        ctx.lineTo(x + ox + 4.5, y + oy - 6);
        ctx.stroke();
      }
    }
  }

  // Clover patches
  for (let i = 0; i < 65; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    ctx.fillStyle = rnd() > 0.5 ? '#26a846' : '#58df6a';
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(x + ox + Math.cos(a) * 3.5, y + oy + Math.sin(a) * 3.5, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // Tiny scattered meadow blossoms (white & buttercup)
  for (let i = 0; i < 42; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const isYellow = rnd() > 0.6;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.fillStyle = isYellow ? '#ffe45e' : '#fffdf0';
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff9c3b';
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, 1.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

/**
 * Generates seamless warm travertine & slate-trimmed plaza tilework texture.
 */
function createRichPlazaTexture(repeatX: number, repeatY: number, maxAnisotropy = 8): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rnd = makeSeededRng(9012);

  // Grout background
  ctx.fillStyle = '#6a6052';
  ctx.fillRect(0, 0, size, size);

  const cols = 4;
  const rows = 8;
  const cellW = size / cols;
  const cellH = size / rows;
  const tones = ['#efe5cf', '#e8dcc2', '#f4ecd8', '#dfd0b4', '#eadcc4'];

  for (let r = 0; r < rows; r++) {
    const stagger = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const tx = c * cellW + stagger;
      const ty = r * cellH;
      const tone = tones[Math.floor(rnd() * tones.length)];
      const pad = 3;

      ctx.fillStyle = tone;
      ctx.fillRect(tx + pad, ty + pad, cellW - pad * 2, cellH - pad * 2);

      // Top-left warm sunlit bevel highlight
      ctx.fillStyle = 'rgba(255, 252, 240, 0.48)';
      ctx.fillRect(tx + pad, ty + pad, cellW - pad * 2, 3);
      ctx.fillRect(tx + pad, ty + pad, 3, cellH - pad * 2);

      // Bottom-right subtle shadow edge
      ctx.fillStyle = 'rgba(56, 48, 38, 0.22)';
      ctx.fillRect(tx + pad, ty + cellH - pad - 3, cellW - pad * 2, 3);

      // Comic ink outline per paver
      ctx.strokeStyle = '#222836';
      ctx.lineWidth = 2.0;
      ctx.strokeRect(tx + pad, ty + pad, cellW - pad * 2, cellH - pad * 2);

      // Subtle stone grain flecks
      for (let g = 0; g < 6; g++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(90,78,60,0.14)';
        ctx.fillRect(tx + pad + 6 + rnd() * (cellW - 18), ty + pad + 6 + rnd() * (cellH - 18), 3, 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

/**
 * Generates distant skyscraper facade texture with subtle lit window patterns & mullions.
 */
function createSkylineFacadeTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rnd = makeSeededRng(3307);

  // Cool atmospheric steel-blue curtain wall base
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#5a7cb2');
  bg.addColorStop(0.5, '#46679c');
  bg.addColorStop(1, '#36507d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cols = 16;
  const rows = 24;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 0; r < rows; r++) {
    const floorLitBias = r % 5 === 0 ? 0.52 : 0.26;
    for (let c = 0; c < cols; c++) {
      const x = c * cw + 3;
      const y = r * rh + 3;
      const ww = cw - 6;
      const wh = rh - 6;
      const roll = rnd();
      if (roll < floorLitBias * 0.58) {
        ctx.fillStyle = rnd() > 0.4 ? '#ffe49e' : '#ffd278';
      } else if (roll < floorLitBias) {
        ctx.fillStyle = '#9ee7ff';
      } else {
        ctx.fillStyle = rnd() > 0.5 ? '#5b82bd' : '#3d5c8f';
      }
      ctx.fillRect(x, y, ww, wh);
    }
    ctx.fillStyle = 'rgba(26, 38, 64, 0.55)';
    ctx.fillRect(0, r * rh, w, 2);
  }

  ctx.fillStyle = 'rgba(24, 34, 58, 0.45)';
  for (let c = 0; c < cols; c++) {
    ctx.fillRect(c * cw, 0, 2, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates colorful comic streetlamp & rooftop pennant banner textures.
 */
function createBannerTexture(team: Team, index: number, armor: THREE.Texture): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);
  const {colorHex, accentHex: emblemHex} = teams[team][order[index]];
  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 128, 256);

  ctx.strokeStyle = '#101422';
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 116, 244);

  const [x,top,r,bottom] = helmets[team][index];
  ctx.save();
  ctx.beginPath();
  ctx.arc(64, 87, 51, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(armor.image as HTMLImageElement, x-66, (top+bottom)/2-66, 132,132, 13,36,102,102);
  ctx.restore();
  ctx.lineWidth=4;
  ctx.strokeStyle=emblemHex;
  ctx.stroke();
  ctx.textAlign='center';
  ctx.font='28px Bangers';
  ctx.fillStyle='#fff';
  ctx.shadowColor='#000';
  ctx.shadowBlur=5;
  ctx.fillText('POWER',64,184);
  ctx.fillText(team.toUpperCase(),64,214);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft warm radial light-pool texture placed under streetlamps.
 */
function createLightPoolTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 224, 130, 0.68)');
  grad.addColorStop(0.45, 'rgba(255, 198, 92, 0.28)');
  grad.addColorStop(1, 'rgba(255, 180, 70, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates crisp striped comic-book storefront canopy & umbrella texture.
 */
function createStripedAwningTexture(mainHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const stripes = 8;
  const w = canvas.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? mainHex : '#fff9ee';
    ctx.fillRect(i * w, 0, w, canvas.height);
  }
  ctx.strokeStyle = '#111522';
  ctx.lineWidth = 4;
  for (let i = 0; i <= stripes; i++) {
    ctx.beginPath();
    ctx.moveTo(i * w, 0);
    ctx.lineTo(i * w, canvas.height);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(16, 22, 42, 0.16)';
  ctx.fillRect(0, canvas.height - 22, canvas.width, 22);
  ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Generates crisp comic-book rooftop billboard graphics with original town shop names.
 */
function createBillboardTexture(label: string, bgHex: string, fgHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let x = 18; x < 500; x += 26) {
    for (let y = 18; y < 240; y += 26) {
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.strokeStyle = '#101422';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 22, 468, 212);

  ctx.fillStyle = fgHex;
  ctx.strokeStyle = '#101422';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(82, 142, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  for (const [dx, dy] of [[-26, -34], [-9, -44], [11, -44], [27, -34]]) {
    ctx.beginPath();
    ctx.arc(82 + dx, 142 + dy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.font = 'bold 64px Bangers, Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#101422';
  ctx.strokeText(label, 304, 134);
  ctx.fillStyle = fgHex;
  ctx.fillText(label, 304, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates glowing storefront neon signs for ground-floor shop fronts.
 */
function createNeonSignTexture(label: string, neonHex: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d1324';
  ctx.fillRect(0, 0, 512, 128);

  // Double neon border tube
  ctx.strokeStyle = neonHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 108);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 472, 88);

  ctx.font = 'bold 58px Bangers, Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = neonHex;
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, 256, 66);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = neonHex;
  ctx.lineWidth = 2.5;
  ctx.strokeText(label, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates Central Plaza golden star-paw medallion inlay texture with metallic bevel accents.
 */
function createPlazaMedallionTexture(maxAnisotropy = 8): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e7decb';
  ctx.fillRect(0, 0, 512, 512);

  ctx.beginPath();
  ctx.arc(256, 256, 246, 0, Math.PI * 2);
  ctx.fillStyle = '#1f2b4a';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#101422';
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 216, 59, 0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 218, 256 + Math.sin(a) * 218);
    ctx.lineTo(256 + Math.cos(a) * 240, 256 + Math.sin(a) * 240);
    ctx.stroke();
  }

  const goldGrad = ctx.createLinearGradient(60, 60, 452, 452);
  goldGrad.addColorStop(0, '#ffe875');
  goldGrad.addColorStop(0.5, '#f6c324');
  goldGrad.addColorStop(1, '#d99814');
  ctx.beginPath();
  ctx.arc(256, 256, 214, 0, Math.PI * 2);
  ctx.fillStyle = goldGrad;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#101422';
  ctx.stroke();

  const redGrad = ctx.createRadialGradient(256, 256, 20, 256, 256, 186);
  redGrad.addColorStop(0, '#ea3538');
  redGrad.addColorStop(1, '#a91c22');
  ctx.beginPath();
  ctx.arc(256, 256, 186, 0, Math.PI * 2);
  ctx.fillStyle = redGrad;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#101422';
  ctx.stroke();

  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 168 : 76;
    const x = 256 + Math.cos(a) * r;
    const y = 256 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffd83b';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#101422';
  ctx.stroke();

  ctx.fillStyle = '#18223d';
  ctx.beginPath();
  ctx.ellipse(256, 276, 40, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [dx, dy] of [[-44, -36], [-16, -54], [16, -54], [44, -36]]) {
    ctx.beginPath();
    ctx.arc(256 + dx, 276 + dy, 15, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates soft radial dappled ground shadow texture for park trees.
 */
function createDappledShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(14, 26, 52, 0.48)');
  grad.addColorStop(0.65, 'rgba(14, 26, 52, 0.28)');
  grad.addColorStop(1, 'rgba(14, 26, 52, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  ctx.globalCompositeOperation = 'destination-out';
  for (const [sx, sy, sr] of [[42, 48, 8], [84, 52, 7], [60, 84, 9], [78, 76, 6]]) {
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface ComicSkyUniforms {
  topColor: { value: THREE.Color };
  midColor: { value: THREE.Color };
  horizonColor: { value: THREE.Color };
  sunGlowColor: { value: THREE.Color };
  cloudTopColor: { value: THREE.Color };
  cloudShadeColor: { value: THREE.Color };
  sunDir: { value: THREE.Vector3 };
  moonDir: { value: THREE.Vector3 };
  sunVisibility: { value: number };
  moonVisibility: { value: number };
  starOpacity: { value: number };
  nightMix: { value: number };
  uTime: { value: number };
}

/**
 * Dynamic Day-Night 3D Stylized Sky Dome with smooth dawn/day/sunset/night gradients,
 * animated Sun & Moon arcs, twinkling starfield, subtle zenith halftone, and tinted cumulus clouds.
 */
function createComicSkyDome(): { mesh: THREE.Mesh; uniforms: ComicSkyUniforms } {
  const skyGeo = new THREE.SphereGeometry(355, 48, 32);
  const uniforms: ComicSkyUniforms = {
    topColor: { value: new THREE.Color(0x116ad4) },
    midColor: { value: new THREE.Color(0x46b0f5) },
    horizonColor: { value: new THREE.Color(0xbce6ff) },
    sunGlowColor: { value: new THREE.Color(0xfff1be) },
    cloudTopColor: { value: new THREE.Color(0xffffff) },
    cloudShadeColor: { value: new THREE.Color(0x8db2d6) },
    sunDir: { value: WORLD_SUN_DIR.clone() },
    moonDir: { value: WORLD_SUN_DIR.clone().negate() },
    sunVisibility: { value: 1.0 },
    moonVisibility: { value: 0.0 },
    starOpacity: { value: 0.0 },
    nightMix: { value: 0.0 },
    uTime: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunGlowColor;
      uniform vec3 cloudTopColor;
      uniform vec3 cloudShadeColor;
      uniform vec3 sunDir;
      uniform vec3 moonDir;
      uniform float sunVisibility;
      uniform float moonVisibility;
      uniform float starOpacity;
      uniform float nightMix;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);

        // Luminous animated-film sky gradient seamlessly matching horizon fog
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.25, h));
        col = mix(col, topColor, smoothstep(0.24, 0.80, h));

        // Warm azimuth horizon glow toward active Sun (heightened during Dawn & Golden Hour!)
        vec2 dirXZ = normalize(dir.xz + vec2(0.0001));
        vec2 sunXZ = normalize(sunDir.xz + vec2(0.0001));
        float sunAzGlow = pow(max(dot(dirXZ, sunXZ), 0.0), 2.3) * sunVisibility;
        col += sunGlowColor * sunAzGlow * (1.0 - smoothstep(0.0, 0.36, h)) * 0.28;

        // Ultra-subtle stylized halftone whisper near high daytime zenith
        vec2 skyUv = vec2(atan(dir.z, dir.x) * 44.0, h * 88.0);
        vec2 hCell = fract(skyUv) - 0.5;
        float hDot = 1.0 - smoothstep(0.16, 0.24, length(hCell));
        float hFade = smoothstep(0.46, 0.84, h) * (1.0 - nightMix * 0.72);
        col = mix(col, col * 0.94, hDot * hFade * 0.20);

        // Twinkling Procedural Night Starfield (sharp sparkling stars in two scales)
        if (starOpacity > 0.01 && h > 0.06) {
          float starFade = smoothstep(0.08, 0.34, h) * starOpacity;
          vec2 domeUv = vec2(atan(dir.z, dir.x) / 6.283185 + 0.5, acos(clamp(dir.y, -1.0, 1.0)) / 3.14159);

          // Primary bright stars
          vec2 g1 = domeUv * vec2(150.0, 75.0);
          vec2 id1 = floor(g1);
          vec2 gv1 = fract(g1) - 0.5;
          float rnd1 = hash21(id1);
          if (rnd1 > 0.942) {
            vec2 offset = vec2(hash21(id1 + 17.3) - 0.5, hash21(id1 + 43.1) - 0.5) * 0.52;
            float d = length(gv1 - offset);
            float twinkle = 0.62 + 0.38 * sin(uTime * (2.2 + rnd1 * 5.0) + rnd1 * 62.0);
            float star = (1.0 - smoothstep(0.02, 0.14, d)) * twinkle;
            vec3 starTint = mix(vec3(0.82, 0.91, 1.0), vec3(1.0, 0.93, 0.76), fract(rnd1 * 31.7));
            col += starTint * star * starFade * 1.15;
          }

          // Secondary fine star dust
          vec2 g2 = domeUv * vec2(260.0, 130.0);
          vec2 id2 = floor(g2);
          vec2 gv2 = fract(g2) - 0.5;
          float rnd2 = hash21(id2 + 91.7);
          if (rnd2 > 0.955) {
            float d2 = length(gv2);
            float tw2 = 0.55 + 0.45 * cos(uTime * 3.1 + rnd2 * 40.0);
            float s2 = (1.0 - smoothstep(0.02, 0.13, d2)) * tw2;
            col += vec3(0.75, 0.87, 1.0) * s2 * starFade * 0.68;
          }
        }

        // Radiant Sun Disc + Soft Golden Halo + Subtle Diagonal Sunbeams
        if (sunVisibility > 0.01) {
          float sunAmt = max(dot(dir, normalize(sunDir)), 0.0);
          float sunDisc = smoothstep(0.9952, 0.9970, sunAmt);
          float sunHalo = pow(sunAmt, 22.0) * 0.44 + smoothstep(0.96, 0.995, sunAmt) * 0.24;
          float rayAngle = atan(dir.y - sunDir.y, dir.x - sunDir.x);
          float sunRays = (sin(rayAngle * 10.0 + uTime * 0.15) * 0.5 + 0.5) * pow(sunAmt, 14.0) * 0.09;
          col += sunGlowColor * (sunHalo + sunRays) * sunVisibility;
          col = mix(col, mix(sunGlowColor, vec3(1.0, 0.99, 0.92), 0.7) * 1.12, sunDisc * sunVisibility);
        }

        // Luminous Crescent / Full Hero Moon Disc + Soft Silver-Blue Lunar Halo
        if (moonVisibility > 0.01) {
          vec3 mDir = normalize(moonDir);
          float moonAmt = max(dot(dir, mDir), 0.0);
          float moonDisc = smoothstep(0.9956, 0.9968, moonAmt);
          float moonHalo = pow(moonAmt, 38.0) * 0.34 + pow(moonAmt, 8.0) * 0.10;
          // Subtle stylized lunar surface shading
          float crater = valueNoise(vec2(dir.x * 58.0 + dir.z * 32.0, dir.y * 58.0));
          vec3 moonCol = mix(vec3(0.78, 0.88, 1.0), vec3(0.96, 0.98, 1.0), smoothstep(0.30, 0.75, crater));
          col += vec3(0.54, 0.76, 1.0) * moonHalo * moonVisibility;
          col = mix(col, moonCol * 1.08, moonDisc * moonVisibility);
        }

        // Soft painterly distant cumulus cloud deck along horizon (dynamically tinted by time of day)
        float az = atan(dir.z, dir.x) + uTime * 0.006;
        float cWave =
          valueNoise(vec2(az * 3.6, 1.3)) * 0.52 +
          valueNoise(vec2(az * 7.8 + 4.1, 2.7)) * 0.32 +
          valueNoise(vec2(az * 15.0, 5.1)) * 0.16;
        float cloudTop = 0.07 + cWave * 0.145;
        float cloudBot = 0.015;
        float cloudMask = smoothstep(cloudBot, cloudBot + 0.022, h) * (1.0 - smoothstep(cloudTop - 0.02, cloudTop + 0.012, h));
        float cloudShade = smoothstep(0.025, cloudTop, h);
        vec3 cloudCol = mix(cloudShadeColor, cloudTopColor, smoothstep(0.18, 0.62, cloudShade));
        cloudCol += sunGlowColor * sunAzGlow * cloudShade * 0.18;
        col = mix(col, cloudCol, cloudMask * mix(0.84, 0.56, nightMix));

        // High wispy cirrus bands
        float uNoise = valueNoise(vec2((az - uTime * 0.004) * 4.2 + 9.2, h * 15.0));
        float uMask = smoothstep(0.58, 0.68, uNoise) * smoothstep(0.18, 0.30, h) * (1.0 - smoothstep(0.48, 0.62, h));
        col = mix(col, cloudTopColor, uMask * mix(0.62, 0.24, nightMix));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mesh: new THREE.Mesh(skyGeo, skyMat), uniforms };
}

/**
 * Luminous Backlit Stylized Cumulus Cloud Material (warm cream tops, airy sky-blue underside,
 * golden silver-lining rim toward the sun — zero dark grey polyhedron shading!).
 */
function createStylizedCloudMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: WORLD_SUN_DIR.clone() },
      uTopColor: { value: new THREE.Color(0xfffef8) },
      uShadeColor: { value: new THREE.Color(0xc2e2ff) },
      uRimColor: { value: new THREE.Color(0xffe9b5) },
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uTopColor;
      uniform vec3 uShadeColor;
      uniform vec3 uRimColor;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 v = normalize(cameraPosition - vWorldPos);
        float ndotl = dot(n, normalize(uSunDir)) * 0.5 + 0.5;
        float upMix = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
        float lit = smoothstep(0.24, 0.78, ndotl * 0.62 + upMix * 0.48);
        vec3 col = mix(uShadeColor, uTopColor, lit);
        float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.2);
        col += uRimColor * rim * 0.24;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Shimmering Animated GLSL Ocean Bay Water surrounding the island metropolis.
 */
function createOceanBayMaterial(): { mat: THREE.ShaderMaterial; uTime: { value: number } } {
  const uTime = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime,
      uSunDir: { value: WORLD_SUN_DIR.clone() },
      uDeep: { value: new THREE.Color(0x1680d4) },
      uMid: { value: new THREE.Color(0x28b6f6) },
      uHorizon: { value: new THREE.Color(0xc8ecff) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uDeep;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      varying vec3 vWorldPos;
      void main() {
        vec2 p = vWorldPos.xz;
        float waveA = sin(p.x * 0.14 + uTime * 1.4 + sin(p.y * 0.09) * 1.4);
        float waveB = cos(p.y * 0.18 - uTime * 1.15 + cos(p.x * 0.07) * 1.2);
        float w = smoothstep(-0.3, 0.65, waveA * 0.55 + waveB * 0.45);
        vec3 col = mix(uDeep, uMid, w);

        // Stylized foam ribbon near harbor seawall (±140m)
        float edgeDist = max(abs(p.x), abs(p.y)) - 140.0;
        float shoreFoam = (1.0 - smoothstep(0.0, 6.5, edgeDist)) * (0.55 + 0.45 * sin(edgeDist * 1.6 - uTime * 3.0));
        col = mix(col, vec3(0.92, 0.99, 1.0), clamp(shoreFoam * 0.72, 0.0, 1.0));

        // Sunlit dancing wave glints
        float glint = smoothstep(0.86, 0.98, sin(p.x * 0.55 + uTime * 2.2) * cos(p.y * 0.52 - uTime * 1.9));
        col += vec3(1.0, 0.96, 0.80) * glint * 0.35;

        // Atmospheric distance fade into horizon sky
        float dist = length(p);
        float fogMix = smoothstep(148.0, 325.0, dist);
        col = mix(col, uHorizon, fogMix);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mat, uTime };
}

/**
 * Animated GLSL Comic Fountain Water Shader (dual concentric ripples, caustic shimmer, HDR sun glints).
 */
function createFountainWaterMaterial(): { mat: THREE.ShaderMaterial; uTime: { value: number } } {
  const uTime = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime,
      uDeepColor: { value: new THREE.Color(0x0a84d6) },
      uShallowColor: { value: new THREE.Color(0x4be6ff) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vPos;
      void main() {
        vPos = position.xz;
        vec3 p = position;
        float r = length(p.xz);
        p.y += sin(r * 6.0 - uTime * 4.6) * 0.04 + cos(p.x * 4.2 + uTime * 3.1) * 0.015;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      varying vec2 vPos;
      void main() {
        float r = length(vPos);
        float angle = atan(vPos.y, vPos.x);
        float rippleA = sin(r * 9.0 - uTime * 5.0);
        float rippleB = cos(r * 5.5 - uTime * 3.4 + sin(angle * 4.0) * 0.5);
        float celBand = smoothstep(-0.08, 0.22, rippleA * 0.65 + rippleB * 0.35);
        vec3 col = mix(uDeepColor, uShallowColor, celBand * 0.72 + 0.24);

        // Stylized caustic web shimmer
        float caustic = sin(vPos.x * 4.5 + uTime * 2.2) * sin(vPos.y * 4.5 - uTime * 1.9);
        col += vec3(0.22, 0.55, 0.65) * smoothstep(0.55, 0.85, caustic);

        // Concentric crisp comic foam rings & bright HDR sun sparkles
        float foamCenter = 1.0 - smoothstep(0.45, 0.92, r);
        float foamRing = smoothstep(0.68, 0.88, sin(r * 6.5 - uTime * 4.0));
        float sparkleRaw = sin(vPos.x * 13.0 + uTime * 3.6) * cos(vPos.y * 13.0 - uTime * 3.1);
        float sparkles = smoothstep(0.90, 0.97, sparkleRaw);
        col = mix(col, vec3(0.95, 0.99, 1.0), clamp(foamCenter * 0.85 + foamRing * 0.45, 0.0, 1.0));
        col += vec3(1.15, 1.25, 1.35) * sparkles;

        gl_FragColor = vec4(col, 0.93);
      }
    `,
  });
  return { mat, uTime };
}

export function buildTownWorld(models: LoadedModels, maxAnisotropy = 8, dogArmor?: THREE.Texture): TownWorld {
  const group = new THREE.Group();
  const buildings: BuildingBox[] = [];
  const props: DestructibleProp[] = [];
  const rings: CollectibleRing[] = [];
  let nextPropId = 1;

  interface FlyingPropAnim {
    prop: DestructibleProp;
    vel: THREE.Vector3;
    rotVel: THREE.Vector3;
    life: number;
  }
  const flyingProps: FlyingPropAnim[] = [];
  const propOrigTransform = new Map<number, { pos: THREE.Vector3; rot: THREE.Euler }>();

  function registerProp(
    kind: PropKind,
    pos: THREE.Vector3,
    radius: number,
    height: number,
    maxHp: number,
    color: number,
    mesh: THREE.Object3D,
    shadow?: THREE.Object3D,
    extraMeshes?: THREE.Object3D[]
  ): DestructibleProp {
    const id = nextPropId++;
    const p: DestructibleProp = {
      id,
      kind,
      pos: pos.clone(),
      radius,
      height,
      hp: maxHp,
      maxHp,
      destroyed: false,
      hitFlash: 0,
      color,
      mesh,
      shadow,
      extraMeshes,
    };
    props.push(p);
    propOrigTransform.set(id, { pos: mesh.position.clone(), rot: mesh.rotation.clone() });
    return p;
  }
  const bounds = 138;
  const grad = getComicGradientMap();

  const driftingClouds: Array<{ obj: THREE.Object3D; basePos: THREE.Vector3; speed: number; phase: number }> = [];
  const spinningFans: THREE.Object3D[] = [];
  const blinkingBeacons: Array<{ mat: THREE.MeshBasicMaterial; phase: number }> = [];
  const animatedWaterJets: THREE.Object3D[] = [];

  // 0. Luminous Sky Dome & Soft Backlit Cumulus Clouds (zero dark grey polyhedron shading!)
  const sky = createComicSkyDome();
  group.add(sky.mesh);

  const cloudMat = createStylizedCloudMaterial();
  const cloudGeoCache = [
    new THREE.IcosahedronGeometry(7.2, 2),
    new THREE.IcosahedronGeometry(5.4, 2),
    new THREE.IcosahedronGeometry(5.8, 2),
    new THREE.IcosahedronGeometry(4.8, 2),
    new THREE.IcosahedronGeometry(4.0, 2),
  ];
  const cloudCoords: Array<[number, number, number, number]> = [
    [-86, 52, -102, 1.45],
    [4, 56, -124, 1.9],
    [88, 50, -92, 1.35],
    [-112, 52, 20, 1.5],
    [114, 54, 28, 1.4],
    [-58, 58, 108, 1.55],
    [60, 52, 112, 1.35],
    [-46, 48, -60, 1.15],
    [48, 49, -56, 1.2],
  ];
  cloudCoords.forEach(([cx, cy, cz, cs], ci) => {
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    const puffs: Array<[number, number, number, number]> = [
      [0, 0, 0, 0],
      [-5.6, -1.0, 0.8, 1],
      [6.0, -0.8, -0.7, 2],
      [1.2, 2.6, 0.3, 3],
      [-2.8, 1.6, -1.0, 4],
    ];
    for (const [px, py, pz, gIdx] of puffs) {
      const puff = new THREE.Mesh(cloudGeoCache[gIdx], cloudMat);
      puff.position.set(px * cs, py * cs, pz * cs);
      puff.scale.set(cs * 1.12, cs * 0.62, cs * 0.95);
      cg.add(puff);
    }
    group.add(cg);
    driftingClouds.push({
      obj: cg,
      basePos: new THREE.Vector3(cx, cy, cz),
      speed: 0.45 + (ci % 3) * 0.18,
      phase: ci * 1.4,
    });
  });

  // 1. Overhauled High-Craft City Asphalt Ground (stylized PBR asphalt catching sunlit road sheen)
  const roadTex = createOverhauledRoadTexture();
  roadTex.anisotropy = maxAnisotropy;
  const roadBump = createRoadBumpTexture();
  const groundMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    bumpMap: roadBump,
    bumpScale: 0.045,
    color: 0xeef3fa,
    roughness: 0.78,
    metalness: 0.08,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(282, 282), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // 2. Overhauled Painterly Central Park Meadow & Ornate Travertine Walkways
  const grassTex = createOverhauledGrassTexture();
  grassTex.anisotropy = maxAnisotropy;
  const parkMat = new THREE.MeshToonMaterial({
    map: grassTex,
    color: 0xdff6dd,
    gradientMap: grad,
  });
  const park = new THREE.Mesh(new THREE.BoxGeometry(52, 0.25, 52), parkMat);
  park.position.set(0, 0.12, -16);
  park.receiveShadow = true;
  addInkEdges(park, 40);
  group.add(park);

  const curbMat = new THREE.MeshToonMaterial({ color: 0xf0e6d2, gradientMap: grad });
  const parkCurb = new THREE.Mesh(new THREE.BoxGeometry(53.8, 0.18, 53.8), curbMat);
  parkCurb.position.set(0, 0.09, -16);
  parkCurb.receiveShadow = true;
  addInkEdges(parkCurb, 45);
  group.add(parkCurb);

  const sidewalkTex = createOverhauledPlazaTexture();
  sidewalkTex.anisotropy = maxAnisotropy;
  const sidewalkMat = applyComicSurfaceShader(
    new THREE.MeshToonMaterial({ map: sidewalkTex, gradientMap: grad }),
    'sidewalk'
  );

  const pathNS = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.27, 52), sidewalkMat);
  pathNS.position.set(0, 0.135, -16);
  pathNS.receiveShadow = true;
  const pathEW = new THREE.Mesh(new THREE.BoxGeometry(52, 0.27, 5.8), sidewalkMat);
  pathEW.position.set(0, 0.135, -16);
  pathEW.receiveShadow = true;
  const fountainCircle = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.8, 0.28, 24), sidewalkMat);
  fountainCircle.position.set(0, 0.14, -16);
  fountainCircle.receiveShadow = true;
  addInkEdges(fountainCircle, 45);
  group.add(pathNS, pathEW, fountainCircle);

  // Low Park Stone Bollards & Iron Fence Rails around park perimeter (4 wide entrances)
  const ironMat = new THREE.MeshToonMaterial({ color: 0x22293b, gradientMap: grad });
  const postGeo = new THREE.BoxGeometry(0.55, 0.95, 0.55);
  const postCapGeo = new THREE.BoxGeometry(0.66, 0.16, 0.66);
  for (const sideZ of [-42.2, 10.2]) {
    for (let x = -25; x <= 25; x += 5) {
      if (Math.abs(x) < 4.5) continue;
      const post = new THREE.Mesh(postGeo, curbMat);
      post.position.set(x, 0.48, sideZ);
      post.castShadow = true;
      addInkEdges(post, 35);
      const cap = new THREE.Mesh(postCapGeo, curbMat);
      cap.position.set(x, 0.98, sideZ);
      group.add(post, cap);
      if (x < 25 && Math.abs(x + 2.5) > 4.5) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.14, 0.14), ironMat);
        rail.position.set(x + 2.5, 0.68, sideZ);
        group.add(rail);
      }
    }
  }
  for (const sideX of [-26.2, 26.2]) {
    for (let z = -40; z <= 8; z += 6) {
      if (Math.abs(z + 16) < 4.5) continue;
      const post = new THREE.Mesh(postGeo, curbMat);
      post.position.set(sideX, 0.48, z);
      post.castShadow = true;
      addInkEdges(post, 35);
      const cap = new THREE.Mesh(postCapGeo, curbMat);
      cap.position.set(sideX, 0.98, z);
      group.add(post, cap);
      if (z < 8 && Math.abs(z + 3 + 16) > 4.5) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 5.6), ironMat);
        rail.position.set(sideX, 0.68, z + 3);
        group.add(rail);
      }
    }
  }

  // Instanced Wind-Swaying Soft Meadow Grass Clusters (curved low-profile blades)
  const grassTimeUniform = { value: 0 };
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.075, 0);
  bladeShape.lineTo(0.075, 0);
  bladeShape.quadraticCurveTo(0.08, 0.14, 0.025, 0.24);
  bladeShape.quadraticCurveTo(-0.015, 0.16, -0.075, 0);
  const tuftBladeA = new THREE.ShapeGeometry(bladeShape, 3);
  const tuftBladeB = tuftBladeA.clone();
  tuftBladeB.rotateY(Math.PI * 0.66);
  const tuftBladeC = tuftBladeA.clone();
  tuftBladeC.rotateY(-Math.PI * 0.66);
  const tuftGeo = mergeSimplePlanes([tuftBladeA, tuftBladeB, tuftBladeC]);
  const grassTuftMat = new THREE.MeshToonMaterial({
    color: 0x3ecc5a,
    gradientMap: grad,
    side: THREE.DoubleSide,
  });
  grassTuftMat.customProgramCacheKey = () => 'grass_tuft_wind_v2';
  grassTuftMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassTimeUniform;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float hFrac = clamp(position.y / 0.24, 0.0, 1.0);
        vec4 wPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        transformed.x += sin(uTime * 2.5 + wPos.x * 0.42 + wPos.z * 0.35) * 0.07 * hFrac;
        transformed.z += cos(uTime * 2.0 + wPos.z * 0.38) * 0.045 * hFrac;
        `
      );
  };

  const tuftPositions: Array<[number, number, number]> = [];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 460; i++) {
    const gx = (rand() - 0.5) * 48;
    const gz = -16 + (rand() - 0.5) * 48;
    if (Math.abs(gx) < 3.6 || Math.abs(gz + 16) < 3.6) continue;
    if (Math.hypot(gx, gz + 16) < 9.3) continue;
    tuftPositions.push([gx, gz, 0.72 + rand() * 0.55]);
  }
  const grassInst = new THREE.InstancedMesh(tuftGeo, grassTuftMat, tuftPositions.length);
  const dummy = new THREE.Object3D();
  const tuftTint = new THREE.Color();
  tuftPositions.forEach(([gx, gz, gs], idx) => {
    dummy.position.set(gx, 0.24, gz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(gs, gs * (0.8 + rand() * 0.35), gs);
    dummy.updateMatrix();
    grassInst.setMatrixAt(idx, dummy.matrix);
    tuftTint.setHSL(0.34 + (rand() - 0.5) * 0.03, 0.68, 0.44 + rand() * 0.12);
    grassInst.setColorAt(idx, tuftTint);
  });
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  group.add(grassInst);

  // Central Plaza Pad + Curb + Hero Star-Paw Medallion (spawn sightline landmark)
  const plazaTex = createRichPlazaTexture(5, 4, maxAnisotropy);
  const plazaMat = applyComicSurfaceShader(
    new THREE.MeshToonMaterial({ map: plazaTex, gradientMap: grad }),
    'plaza'
  );
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(26, 0.28, 22), plazaMat);
  plaza.position.set(0, 0.14, 22);
  plaza.receiveShadow = true;
  addInkEdges(plaza, 40);
  group.add(plaza);

  const plazaCurb = new THREE.Mesh(new THREE.BoxGeometry(27.2, 0.16, 23.2), curbMat);
  plazaCurb.position.set(0, 0.08, 22);
  plazaCurb.receiveShadow = true;
  addInkEdges(plazaCurb, 45);
  group.add(plazaCurb);

  const medallionMat = applyComicSurfaceShader(
    new THREE.MeshToonMaterial({
      map: createOverhauledMedallionTexture(),
      gradientMap: grad,
    }),
    'plaza'
  );
  const medallion = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.7, 0.05, 32), medallionMat);
  medallion.position.set(0, 0.295, 22);
  medallion.receiveShadow = true;
  addInkEdges(medallion, 45);
  group.add(medallion);

  // Sculpted Golden Cat Fountain Monument in Central Park + Sleek Animated GLSL Water & Spray Plume
  const fountain = models.props.fountain.clone();
  fountain.position.set(0, 0.28, -16);
  const waterShader = createFountainWaterMaterial();
  fountain.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o.name === 'WaterPool') {
      (o as THREE.Mesh).material = waterShader.mat;
      o.position.y += 0.04;
    }
  });
  group.add(fountain);

  // Sleek translucent fountain spray jets + sparkling droplets
  const sprayMat = new THREE.MeshBasicMaterial({
    color: 0xaef7ff,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const plumeGroup = new THREE.Group();
  plumeGroup.position.set(0, 3.05, -16);
  const plumeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 1.35, 10, 1, true), sprayMat);
  plumeCore.position.y = 0.55;
  plumeGroup.add(plumeCore);
  for (let j = 0; j < 6; j++) {
    const a = (j / 6) * Math.PI * 2;
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.032, 6, 14, Math.PI * 0.7), sprayMat);
    arc.position.set(Math.cos(a) * 0.36, -0.35, Math.sin(a) * 0.36);
    arc.rotation.y = -a;
    arc.rotation.z = 0.22;
    plumeGroup.add(arc);
  }
  group.add(plumeGroup);
  animatedWaterJets.push(plumeGroup);

  const dropletCount = 28;
  const dropletGeo = new THREE.OctahedronGeometry(0.08, 0);
  const dropletMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xd2fbff).multiplyScalar(1.38),
    transparent: true,
    opacity: 0.85,
  });
  const dropletInst = new THREE.InstancedMesh(dropletGeo, dropletMat, dropletCount);
  group.add(dropletInst);
  registerProp('fountain', new THREE.Vector3(0, 0.28, -16), 3.4, 3.8, 180, 0xd8cdb8, fountain, undefined, [plumeGroup, dropletInst]);

  // Rich Road Markings: Double-Yellow Centerlines, Dashed Lanes, Crosswalks, Stop Bars, Turn Arrows & Storm Drains
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xefc636 });
  const whiteStripeMat = new THREE.MeshBasicMaterial({ color: 0xe4e9f4 });
  for (let i = -112; i <= 112; i += 10) {
    if (Math.abs(i + 16) < 29 || (i > 10 && i < 34)) continue;
    for (const offX of [-0.28, 0.28]) {
      const d1 = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 5.2), stripeMat);
      d1.rotation.x = -Math.PI / 2;
      d1.position.set(offX, 0.03, i);
      group.add(d1);
    }
  }
  for (let i = -112; i <= 112; i += 10) {
    if (Math.abs(i) < 16) continue;
    for (const offZ of [-0.26, 0.26]) {
      const d2 = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.22), stripeMat);
      d2.rotation.x = -Math.PI / 2;
      d2.position.set(i, 0.03, 14 + offZ);
      group.add(d2);
      const d3 = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.22), stripeMat);
      d3.rotation.x = -Math.PI / 2;
      d3.position.set(i, 0.03, 49 + offZ);
      group.add(d3);
    }
  }
  // White dashed outer lane lines along North-South side avenues (x = ±30)
  for (let z = -100; z <= 100; z += 9) {
    if ((z > 8 && z < 20) || (z > 43 && z < 55) || (z > -54 && z < -42)) continue;
    for (const ax of [-29.5, 29.5]) {
      const dl = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 4.0), whiteStripeMat);
      dl.rotation.x = -Math.PI / 2;
      dl.position.set(ax, 0.03, z);
      group.add(dl);
    }
  }

  // Crosswalks
  for (let x = -7; x <= 7; x += 2.2) {
    const cw = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 3.6), whiteStripeMat);
    cw.rotation.x = -Math.PI / 2;
    cw.position.set(x, 0.04, 10.2);
    group.add(cw);
  }
  for (let z = 16; z <= 28; z += 2.2) {
    for (const cx of [-16, 16]) {
      const cw = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.05), whiteStripeMat);
      cw.rotation.x = -Math.PI / 2;
      cw.position.set(cx, 0.04, z);
      group.add(cw);
    }
  }
  // White stop bars & painted directional lane arrows
  for (const [sbx, sbz, sbw, sbd] of [
    [-19.5, 22, 0.48, 12.5],
    [19.5, 22, 0.48, 12.5],
    [0, 36.5, 11.0, 0.48],
    [0, -44.8, 11.0, 0.48],
  ]) {
    const sb = new THREE.Mesh(new THREE.PlaneGeometry(sbw, sbd), whiteStripeMat);
    sb.rotation.x = -Math.PI / 2;
    sb.position.set(sbx, 0.035, sbz);
    group.add(sb);
  }

  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(-0.22, -1.0);
  arrowShape.lineTo(0.22, -1.0);
  arrowShape.lineTo(0.22, 0.35);
  arrowShape.lineTo(0.62, 0.35);
  arrowShape.lineTo(0, 1.15);
  arrowShape.lineTo(-0.62, 0.35);
  arrowShape.lineTo(-0.22, 0.35);
  arrowShape.closePath();
  const arrowGeo = new THREE.ShapeGeometry(arrowShape);
  arrowGeo.rotateX(-Math.PI / 2);
  for (const [ax, az, rot] of [
    [-22, 24, 0],
    [22, 20, Math.PI],
    [3.2, 41, 0],
    [-3.2, 39, Math.PI],
    [-25, 11.5, Math.PI / 2],
    [25, 16.5, -Math.PI / 2],
  ]) {
    const arr = new THREE.Mesh(arrowGeo, whiteStripeMat);
    arr.position.set(ax, 0.035, az);
    arr.rotation.y = rot;
    group.add(arr);
  }

  // Comic Manhole Covers & Curb Storm Grates
  const manholeGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.03, 14);
  const manholeCoords: Array<[number, number]> = [
    [-22, 14], [22, 14], [-22, 49], [22, 49], [0, 38], [0, -48],
  ];
  for (const [mx, mz] of manholeCoords) {
    const mh = new THREE.Mesh(manholeGeo, ironMat);
    mh.position.set(mx, 0.02, mz);
    addInkEdges(mh, 40);
    group.add(mh);
  }

  const grateGeo = new THREE.BoxGeometry(1.1, 0.04, 0.65);
  for (const [gx, gz] of [[-14.2, 22], [14.2, 22], [-31.0, 20], [31.0, 20], [-31.0, -4], [31.0, -4]]) {
    const gr = new THREE.Mesh(grateGeo, ironMat);
    gr.position.set(gx, 0.02, gz);
    addInkEdges(gr, 40);
    group.add(gr);
  }

  // Animated Wind-Swaying Flag / Banner Shader Material Helper
  const windFlagTimeUniform = { value: 0 };
  const makeWavingFlagMat = (tex: THREE.Texture) => {
    const mat = new THREE.MeshToonMaterial({ map: tex, gradientMap: grad, side: THREE.DoubleSide });
    mat.customProgramCacheKey = () => 'waving_flag_v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = windFlagTimeUniform;
      shader.vertexShader =
        `uniform float uTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vec3 fOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float wavePin = clamp((position.x + 0.5) * 0.8 + (0.6 - position.y) * 0.4, 0.0, 1.4);
          transformed.z += sin(uTime * 4.2 + fOrigin.x * 0.3 + fOrigin.z * 0.3 + position.y * 2.5) * 0.14 * wavePin;
          transformed.x += cos(uTime * 3.1 + position.y * 2.0) * 0.04 * wavePin;
          `
        );
    };
    return mat;
  };

  // Multi-Tone Stylized Park & Boulevard Trees (Emerald Oaks, Spring Cherry Blossoms, Golden Ginkgos!)
  const dappledMat = new THREE.MeshBasicMaterial({
    map: createDappledShadowTexture(),
    transparent: true,
    depthWrite: false,
  });
  const treeFoliagePalettes = [
    { leaf: 0x34cf5e, rim: 0xdcff9e }, // Lush Sunlit Emerald
    { leaf: 0xff8bb8, rim: 0xffe4f0 }, // Spring Cherry Blossom Pink
    { leaf: 0x2bbf7d, rim: 0xb8ffe2 }, // Coastal Mint Cypress
    { leaf: 0xf7b93b, rim: 0xfff2b2 }, // Warm Golden Ginkgo
  ];
  const extraLeafMats = treeFoliagePalettes.map((p) => {
    const m = new THREE.MeshToonMaterial({ color: p.leaf, gradientMap: grad });
    applyComicRimShader(m, p.rim, 0.42, { specStrength: 0.08, windSway: 0.075 });
    return m;
  });
  const extraLeafGeo = new THREE.IcosahedronGeometry(1.06, 2);

  const treeCoords: Array<[number, number, number, number]> = [
    [-20, -34, 0, 1.08], [20, -34, 1, 1.05], [-20, 4, 1, 1.04], [20, 4, 0, 1.10],
    [-22, -16, 0, 0.98], [22, -16, 1, 1.04], [-12, -38, 1, 0.96], [12, -38, 0, 1.0],
    [-12, 6, 0, 0.95], [12, 6, 1, 0.96],
    [-31, 4, 0, 0.98], [31, 4, 1, 0.98],
    [-22, 34, 1, 0.92], [22, 34, 0, 0.92],
  ];
  treeCoords.forEach(([tx, tz, kind, sc], ti) => {
    const t = (kind === 0 ? models.props.treeA : models.props.treeB).clone();
    const baseY = tx > -26 && tx < 26 && tz > -42 && tz < 10 ? 0.24 : 0.0;
    t.position.set(tx, baseY, tz);
    t.rotation.y = ti * 1.1;
    t.scale.setScalar(sc);

    const palIdx = ti % treeFoliagePalettes.length;
    const pal = treeFoliagePalettes[palIdx];
    // Retint canopy meshes smoothly so cherry blossoms & golden ginkgos bloom across the park!
    t.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && !o.userData.isOutline) {
        const mesh = o as THREE.Mesh;
        const m = mesh.material as THREE.MeshToonMaterial;
        if (m && m.color && m.color.g > m.color.r * 1.08 && palIdx !== 0) {
          const cloned = m.clone();
          cloned.color.setHex(pal.leaf);
          mesh.material = cloned;
        }
      }
    });

    for (let p = 0; p < 3; p++) {
      const ang = (p / 3) * Math.PI * 2 + ti * 0.7;
      const puff = new THREE.Mesh(extraLeafGeo, extraLeafMats[palIdx]);
      puff.position.set(Math.cos(ang) * 1.05, 3.45 + (p % 2) * 0.72, Math.sin(ang) * 1.05);
      puff.scale.set(1.08, 0.84, 1.08);
      puff.castShadow = true;
      t.add(puff);
    }
    group.add(t);

    const dShadow = new THREE.Mesh(new THREE.PlaneGeometry(5.8 * sc, 5.8 * sc), dappledMat);
    dShadow.rotation.x = -Math.PI / 2;
    dShadow.position.set(tx, baseY + 0.02, tz);
    group.add(dShadow);
    registerProp('tree', new THREE.Vector3(tx, baseY, tz), 0.95 * sc, 5.2 * sc, 70, pal.leaf, t, dShadow);
  });

  // Ornate Sunlit Park Entrance Archways & Glowing Warm Lantern Garlands (4 park gateways)
  const archStoneMat = new THREE.MeshStandardMaterial({ color: 0xd9c6a3, roughness: 0.72, metalness: 0.06 });
  const archBaseMat = new THREE.MeshStandardMaterial({ color: 0x31445c, roughness: 0.56, metalness: 0.25 });
  const archBrassMat = new THREE.MeshStandardMaterial({ color: 0xe8b038, roughness: 0.30, metalness: 0.68 });
  const archEmeraldMat = new THREE.MeshStandardMaterial({ color: 0x1f6b5c, roughness: 0.45, metalness: 0.22 });
  const archLanternMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe082).multiplyScalar(1.38) });
  const parkGates: Array<[number, number, number]> = [
    [0, 9.6, 0],
    [0, -41.6, 0],
    [-25.6, -16, Math.PI / 2],
    [25.6, -16, Math.PI / 2],
  ];
  for (const [gx, gz, rotY] of parkGates) {
    const gate = new THREE.Group();
    gate.position.set(gx, 0.24, gz);
    gate.rotation.y = rotY;
    for (const side of [-3.3, 3.3]) {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.78, 0.96), archBaseMat);
      plinth.position.set(side, 0.39, 0);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 3.7, 0.68), archStoneMat);
      pillar.position.set(side, 2.55, 0);
      pillar.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.32, 0.94), archBrassMat);
      cap.position.set(side, 4.5, 0);
      gate.add(plinth, pillar, cap);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.44, 0.54), archEmeraldMat);
    crossBeam.position.set(0, 4.75, 0);
    crossBeam.castShadow = true;
    const crownRibbon = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.18, 0.64), archBrassMat);
    crownRibbon.position.set(0, 5.04, 0);
    gate.add(crossBeam, crownRibbon);
    // Warm glowing lanterns hanging under the archway
    for (const lx of [-2.0, 0, 2.0]) {
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), archLanternMat);
      lantern.position.set(lx, 4.28, 0);
      gate.add(lantern);
    }
    group.add(gate);
  }

  // Cozy Plaza & Boulevard Cafe Patio Tables & Striped Parasol Umbrellas
  const cafeWoodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a3c, roughness: 0.55 });
  const cafeCreamMat = new THREE.MeshStandardMaterial({ color: 0xfcf6e8, roughness: 0.45 });
  const parasolPalette = [0xff4d6d, 0x2ec4b6, 0xf59e0b, 0x3b82f6];
  const plazaPatioSpots: Array<[number, number]> = [
    [-31.6, 36], [31.6, 36],
    [-31.6, -34], [31.6, -34],
    [-9.5, 29.5], [9.5, 29.5],
  ];
  plazaPatioSpots.forEach(([cx, cz], ci) => {
    const patio = new THREE.Group();
    const baseY = Math.abs(cx) <= 13 && Math.abs(cz - 22) <= 11 ? 0.28 : 0.22;
    patio.position.set(cx, baseY, cz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 8), cafeWoodMat);
    pole.position.y = 1.25;
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.72, 0.1, 14), cafeCreamMat);
    tableTop.position.y = 0.85;
    tableTop.castShadow = true;
    const umbrellaMat = new THREE.MeshStandardMaterial({
      color: parasolPalette[ci % parasolPalette.length],
      roughness: 0.48,
      metalness: 0.05,
    });
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.62, 10), umbrellaMat);
    canopy.position.y = 2.48;
    canopy.castShadow = true;
    patio.add(pole, tableTop, canopy);
    for (const side of [-0.92, 0.92]) {
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.46, 10), cafeWoodMat);
      seat.position.set(0, 0.23, side);
      patio.add(seat);
    }
    group.add(patio);
    registerProp('bench', new THREE.Vector3(cx, baseY, cz), 1.3, 2.6, 35, parasolPalette[ci % parasolPalette.length], patio);
  });

  // Drifting Park Particles: Tumbling Stylized Emerald Leaves + Pink Cherry Blossom Petals & Sunlit Sparkles
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0.14);
  leafShape.quadraticCurveTo(0.11, 0.03, 0, -0.14);
  leafShape.quadraticCurveTo(-0.11, 0.03, 0, 0.14);
  const leafParticleGeo = new THREE.ShapeGeometry(leafShape);
  const leafParticleMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
  });
  const parkLeafCount = 96;
  const parkLeafData: Array<{
    cx: number;
    cz: number;
    baseY: number;
    amp: number;
    speed: number;
    phase: number;
  }> = [];
  const parkLeafInst = new THREE.InstancedMesh(leafParticleGeo, leafParticleMat, parkLeafCount);
  const leafColor = new THREE.Color();
  for (let i = 0; i < parkLeafCount; i++) {
    const cx = (rand() - 0.5) * 48;
    const cz = -16 + (rand() - 0.5) * 48;
    const baseY = 1.2 + rand() * 4.8;
    parkLeafData.push({
      cx,
      cz,
      baseY,
      amp: 0.8 + rand() * 1.6,
      speed: 0.45 + rand() * 0.55,
      phase: rand() * Math.PI * 2,
    });
    if (i % 3 === 0) {
      // Soft pink cherry blossom petal!
      leafColor.setHSL(0.94 + rand() * 0.04, 0.85, 0.78 + rand() * 0.10);
    } else if (i % 5 === 0) {
      // Warm golden ginkgo leaf!
      leafColor.setHSL(0.12 + rand() * 0.03, 0.92, 0.64 + rand() * 0.12);
    } else {
      leafColor.setHSL(0.28 + rand() * 0.10, 0.82, 0.56 + rand() * 0.16);
    }
    parkLeafInst.setColorAt(i, leafColor);
  }
  if (parkLeafInst.instanceColor) parkLeafInst.instanceColor.needsUpdate = true;
  group.add(parkLeafInst);

  const sparkleCount = 68;
  const sparkleGeo = new THREE.OctahedronGeometry(0.085, 0);
  const sparkleMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xfff199).multiplyScalar(1.38),
    transparent: true,
    opacity: 0.86,
  });
  const sparkleInst = new THREE.InstancedMesh(sparkleGeo, sparkleMat, sparkleCount);
  const sparkleData: Array<{ x: number; y: number; z: number; phase: number; speed: number }> = [];
  for (let i = 0; i < sparkleCount; i++) {
    sparkleData.push({
      x: (rand() - 0.5) * 46,
      y: 0.8 + rand() * 4.2,
      z: -16 + (rand() - 0.5) * 46,
      phase: rand() * Math.PI * 2,
      speed: 0.9 + rand() * 1.4,
    });
  }
  group.add(sparkleInst);

  // Colorful Stylized Shrub & Flower Beds with Stone Curbs
  const bushMat = new THREE.MeshToonMaterial({ color: 0x26b84c, gradientMap: grad });
  const flowerMats = [
    new THREE.MeshToonMaterial({ color: 0xff5a8a, gradientMap: grad }),
    new THREE.MeshToonMaterial({ color: 0xffd232, gradientMap: grad }),
    new THREE.MeshToonMaterial({ color: 0x62c4ff, gradientMap: grad }),
    new THREE.MeshToonMaterial({ color: 0xff8a3b, gradientMap: grad }),
  ];
  const flowerSpots: Array<[number, number]> = [
    [-8, -10], [8, -10], [-8, -22], [8, -22],
    [-18, -8], [18, -8], [-18, -24], [18, -24],
  ];
  flowerSpots.forEach(([fx, fz], fi) => {
    const fg = new THREE.Group();
    fg.position.set(fx, 0.24, fz);
    const bedCurb = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.65, 0.24, 10), curbMat);
    bedCurb.position.y = 0.12;
    bedCurb.receiveShadow = true;
    addInkEdges(bedCurb, 40);
    fg.add(bedCurb);
    for (let b = 0; b < 4; b++) {
      const a = (b / 4) * Math.PI * 2 + fi * 0.4;
      const ox = Math.cos(a) * 0.55;
      const oz = Math.sin(a) * 0.55;
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58 - b * 0.04, 1), bushMat);
      bush.position.set(ox, 0.48, oz);
      bush.castShadow = true;
      fg.add(bush);
      const fl = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), flowerMats[(fi + b) % flowerMats.length]);
      fl.position.set(ox, 0.96, oz);
      fg.add(fl);
    }
    group.add(fg);
    registerProp('flowerbed', new THREE.Vector3(fx, 0.24, fz), 1.65, 1.2, 45, 0x26b84c, fg);
  });

  // Cozy Park & Plaza Benches with Grounded Contact Shadows
  const benchCoords: Array<[number, number, number, number]> = [
    [-5.5, 0.24, -8, Math.PI / 2],
    [5.5, 0.24, -8, -Math.PI / 2],
    [-5.5, 0.24, -24, Math.PI / 2],
    [5.5, 0.24, -24, -Math.PI / 2],
    [-11.2, 0.28, 22, Math.PI / 2],
    [11.2, 0.28, 22, -Math.PI / 2],
  ];
  for (const [bx, by, bz, ry] of benchCoords) {
    const bench = models.props.bench.clone();
    bench.position.set(bx, by, bz);
    bench.rotation.y = ry;
    const bShadow = createContactShadowMesh(1.15, 0.65);
    bShadow.position.set(bx, by + 0.015, bz);
    bShadow.rotation.y = ry;
    group.add(bench, bShadow);
    registerProp('bench', new THREE.Vector3(bx, by, bz), 1.05, 1.1, 40, 0x9b643b, bench, bShadow);
  }

  // Ornate Curved Comic Streetlamps along avenues + Warm Ground Light Pools + Waving Hero Banners
  const lightPoolMat = new THREE.MeshBasicMaterial({
    map: createLightPoolTexture(),
    transparent: true,
    opacity: 0.40,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lightPoolGeo = new THREE.PlaneGeometry(7.2, 7.2);
  const bannerMats = order.flatMap((_,i) => {
    const cat = makeWavingFlagMat(createBannerTexture('cats',i,models.armorMap));
    return dogArmor ? [cat,makeWavingFlagMat(createBannerTexture('dogs',i,dogArmor))] : [cat];
  });
  const bannerGeo = new THREE.PlaneGeometry(0.65, 1.35, 2, 6);

  const lampCoords: Array<[number, number, number]> = [
    [-13.5, 29, Math.PI / 2], [13.5, 29, -Math.PI / 2],
    [-13.5, 13, Math.PI / 2], [13.5, 13, -Math.PI / 2],
    [-27, -2, Math.PI / 2], [27, -2, -Math.PI / 2],
    [-27, -30, Math.PI / 2], [27, -30, -Math.PI / 2],
    [-31, 28, -Math.PI / 2], [31, 28, Math.PI / 2],
  ];
  lampCoords.forEach(([lx, lz, ry], li) => {
    const lamp = models.props.lamp.clone();
    lamp.position.set(lx, 0, lz);
    lamp.rotation.y = ry;
    group.add(lamp);

    // Waving comic banner hung from the streetlamp pole
    const bMat = bannerMats[li % bannerMats.length];
    const banner = new THREE.Mesh(bannerGeo, bMat);
    banner.position.set(lx + Math.sin(ry) * 0.42, 2.75, lz + Math.cos(ry) * 0.42);
    banner.rotation.y = ry + Math.PI / 2;
    banner.castShadow = true;
    group.add(banner);

    const pool = new THREE.Mesh(lightPoolGeo, lightPoolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(lx + Math.sin(ry) * 1.15, 0.045, lz + Math.cos(ry) * 1.15);
    group.add(pool);
    registerProp('lamp', new THREE.Vector3(lx, 0, lz), 0.45, 4.6, 35, 0x384664, lamp, pool, [banner]);
  });

  // Cantilevered Comic Traffic Lights at Major Intersections with Live Cycling Red/Amber/Green Lenses!
  interface TrafficSignal {
    nsGreen: THREE.MeshBasicMaterial;
    nsYellow: THREE.MeshBasicMaterial;
    nsRed: THREE.MeshBasicMaterial;
    ewGreen: THREE.MeshBasicMaterial;
    ewYellow: THREE.MeshBasicMaterial;
    ewRed: THREE.MeshBasicMaterial;
  }
  const trafficSignals: TrafficSignal[] = [];
  const poleMat = new THREE.MeshToonMaterial({ color: 0x262f42, gradientMap: grad });
  const housingMat = new THREE.MeshToonMaterial({ color: 0x161c2a, gradientMap: grad });

  const buildTrafficLight = (tx: number, tz: number, rotY: number) => {
    const tg = new THREE.Group();
    tg.position.set(tx, 0.14, tz);
    tg.rotation.y = rotY;

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.45, 8), poleMat);
    base.position.y = 0.22;
    base.castShadow = true;
    addInkEdges(base, 35);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.2, 8), poleMat);
    mast.position.y = 2.6;
    mast.castShadow = true;
    addInkEdges(mast, 35);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 0.16), poleMat);
    arm.position.set(1.5, 4.95, 0);
    arm.castShadow = true;
    addInkEdges(arm, 35);
    tg.add(base, mast, arm);

    const makeSignalBox = (bx: number, by: number, bz: number, boxRotY: number) => {
      const boxG = new THREE.Group();
      boxG.position.set(bx, by, bz);
      boxG.rotation.y = boxRotY;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.24, 0.38), housingMat);
      body.castShadow = true;
      addInkEdges(body, 35);
      boxG.add(body);
      const redM = new THREE.MeshBasicMaterial({ color: 0x3a0c12 });
      const yelM = new THREE.MeshBasicMaterial({ color: 0x3a2a08 });
      const grnM = new THREE.MeshBasicMaterial({ color: 0x0b3a1c });
      const lensGeo = new THREE.CircleGeometry(0.13, 12);
      for (const [ly, mat] of [[0.36, redM], [0.0, yelM], [-0.36, grnM]] as Array<[number, THREE.MeshBasicMaterial]>) {
        const front = new THREE.Mesh(lensGeo, mat);
        front.position.set(0, ly, 0.20);
        const back = new THREE.Mesh(lensGeo, mat);
        back.position.set(0, ly, -0.20);
        back.rotation.y = Math.PI;
        boxG.add(front, back);
      }
      tg.add(boxG);
      return { redM, yelM, grnM };
    };

    const nsBox = makeSignalBox(2.35, 4.35, 0, 0);
    const ewBox = makeSignalBox(0.38, 4.15, 0, Math.PI / 2);
    trafficSignals.push({
      nsRed: nsBox.redM,
      nsYellow: nsBox.yelM,
      nsGreen: nsBox.grnM,
      ewRed: ewBox.redM,
      ewYellow: ewBox.yelM,
      ewGreen: ewBox.grnM,
    });

    const tShadow = createContactShadowMesh(0.55, 0.55);
    tShadow.position.set(tx, 0.15, tz);
    group.add(tg, tShadow);
    registerProp('traffic_light', new THREE.Vector3(tx, 0.14, tz), 0.55, 5.4, 45, 0x2a344a, tg, tShadow);
  };

  for (const [tx, tz, ry] of [
    [-14.2, 10.6, Math.PI * 0.25],
    [14.2, 10.6, Math.PI * 0.75],
    [-14.2, 33.4, -Math.PI * 0.25],
    [14.2, 33.4, -Math.PI * 0.75],
    [-31.8, 46.8, -Math.PI * 0.25],
    [31.8, 46.8, -Math.PI * 0.75],
    [-31.8, -46.8, Math.PI * 0.25],
    [31.8, -46.8, Math.PI * 0.75],
  ]) {
    buildTrafficLight(tx, tz, ry);
  }

  // Sidewalk Cafe Bistro Tables, Chairs, Coffee Cups & Wind-Fluttering Striped Patio Umbrellas!
  const awningPalette = ['#e52521', '#1868e0', '#227438', '#f6b818', '#f0649e'];
  const awningMats = awningPalette.map(
    (hex) => new THREE.MeshToonMaterial({ map: createStripedAwningTexture(hex), gradientMap: grad })
  );
  const tableWoodMat = new THREE.MeshToonMaterial({ color: 0xf4ebd6, gradientMap: grad });
  const chairMat = new THREE.MeshToonMaterial({ color: 0x2a3652, gradientMap: grad });
  const umbrellaCanopyGeo = new THREE.ConeGeometry(1.45, 0.62, 8);
  const cafeSpots: Array<[number, number, number]> = [
    [-31.6, 20.5, 0], [-31.6, 15.5, 1], [-31.6, -6.5, 2], [-31.6, -12.0, 3],
    [31.6, 20.5, 4], [31.6, 15.5, 0], [31.6, -6.5, 1], [31.6, -12.0, 2],
  ];
  cafeSpots.forEach(([cx, cz, styleIdx]) => {
    const cg = new THREE.Group();
    cg.position.set(cx, 0.22, cz);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.35, 8), ironMat);
    pole.position.y = 1.18;
    pole.castShadow = true;
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.08, 14), tableWoodMat);
    tableTop.position.y = 0.78;
    tableTop.castShadow = true;
    addInkEdges(tableTop, 35);
    const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.08, 10), ironMat);
    tableBase.position.y = 0.04;
    cg.add(pole, tableTop, tableBase);

    // Cute tiny coffee mugs on the table
    for (const [mx, mz] of [[-0.22, 0.14], [0.24, -0.18]]) {
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.12, 8), tableWoodMat);
      mug.position.set(mx, 0.88, mz);
      addInkEdges(mug, 40);
      cg.add(mug);
    }

    // Two bistro chairs
    for (const side of [-1, 1]) {
      const ch = new THREE.Group();
      ch.position.set(0, 0, side * 0.92);
      ch.rotation.y = side > 0 ? Math.PI : 0;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.46), chairMat);
      seat.position.y = 0.44;
      seat.castShadow = true;
      addInkEdges(seat, 35);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.07), chairMat);
      back.position.set(0, 0.70, -0.20);
      addInkEdges(back, 35);
      ch.add(seat, back);
      cg.add(ch);
    }

    // Striped Comic Umbrella Canopy
    const umbMat = awningMats[styleIdx % awningMats.length];
    const canopy = new THREE.Mesh(umbrellaCanopyGeo, umbMat);
    canopy.position.y = 2.42;
    canopy.castShadow = true;
    addInkEdges(canopy, 35);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), ironMat);
    finial.position.y = 2.75;
    cg.add(canopy, finial);

    const cShadow = createContactShadowMesh(1.35, 1.35);
    cShadow.position.set(cx, 0.235, cz);
    group.add(cg, cShadow);
    registerProp('cafe', new THREE.Vector3(cx, 0.22, cz), 1.15, 2.5, 35, 0xf0d6a8, cg, cShadow);
  });

  // Comic Red Fire Hydrants on sidewalk corners with Grounded Contact Shadows
  const hydrantCoords: Array<[number, number]> = [
    [-32.2, 28.5], [32.2, 28.5], [-32.2, 8.5], [32.2, 8.5],
    [-16, -43.5], [16, -43.5], [-32.2, -26.5], [32.2, -26.5],
  ];
  for (const [hx, hz] of hydrantCoords) {
    const hyd = models.props.hydrant.clone();
    hyd.position.set(hx, 0.22, hz);
    const hShadow = createContactShadowMesh(0.42, 0.42);
    hShadow.position.set(hx, 0.23, hz);
    group.add(hyd, hShadow);
    registerProp('hydrant', new THREE.Vector3(hx, 0.22, hz), 0.42, 1.0, 25, 0xe52521, hyd, hShadow);
  }

  // Street-level Brick Planters with Flowering Shrubs & Contact Shadows on Plaza Corners & Sidewalks
  const planterBoxMat = new THREE.MeshToonMaterial({ color: 0xd96b43, gradientMap: grad });
  const planterSpots: Array<[number, number]> = [
    [-12.2, 12.2], [12.2, 12.2], [-12.2, 31.8], [12.2, 31.8],
    [-32.2, 36], [32.2, 36], [-32.2, -10], [32.2, -10],
    [-32.2, 4], [32.2, 4],
  ];
  planterSpots.forEach(([px, pz], pi) => {
    const pg = new THREE.Group();
    pg.position.set(px, 0.22, pz);
    const pot = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 1.4), planterBoxMat);
    pot.position.y = 0.32;
    pot.castShadow = true;
    addInkEdges(pot, 35);
    const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 1), bushMat);
    shrub.position.y = 0.92;
    shrub.castShadow = true;
    addInkEdges(shrub, 40);
    for (let f = 0; f < 3; f++) {
      const a = (f / 3) * Math.PI * 2 + pi;
      const fl = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), flowerMats[(pi + f) % flowerMats.length]);
      fl.position.set(Math.cos(a) * 0.42, 1.32, Math.sin(a) * 0.42);
      pg.add(fl);
    }
    pg.add(pot, shrub);
    const pShadow = createContactShadowMesh(0.95, 0.95);
    pShadow.position.set(px, 0.23, pz);
    group.add(pg, pShadow);
    registerProp('planter', new THREE.Vector3(px, 0.22, pz), 0.95, 1.4, 45, 0xd96b43, pg, pShadow);
  });

  // Parked Stylized Comic Cars along quiet curb bays (with Grounded Under-Chassis Contact Shadows!)
  const carPlacements: Array<{ kind: 'sedan' | 'sport' | 'van'; x: number; z: number; ry: number; tint?: number }> = [
    { kind: 'sport', x: -18, z: 46.5, ry: Math.PI / 2 },
    { kind: 'van', x: 18, z: 46.5, ry: -Math.PI / 2 },
    { kind: 'sedan', x: -42, z: 52.0, ry: Math.PI / 2, tint: 0x35c288 },
    { kind: 'sport', x: 42, z: 52.0, ry: -Math.PI / 2, tint: 0xff7b29 },
    { kind: 'van', x: -35, z: -47.0, ry: Math.PI / 2 },
    { kind: 'sedan', x: 36, z: -47.0, ry: -Math.PI / 2 },
  ];
  for (const cp of carPlacements) {
    const src =
      cp.kind === 'sedan'
        ? models.props.carSedan
        : cp.kind === 'sport'
          ? models.props.carSport
          : models.props.carVan;
    const car = src.clone();
    if (cp.tint !== undefined) {
      car.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && (o.name === 'Chassis' || o.name === 'RoofCap')) {
          const mat = ((o as THREE.Mesh).material as THREE.MeshToonMaterial).clone();
          mat.color.setHex(cp.tint!);
          (o as THREE.Mesh).material = mat;
        }
      });
    }
    car.position.set(cp.x, 0, cp.z);
    car.rotation.y = cp.ry;
    const carShadow = createContactShadowMesh(1.35, 2.55);
    carShadow.position.set(cp.x, 0.025, cp.z);
    carShadow.rotation.y = cp.ry;
    group.add(car, carShadow);
    registerProp('car_parked', new THREE.Vector3(cp.x, 0, cp.z), 1.95, 1.8, 80, cp.tint ?? 0xe5483b, car, carShadow);
  }

  // Smoothly Moving Town Traffic Vehicles with Grounded Contact Shadows, HDR Headlights & Taillights!
  interface MovingVehicle {
    obj: THREE.Group;
    prop: DestructibleProp;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    cornerR: number;
    t: number; // 0..1 normalized perimeter progress
    initT: number;
    speed: number;
    dir: 1 | -1;
    phase: number;
  }
  const movingVehicles: MovingVehicle[] = [];
  const headBeamGeo = new THREE.ConeGeometry(1.05, 6.0, 12, 1, true);
  headBeamGeo.rotateX(Math.PI / 2);
  const headBeamMat = new THREE.MeshBasicMaterial({
    color: 0xfff0aa,
    transparent: true,
    opacity: 0.20,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const headlightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff6cc).multiplyScalar(1.65) });
  const taillightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a38).multiplyScalar(1.70) });

  const trafficSpecs: Array<{
    kind: 'sedan' | 'sport' | 'van';
    loop: 'inner' | 'outer';
    t: number;
    speed: number;
    dir: 1 | -1;
    tint?: number;
  }> = [
    { kind: 'sport', loop: 'inner', t: 0.08, speed: 0.036, dir: 1, tint: 0xffc82c },
    { kind: 'sedan', loop: 'inner', t: 0.33, speed: 0.033, dir: 1, tint: 0x2cb8ff },
    { kind: 'van', loop: 'inner', t: 0.58, speed: 0.031, dir: 1, tint: 0x52d681 },
    { kind: 'sport', loop: 'inner', t: 0.83, speed: 0.036, dir: 1, tint: 0xff5a7a },
    { kind: 'sedan', loop: 'outer', t: 0.12, speed: 0.025, dir: -1, tint: 0xf6b818 },
    { kind: 'van', loop: 'outer', t: 0.38, speed: 0.023, dir: -1, tint: 0x7c6cff },
    { kind: 'sport', loop: 'outer', t: 0.64, speed: 0.027, dir: -1, tint: 0xe52521 },
    { kind: 'sedan', loop: 'outer', t: 0.89, speed: 0.025, dir: -1, tint: 0x35c288 },
  ];

  trafficSpecs.forEach((ts, vi) => {
    const src =
      ts.kind === 'sedan'
        ? models.props.carSedan
        : ts.kind === 'sport'
          ? models.props.carSport
          : models.props.carVan;
    const car = src.clone();

    let headZSum = 0;
    let headZCount = 0;
    const headLightsLocal: THREE.Vector3[] = [];
    car.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const m = o as THREE.Mesh;
      if (ts.tint !== undefined && (m.name === 'Chassis' || m.name === 'RoofCap')) {
        const mat = (m.material as THREE.MeshToonMaterial).clone();
        mat.color.setHex(ts.tint);
        m.material = mat;
      }
      if (m.name.includes('Headlight')) {
        m.material = headlightMat;
        const wp = new THREE.Vector3();
        m.getWorldPosition(wp);
        headZSum += wp.z;
        headZCount++;
        headLightsLocal.push(wp);
      } else if (m.name.includes('Taillight')) {
        m.material = taillightMat;
      }
    });

    const fwdSign = headZCount > 0 && headZSum / headZCount < 0 ? -1 : 1;
    const beamOffsets =
      headLightsLocal.length >= 2
        ? headLightsLocal.slice(0, 2)
        : [new THREE.Vector3(-0.6, 0.45, fwdSign * 1.9), new THREE.Vector3(0.6, 0.45, fwdSign * 1.9)];
    for (const hl of beamOffsets) {
      const cone = new THREE.Mesh(headBeamGeo, headBeamMat);
      cone.position.set(hl.x, Math.max(0.32, hl.y - 0.06), hl.z + fwdSign * 2.55);
      if (fwdSign < 0) cone.rotation.y = Math.PI;
      cone.rotation.x += 0.08;
      car.add(cone);
    }

    const holder = new THREE.Group();
    if (fwdSign < 0) car.rotation.y = Math.PI;
    const mvShadow = createContactShadowMesh(1.35, 2.55);
    mvShadow.position.y = 0.025;
    holder.add(car, mvShadow);
    group.add(holder);

    const isInner = ts.loop === 'inner';
    const prop = registerProp('car_moving', new THREE.Vector3(0, 0, 0), 1.95, 1.8, 75, ts.tint ?? 0xffc82c, holder);
    movingVehicles.push({
      obj: holder,
      prop,
      minX: isInner ? -29.5 : -70.5,
      maxX: isInner ? 29.5 : 70.5,
      minZ: -51.0,
      maxZ: 50.5,
      cornerR: isInner ? 5.0 : 7.0,
      t: ts.t,
      initT: ts.t,
      speed: ts.speed,
      dir: ts.dir,
      phase: vi * 1.3,
    });
  });

  // 3. Overhauled High-Craft Stylized PBR-Cel City Architecture (5 unique storefront themes + Art-Deco + gleaming glass)
  const brickTex = createOverhauledBrickFacade();
  const glassTex = createOverhauledGlassFacade();
  const artDecoTex = createOverhauledArtDecoFacade();
  const classicTex = createOverhauledClassicFacade();
  const roofTex = createOverhauledRooftopTexture();
  const facadeBump = createFacadeBumpTexture();
  const storefrontThemeTexes = [0, 1, 2, 3, 4].map((ti) => {
    const tex = createOverhauledStorefrontTheme(ti);
    tex.anisotropy = maxAnisotropy;
    return tex;
  });
  // Keep legacy export referenced cleanly if needed
  void createOverhauledStorefrontFacade;
  for (const t of [brickTex, glassTex, artDecoTex, classicTex, roofTex, facadeBump]) {
    t.anisotropy = maxAnisotropy;
  }

  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.72, metalness: 0.1 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x24314c, roughness: 0.42, metalness: 0.35 });
  const stoneTrimMat = new THREE.MeshStandardMaterial({ color: 0xf4ecdc, roughness: 0.58, metalness: 0.08 });
  const brassTrimMat = new THREE.MeshStandardMaterial({ color: 0xf4c245, roughness: 0.26, metalness: 0.74 });
  const acMat = new THREE.MeshStandardMaterial({ color: 0xc8d2df, roughness: 0.5, metalness: 0.25 });
  const waterTankMat = new THREE.MeshStandardMaterial({ color: 0xb87444, roughness: 0.76, metalness: 0.05 });
  const mansardMat = new THREE.MeshStandardMaterial({ color: 0x385272, roughness: 0.46, metalness: 0.28 });
  const skylightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8be8ff).multiplyScalar(1.22) });

  const lineup = new THREE.TextureLoader().load('assets/squad/hangar.webp');
  lineup.colorSpace = THREE.SRGBColorSpace;
  lineup.anisotropy = maxAnisotropy;
  const billboardMats = [
    new THREE.MeshBasicMaterial({map: lineup, toneMapped: false}),
    new THREE.MeshBasicMaterial({ map: createBillboardTexture('PAW MART', '#1868e0', '#ffd83b') }),
    new THREE.MeshBasicMaterial({ map: createBillboardTexture('CATNIP CAFE', '#e52521', '#fff5dc') }),
    new THREE.MeshBasicMaterial({ map: createBillboardTexture('MEOW ARCADE', '#6c2bd9', '#52ebff') }),
    new THREE.MeshBasicMaterial({ map: createBillboardTexture('HERO GYM', '#227438', '#ffd83b') }),
  ];
  const neonSignMats = [
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('PAW MART', '#36d6ff', '#ffd83b') }),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('CATNIP CAFE', '#ff4d6d', '#fff0a8') }),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('MEOW ARCADE', '#b854ff', '#52ebff') }),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('NEKO RAMEN', '#ff9b2e', '#fff6d6') }),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('STAR PAWS', '#52ff8b', '#ffd83b') }),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('HERO GYM', '#ffd83b', '#ff5268') }),
  ];
  const neonCrownMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x42e8ff).multiplyScalar(1.36) });
  const pastelTints = [0xffd8bc, 0xc8ebff, 0xfff3be, 0xcff7d6, 0xf0dcff, 0xffd0e0];

  const layout: Array<[number, number, number, number, number]> = [
    // Left Midtown Block
    [-40, 36, 14, 14, 10], [-58, 36, 13, 14, 15],
    [-40, 16, 14, 14, 13], [-58, 16, 13, 14, 19],
    [-40, -10, 14, 16, 16], [-58, -10, 13, 16, 22],
    [-40, -34, 14, 14, 11], [-58, -34, 13, 14, 17],

    // Right Midtown Block
    [40, 36, 14, 14, 11], [58, 36, 13, 14, 16],
    [40, 16, 14, 14, 14], [58, 16, 13, 14, 20],
    [40, -10, 14, 16, 17], [58, -10, 13, 16, 23],
    [40, -34, 14, 14, 12], [58, -34, 13, 14, 18],

    // North Skyline
    [-22, -62, 16, 14, 19], [0, -64, 18, 14, 24], [22, -62, 16, 14, 20],
    [-44, -64, 14, 16, 21], [44, -64, 14, 16, 22],

    // South Waterfront District
    [-24, 62, 15, 14, 11], [0, 66, 16, 12, 14], [24, 62, 15, 14, 12],
    [-52, 62, 16, 14, 15], [52, 62, 16, 14, 16],

    // Outer Parkour Towers
    [-86, -10, 16, 20, 21], [86, -10, 16, 20, 21],
    [-86, 32, 16, 18, 15], [86, 32, 16, 18, 15],
  ];

  // Collect instanced architectural transforms across ALL 30 buildings so we get rich 3D facades in minimal draw calls!
  const windowHoodMatrices: THREE.Matrix4[] = [];
  const balconyMatrices: THREE.Matrix4[] = [];
  const railMatrices: THREE.Matrix4[] = [];
  const mullionMatrices: THREE.Matrix4[] = [];
  const glowPaneMatrices: Array<{ mat4: THREE.Matrix4; warm: boolean }> = [];
  const neonTubeMatrices: THREE.Matrix4[] = [];

  const fanBladeGeo = new THREE.BoxGeometry(1.5, 0.08, 0.28);
  const fanBladeCrossGeo = new THREE.BoxGeometry(0.28, 0.08, 1.5);
  const neonSignGeo = new THREE.BoxGeometry(4.6, 1.05, 0.24);
  const roofFlagGeo = new THREE.PlaneGeometry(1.6, 0.95, 4, 2);

  interface BuildingInstRanges {
    hoods: [number, number];
    balconies: [number, number];
    rails: [number, number];
    mullions: [number, number];
    neons: [number, number];
    warmPanes: [number, number];
    coolPanes: [number, number];
  }
  interface BuildingVisual {
    box: BuildingBox;
    bGroup: THREE.Group;
    crackGroup: THREE.Group;
    rubbleGroup: THREE.Group;
    collapseProgress: number; // 0 = standing, 1 = fully collapsed
    shakeTimer: number;
    smokeAccum: number;
    ranges: BuildingInstRanges;
  }
  const buildingVisuals: BuildingVisual[] = [];
  const crackMat = new THREE.MeshBasicMaterial({ color: 0x0b0e18, side: THREE.DoubleSide });
  const scorchMat = new THREE.MeshBasicMaterial({
    color: 0x181c28,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rubbleMat = new THREE.MeshToonMaterial({ color: 0x5c6270, gradientMap: grad });
  const rubbleDarkMat = new THREE.MeshToonMaterial({ color: 0x343947, gradientMap: grad });
  let warmPaneCount = 0;
  let coolPaneCount = 0;

  layout.forEach(([bx, bz, bw, bd, bh], idx) => {
    const col = pastelTints[idx % pastelTints.length];
    const maxHp = Math.round(160 + bh * 14);
    const box: BuildingBox = {
      id: idx + 1,
      x: bx,
      z: bz,
      w: bw,
      d: bd,
      h: bh,
      origH: bh,
      color: col,
      climbable: true,
      hp: maxHp,
      maxHp,
      damageStage: 0,
      destroyed: false,
    };
    buildings.push(box);

    // Raised sidewalk plaza around building (stays intact even if building collapses)
    const sw = new THREE.Mesh(new THREE.BoxGeometry(bw + 3.6, 0.22, bd + 3.6), sidewalkMat);
    sw.position.set(bx, 0.11, bz);
    sw.receiveShadow = true;
    addInkEdges(sw, 45);
    group.add(sw);

    const startChildIdx = group.children.length;
    const ranges: BuildingInstRanges = {
      hoods: [windowHoodMatrices.length, 0],
      balconies: [balconyMatrices.length, 0],
      rails: [railMatrices.length, 0],
      mullions: [mullionMatrices.length, 0],
      neons: [neonTubeMatrices.length, 0],
      warmPanes: [warmPaneCount, 0],
      coolPanes: [coolPaneCount, 0],
    };

    const isHeroHq = bx === 0 && bz === -64;
    const styleKind = isHeroHq
      ? 'artdeco'
      : bh >= 19
        ? (idx % 2 === 0 ? 'glass' : 'artdeco')
        : idx % 3 === 0
          ? 'brick'
          : 'classic';
    const hasSetback = bh >= 15 && (idx % 2 === 1 || isHeroHq);
    const podiumH = Math.min(4.6, bh * 0.42);
    const upperH = bh - podiumH;

    // 3A. Distinct Illustrated Storefront Ground Podium (5 themed shops + crisp PBR depth)
    const sfBaseTex = storefrontThemeTexes[idx % storefrontThemeTexes.length];
    const sfTex = sfBaseTex.clone();
    sfTex.needsUpdate = true;
    sfTex.repeat.set(Math.max(1, Math.round(bw / 8)), 1);
    const sfMat = new THREE.MeshStandardMaterial({
      map: sfTex,
      roughness: 0.52,
      metalness: 0.12,
    });

    const podium = new THREE.Mesh(new THREE.BoxGeometry(bw, podiumH, bd), [
      sfMat, sfMat, roofMat, sfMat, sfMat, sfMat,
    ]);
    podium.position.set(bx, podiumH / 2, bz);
    podium.castShadow = true;
    podium.receiveShadow = true;
    addInkEdges(podium, 38, 0.28);
    group.add(podium);

    // Architectural corner pilasters
    for (const px of [-bw * 0.5, bw * 0.5]) {
      for (const pz of [-bd * 0.5, bd * 0.5]) {
        const pilaster = new THREE.Mesh(
          new THREE.BoxGeometry(0.72, podiumH + 0.4, 0.72),
          styleKind === 'artdeco' ? brassTrimMat : stoneTrimMat
        );
        pilaster.position.set(bx + px, (podiumH + 0.4) / 2, bz + pz);
        pilaster.castShadow = true;
        addInkEdges(pilaster, 40, 0.25);
        group.add(pilaster);
      }
    }

    // Sloped Striped Storefront Canopies + Glowing Neon Storefront Sign above street-facing facades!
    const awnMat = awningMats[idx % awningMats.length];
    const awnW = bw * 0.72;
    const awnD = bd * 0.72;
    const facades: Array<[number, number, number, number]> = [
      [0, bd * 0.5 + 0.55, 0, awnW],
      [0, -bd * 0.5 - 0.55, Math.PI, awnW],
      [bw * 0.5 + 0.55, 0, Math.PI / 2, awnD],
      [-bw * 0.5 - 0.55, 0, -Math.PI / 2, awnD],
    ];
    facades.forEach(([ax, az, rotY, len], fIdx) => {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 1.35), awnMat);
      canopy.position.set(bx + ax, podiumH - 0.35, bz + az);
      canopy.rotation.order = 'YXZ';
      canopy.rotation.y = rotY;
      canopy.rotation.x = 0.34;
      canopy.castShadow = true;
      addInkEdges(canopy, 40, 0.26);
      group.add(canopy);

      if (fIdx === 0 || fIdx === (bx < 0 ? 2 : 3)) {
        const signMat = neonSignMats[(idx + fIdx) % neonSignMats.length];
        const sign = new THREE.Mesh(neonSignGeo, [
          trimMat, trimMat, trimMat, trimMat, signMat, signMat,
        ]);
        const sOff = fIdx === 0 ? bd * 0.5 + 0.16 : (bx < 0 ? 1 : -1) * (bw * 0.5 + 0.16);
        sign.position.set(
          bx + (fIdx === 0 ? 0 : sOff),
          podiumH + 0.45,
          bz + (fIdx === 0 ? sOff : 0)
        );
        sign.rotation.y = rotY;
        addInkEdges(sign, 40, 0.28);
        group.add(sign);
      }
    });

    // 3B. Upper Tower Body (gleaming stylized PBR glass, Art-Deco limestone/brass, warm brick, sunlit classic)
    const upperW = hasSetback ? bw * 0.84 : bw - 0.15;
    const upperD = hasSetback ? bd * 0.84 : bd - 0.15;
    const repX = Math.max(1, Math.round(upperW / 6));
    const repY = Math.max(1, Math.round(upperH / 6));
    const fb = facadeBump.clone();
    fb.needsUpdate = true;
    fb.repeat.set(repX, repY);

    let upperMat: THREE.Material;
    if (styleKind === 'glass') {
      const gt = glassTex.clone();
      gt.needsUpdate = true;
      gt.repeat.set(repX, repY);
      upperMat = new THREE.MeshPhysicalMaterial({
        map: gt,
        bumpMap: fb,
        bumpScale: 0.04,
        roughness: 0.16,
        metalness: 0.38,
        clearcoat: 0.72,
        clearcoatRoughness: 0.12,
      });
    } else if (styleKind === 'artdeco') {
      const adt = artDecoTex.clone();
      adt.needsUpdate = true;
      adt.repeat.set(repX, repY);
      upperMat = new THREE.MeshStandardMaterial({
        map: adt,
        bumpMap: fb,
        bumpScale: 0.06,
        roughness: 0.36,
        metalness: 0.22,
      });
    } else if (styleKind === 'brick') {
      const bt = brickTex.clone();
      bt.needsUpdate = true;
      bt.repeat.set(repX, repY);
      upperMat = new THREE.MeshStandardMaterial({
        map: bt,
        bumpMap: fb,
        bumpScale: 0.08,
        roughness: 0.76,
        metalness: 0.05,
      });
    } else {
      const ct = classicTex.clone();
      ct.needsUpdate = true;
      ct.repeat.set(repX, repY);
      upperMat = new THREE.MeshStandardMaterial({
        map: ct,
        bumpMap: fb,
        bumpScale: 0.05,
        color: col,
        roughness: 0.56,
        metalness: 0.10,
      });
    }

    const upper = new THREE.Mesh(new THREE.BoxGeometry(upperW, upperH, upperD), [
      upperMat, upperMat, roofMat, upperMat, upperMat, upperMat,
    ]);
    upper.position.set(bx, podiumH + upperH / 2, bz);
    upper.castShadow = true;
    upper.receiveShadow = true;
    addInkEdges(upper, 40, 0.26);
    group.add(upper);

    if (hasSetback) {
      const podiumCap = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.45, 0.38, bd + 0.45),
        styleKind === 'artdeco' ? brassTrimMat : stoneTrimMat
      );
      podiumCap.position.set(bx, podiumH + 0.15, bz);
      addInkEdges(podiumCap, 40, 0.25);
      group.add(podiumCap);
    }

    // 3C. Real 3D Architectural Relief (Instanced Windows, Balconies, Mullions, & Lit Accent Windows!)
    const floorStep = 3.2;
    const faceConfigs: Array<{ nx: number; nz: number; span: number; rotY: number }> = [
      { nx: 0, nz: upperD * 0.5, span: upperW, rotY: 0 },
      { nx: 0, nz: -upperD * 0.5, span: upperW, rotY: Math.PI },
      { nx: upperW * 0.5, nz: 0, span: upperD, rotY: Math.PI / 2 },
      { nx: -upperW * 0.5, nz: 0, span: upperD, rotY: -Math.PI / 2 },
    ];

    if (styleKind === 'glass') {
      for (const f of faceConfigs) {
        const cols = Math.max(2, Math.floor(f.span / 3.4));
        for (let c = 0; c <= cols; c++) {
          const offset = -f.span * 0.42 + (c / cols) * (f.span * 0.84);
          dummy.position.set(
            bx + f.nx + (f.rotY === 0 || f.rotY === Math.PI ? offset : Math.sign(f.nx) * 0.14),
            podiumH + upperH * 0.5,
            bz + f.nz + (f.rotY === 0 || f.rotY === Math.PI ? Math.sign(f.nz) * 0.14 : offset)
          );
          dummy.rotation.set(0, f.rotY, 0);
          dummy.scale.set(0.24, upperH, 0.28);
          dummy.updateMatrix();
          mullionMatrices.push(dummy.matrix.clone());
        }
        for (let fy = podiumH + 3.4; fy < bh - 1.5; fy += 3.6) {
          dummy.position.set(
            bx + f.nx + Math.sign(f.nx) * 0.14,
            fy,
            bz + f.nz + Math.sign(f.nz) * 0.14
          );
          dummy.rotation.set(0, f.rotY, 0);
          dummy.scale.set(f.span * 0.96, 0.24, 0.26);
          dummy.updateMatrix();
          mullionMatrices.push(dummy.matrix.clone());

          const fIdx = Math.round(fy);
          for (let c = 0; c < cols; c++) {
            if ((idx * 5 + fIdx + c * 3) % 7 === 0) {
              const offset = -f.span * 0.34 + (c / Math.max(1, cols - 1)) * (f.span * 0.68);
              dummy.position.set(
                bx + f.nx + (f.rotY === 0 || f.rotY === Math.PI ? offset : Math.sign(f.nx) * 0.08),
                fy - 1.6,
                bz + f.nz + (f.rotY === 0 || f.rotY === Math.PI ? Math.sign(f.nz) * 0.08 : offset)
              );
              dummy.rotation.set(0, f.rotY, 0);
              dummy.scale.set(1.8, 1.85, 0.08);
              dummy.updateMatrix();
              const isWarm = (idx + c + fIdx) % 2 === 0;
              glowPaneMatrices.push({ mat4: dummy.matrix.clone(), warm: isWarm });
              if (isWarm) warmPaneCount++;
              else coolPaneCount++;
            }
          }
        }
        dummy.position.set(
          bx + f.nx + Math.sign(f.nx) * 0.22,
          bh - 0.72,
          bz + f.nz + Math.sign(f.nz) * 0.22
        );
        dummy.rotation.set(0, f.rotY, 0);
        dummy.scale.set(f.span * 0.92, 0.24, 0.14);
        dummy.updateMatrix();
        neonTubeMatrices.push(dummy.matrix.clone());
      }
    } else {
      for (let fy = podiumH + 3.1; fy < bh - 1.5; fy += floorStep) {
        const ledge = new THREE.Mesh(new THREE.BoxGeometry(upperW + 0.48, 0.24, upperD + 0.48), stoneTrimMat);
        ledge.position.set(bx, fy - 1.05, bz);
        addInkEdges(ledge, 40);
        group.add(ledge);

        const floorNum = Math.round((fy - podiumH) / floorStep);
        for (const f of faceConfigs) {
          const bays = Math.max(2, Math.floor(f.span / 4.2));
          for (let b = 0; b < bays; b++) {
            const offset = -f.span * 0.34 + (b / Math.max(1, bays - 1)) * (f.span * 0.68);
            const wx = bx + f.nx + (f.rotY === 0 || f.rotY === Math.PI ? offset : Math.sign(f.nx) * 0.20);
            const wz = bz + f.nz + (f.rotY === 0 || f.rotY === Math.PI ? Math.sign(f.nz) * 0.20 : offset);

            dummy.position.set(wx, fy + 0.72, wz);
            dummy.rotation.set(0, f.rotY, 0);
            dummy.scale.set(1.75, 0.20, 0.38);
            dummy.updateMatrix();
            windowHoodMatrices.push(dummy.matrix.clone());

            for (const side of [-0.78, 0.78]) {
              dummy.position.set(
                wx + (f.rotY === 0 || f.rotY === Math.PI ? side : 0),
                fy,
                wz + (f.rotY === 0 || f.rotY === Math.PI ? 0 : side)
              );
              dummy.rotation.set(0, f.rotY, 0);
              dummy.scale.set(0.14, 1.32, 0.24);
              dummy.updateMatrix();
              mullionMatrices.push(dummy.matrix.clone());
            }

            if ((idx + floorNum + b) % 3 === 0) {
              const bxOff = bx + f.nx + (f.rotY === 0 || f.rotY === Math.PI ? offset : Math.sign(f.nx) * 0.48);
              const bzOff = bz + f.nz + (f.rotY === 0 || f.rotY === Math.PI ? Math.sign(f.nz) * 0.48 : offset);
              dummy.position.set(bxOff, fy - 0.85, bzOff);
              dummy.rotation.set(0, f.rotY, 0);
              dummy.scale.set(2.1, 0.20, 0.92);
              dummy.updateMatrix();
              balconyMatrices.push(dummy.matrix.clone());

              const rxOff = bx + f.nx + (f.rotY === 0 || f.rotY === Math.PI ? offset : Math.sign(f.nx) * 0.86);
              const rzOff = bz + f.nz + (f.rotY === 0 || f.rotY === Math.PI ? Math.sign(f.nz) * 0.86 : offset);
              dummy.position.set(rxOff, fy - 0.30, rzOff);
              dummy.scale.set(2.06, 0.62, 0.10);
              dummy.updateMatrix();
              railMatrices.push(dummy.matrix.clone());
            }
          }
        }
      }
    }

    // Bold Stepped Cornice Parapet
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(upperW + 0.85, 0.68, upperD + 0.85), trimMat);
    cornice.position.set(bx, bh - 0.25, bz);
    addInkEdges(cornice, 35);
    group.add(cornice);

    // Rooftop Silhouette Details (AC units, spinning fans, skylights, water towers, billboards, antennas & waving flags!)
    const ac = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.35, 2.2), acMat);
    ac.position.set(bx + upperW * 0.27, bh + 0.68, bz - upperD * 0.27);
    ac.castShadow = true;
    addInkEdges(ac, 35);
    group.add(ac);

    const fanGroup = new THREE.Group();
    fanGroup.position.set(bx + upperW * 0.27, bh + 1.40, bz - upperD * 0.27);
    const fanA = new THREE.Mesh(fanBladeGeo, trimMat);
    const fanB = new THREE.Mesh(fanBladeCrossGeo, trimMat);
    fanGroup.add(fanA, fanB);
    group.add(fanGroup);
    spinningFans.push(fanGroup);

    const skylight = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.36, 2.0), [
      trimMat, trimMat, skylightMat, trimMat, trimMat, trimMat,
    ]);
    skylight.position.set(bx - upperW * 0.24, bh + 0.18, bz - upperD * 0.24);
    addInkEdges(skylight, 35);
    group.add(skylight);

    // Waving Rooftop Flagpole on corner of midtown buildings
    if (idx % 2 === 0) {
      const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 6), stoneTrimMat);
      fPole.position.set(bx + upperW * 0.38, bh + 1.6, bz + upperD * 0.38);
      const rFlag = new THREE.Mesh(roofFlagGeo, bannerMats[idx % bannerMats.length]);
      rFlag.position.set(bx + upperW * 0.38 + 0.8, bh + 2.68, bz + upperD * 0.38);
      rFlag.castShadow = true;
      group.add(fPole, rFlag);
    }

    if (styleKind === 'brick' && idx % 2 === 0) {
      const wtBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.15, 1.5), trimMat);
      wtBase.position.set(bx - upperW * 0.26, bh + 0.58, bz + upperD * 0.25);
      addInkEdges(wtBase, 35);
      const wtTank = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.9, 12), waterTankMat);
      wtTank.position.set(bx - upperW * 0.26, bh + 2.08, bz + upperD * 0.25);
      wtTank.castShadow = true;
      addInkEdges(wtTank, 35);
      const wtBand = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 0.16, 12), trimMat);
      wtBand.position.set(bx - upperW * 0.26, bh + 1.95, bz + upperD * 0.25);
      const wtCap = new THREE.Mesh(new THREE.ConeGeometry(1.2, 0.78, 12), trimMat);
      wtCap.position.set(bx - upperW * 0.26, bh + 3.38, bz + upperD * 0.25);
      group.add(wtBase, wtTank, wtBand, wtCap);
    } else if (styleKind === 'glass') {
      const crown = new THREE.Mesh(new THREE.BoxGeometry(upperW * 0.54, 1.9, upperD * 0.54), trimMat);
      crown.position.set(bx - upperW * 0.10, bh + 0.95, bz - upperD * 0.10);
      crown.castShadow = true;
      addInkEdges(crown, 35);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 5.4, 8), stoneTrimMat);
      spire.position.set(bx - upperW * 0.24, bh + 4.1, bz - upperD * 0.24);
      const bMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(idx % 2 === 0 ? 0x52ebff : 0xff4a6a).multiplyScalar(1.45),
      });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), bMat);
      beacon.position.set(bx - upperW * 0.24, bh + 6.9, bz - upperD * 0.24);
      blinkingBeacons.push({ mat: bMat, phase: idx * 0.85 });
      group.add(crown, spire, beacon);
    } else if (idx % 3 === 1) {
      const bbMat = billboardMats[idx % billboardMats.length];
      const board = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.0, 0.36), [
        trimMat, trimMat, trimMat, trimMat, bbMat, bbMat,
      ]);
      board.position.set(bx, bh + 2.1, bz - upperD * 0.34);
      board.castShadow = true;
      addInkEdges(board, 35);
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.4, 0.28), trimMat);
      legL.position.set(bx - 2.2, bh + 0.65, bz - upperD * 0.34);
      const legR = legL.clone();
      legR.position.x = bx + 2.2;
      group.add(board, legL, legR);
    } else {
      const mansard = new THREE.Mesh(
        new THREE.CylinderGeometry(upperW * 0.52, upperW * 0.68, 1.6, 4),
        mansardMat
      );
      mansard.rotation.y = Math.PI / 4;
      mansard.position.set(bx, bh + 0.78, bz);
      addInkEdges(mansard, 35);
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 3.4, 6), stoneTrimMat);
      antenna.position.set(bx + upperW * 0.18, bh + 2.1, bz - upperD * 0.18);
      group.add(mansard, antenna);
    }

    // Reparent all building meshes added in this iteration into a per-building Group for shake & collapse physics
    const bGroup = new THREE.Group();
    const addedChildren = group.children.slice(startChildIdx);
    for (const ch of addedChildren) {
      bGroup.add(ch);
    }
    group.add(bGroup);

    // Damage Crack & Scorch Decals (shown when building takes damage)
    const crackGroup = new THREE.Group();
    crackGroup.visible = false;
    for (let f = 0; f < 4; f++) {
      const ang = (f * Math.PI) / 2;
      const isZ = f % 2 === 0;
      const dist = (isZ ? bd : bw) * 0.5 + 0.24;
      const scorch = new THREE.Mesh(new THREE.PlaneGeometry((isZ ? bw : bd) * 0.62, Math.min(7.5, bh * 0.55)), scorchMat);
      scorch.position.set(bx + Math.sin(ang) * dist, Math.min(bh * 0.45, 6.2), bz + Math.cos(ang) * dist);
      scorch.rotation.y = ang;
      crackGroup.add(scorch);

      for (let c = 0; c < 3; c++) {
        const crack = new THREE.Mesh(new THREE.BoxGeometry(0.28, bh * 0.42, 0.08), crackMat);
        const sideOff = (c - 1) * 2.4;
        crack.position.set(
          bx + Math.sin(ang) * (dist + 0.04) + Math.cos(ang) * sideOff,
          bh * 0.36 + (c % 2) * 1.4,
          bz + Math.cos(ang) * (dist + 0.04) - Math.sin(ang) * sideOff
        );
        crack.rotation.y = ang;
        crack.rotation.z = (c - 1) * 0.38;
        crackGroup.add(crack);
      }
    }
    bGroup.add(crackGroup);

    // Collapsed Rubble Mound (shown when building is destroyed)
    const rubbleGroup = new THREE.Group();
    rubbleGroup.position.set(bx, 0.22, bz);
    rubbleGroup.visible = false;
    const baseMound = new THREE.Mesh(new THREE.CylinderGeometry(bw * 0.36, bw * 0.54, 1.45, 7), rubbleMat);
    baseMound.position.y = 0.72;
    baseMound.castShadow = true;
    baseMound.receiveShadow = true;
    addInkEdges(baseMound, 35);
    rubbleGroup.add(baseMound);
    for (let k = 0; k < 6; k++) {
      const ka = (k / 6) * Math.PI * 2 + idx * 0.5;
      const chunk = new THREE.Mesh(
        new THREE.BoxGeometry(2.2 + (k % 2) * 1.1, 1.0 + (k % 3) * 0.4, 2.0),
        k % 2 === 0 ? rubbleDarkMat : rubbleMat
      );
      chunk.position.set(Math.cos(ka) * (bw * 0.28), 0.65 + (k % 2) * 0.35, Math.sin(ka) * (bd * 0.28));
      chunk.rotation.set(0.25 * (k % 3), ka, 0.32 * ((k + 1) % 2));
      chunk.castShadow = true;
      addInkEdges(chunk, 35);
      rubbleGroup.add(chunk);
    }
    group.add(rubbleGroup);

    ranges.hoods[1] = windowHoodMatrices.length;
    ranges.balconies[1] = balconyMatrices.length;
    ranges.rails[1] = railMatrices.length;
    ranges.mullions[1] = mullionMatrices.length;
    ranges.neons[1] = neonTubeMatrices.length;
    ranges.warmPanes[1] = warmPaneCount;
    ranges.coolPanes[1] = coolPaneCount;

    buildingVisuals.push({
      box,
      bGroup,
      crackGroup,
      rubbleGroup,
      collapseProgress: 0,
      shakeTimer: 0,
      smokeAccum: 0,
      ranges,
    });
  });

  // Flush all instanced architectural relief meshes (keep references so collapsed buildings hide cleanly)
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  let windowHoodInst: THREE.InstancedMesh | null = null;
  let balconyInst: THREE.InstancedMesh | null = null;
  let railInst: THREE.InstancedMesh | null = null;
  let mullionInst: THREE.InstancedMesh | null = null;
  let neonTubeInst: THREE.InstancedMesh | null = null;
  let warmPaneInst: THREE.InstancedMesh | null = null;
  let coolPaneInst: THREE.InstancedMesh | null = null;

  if (windowHoodMatrices.length > 0) {
    windowHoodInst = new THREE.InstancedMesh(unitBoxGeo, stoneTrimMat, windowHoodMatrices.length);
    windowHoodMatrices.forEach((m, i) => windowHoodInst!.setMatrixAt(i, m));
    windowHoodInst.castShadow = true;
    windowHoodInst.receiveShadow = true;
    group.add(windowHoodInst);
  }
  if (balconyMatrices.length > 0) {
    balconyInst = new THREE.InstancedMesh(unitBoxGeo, stoneTrimMat, balconyMatrices.length);
    balconyMatrices.forEach((m, i) => balconyInst!.setMatrixAt(i, m));
    balconyInst.castShadow = true;
    balconyInst.receiveShadow = true;
    group.add(balconyInst);
  }
  if (railMatrices.length > 0) {
    railInst = new THREE.InstancedMesh(unitBoxGeo, trimMat, railMatrices.length);
    railMatrices.forEach((m, i) => railInst!.setMatrixAt(i, m));
    group.add(railInst);
  }
  if (mullionMatrices.length > 0) {
    mullionInst = new THREE.InstancedMesh(unitBoxGeo, trimMat, mullionMatrices.length);
    mullionMatrices.forEach((m, i) => mullionInst!.setMatrixAt(i, m));
    group.add(mullionInst);
  }
  if (neonTubeMatrices.length > 0) {
    neonTubeInst = new THREE.InstancedMesh(unitBoxGeo, neonCrownMat, neonTubeMatrices.length);
    neonTubeMatrices.forEach((m, i) => neonTubeInst!.setMatrixAt(i, m));
    group.add(neonTubeInst);
  }
  const warmPanes = glowPaneMatrices.filter((p) => p.warm).map((p) => p.mat4);
  const coolPanes = glowPaneMatrices.filter((p) => !p.warm).map((p) => p.mat4);
  if (warmPanes.length > 0) {
    const warmMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe194).multiplyScalar(1.18) });
    warmPaneInst = new THREE.InstancedMesh(unitBoxGeo, warmMat, warmPanes.length);
    warmPanes.forEach((m, i) => warmPaneInst!.setMatrixAt(i, m));
    group.add(warmPaneInst);
  }
  if (coolPanes.length > 0) {
    const coolMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9ce9ff).multiplyScalar(1.14) });
    coolPaneInst = new THREE.InstancedMesh(unitBoxGeo, coolMat, coolPanes.length);
    coolPanes.forEach((m, i) => coolPaneInst!.setMatrixAt(i, m));
    group.add(coolPaneInst);
  }

  const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  function setBuildingInstancesVisible(bv: BuildingVisual, visible: boolean): void {
    const applyRange = (inst: THREE.InstancedMesh | null, mats: THREE.Matrix4[], range: [number, number]) => {
      if (!inst || range[1] <= range[0]) return;
      for (let i = range[0]; i < range[1]; i++) {
        inst.setMatrixAt(i, visible ? mats[i] : zeroMatrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    };
    applyRange(windowHoodInst, windowHoodMatrices, bv.ranges.hoods);
    applyRange(balconyInst, balconyMatrices, bv.ranges.balconies);
    applyRange(railInst, railMatrices, bv.ranges.rails);
    applyRange(mullionInst, mullionMatrices, bv.ranges.mullions);
    applyRange(neonTubeInst, neonTubeMatrices, bv.ranges.neons);
    applyRange(warmPaneInst, warmPanes, bv.ranges.warmPanes);
    applyRange(coolPaneInst, coolPanes, bv.ranges.coolPanes);
  }

  // Layered Comic Metropolis Skyline with Lit Window Facades & Cohesive Atmospheric Depth Haze
  const skylineFacadeTex = createOverhauledSkylineTexture();
  skylineFacadeTex.anisotropy = maxAnisotropy;
  const makeSkylineMat = (tintHex: number, emissiveHex: number, heightBlendMax: number, distBlend: number) => {
    const tex = skylineFacadeTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1, 2);
    const mat = new THREE.MeshToonMaterial({
      color: tintHex,
      map: tex,
      emissive: emissiveHex,
      emissiveMap: tex,
      emissiveIntensity: 0.45,
      gradientMap: grad,
    });
    mat.customProgramCacheKey = () => `skyline_atmo_v2_${tintHex}_${heightBlendMax}_${distBlend}`;
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        `varying float vSkylineWorldY;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vSkylineWorldY = (modelMatrix * vec4(transformed, 1.0)).y;
          `
        );
      shader.fragmentShader =
        `varying float vSkylineWorldY;\n` +
        shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          `
          float mistFade = 1.0 - smoothstep(2.0, ${heightBlendMax.toFixed(1)}, vSkylineWorldY);
          vec3 horizonMist = vec3(0.68, 0.86, 1.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, horizonMist, clamp(mistFade * 0.72 + ${distBlend.toFixed(2)}, 0.0, 0.86));
          #include <dithering_fragment>
          `
        );
    };
    return mat;
  };
  const skylineMatA = makeSkylineMat(0x88a9db, 0x3b598a, 24.0, 0.06);
  const skylineMatB = makeSkylineMat(0x7192c7, 0x2f4b78, 28.0, 0.10);
  const skylineFarMat = makeSkylineMat(0x9cbbe8, 0x456290, 42.0, 0.34);
  const skylineGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xbce8ff).multiplyScalar(1.20) });

  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2;
    const dist = 166 + (i % 2 === 0 ? 0 : 16) + Math.sin(ang * 5) * 6;
    const sx = Math.cos(ang) * dist;
    const sz = Math.sin(ang) * dist;
    const sw = 16 + Math.abs(Math.cos(ang * 3)) * 11;
    const sh = 30 + Math.abs(Math.sin(ang * 7)) * 38;
    const mat = i % 2 === 0 ? skylineMatA : skylineMatB;

    const base = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sw), mat);
    base.position.set(sx, sh / 2, sz);
    group.add(base);

    const tier = new THREE.Mesh(new THREE.BoxGeometry(sw * 0.64, sh * 0.25, sw * 0.64), mat);
    tier.position.set(sx, sh + sh * 0.12, sz);
    group.add(tier);

    const band = new THREE.Mesh(new THREE.BoxGeometry(sw * 0.68, 0.85, sw * 0.68), skylineGlowMat);
    band.position.set(sx, sh * 0.78, sz);
    group.add(band);

    if (i % 3 === 0) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.5, 11, 6), mat);
      spire.position.set(sx, sh + sh * 0.25 + 5.5, sz);
      group.add(spire);
      const bMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(i % 2 === 0 ? 0xff4a6a : 0x52ebff).multiplyScalar(1.4),
      });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), bMat);
      beacon.position.set(sx, sh + sh * 0.25 + 11.2, sz);
      blinkingBeacons.push({ mat: bMat, phase: i * 0.7 });
      group.add(beacon);
    }
  }

  for (let i = 0; i < 24; i++) {
    const ang = ((i + 0.5) / 24) * Math.PI * 2;
    const dist = 210 + (i % 3) * 10;
    const sx = Math.cos(ang) * dist;
    const sz = Math.sin(ang) * dist;
    const sw = 20 + Math.abs(Math.sin(ang * 4)) * 12;
    const sh = 46 + Math.abs(Math.cos(ang * 5)) * 44;
    const farTower = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sw), skylineFarMat);
    farTower.position.set(sx, sh / 2, sz);
    group.add(farTower);
  }

  // 4. Parkour Collectible Golden Cat Rings across rooftops & alleyways
  const ringGeo = new THREE.TorusGeometry(0.9, 0.18, 10, 20);
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xffd22e).multiplyScalar(1.28),
  });
  const ringCoreGeo = new THREE.OctahedronGeometry(0.28, 0);
  const ringCoreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xffffff).multiplyScalar(1.4),
  });

  const ringPositions: THREE.Vector3[] = [
    new THREE.Vector3(0, 2.2, 8),
    new THREE.Vector3(-40, 11.5, 26),
    new THREE.Vector3(-49, 13.5, 16),
    new THREE.Vector3(-40, 17.5, -10),
    new THREE.Vector3(40, 12.5, 26),
    new THREE.Vector3(49, 15.0, 16),
    new THREE.Vector3(40, 18.5, -10),
    new THREE.Vector3(0, 25.5, -64),
    new THREE.Vector3(-11, 21.0, -63),
    new THREE.Vector3(11, 21.0, -63),
    new THREE.Vector3(0, 7.6, -16),
    new THREE.Vector3(0, 2.2, 42),
  ];

  for (const rpos of ringPositions) {
    const mesh = new THREE.Mesh(ringGeo, ringMat);
    mesh.position.copy(rpos);
    mesh.castShadow = true;
    addInkEdges(mesh, 42);
    const core = new THREE.Mesh(ringCoreGeo, ringCoreMat);
    mesh.add(core);
    group.add(mesh);
    rings.push({ pos: rpos.clone(), collected: false, mesh });
  }

  // 5. Power Friends HQ Landmark Spire (crowning North Central Tower (0, -64, h=24) — heroic skyline focal anchor!)
  const hqBeaconGroup = new THREE.Group();
  hqBeaconGroup.position.set(0, 29.8, -64);
  const hqAtrium = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 5.2, 4.4, 8),
    new THREE.MeshPhysicalMaterial({
      color: 0x38d9ff,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 0.85,
      transparent: true,
      opacity: 0.84,
    })
  );
  hqAtrium.position.set(0, 26.2, -64);
  const hqGoldRing = new THREE.Mesh(new THREE.TorusGeometry(4.9, 0.34, 10, 24), brassTrimMat);
  hqGoldRing.rotation.x = Math.PI / 2;
  hqGoldRing.position.set(0, 28.4, -64);
  const hqSpire = new THREE.Mesh(new THREE.ConeGeometry(1.1, 8.5, 8), brassTrimMat);
  hqSpire.position.set(0, 32.8, -64);
  // Giant Glowing Rotating Golden Cat-Star Hero Emblem
  const emblemRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.32, 10, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffdc45).multiplyScalar(1.32) })
  );
  const emblemStar = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.55, 0),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x52f2ff).multiplyScalar(1.38) })
  );
  const earGeo = new THREE.ConeGeometry(0.62, 1.35, 4);
  const earL = new THREE.Mesh(earGeo, brassTrimMat);
  earL.position.set(-1.55, 2.25, 0);
  earL.rotation.z = 0.32;
  const earR = new THREE.Mesh(earGeo, brassTrimMat);
  earR.position.set(1.55, 2.25, 0);
  earR.rotation.z = -0.32;
  hqBeaconGroup.add(emblemRing, emblemStar, earL, earR);
  group.add(hqAtrium, hqGoldRing, hqSpire, hqBeaconGroup);

  // 6. Animated Elevated Metro Sky-Monorail gliding gracefully around the outer avenues (y = 26.5)
  const monorailRailMat = new THREE.MeshStandardMaterial({ color: 0xe6edf7, roughness: 0.34, metalness: 0.45 });
  const monorailGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x4beeff).multiplyScalar(1.35) });
  const monoRadius = 112;
  const monoY = 26.5;
  const monoTrack = new THREE.Mesh(new THREE.TorusGeometry(monoRadius, 0.55, 8, 72), monorailRailMat);
  monoTrack.rotation.x = Math.PI / 2;
  monoTrack.position.y = monoY;
  const monoGlowTrack = new THREE.Mesh(new THREE.TorusGeometry(monoRadius, 0.22, 6, 72), monorailGlowMat);
  monoGlowTrack.rotation.x = Math.PI / 2;
  monoGlowTrack.position.y = monoY + 0.52;
  group.add(monoTrack, monoGlowTrack);

  // Sleek 3-car animated Sky-Monorail train
  const skyMonorailCars: THREE.Group[] = [];
  const trainBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.22,
    metalness: 0.25,
    clearcoat: 0.85,
  });
  const trainStripeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff4769).multiplyScalar(1.25) });
  const trainWinMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7af2ff).multiplyScalar(1.3) });
  for (let c = 0; c < 3; c++) {
    const car = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 8.2), trainBodyMat);
    hull.position.y = 1.6;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.36, 8.3), trainStripeMat);
    stripe.position.y = 1.0;
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.72, 6.8), trainWinMat);
    win.position.y = 1.95;
    car.add(hull, stripe, win);
    group.add(car);
    skyMonorailCars.push(car);
  }

  // 7. Scenic Waterfront Harbor Seawall Promenade & Shimmering Animated Ocean Bay (replaces plain grey border wall!)
  const seawallStoneMat = new THREE.MeshStandardMaterial({ color: 0xefe5d4, roughness: 0.65, metalness: 0.06 });
  const seawallCapMat = new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.5, metalness: 0.1 });
  const seawallRailMat = new THREE.MeshStandardMaterial({ color: 0x26446b, roughness: 0.38, metalness: 0.55 });
  const makeSeawallSide = (w: number, d: number, px: number, pz: number) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, d), seawallStoneMat);
    base.position.set(px, 0.9, pz);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.32, d + 0.4), seawallCapMat);
    cap.position.set(px, 2.1, pz);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, d * 0.25), seawallRailMat);
    rail.position.set(px, 2.95, pz);
    g.add(base, cap, rail);
    return g;
  };
  group.add(
    makeSeawallSide(286, 3.2, 0, -bounds - 1.6),
    makeSeawallSide(286, 3.2, 0, bounds + 1.6),
    makeSeawallSide(3.2, 286, bounds + 1.6, 0),
    makeSeawallSide(3.2, 286, -bounds - 1.6, 0)
  );

  // Shimmering animated ocean bay water surrounding the island metropolis out to the skyline!
  const oceanBay = createOceanBayMaterial();
  const oceanPlane = new THREE.Mesh(new THREE.PlaneGeometry(760, 760), oceanBay.mat);
  oceanPlane.rotation.x = -Math.PI / 2;
  oceanPlane.position.y = -0.35;
  group.add(oceanPlane);

  function getFloorHeightAt(x: number, z: number, currentY: number): number {
    let maxH = 0;
    if (Math.abs(x) <= 26 && Math.abs(z + 16) <= 26) {
      maxH = Math.max(maxH, 0.24);
    }
    if (Math.abs(x) <= 13 && Math.abs(z - 22) <= 11) {
      maxH = Math.max(maxH, 0.28);
    }
    for (const b of buildings) {
      if (
        Math.abs(x - b.x) <= b.w * 0.5 + 0.35 &&
        Math.abs(z - b.z) <= b.d * 0.5 + 0.35 &&
        currentY >= b.h - 1.1
      ) {
        if (b.h > maxH) maxH = b.h;
      }
    }
    return maxH;
  }

  function resolveHorizontalCollision(
    pos: THREE.Vector3,
    radius: number,
    height: number,
    isGiantOrBoss = false
  ): THREE.Vector3 | null {
    pos.x = Math.max(-bounds + radius, Math.min(bounds - radius, pos.x));
    pos.z = Math.max(-bounds + radius, Math.min(bounds - radius, pos.z));

    let wallNormal: THREE.Vector3 | null = null;
    for (const b of buildings) {
      const effectiveH = b.destroyed ? 1.35 : b.h;
      if (pos.y >= effectiveH - 0.65) continue;
      if (pos.y + height < 0) continue;

      const hw = b.w * 0.5 + radius;
      const hd = b.d * 0.5 + radius;
      const dx = pos.x - b.x;
      const dz = pos.z - b.z;

      if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
        const penX = hw - Math.abs(dx);
        const penZ = hd - Math.abs(dz);
        if (penX < penZ) {
          const sx = dx >= 0 ? 1 : -1;
          pos.x = b.x + sx * hw;
          wallNormal = new THREE.Vector3(sx, 0, 0);
        } else {
          const sz = dz >= 0 ? 1 : -1;
          pos.z = b.z + sz * hd;
          wallNormal = new THREE.Vector3(0, 0, sz);
        }
      } else if (!b.destroyed && Math.abs(dx) < hw + 0.45 && Math.abs(dz) < hd + 0.45 && pos.y > 0.6) {
        const penX = hw - Math.abs(dx);
        const penZ = hd - Math.abs(dz);
        if (Math.abs(penX) < Math.abs(penZ)) {
          wallNormal = new THREE.Vector3(dx >= 0 ? 1 : -1, 0, 0);
        } else {
          wallNormal = new THREE.Vector3(0, 0, dz >= 0 ? 1 : -1);
        }
      }
    }

    // Solid cylinder collisions for all street props, trees, cars, hydrants, fountain, benches, traffic lights!
    if (!isGiantOrBoss) {
      for (const p of props) {
        if (p.destroyed) continue;
        if (pos.y >= p.pos.y + p.height - 0.25) continue;
        if (pos.y + height < p.pos.y) continue;
        const minDist = p.radius + radius;
        const dx = pos.x - p.pos.x;
        const dz = pos.z - p.pos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist) {
          const d = Math.sqrt(dSq) || 0.001;
          const nx = dx / d;
          const nz = dz / d;
          pos.x = p.pos.x + nx * minDist;
          pos.z = p.pos.z + nz * minDist;
        }
      }
    }

    return wallNormal;
  }

  function damageProp(
    p: DestructibleProp,
    dmg: number,
    impulseDir?: THREE.Vector3,
    feedback?: DestructionFeedback
  ): boolean {
    if (p.destroyed) return false;
    p.hp -= dmg;
    p.hitFlash = 0.25;
    if (p.hp <= 0) {
      p.destroyed = true;
      if (p.shadow) p.shadow.visible = false;
      if (p.extraMeshes) {
        for (const ex of p.extraMeshes) ex.visible = false;
      }
      // Launch destroyed prop with tumbling physics before hiding!
      const dir = impulseDir ? impulseDir.clone().setY(0).normalize() : new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
      const speed = p.kind === 'car_parked' || p.kind === 'car_moving' ? 16 : 12;
      flyingProps.push({
        prop: p,
        vel: new THREE.Vector3(dir.x * speed, 10 + Math.random() * 6, dir.z * speed),
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9),
        life: 1.25,
      });
      feedback?.onPropHit?.(p.pos.clone(), p.color, p.kind, true, dir);
      return true;
    }
    feedback?.onPropHit?.(p.pos.clone(), p.color, p.kind, false, impulseDir);
    return false;
  }

  function damageBuilding(
    bv: BuildingVisual,
    dmg: number,
    impulseDir?: THREE.Vector3,
    feedback?: DestructionFeedback
  ): boolean {
    const b = bv.box;
    if (b.destroyed) return false;
    b.hp = Math.max(0, b.hp - dmg);
    bv.shakeTimer = 0.45;

    const frac = b.hp / b.maxHp;
    if (b.hp <= 0) {
      b.destroyed = true;
      b.damageStage = 3;
      b.h = 1.35;
      b.climbable = false;
      bv.rubbleGroup.visible = true;
      bv.crackGroup.visible = true;
      setBuildingInstancesVisible(bv, false);
      feedback?.onBuildingHit?.(new THREE.Vector3(b.x, 2.0, b.z), b.color, true, b.origH, b.w, impulseDir);
      return true;
    } else if (frac < 0.38) {
      b.damageStage = 2;
      bv.crackGroup.visible = true;
    } else if (frac < 0.78) {
      b.damageStage = 1;
      bv.crackGroup.visible = true;
    }
    feedback?.onBuildingHit?.(new THREE.Vector3(b.x, Math.min(b.origH * 0.5, 5.5), b.z), b.color, false, b.origH, b.w, impulseDir);
    return false;
  }

  function applyDestructionRadius(
    center: THREE.Vector3,
    radius: number,
    damage: number,
    impulseDir?: THREE.Vector3,
    feedback?: DestructionFeedback
  ): number {
    let hits = 0;
    for (const p of props) {
      if (p.destroyed) continue;
      const dx = p.pos.x - center.x;
      const dz = p.pos.z - center.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= radius + p.radius) {
        const dir = impulseDir ?? new THREE.Vector3(dx, 0, dz).normalize();
        damageProp(p, damage, dir, feedback);
        hits++;
      }
    }
    for (const bv of buildingVisuals) {
      const b = bv.box;
      if (b.destroyed) continue;
      const nearestX = Math.max(b.x - b.w * 0.5, Math.min(center.x, b.x + b.w * 0.5));
      const nearestZ = Math.max(b.z - b.d * 0.5, Math.min(center.z, b.z + b.d * 0.5));
      const dist = Math.hypot(nearestX - center.x, nearestZ - center.z);
      if (dist <= radius) {
        const dir = impulseDir ?? new THREE.Vector3(b.x - center.x, 0, b.z - center.z).normalize();
        damageBuilding(bv, damage, dir, feedback);
        hits++;
      }
    }
    return hits;
  }

  function applyDestructionBeam(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    length: number,
    beamRadius: number,
    damage: number,
    feedback?: DestructionFeedback
  ): number {
    const flatDir = dir.clone().setY(0).normalize();
    let hits = 0;
    for (const p of props) {
      if (p.destroyed) continue;
      const toP = new THREE.Vector3(p.pos.x - origin.x, 0, p.pos.z - origin.z);
      const proj = toP.dot(flatDir);
      if (proj < 0 || proj > length) continue;
      const perpSq = toP.lengthSq() - proj * proj;
      const r = beamRadius + p.radius;
      if (perpSq <= r * r) {
        damageProp(p, damage, flatDir, feedback);
        hits++;
      }
    }
    for (const bv of buildingVisuals) {
      const b = bv.box;
      if (b.destroyed) continue;
      const toB = new THREE.Vector3(b.x - origin.x, 0, b.z - origin.z);
      const proj = toB.dot(flatDir);
      if (proj < -b.w * 0.5 || proj > length) continue;
      const perpSq = Math.max(0, toB.lengthSq() - proj * proj);
      const r = beamRadius + Math.max(b.w, b.d) * 0.52;
      if (perpSq <= r * r) {
        damageBuilding(bv, damage, flatDir, feedback);
        hits++;
      }
    }
    return hits;
  }

  function resetDestruction(): void {
    flyingProps.length = 0;
    for (const p of props) {
      p.hp = p.maxHp;
      p.destroyed = false;
      p.hitFlash = 0;
      p.mesh.visible = true;
      const orig = propOrigTransform.get(p.id);
      if (orig) {
        p.mesh.position.copy(orig.pos);
        p.mesh.rotation.copy(orig.rot);
      }
      if (p.shadow) p.shadow.visible = true;
      if (p.extraMeshes) {
        for (const ex of p.extraMeshes) ex.visible = true;
      }
    }
    for (const mv of movingVehicles) {
      mv.t = mv.initT;
    }
    for (const bv of buildingVisuals) {
      bv.box.hp = bv.box.maxHp;
      bv.box.h = bv.box.origH;
      bv.box.damageStage = 0;
      bv.box.destroyed = false;
      bv.box.climbable = true;
      bv.collapseProgress = 0;
      bv.shakeTimer = 0;
      bv.smokeAccum = 0;
      bv.bGroup.visible = true;
      bv.bGroup.position.set(0, 0, 0);
      bv.bGroup.rotation.set(0, 0, 0);
      bv.crackGroup.visible = false;
      bv.rubbleGroup.visible = false;
      setBuildingInstancesVisible(bv, true);
    }
  }

  function getDestroyedCounts(): { buildings: number; props: number } {
    let bCount = 0;
    let pCount = 0;
    for (const b of buildings) if (b.destroyed) bCount++;
    for (const p of props) if (p.destroyed) pCount++;
    return { buildings: bCount, props: pCount };
  }

  const animDummy = new THREE.Object3D();
  const sigGreenLit = new THREE.Color(0x38ff88).multiplyScalar(1.55);
  const sigYellowLit = new THREE.Color(0xffd838).multiplyScalar(1.55);
  const sigRedLit = new THREE.Color(0xff384a).multiplyScalar(1.55);
  const sigGreenDim = new THREE.Color(0x0b2a16);
  const sigYellowDim = new THREE.Color(0x2a2008);
  const sigRedDim = new THREE.Color(0x2e0a10);

  function sampleRoundedRect(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    r: number,
    tNorm: number,
    dir: 1 | -1
  ): { x: number; z: number; yaw: number } {
    const sx = maxX - minX - 2 * r;
    const sz = maxZ - minZ - 2 * r;
    const arc = 0.5 * Math.PI * r;
    const total = 2 * sx + 2 * sz + 4 * arc;
    let d = (((tNorm % 1) + 1) % 1) * total;
    let x = 0;
    let z = 0;
    let tx = 1;
    let tz = 0;

    if (d < sx) {
      x = minX + r + d;
      z = maxZ;
      tx = 1;
      tz = 0;
    } else if ((d -= sx) < arc) {
      const a = d / r;
      x = maxX - r + Math.sin(a) * r;
      z = maxZ - r + Math.cos(a) * r;
      tx = Math.cos(a);
      tz = -Math.sin(a);
    } else if ((d -= arc) < sz) {
      x = maxX;
      z = maxZ - r - d;
      tx = 0;
      tz = -1;
    } else if ((d -= sz) < arc) {
      const a = Math.PI * 0.5 + d / r;
      x = maxX - r + Math.sin(a) * r;
      z = minZ + r + Math.cos(a) * r;
      tx = Math.cos(a);
      tz = -Math.sin(a);
    } else if ((d -= arc) < sx) {
      x = maxX - r - d;
      z = minZ;
      tx = -1;
      tz = 0;
    } else if ((d -= sx) < arc) {
      const a = Math.PI + d / r;
      x = minX + r + Math.sin(a) * r;
      z = minZ + r + Math.cos(a) * r;
      tx = Math.cos(a);
      tz = -Math.sin(a);
    } else if ((d -= arc) < sz) {
      x = minX;
      z = minZ + r + d;
      tx = 0;
      tz = 1;
    } else {
      d -= sz;
      const a = Math.PI * 1.5 + d / r;
      x = minX + r + Math.sin(a) * r;
      z = maxZ - r + Math.cos(a) * r;
      tx = Math.cos(a);
      tz = -Math.sin(a);
    }

    return { x, z, yaw: Math.atan2(tx * dir, tz * dir) };
  }

  function update(elapsed: number, dt: number, onSmoke?: (pos: THREE.Vector3, withFire: boolean) => void): void {
    sky.uniforms.uTime.value = elapsed;
    waterShader.uTime.value = elapsed;
    grassTimeUniform.value = elapsed;
    windFlagTimeUniform.value = elapsed;

    // Traffic light 10-second cycle (NS Green -> NS Yellow -> EW Green -> EW Yellow)
    const sigT = elapsed % 10;
    for (const sig of trafficSignals) {
      if (sigT < 4.0) {
        sig.nsGreen.color.copy(sigGreenLit);
        sig.nsYellow.color.copy(sigYellowDim);
        sig.nsRed.color.copy(sigRedDim);
        sig.ewGreen.color.copy(sigGreenDim);
        sig.ewYellow.color.copy(sigYellowDim);
        sig.ewRed.color.copy(sigRedLit);
      } else if (sigT < 5.0) {
        sig.nsGreen.color.copy(sigGreenDim);
        sig.nsYellow.color.copy(sigYellowLit);
        sig.nsRed.color.copy(sigRedDim);
        sig.ewGreen.color.copy(sigGreenDim);
        sig.ewYellow.color.copy(sigYellowDim);
        sig.ewRed.color.copy(sigRedLit);
      } else if (sigT < 9.0) {
        sig.nsGreen.color.copy(sigGreenDim);
        sig.nsYellow.color.copy(sigYellowDim);
        sig.nsRed.color.copy(sigRedLit);
        sig.ewGreen.color.copy(sigGreenLit);
        sig.ewYellow.color.copy(sigYellowDim);
        sig.ewRed.color.copy(sigRedDim);
      } else {
        sig.nsGreen.color.copy(sigGreenDim);
        sig.nsYellow.color.copy(sigYellowDim);
        sig.nsRed.color.copy(sigRedLit);
        sig.ewGreen.color.copy(sigGreenDim);
        sig.ewYellow.color.copy(sigYellowLit);
        sig.ewRed.color.copy(sigRedDim);
      }
    }

    for (const c of driftingClouds) {
      c.obj.position.x = c.basePos.x + Math.sin(elapsed * 0.08 * c.speed + c.phase) * 9.0;
      c.obj.position.y = c.basePos.y + Math.sin(elapsed * 0.45 + c.phase) * 0.6;
    }

    // Animate Ocean Bay waves, Power Friends HQ Cat-Star Beacon & Elevated Sky-Monorail!
    oceanBay.uTime.value = elapsed;
    hqBeaconGroup.rotation.y = elapsed * 0.85;
    hqBeaconGroup.position.y = 29.8 + Math.sin(elapsed * 2.2) * 0.32;
    const monoBaseAngle = elapsed * 0.14;
    skyMonorailCars.forEach((car, ci) => {
      const a = monoBaseAngle - ci * 0.082;
      car.position.set(Math.cos(a) * monoRadius, monoY + 0.15, Math.sin(a) * monoRadius);
      car.rotation.y = -a;
    });

    for (const fan of spinningFans) {
      fan.rotation.y += dt * 7.5;
    }

    for (const b of blinkingBeacons) {
      const s = 0.65 + 0.55 * Math.sin(elapsed * 3.8 + b.phase);
      b.mat.color.setRGB(s * 0.9, s * 1.4, s * 1.6);
    }

    neonSignMats.forEach((m, ni) => {
      const pulse = 1.02 + 0.16 * Math.sin(elapsed * 3.2 + ni * 1.3);
      m.color.setScalar(pulse);
    });
    const crownPulse = 1.2 + 0.2 * Math.sin(elapsed * 2.4);
    neonCrownMat.color.setRGB(0.26 * crownPulse, 0.91 * crownPulse, 1.0 * crownPulse);

    for (const jet of animatedWaterJets) {
      jet.rotation.y += dt * 0.95;
      const scY = 0.92 + Math.sin(elapsed * 6.5) * 0.12;
      jet.scale.set(1.0, scY, 1.0);
    }

    for (let i = 0; i < dropletCount; i++) {
      const phase = ((elapsed * 0.95 + i / dropletCount) % 1);
      const ang = (i / dropletCount) * Math.PI * 2 + elapsed * 0.35;
      const rad = 0.25 + phase * 2.1;
      const y = 3.6 + phase * 1.1 - phase * phase * 3.2;
      animDummy.position.set(Math.cos(ang) * rad, Math.max(0.8, y), -16 + Math.sin(ang) * rad);
      animDummy.rotation.set(elapsed * 4 + i, elapsed * 3, 0);
      animDummy.scale.setScalar(0.8 + (1 - phase) * 0.6);
      animDummy.updateMatrix();
      dropletInst.setMatrixAt(i, animDummy.matrix);
    }
    dropletInst.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < parkLeafCount; i++) {
      const l = parkLeafData[i];
      const t = elapsed * l.speed + l.phase;
      const lx = l.cx + Math.sin(t) * l.amp;
      const lz = l.cz + Math.cos(t * 0.8) * l.amp;
      const cycle = (t * 0.18) % 1;
      const ly = 0.55 + (1 - cycle) * l.baseY;
      animDummy.position.set(lx, ly, lz);
      animDummy.rotation.set(t * 1.9, t * 2.3, t * 1.4);
      animDummy.scale.setScalar(0.85 + Math.sin(t * 2) * 0.2);
      animDummy.updateMatrix();
      parkLeafInst.setMatrixAt(i, animDummy.matrix);
    }
    parkLeafInst.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < sparkleCount; i++) {
      const sp = sparkleData[i];
      const t = elapsed * sp.speed + sp.phase;
      const twinkle = Math.max(0.05, 0.55 + 0.65 * Math.sin(t * 2.8));
      animDummy.position.set(
        sp.x + Math.sin(t * 0.7) * 0.5,
        sp.y + Math.sin(t * 1.3) * 0.45,
        sp.z + Math.cos(t * 0.6) * 0.5
      );
      animDummy.rotation.set(0, t * 2.0, 0);
      animDummy.scale.setScalar(twinkle);
      animDummy.updateMatrix();
      sparkleInst.setMatrixAt(i, animDummy.matrix);
    }
    sparkleInst.instanceMatrix.needsUpdate = true;

    // Update Moving Vehicles (only non-destroyed ones drive; keep prop collider pos synced!)
    for (const mv of movingVehicles) {
      if (mv.prop.destroyed) continue;
      mv.t += mv.speed * mv.dir * dt;
      const pose = sampleRoundedRect(mv.minX, mv.maxX, mv.minZ, mv.maxZ, mv.cornerR, mv.t, mv.dir);
      mv.obj.position.set(pose.x, Math.abs(Math.sin(elapsed * 11 + mv.phase)) * 0.025, pose.z);
      mv.obj.rotation.y = pose.yaw;
      mv.prop.pos.set(pose.x, 0, pose.z);
    }

    // Animate Flying Destroyed Props & Vehicles (gravity + tumble + bounce)
    for (let i = flyingProps.length - 1; i >= 0; i--) {
      const fp = flyingProps[i];
      fp.life -= dt;
      fp.vel.y -= 28 * dt;
      fp.prop.mesh.position.addScaledVector(fp.vel, dt);
      if (fp.prop.mesh.position.y < 0.2) {
        fp.prop.mesh.position.y = 0.2;
        fp.vel.y = Math.abs(fp.vel.y) * 0.35;
        fp.vel.x *= 0.7;
        fp.vel.z *= 0.7;
      }
      fp.prop.mesh.rotation.x += fp.rotVel.x * dt;
      fp.prop.mesh.rotation.y += fp.rotVel.y * dt;
      fp.prop.mesh.rotation.z += fp.rotVel.z * dt;
      if (fp.life <= 0) {
        fp.prop.mesh.visible = false;
        flyingProps.splice(i, 1);
      }
    }

    // Animate Damaged & Collapsing Buildings (shake, crumble sink, rising smoke/fire!)
    for (const bv of buildingVisuals) {
      if (bv.shakeTimer > 0) {
        bv.shakeTimer = Math.max(0, bv.shakeTimer - dt);
        if (!bv.box.destroyed) {
          const amp = bv.shakeTimer * 0.45;
          bv.bGroup.position.set(Math.sin(elapsed * 65) * amp, 0, Math.cos(elapsed * 58) * amp);
        }
      } else if (!bv.box.destroyed) {
        bv.bGroup.position.set(0, 0, 0);
      }

      if (bv.box.destroyed && bv.collapseProgress < 1) {
        bv.collapseProgress = Math.min(1, bv.collapseProgress + dt * 1.15);
        const p = bv.collapseProgress;
        bv.bGroup.position.set(
          Math.sin(elapsed * 55) * (1 - p) * 0.45,
          -p * (bv.box.origH + 1.5),
          Math.cos(elapsed * 49) * (1 - p) * 0.45
        );
        if (bv.collapseProgress >= 1) {
          bv.bGroup.visible = false;
        }
      }

      if (bv.box.damageStage >= 1 && onSmoke) {
        bv.smokeAccum += dt;
        const interval = bv.box.destroyed ? 0.55 : bv.box.damageStage === 2 ? 0.32 : 0.65;
        if (bv.smokeAccum >= interval) {
          bv.smokeAccum = 0;
          const sy = bv.box.destroyed ? 1.4 : Math.min(bv.box.origH * 0.55, 7.0);
          onSmoke(new THREE.Vector3(bv.box.x, sy, bv.box.z), bv.box.damageStage >= 2);
        }
      }
    }

    for (const r of rings) {
      if (r.collected) continue;
      r.mesh.position.y = r.pos.y + Math.sin(elapsed * 2.8 + r.pos.x) * 0.16;
    }
  }

  // Cache all streetlamp LampHalo materials once so evening/night glow updates in O(N) without allocations
  const lampHaloMaterials: THREE.MeshBasicMaterial[] = [];
  group.traverse((child) => {
    if (child.name === 'LampHalo' && (child as THREE.Mesh).isMesh) {
      const m = (child as THREE.Mesh).material;
      if (!Array.isArray(m) && (m as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
        lampHaloMaterials.push(m as THREE.MeshBasicMaterial);
      }
    }
  });

  function applyDayNight(sample: DayNightSample): void {
    sky.uniforms.topColor.value.setHex(sample.skyTopHex);
    sky.uniforms.midColor.value.setHex(sample.skyMidHex);
    sky.uniforms.horizonColor.value.setHex(sample.skyHorizonHex);
    sky.uniforms.sunGlowColor.value.setHex(sample.sunGlowHex);
    sky.uniforms.cloudTopColor.value.setHex(sample.cloudTopHex);
    sky.uniforms.cloudShadeColor.value.setHex(sample.cloudShadeHex);
    sky.uniforms.sunDir.value.set(sample.sunDir[0], sample.sunDir[1], sample.sunDir[2]);
    sky.uniforms.moonDir.value.set(sample.moonDir[0], sample.moonDir[1], sample.moonDir[2]);
    sky.uniforms.sunVisibility.value = sample.sunVisibility;
    sky.uniforms.moonVisibility.value = sample.moonVisibility;
    sky.uniforms.starOpacity.value = sample.starOpacity;
    sky.uniforms.nightMix.value = sample.nightMix;

    cloudMat.uniforms.uSunDir.value.set(
      sample.keyLightDir[0],
      sample.keyLightDir[1],
      sample.keyLightDir[2]
    );
    cloudMat.uniforms.uTopColor.value.setHex(sample.cloudTopHex);
    cloudMat.uniforms.uShadeColor.value.setHex(sample.cloudShadeHex);
    cloudMat.uniforms.uRimColor.value.setHex(sample.cloudRimHex);

    oceanBay.mat.uniforms.uSunDir.value.set(
      sample.keyLightDir[0],
      sample.keyLightDir[1],
      sample.keyLightDir[2]
    );
    oceanBay.mat.uniforms.uDeep.value.setHex(sample.oceanDeepHex);
    oceanBay.mat.uniforms.uMid.value.setHex(sample.oceanMidHex);
    oceanBay.mat.uniforms.uHorizon.value.setHex(sample.oceanHorizonHex);

    for (let i = 0; i < lampHaloMaterials.length; i++) {
      lampHaloMaterials[i].opacity = sample.lampHaloOpacity;
    }
  }

  return {
    group,
    buildings,
    props,
    rings,
    bounds,
    getFloorHeightAt,
    resolveHorizontalCollision,
    applyDestructionRadius,
    applyDestructionBeam,
    resetDestruction,
    getDestroyedCounts,
    applyDayNight,
    update,
  };
}

/**
 * Merges a small array of indexed/non-indexed BufferGeometries into a single BufferGeometry
 * (used for crossed grass tuft blades so 680 tufts render in 1 InstancedMesh draw call).
 */
function mergeSimplePlanes(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIdx = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of nonIdx) {
    totalVerts += g.getAttribute('position').count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let vOffset = 0;
  for (const g of nonIdx) {
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      const dst3 = (vOffset + i) * 3;
      const dst2 = (vOffset + i) * 2;
      positions[dst3] = pos.getX(i);
      positions[dst3 + 1] = pos.getY(i);
      positions[dst3 + 2] = pos.getZ(i);
      if (norm) {
        normals[dst3] = norm.getX(i);
        normals[dst3 + 1] = norm.getY(i);
        normals[dst3 + 2] = norm.getZ(i);
      }
      if (uv) {
        uvs[dst2] = uv.getX(i);
        uvs[dst2 + 1] = uv.getY(i);
      }
    }
    vOffset += pos.count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return merged;
}
