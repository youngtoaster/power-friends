import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

function getOrCreateTexture(
  key: string,
  width: number,
  height: number,
  srgb: boolean,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Deterministic pseudo-random helper for repeatable rich procedural textures. */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Upgraded 5-band stylized cel-PBR gradient ramp with vibrant shadows and crisp specular step. */
export function createOverhauledToonGradient(): THREE.DataTexture {
  // 5 rich bands: deep cobalt shadow -> cool shadow -> midtone -> bright sunlit -> warm highlight pop
  const data = new Uint8Array([
    102, 108, 132, 255,
    146, 154, 178, 255,
    196, 200, 212, 255,
    236, 238, 242, 255,
    255, 254, 248, 255,
  ]);
  const tex = new THREE.DataTexture(data, 5, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Overhauled city asphalt road with layered aggregate, subtle tire polish, and crisp comic ink flecks. */
export function createOverhauledRoadTexture(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'road_color_v2',
    512,
    512,
    true,
    (ctx, w, h) => {
      // Base stylized slate-indigo tarmac
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#3a4660');
      grad.addColorStop(0.5, '#343f58');
      grad.addColorStop(1, '#3c4864');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle tire-wear bands for street realism
      ctx.fillStyle = 'rgba(20, 26, 42, 0.16)';
      ctx.fillRect(72, 0, 56, h);
      ctx.fillRect(w - 128, 0, 56, h);
      ctx.fillStyle = 'rgba(130, 155, 198, 0.08)';
      ctx.fillRect(210, 0, 92, h);

      // Multi-scale mineral aggregate grain
      for (let i = 0; i < 4200; i++) {
        const px = Math.floor(hash2(i, 1.3) * w);
        const py = Math.floor(hash2(i, 7.1) * h);
        const sz = 1 + Math.floor(hash2(i, 3.7) * 2.4);
        const bright = hash2(i, 9.2);
        if (bright > 0.72) {
          ctx.fillStyle = 'rgba(134, 154, 192, 0.24)';
        } else if (bright < 0.28) {
          ctx.fillStyle = 'rgba(18, 22, 36, 0.28)';
        } else {
          ctx.fillStyle = 'rgba(78, 92, 124, 0.22)';
        }
        ctx.fillRect(px, py, sz, sz);
      }

      // Subtle stylized comic expansion seams
      ctx.strokeStyle = 'rgba(18, 24, 38, 0.34)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 256);
      ctx.lineTo(w, 256);
      ctx.moveTo(256, 0);
      ctx.lineTo(256, h);
      ctx.stroke();

      // Subtle sunlit highlight rim next to seam
      ctx.strokeStyle = 'rgba(148, 178, 224, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 258);
      ctx.lineTo(w, 258);
      ctx.stroke();
    },
    18,
    18
  );
}

export function createRoadBumpTexture(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'road_bump_v2',
    256,
    256,
    false,
    (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 3200; i++) {
        const px = Math.floor(hash2(i, 4.1) * w);
        const py = Math.floor(hash2(i, 8.9) * h);
        const v = Math.floor(90 + hash2(i, 2.2) * 85);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(px, py, 2, 2);
      }
    },
    18,
    18
  );
}

/** Overhauled painterly sunlit meadow grass with mowing stripes, clover tufts, and blossoms. */
export function createOverhauledGrassTexture(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'grass_color_v2',
    512,
    512,
    true,
    (ctx, w, h) => {
      ctx.fillStyle = '#3dc863';
      ctx.fillRect(0, 0, w, h);

      // Soft ballpark mowing stripes
      for (let x = 0; x < w; x += 64) {
        ctx.fillStyle = (x / 64) % 2 === 0 ? 'rgba(116, 238, 122, 0.16)' : 'rgba(26, 134, 68, 0.12)';
        ctx.fillRect(x, 0, 64, h);
      }

      // Painterly dappled meadow patches
      for (let i = 0; i < 95; i++) {
        const cx = hash2(i, 2.1) * w;
        const cy = hash2(i, 5.4) * h;
        const rx = 18 + hash2(i, 8.3) * 34;
        ctx.fillStyle =
          i % 3 === 0
            ? 'rgba(148, 245, 118, 0.16)'
            : i % 3 === 1
              ? 'rgba(28, 156, 78, 0.16)'
              : 'rgba(84, 224, 114, 0.14)';
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, rx * 0.65, hash2(i, 3.1) * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stylized directional grass blade brushstrokes
      for (let i = 0; i < 1600; i++) {
        const bx = hash2(i, 1.7) * w;
        const by = hash2(i, 6.2) * h;
        const len = 5 + hash2(i, 4.4) * 9;
        const tilt = (hash2(i, 9.5) - 0.5) * 4;
        ctx.strokeStyle =
          i % 3 === 0 ? '#79f076' : i % 3 === 1 ? '#29a853' : '#58df72';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + tilt, by - len);
        ctx.stroke();
      }

      // Tiny bright clover & wildflower accents
      for (let i = 0; i < 42; i++) {
        const fx = hash2(i, 11.2) * w;
        const fy = hash2(i, 14.8) * h;
        ctx.fillStyle = i % 2 === 0 ? '#fff7b0' : '#ffffff';
        ctx.beginPath();
        ctx.arc(fx, fy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    10,
    10
  );
}

/** Overhauled sunlit travertine & slate plaza stone tiles with crisp comic bevels. */
export function createOverhauledPlazaTexture(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'plaza_color_v2',
    512,
    512,
    true,
    (ctx, w, h) => {
      ctx.fillStyle = '#e8dfc9';
      ctx.fillRect(0, 0, w, h);

      const tile = 64;
      for (let gy = 0; gy < h; gy += tile) {
        for (let gx = 0; gx < w; gx += tile) {
          const checker = ((gx / tile) + (gy / tile)) % 2 === 0;
          const jitter = (hash2(gx, gy) - 0.5) * 14;
          const r = Math.round((checker ? 242 : 226) + jitter);
          const g = Math.round((checker ? 234 : 219) + jitter);
          const b = Math.round((checker ? 214 : 202) + jitter);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.fillRect(gx + 2, gy + 2, tile - 4, tile - 4);

          // Top-left sunlit highlight bevel
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(gx + 3, gy + tile - 4);
          ctx.lineTo(gx + 3, gy + 3);
          ctx.lineTo(gx + tile - 4, gy + 3);
          ctx.stroke();

          // Bottom-right comic ink bevel shadow
          ctx.strokeStyle = 'rgba(54, 62, 86, 0.34)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(gx + tile - 3, gy + 4);
          ctx.lineTo(gx + tile - 3, gy + tile - 3);
          ctx.lineTo(gx + 4, gy + tile - 3);
          ctx.stroke();
        }
      }

      // Subtle warm gold decorative accent dots at alternate intersections
      ctx.fillStyle = '#d4a63f';
      for (let gy = tile; gy < h; gy += tile * 2) {
        for (let gx = tile; gx < w; gx += tile * 2) {
          ctx.beginPath();
          ctx.arc(gx, gy, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    8,
    8
  );
}

/** Overhauled ornate Hero Plaza Star-Paw Medallion. */
export function createOverhauledMedallionTexture(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'plaza_medallion_v2',
    512,
    512,
    true,
    (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.clearRect(0, 0, w, h);

      // Outer ink & brushed gold ring
      ctx.fillStyle = '#18223d';
      ctx.beginPath();
      ctx.arc(cx, cy, 248, 0, Math.PI * 2);
      ctx.fill();

      const goldGrad = ctx.createLinearGradient(0, 0, w, h);
      goldGrad.addColorStop(0, '#ffe868');
      goldGrad.addColorStop(0.5, '#f5a623');
      goldGrad.addColorStop(1, '#fff08a');
      ctx.fillStyle = goldGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 236, 0, Math.PI * 2);
      ctx.fill();

      // Royal celestial cobalt inner field
      const blueGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 208);
      blueGrad.addColorStop(0, '#2a62e8');
      blueGrad.addColorStop(0.7, '#1d3c99');
      blueGrad.addColorStop(1, '#12225a');
      ctx.fillStyle = blueGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 208, 0, Math.PI * 2);
      ctx.fill();

      // Radiant comic sunburst rays
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < 16; i++) {
        ctx.rotate((Math.PI * 2) / 16);
        ctx.fillStyle = 'rgba(255, 226, 98, 0.16)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-14, -206);
        ctx.lineTo(14, -206);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Inner crisp star
      ctx.fillStyle = '#ffd93b';
      ctx.strokeStyle = '#14192d';
      ctx.lineWidth = 8;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 === 0 ? 156 : 74;
        const px = cx + Math.cos(ang) * r;
        const py = cy + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Hero Paw Emblem inside star
      ctx.fillStyle = '#ff4255';
      ctx.strokeStyle = '#14192d';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 20, 40, 32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const toes = [
        [-42, -16],
        [-15, -36],
        [15, -36],
        [42, -16],
      ];
      for (const [tx, ty] of toes) {
        ctx.beginPath();
        ctx.ellipse(cx + tx, cy + ty, 15, 19, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    },
    1,
    1
  );
}

/** Overhauled comic-architecture Brick Facade with recessed sunlit windows and stone lintels. */
export function createOverhauledBrickFacade(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'facade_brick_v2',
    512,
    512,
    true,
    (ctx, w, h) => {
      // Rich warm masonry base
      ctx.fillStyle = '#d4745c';
      ctx.fillRect(0, 0, w, h);

      // Staggered brick courses with hand-painted tonal variation
      const bh = 16;
      const bw = 32;
      for (let row = 0; row < h / bh; row++) {
        const offset = (row % 2) * (bw / 2);
        for (let col = -1; col <= w / bw; col++) {
          const x = col * bw + offset;
          const y = row * bh;
          const v = hash2(col + row * 13, row * 7);
          const shade = v > 0.65 ? '#e18268' : v < 0.3 ? '#be5d47' : '#d26f57';
          ctx.fillStyle = shade;
          ctx.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
        }
      }

      // Horizontal architectural limestone belt courses
      for (let fy = 0; fy < h; fy += 128) {
        ctx.fillStyle = '#efe5d0';
        ctx.fillRect(0, fy, w, 12);
        ctx.fillStyle = '#1c2338';
        ctx.fillRect(0, fy + 12, w, 3);
      }

      // Stylized recessed apartment windows (4 columns x 4 rows)
      const cols = 4;
      const rows = 4;
      const cw = w / cols;
      const ch = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const wx = c * cw + 24;
          const wy = r * ch + 26;
          const ww = cw - 48;
          const wh = ch - 46;

          // Stone header & sill
          ctx.fillStyle = '#f3ebd8';
          ctx.fillRect(wx - 6, wy - 8, ww + 12, 9);
          ctx.fillRect(wx - 8, wy + wh, ww + 16, 10);
          ctx.strokeStyle = '#181e30';
          ctx.lineWidth = 3;
          ctx.strokeRect(wx - 6, wy - 8, ww + 12, 9);
          ctx.strokeRect(wx - 8, wy + wh, ww + 16, 10);

          // Window interior glass with sky gradient or warm glow
          const warm = hash2(c * 3 + 1, r * 5 + 2) > 0.68;
          const g = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
          if (warm) {
            g.addColorStop(0, '#ffea94');
            g.addColorStop(1, '#f59f3d');
          } else {
            g.addColorStop(0, '#8fe8ff');
            g.addColorStop(0.55, '#3b82d6');
            g.addColorStop(1, '#1d3668');
          }
          ctx.fillStyle = g;
          ctx.fillRect(wx, wy, ww, wh);

          // Diagonal comic reflection gleam
          ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.beginPath();
          ctx.moveTo(wx + 6, wy + wh);
          ctx.lineTo(wx + 24, wy);
          ctx.lineTo(wx + 38, wy);
          ctx.lineTo(wx + 20, wy + wh);
          ctx.closePath();
          ctx.fill();

          // Window frame & mullions
          ctx.strokeStyle = '#181e30';
          ctx.lineWidth = 4;
          ctx.strokeRect(wx, wy, ww, wh);
          ctx.beginPath();
          ctx.moveTo(wx + ww / 2, wy);
          ctx.lineTo(wx + ww / 2, wy + wh);
          ctx.moveTo(wx, wy + wh * 0.52);
          ctx.lineTo(wx + ww, wy + wh * 0.52);
          ctx.stroke();
        }
      }
    },
    1,
    1
  );
}

/** Overhauled sleek iridescent Glass Skyscraper Curtain Wall. */
export function createOverhauledGlassFacade(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'facade_glass_v2',
    512,
    512,
    true,
    (ctx, w, h) => {
      // Base anodized indigo-cyan curtain wall
      const baseGrad = ctx.createLinearGradient(0, 0, w, h);
      baseGrad.addColorStop(0, '#5ad6ff');
      baseGrad.addColorStop(0.45, '#2b78d6');
      baseGrad.addColorStop(1, '#1c3b7a');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, w, h);

      // Luminous office floor bands behind glass
      const floorH = 64;
      for (let y = 0; y < h; y += floorH) {
        // Spandrel metallic deck
        ctx.fillStyle = '#182b52';
        ctx.fillRect(0, y, w, 16);
        ctx.fillStyle = '#73c8ff';
        ctx.fillRect(0, y + 16, w, 3);

        // Individual office panes
        for (let x = 0; x < w; x += 64) {
          const lit = hash2(x * 0.13, y * 0.27);
          if (lit > 0.72) {
            ctx.fillStyle = 'rgba(255, 240, 168, 0.42)';
            ctx.fillRect(x + 4, y + 20, 56, 40);
          } else if (lit < 0.25) {
            ctx.fillStyle = 'rgba(14, 30, 68, 0.34)';
            ctx.fillRect(x + 4, y + 20, 56, 40);
          }
        }
      }

      // Dramatic stylized diagonal sky-reflection bands
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.moveTo(-40, h);
      ctx.lineTo(180, 0);
      ctx.lineTo(265, 0);
      ctx.lineTo(45, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(186, 248, 255, 0.16)';
      ctx.beginPath();
      ctx.moveTo(260, h);
      ctx.lineTo(460, 0);
      ctx.lineTo(500, 0);
      ctx.lineTo(300, h);
      ctx.closePath();
      ctx.fill();

      // Crisp metallic vertical & horizontal mullions
      ctx.strokeStyle = '#13203d';
      ctx.lineWidth = 4;
      for (let x = 0; x <= w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += floorH) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    },
    1,
    1
  );
}

/** Overhauled lively Comic Storefront retail facade. */
export function createOverhauledStorefrontFacade(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'facade_store_v2',
    512,
    512,
    true,
    (ctx, w, h) => {
      // Warm cream stucco exterior
      ctx.fillStyle = '#f6eedc';
      ctx.fillRect(0, 0, w, h);

      // Lower checkered tile wainscot
      const wainY = h * 0.72;
      ctx.fillStyle = '#2b395c';
      ctx.fillRect(0, wainY, w, h - wainY);
      for (let x = 0; x < w; x += 32) {
        ctx.fillStyle = (x / 32) % 2 === 0 ? '#3a4c78' : '#24314f';
        ctx.fillRect(x, wainY, 32, h - wainY);
      }

      // Signboard frieze band
      ctx.fillStyle = '#ff4c5e';
      ctx.fillRect(0, 14, w, 58);
      ctx.strokeStyle = '#161b2e';
      ctx.lineWidth = 5;
      ctx.strokeRect(0, 14, w, 58);
      ctx.fillStyle = '#ffd83b';
      for (let x = 22; x < w; x += 48) {
        ctx.beginPath();
        ctx.arc(x, 43, 8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Wide glowing display windows
      const panes = [
        [24, 96, 206, 256],
        [282, 96, 206, 256],
      ];
      for (const [px, py, pw, ph] of panes) {
        const g = ctx.createLinearGradient(px, py, px, py + ph);
        g.addColorStop(0, '#fff7c4');
        g.addColorStop(0.55, '#a8ecff');
        g.addColorStop(1, '#58a8e8');
        ctx.fillStyle = g;
        ctx.fillRect(px, py, pw, ph);

        // Display silhouettes inside shop
        ctx.fillStyle = 'rgba(255, 114, 94, 0.35)';
        ctx.fillRect(px + 26, py + ph - 92, 48, 92);
        ctx.fillStyle = 'rgba(54, 194, 142, 0.35)';
        ctx.fillRect(px + 94, py + ph - 122, 62, 122);

        // Glass glare slash
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.beginPath();
        ctx.moveTo(px + 18, py + ph);
        ctx.lineTo(px + 68, py);
        ctx.lineTo(px + 102, py);
        ctx.lineTo(px + 52, py + ph);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#161b2e';
        ctx.lineWidth = 6;
        ctx.strokeRect(px, py, pw, ph);
      }

      // Center wooden hero shop door
      ctx.fillStyle = '#3876e8';
      ctx.fillRect(236, 130, 40, 290);
      ctx.strokeStyle = '#161b2e';
      ctx.lineWidth = 5;
      ctx.strokeRect(236, 130, 40, 290);
    },
    1,
    1
  );
}

/** Overhauled Art-Deco Classic Facade with fluted pilasters and arched windows. */
export function createOverhauledClassicFacade(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'facade_classic_v2',
    512,
    512,
    true,
    (ctx, w, h) => {
      ctx.fillStyle = '#eef1f8';
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural fluted pilasters
      for (let x = 0; x < w; x += 128) {
        ctx.fillStyle = '#dce4f2';
        ctx.fillRect(x, 0, 22, h);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + 22, 0, 6, h);
      }

      // Gold Art-Deco spandrel stripes
      for (let y = 0; y < h; y += 128) {
        ctx.fillStyle = '#f5c242';
        ctx.fillRect(0, y, w, 10);
        ctx.fillStyle = '#1d2640';
        ctx.fillRect(0, y + 10, w, 3);
      }

      // Tall arched stylized windows
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const wx = c * 128 + 38;
          const wy = r * 128 + 24;
          const ww = 66;
          const wh = 86;

          const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
          g.addColorStop(0, '#9beeff');
          g.addColorStop(0.6, '#4888e0');
          g.addColorStop(1, '#25437c');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(wx + ww / 2, wy + 22, ww / 2, Math.PI, 0);
          ctx.lineTo(wx + ww, wy + wh);
          ctx.lineTo(wx, wy + wh);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = '#182038';
          ctx.lineWidth = 4;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(wx + ww / 2, wy);
          ctx.lineTo(wx + ww / 2, wy + wh);
          ctx.stroke();
        }
      }
    },
    1,
    1
  );
}

/** Overhauled Rooftop utility deck texture with tiles & crisp bevel lines. */
export function createOverhauledRooftopTexture(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'rooftop_v2',
    512,
    512,
    true,
    (ctx, w, h) => {
      ctx.fillStyle = '#6c7a96';
      ctx.fillRect(0, 0, w, h);

      const step = 64;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const v = (hash2(x, y) - 0.5) * 16;
          ctx.fillStyle = `rgb(${Math.round(108 + v)},${Math.round(122 + v)},${Math.round(150 + v)})`;
          ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
        }
      }

      // Crisp comic grid seams & perimeter caution line
      ctx.strokeStyle = '#364159';
      ctx.lineWidth = 3;
      for (let i = 0; i <= w; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255, 214, 64, 0.55)';
      ctx.lineWidth = 8;
      ctx.strokeRect(20, 20, w - 40, h - 40);
    },
    2,
    2
  );
}

/** Overhauled atmospheric far skyline texture. */
export function createOverhauledSkylineTexture(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'skyline_v2',
    256,
    512,
    true,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#5a88d6');
      grad.addColorStop(0.65, '#3b5fa8');
      grad.addColorStop(1, '#263c75');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      for (let y = 18; y < h - 18; y += 22) {
        for (let x = 14; x < w - 14; x += 24) {
          const lit = hash2(x, y);
          ctx.fillStyle =
            lit > 0.65
              ? 'rgba(255, 236, 150, 0.72)'
              : lit > 0.35
                ? 'rgba(156, 234, 255, 0.58)'
                : 'rgba(22, 34, 68, 0.45)';
          ctx.fillRect(x, y, 14, 12);
        }
      }
    },
    1,
    2
  );
}

/** Procedural brushed armor panel & rivet bump map for Mechs, Mega Zord, and Giant Monsters. */
export function getMechPanelBumpTexture(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'mech_panel_bump_v2',
    256,
    256,
    false,
    (ctx, w, h) => {
      ctx.fillStyle = '#888888';
      ctx.fillRect(0, 0, w, h);

      // Subtle brushed aluminum grain
      for (let y = 0; y < h; y += 2) {
        const v = Math.floor(124 + hash2(1.2, y) * 18);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(0, y, w, 1);
      }

      // Panel seam channels
      ctx.strokeStyle = '#383838';
      ctx.lineWidth = 3;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.beginPath();
      ctx.moveTo(8, h / 2);
      ctx.lineTo(w - 8, h / 2);
      ctx.moveTo(w / 2, 8);
      ctx.lineTo(w / 2, h - 8);
      ctx.stroke();

      // Raised bevel highlight next to seams
      ctx.strokeStyle = '#cccccc';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(11, 11, w - 22, h - 22);

      // Corner bolts/rivets
      ctx.fillStyle = '#e5e5e5';
      const pts = [
        [20, 20],
        [w - 20, 20],
        [20, h - 20],
        [w - 20, h - 20],
        [w / 2 - 14, 20],
        [w / 2 + 14, 20],
      ];
      for (const [rx, ry] of pts) {
        ctx.beginPath();
        ctx.arc(rx, ry, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    2,
    2
  );
}

/** Procedural tactical hex-weave bump map for Armored Superhero Suits. */
export function getHeroSuitBumpTexture(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'hero_suit_bump_v2',
    128,
    128,
    false,
    (ctx, w, h) => {
      ctx.fillStyle = '#787878';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#b4b4b4';
      ctx.lineWidth = 1.5;
      const step = 16;
      for (let y = 0; y < h + step; y += step) {
        for (let x = 0; x < w + step; x += step) {
          const ox = (Math.floor(y / step) % 2) * (step / 2);
          ctx.beginPath();
          ctx.moveTo(x + ox, y);
          ctx.lineTo(x + ox + step / 2, y + step / 2);
          ctx.lineTo(x + ox, y + step);
          ctx.lineTo(x + ox - step / 2, y + step / 2);
          ctx.closePath();
          ctx.stroke();
        }
      }
    },
    4,
    4
  );
}

/** Procedural painterly fur brushstroke bump map for Kitty characters. */
export function getKittyFurBumpTexture(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'kitty_fur_bump_v2',
    128,
    128,
    false,
    (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 650; i++) {
        const x = hash2(i, 2.3) * w;
        const y = hash2(i, 6.7) * h;
        const v = i % 2 === 0 ? 156 : 104;
        ctx.strokeStyle = `rgb(${v},${v},${v})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 2, y + 6);
        ctx.stroke();
      }
    },
    3,
    3
  );
}

/** Architectural facade relief bump map (stone courses, recessed window reveals, moldings). */
export function createFacadeBumpTexture(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'facade_bump_v3',
    256,
    256,
    false,
    (ctx, w, h) => {
      ctx.fillStyle = '#a8a8a8';
      ctx.fillRect(0, 0, w, h);
      // Subtle horizontal masonry seams
      ctx.fillStyle = '#888888';
      for (let y = 0; y < h; y += 16) {
        ctx.fillRect(0, y, w, 2);
      }
      // Recessed window bays & raised lintels
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const wx = c * 64 + 14;
          const wy = r * 64 + 12;
          ctx.fillStyle = '#484848';
          ctx.fillRect(wx, wy, 36, 42);
          ctx.fillStyle = '#dedede';
          ctx.fillRect(wx - 4, wy - 5, 44, 6);
          ctx.fillRect(wx - 4, wy + 42, 44, 5);
        }
      }
    },
    1,
    1
  );
}

/** Sunlit Neo-Art-Deco Limestone & Gold Tower Facade for premier city landmarks. */
export function createOverhauledArtDecoFacade(): THREE.CanvasTexture {
  return getOrCreateTexture(
    'art_deco_facade_v3',
    512,
    512,
    true,
    (ctx, w, h) => {
      // Warm sunlit limestone base with vertical fluted reliefs
      const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
      baseGrad.addColorStop(0, '#f7f0de');
      baseGrad.addColorStop(0.5, '#efe4cc');
      baseGrad.addColorStop(1, '#e2d2b5');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, w, h);

      // Emerald & brass Art-Deco pilasters
      for (let x = 0; x < w; x += 128) {
        ctx.fillStyle = '#1b5e54';
        ctx.fillRect(x, 0, 18, h);
        ctx.fillStyle = '#f2c14e';
        ctx.fillRect(x + 18, 0, 6, h);
        ctx.fillStyle = '#fff9ea';
        ctx.fillRect(x + 24, 0, 4, h);
      }

      // Stepped golden Art-Deco spandrel bands
      for (let y = 0; y < h; y += 128) {
        ctx.fillStyle = '#183f40';
        ctx.fillRect(0, y, w, 16);
        ctx.fillStyle = '#f4c74d';
        ctx.fillRect(0, y + 4, w, 6);
        // Subtle diamond chevron motif
        for (let cx = 32; cx < w; cx += 64) {
          ctx.fillStyle = '#ffe588';
          ctx.beginPath();
          ctx.moveTo(cx, y + 1);
          ctx.lineTo(cx + 8, y + 8);
          ctx.lineTo(cx, y + 15);
          ctx.lineTo(cx - 8, y + 8);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Luminous tall Art-Deco windows with sunlit sky reflections & warm interior glow
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const wx = c * 128 + 38;
          const wy = r * 128 + 24;
          const ww = 68;
          const wh = 88;
          const warm = hash2(r * 7 + 3, c * 11 + 5) > 0.56;

          const g = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
          if (warm) {
            g.addColorStop(0, '#fff4cc');
            g.addColorStop(0.55, '#ffd478');
            g.addColorStop(1, '#c87e3c');
          } else {
            g.addColorStop(0, '#b5f3ff');
            g.addColorStop(0.45, '#52a7f2');
            g.addColorStop(1, '#1d4580');
          }
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.roundRect(wx, wy, ww, wh, [18, 18, 2, 2]);
          ctx.fill();

          // Diagonal specular reflection slash
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.beginPath();
          ctx.moveTo(wx + 8, wy + wh - 6);
          ctx.lineTo(wx + ww - 8, wy + 12);
          ctx.lineTo(wx + ww - 2, wy + 24);
          ctx.lineTo(wx + 18, wy + wh - 2);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = '#d4a238';
          ctx.lineWidth = 4;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(wx + ww / 2, wy + 4);
          ctx.lineTo(wx + ww / 2, wy + wh);
          ctx.moveTo(wx + 4, wy + wh * 0.52);
          ctx.lineTo(wx + ww - 4, wy + wh * 0.52);
          ctx.stroke();
        }
      }
    },
    1,
    1
  );
}

interface StorefrontThemeDef {
  key: string;
  wallTop: string;
  wallBot: string;
  trim: string;
  accent: string;
  door: string;
  label: string;
  windowGlowA: string;
  windowGlowB: string;
}

const STOREFRONT_THEMES: StorefrontThemeDef[] = [
  {
    key: 'cat_cafe',
    wallTop: '#f5efe2',
    wallBot: '#e3d5bc',
    trim: '#1e6b65',
    accent: '#2ec4b6',
    door: '#175452',
    label: 'CAT CAFE',
    windowGlowA: '#fff3c4',
    windowGlowB: '#ffc266',
  },
  {
    key: 'hero_comics',
    wallTop: '#eef3ff',
    wallBot: '#d6e1f7',
    trim: '#1c3e8a',
    accent: '#ff495c',
    door: '#d62839',
    label: 'HERO COMICS',
    windowGlowA: '#d4f6ff',
    windowGlowB: '#66c9ff',
  },
  {
    key: 'paw_bakery',
    wallTop: '#fff4e3',
    wallBot: '#f3d9b5',
    trim: '#9a4326',
    accent: '#f4a236',
    door: '#7c341d',
    label: 'PAW BAKERY',
    windowGlowA: '#fff1b8',
    windowGlowB: '#ffae42',
  },
  {
    key: 'meow_arcade',
    wallTop: '#242b4a',
    wallBot: '#181e36',
    trim: '#7c3aed',
    accent: '#38e8ff',
    door: '#e11d74',
    label: 'MEOW ARCADE',
    windowGlowA: '#7bf2ff',
    windowGlowB: '#c084fc',
  },
  {
    key: 'bloom_books',
    wallTop: '#ecf5ec',
    wallBot: '#d2e5d4',
    trim: '#2c5e42',
    accent: '#f472b6',
    door: '#3b7a57',
    label: 'BLOOM BOOKS',
    windowGlowA: '#fef0c7',
    windowGlowB: '#a7f3d0',
  },
];

/**
 * 5 Distinct Illustrated Street-Level Storefront Themes so every city block feels
 * handcrafted and alive (Cat Cafe, Hero Comics, Paw Bakery, Meow Arcade, Bloom Books).
 */
export function createOverhauledStorefrontTheme(themeIndex: number): THREE.CanvasTexture {
  const def = STOREFRONT_THEMES[((themeIndex % STOREFRONT_THEMES.length) + STOREFRONT_THEMES.length) % STOREFRONT_THEMES.length];
  return getOrCreateTexture(
    `storefront_theme_v3_${def.key}`,
    512,
    512,
    true,
    (ctx, w, h) => {
      // Base facade gradient
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, def.wallTop);
      bg.addColorStop(1, def.wallBot);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Decorative wainscot lower kickplate
      ctx.fillStyle = def.trim;
      ctx.fillRect(0, h - 84, w, 84);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(0, h - 84, w, 6);

      // Fascia signboard banner
      ctx.fillStyle = def.trim;
      ctx.fillRect(0, 0, w, 108);
      ctx.fillStyle = def.accent;
      ctx.fillRect(14, 14, w - 28, 76);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.strokeRect(20, 20, w - 40, 64);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.label, w / 2, 54);

      // Warm glowing shop display window (left wide bay)
      const winX = 28;
      const winY = 136;
      const winW = 286;
      const winH = 266;
      const wg = ctx.createLinearGradient(winX, winY, winX, winY + winH);
      wg.addColorStop(0, def.windowGlowA);
      wg.addColorStop(1, def.windowGlowB);
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.roundRect(winX, winY, winW, winH, 12);
      ctx.fill();

      // Interior display shelves / cozy silhouettes inside shop window
      ctx.fillStyle = 'rgba(26, 34, 58, 0.22)';
      ctx.fillRect(winX + 18, winY + 115, winW - 36, 10);
      ctx.fillRect(winX + 18, winY + 195, winW - 36, 10);
      // Warm hanging pendant lamps inside window
      for (const lx of [winX + 76, winX + 148, winX + 220]) {
        ctx.strokeStyle = 'rgba(24,32,54,0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(lx, winY);
        ctx.lineTo(lx, winY + 46);
        ctx.stroke();
        ctx.fillStyle = '#fffbe0';
        ctx.beginPath();
        ctx.arc(lx, winY + 54, 14, 0, Math.PI * 2);
        ctx.fill();
      }
      // Diagonal glass shine
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.beginPath();
      ctx.moveTo(winX + 26, winY + winH - 12);
      ctx.lineTo(winX + 135, winY + 12);
      ctx.lineTo(winX + 175, winY + 12);
      ctx.lineTo(winX + 66, winY + winH - 12);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = def.trim;
      ctx.lineWidth = 10;
      ctx.strokeRect(winX, winY, winW, winH);

      // Inviting Entrance Door (right bay)
      const doorX = 342;
      const doorY = 148;
      const doorW = 140;
      const doorH = 340;
      ctx.fillStyle = def.door;
      ctx.beginPath();
      ctx.roundRect(doorX, doorY, doorW, doorH, [16, 16, 0, 0]);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.stroke();

      // Door glass pane
      ctx.fillStyle = def.windowGlowA;
      ctx.beginPath();
      ctx.roundRect(doorX + 22, doorY + 24, doorW - 44, 152, 8);
      ctx.fill();

      // Brass door handle
      ctx.fillStyle = '#ffd84d';
      ctx.beginPath();
      ctx.arc(doorX + 26, doorY + 216, 9, 0, Math.PI * 2);
      ctx.fill();
    },
    1,
    1
  );
}

