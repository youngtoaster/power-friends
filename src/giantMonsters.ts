import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as THREE from 'three';
import { getMechPanelBumpTexture } from './artOverhaul';

export type GiantMonsterType = 'math_boss' | 'word_boss';
export type GiantMonsterAction = 'idle' | 'walk' | 'clash_lock' | 'hurt' | 'big_hit';

function createMathChestTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Glowing digital chalkboard core
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle neon grid
  ctx.strokeStyle = 'rgba(56, 232, 255, 0.18)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Thick armored border
  ctx.strokeStyle = '#a8ff3e';
  ctx.lineWidth = 18;
  ctx.strokeRect(18, 18, 476, 476);

  // Glowing math runes
  ctx.font = 'bold 94px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#a8ff3e';
  ctx.fillText('2 + 3 = ?', 256, 150);
  ctx.fillStyle = '#38e8ff';
  ctx.fillText('8 − 5 = ?', 256, 280);
  ctx.fillStyle = '#ffd83b';
  ctx.font = 'bold 74px sans-serif';
  ctx.fillText('+  −  =  ?', 256, 404);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createMathVisorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#110d24';
  ctx.fillRect(0, 0, 512, 192);

  // Angry-fun glowing calculator eyes
  ctx.fillStyle = '#a8ff3e';
  ctx.beginPath();
  ctx.roundRect(48, 36, 156, 112, 20);
  ctx.roundRect(308, 36, 156, 112, 20);
  ctx.fill();

  ctx.fillStyle = '#110d24';
  ctx.font = 'bold 90px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('+', 126, 94);
  ctx.fillText('−', 386, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLetterBlockTexture(letter: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#141828';
  ctx.lineWidth = 18;
  ctx.strokeRect(10, 10, 236, 236);

  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 8;
  ctx.strokeRect(26, 26, 204, 204);

  ctx.fillStyle = fg;
  ctx.font = 'bold 148px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 128, 138);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createWordChestTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Storybook parchment core with gold frame
  ctx.fillStyle = '#fff5d6';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#0f766e';
  ctx.lineWidth = 24;
  ctx.strokeRect(18, 18, 476, 476);

  // Center spine divider
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(256, 30);
  ctx.lineTo(256, 482);
  ctx.stroke();

  // Giant playful ABC tiles
  const blocks = [
    ['A', 132, 160, '#ff4d6d'],
    ['B', 380, 160, '#2898ff'],
    ['C', 132, 344, '#2ec46a'],
    ['?', 380, 344, '#f59e0b'],
  ] as const;

  for (const [ch, bx, by, col] of blocks) {
    ctx.fillStyle = col;
    ctx.strokeStyle = '#141828';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(bx - 76, by - 76, 152, 152, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 104px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, bx, by + 6);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createWordVisorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#122230';
  ctx.fillRect(0, 0, 512, 192);

  ctx.fillStyle = '#ffd83b';
  ctx.beginPath();
  ctx.roundRect(48, 34, 156, 114, 24);
  ctx.roundRect(308, 34, 156, 114, 24);
  ctx.fill();

  ctx.fillStyle = '#122230';
  ctx.font = 'bold 88px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('A', 126, 94);
  ctx.fillText('Z', 386, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function addOutline(mesh: THREE.Mesh, thickness = 1.042): void {
  const outMat = new THREE.MeshBasicMaterial({
    color: 0x161f3a,
    side: THREE.BackSide,
  });
  const outline = new THREE.Mesh(mesh.geometry, outMat);
  outline.scale.setScalar(thickness);
  outline.userData.isOutline = true;
  outline.raycast = () => {};
  mesh.add(outline);
}

function buildMask(head:THREE.Group,book:boolean){
  const rim=new THREE.MeshStandardMaterial({color:book?0xf9af3c:0x482396,metalness:.65,roughness:.28});
  const glow=new THREE.MeshBasicMaterial({color:book?0xffe78b:0xc5ff51});
  const ink=new THREE.MeshStandardMaterial({color:0x0c1025});
  const jaw=new THREE.Mesh(new RoundedBoxGeometry(1.68,.42,.21,2,.09),ink);
  jaw.position.set(0,.31,1.16);
  head.add(jaw);
  for(let k=-3;k<=3;k++){
    const tooth=new THREE.Mesh(new THREE.ConeGeometry(.124,.213,4),glow);
    tooth.position.set(k*.215,.318+(k%2===0?.052:-.052),1.264);
    tooth.rotation.z=k%2===0?Math.PI:0;
    head.add(tooth);
  }
  for(const side of [-1,1]){
    const brow=new THREE.Mesh(new RoundedBoxGeometry(1.22,.21,.37,2,.06),rim);
    brow.position.set(side*.585,1.54,1.16);brow.rotation.z=side*.29;head.add(brow);
    const vent=new THREE.Mesh(new THREE.CylinderGeometry(.49,.49,.22,12),rim);
    vent.rotation.z=Math.PI/2;vent.position.set(side*1.24,1,0);head.add(vent);
    for(let k=0;k<3;k++){
      const strip=new THREE.Mesh(new THREE.BoxGeometry(.07,.084,.59),glow);
      strip.position.set(side*1.35,.81+k*.19,0);head.add(strip);
    }
  }
}

/**
 * Builds the ~9.8m Giant Math Monster (composite articulated cyber-kaiju with
 * glowing calculator visor, chalkboard chest core, abacus pauldrons, and orbiting math runes).
 */
export function createGiantMathMonster(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'GiantMathMonster';
  const bump = getMechPanelBumpTexture();

  const purpleArmor = new THREE.MeshPhysicalMaterial({
    color: 0x6d28d9,
    metalness: 0.36,
    roughness: 0.34,
    clearcoat: 0.55,
    clearcoatRoughness: 0.25,
    bumpMap: bump,
    bumpScale: 0.08,
  });
  const darkIndigo = new THREE.MeshStandardMaterial({
    color: 0x261d56,
    metalness: 0.48,
    roughness: 0.42,
    bumpMap: bump,
    bumpScale: 0.06,
  });
  const limeGlow = new THREE.MeshStandardMaterial({
    color: 0xa8ff3e,
    emissive: 0x65a30d,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.2,
  });
  const cyanGlow = new THREE.MeshStandardMaterial({
    color: 0x38e8ff,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.25,
  });
  const goldTrim = new THREE.MeshStandardMaterial({
    color: 0xffd22e,
    metalness: 0.65,
    roughness: 0.28,
  });
  const chestMat = new THREE.MeshStandardMaterial({
    map: createMathChestTexture(),
    emissive: 0x38bdf8,
    emissiveMap: createMathChestTexture(),
    emissiveIntensity: 0.42,
    roughness: 0.3,
    metalness: 0.15,
  });
  const visorMat = new THREE.MeshBasicMaterial({
    map: createMathVisorTexture(),
  });

  // Legs (grounded so feet touch y = 0)
  for (const side of [-1, 1]) {
    const legPivot = new THREE.Group();
    legPivot.name = side < 0 ? 'LegL' : 'LegR';
    legPivot.position.set(side * 1.45, 3.6, 0);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.9, 1.45), purpleArmor);
    thigh.position.set(0, -0.85, 0);
    thigh.castShadow = true;
    addOutline(thigh);
    legPivot.add(thigh);

    const knee = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), limeGlow);
    knee.position.set(0, -1.75, 0.72);
    addOutline(knee, 1.09);
    legPivot.add(knee);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.85, 1.65), darkIndigo);
    shin.position.set(0, -2.55, 0.05);
    shin.castShadow = true;
    addOutline(shin);
    legPivot.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.75, 2.35), purpleArmor);
    boot.position.set(0, -3.22, 0.35);
    boot.castShadow = true;
    addOutline(boot);
    legPivot.add(boot);

    root.add(legPivot);
  }

  // Torso Assembly
  const torso = new THREE.Group();
  torso.name = 'Torso';
  torso.position.set(0, 3.8, 0);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.1, 2.3), darkIndigo);
  pelvis.position.set(0, 0.4, 0);
  pelvis.castShadow = true;
  addOutline(pelvis);
  torso.add(pelvis);

  // "=" Belt Buckle
  for (const by of [0.22, 0.56]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.22, 0.28), goldTrim);
    bar.position.set(0, by, 1.24);
    torso.add(bar);
  }

  const chest = new THREE.Mesh(new RoundedBoxGeometry(4.4, 3.3, 2.75, 2, .26), purpleArmor);
  chest.position.set(0, 2.45, 0);
  chest.castShadow = true;
  addOutline(chest);
  torso.add(chest);

  const screenPanel = new THREE.Mesh(new THREE.BoxGeometry(3.05, 2.35, 0.32), chestMat);
  screenPanel.position.set(0, 2.5, 1.38);
  addOutline(screenPanel, 1.035);
  torso.add(screenPanel);

  // Glowing Holographic Chest Energy Ring framing the Equation Core
  const mathChestRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.085, 10, 32),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x52f2ff).multiplyScalar(1.36) })
  );
  mathChestRing.position.set(0, 2.5, 1.56);
  mathChestRing.name = 'ChestRing';
  torso.add(mathChestRing);

  // Ruler/Protractor Dorsal Spines on Back
  for (let i = -1; i <= 1; i++) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.1, 4), i === 0 ? cyanGlow : limeGlow);
    fin.position.set(i * 1.15, 3.55, -1.55);
    fin.rotation.x = -0.55;
    addOutline(fin, 1.08);
    torso.add(fin);
  }

  // Head
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 4.35, 0.2);

  const skull = new THREE.Mesh(new RoundedBoxGeometry(2.45, 1.95, 2.2, 2, .26), purpleArmor);
  skull.position.set(0, 0.95, 0);
  skull.castShadow = true;
  addOutline(skull);
  head.add(skull);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.92, 0.25), visorMat);
  visor.position.set(0, 1.08, 1.08);
  head.add(visor);

  buildMask(head,false);
  // Glowing Horns
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.55, 5), limeGlow);
    horn.position.set(side * 1.15, 2.05, 0.1);
    horn.rotation.z = -side * 0.42;
    addOutline(horn, 1.08);
    head.add(horn);
  }

  // Orbiting Math Halo (+, -, =)
  const halo = new THREE.Group();
  halo.name = 'OrbitHalo';
  halo.position.set(0, 2.65, 0);
  const plusA = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.24, 0.24), limeGlow);
  const plusB = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.85, 0.24), limeGlow);
  const plusGrp = new THREE.Group();
  plusGrp.add(plusA, plusB);
  plusGrp.position.set(2.1, 0, 0);
  halo.add(plusGrp);

  const minusMesh = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.26, 0.24), cyanGlow);
  minusMesh.position.set(-2.1, 0, 0);
  halo.add(minusMesh);

  const eqGrp = new THREE.Group();
  const eq1 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.2, 0.24), goldTrim);
  eq1.position.y = 0.18;
  const eq2 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.2, 0.24), goldTrim);
  eq2.position.y = -0.18;
  eqGrp.add(eq1, eq2);
  eqGrp.position.set(0, 0, 2.1);
  halo.add(eqGrp);

  head.add(halo);
  torso.add(head);

  // Arms with Abacus Shoulder Pauldrons & Giant Grappling Claws
  const beadColors = [0xff4255, 0xffd22e, 0x38e8ff];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.name = side < 0 ? 'ArmL' : 'ArmR';
    arm.position.set(side * 2.85, 3.55, 0);

    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.45, 2.0), darkIndigo);
    pauldron.position.set(side * 0.2, 0.25, 0);
    pauldron.castShadow = true;
    addOutline(pauldron);
    arm.add(pauldron);

    // Abacus beads mounted on shoulder rod
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.9, 8), goldTrim);
    rod.position.set(side * 0.3, 1.15, 0);
    rod.rotation.x = Math.PI / 2;
    arm.add(rod);
    for (let b = 0; b < 3; b++) {
      const bead = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 10, 10),
        new THREE.MeshStandardMaterial({ color: beadColors[b], roughness: 0.25, metalness: 0.2 })
      );
      bead.position.set(side * 0.3, 1.15, -0.55 + b * 0.55);
      arm.add(bead);
    }

    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.85, 1.2), purpleArmor);
    upperArm.position.set(side * 0.25, -1.1, 0);
    upperArm.castShadow = true;
    addOutline(upperArm);
    arm.add(upperArm);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.0, 1.45), darkIndigo);
    forearm.position.set(side * 0.25, -2.75, 0.45);
    forearm.rotation.x = -0.35;
    forearm.castShadow = true;
    addOutline(forearm);
    arm.add(forearm);

    const cuff = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.34, 1.62), goldTrim);
    cuff.position.set(side * 0.25, -3.22, 0.72);
    cuff.rotation.x = -0.35;
    arm.add(cuff);

    const fist = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.25, 1.55), limeGlow);
    fist.position.set(side * 0.25, -3.75, 0.95);
    addOutline(fist);
    arm.add(fist);

    torso.add(arm);
  }

  root.add(torso);
  root.userData.isGiantMonster = true;
  root.userData.monsterType = 'math_boss';
  return root;
}

/**
 * Builds the ~9.8m Giant Word Monster (composite storybook-golem kaiju with
 * ABC block armor, glowing A-Z visor, giant back pencils, and orbiting letter cubes).
 */
export function createGiantWordMonster(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'GiantWordMonster';
  const bump = getMechPanelBumpTexture();

  const orangeArmor = new THREE.MeshPhysicalMaterial({
    color: 0xea580c,
    metalness: 0.28,
    roughness: 0.36,
    clearcoat: 0.45,
    bumpMap: bump,
    bumpScale: 0.08,
  });
  const tealArmor = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    metalness: 0.38,
    roughness: 0.38,
    bumpMap: bump,
    bumpScale: 0.06,
  });
  const goldTrim = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    metalness: 0.62,
    roughness: 0.26,
  });
  const creamPage = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.55,
  });
  const chestMat = new THREE.MeshStandardMaterial({
    map: createWordChestTexture(),
    emissive: 0xfbbf24,
    emissiveMap: createWordChestTexture(),
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });
  const visorMat = new THREE.MeshBasicMaterial({
    map: createWordVisorTexture(),
  });
  const blockAMat = new THREE.MeshStandardMaterial({
    map: createLetterBlockTexture('A', '#ff4d6d', '#ffffff'),
    roughness: 0.35,
  });
  const blockZMat = new THREE.MeshStandardMaterial({
    map: createLetterBlockTexture('Z', '#2898ff', '#ffffff'),
    roughness: 0.35,
  });

  // Legs
  for (const side of [-1, 1]) {
    const legPivot = new THREE.Group();
    legPivot.name = side < 0 ? 'LegL' : 'LegR';
    legPivot.position.set(side * 1.45, 3.6, 0);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.9, 1.5), tealArmor);
    thigh.position.set(0, -0.85, 0);
    thigh.castShadow = true;
    addOutline(thigh);
    legPivot.add(thigh);

    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.45), goldTrim);
    knee.position.set(0, -1.75, 0.8);
    addOutline(knee, 1.07);
    legPivot.add(knee);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.85, 1.65), orangeArmor);
    shin.position.set(0, -2.55, 0.05);
    shin.castShadow = true;
    addOutline(shin);
    legPivot.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.78, 2.35), tealArmor);
    boot.position.set(0, -3.22, 0.35);
    boot.castShadow = true;
    addOutline(boot);
    legPivot.add(boot);

    root.add(legPivot);
  }

  // Torso
  const torso = new THREE.Group();
  torso.name = 'Torso';
  torso.position.set(0, 3.8, 0);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(3.85, 1.15, 2.35), tealArmor);
  pelvis.position.set(0, 0.4, 0);
  pelvis.castShadow = true;
  addOutline(pelvis);
  torso.add(pelvis);

  const chest = new THREE.Mesh(new RoundedBoxGeometry(4.5, 3.35, 2.8, 2, .26), orangeArmor);
  chest.position.set(0, 2.48, 0);
  chest.castShadow = true;
  addOutline(chest);
  torso.add(chest);

  const storybookCore = new THREE.Mesh(new THREE.BoxGeometry(3.15, 2.45, 0.36), chestMat);
  storybookCore.position.set(0, 2.52, 1.42);
  addOutline(storybookCore, 1.035);
  torso.add(storybookCore);

  // Glowing Golden Storybook Aura Frame
  const wordChestRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.78, 0.085, 10, 32),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe04a).multiplyScalar(1.36) })
  );
  wordChestRing.position.set(0, 2.52, 1.62);
  wordChestRing.name = 'ChestRing';
  torso.add(wordChestRing);

  // Twin Giant Pencils crossed on back
  for (const side of [-1, 1]) {
    const pencil = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 3.6, 6), goldTrim);
    addOutline(shaft, 1.08);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 6), creamPage);
    tip.position.y = 2.22;
    const lead = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.32, 6), tealArmor);
    lead.position.y = 2.56;
    const eraser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.33, 0.33, 0.5, 8),
      new THREE.MeshStandardMaterial({ color: 0xff6b9d, roughness: 0.5 })
    );
    eraser.position.y = -2.0;
    pencil.add(shaft, tip, lead, eraser);
    pencil.position.set(side * 1.1, 3.3, -1.65);
    pencil.rotation.z = side * 0.46;
    pencil.rotation.x = -0.25;
    torso.add(pencil);
  }

  // Head with Open Storybook Crown
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 4.35, 0.2);

  const skull = new THREE.Mesh(new RoundedBoxGeometry(2.5, 1.95, 2.25, 2, .26), tealArmor);
  skull.position.set(0, 0.95, 0);
  skull.castShadow = true;
  addOutline(skull);
  head.add(skull);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.94, 0.25), visorMat);
  visor.position.set(0, 1.08, 1.12);
  head.add(visor);

  buildMask(head,true);
  // Open Storybook Crest on Crown
  for (const side of [-1, 1]) {
    const page = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.22, 1.65), creamPage);
    page.position.set(side * 0.68, 2.15, 0);
    page.rotation.z = side * 0.38;
    addOutline(page, 1.07);
    head.add(page);
  }

  // Orbiting Letter Cubes (W, O, R, D)
  const halo = new THREE.Group();
  halo.name = 'OrbitHalo';
  halo.position.set(0, 2.75, 0);
  const orbitLetters = [
    ['W', '#ff4255', 2.2, 0],
    ['O', '#ffd22e', -2.2, 0],
    ['R', '#2898ff', 0, 2.2],
    ['D', '#2ec46a', 0, -2.2],
  ] as const;
  for (const [ch, bg, ox, oz] of orbitLetters) {
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.76, 0.76),
      new THREE.MeshStandardMaterial({
        map: createLetterBlockTexture(ch, bg, '#12141e'),
        roughness: 0.3,
      })
    );
    cube.position.set(ox, 0, oz);
    addOutline(cube, 1.08);
    halo.add(cube);
  }
  head.add(halo);
  torso.add(head);

  // Arms with Giant "A" and "Z" Alphabet Block Pauldrons
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.name = side < 0 ? 'ArmL' : 'ArmR';
    arm.position.set(side * 2.9, 3.55, 0);

    const pauldron = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 1.85, 1.85),
      side < 0 ? blockAMat : blockZMat
    );
    pauldron.position.set(side * 0.28, 0.35, 0);
    pauldron.castShadow = true;
    addOutline(pauldron);
    arm.add(pauldron);

    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.8, 1.25), orangeArmor);
    upperArm.position.set(side * 0.25, -1.15, 0);
    upperArm.castShadow = true;
    addOutline(upperArm);
    arm.add(upperArm);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.0, 1.5), tealArmor);
    forearm.position.set(side * 0.25, -2.75, 0.45);
    forearm.rotation.x = -0.35;
    forearm.castShadow = true;
    addOutline(forearm);
    arm.add(forearm);

    const cuff = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.34, 1.66), goldTrim);
    cuff.position.set(side * 0.25, -3.22, 0.72);
    cuff.rotation.x = -0.35;
    arm.add(cuff);

    const fist = new THREE.Mesh(new THREE.BoxGeometry(1.58, 1.28, 1.58), goldTrim);
    fist.position.set(side * 0.25, -3.75, 0.95);
    addOutline(fist);
    arm.add(fist);

    torso.add(arm);
  }

  root.add(torso);
  root.userData.isGiantMonster = true;
  root.userData.monsterType = 'word_boss';
  return root;
}

/**
 * Animates a composite Giant Math or Word Monster across walk, idle, grapple clash-lock, hurt, and big-hit poses.
 */
export function animateGiantMonster(
  root: THREE.Object3D,
  t: number,
  speedNorm: number,
  action: GiantMonsterAction,
  pushBalance = 0
): void {
  const legL = root.getObjectByName('LegL');
  const legR = root.getObjectByName('LegR');
  const torso = root.getObjectByName('Torso');
  const armL = root.getObjectByName('ArmL');
  const armR = root.getObjectByName('ArmR');
  const head = root.getObjectByName('Head');
  const halo = root.getObjectByName('OrbitHalo');
  const chestRing = root.getObjectByName('ChestRing');

  if (halo) {
    halo.rotation.y = t * (action === 'clash_lock' ? 3.8 : 1.4);
    halo.position.y = 2.68 + Math.sin(t * 3.0) * 0.16;
  }
  if (chestRing) {
    chestRing.rotation.z = t * (action === 'clash_lock' ? 4.5 : 1.5);
    const pulse = 1.0 + Math.sin(t * 5.0) * 0.04;
    chestRing.scale.setScalar(pulse);
  }

  if (action === 'clash_lock') {
    // Straining strength-lock grapple: both arms locked forward gripping Mega Zord!
    const strain = Math.sin(t * 28) * 0.05;
    const pushLean = 0.22 - pushBalance * 0.18; // leans more forward when overpowering Zord
    if (torso) {
      torso.position.y = 3.62 + Math.sin(t * 14) * 0.07;
      torso.rotation.x = pushLean;
      torso.rotation.z = strain;
      torso.rotation.y = Math.sin(t * 9) * 0.06;
    }
    if (armL && armR) {
      armL.rotation.x = -1.42 + strain;
      armR.rotation.x = -1.42 - strain;
      armL.rotation.z = 0.22;
      armR.rotation.z = -0.22;
      armL.rotation.y = 0.26;
      armR.rotation.y = -0.26;
    }
    if (legL && legR) {
      legL.rotation.x = -0.34;
      legR.rotation.x = 0.34;
    }
    if (head) {
      head.rotation.x = -0.14;
      head.rotation.y = Math.sin(t * 16) * 0.08;
    }
    return;
  }

  if (action === 'hurt') {
    if (torso) {
      torso.position.y = 3.85;
      torso.rotation.x = -0.32;
      torso.rotation.z = Math.sin(t * 24) * 0.12;
      torso.rotation.y = 0;
    }
    if (armL && armR) {
      armL.rotation.set(-0.6, 0, 0.75);
      armR.rotation.set(-0.6, 0, -0.75);
    }
    if (legL && legR) {
      legL.rotation.x = 0.18;
      legR.rotation.x = -0.12;
    }
    if (head) head.rotation.set(-0.28, 0, 0);
    return;
  }

  if (action === 'big_hit') {
    if (torso) {
      torso.position.y = 3.45;
      torso.rotation.x = 0.45;
      torso.rotation.z = 0;
      torso.rotation.y = 0;
    }
    if (armL && armR) {
      armL.rotation.set(-2.05, 0.15, 0.1);
      armR.rotation.set(-2.05, -0.15, -0.1);
    }
    if (legL && legR) {
      legL.rotation.x = -0.25;
      legR.rotation.x = 0.25;
    }
    if (head) head.rotation.set(0.2, 0, 0);
    return;
  }

  // Heavy stomping walk / menacing idle
  const stomp = Math.sin(t * 4.4) * speedNorm;
  if (legL && legR) {
    legL.rotation.x = stomp * 0.46;
    legR.rotation.x = -stomp * 0.46;
  }
  if (torso) {
    torso.position.y = 3.8 + Math.abs(Math.sin(t * 4.4)) * 0.22 * speedNorm + Math.sin(t * 2.1) * 0.08;
    torso.rotation.x = 0.06 * speedNorm;
    torso.rotation.z = -stomp * 0.06;
    torso.rotation.y = Math.sin(t * 1.6) * 0.06;
  }
  if (armL && armR) {
    armL.rotation.set(-0.35 - stomp * 0.4, 0, 0.12);
    armR.rotation.set(-0.35 + stomp * 0.4, 0, -0.12);
  }
  if (head) {
    head.rotation.set(Math.sin(t * 2.2) * 0.06, Math.sin(t * 1.4) * 0.14, 0);
  }
}
