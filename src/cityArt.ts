import * as THREE from 'three';

// Split once before constructing the world. Independent tile mipmaps prevent
// neighboring districts leaking into the windows when seen from the rooftops.
async function tiles(name: string) {
  const image = await new THREE.ImageLoader().loadAsync('assets/city/' + name + '.webp');
  return Array.from({ length: 4 }, (_, i) => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const w = image.width / 2,
      h = image.height / 2;
    c.getContext('2d')!.drawImage(image, (i % 2) * w + 4, Math.floor(i / 2) * h + 4, w - 8, h - 8, 0, 0, 512, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

export async function loadCityArt() {
  const [streets, facades, shops, poster] = await Promise.all([
    tiles('terrain'),
    tiles('city'),
    tiles('shops'),
    new THREE.TextureLoader().loadAsync('assets/city/poster.webp'),
  ]);
  poster.colorSpace = THREE.SRGBColorSpace;
  const [asphalt, grass, paving, roof] = streets;
  asphalt.repeat.set(26, 26);
  grass.repeat.set(7, 7);
  paving.repeat.set(2, 2);
  roof.repeat.set(2, 2);
  return { asphalt, grass, paving, roof, facades, shops, poster };
}
export type CityArt = Awaited<ReturnType<typeof loadCityArt>>;

// A machined launch pad with the team crest inlaid at the center.
export function launchPad() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(512, 512);
  ctx.fillStyle = '#142339';
  ctx.fillRect(-512, -512, 1024, 1024);
  const metal = ctx.createLinearGradient(-440, -220, 440, 220);
  ['#b76722', '#ffefac', '#ca7927', '#ffdc86', '#92511b'].forEach((c, i) => metal.addColorStop(i / 4, c));
  function ring(r: number, w: number, c: string | CanvasGradient) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  ring(491, 28, metal);
  ring(443, 58, '#2c465a');
  ring(386, 8, metal);
  ring(354, 4, '#81c5db');
  for (let i = 0; i < 48; i++) {
    ctx.rotate(Math.PI / 24);
    ctx.fillStyle = '#091625';
    ctx.fillRect(-3, 410, 6, 65);
    ctx.fillStyle = i % 4 === 0 ? '#b8fcff' : '#688497';
    ctx.fillRect(7, 436, 43, 8);
  }
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.moveTo(0, 348);
    ctx.lineTo(44, 250);
    ctx.lineTo(0, 272);
    ctx.lineTo(-44, 250);
    ctx.fill();
  }
  ring(220, 22, metal);
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.bezierCurveTo(58, -56, 148, 66, 118, 111);
  ctx.bezierCurveTo(91, 148, 42, 103, 0, 103);
  ctx.bezierCurveTo(-42, 103, -91, 148, -118, 111);
  ctx.bezierCurveTo(-148, 66, -58, -56, 0, -56);
  ctx.fill();
  for (const s of [-1, 1])
    for (const [x, y, a] of [
      [44, -117, 0.16],
      [126, -54, 0.55],
    ]) {
      ctx.beginPath();
      ctx.ellipse(s * x, y, 34, 49, s * a, 0, Math.PI * 2);
      ctx.fill();
    }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
