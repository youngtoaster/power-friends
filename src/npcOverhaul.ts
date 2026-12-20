import * as THREE from 'three';
import { getMechPanelBumpTexture } from './artOverhaul';
import {
  CitizenAnimMode,
  computeCitizenAnimPose,
  getCitizenArchetype,
} from './npcOverhaulLogic';

function addSoftNavyOutline(mesh: THREE.Mesh, scale = 1.055): void {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x16223e,
    side: THREE.BackSide,
  });
  const outline = new THREE.Mesh(mesh.geometry, mat);
  outline.scale.setScalar(scale);
  outline.userData.isOutline = true;
  outline.raycast = () => {};
  mesh.add(outline);
}

/**
 * Builds an expressive, multi-part stylized Pixar/Nintendo-style citizen (~1.62m tall)
 * with sculpted hair/headwear, blinking glossy cartoon eyes, styled clothing & accessories,
 * articulated limbs, and an optional floating rescue star-heart beacon!
 */
export function createOverhauledCitizen(
  archetypeIndex: number,
  opts: { showRescueBeacon?: boolean } = {}
): THREE.Group {
  const arch = getCitizenArchetype(archetypeIndex);
  const root = new THREE.Group();
  root.name = `OverhauledCitizen_${arch.id}`;
  root.userData.isOverhauledCitizen = true;

  const skinMat = new THREE.MeshStandardMaterial({
    color: arch.skin,
    roughness: 0.72,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: arch.hair,
    roughness: 0.58,
    metalness: 0.06,
  });
  const topMat = new THREE.MeshStandardMaterial({
    color: arch.top,
    roughness: 0.48,
    metalness: 0.05,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: arch.accent,
    roughness: 0.42,
    metalness: 0.08,
  });
  const bottomMat = new THREE.MeshStandardMaterial({
    color: arch.bottom,
    roughness: 0.62,
    metalness: 0.04,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: arch.shoes,
    roughness: 0.44,
    metalness: 0.1,
  });
  const hatMat = new THREE.MeshStandardMaterial({
    color: arch.headwearColor,
    roughness: 0.45,
    metalness: 0.08,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x161c2e, roughness: 0.15, metalness: 0.2 });
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xff8ea8, transparent: true, opacity: 0.55 });
  const mouthMat = new THREE.MeshBasicMaterial({ color: 0xd94862 });

  // Articulated Body Rig (grounded at y = 0)
  const rig = new THREE.Group();
  rig.name = 'CitizenRig';
  root.add(rig);

  // Legs (hip pivot at y = 0.54)
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.name = side < 0 ? 'LegL' : 'LegR';
    leg.position.set(side * 0.13, 0.54, 0);

    const pant = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.085, 0.28, 6, 10),
      arch.isDress ? skinMat : bottomMat
    );
    pant.position.y = -0.22;
    pant.castShadow = true;
    addSoftNavyOutline(pant, 1.07);
    leg.add(pant);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.26), shoeMat);
    shoe.position.set(0, -0.47, 0.045);
    shoe.castShadow = true;
    addSoftNavyOutline(shoe, 1.06);
    leg.add(shoe);

    // White sneaker sole accent
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.035, 0.27), whiteMat);
    sole.position.set(0, -0.52, 0.045);
    leg.add(sole);

    rig.add(leg);
  }

  // Torso (waist pivot at y = 0.54)
  const torso = new THREE.Group();
  torso.name = 'Torso';
  torso.position.set(0, 0.54, 0);

  if (arch.isDress) {
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.44, 14), bottomMat);
    skirt.position.y = 0.08;
    skirt.castShadow = true;
    addSoftNavyOutline(skirt, 1.05);
    torso.add(skirt);
  } else {
    const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.18, 12), bottomMat);
    hips.position.y = 0.06;
    torso.add(hips);
  }

  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.26, 8, 14), topMat);
  chest.position.y = 0.30;
  chest.castShadow = true;
  addSoftNavyOutline(chest, 1.055);
  torso.add(chest);
  // A stitched double stripe runs around the jacket on the front and back.
  for(const y of [.192,.228]){
    const stripe=new THREE.Mesh(new THREE.TorusGeometry(.211,.012,5,20),accentMat);
    stripe.rotation.x=Math.PI/2;
    stripe.position.y=y;torso.add(stripe);
  }
  const pin=new THREE.Mesh(new THREE.OctahedronGeometry(.04),accentMat);
  pin.position.set(.095,.385,.192);torso.add(pin);

  // Shirt collar / trim accent
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.038, 8, 14), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.51;
  torso.add(collar);

  // Stylized Outfit Accessories
  if (arch.accessory === 'apron') {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.38, 0.08), accentMat);
    apron.position.set(0, 0.18, 0.19);
    torso.add(apron);
  } else if (arch.accessory === 'tie') {
    const tie = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.26, 4), accentMat);
    tie.rotation.x = Math.PI;
    tie.position.set(0, 0.32, 0.21);
    torso.add(tie);
  } else if (arch.accessory === 'scarf') {
    const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.052, 8, 14), accentMat);
    scarfRing.rotation.x = Math.PI / 2;
    scarfRing.position.y = 0.52;
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.045), accentMat);
    scarfTail.position.set(0.11, 0.39, 0.18);
    scarfTail.rotation.z = -0.18;
    torso.add(scarfRing, scarfTail);
  } else if (arch.accessory === 'backpack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.18), accentMat);
    pack.position.set(0, 0.30, -0.22);
    pack.castShadow = true;
    addSoftNavyOutline(pack, 1.06);
    torso.add(pack);
  } else if (arch.accessory === 'camera') {
    const camBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.11, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x222938, roughness: 0.3, metalness: 0.6 })
    );
    camBody.position.set(0, 0.28, 0.23);
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.06, 10),
      new THREE.MeshStandardMaterial({ color: 0x52d6ff, roughness: 0.15, metalness: 0.7 })
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.28, 0.29);
    torso.add(camBody, lens);
  }

  // Arms (shoulder pivot at y = 0.45)
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.name = side < 0 ? 'ArmL' : 'ArmR';
    arm.position.set(side * 0.26, 0.45, 0);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.24, 6, 10), topMat);
    sleeve.position.y = -0.16;
    sleeve.castShadow = true;
    addSoftNavyOutline(sleeve, 1.07);
    arm.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), skinMat);
    hand.position.y = -0.34;
    addSoftNavyOutline(hand, 1.07);
    arm.add(hand);

    torso.add(arm);
  }

  // Sculpted Expressive Head (neck pivot at y = 0.56)
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.56, 0);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.245, 18, 14), skinMat);
  cranium.position.y = 0.22;
  cranium.castShadow = true;
  addSoftNavyOutline(cranium, 1.05);
  head.add(cranium);

  // Cute ears
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
    ear.position.set(side * 0.23, 0.21, 0);
    head.add(ear);
  }

  // Big Expressive Glossy Cartoon Eyes + Blinkable Group + Brows + Rosy Cheeks + Smile!
  const eyesGroup = new THREE.Group();
  eyesGroup.name = 'EyesGroup';
  eyesGroup.position.set(0, 0.23, 0.21);
  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), whiteMat);
    sclera.scale.set(0.88, 1.12, 0.55);
    sclera.position.set(side * 0.088, 0, 0);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), pupilMat);
    pupil.scale.set(0.85, 1.1, 0.55);
    pupil.position.set(side * 0.088, 0, 0.02);

    const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), whiteMat);
    sparkle.position.set(side * 0.088 + 0.014, 0.018, 0.036);

    eyesGroup.add(sclera, pupil, sparkle);
  }
  head.add(eyesGroup);

  // Eyebrows & Rosy Cheeks & Happy Smile
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.022, 0.022), hairMat);
    brow.position.set(side * 0.088, 0.315, 0.225);
    brow.rotation.z = side * -0.14;
    head.add(brow);

    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.038, 10), cheekMat);
    cheek.position.set(side * 0.145, 0.165, 0.208);
    cheek.rotation.y = side * 0.42;
    head.add(cheek);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.014, 6, 12, Math.PI), mouthMat);
  smile.position.set(0, 0.148, 0.232);
  smile.rotation.z = Math.PI;
  head.add(smile);

  // Stylish Glasses if archetype wears them
  if (arch.glasses) {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.65 });
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.012, 8, 14), frameMat);
      rim.position.set(side * 0.09, 0.23, 0.242);
      head.add(rim);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.014, 0.014), frameMat);
    bridge.position.set(0, 0.235, 0.242);
    head.add(bridge);
  }

  // Sculpted Hair Cap + Front Bangs
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.258, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hairCap.position.set(0, 0.235, -0.02);
  hairCap.rotation.x = -0.18;
  addSoftNavyOutline(hairCap, 1.045);
  head.add(hairCap);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), hairMat);
  hairBack.position.set(0, 0.18, -0.10);
  head.add(hairBack);

  // Distinct Stylized Headwear per Archetype
  if (arch.headwear === 'beanie') {
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.268, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hatMat
    );
    beanie.position.set(0, 0.265, -0.01);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), accentMat);
    pom.position.set(0, 0.54, -0.03);
    head.add(beanie, pom);
  } else if (arch.headwear === 'cap') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.265, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      hatMat
    );
    dome.position.set(0, 0.26, 0);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.036, 0.22), hatMat);
    brim.position.set(0, 0.31, -0.22); // cool backwards skater cap!
    head.add(dome, brim);
  } else if (arch.headwear === 'sunhat') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.04, 18), hatMat);
    brim.position.set(0, 0.37, 0);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.16, 14), hatMat);
    crown.position.set(0, 0.45, 0);
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.05, 14), accentMat);
    ribbon.position.set(0, 0.40, 0);
    head.add(brim, crown, ribbon);
  } else if (arch.headwear === 'toque') {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.14, 14), hatMat);
    band.position.set(0, 0.42, 0);
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), hatMat);
    puff.scale.set(1.05, 0.85, 1.05);
    puff.position.set(0, 0.58, 0);
    head.add(band, puff);
  } else if (arch.headwear === 'beret') {
    const beret = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), hatMat);
    beret.scale.set(1.18, 0.42, 1.12);
    beret.position.set(0.05, 0.44, -0.02);
    beret.rotation.z = -0.22;
    head.add(beret);
  } else if (arch.headwear === 'cat_ears') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.026, 8, 16, Math.PI), hatMat);
    band.position.set(0, 0.24, 0.02);
    head.add(band);
    for (const side of [-1, 1]) {
      const catEar = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.18, 4), hatMat);
      catEar.position.set(side * 0.17, 0.48, 0.02);
      catEar.rotation.z = -side * 0.26;
      head.add(catEar);
    }
  } else if (arch.headwear === 'visor') {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.252, 0.026, 8, 16), hatMat);
    strap.rotation.x = Math.PI / 2;
    strap.position.set(0, 0.34, 0);
    const bill = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.032, 0.18), hatMat);
    bill.position.set(0, 0.34, 0.24);
    head.add(strap, bill);
  }

  // Headphones if archetype wears them
  if (arch.accessory === 'headphones') {
    const hpMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.28, metalness: 0.45 });
    const hpBand = new THREE.Mesh(new THREE.TorusGeometry(0.268, 0.025, 8, 16, Math.PI), hpMat);
    hpBand.position.set(0, 0.23, 0);
    head.add(hpBand);
    for (const side of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.055, 12), hpMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.265, 0.22, 0);
      head.add(cup);
    }
  }

  torso.add(head);
  rig.add(torso);

  // Floating Emerald-Gold Star Rescue Beacon above Rescuable Citizens (high contrast against grass & sky!)
  if (opts.showRescueBeacon) {
    const beacon = new THREE.Group();
    beacon.name = 'RescueBeacon';
    beacon.position.set(0, 2.04, 0);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.055, 8, 20),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0x10d978).multiplyScalar(1.22) })
    );
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.20, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffcf24).multiplyScalar(1.36) })
    );
    const pointer=new THREE.Mesh(new THREE.ConeGeometry(.104,.15,4),gem.material);
    pointer.position.y=-.508;pointer.rotation.z=Math.PI;
    beacon.add(ring, gem, pointer);
    root.add(beacon);
  }

  // Scale slightly up to ~1.62m so citizens look crisp and expressive alongside Hero Cats!
  root.scale.setScalar(1.16);
  return root;
}

/**
 * Animates an overhauled stylized citizen across rescue waving, joyful cheering,
 * natural eyelid blinking, and sidewalk strolling.
 */
export function animateOverhauledCitizen(
  root: THREE.Object3D,
  t: number,
  phase: number,
  mode: CitizenAnimMode,
  heroDist = 20
): void {
  const pose = computeCitizenAnimPose(t, phase, mode, heroDist);
  const rig = root.getObjectByName('CitizenRig');
  const torso = root.getObjectByName('Torso');
  const head = root.getObjectByName('Head');
  const armL = root.getObjectByName('ArmL');
  const armR = root.getObjectByName('ArmR');
  const legL = root.getObjectByName('LegL');
  const legR = root.getObjectByName('LegR');
  const eyes = root.getObjectByName('EyesGroup');
  const beacon = root.getObjectByName('RescueBeacon');

  if (rig) rig.position.y = pose.bounceY;
  if (torso) {
    torso.rotation.x = pose.torsoPitch;
    torso.rotation.y = pose.torsoYaw;
  }
  if (head) {
    head.rotation.x = pose.headPitch;
    head.rotation.y = pose.headYaw;
  }
  if (armL) {
    armL.rotation.x = pose.armLX;
    armL.rotation.z = pose.armLZ;
  }
  if (armR) {
    armR.rotation.x = pose.armRX;
    armR.rotation.z = pose.armRZ;
  }
  if (legL) legL.rotation.x = pose.legLX;
  if (legR) legR.rotation.x = pose.legRX;
  if (eyes) eyes.scale.y = pose.eyeScaleY;
  if (beacon) {
    beacon.position.y = 2.02 + pose.beaconBobY;
    beacon.rotation.y = pose.beaconSpinY;
  }
}

/**
 * Upgrades Robot Rodent Grunts & Mega Rat Bosses with metallic clearcoat cyber-armor polish,
 * glowing neon crimson/magenta visors, dorsal thruster packs, and pulsing power cores!
 */
export function enhanceEnemyModel(root: THREE.Group, kind: 'grunt' | 'boss'): void {
  if (root.userData.enemyOverhauled) return;
  root.userData.enemyOverhauled = true;

  const isBoss = kind === 'boss';
  const bump = getMechPanelBumpTexture();

  // Elevate toon armor meshes with subtle metallic bump sheen & crisp neon contrast
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && !obj.userData.isOutline) {
      const m = obj as THREE.Mesh;
      const oldMat = m.material as THREE.MeshToonMaterial;
      if (oldMat && oldMat.color) {
        const col = oldMat.color.clone();
        const isBrightEye = col.r > 0.78 && col.g < 0.35 && col.b < 0.45;
        if (isBrightEye) {
          m.material = new THREE.MeshBasicMaterial({
            color: new THREE.Color(isBoss ? 0xff2a6d : 0xff3b5c).multiplyScalar(1.45),
          });
        } else {
          m.material = new THREE.MeshPhysicalMaterial({
            color: col,
            map: oldMat.map ?? null,
            bumpMap: bump,
            bumpScale: isBoss ? 0.05 : 0.03,
            roughness: isBoss ? 0.28 : 0.36,
            metalness: isBoss ? 0.56 : 0.44,
            clearcoat: 0.55,
            clearcoatRoughness: 0.22,
          });
        }
      }
    }
  });

  // Add glowing chest energy reactor core + dorsal cyber jetpack thrusters!
  const torso = root.getObjectByName('Torso') ?? root;
  const scale = isBoss ? 2.5 : 1.0;

  const coreColor = isBoss ? 0xd946ef : 0xff3b6b;
  const coreRingMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.25,
    metalness: 0.78,
  });
  const coreGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(coreColor).multiplyScalar(1.42),
  });
  const jetGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x38e8ff).multiplyScalar(1.36),
  });

  // Glowing Cyber Chest Core (mounted cleanly on torso front)
  const coreHousing = new THREE.Mesh(
    new THREE.TorusGeometry(0.16 * scale, 0.032 * scale, 8, 16),
    coreRingMat
  );
  coreHousing.position.set(0, (isBoss ? 1.15 : 0.42) * (torso === root ? scale : 1), 0.28 * scale);
  const coreOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 * scale, 0), coreGlowMat);
  coreOrb.position.copy(coreHousing.position);
  torso.add(coreHousing, coreOrb);
  // Armored reactor cradle with opposing blades, taller on the boss.
  for(const side of [-1,1]){
    const vane=new THREE.Mesh(new THREE.ConeGeometry(.115*scale,(isBoss?.66:.45)*scale,4),coreRingMat);
    vane.position.copy(coreHousing.position);
    vane.position.x=side*.229*scale;vane.rotation.z=-side*.59;
    torso.add(vane);
    for(let i=0;i<3;i++){
      const slit=new THREE.Mesh(new THREE.BoxGeometry(.122*scale,.023*scale,.036*scale),coreGlowMat);
      slit.position.copy(vane.position);slit.position.z+=.092*scale;
      slit.position.y+=(i-1)*.051*scale;slit.rotation.z=side*.37;torso.add(slit);
    }
  }

  // Twin Cyber Thruster Pods on Back
  const packY = (isBoss ? 1.22 : 0.46) * (torso === root ? scale : 1);
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * scale, 0.105 * scale, 0.34 * scale, 10),
      coreRingMat
    );
    pod.position.set(side * 0.16 * scale, packY, -0.26 * scale);
    pod.rotation.x = 0.2;
    const nozzle = new THREE.Mesh(new THREE.SphereGeometry(0.072 * scale, 8, 6), jetGlowMat);
    nozzle.position.set(side * 0.16 * scale, packY - 0.17 * scale, -0.29 * scale);
    torso.add(pod, nozzle);
  }
}
