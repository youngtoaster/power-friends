import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const rawLogoPath = path.resolve('public/assets/branding/logo_raw.jpg');
const cleanLogoPath = path.resolve('public/assets/branding/power_friends_logo.png');
const appIconPngPath = path.resolve('build/icon.png');
const appIconIcoPath = path.resolve('build/icon.ico');

async function extractTransparentLogo() {
  const { data, info } = await sharp(rawLogoPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const total = w * h;
  const visited = new Uint8Array(total);
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isNearWhite = (idx) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return min >= 228 && max - min <= 26;
  };

  const enqueue = (x, y) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const idx = y * w + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isNearWhite(idx)) {
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  // Seed flood-fill from all 4 outer borders
  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx / w) | 0;
    enqueue(x - 1, y);
    enqueue(x + 1, y);
    enqueue(x, y - 1);
    enqueue(x, y + 1);
  }

  // Zero alpha on exterior background and softly de-fringe adjacent bright edge pixels
  for (let i = 0; i < total; i++) {
    if (isBg[i]) {
      data[i * 4 + 3] = 0;
      continue;
    }
    const x = i % w;
    const y = (i / w) | 0;
    let bgNeighbors = 0;
    if (x > 0 && isBg[i - 1]) bgNeighbors++;
    if (x < w - 1 && isBg[i + 1]) bgNeighbors++;
    if (y > 0 && isBg[i - w]) bgNeighbors++;
    if (y < h - 1 && isBg[i + w]) bgNeighbors++;

    if (bgNeighbors > 0) {
      const o = i * 4;
      const lum = (data[o] + data[o + 1] + data[o + 2]) / 3;
      const sat = Math.max(data[o], data[o + 1], data[o + 2]) - Math.min(data[o], data[o + 1], data[o + 2]);
      if (lum > 185 && sat < 35) {
        const factor = Math.max(0, Math.min(1, (245 - lum) / 70));
        data[o + 3] = Math.round(255 * factor);
      }
    }
  }

  const trimmed = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .trim({ threshold: 10 })
    .png()
    .toBuffer();

  fs.writeFileSync(cleanLogoPath, trimmed);
  console.log('Generated transparent logo:', cleanLogoPath);
  return trimmed;
}

async function generateBadgeIcon(logoBuffer) {
  const size = 512;
  const badgeSvg = Buffer.from(`
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="bgGrad" cx="50%" cy="42%" r="65%">
          <stop offset="0%" stop-color="#22366e"/>
          <stop offset="100%" stop-color="#0d1428"/>
        </radialGradient>
      </defs>
      <rect x="16" y="16" width="480" height="480" rx="108" fill="url(#bgGrad)" stroke="#f6c324" stroke-width="14"/>
      <rect x="30" y="30" width="452" height="452" rx="94" fill="none" stroke="#12141e" stroke-width="6"/>
    </svg>
  `);

  const resizedLogo = await sharp(logoBuffer)
    .resize(436, 436, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  const icon512 = await sharp(badgeSvg)
    .composite([{ input: resizedLogo, gravity: 'center' }])
    .png()
    .toBuffer();

  fs.mkdirSync(path.dirname(appIconPngPath), { recursive: true });
  fs.writeFileSync(appIconPngPath, icon512);
  console.log('Generated square app icon:', appIconPngPath);
  return icon512;
}

async function createIco(squarePngBuffer, sizes, outputPath) {
  const pngBuffers = [];
  for (const size of sizes) {
    const buf = await sharp(squarePngBuffer)
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    pngBuffers.push({ size, buffer: buf });
  }

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngBuffers.length, 4);

  let offset = 6 + pngBuffers.length * 16;
  const entries = [];
  for (const item of pngBuffers) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(item.size >= 256 ? 0 : item.size, 0);
    entry.writeUInt8(item.size >= 256 ? 0 : item.size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(item.buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += item.buffer.length;
  }

  fs.writeFileSync(outputPath, Buffer.concat([header, ...entries, ...pngBuffers.map((b) => b.buffer)]));
  console.log('Generated ICO:', outputPath);
}

async function generateAndroidIcons(logoBuffer, squareIconBuffer) {
  const resBase = path.resolve('android/app/src/main/res');
  if (!fs.existsSync(resBase)) return;

  const densities = [
    { dir: 'mipmap-mdpi', size: 48, fgSize: 108 },
    { dir: 'mipmap-hdpi', size: 72, fgSize: 162 },
    { dir: 'mipmap-xhdpi', size: 96, fgSize: 216 },
    { dir: 'mipmap-xxhdpi', size: 144, fgSize: 324 },
    { dir: 'mipmap-xxxhdpi', size: 192, fgSize: 432 },
  ];

  for (const d of densities) {
    const targetDir = path.join(resBase, d.dir);
    if (!fs.existsSync(targetDir)) continue;

    await sharp(squareIconBuffer)
      .resize(d.size, d.size)
      .png()
      .toFile(path.join(targetDir, 'ic_launcher.png'));

    const roundMask = Buffer.from(
      `<svg width="${d.size}" height="${d.size}"><circle cx="${d.size / 2}" cy="${d.size / 2}" r="${d.size / 2}" fill="#fff"/></svg>`
    );
    await sharp(squareIconBuffer)
      .resize(d.size, d.size)
      .composite([{ input: roundMask, blend: 'dest-in' }])
      .png()
      .toFile(path.join(targetDir, 'ic_launcher_round.png'));

    const innerLogoSize = Math.round(d.fgSize * 0.68);
    const padLogo = await sharp(logoBuffer)
      .resize(innerLogoSize, innerLogoSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();

    await sharp({
      create: {
        width: d.fgSize,
        height: d.fgSize,
        channels: 4,
        background: { r: 16, g: 24, b: 48, alpha: 0 },
      },
    })
      .composite([{ input: padLogo, gravity: 'center' }])
      .png()
      .toFile(path.join(targetDir, 'ic_launcher_foreground.png'));

    console.log(`Generated Android icons for ${d.dir}`);
  }
}

async function main() {
  const logoBuffer = await extractTransparentLogo();
  const squareIconBuffer = await generateBadgeIcon(logoBuffer);
  await createIco(squareIconBuffer, [16, 32, 48, 64, 128, 256], appIconIcoPath);
  fs.copyFileSync(appIconIcoPath, path.resolve('public/favicon.ico'));
  await generateAndroidIcons(logoBuffer, squareIconBuffer);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
