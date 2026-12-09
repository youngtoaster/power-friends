import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CAT_ORDER, CAT_SPECS, CatId, FormMode } from './types';
import { BodyMirrorPose } from './bodyControlLogic';
import {
  createOverhauledToonGradient,
  getHeroSuitBumpTexture,
  getKittyFurBumpTexture,
  getMechPanelBumpTexture,
} from './artOverhaul';
import {
  animateHeroOverhaulExtras,
  attachHeroUpgrades,
  attachKittyUpgrades,
  attachMechUpgrades,
  attachMegaZordUpgrades,
  convertHeroFormMaterial,
} from './heroOverhaul';
import { getHeroOutlineProfile, type HeroFormKind } from './heroOverhaulLogic';

export interface LoadedModels {
  kitties: Record<CatId, THREE.Group>;
  heroes: Record<CatId, THREE.Group>;
  mechs: Record<CatId, THREE.Group>;
  giant: THREE.Group;
  ratGrunt: THREE.Group;
  ratBoss: THREE.Group;
  citizen: THREE.Group;
  props: {
    treeA: THREE.Group;
    treeB: THREE.Group;
    lamp: THREE.Group;
    bench: THREE.Group;
    hydrant: THREE.Group;
    fountain: THREE.Group;
    carSedan: THREE.Group;
    carSport: THREE.Group;
    carVan: THREE.Group;
  };
}

let cachedGradientMap: THREE.DataTexture | null = null;
let cachedContactShadowTex: THREE.CanvasTexture | null = null;
const outlineMatCache = new Map<string, THREE.ShaderMaterial>();
const sharedTimeUniform = { value: 0 };
const sharedSunDirUniform = { value: new THREE.Vector3(44, 52, 18).normalize() };

export function updateSharedModelShaderTime(elapsed: number): void {
  sharedTimeUniform.value = elapsed;
}

export function setSharedSunDirection(dir: THREE.Vector3): void {
  sharedSunDirUniform.value.copy(dir).normalize();
}

export function getSharedSunDirUniform(): { value: THREE.Vector3 } {
  return sharedSunDirUniform;
}

export function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0.0, 'rgba(8, 12, 26, 0.62)');
  grad.addColorStop(0.48, 'rgba(10, 15, 32, 0.36)');
  grad.addColorStop(0.82, 'rgba(12, 18, 36, 0.10)');
  grad.addColorStop(1.0, 'rgba(12, 18, 36, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedContactShadowTex = tex;
  return tex;
}

export function createContactShadowMesh(radiusX = 1, radiusZ = radiusX): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ContactShadow';
  mesh.renderOrder = 1;
  return mesh;
}

export function getComicGradientMap(): THREE.DataTexture {
  if (cachedGradientMap) return cachedGradientMap;
  cachedGradientMap = createOverhauledToonGradient();
  return cachedGradientMap;
}

export interface ComicRimOptions {
  rimColorHex?: number;
  rimStrength?: number;
  specStrength?: number;
  halftoneStrength?: number;
  windSway?: number;
  furSoftness?: number;
  heroArmor?: boolean;
}

/**
 * Enhances MeshToonMaterial with stylized comic-book world-sun-aligned dual Fresnel rim lighting,
 * sharp two-tier cel specular pop, anodized metallic hero armor sheen, subtle Ben-Day halftone shadow dots,
 * velvety feline fur peach-fuzz rim, and organic wind sway.
 */
export function applyComicRimShader(
  mat: THREE.MeshToonMaterial,
  rimColorHex = 0xa8e4ff,
  rimStrength = 0.45,
  opts: Omit<ComicRimOptions, 'rimColorHex' | 'rimStrength'> = {}
): THREE.MeshToonMaterial {
  const specStrength = opts.specStrength ?? 0.24;
  const halftoneStrength = opts.halftoneStrength ?? 0.0;
  const windSway = opts.windSway ?? 0.0;
  const furSoftness = opts.furSoftness ?? 0.0;
  const heroArmor = opts.heroArmor ? 1.0 : 0.0;

  const rimCol = new THREE.Color(rimColorHex);
  mat.customProgramCacheKey = () =>
    `comic_fx_v5_${rimColorHex}_${rimStrength.toFixed(2)}_${specStrength.toFixed(2)}_${halftoneStrength.toFixed(2)}_${windSway.toFixed(2)}_${furSoftness.toFixed(2)}_${heroArmor}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimCol };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.uniforms.uSpecStrength = { value: specStrength };
    shader.uniforms.uHalftoneStrength = { value: halftoneStrength };
    shader.uniforms.uWindSway = { value: windSway };
    shader.uniforms.uFurSoftness = { value: furSoftness };
    shader.uniforms.uHeroArmor = { value: heroArmor };
    shader.uniforms.uTime = sharedTimeUniform;
    shader.uniforms.uSunDir = sharedSunDirUniform;

    if (windSway > 0.001) {
      shader.vertexShader =
        `uniform float uTime;\nuniform float uWindSway;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vec3 wOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float treePhase = wOrigin.x * 0.27 + wOrigin.z * 0.31;
          float swayMask = clamp(position.y * 0.22, 0.0, 1.5);
          float gust = 0.78 + 0.22 * sin(uTime * 0.85 + treePhase * 0.5);
          transformed.x += sin(uTime * 2.15 + treePhase + position.y * 0.85 + position.z * 0.65) * uWindSway * swayMask * gust;
          transformed.z += cos(uTime * 1.75 + treePhase * 1.2 + position.x * 0.75) * uWindSway * 0.65 * swayMask * gust;
          `
        );
    }

    shader.fragmentShader =
      `uniform vec3 uRimColor;\nuniform float uRimStrength;\nuniform float uSpecStrength;\nuniform float uHalftoneStrength;\nuniform float uFurSoftness;\nuniform float uHeroArmor;\nuniform vec3 uSunDir;\n` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 rimN = normalize(vNormal);
        vec3 rimV = normalize(vViewPosition);
        vec3 keyDir = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
        float ndotv = clamp(dot(rimN, rimV), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, uFurSoftness > 0.01 ? 1.85 : (uHeroArmor > 0.5 ? 2.25 : 2.55));
        float rimBand = uFurSoftness > 0.01
          ? smoothstep(0.16, 0.62, fresnel)
          : (uHeroArmor > 0.5 ? smoothstep(0.24, 0.42, fresnel) : smoothstep(0.28, 0.46, fresnel));
        float sunFacing = clamp(dot(rimN, keyDir) * 0.5 + 0.5, 0.0, 1.0);
        float keyWeight = uHeroArmor > 0.5 ? (0.52 + 0.82 * sunFacing) : (0.42 + 0.75 * sunFacing);
        // Hero key rim + cool azure shadow-side comic contour rim
        outgoingLight += uRimColor * rimBand * uRimStrength * keyWeight;
        outgoingLight += vec3(0.36, 0.76, 1.0) * rimBand * (uRimStrength * (uHeroArmor > 0.5 ? 0.44 : 0.34)) * (1.0 - sunFacing);

        if (uFurSoftness > 0.01) {
          // Soft velvety peach-fuzz wrap & subtle painterly fur-tuft sheen
          float velvetSheen = pow(1.0 - ndotv, 1.35) * (0.35 + 0.65 * sunFacing);
          float furMicro = sin(gl_FragCoord.x * 0.45 + gl_FragCoord.y * 0.85) * 0.5 + 0.5;
          outgoingLight += mix(uRimColor, vec3(1.0, 0.97, 0.90), 0.45) * velvetSheen * (0.14 + 0.04 * furMicro) * uFurSoftness;
        }

        if (uSpecStrength > 0.001) {
          vec3 halfV = normalize(keyDir + rimV);
          float ndoth = max(dot(rimN, halfV), 0.0);
          if (uHeroArmor > 0.5) {
            // Next-level comic-book armored hero specular: crisp white-gold slash + anodized metallic sheen band
            float sharpSpec = smoothstep(0.54, 0.62, pow(ndoth, 58.0));
            float broadSheen = smoothstep(0.18, 0.28, pow(ndoth, 16.0)) * 0.28;
            float upPop = clamp(rimN.y * 0.5 + 0.5, 0.0, 1.0);
            outgoingLight += vec3(1.0, 0.98, 0.90) * sharpSpec * (uSpecStrength * 0.95);
            outgoingLight += mix(uRimColor, vec3(1.0, 0.96, 0.88), 0.40) * broadSheen * (uSpecStrength * 0.55) * (0.65 + 0.35 * upPop);
          } else {
            float shininess = uSpecStrength >= 0.30 ? 46.0 : 22.0;
            float spec = pow(ndoth, shininess);
            float specCore = smoothstep(0.44, 0.52, spec);
            float specSheen = uSpecStrength >= 0.30 ? smoothstep(0.16, 0.25, spec) * 0.34 : 0.0;
            outgoingLight += vec3(1.0, 0.96, 0.86) * (specCore + specSheen) * uSpecStrength;
          }
        }

        if (uHeroArmor > 0.5) {
          // Keep painted comic armor crisp & saturated below selective HDR bloom threshold (1.02)
          outgoingLight = min(outgoingLight, vec3(0.97));
        }

        if (uHalftoneStrength > 0.001) {
          float lum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
          if (lum < 0.38) {
            vec2 cell = fract(gl_FragCoord.xy * 0.16) - 0.5;
            float dotDist = length(cell);
            float dotMask = 1.0 - smoothstep(0.18, 0.26, dotDist);
            float shadowWeight = smoothstep(0.38, 0.12, lum);
            outgoingLight *= 1.0 - dotMask * shadowWeight * uHalftoneStrength;
          }
        }
        #include <opaque_fragment>
        `
      );
  };
  return mat;
}

export function getComicOutlineMaterial(thickness: number): THREE.ShaderMaterial {
  const key = thickness.toFixed(4);
  const existing = outlineMatCache.get(key);
  if (existing) return existing;

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(0x16223e) },
    },
    vertexShader: `
      uniform float uThickness;
      void main() {
        vec3 n = length(normal) > 0.0001 ? normalize(normal) : vec3(0.0, 1.0, 0.0);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float viewDist = length(mvPos.xyz);
        float adaptive = clamp(viewDist * 0.048, 0.78, 1.82);
        vec3 pos = position + n * (uThickness * adaptive);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
  });
  outlineMatCache.set(key, mat);
  return mat;
}

/**
 * Computes position-averaged smooth normals on a cloned BufferGeometry so
 * inverted-hull comic outlines never crack open along hard beveled corners.
 */
export function buildSmoothOutlineGeometry(srcGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = srcGeo.clone();
  const posAttr = geo.getAttribute('position');
  if (!posAttr) return geo;

  geo.computeVertexNormals();
  const normAttr = geo.getAttribute('normal');
  if (!normAttr) return geo;

  const accum = new Map<string, [number, number, number]>();
  for (let i = 0; i < posAttr.count; i++) {
    const k = `${Math.round(posAttr.getX(i) * 1000)},${Math.round(posAttr.getY(i) * 1000)},${Math.round(posAttr.getZ(i) * 1000)}`;
    const prev = accum.get(k);
    const nx = normAttr.getX(i);
    const ny = normAttr.getY(i);
    const nz = normAttr.getZ(i);
    if (prev) {
      prev[0] += nx;
      prev[1] += ny;
      prev[2] += nz;
    } else {
      accum.set(k, [nx, ny, nz]);
    }
  }

  for (let i = 0; i < posAttr.count; i++) {
    const k = `${Math.round(posAttr.getX(i) * 1000)},${Math.round(posAttr.getY(i) * 1000)},${Math.round(posAttr.getZ(i) * 1000)}`;
    const sum = accum.get(k)!;
    const len = Math.hypot(sum[0], sum[1], sum[2]) || 1;
    normAttr.setXYZ(i, sum[0] / len, sum[1] / len, sum[2] / len);
  }
  normAttr.needsUpdate = true;
  return geo;
}

function shouldSkipOutline(meshName: string): boolean {
  return (
    meshName.startsWith('Glow_') ||
    meshName.includes('Pupil') ||
    meshName.includes('Shine') ||
    meshName.includes('Sclera') ||
    meshName.includes('Eye') ||
    meshName.includes('Eyelid') ||
    meshName.includes('Lash') ||
    meshName.includes('Brow') ||
    meshName.includes('Mouth') ||
    meshName.includes('Whisker') ||
    meshName.includes('ToePad') ||
    meshName.includes('BellSlit') ||
    meshName.includes('Metal_Ring') ||
    meshName.includes('Metal_WhiskerFin') ||
    meshName.includes('Metal_Antenna') ||
    meshName.includes('Metal_NoseBridge') ||
    meshName.includes('Metal_EarTrim') ||
    meshName.includes('Visor') ||
    meshName.includes('Flame') ||
    meshName.includes('Laser') ||
    meshName.includes('BowString') ||
    meshName.includes('Nose') ||
    meshName.includes('WaterPool') ||
    meshName.includes('LampBulb') ||
    meshName.includes('Headlight') ||
    meshName.includes('Taillight') ||
    meshName.includes('TaxiSign') ||
    meshName.includes('Stripe_') ||
    meshName.includes('Piston') ||
    meshName.includes('Fang') ||
    meshName.includes('CanopyRib') ||
    meshName.includes('KnuckleBar')
  );
}

function shouldSkipPanelEdges(meshName: string): boolean {
  return (
    shouldSkipOutline(meshName) ||
    meshName.startsWith('Metal_') ||
    meshName.includes('Claw') ||
    meshName.includes('Joint') ||
    meshName.includes('KneeDrum') ||
    meshName.includes('Elbow') ||
    meshName.includes('Nozzle') ||
    meshName.includes('Mane') ||
    meshName.includes('WingBlade') ||
    meshName.includes('Thumb')
  );
}

function isAnimatedPulseNode(meshName: string): boolean {
  return (
    meshName.includes('Core') ||
    meshName.includes('Gem') ||
    meshName.includes('Blade') ||
    meshName.includes('Thruster') ||
    meshName.includes('Muzzle') ||
    meshName.includes('ShieldTrim') ||
    meshName.includes('Cockpit') ||
    meshName.includes('Vent') ||
    meshName.includes('Jet') ||
    meshName.includes('Holo') ||
    meshName.includes('Dagger') ||
    meshName.includes('StaffTip') ||
    meshName.includes('TailTip') ||
    meshName.includes('RibbonTip') ||
    meshName.includes('AntennaTip') ||
    meshName.includes('MegaKnuckle') ||
    meshName.includes('BigClawEdge') ||
    meshName.includes('HydroEdge') ||
    meshName.includes('BowTip') ||
    meshName.includes('Arrow') ||
    meshName.includes('Visor') ||
    meshName.includes('Conduit') ||
    meshName.includes('Afterburner') ||
    meshName.includes('SabreBlade') ||
    meshName.includes('EarSensor') ||
    meshName.includes('Turbine') ||
    meshName.includes('Mortar') ||
    meshName.includes('MissileTip') ||
    meshName.includes('WingTrim') ||
    meshName.includes('KneeEye') ||
    meshName.includes('ShoulderEye') ||
    meshName.includes('LionEye') ||
    meshName.includes('BeltGem') ||
    meshName.includes('HeadGem') ||
    meshName.includes('PodCore') ||
    meshName.includes('BackThruster') ||
    meshName.includes('ChestVent') ||
    meshName.includes('ArmL_Vent') ||
    meshName.includes('ArmR_Vent') ||
    meshName.includes('CannonMuzzle')
  );
}

function convertToComicMaterial(
  srcMat: THREE.Material,
  meshName: string,
  rimStrength: number,
  rimColorHex: number,
  specStrength: number,
  halftoneStrength: number,
  windSway = 0,
  furSoftness = 0,
  heroArmor = false
): THREE.Material {
  const grad = getComicGradientMap();
  if ((srcMat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
    const std = srcMat as THREE.MeshStandardMaterial;
    const emissiveLum = std.emissive.r + std.emissive.g + std.emissive.b;
    const isGlowing = emissiveLum > 0.12 && std.emissiveIntensity > 0.2;
    if (isGlowing) {
      // Crisp HDR selective bloom on visors, cores, blades, thrusters, collar gems, and lamp bulbs
      const isVisorOrEye =
        meshName.includes('Visor') ||
        meshName.includes('Eye') ||
        meshName.includes('Shine');
      const isBodyAccentGlow =
        meshName.includes('Vent') ||
        meshName.includes('KneeCore') ||
        meshName.includes('BackVent') ||
        meshName.includes('ShoulderVent') ||
        meshName.includes('HeelJet') ||
        meshName.includes('TailTip') ||
        meshName.includes('RibbonTip') ||
        meshName.includes('BeltGem') ||
        meshName.includes('PodCore');
      const isLampBulb = meshName === 'Glow_LampBulb';
      const hdrMult = isLampBulb
        ? 0.96
        : isVisorOrEye
          ? (std.map ? 1.08 : 1.15)
          : isBodyAccentGlow
            ? 1.08
            : 1.18;
      const glowColor = std.map
        ? new THREE.Color(hdrMult, hdrMult, hdrMult)
        : std.emissive.clone().lerp(std.color, 0.22).multiplyScalar(hdrMult);
      const basic = new THREE.MeshBasicMaterial({
        name: std.name,
        color: glowColor,
        map: std.map ?? null,
      });
      if (basic.map) {
        basic.map.colorSpace = THREE.SRGBColorSpace;
        basic.map.needsUpdate = true;
      }
      if (isAnimatedPulseNode(meshName)) {
        basic.userData.baseGlow = glowColor.clone();
      }
      return basic;
    }

    const matName = std.name || '';
    const isStylizedEye = meshName.startsWith('Eye_');
    const isCloth = matName.includes('Cloth') || meshName.includes('Cape') || meshName.includes('Scarf') || meshName.includes('Ribbon');
    const isMatteUndersuit =
      matName.includes('Undersuit') ||
      matName.endsWith('_Dark') ||
      meshName.startsWith('UpperArm_') ||
      meshName.startsWith('Thigh_') ||
      meshName === 'Abs' ||
      meshName === 'Neck';
    const isMetallicHardware =
      meshName.startsWith('Metal_') ||
      matName.includes('MetalTrim') ||
      matName.includes('Steel') ||
      matName.includes('Gold') ||
      meshName === 'Collar' ||
      meshName.includes('Bell') ||
      meshName.includes('PawTag');
    const isGlossyNose = meshName === 'Nose';
    const isInkAccent = meshName.includes('Lash') || meshName.includes('Mouth') || meshName.includes('Whisker');

    const bumpOverlay =
      isStylizedEye || isInkAccent || isGlossyNose
        ? null
        : furSoftness > 0.05
          ? getKittyFurBumpTexture()
          : heroArmor
            ? getHeroSuitBumpTexture()
            : isMetallicHardware || specStrength >= 0.3
              ? getMechPanelBumpTexture()
              : null;

    const upgradedColor = std.color.clone();
    if (!isStylizedEye && !isInkAccent) {
      const hsl = { h: 0, s: 0, l: 0 };
      upgradedColor.getHSL(hsl);
      upgradedColor.setHSL(hsl.h, Math.min(1, hsl.s * 1.12), Math.min(0.95, hsl.l * 1.04));
    }

    const toon = new THREE.MeshToonMaterial({
      name: std.name,
      color: upgradedColor,
      map: std.map ?? null,
      bumpMap: bumpOverlay,
      bumpScale: furSoftness > 0.05 ? 0.028 : heroArmor ? 0.032 : 0.045,
      emissive: isStylizedEye ? new THREE.Color(0xffffff) : std.emissive.clone(),
      emissiveMap: isStylizedEye ? (std.map ?? null) : null,
      emissiveIntensity: isStylizedEye ? 0.46 : std.emissiveIntensity,
      gradientMap: grad,
      transparent: std.transparent,
      opacity: std.opacity,
      side: std.side,
    });
    if (toon.map) {
      toon.map.colorSpace = THREE.SRGBColorSpace;
      toon.map.needsUpdate = true;
    }

    const effRim = isStylizedEye
      ? 0.20
      : isInkAccent
        ? 0.0
        : isMetallicHardware
          ? Math.max(rimStrength, 0.94)
          : isCloth
            ? rimStrength * 0.72
            : isMatteUndersuit
              ? rimStrength * 0.44
              : rimStrength;
    const effSpec = isStylizedEye
      ? 0.92
      : isInkAccent
        ? 0.0
        : isMetallicHardware
          ? 0.96
          : isCloth
            ? 0.12
            : isMatteUndersuit
              ? 0.10
              : isGlossyNose
                ? 0.68
                : specStrength;
    const effHalftone =
      isStylizedEye || isMetallicHardware || isGlossyNose || isInkAccent
        ? 0.0
        : isMatteUndersuit
          ? Math.max(halftoneStrength, 0.20)
          : halftoneStrength;
    const effFur = isStylizedEye || isMetallicHardware || isGlossyNose || isInkAccent ? 0.0 : furSoftness;
    const effHeroArmor = heroArmor && !isCloth && !isMatteUndersuit && !isStylizedEye && !isInkAccent;

    if (effRim > 0 || effSpec > 0 || effHalftone > 0 || windSway > 0 || effFur > 0) {
      applyComicRimShader(toon, isMetallicHardware ? 0xfff3be : rimColorHex, effRim, {
        specStrength: effSpec,
        halftoneStrength: effHalftone,
        windSway,
        furSoftness: effFur,
        heroArmor: effHeroArmor,
      });
    }
    return toon;
  }
  return srcMat;
}

interface NormalizeOptions {
  outlineThickness: number;
  addPanelEdges?: boolean;
  panelEdgeAngle?: number;
  rimStrength?: number;
  rimColorHex?: number;
  specStrength?: number;
  halftoneStrength?: number;
  windSway?: number;
  furSoftness?: number;
  heroArmor?: boolean;
  heroForm?: HeroFormKind;
  heroCatId?: CatId | 'giant';
}

function normalizeModel(scene: THREE.Object3D, opts: NormalizeOptions): THREE.Group {
  const {
    outlineThickness,
    addPanelEdges = false,
    panelEdgeAngle = 38,
    rimStrength = 0.0,
    rimColorHex = 0xa8e4ff,
    specStrength = 0.18,
    halftoneStrength = 0.0,
    windSway = 0.0,
    furSoftness = 0.0,
    heroArmor = false,
    heroForm,
    heroCatId,
  } = opts;

  const wrap = new THREE.Group();
  wrap.add(scene);

  const meshes: THREE.Mesh[] = [];
  scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      meshes.push(obj as THREE.Mesh);
    }
  });

  const outlineMat = getComicOutlineMaterial(outlineThickness);
  const panelEdgeMat = addPanelEdges
    ? new THREE.LineBasicMaterial({ color: 0x16223e, transparent: true, opacity: 0.34 })
    : null;

  for (const mesh of meshes) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const isFoliage = mesh.name.startsWith('Foliage_');
    const meshWind = isFoliage ? windSway : 0;

    if (heroForm && heroCatId) {
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) =>
          convertHeroFormMaterial(m, heroForm, mesh.name, heroCatId, sharedSunDirUniform)
        );
      } else if (mesh.material) {
        mesh.material = convertHeroFormMaterial(
          mesh.material,
          heroForm,
          mesh.name,
          heroCatId,
          sharedSunDirUniform
        );
      }
    } else if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) =>
        convertToComicMaterial(m, mesh.name, rimStrength, rimColorHex, specStrength, halftoneStrength, meshWind, furSoftness, heroArmor)
      );
    } else if (mesh.material) {
      mesh.material = convertToComicMaterial(
        mesh.material,
        mesh.name,
        rimStrength,
        rimColorHex,
        specStrength,
        halftoneStrength,
        meshWind,
        furSoftness,
        heroArmor
      );
    }

    // Enrich pale tree foliage to vibrant comic emerald + sunlit leaf layers
    if (isFoliage && (mesh.material as THREE.MeshToonMaterial).isMeshToonMaterial) {
      const m = mesh.material as THREE.MeshToonMaterial;
      const idxMatch = mesh.name.match(/\d+/);
      const layerIdx = idxMatch ? Number(idxMatch[0]) : 0;
      m.color.setHex(layerIdx % 2 === 0 ? 0x2ec956 : 0x45de62);
    }

    // Subtle warm daytime glow halo around streetlamp bulb (no blinding glare orbs)
    if (mesh.name === 'Glow_LampBulb') {
      const innerHalo = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 12, 10),
        new THREE.MeshBasicMaterial({
          color: 0xffe69a,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      innerHalo.name = 'LampHalo';
      mesh.add(innerHalo);
    }

    if (outlineThickness > 0 && !shouldSkipOutline(mesh.name)) {
      const outlineGeo = buildSmoothOutlineGeometry(mesh.geometry);
      const outline = new THREE.Mesh(outlineGeo, outlineMat);
      outline.name = 'ComicOutline';
      outline.castShadow = false;
      outline.receiveShadow = false;
      mesh.add(outline);
    }

    if (panelEdgeMat && !shouldSkipPanelEdges(mesh.name)) {
      const edges = new THREE.EdgesGeometry(mesh.geometry, panelEdgeAngle);
      const line = new THREE.LineSegments(edges, panelEdgeMat);
      line.name = 'PanelInk';
      mesh.add(line);
    }
  }

  const box = new THREE.Box3().setFromObject(scene);
  if (Number.isFinite(box.min.y)) {
    scene.position.y -= box.min.y;
  }

  // Attach precision sculptural hero upgrades AFTER ground alignment & outlines so they stay clean
  if (heroForm && heroCatId) {
    if (heroForm === 'kitty' && heroCatId !== 'giant') {
      attachKittyUpgrades(wrap, heroCatId);
    } else if (heroForm === 'hero' && heroCatId !== 'giant') {
      attachHeroUpgrades(wrap, heroCatId);
    } else if (heroForm === 'mech' && heroCatId !== 'giant') {
      attachMechUpgrades(wrap, heroCatId);
    } else if (heroForm === 'giant') {
      attachMegaZordUpgrades(wrap);
    }
  }

  return wrap;
}

const CAT_RIM_COLORS: Record<CatId, number> = {
  red: 0xffc470,
  blue: 0x70e4ff,
  yellow: 0xfff08a,
  pink: 0xffa6e8,
  green: 0x8cffb0,
};

export async function loadAllModels(onProgress?: (pct: number) => void): Promise<LoadedModels> {
  const loader = new GLTFLoader();
  const tasks: Array<() => Promise<void>> = [];
  let done = 0;
  const total = 28;

  const tick = () => {
    done++;
    onProgress?.(Math.round((done / total) * 100));
  };

  const kitties = {} as Record<CatId, THREE.Group>;
  const heroes = {} as Record<CatId, THREE.Group>;
  const mechs = {} as Record<CatId, THREE.Group>;
  let giant = new THREE.Group();
  let ratGrunt = new THREE.Group();
  let ratBoss = new THREE.Group();
  let citizen = new THREE.Group();
  const props = {
    treeA: new THREE.Group(),
    treeB: new THREE.Group(),
    lamp: new THREE.Group(),
    bench: new THREE.Group(),
    hydrant: new THREE.Group(),
    fountain: new THREE.Group(),
    carSedan: new THREE.Group(),
    carSport: new THREE.Group(),
    carVan: new THREE.Group(),
  };

  const kittyOutline = getHeroOutlineProfile('kitty');
  const heroOutline = getHeroOutlineProfile('hero');
  const mechOutline = getHeroOutlineProfile('mech');
  const giantOutline = getHeroOutlineProfile('giant');

  for (const id of CAT_ORDER) {
    const rimHex = CAT_RIM_COLORS[id];
    tasks.push(async () => {
      const gltf = await loader.loadAsync(`assets/models/kitty_${id}.glb`);
      kitties[id] = normalizeModel(gltf.scene, {
        outlineThickness: kittyOutline.outlineThickness,
        addPanelEdges: kittyOutline.addPanelEdges,
        rimStrength: 0.74,
        rimColorHex: rimHex,
        specStrength: 0.16,
        halftoneStrength: 0.08,
        furSoftness: 1.0,
        heroForm: 'kitty',
        heroCatId: id,
      });
      tick();
    });
    tasks.push(async () => {
      const gltf = await loader.loadAsync(`assets/models/hero_${id}.glb`);
      heroes[id] = normalizeModel(gltf.scene, {
        outlineThickness: heroOutline.outlineThickness,
        addPanelEdges: heroOutline.addPanelEdges,
        rimStrength: 0.62,
        rimColorHex: rimHex,
        specStrength: 0.48,
        halftoneStrength: 0.12,
        heroArmor: true,
        heroForm: 'hero',
        heroCatId: id,
      });
      tick();
    });
    tasks.push(async () => {
      const gltf = await loader.loadAsync(`assets/models/mech_${id}.glb`);
      mechs[id] = normalizeModel(gltf.scene, {
        outlineThickness: mechOutline.outlineThickness,
        addPanelEdges: mechOutline.addPanelEdges,
        panelEdgeAngle: mechOutline.panelEdgeAngle,
        rimStrength: 0.94,
        rimColorHex: rimHex,
        specStrength: 0.82,
        halftoneStrength: 0.16,
        heroArmor: true,
        heroForm: 'mech',
        heroCatId: id,
      });
      tick();
    });
  }

  tasks.push(async () => {
    const gltf = await loader.loadAsync('assets/models/giant_defender.glb');
    giant = normalizeModel(gltf.scene, {
      outlineThickness: giantOutline.outlineThickness,
      addPanelEdges: giantOutline.addPanelEdges,
      panelEdgeAngle: giantOutline.panelEdgeAngle,
      rimStrength: 0.98,
      rimColorHex: 0xffe488,
      specStrength: 0.86,
      halftoneStrength: 0.18,
      heroArmor: true,
      heroForm: 'giant',
      heroCatId: 'giant',
    });
    tick();
  });
  tasks.push(async () => {
    const gltf = await loader.loadAsync('assets/models/rat_grunt.glb');
    ratGrunt = normalizeModel(gltf.scene, {
      outlineThickness: 0.017,
      addPanelEdges: true,
      rimStrength: 0.54,
      rimColorHex: 0xf08cff,
      specStrength: 0.38,
      halftoneStrength: 0.16,
    });
    tick();
  });
  tasks.push(async () => {
    const gltf = await loader.loadAsync('assets/models/rat_boss.glb');
    ratBoss = normalizeModel(gltf.scene, {
      outlineThickness: 0.058,
      addPanelEdges: true,
      rimStrength: 0.66,
      rimColorHex: 0xff70ff,
      specStrength: 0.46,
      halftoneStrength: 0.20,
    });
    tick();
  });
  tasks.push(async () => {
    const gltf = await loader.loadAsync('assets/models/citizen.glb');
    citizen = normalizeModel(gltf.scene, {
      outlineThickness: 0.014,
      rimStrength: 0.38,
      rimColorHex: 0xdff5ff,
      specStrength: 0.16,
      halftoneStrength: 0.10,
    });
    tick();
  });

  // Town hero props & parked vehicles
  tasks.push(async () => {
    const gltf = await loader.loadAsync('assets/models/prop_tree_a.glb');
    props.treeA = normalizeModel(gltf.scene, {
      outlineThickness: 0.044,
      rimStrength: 0.36,
      rimColorHex: 0xdcff9e,
      specStrength: 0.06,
      windSway: 0.075,
    });
    tick();
  });
  tasks.push(async () => {
    const gltf = await loader.loadAsync('assets/models/prop_tree_b.glb');
    props.treeB = normalizeModel(gltf.scene, {
      outlineThickness: 0.044,
      rimStrength: 0.36,
      rimColorHex: 0xdcff9e,
      specStrength: 0.06,
      windSway: 0.075,
    });
    tick();
  });
  tasks.push(async () => {
    const gltf = await loader.loadAsync('assets/models/prop_lamp.glb');
    props.lamp = normalizeModel(gltf.scene, {
      outlineThickness: 0.018,
      rimStrength: 0.28,
      rimColorHex: 0xffe4a0,
      specStrength: 0.34,
    });
    tick();
  });
  tasks.push(async () => {
    const gltf = await loader.loadAsync('assets/models/prop_bench.glb');
    props.bench = normalizeModel(gltf.scene, {
      outlineThickness: 0.018,
      rimStrength: 0.22,
      rimColorHex: 0xfff0cc,
      specStrength: 0.14,
    });
    tick();
  });
  tasks.push(async () => {
    const gltf = await loader.loadAsync('assets/models/prop_hydrant.glb');
    props.hydrant = normalizeModel(gltf.scene, {
      outlineThickness: 0.016,
      rimStrength: 0.34,
      rimColorHex: 0xffb8a0,
      specStrength: 0.36,
    });
    tick();
  });
  tasks.push(async () => {
    const gltf = await loader.loadAsync('assets/models/prop_fountain.glb');
    props.fountain = normalizeModel(gltf.scene, {
      outlineThickness: 0.050,
      rimStrength: 0.42,
      rimColorHex: 0xfff0b0,
      specStrength: 0.34,
    });
    tick();
  });
  tasks.push(async () => {
    const gltf = await loader.loadAsync('assets/models/prop_car_sedan.glb');
    props.carSedan = normalizeModel(gltf.scene, {
      outlineThickness: 0.024,
      addPanelEdges: true,
      rimStrength: 0.46,
      rimColorHex: 0xd6f0ff,
      specStrength: 0.56,
    });
    tick();
  });
  tasks.push(async () => {
    const gltf = await loader.loadAsync('assets/models/prop_car_sport.glb');
    props.carSport = normalizeModel(gltf.scene, {
      outlineThickness: 0.024,
      addPanelEdges: true,
      rimStrength: 0.48,
      rimColorHex: 0xffe0a8,
      specStrength: 0.60,
    });
    tick();
  });
  tasks.push(async () => {
    const gltf = await loader.loadAsync('assets/models/prop_car_van.glb');
    props.carVan = normalizeModel(gltf.scene, {
      outlineThickness: 0.024,
      addPanelEdges: true,
      rimStrength: 0.42,
      rimColorHex: 0xd6f0ff,
      specStrength: 0.48,
    });
    tick();
  });

  await Promise.all(tasks.map((t) => t()));

  return { kitties, heroes, mechs, giant, ratGrunt, ratBoss, citizen, props };
}

export function resetKittyPose(root: THREE.Object3D): void {
  const partNames = ['Body', 'Head', 'LegFL', 'LegFR', 'LegBL', 'LegBR'];
  for (const name of partNames) {
    const obj = root.getObjectByName(name);
    if (!obj) continue;
    if (obj.userData.origPos) {
      obj.position.copy(obj.userData.origPos as THREE.Vector3);
    }
    obj.rotation.set(0, 0, 0);
    obj.scale.set(1, 1, 1);
  }
}

export function animateSittingKitty(root: THREE.Object3D, t: number, phaseOffset = 0): void {
  const body = root.getObjectByName('Body');
  const head = root.getObjectByName('Head');
  const legFL = root.getObjectByName('LegFL');
  const legFR = root.getObjectByName('LegFR');
  const legBL = root.getObjectByName('LegBL');
  const legBR = root.getObjectByName('LegBR');
  const earL = root.getObjectByName('EarL');
  const earR = root.getObjectByName('EarR');
  const lidL = root.getObjectByName('Eyelid_L');
  const lidR = root.getObjectByName('Eyelid_R');
  const browL = root.getObjectByName('Brow_L');
  const browR = root.getObjectByName('Brow_R');
  const tail = root.getObjectByName('Tail');
  const tail1 = root.getObjectByName('TailSeg1');
  const tail2 = root.getObjectByName('TailSeg2');
  const tail3 = root.getObjectByName('TailSeg3');
  const collarTag = root.getObjectByName('CollarTag');
  const scarfL = root.getObjectByName('ScarfTail_-1');
  const scarfR = root.getObjectByName('ScarfTail_1');

  const cacheOrig = (obj: THREE.Object3D | undefined) => {
    if (obj && !obj.userData.origPos) {
      obj.userData.origPos = obj.position.clone();
    }
  };
  cacheOrig(body);
  cacheOrig(legFL);
  cacheOrig(legFR);
  cacheOrig(legBL);
  cacheOrig(legBR);

  const breath = Math.sin(t * 2.4 + phaseOffset) * 0.012;
  if (body) {
    if (body.userData.baseY === undefined) body.userData.baseY = body.position.y;
    const baseY = body.userData.baseY as number;
    body.position.y = baseY - 0.11 + breath;
    body.rotation.set(-0.34 + breath * 0.4, 0, Math.sin(t * 1.1 + phaseOffset) * 0.025);
    body.scale.set(1, 1 + breath * 0.4, 1);
  }

  if (legFL) {
    const op = legFL.userData.origPos as THREE.Vector3;
    legFL.position.set(op.x, op.y - 0.015, op.z + 0.01);
    legFL.rotation.set(0.10, 0, 0.05);
  }
  if (legFR) {
    const op = legFR.userData.origPos as THREE.Vector3;
    legFR.position.set(op.x, op.y - 0.015, op.z + 0.01);
    legFR.rotation.set(0.10, 0, -0.05);
  }
  if (legBL) {
    const op = legBL.userData.origPos as THREE.Vector3;
    legBL.position.set(op.x, op.y - 0.145, op.z + 0.045);
    legBL.rotation.set(-1.26, 0, 0.14);
  }
  if (legBR) {
    const op = legBR.userData.origPos as THREE.Vector3;
    legBR.position.set(op.x, op.y - 0.145, op.z + 0.045);
    legBR.rotation.set(-1.26, 0, -0.14);
  }

  if (head) {
    head.rotation.set(
      0.30 + Math.sin(t * 2.0 + phaseOffset) * 0.045,
      Math.sin(t * 0.92 + phaseOffset) * 0.18,
      Math.sin(t * 0.68 + phaseOffset) * 0.065
    );
  }

  const twitchCycleL = (t + phaseOffset) % 4.3;
  const twitchL = twitchCycleL < 0.18 ? Math.sin((twitchCycleL / 0.18) * Math.PI) * 0.36 : 0;
  const twitchCycleR = (t + phaseOffset + 2.15) % 5.1;
  const twitchR = twitchCycleR < 0.16 ? Math.sin((twitchCycleR / 0.16) * Math.PI) * 0.32 : 0;
  if (earL) {
    if (!earL.userData.baseRot) earL.userData.baseRot = earL.rotation.clone();
    const b = earL.userData.baseRot as THREE.Euler;
    earL.rotation.set(b.x + twitchL * 0.45, b.y, b.z + twitchL);
  }
  if (earR) {
    if (!earR.userData.baseRot) earR.userData.baseRot = earR.rotation.clone();
    const b = earR.userData.baseRot as THREE.Euler;
    earR.rotation.set(b.x + twitchR * 0.45, b.y, b.z - twitchR);
  }

  const blinkCycle = (t + phaseOffset * 0.7) % 3.8;
  const blinkAmt = blinkCycle < 0.15 ? Math.sin((blinkCycle / 0.15) * Math.PI) : 0;
  if (lidL) {
    lidL.visible = blinkAmt > 0.04;
    lidL.scale.y = Math.max(0.01, blinkAmt);
  }
  if (lidR) {
    lidR.visible = blinkAmt > 0.04;
    lidR.scale.y = Math.max(0.01, blinkAmt);
  }

  if (browL && browL.userData.basePos && browL.userData.baseRot) {
    browL.position.copy(browL.userData.basePos as THREE.Vector3);
    browL.rotation.copy(browL.userData.baseRot as THREE.Euler);
  }
  if (browR && browR.userData.basePos && browR.userData.baseRot) {
    browR.position.copy(browR.userData.basePos as THREE.Vector3);
    browR.rotation.copy(browR.userData.baseRot as THREE.Euler);
  }

  const tailSegs = [tail, tail1, tail2, tail3];
  for (let s = 0; s < tailSegs.length; s++) {
    const seg = tailSegs[s];
    if (!seg) continue;
    if (!seg.userData.baseRot) seg.userData.baseRot = seg.rotation.clone();
    const b = seg.userData.baseRot as THREE.Euler;
    const ph = t * 2.4 + phaseOffset - s * 0.72;
    seg.rotation.set(
      b.x + (s === 0 ? 0.56 : -0.14) + Math.cos(ph * 0.75) * 0.06,
      b.y + Math.sin(ph) * (0.22 + s * 0.05),
      b.z + Math.sin(ph + 0.5) * 0.07
    );
  }

  if (collarTag) {
    collarTag.rotation.set(Math.sin(t * 2.5 + phaseOffset) * 0.05, 0, 0);
  }
  if (scarfL) {
    if (!scarfL.userData.baseRot) scarfL.userData.baseRot = scarfL.rotation.clone();
    const b = scarfL.userData.baseRot as THREE.Euler;
    scarfL.rotation.set(b.x + Math.sin(t * 3.8 + phaseOffset) * 0.08, b.y, b.z + Math.cos(t * 3.1) * 0.05);
  }
  if (scarfR) {
    if (!scarfR.userData.baseRot) scarfR.userData.baseRot = scarfR.rotation.clone();
    const b = scarfR.userData.baseRot as THREE.Euler;
    scarfR.rotation.set(b.x + Math.sin(t * 3.8 + phaseOffset + 1.0) * 0.08, b.y, b.z - Math.cos(t * 3.1) * 0.05);
  }
  animateHeroOverhaulExtras(root, t, 0, 0, phaseOffset);
}

const _mirrorQuatScratch = new THREE.Quaternion();
const _mirrorEulerScratch = new THREE.Euler();

export function animateCharacterModel(
  root: THREE.Object3D,
  form: FormMode | 'giant' | 'grunt' | 'boss' | 'citizen',
  t: number,
  speedNorm: number,
  attackTimer: number,
  grounded: boolean,
  velY = 0,
  wallRunning = false,
  catId?: CatId,
  morphFlash = 0,
  giantAction: 'none' | 'punch' | 'punch_left' | 'laser_charge' | 'laser_fire' | 'combine_land' | 'combine_pose' | 'decombine_brace' | 'clash_lock' = 'none',
  turnRate = 0,
  bodyMirror?: BodyMirrorPose,
  dt = 1 / 60
): void {
  const moveAmt = Math.min(1, speedNorm);
  const strideFreq =
    form === 'giant' ? 6.5 : form === 'boss' ? 6.8 : form === 'mech' ? 9.5 : form === 'hero' ? 13.0 : 12.2;
  const phase = t * strideFreq;
  const swing = Math.sin(phase) * 0.65 * moveAmt;
  const bounce = Math.abs(Math.sin(phase)) * (form === 'giant' ? 0.16 : form === 'mech' ? 0.095 : 0.06) * moveAmt;
  const idleBob = Math.sin(t * 3.2) * 0.028;
  const breath = Math.sin(t * 3.4) * 0.022 * (1 - moveAmt * 0.5);

  // Air stretch & subtle sprint lean
  const airStretch = !grounded ? THREE.MathUtils.clamp(velY * 0.012, -0.08, 0.14) : 0;
  const stretchY = 1 + airStretch + breath;
  const squashXZ = 1 / Math.sqrt(Math.max(0.75, stretchY));

  // Pulse glowing cores/gems/thrusters smoothly (with HDR energy surge during morphing!)
  const morphSurge = morphFlash > 0 ? Math.sin(Math.min(1, morphFlash / 0.5) * Math.PI) : 0;
  const pulse = 0.90 + Math.sin(t * 5.2) * 0.14 + morphSurge * 0.55;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = (obj as THREE.Mesh).material;
      if (!Array.isArray(m) && (m as THREE.MeshBasicMaterial).isMeshBasicMaterial && m.userData.baseGlow) {
        (m as THREE.MeshBasicMaterial).color.copy(m.userData.baseGlow).multiplyScalar(pulse);
      }
    }
  });
  animateHeroOverhaulExtras(root, t, moveAmt, morphSurge);

  if (form === 'kitty') {
    const legFL = root.getObjectByName('LegFL');
    const legFR = root.getObjectByName('LegFR');
    const legBL = root.getObjectByName('LegBL');
    const legBR = root.getObjectByName('LegBR');
    const tail = root.getObjectByName('Tail');
    const tail1 = root.getObjectByName('TailSeg1');
    const tail2 = root.getObjectByName('TailSeg2');
    const tail3 = root.getObjectByName('TailSeg3');
    const body = root.getObjectByName('Body');
    const head = root.getObjectByName('Head');
    const earL = root.getObjectByName('EarL');
    const earR = root.getObjectByName('EarR');
    const lidL = root.getObjectByName('Eyelid_L');
    const lidR = root.getObjectByName('Eyelid_R');
    const browL = root.getObjectByName('Brow_L');
    const browR = root.getObjectByName('Brow_R');
    const collarTag = root.getObjectByName('CollarTag');
    const scarfL = root.getObjectByName('ScarfTail_-1');
    const scarfR = root.getObjectByName('ScarfTail_1');

    // Blend smoothly from jaunty diagonal trot (low speed) to bounding feline gallop (sprint)
    const gallopBlend = THREE.MathUtils.smoothstep(moveAmt, 0.35, 0.88);
    const gallopPhase = t * 13.8;
    const frontSwingA = Math.sin(gallopPhase) * 0.82 * moveAmt;
    const frontSwingB = Math.sin(gallopPhase + 0.36) * 0.82 * moveAmt;
    const backSwingA = -Math.sin(gallopPhase + 0.55) * 0.90 * moveAmt;
    const backSwingB = -Math.sin(gallopPhase + 0.90) * 0.90 * moveAmt;

    const flTarget = THREE.MathUtils.lerp(swing * 0.96, frontSwingA, gallopBlend);
    const frTarget = THREE.MathUtils.lerp(-swing * 0.96, frontSwingB, gallopBlend);
    const blTarget = THREE.MathUtils.lerp(-swing * 0.96, backSwingA, gallopBlend);
    const brTarget = THREE.MathUtils.lerp(swing * 0.96, backSwingB, gallopBlend);

    // Expressive air pose: reach upward on ascent, extend paws down on descent
    const jumpFactor = THREE.MathUtils.clamp(velY * 0.08, -1, 1);
    const pounce = attackTimer > 0 ? Math.sin((attackTimer / 0.35) * Math.PI) : 0;

    if (legFL) legFL.rotation.x = grounded ? flTarget - pounce * 0.58 : -0.60 - jumpFactor * 0.26;
    if (legFR) legFR.rotation.x = grounded ? frTarget - pounce * 0.48 : -0.48 - jumpFactor * 0.26;
    if (legBL) legBL.rotation.x = grounded ? blTarget + pounce * 0.42 : 0.50 + jumpFactor * 0.28;
    if (legBR) legBR.rotation.x = grounded ? brTarget + pounce * 0.42 : 0.58 + jumpFactor * 0.28;

    // Lively springy breathing + bounding spine flex & bounce
    if (body) {
      if (body.userData.baseY === undefined) {
        body.userData.baseY = body.position.y;
      }
      const baseY = body.userData.baseY as number;
      const idleBreath = Math.sin(t * 2.9) * 0.030 * (1 - moveAmt * 0.65);
      const gallopPitch = Math.cos(gallopPhase) * 0.13 * gallopBlend;
      const runBounce = Math.abs(Math.sin(gallopBlend > 0.4 ? gallopPhase : phase)) * 0.068 * moveAmt;
      const spineStretch = Math.sin(gallopPhase) * 0.045 * gallopBlend;
      body.rotation.x = pounce * 0.36 + moveAmt * 0.07 + gallopPitch + idleBreath * 0.48 + (!grounded ? -jumpFactor * 0.22 : 0);
      body.rotation.z = Math.cos(phase) * 0.038 * moveAmt * (1 - gallopBlend * 0.5);
      body.position.y = baseY + (grounded ? runBounce + idleBreath * 0.38 : 0.06);
      const kStretchY = 1 + airStretch + idleBreath * 1.05 - spineStretch * 0.5;
      const kStretchZ = 1 + spineStretch;
      const kSquashX = 1 / Math.sqrt(Math.max(0.76, kStretchY * kStretchZ));
      body.scale.set(kSquashX, kStretchY, kStretchZ);
    }

    // Curious expressive head motion (stabilizes while running, gentle curious tilts while idle)
    if (head) {
      head.rotation.x = Math.sin(t * 2.4) * 0.06 * (1 - moveAmt * 0.5) - moveAmt * 0.09 - pounce * 0.18;
      head.rotation.y = Math.sin(t * 1.28) * 0.12 * (1 - moveAmt * 0.85);
      head.rotation.z = Math.sin(t * 0.92 + 1.2) * 0.072 * (1 - moveAmt * 0.8);
    }

    // Independent cute ear twitches while idle + alert perk while moving/jumping!
    const twitchCycleL = t % 4.3;
    const twitchL = twitchCycleL < 0.18 ? Math.sin((twitchCycleL / 0.18) * Math.PI) * 0.38 : 0;
    const twitchCycleR = (t + 2.15) % 5.1;
    const twitchR = twitchCycleR < 0.16 ? Math.sin((twitchCycleR / 0.16) * Math.PI) * 0.34 : 0;
    const earAlert = moveAmt * 0.15 + (!grounded ? 0.20 : 0) - pounce * 0.38;

    if (earL) {
      if (!earL.userData.baseRot) earL.userData.baseRot = earL.rotation.clone();
      const b = earL.userData.baseRot as THREE.Euler;
      earL.rotation.set(b.x + earAlert + twitchL * 0.45, b.y, b.z + twitchL);
    }
    if (earR) {
      if (!earR.userData.baseRot) earR.userData.baseRot = earR.rotation.clone();
      const b = earR.userData.baseRot as THREE.Euler;
      earR.rotation.set(b.x + earAlert + twitchR * 0.45, b.y, b.z - twitchR);
    }

    // Natural periodic blinking + cute double-blink + focused squint during pounce!
    const blinkCycle = t % 3.8;
    let blinkAmt = 0;
    if (blinkCycle < 0.15) {
      blinkAmt = Math.sin((blinkCycle / 0.15) * Math.PI);
    } else if (blinkCycle > 0.24 && blinkCycle < 0.36 && Math.sin(t * 0.37) > 0.55) {
      blinkAmt = Math.sin(((blinkCycle - 0.24) / 0.12) * Math.PI);
    }
    blinkAmt = Math.max(blinkAmt, pounce * 0.48);
    if (lidL) {
      lidL.visible = blinkAmt > 0.04;
      lidL.scale.y = Math.max(0.01, blinkAmt);
    }
    if (lidR) {
      lidR.visible = blinkAmt > 0.04;
      lidR.scale.y = Math.max(0.01, blinkAmt);
    }

    // Expressive eyebrows: happy lift on jump, focused heroic furrow on sprint/pounce, subtle idle curiosity
    const browLift = (!grounded ? 0.008 : 0) + Math.sin(t * 1.9) * 0.002 * (1 - moveAmt);
    const browFurrow = pounce * 0.28 + gallopBlend * 0.14;
    if (browL) {
      if (!browL.userData.basePos) browL.userData.basePos = browL.position.clone();
      if (!browL.userData.baseRot) browL.userData.baseRot = browL.rotation.clone();
      const bp = browL.userData.basePos as THREE.Vector3;
      const br = browL.userData.baseRot as THREE.Euler;
      browL.position.y = bp.y + browLift - pounce * 0.006;
      browL.rotation.z = br.z - browFurrow;
    }
    if (browR) {
      if (!browR.userData.basePos) browR.userData.basePos = browR.position.clone();
      if (!browR.userData.baseRot) browR.userData.baseRot = browR.rotation.clone();
      const bp = browR.userData.basePos as THREE.Vector3;
      const br = browR.userData.baseRot as THREE.Euler;
      browR.position.y = bp.y + browLift - pounce * 0.006;
      browR.rotation.z = br.z + browFurrow;
    }

    // Multi-segment graceful S-curve / question-mark tail wave!
    const tailFreq = 3.4 + moveAmt * 4.4;
    const tailSegs = [tail, tail1, tail2, tail3];
    for (let s = 0; s < tailSegs.length; s++) {
      const seg = tailSegs[s];
      if (!seg) continue;
      if (!seg.userData.baseRot) seg.userData.baseRot = seg.rotation.clone();
      const b = seg.userData.baseRot as THREE.Euler;
      const ph = t * tailFreq - s * 0.72;
      const swayAmp = (s === 0 ? 0.24 : 0.18 + s * 0.05) * (1 + moveAmt * 0.35);
      const pitchWave = Math.cos(ph * 0.75) * (0.08 + s * 0.03);
      const sprintStream = s === 0 ? moveAmt * 0.26 - pounce * 0.28 + (!grounded ? -0.18 : 0) : -moveAmt * 0.08;
      seg.rotation.set(
        b.x + pitchWave + sprintStream,
        b.y + Math.sin(ph) * swayAmp,
        b.z + Math.sin(ph + 0.6) * (0.08 + s * 0.04)
      );
    }

    // Swinging metallic collar hero tag / bell / charm!
    if (collarTag) {
      collarTag.rotation.x = Math.sin(phase) * 0.26 * moveAmt + (!grounded ? 0.36 : 0) + Math.sin(t * 2.8) * 0.045;
      collarTag.rotation.z = Math.cos(phase * 0.5) * 0.16 * moveAmt;
    }

    // Fluttering heroic scarf tails on Red!
    if (scarfL) {
      if (!scarfL.userData.baseRot) scarfL.userData.baseRot = scarfL.rotation.clone();
      const b = scarfL.userData.baseRot as THREE.Euler;
      scarfL.rotation.x = b.x + Math.sin(t * (5.2 + moveAmt * 6.0)) * (0.08 + moveAmt * 0.18);
      scarfL.rotation.z = b.z + Math.cos(t * 4.2) * (0.06 + moveAmt * 0.12);
    }
    if (scarfR) {
      if (!scarfR.userData.baseRot) scarfR.userData.baseRot = scarfR.rotation.clone();
      const b = scarfR.userData.baseRot as THREE.Euler;
      scarfR.rotation.x = b.x + Math.sin(t * (5.2 + moveAmt * 6.0) + 1.1) * (0.08 + moveAmt * 0.18);
      scarfR.rotation.z = b.z - Math.cos(t * 4.2 + 0.8) * (0.06 + moveAmt * 0.12);
    }
    return;
  }

  if (form === 'mech') {
    const legFL = root.getObjectByName('LegFL');
    const legFR = root.getObjectByName('LegFR');
    const legBL = root.getObjectByName('LegBL');
    const legBR = root.getObjectByName('LegBR');
    const kneeFL = root.getObjectByName('LegFL_Lower');
    const kneeFR = root.getObjectByName('LegFR_Lower');
    const kneeBL = root.getObjectByName('LegBL_Lower');
    const kneeBR = root.getObjectByName('LegBR_Lower');
    const tail = root.getObjectByName('Tail');
    const tail1 = root.getObjectByName('TailSeg1');
    const tail2 = root.getObjectByName('TailSeg2');
    const body = root.getObjectByName('Body');
    const head = root.getObjectByName('Head');
    const jaw = root.getObjectByName('MechJaw');
    const cannon = root.getObjectByName('ShoulderCannon');
    const mortarL = root.getObjectByName('ShoulderMortarL');
    const wingL = root.getObjectByName('WingL');
    const wingR = root.getObjectByName('WingR');

    const idleAmt = 1 - moveAmt;
    const isDash = speedNorm > 1.08;
    const dashBlend = THREE.MathUtils.smoothstep(speedNorm, 0.95, 1.32);
    const gallopBlend = THREE.MathUtils.smoothstep(moveAmt, 0.36, 0.88);
    const gallopPhase = t * (isDash ? 13.4 : 11.4);
    const jumpFactor = THREE.MathUtils.clamp(velY * 0.06, -1, 1);
    const atkFrac = attackTimer > 0 ? THREE.MathUtils.clamp(1 - attackTimer / 0.35, 0, 1) : 0;
    const pounce = attackTimer > 0 ? Math.sin(atkFrac * Math.PI) : 0;
    const bankRoll = THREE.MathUtils.clamp(-turnRate * 0.14, -0.30, 0.30) * (0.35 + moveAmt * 0.65);

    // Blend mechanical feline trot -> predatory bounding gallop -> high-speed dash drive!
    const flRun = THREE.MathUtils.lerp(swing * 0.95, Math.sin(gallopPhase) * (0.90 + dashBlend * 0.18) * moveAmt, gallopBlend);
    const frRun = THREE.MathUtils.lerp(-swing * 0.95, Math.sin(gallopPhase + 0.38) * (0.90 + dashBlend * 0.18) * moveAmt, gallopBlend);
    const blRun = THREE.MathUtils.lerp(-swing * 0.95, -Math.sin(gallopPhase + 0.52) * (0.98 + dashBlend * 0.22) * moveAmt, gallopBlend);
    const brRun = THREE.MathUtils.lerp(swing * 0.95, -Math.sin(gallopPhase + 0.88) * (0.98 + dashBlend * 0.22) * moveAmt, gallopBlend);

    if (legFL) legFL.rotation.x = grounded ? flRun - pounce * 0.65 : -0.60 - jumpFactor * 0.24;
    if (legFR) legFR.rotation.x = grounded ? frRun - pounce * 0.55 : -0.50 - jumpFactor * 0.24;
    if (legBL) legBL.rotation.x = grounded ? blRun + pounce * 0.48 : 0.50 + jumpFactor * 0.24;
    if (legBR) legBR.rotation.x = grounded ? brRun + pounce * 0.48 : 0.58 + jumpFactor * 0.24;

    // Articulated hydraulic knee flexion on all 4 legs!
    if (kneeFL) kneeFL.rotation.x = grounded ? Math.max(0, -flRun) * 0.78 + pounce * 0.48 : 0.72;
    if (kneeFR) kneeFR.rotation.x = grounded ? Math.max(0, -frRun) * 0.78 + pounce * 0.40 : 0.62;
    if (kneeBL) kneeBL.rotation.x = grounded ? -Math.max(0, blRun) * 0.74 - pounce * 0.36 : -0.50;
    if (kneeBR) kneeBR.rotation.x = grounded ? -Math.max(0, brRun) * 0.74 - pounce * 0.36 : -0.50;

    // Idle thruster hover/breathing + gallop spine pitch + turn banking + dash crouch!
    if (body) {
      if (body.userData.baseY === undefined) body.userData.baseY = body.position.y;
      const baseY = body.userData.baseY as number;
      const isPink = catId === 'pink';
      const hoverLift = isPink ? Math.sin(t * 4.2) * 0.08 + (!grounded ? 0.16 : 0.05) : Math.sin(t * 3.0) * 0.032 * idleAmt;
      const engineHum = Math.sin(t * 22.0) * 0.005 * idleAmt;
      const gallopPitch = Math.cos(gallopPhase) * 0.13 * gallopBlend;
      const dashDrop = -dashBlend * 0.10;
      body.rotation.x = -pounce * 0.28 + moveAmt * 0.08 + dashBlend * 0.10 + gallopPitch + idleBob * 0.32 + (!grounded ? -jumpFactor * 0.20 : 0);
      body.rotation.z = Math.cos(phase) * 0.042 * moveAmt + bankRoll;
      body.position.y = baseY + hoverLift + engineHum + dashDrop + (grounded ? bounce * 1.18 : 0.08);
      body.scale.set(squashXZ, stretchY, squashXZ);
    }

    // Alert mechanical feline head tracking + turn look-ahead + jaw roar on attack!
    if (head) {
      head.rotation.x = Math.sin(t * 2.6) * 0.055 * idleAmt - moveAmt * 0.08 - dashBlend * 0.08 - pounce * 0.24;
      head.rotation.y = Math.sin(t * 1.35) * 0.09 * idleAmt + THREE.MathUtils.clamp(turnRate * 0.12, -0.24, 0.24);
    }
    if (jaw) {
      jaw.rotation.x = pounce * 0.54 + dashBlend * 0.10 + Math.sin(t * 2.8) * 0.035 * idleAmt;
    }
    for (const gun of [cannon, mortarL]) {
      if (!gun) continue;
      if (!gun.userData.basePos) gun.userData.basePos = gun.position.clone();
      const bp = gun.userData.basePos as THREE.Vector3;
      gun.position.z = bp.z - pounce * 0.28;
      gun.rotation.x = pounce * 0.18;
    }

    // Multi-segment mechanical feline tail S-wave + turn counterbalance
    const tailSegs = [tail, tail1, tail2];
    const tailFreq = 4.4 + moveAmt * 4.8 + dashBlend * 2.5;
    for (let s = 0; s < tailSegs.length; s++) {
      const seg = tailSegs[s];
      if (!seg) continue;
      if (!seg.userData.baseRot) seg.userData.baseRot = seg.rotation.clone();
      const b = seg.userData.baseRot as THREE.Euler;
      const ph = t * tailFreq - s * 0.78;
      seg.rotation.set(
        b.x + Math.cos(ph * 0.72) * (0.08 + s * 0.03) + (s === 0 ? moveAmt * 0.20 + dashBlend * 0.16 - pounce * 0.26 : 0),
        b.y + Math.sin(ph) * (0.24 + s * 0.06) * (1 + moveAmt * 0.35) - bankRoll * (0.4 + s * 0.2),
        b.z
      );
    }

    // Pink Aero Mech articulated wing sweep, banking, & flight flap!
    const wingBeat = !grounded ? Math.sin(t * 14.0) * 0.30 + 0.20 : Math.sin(t * 4.2) * 0.06 + moveAmt * 0.12 + dashBlend * 0.18 + pounce * 0.26;
    if (wingL) {
      wingL.rotation.z = wingBeat + bankRoll * 0.45;
      wingL.rotation.y = dashBlend * 0.20;
    }
    if (wingR) {
      wingR.rotation.z = -wingBeat + bankRoll * 0.45;
      wingR.rotation.y = -dashBlend * 0.20;
    }
    return;
  }

  if (form === 'hero') {
    const legL = root.getObjectByName('LegL');
    const legR = root.getObjectByName('LegR');
    const shinL = root.getObjectByName('ShinL');
    const shinR = root.getObjectByName('ShinR');
    const armL = root.getObjectByName('ArmL');
    const armR = root.getObjectByName('ArmR');
    const forearmL = root.getObjectByName('ForearmL');
    const forearmR = root.getObjectByName('ForearmR');
    const torso = root.getObjectByName('Torso');
    const head = root.getObjectByName('Head');
    const tail = root.getObjectByName('Tail');
    const tail1 = root.getObjectByName('TailSeg1');
    const tail2 = root.getObjectByName('TailSeg2');
    const tail3 = root.getObjectByName('TailSeg3');
    const scarfL = root.getObjectByName('ScarfL');
    const scarfR = root.getObjectByName('ScarfR');
    const ribbonL = root.getObjectByName('RibbonL');
    const ribbonR = root.getObjectByName('RibbonR');
    const cape1 = root.getObjectByName('CapeSeg1');
    const cape2 = root.getObjectByName('CapeSeg2');

    const idleAmt = 1 - moveAmt;
    const sprintBlend = THREE.MathUtils.smoothstep(moveAmt, 0.45, 0.92);
    const jumpFactor = THREE.MathUtils.clamp(velY * 0.08, -1, 1);

    // 3-phase punchy melee combat swing (snappy windup -> explosive slash -> follow-through)
    const atkFrac = attackTimer > 0 ? THREE.MathUtils.clamp(1 - attackTimer / 0.35, 0, 1) : 0;
    const atkPulse = attackTimer > 0 ? Math.sin(atkFrac * Math.PI) : 0;
    const atkSnap =
      attackTimer > 0
        ? atkFrac < 0.22
          ? -THREE.MathUtils.smoothstep(atkFrac, 0, 0.22) * 0.72
          : Math.sin(((atkFrac - 0.22) / 0.78) * Math.PI) * 2.10
        : 0;

    // Hero-specific idle stance tuning
    const isRed = catId === 'red';
    const isBlue = catId === 'blue';
    const isYellow = catId === 'yellow';
    const isPink = catId === 'pink';
    const isGreen = catId === 'green';

    const idleStanceWide = isGreen ? 0.14 : isYellow ? 0.11 : 0.06;
    const idleKneeBend = isYellow ? 0.36 : isGreen ? 0.24 : 0.16;
    const idleTorsoPitch = isYellow ? 0.16 : isGreen ? 0.08 : 0.04;
    const idleTorsoYaw = isRed ? 0.16 : isBlue ? -0.14 : isPink ? -0.22 : isGreen ? 0.10 : 0.08;

    // Legs + articulated knees (heroic ready stance -> high-knee sprint -> parkour leap!)
    const runSwingL = Math.sin(phase) * (0.96 + sprintBlend * 0.24) * moveAmt;
    const runSwingR = -runSwingL;
    const kneeBendL = Math.max(0, -Math.cos(phase)) * (0.94 + sprintBlend * 0.26) * moveAmt;
    const kneeBendR = Math.max(0, Math.cos(phase)) * (0.94 + sprintBlend * 0.26) * moveAmt;

    if (legL) {
      legL.rotation.x = wallRunning
        ? runSwingL * 1.15 - 0.18
        : grounded
          ? -idleKneeBend * 0.65 * idleAmt + runSwingL - atkPulse * 0.28 - morphSurge * 0.16
          : -0.72 - jumpFactor * 0.20;
      legL.rotation.z = -(idleStanceWide + morphSurge * 0.12) * (idleAmt + morphSurge * 0.5);
    }
    if (legR) {
      legR.rotation.x = wallRunning
        ? runSwingR * 1.15 - 0.18
        : grounded
          ? -idleKneeBend * 0.45 * idleAmt + runSwingR + atkPulse * 0.32 - morphSurge * 0.10
          : 0.52 - jumpFactor * 0.18;
      legR.rotation.z = (idleStanceWide + morphSurge * 0.12) * (idleAmt + morphSurge * 0.5);
    }
    if (shinL) {
      shinL.rotation.x = wallRunning
        ? 0.44 + kneeBendL * 0.85
        : grounded
          ? idleKneeBend * idleAmt + kneeBendL + atkPulse * 0.24 + morphSurge * 0.22
          : 1.12 + Math.max(0, jumpFactor) * 0.28;
    }
    if (shinR) {
      shinR.rotation.x = wallRunning
        ? 0.44 + kneeBendR * 0.85
        : grounded
          ? idleKneeBend * 0.85 * idleAmt + kneeBendR + atkPulse * 0.20 + morphSurge * 0.18
          : 0.38 + Math.max(0, -jumpFactor) * 0.35;
    }

    // Per-hero arm idle & attack choreography
    let armRIdleX = -0.28;
    let armRIdleZ = -0.20;
    let foreRIdleX = -0.62;
    let armLIdleX = -0.34;
    let armLIdleZ = 0.20;
    let foreLIdleX = -0.74;

    if (isRed) {
      // Noble swordsman guard: Flaming Lion Sword angled heroically ready!
      armRIdleX = -0.44;
      armRIdleZ = -0.28;
      foreRIdleX = -0.48;
      armLIdleX = -0.24;
      armLIdleZ = 0.24;
      foreLIdleX = -0.82;
    } else if (isBlue) {
      // Calm strategist guard: Hydro Bo Staff poised, left forearm checking HoloPad!
      armRIdleX = -0.36;
      armRIdleZ = -0.22;
      foreRIdleX = -0.54;
      armLIdleX = -0.68;
      armLIdleZ = 0.14;
      foreLIdleX = -0.96;
    } else if (isYellow) {
      // Coiled speedster crouch: both Sabre Dagger-Claws poised forward/back!
      armRIdleX = -0.52;
      armRIdleZ = -0.32;
      foreRIdleX = -0.78;
      armLIdleX = -0.18;
      armLIdleZ = 0.32;
      foreLIdleX = -0.88;
    } else if (isPink) {
      // Agile archer stance: Aero Energy Bow held forward in left hand, right ready to draw!
      armLIdleX = -0.82;
      armLIdleZ = 0.16;
      foreLIdleX = -0.32;
      armRIdleX = -0.54;
      armRIdleZ = -0.20;
      foreRIdleX = -1.05;
    } else if (isGreen) {
      // Heavyweight brawler boxing guard: Giant Claw Gauntlets raised high!
      armRIdleX = -0.78;
      armRIdleZ = -0.28;
      foreRIdleX = -0.92;
      armLIdleX = -0.86;
      armLIdleZ = 0.28;
      foreLIdleX = -0.96;
    }

    // Per-hero attack swing overrides
    const atkR = isPink ? -atkPulse * 0.45 : isGreen ? atkSnap * 1.05 : atkSnap;
    const atkL = isPink
      ? atkPulse * 0.72 // Lock bow forward on shot
      : isYellow
        ? atkSnap * 0.92 // Rapid twin-claw X-slash!
        : isGreen
          ? atkSnap * 0.95 // Dual-fist earth-shaker smash!
          : atkPulse * 0.52;

    if (armR) {
      armR.rotation.x = wallRunning
        ? 0.38 - runSwingR * 0.5
        : grounded
          ? armRIdleX * idleAmt - runSwingL * 0.88 - atkR - morphSurge * 0.45
          : -0.62 - jumpFactor * 0.28 - atkR;
      armR.rotation.z =
        armRIdleZ * idleAmt -
        0.16 * moveAmt -
        atkPulse * (isRed ? 0.52 : 0.38) -
        morphSurge * 0.65 -
        (wallRunning ? 0.22 : 0);
      armR.rotation.y = -atkPulse * (isBlue ? 0.75 : 0.45);
    }
    if (forearmR) {
      forearmR.rotation.x = grounded
        ? foreRIdleX * idleAmt - (0.72 + sprintBlend * 0.25) * moveAmt + atkPulse * (isPink ? -0.45 : 0.62)
        : -0.45 + atkPulse * 0.45;
    }
    if (armL) {
      armL.rotation.x = wallRunning
        ? 0.32 - runSwingL * 0.5
        : grounded
          ? armLIdleX * idleAmt - runSwingR * 0.88 - atkL - morphSurge * 0.45
          : -0.46 + jumpFactor * 0.22 - atkL;
      armL.rotation.z =
        armLIdleZ * idleAmt +
        0.16 * moveAmt +
        atkPulse * (isYellow || isGreen ? 0.44 : 0.24) +
        morphSurge * 0.65 +
        (wallRunning ? 0.25 : 0);
      armL.rotation.y = atkPulse * (isPink ? 0.32 : 0.28);
    }
    if (forearmL) {
      forearmL.rotation.x = grounded
        ? foreLIdleX * idleAmt - (0.75 + sprintBlend * 0.25) * moveAmt + atkPulse * (isPink ? 0.58 : 0.36)
        : -0.65;
    }

    // Torso heroic stance, breathing, sprint forward lean, morph chest-flare, and snappy combat twist
    if (torso) {
      if (torso.userData.baseY === undefined) {
        torso.userData.baseY = torso.position.y;
      }
      const baseY = torso.userData.baseY as number;
      const runBounce = Math.abs(Math.sin(phase)) * (0.068 + sprintBlend * 0.028) * moveAmt;
      const idleBreath = Math.sin(t * (isGreen ? 2.4 : 3.2)) * (isGreen ? 0.024 : 0.018) * idleAmt;
      const crouchDrop = (isYellow ? -0.05 : isGreen ? -0.03 : 0) * idleAmt;
      torso.position.y = baseY + crouchDrop + (grounded ? runBounce + idleBreath : 0.04);
      torso.rotation.x =
        idleTorsoPitch * idleAmt +
        moveAmt * ((isYellow ? 0.28 : 0.21) + sprintBlend * 0.13) +
        (wallRunning ? 0.25 : 0) +
        atkPulse * (isGreen ? 0.26 : 0.18) -
        morphSurge * 0.18 +
        (!grounded ? -jumpFactor * 0.16 : 0);
      torso.rotation.y =
        idleTorsoYaw * idleAmt +
        Math.cos(phase) * 0.14 * moveAmt +
        atkSnap * (isPink ? -0.24 : 0.36);
      torso.rotation.z = Math.sin(phase) * 0.048 * moveAmt;
      torso.scale.set(squashXZ, stretchY, squashXZ);
    }

    // Alert heroic head scan & combat focus lock
    if (head) {
      head.rotation.x = -idleTorsoPitch * 0.8 * idleAmt - moveAmt * 0.16 + Math.sin(t * 2.4) * 0.03 * idleAmt - morphSurge * 0.12;
      head.rotation.y = -idleTorsoYaw * 0.85 * idleAmt + Math.sin(t * 1.15) * 0.09 * idleAmt - atkSnap * 0.22;
      head.rotation.z = Math.sin(t * 0.85) * 0.032 * idleAmt;
    }

    // 4-segment articulated armored feline tail wave with graceful feline S-curve!
    const tailFreq = 3.8 + moveAmt * 5.2;
    const tailSegs = [tail, tail1, tail2, tail3];
    const sCurvePitch = [-0.20, 0.18, 0.24, -0.26];
    for (let s = 0; s < tailSegs.length; s++) {
      const seg = tailSegs[s];
      if (!seg) continue;
      if (!seg.userData.baseRot) seg.userData.baseRot = seg.rotation.clone();
      const b = seg.userData.baseRot as THREE.Euler;
      const ph = t * tailFreq - s * 0.82;
      const swayAmp = (s === 0 ? 0.28 : 0.22 + s * 0.06) * (1 + moveAmt * 0.45);
      const pitchWave = Math.cos(ph * 0.72) * (0.09 + s * 0.03);
      const curveOffset = sCurvePitch[s] * (1 - moveAmt * 0.45);
      const stream = s === 0 ? moveAmt * 0.30 + (!grounded ? -0.24 : 0) - atkPulse * 0.28 : -moveAmt * 0.08;
      seg.rotation.set(
        b.x + curveOffset + pitchWave + stream,
        b.y + Math.sin(ph) * swayAmp + atkPulse * (s === 0 ? 0.36 : 0.16),
        b.z + Math.sin(ph + 0.5) * (0.08 + s * 0.035)
      );
    }

    // Articulated 2-segment billowing Leader Command Cape on Red!
    if (cape1) {
      if (!cape1.userData.baseRot) cape1.userData.baseRot = cape1.rotation.clone();
      const b1 = cape1.userData.baseRot as THREE.Euler;
      const cSpd = 5.2 + moveAmt * 7.8 + (wallRunning ? 4.2 : 0);
      const billow = moveAmt * 0.48 + (!grounded ? 0.34 : 0) + atkPulse * 0.36 + morphSurge * 0.42;
      cape1.rotation.set(
        b1.x + billow + Math.sin(t * cSpd) * (0.08 + moveAmt * 0.16),
        b1.y + Math.cos(t * cSpd * 0.7) * (0.04 + moveAmt * 0.08) - atkSnap * 0.18,
        b1.z + Math.sin(t * cSpd * 0.85) * (0.04 + moveAmt * 0.06)
      );
    }
    if (cape2) {
      if (!cape2.userData.baseRot) cape2.userData.baseRot = cape2.rotation.clone();
      const b2 = cape2.userData.baseRot as THREE.Euler;
      const cSpd = 5.2 + moveAmt * 7.8;
      const billow2 = moveAmt * 0.36 + (!grounded ? 0.28 : 0) + atkPulse * 0.28 + morphSurge * 0.35;
      cape2.rotation.set(
        b2.x + billow2 + Math.sin(t * cSpd - 1.1) * (0.12 + moveAmt * 0.24),
        b2.y,
        b2.z + Math.cos(t * cSpd * 0.85 - 0.9) * (0.05 + moveAmt * 0.08)
      );
    }

    // Fluttering hero command scarves (Red & Yellow) & stealth cyber-ribbons (Pink)!
    const flutterRefs: Array<[THREE.Object3D | undefined, number]> = [
      [scarfL, 0],
      [scarfR, 1.1],
      [ribbonL, 0.3],
      [ribbonR, 1.5],
    ];
    for (const [el, phOff] of flutterRefs) {
      if (!el) continue;
      if (!el.userData.baseRot) el.userData.baseRot = el.rotation.clone();
      const b = el.userData.baseRot as THREE.Euler;
      const spd = 5.6 + moveAmt * 8.2 + (wallRunning ? 4.2 : 0);
      const amp = 0.10 + moveAmt * 0.26 + (!grounded ? 0.18 : 0) + morphSurge * 0.22;
      el.rotation.set(
        b.x + moveAmt * 0.38 + atkPulse * 0.28 + Math.sin(t * spd + phOff) * amp,
        b.y + Math.cos(t * spd * 0.7 + phOff) * amp * 0.45,
        b.z + Math.sin(t * spd * 0.85 + phOff) * amp * 0.55
      );
    }
    return;
  }

  if (form === 'giant') {
    const legL = root.getObjectByName('LegL');
    const legR = root.getObjectByName('LegR');
    const shinL = root.getObjectByName('ShinL');
    const shinR = root.getObjectByName('ShinR');
    const armL = root.getObjectByName('ArmL');
    const armR = root.getObjectByName('ArmR');
    const forearmL = root.getObjectByName('ForearmL');
    const forearmR = root.getObjectByName('ForearmR');
    const torso = root.getObjectByName('Torso');
    const head = root.getObjectByName('Head');
    const wingL = root.getObjectByName('WingL');
    const wingR = root.getObjectByName('WingR');
    const chestLionJaw = root.getObjectByName('ChestLionJaw');

    const idleAmt = 1 - moveAmt;
    const strideSwing = Math.sin(phase) * 0.54 * moveAmt;
    const kneeL = Math.max(0, -Math.cos(phase)) * 0.70 * moveAmt;
    const kneeR = Math.max(0, Math.cos(phase)) * 0.70 * moveAmt;
    const isCinematicLock =
      giantAction === 'combine_land' ||
      giantAction === 'combine_pose' ||
      giantAction === 'decombine_brace' ||
      giantAction === 'clash_lock';
    const liveBodyMirror = Boolean(bodyMirror && bodyMirror.active && !isCinematicLock);
    const slerpAlpha = 1 - Math.exp(-THREE.MathUtils.clamp(dt, 1 / 120, 0.1) * 24);

    // Heavy stomping titan gait OR exact 1:1 full-body leg mirroring!
    // Rig mapping from behind Mega Zord (+Z forward):
    //   LegR (+X, Yellow, screen-LEFT)  <- User's LEFT leg
    //   LegL (-X, Blue,   screen-RIGHT) <- User's RIGHT leg
    if (liveBodyMirror && bodyMirror) {
      if (legR) {
        if (bodyMirror.leftLegActive) {
          _mirrorQuatScratch.set(
            bodyMirror.leftLegQuat[0],
            bodyMirror.leftLegQuat[1],
            bodyMirror.leftLegQuat[2],
            bodyMirror.leftLegQuat[3]
          );
        } else {
          _mirrorEulerScratch.set(grounded ? -strideSwing : 0.38, 0, 0.07 * idleAmt);
          _mirrorQuatScratch.setFromEuler(_mirrorEulerScratch);
        }
        legR.quaternion.slerp(_mirrorQuatScratch, slerpAlpha);
      }
      if (shinR) {
        const targetShinL = bodyMirror.leftLegActive ? bodyMirror.leftShinX : grounded ? kneeR + 0.08 * idleAmt : 0.40;
        shinR.rotation.x = THREE.MathUtils.lerp(shinR.rotation.x, targetShinL, slerpAlpha);
      }
      if (legL) {
        if (bodyMirror.rightLegActive) {
          _mirrorQuatScratch.set(
            bodyMirror.rightLegQuat[0],
            bodyMirror.rightLegQuat[1],
            bodyMirror.rightLegQuat[2],
            bodyMirror.rightLegQuat[3]
          );
        } else {
          _mirrorEulerScratch.set(grounded ? strideSwing : -0.48, 0, -0.07 * idleAmt);
          _mirrorQuatScratch.setFromEuler(_mirrorEulerScratch);
        }
        legL.quaternion.slerp(_mirrorQuatScratch, slerpAlpha);
      }
      if (shinL) {
        const targetShinR = bodyMirror.rightLegActive ? bodyMirror.rightShinX : grounded ? kneeL + 0.08 * idleAmt : 0.76;
        shinL.rotation.x = THREE.MathUtils.lerp(shinL.rotation.x, targetShinR, slerpAlpha);
      }
    } else {
      if (legL) {
        legL.rotation.set(grounded ? strideSwing : -0.48, 0, -0.07 * idleAmt);
      }
      if (legR) {
        legR.rotation.set(grounded ? -strideSwing : 0.38, 0, 0.07 * idleAmt);
      }
      if (shinL) shinL.rotation.x = grounded ? kneeL + 0.08 * idleAmt : 0.76;
      if (shinR) shinR.rotation.x = grounded ? kneeR + 0.08 * idleAmt : 0.40;
    }

    // Sculpted Lion Chest Jaw roars wide open during Feline Laser Beam charge & fire, or combine reveal!
    if (chestLionJaw) {
      if (giantAction === 'laser_fire') {
        chestLionJaw.rotation.x = 0.62 + Math.sin(t * 52) * 0.05;
      } else if (giantAction === 'laser_charge' || giantAction === 'combine_pose') {
        chestLionJaw.rotation.x = 0.52 + Math.sin(t * 32) * 0.06;
      } else if (giantAction === 'decombine_brace') {
        chestLionJaw.rotation.x = 0.36 + Math.sin(t * 42) * 0.08;
      } else if (giantAction === 'punch' || attackTimer > 0) {
        chestLionJaw.rotation.x = 0.24;
      } else {
        chestLionJaw.rotation.x = 0.06 + Math.sin(t * 2.4) * 0.04;
      }
    }

    // Distinct Giant Robot action choreography
    if (giantAction === 'combine_land') {
      // Heroic superhero-landing impact crouch!
      if (legL) {
        legL.rotation.x = -0.68;
        legL.rotation.z = -0.22;
      }
      if (legR) {
        legR.rotation.x = 0.52;
        legR.rotation.z = 0.22;
      }
      if (shinL) shinL.rotation.x = 1.15;
      if (shinR) shinR.rotation.x = 0.92;
      if (armR) {
        armR.rotation.x = -0.82;
        armR.rotation.z = -0.42;
        armR.rotation.y = 0;
      }
      if (forearmR) forearmR.rotation.x = -0.45;
      if (armL) {
        armL.rotation.x = 0.32;
        armL.rotation.z = 0.65;
        armL.rotation.y = 0;
      }
      if (forearmL) forearmL.rotation.x = -0.58;
      if (torso) {
        if (torso.userData.baseY === undefined) torso.userData.baseY = torso.position.y;
        torso.position.y = (torso.userData.baseY as number) - 1.15;
        torso.rotation.x = 0.32;
        torso.rotation.y = 0.14;
        torso.rotation.z = 0;
        torso.scale.set(1.06, 0.92, 1.06);
      }
      if (wingL) {
        wingL.rotation.z = 0.15;
        wingL.rotation.y = 0.28;
      }
      if (wingR) {
        wingR.rotation.z = -0.15;
        wingR.rotation.y = -0.28;
      }
    } else if (giantAction === 'combine_pose') {
      // Towering heroic wing-spread & visor ignition victory stance!
      if (legL) {
        legL.rotation.x = -0.06;
        legL.rotation.z = -0.14;
      }
      if (legR) {
        legR.rotation.x = 0.06;
        legR.rotation.z = 0.14;
      }
      if (shinL) shinL.rotation.x = 0.10;
      if (shinR) shinR.rotation.x = 0.10;
      if (armR) {
        armR.rotation.x = -0.34;
        armR.rotation.z = -0.78;
        armR.rotation.y = -0.16;
      }
      if (forearmR) forearmR.rotation.x = -0.68;
      if (armL) {
        armL.rotation.x = -0.34;
        armL.rotation.z = 0.78;
        armL.rotation.y = 0.16;
      }
      if (forearmL) forearmL.rotation.x = -0.68;
      if (torso) {
        if (torso.userData.baseY === undefined) torso.userData.baseY = torso.position.y;
        torso.position.y = (torso.userData.baseY as number) + 0.16;
        torso.rotation.x = -0.14;
        torso.rotation.y = 0;
        torso.rotation.z = 0;
        torso.scale.set(1.04, 1.04, 1.04);
      }
      if (wingL) {
        wingL.rotation.z = 0.56;
        wingL.rotation.y = -0.32;
      }
      if (wingR) {
        wingR.rotation.z = -0.56;
        wingR.rotation.y = 0.32;
      }
    } else if (giantAction === 'decombine_brace') {
      // High-energy separation overload brace!
      const vib = Math.sin(t * 64) * 0.05;
      if (armR) {
        armR.rotation.x = -0.55 + vib;
        armR.rotation.z = -0.62;
        armR.rotation.y = 0;
      }
      if (armL) {
        armL.rotation.x = -0.55 - vib;
        armL.rotation.z = 0.62;
        armL.rotation.y = 0;
      }
      if (forearmR) forearmR.rotation.x = -0.92;
      if (forearmL) forearmL.rotation.x = -0.92;
      if (torso) {
        if (torso.userData.baseY === undefined) torso.userData.baseY = torso.position.y;
        torso.position.y = (torso.userData.baseY as number) - 0.25;
        torso.rotation.x = -0.12 + vib;
        torso.rotation.y = vib * 0.8;
        torso.rotation.z = 0;
        torso.scale.set(1.05 + vib, 0.96 - vib, 1.05 + vib);
      }
      if (wingL) {
        wingL.rotation.z = 0.42 + vib * 2;
        wingL.rotation.y = -0.22;
      }
      if (wingR) {
        wingR.rotation.z = -0.42 - vib * 2;
        wingR.rotation.y = 0.22;
      }
    } else if (giantAction === 'clash_lock') {
      // Intense Mega Zord Strength Lock Grapple: wide power stance, both hands locked forward straining!
      const strain = Math.sin(t * 30) * 0.045;
      if (legL) {
        legL.rotation.x = -0.28;
        legL.rotation.z = -0.18;
      }
      if (legR) {
        legR.rotation.x = 0.32;
        legR.rotation.z = 0.18;
      }
      if (shinL) shinL.rotation.x = 0.34;
      if (shinR) shinR.rotation.x = 0.28;
      if (armR) {
        armR.rotation.x = -1.32 + strain;
        armR.rotation.z = -0.22;
        armR.rotation.y = -0.28;
      }
      if (armL) {
        armL.rotation.x = -1.32 - strain;
        armL.rotation.z = 0.22;
        armL.rotation.y = 0.28;
      }
      if (forearmR) forearmR.rotation.x = -0.34;
      if (forearmL) forearmL.rotation.x = -0.34;
      if (torso) {
        if (torso.userData.baseY === undefined) torso.userData.baseY = torso.position.y;
        torso.position.y = (torso.userData.baseY as number) - 0.34 + Math.sin(t * 16) * 0.05;
        torso.rotation.x = 0.22;
        torso.rotation.y = Math.sin(t * 10) * 0.05;
        torso.rotation.z = strain;
        torso.scale.set(1.04, 0.97, 1.04);
      }
      if (wingL) {
        wingL.rotation.z = 0.46 + Math.sin(t * 22) * 0.06;
        wingL.rotation.y = -0.22;
      }
      if (wingR) {
        wingR.rotation.z = -0.46 - Math.sin(t * 22) * 0.06;
        wingR.rotation.y = 0.22;
      }
    } else if (liveBodyMirror && bodyMirror) {
      // EXACT 1:1 FULL-BODY CAMERA PUPPETEERING (60 FPS smooth quaternion slerp!)
      // Never overridden by canned punch or laser arm swings — your real arms & body ARE the Mega Zord!
      // Rig anatomical mapping when viewed from behind (+Z forward):
      //   ArmR + ForearmR (+X, Green, screen-LEFT)  <- User's LEFT arm
      //   ArmL + ForearmL (-X, Pink,  screen-RIGHT) <- User's RIGHT arm
      const idleBreath = Math.sin(t * 2.4) * 0.015 * idleAmt;
      const isPowerFiring = giantAction === 'laser_fire' || giantAction === 'laser_charge' || attackTimer > 0;

      if (armR && bodyMirror.leftArmActive) {
        _mirrorQuatScratch.set(
          bodyMirror.leftArmQuat[0],
          bodyMirror.leftArmQuat[1],
          bodyMirror.leftArmQuat[2],
          bodyMirror.leftArmQuat[3]
        );
        armR.quaternion.slerp(_mirrorQuatScratch, slerpAlpha);
      }
      if (forearmR && bodyMirror.leftArmActive) {
        forearmR.rotation.x = THREE.MathUtils.lerp(forearmR.rotation.x, bodyMirror.leftForearmX, slerpAlpha);
      }

      if (armL && bodyMirror.rightArmActive) {
        _mirrorQuatScratch.set(
          bodyMirror.rightArmQuat[0],
          bodyMirror.rightArmQuat[1],
          bodyMirror.rightArmQuat[2],
          bodyMirror.rightArmQuat[3]
        );
        armL.quaternion.slerp(_mirrorQuatScratch, slerpAlpha);
      }
      if (forearmL && bodyMirror.rightArmActive) {
        forearmL.rotation.x = THREE.MathUtils.lerp(forearmL.rotation.x, bodyMirror.rightForearmX, slerpAlpha);
      }

      if (torso) {
        if (torso.userData.baseY === undefined) torso.userData.baseY = torso.position.y;
        torso.position.y = (torso.userData.baseY as number) + (grounded ? bounce * 1.1 + idleBreath * 1.8 : 0.14);
        torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, bodyMirror.torsoPitch + moveAmt * 0.05, slerpAlpha);
        torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, bodyMirror.torsoYaw, slerpAlpha);
        torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, bodyMirror.torsoRoll, slerpAlpha);
        torso.scale.set(squashXZ, stretchY, squashXZ);
      }

      const wWave = Math.sin(t * 3.0) * 0.06 + (isPowerFiring ? 0.42 : !grounded ? 0.38 : moveAmt * 0.14);
      if (wingL) {
        wingL.rotation.z = THREE.MathUtils.lerp(wingL.rotation.z, wWave, slerpAlpha);
        wingL.rotation.y = THREE.MathUtils.lerp(wingL.rotation.y, isPowerFiring ? -0.24 : !grounded ? -0.22 : -0.05 * moveAmt, slerpAlpha);
      }
      if (wingR) {
        wingR.rotation.z = THREE.MathUtils.lerp(wingR.rotation.z, -wWave, slerpAlpha);
        wingR.rotation.y = THREE.MathUtils.lerp(wingR.rotation.y, isPowerFiring ? 0.24 : !grounded ? 0.22 : 0.05 * moveAmt, slerpAlpha);
      }
    } else if (giantAction === 'laser_charge' || giantAction === 'laser_fire') {
      const isFire = giantAction === 'laser_fire';
      const vib = isFire ? Math.sin(t * 58) * 0.028 : Math.sin(t * 36) * 0.020;
      if (armR) {
        armR.rotation.set(isFire ? -0.44 + vib : -0.66, 0, isFire ? -0.68 : -0.48);
      }
      if (armL) {
        armL.rotation.set(isFire ? -0.44 - vib : -0.66, 0, isFire ? 0.68 : 0.48);
      }
      if (forearmR) forearmR.rotation.x = isFire ? -0.32 : -0.84;
      if (forearmL) forearmL.rotation.x = isFire ? -0.32 : -0.84;
      if (torso) {
        if (torso.userData.baseY === undefined) torso.userData.baseY = torso.position.y;
        torso.position.y = (torso.userData.baseY as number) - (isFire ? 0.16 : 0.26);
        torso.rotation.set(isFire ? -0.22 + vib : -0.14, 0, 0);
        torso.scale.set(1.05, 0.96, 1.05);
      }
      if (wingL) {
        wingL.rotation.z = isFire ? 0.50 + vib * 2 : 0.34;
        wingL.rotation.y = isFire ? -0.26 : -0.16;
      }
      if (wingR) {
        wingR.rotation.z = isFire ? -0.50 - vib * 2 : -0.34;
        wingR.rotation.y = isFire ? 0.26 : 0.16;
      }
    } else if (giantAction === 'punch' || giantAction === 'punch_left' || attackTimer > 0) {
      // 3-phase Titan Haymaker Punch (supports both RIGHT and LEFT fists!)
      const isLeftPunch = giantAction === 'punch_left';
      const atkFrac = THREE.MathUtils.clamp(1 - attackTimer / 0.42, 0, 1);
      const punchSnap =
        atkFrac < 0.22
          ? -THREE.MathUtils.smoothstep(atkFrac, 0, 0.22) * 0.84
          : Math.sin(((atkFrac - 0.22) / 0.78) * Math.PI) * 2.15;
      const atkPulse = Math.sin(atkFrac * Math.PI);
      const strikeArm = isLeftPunch ? armR : armL;
      const strikeForearm = isLeftPunch ? forearmR : forearmL;
      const guardArm = isLeftPunch ? armL : armR;
      const guardForearm = isLeftPunch ? forearmL : forearmR;
      const sSign = isLeftPunch ? -1 : 1;

      if (strikeArm) {
        strikeArm.rotation.set(
          -0.34 - punchSnap * 0.96,
          sSign * (atkPulse * 0.46),
          sSign * (0.26 + atkPulse * 0.52)
        );
      }
      if (strikeForearm) strikeForearm.rotation.x = -0.82 + atkPulse * 0.68;
      if (guardArm) {
        guardArm.rotation.set(
          -0.72 + atkPulse * 0.28,
          -sSign * 0.28,
          -sSign * (0.30 + atkPulse * 0.22)
        );
      }
      if (guardForearm) guardForearm.rotation.x = -0.92;
      if (torso) {
        if (torso.userData.baseY === undefined) torso.userData.baseY = torso.position.y;
        torso.position.y = (torso.userData.baseY as number) + (grounded ? bounce : 0.08);
        torso.rotation.set(0.16 * atkPulse + moveAmt * 0.08, -sSign * punchSnap * 0.38, Math.sin(phase) * 0.035 * moveAmt);
        torso.scale.set(squashXZ, stretchY, squashXZ);
      }
      if (wingL) {
        wingL.rotation.z = 0.24 * atkPulse;
        wingL.rotation.y = -0.14 * atkPulse;
      }
      if (wingR) {
        wingR.rotation.z = -0.24 * atkPulse;
        wingR.rotation.y = 0.14 * atkPulse;
      }
    } else {
      // Heroic idle power-breathing & heavy armored marching swing
      const idleBreath = Math.sin(t * 2.4) * 0.026 * idleAmt;
      if (armR) {
        armR.rotation.set(-0.24 * idleAmt - strideSwing * 0.88, 0, -0.18 - idleBreath * 1.5);
      }
      if (forearmR) forearmR.rotation.x = -0.58 * idleAmt - 0.48 * moveAmt;
      if (armL) {
        armL.rotation.set(-0.32 * idleAmt + strideSwing * 0.88, 0, 0.18 + idleBreath * 1.5);
      }
      if (forearmL) forearmL.rotation.x = -0.68 * idleAmt - 0.48 * moveAmt;
      if (torso) {
        if (torso.userData.baseY === undefined) torso.userData.baseY = torso.position.y;
        torso.position.y = (torso.userData.baseY as number) + (grounded ? bounce * 1.25 + idleBreath * 2.4 : 0.14);
        torso.rotation.set(moveAmt * 0.095 + idleBreath * 0.85, Math.cos(phase) * 0.11 * moveAmt, Math.sin(phase) * 0.055 * moveAmt);
        torso.scale.set(squashXZ, stretchY, squashXZ);
      }
      const wWave = Math.sin(t * 3.0) * 0.06 + (!grounded ? 0.38 : moveAmt * 0.14);
      if (wingL) {
        wingL.rotation.z = wWave;
        wingL.rotation.y = !grounded ? -0.22 : -0.05 * moveAmt;
      }
      if (wingR) {
        wingR.rotation.z = -wWave;
        wingR.rotation.y = !grounded ? 0.22 : 0.05 * moveAmt;
      }
    }

    if (head) {
      if (liveBodyMirror && bodyMirror) {
        head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, bodyMirror.headPitch, slerpAlpha);
        head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, bodyMirror.headYaw, slerpAlpha);
        head.rotation.z = THREE.MathUtils.lerp(head.rotation.z, bodyMirror.headRoll, slerpAlpha);
      } else {
        head.rotation.x = -(moveAmt * 0.06) + Math.sin(t * 2.0) * 0.03 * idleAmt;
        head.rotation.y =
          giantAction === 'punch'
            ? -0.18
            : giantAction === 'punch_left'
              ? 0.18
              : Math.sin(t * 1.1) * 0.07 * idleAmt;
        head.rotation.z = 0;
      }
    }
    return;
  }

  // Humanoid rigs (grunt, boss, citizen)
  const legL = root.getObjectByName('LegL');
  const legR = root.getObjectByName('LegR');
  const armL = root.getObjectByName('ArmL');
  const armR = root.getObjectByName('ArmR');
  const torso = root.getObjectByName('Torso');
  const head = root.getObjectByName('Head');
  const tail = root.getObjectByName('Tail');

  const legAmp = form === 'boss' ? 0.50 : 0.88;
  if (legL) legL.rotation.x = grounded ? swing * legAmp : 0.42;
  if (legR) legR.rotation.x = grounded ? -swing * legAmp : -0.35;

  const atkProgress = attackTimer > 0 ? Math.sin((attackTimer / 0.35) * Math.PI) : 0;
  const atkSwing = atkProgress * 1.62;

  if (armR) {
    armR.rotation.x = -swing * 0.74 - atkSwing;
    armR.rotation.z = form === 'citizen' ? -0.45 + Math.sin(t * 7) * 0.42 : -0.11;
  }
  if (armL) {
    armL.rotation.x = swing * 0.74 - atkSwing * 0.38;
    armL.rotation.z = form === 'citizen' ? 0.45 - Math.sin(t * 7) * 0.42 : 0.11;
  }
  if (torso) {
    torso.rotation.y = atkProgress * 0.44 + Math.cos(phase) * 0.07 * moveAmt;
    torso.rotation.x = moveAmt * 0.14 + idleBob * 0.45;
    torso.rotation.z = Math.sin(phase) * 0.035 * moveAmt;
    torso.scale.set(squashXZ, stretchY, squashXZ);
  }

  if (head) {
    head.rotation.x = -(moveAmt * 0.07) + Math.sin(t * 2.2) * 0.035;
    head.rotation.y = -atkProgress * 0.24;
  }
  if (tail) {
    tail.rotation.y = Math.sin(t * 4.4) * (0.28 + moveAmt * 0.14);
  }
}
