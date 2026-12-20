import { activeTeam } from './squad';
import { CAT_ORDER, CAT_SPECS } from './types';
import * as THREE from 'three';
import {
  buildSupernovaParticleSpec,
  buildSupernovaShockwavePlan,
} from './victoryDestructionLogic';

interface ShardParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  baseScale: number;
  growRate: number;
  stretchZ?: boolean;
  flutter?: boolean;
  drag?: number;
}

interface ExpandingRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  riseSpeed: number;
  spinSpeed?: number;
  forwardVel?: THREE.Vector3;
  easeOut?: boolean;
}

interface EnergyDome {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface LightPillar {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  spinSpeed: number;
}

interface SlashArc {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  yawSpeed: number;
}

interface StarburstFlash {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface CalloutPopup {
  sprite: THREE.Sprite;
  velY: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

function createStarburstGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const spikes = 10;
  for (let i = 0; i < spikes * 2; i++) {
    const ang = (i / (spikes * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? 1.05 : 0.32;
    const x = Math.cos(ang) * r;
    const y = Math.sin(ang) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

function createHelixGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const turns = 3.2;
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * Math.PI * 2 * turns;
    const r = 0.72 + Math.sin(t * Math.PI) * 0.38;
    pts.push(new THREE.Vector3(Math.cos(ang) * r, t * 6.5, Math.sin(ang) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 36, 0.11, 6, false);
}

function createCalloutTexture(word: string, fillHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext('2d')!;
  ctx.translate(256,128);
  ctx.rotate(-.105);
  ctx.transform(1,0,-.12,1,0,0);
  const burst=new Path2D();
  for(let i=0;i<36;i++){
    const a=i*Math.PI/18;
    const radius=i%2===0?1-.115*Math.sin(i*7)**2:.69;
    burst.lineTo(Math.cos(a)*239*radius,Math.sin(a)*107*radius);
  }
  burst.closePath();
  ctx.lineJoin='round';
  ctx.strokeStyle='#080f27';ctx.lineWidth=18;ctx.stroke(burst);
  ctx.fillStyle=fillHex;ctx.fill(burst);
  ctx.save();ctx.clip(burst);
  ctx.fillStyle='#170e4144';
  for(let y=-110;y<110;y+=12)for(let x=-240;x<240;x+=12){
    ctx.beginPath();ctx.arc(x+y%24/2,y,1+Math.abs(y)*.04,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
  ctx.font='124px Bangers,Impact,sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=21;
  ctx.strokeText(word,0,9,375);ctx.strokeText(word,0,0,375);
  const letters=ctx.createLinearGradient(0,-46,0,58);
  letters.addColorStop(0,'#fff');letters.addColorStop(.52,'#fff4cf');letters.addColorStop(1,'#ffb337');
  ctx.fillStyle=letters;ctx.fillText(word,0,0,375);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCrescent(){
  const n=48;
  const geo=new THREE.RingGeometry(1,2.35,n,1,-Math.PI*.48,Math.PI*.96);
  const pos=geo.getAttribute('position');
  for(let i=0;i<=n;i++){
    const r=2.35-1.17*Math.sin(Math.PI*i/n)**1.5;
    pos.setXY(i,pos.getX(i)*r,pos.getY(i)*r);
  }
  return geo;
}

export class VfxManager {
  private scene: THREE.Scene;
  private shards: ShardParticle[] = [];
  private rings: ExpandingRing[] = [];
  private domes: EnergyDome[] = [];
  private pillars: LightPillar[] = [];
  private slashes: SlashArc[] = [];
  private bursts: StarburstFlash[] = [];
  private callouts: CalloutPopup[] = [];
  private calloutTexCache = new Map<string, THREE.CanvasTexture>();

  private shardGeo = new THREE.OctahedronGeometry(0.24, 0);
  private diamondGeo = new THREE.OctahedronGeometry(0.20, 0);
  private sparkGeo = new THREE.OctahedronGeometry(1).scale(.061,.061,.51);
  private streakGeo = new THREE.OctahedronGeometry(1).scale(.074,.074,1.13);
  private trailGeo = new THREE.OctahedronGeometry(1).scale(.1,.054,.77);
  private puffGeo = new THREE.DodecahedronGeometry(0.32, 1);
  private domeGeo = new THREE.SphereGeometry(1.0, 24, 18);
  private ringGeo = new THREE.RingGeometry(0.66, 1.0, 32);
  private inkRingGeo = new THREE.RingGeometry(0.94, 1.06, 32);
  private torusGeo = new THREE.TorusGeometry(0.95, 0.085, 10, 32);
  private pillarGeo = new THREE.CylinderGeometry(0.55, 0.95, 7.2, 16, 1, true);
  private helixGeo = createHelixGeometry();
  private slashGeo = createCrescent();
  private starGeo = createStarburstGeometry();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.ringGeo.rotateX(-Math.PI / 2);
    this.inkRingGeo.rotateX(-Math.PI / 2);
    this.torusGeo.rotateX(Math.PI / 2);
    this.pillarGeo.translate(0, 3.6, 0);
    this.slashGeo.rotateX(-Math.PI / 2);
    this.diamondGeo.scale(1.2, 0.25, 1.2);
  }

  public spawnComicCallout(origin: THREE.Vector3, word: string, colorHex = '#ffd83b', scale = 1.0): void {
    // Cap concurrent callouts so multi-target attacks stay clean and readable
    while (this.callouts.length >= 3) {
      const oldest = this.callouts.shift()!;
      this.scene.remove(oldest.sprite);
      oldest.sprite.material.dispose();
    }
    const key = `${word}_${colorHex}`;
    let tex = this.calloutTexCache.get(key);
    if (!tex) {
      tex = createCalloutTexture(word, colorHex);
      this.calloutTexCache.set(key, tex);
    }
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    const sideSign = this.callouts.length % 2 === 0 ? 1 : -1;
    sprite.position.copy(origin).add(new THREE.Vector3(sideSign * 1.15 * scale, 1.05 * scale, 0.35));
    sprite.renderOrder = 10;
    const baseScale = 1.38 * scale;
    sprite.scale.set(baseScale * 1.4, baseScale * 0.7, 1);
    this.scene.add(sprite);
    this.callouts.push({ sprite, velY: 2.2 * scale, life: 0.44, maxLife: 0.44, baseScale });
  }

  public spawnMotionTrail(origin: THREE.Vector3, dir: THREE.Vector3, color: number, scale = 1.0): void {
    // Sleek dual-layered comic speed ribbon (colored outer streak + bright inner filament)
    const outerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(1.32),
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const m = new THREE.Mesh(this.trailGeo, outerMat);
    m.position.copy(origin);
    m.position.y += (0.36 + (Math.random() - 0.5) * 0.26) * scale;
    m.scale.set(scale * 0.95, scale * 0.85, scale * (1.05 + Math.random() * 0.55));
    const lookTarget = origin.clone().add(dir);
    lookTarget.y = m.position.y;
    m.lookAt(lookTarget);

    const coreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xfffbe0).multiplyScalar(1.45),
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const core = new THREE.Mesh(this.trailGeo, coreMat);
    core.scale.set(0.45, 0.55, 0.85);
    m.add(core);

    this.scene.add(m);
    this.shards.push({
      mesh: m,
      vel: dir.clone().multiplyScalar(-2.4),
      rotVel: new THREE.Vector3(0, 0, 0),
      life: 0.22,
      maxLife: 0.22,
      gravity: 0,
      baseScale: scale,
      growRate: 0,
      stretchZ: true,
    });
  }

  public spawnImpactBurst(origin: THREE.Vector3, color: number, count = 12, scale = 1.0): void {
    // 1. Punchy Comic Starburst Flash (ink backing + colored outer burst + white-hot core)
    const starInk = new THREE.Mesh(
      this.starGeo,
      new THREE.MeshBasicMaterial({
        color: 0x0b0f1d,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    starInk.position.copy(origin);
    starInk.rotation.set(Math.random() * 0.5, Math.random() * Math.PI, Math.random() * Math.PI);
    const sScale = 1.22 * scale;
    starInk.scale.setScalar(sScale * 1.18);
    this.scene.add(starInk);
    this.bursts.push({ mesh: starInk, life: 0.16, maxLife: 0.16, baseScale: sScale * 1.18 });

    const starOuter = new THREE.Mesh(
      this.starGeo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(1.36),
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    starOuter.position.copy(origin);
    starOuter.rotation.copy(starInk.rotation);
    starOuter.scale.setScalar(sScale);
    this.scene.add(starOuter);
    this.bursts.push({ mesh: starOuter, life: 0.19, maxLife: 0.19, baseScale: sScale });

    const starInner = new THREE.Mesh(
      this.starGeo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xffffff).multiplyScalar(1.52),
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    starInner.position.copy(origin);
    starInner.rotation.copy(starOuter.rotation);
    starInner.rotation.z += 0.35;
    starInner.scale.setScalar(sScale * 0.56);
    this.scene.add(starInner);
    this.bursts.push({ mesh: starInner, life: 0.14, maxLife: 0.14, baseScale: sScale * 0.56 });

    // 2. Directional Comic Hit Sparks + Shards
    const shardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.32) });
    const whiteMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff4b0).multiplyScalar(1.45) });

    for (let i = 0; i < count; i++) {
      const isStreak = i % 2 === 0;
      const m = new THREE.Mesh(isStreak ? this.sparkGeo : this.shardGeo, i % 3 === 0 ? whiteMat : shardMat);
      m.position.copy(origin);
      const s = scale * (0.78 + Math.random() * 0.65);
      m.scale.setScalar(s);
      this.scene.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = (6.0 + Math.random() * 11.5) * scale;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, (3.5 + Math.random() * 9.5) * scale, Math.sin(ang) * spd);
      if (isStreak) {
        m.lookAt(origin.clone().add(vel));
      }
      this.shards.push({
        mesh: m,
        vel,
        rotVel: isStreak ? new THREE.Vector3(0, 0, 0) : new THREE.Vector3(Math.random() * 14, Math.random() * 14, Math.random() * 14),
        life: 0.28 + Math.random() * 0.18,
        maxLife: 0.46,
        gravity: 24,
        baseScale: s,
        growRate: 0,
      });
    }

    // 3. Dual Crisp Comic Impact Shockwave Rings + Dark Ink Border Ring
    for (let r = 0; r < 2; r++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: r === 0 ? new THREE.Color(0xffffff).multiplyScalar(1.35) : new THREE.Color(color).multiplyScalar(1.25),
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.ringGeo, ringMat);
      ring.position.copy(origin);
      ring.position.y += 0.12 + r * 0.08;
      this.scene.add(ring);
      this.rings.push({
        mesh: ring,
        life: 0.24 + r * 0.07,
        maxLife: 0.31,
        startScale: (0.4 + r * 0.25) * scale,
        endScale: (2.9 + r * 0.95) * scale,
        riseSpeed: 0.4 + r * 0.6,
      });
    }

    const inkRing = new THREE.Mesh(
      this.inkRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x0b0f1d,
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    inkRing.position.copy(origin);
    inkRing.position.y += 0.10;
    this.scene.add(inkRing);
    this.rings.push({
      mesh: inkRing,
      life: 0.26,
      maxLife: 0.26,
      startScale: 0.42 * scale,
      endScale: 3.15 * scale,
      riseSpeed: 0.35,
    });
  }

  public spawnMorphBurst(origin: THREE.Vector3, color: number, isMech: boolean): void {
    const sc = isMech ? 1.55 : 1.12;
    // Translucent outer aura cylinder (subtle enough to keep character silhouette crystal clear!)
    const pMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(1.38),
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(this.pillarGeo, pMat);
    pillar.position.copy(origin);
    pillar.scale.set(sc * 1.18, sc * 0.94, sc * 1.18);
    this.scene.add(pillar);
    this.pillars.push({ mesh: pillar, life: 0.34, maxLife: 0.34, spinSpeed: 3.8 });

    // Double-helix energy ribbons spiraling upward around the silhouette
    for (let h = 0; h < 2; h++) {
      const hMat = new THREE.MeshBasicMaterial({
        color: h === 0 ? new THREE.Color(color).multiplyScalar(1.52) : new THREE.Color(0xfff5b8).multiplyScalar(1.55),
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const helix = new THREE.Mesh(this.helixGeo, hMat);
      helix.position.copy(origin);
      helix.rotation.y = h * Math.PI;
      helix.scale.set(sc * 1.08, sc * 0.92, sc * 1.08);
      this.scene.add(helix);
      this.pillars.push({ mesh: helix, life: 0.42, maxLife: 0.42, spinSpeed: 12.2 });
    }

    // Crisp ground-expanding energy rings + rising transformation halos
    for (let r = 0; r < 3; r++) {
      const rMat = new THREE.MeshBasicMaterial({
        color:
          r === 0
            ? new THREE.Color(color).multiplyScalar(1.48)
            : r === 1
              ? new THREE.Color(0xfff5b8).multiplyScalar(1.52)
              : new THREE.Color(0xffffff).multiplyScalar(1.42),
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.torusGeo, rMat);
      ring.position.copy(origin);
      ring.position.y += 0.18 + r * 0.55;
      this.scene.add(ring);
      this.rings.push({
        mesh: ring,
        life: 0.30 + r * 0.07,
        maxLife: 0.44,
        startScale: (0.72 + r * 0.12) * sc,
        endScale: (2.7 + r * 0.65) * sc,
        riseSpeed: 5.8 + r * 2.4,
      });
    }

    this.spawnImpactBurst(origin.clone().add(new THREE.Vector3(0, 1.0, 0)), color, isMech ? 18 : 14, sc * 0.96);
    if (isMech) {
      this.spawnComicCallout(origin.clone().add(new THREE.Vector3(0, 2.7, 0)), 'MECH ON!', '#52ebff', 1.15);
    }
  }

  public spawnDemorphBurst(origin: THREE.Vector3, color: number): void {
    // Crisp inward-popping comic sparkle rings + light energy shards
    for (let r = 0; r < 2; r++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: r === 0 ? new THREE.Color(0xffffff).multiplyScalar(1.42) : new THREE.Color(color).multiplyScalar(1.38),
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.torusGeo, rMat);
      ring.position.copy(origin);
      ring.position.y += 0.85 - r * 0.35;
      this.scene.add(ring);
      this.rings.push({
        mesh: ring,
        life: 0.28 + r * 0.06,
        maxLife: 0.34,
        startScale: 1.95 - r * 0.3,
        endScale: 0.35,
        riseSpeed: -1.8,
      });
    }
    this.spawnImpactBurst(origin.clone().add(new THREE.Vector3(0, 0.75, 0)), color, 10, 0.82);
  }

  public spawnHeroStepSpark(origin: THREE.Vector3, accentColor: number, isSprint = false): void {
    this.spawnPawStepPuff(origin, accentColor, isSprint);
    if (!isSprint) return;
    // Extra crisp comic energy spark streak off armored hero boots during full sprint
    const sparkMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentColor).lerp(new THREE.Color(0xffffff), 0.35).multiplyScalar(1.48),
      transparent: true,
      opacity: 0.92,
    });
    const m = new THREE.Mesh(this.sparkGeo, sparkMat);
    m.position.set(origin.x + (Math.random() - 0.5) * 0.4, origin.y + 0.14, origin.z + (Math.random() - 0.5) * 0.4);
    const vel = new THREE.Vector3((Math.random() - 0.5) * 3.8, 2.4 + Math.random() * 2.2, (Math.random() - 0.5) * 3.8);
    m.lookAt(m.position.clone().add(vel));
    m.scale.setScalar(0.55);
    this.scene.add(m);
    this.shards.push({
      mesh: m,
      vel,
      rotVel: new THREE.Vector3(0, 0, 0),
      life: 0.20,
      maxLife: 0.20,
      gravity: 12,
      baseScale: 0.55,
      growRate: 0,
    });
  }

  public spawnCombineBurst(origin: THREE.Vector3): void {
    const teamColors=CAT_ORDER.map(id=>CAT_SPECS[id].colorNum);
    // Wide outer shockwave rings framing the Giant Robot without washing out its armor
    teamColors.forEach((col, i) => {
      const rMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(col).multiplyScalar(1.36),
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.torusGeo, rMat);
      ring.position.copy(origin);
      ring.position.y += 0.3 + i * 0.9;
      this.scene.add(ring);
      this.rings.push({
        mesh: ring,
        life: 0.44,
        maxLife: 0.44,
        startScale: 3.1,
        endScale: 7.4 - i * 0.35,
        riseSpeed: 7.5,
      });
    });

    // Twin wide outer helices orbiting outside the Giant Robot's limbs
    for (let h = 0; h < 2; h++) {
      const hMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(h === 0 ? 0xffd83b : 0xff5a2a).multiplyScalar(1.48),
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      const helix = new THREE.Mesh(this.helixGeo, hMat);
      helix.position.copy(origin);
      helix.rotation.y = h * Math.PI;
      helix.scale.set(3.2, 1.85, 3.2);
      this.scene.add(helix);
      this.pillars.push({ mesh: helix, life: 0.48, maxLife: 0.48, spinSpeed: 9.5 });
    }

    // Subtle ground energy flare + overhead burst (keeps robot torso & head un-obscured)
    const pMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffd83b).multiplyScalar(1.35),
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(this.pillarGeo, pMat);
    pillar.position.copy(origin);
    pillar.scale.set(3.4, 2.0, 3.4);
    this.scene.add(pillar);
    this.pillars.push({ mesh: pillar, life: 0.36, maxLife: 0.36, spinSpeed: 2.5 });

    this.spawnImpactBurst(origin.clone().add(new THREE.Vector3(0, 0.4, 0)), 0xffd83b, 24, 2.1);
    this.spawnComicCallout(origin.clone().add(new THREE.Vector3(0, 8.8, 0)), 'UNITE!', '#ffd83b', 1.65);
  }

  public spawnHeroAttackVfx(origin: THREE.Vector3, yaw: number, catId: string, color: number): void {
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    if (activeTeam === 'dogs' && catId !== 'pink') {
      const edge=catId==='blue'?0x98faff:catId==='green'?0xff9657:0xffdf9a;
      this.spawnSlashArc(origin,yaw,color,1.36);
      this.spawnSlashArc(origin.clone().add(new THREE.Vector3(0,.19,0)),yaw+.32,edge,1.16);
      if(catId==='green')this.spawnImpactBurst(origin.clone().addScaledVector(fwd,1.2),edge,12,1.1);
      return;
    }
    if (catId === 'red') {
      // Blazing Lion Sword double diagonal crimson-gold cleave!
      this.spawnSlashArc(origin, yaw, 0xff4422, 1.32);
      this.spawnSlashArc(origin.clone().add(new THREE.Vector3(0, 0.22, 0)), yaw + 0.35, 0xffd83b, 1.15);
    } else if (catId === 'blue') {
      // Hydro Bo Staff crisp spinning cyan sweep + aqua pulse ring!
      this.spawnSlashArc(origin, yaw, 0x38e4ff, 1.38);
      this.spawnSlashArc(origin.clone().add(new THREE.Vector3(0, 0.12, 0)), yaw + Math.PI * 0.55, 0x1868e0, 1.18);
    } else if (catId === 'yellow') {
      // Twin Sabre Dagger-Claws rapid X-cross lightning slashes!
      this.spawnSlashArc(origin, yaw - 0.28, 0xffe438, 1.12);
      this.spawnSlashArc(origin.clone().add(new THREE.Vector3(0, 0.28, 0)), yaw + 0.28, 0xffffff, 1.02);
    } else if (catId === 'pink') {
      // Aero Energy Bow crisp rose-plasma release flare!
      const muzzle = origin.clone().add(new THREE.Vector3(0, 1.15, 0)).addScaledVector(fwd, 0.95);
      const rMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(1.52),
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.torusGeo, rMat);
      ring.position.copy(muzzle);
      ring.lookAt(muzzle.clone().add(fwd));
      this.scene.add(ring);
      this.rings.push({
        mesh: ring,
        life: 0.22,
        maxLife: 0.22,
        startScale: 0.35,
        endScale: 1.45,
        riseSpeed: 0,
        spinSpeed: 10,
      });
    } else if (catId === 'green') {
      // Giant Claw Gauntlets heavy emerald shockwave slam + dual claw arc!
      this.spawnSlashArc(origin, yaw, 0x2ecc64, 1.48);
      const slamPos = origin.clone().addScaledVector(fwd, 1.35);
      this.spawnImpactBurst(slamPos.clone().add(new THREE.Vector3(0, 0.55, 0)), 0x3cf078, 10, 0.95);
    } else {
      this.spawnSlashArc(origin, yaw, color, 1.15);
    }
  }

  public spawnSlashArc(origin: THREE.Vector3, yaw: number, color: number, scale = 1.0): void {
    // Ink-outlined outer crescent + vivid hero blade + white-gold inner edge
    const inkMat = new THREE.MeshBasicMaterial({
      color: 0x0b0f1d,
      transparent: true,
      opacity: 0.90,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.slashGeo, inkMat);
    mesh.position.copy(origin);
    mesh.position.y += 0.95 * scale;
    mesh.rotation.y = yaw;
    mesh.rotation.z = (Math.random() - 0.5) * 0.55;
    mesh.scale.setScalar(scale * 1.08);
    this.scene.add(mesh);

    const bladeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(1.42),
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const bladeMesh = new THREE.Mesh(this.slashGeo, bladeMat);
    bladeMesh.scale.setScalar(0.94);
    mesh.add(bladeMesh);

    const coreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xfff6cc).multiplyScalar(1.52),
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const coreMesh = new THREE.Mesh(this.slashGeo, coreMat);
    coreMesh.scale.setScalar(0.80);
    mesh.add(coreMesh);

    this.slashes.push({
      mesh,
      life: 0.19,
      maxLife: 0.19,
      yawSpeed: 9.8,
    });
  }

  /**
   * Spawns billowing comic-book dust clouds (used for giant mech footsteps, mech dashes, landings, and wall-runs).
   */
  public spawnDustPuff(origin: THREE.Vector3, color = 0xe8edf5, scale = 1.0, count = 1): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshToonMaterial({
        color,
        transparent: true,
        opacity: 0.85,
      });
      const m = new THREE.Mesh(this.puffGeo, mat);
      const offX = count > 1 ? (Math.random() - 0.5) * 1.4 * scale : 0;
      const offZ = count > 1 ? (Math.random() - 0.5) * 1.4 * scale : 0;
      m.position.set(origin.x + offX, origin.y + 0.18 * scale, origin.z + offZ);
      const s = scale * (0.72 + Math.random() * 0.45);
      m.scale.setScalar(s);
      this.scene.add(m);
      this.shards.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 3.4 * scale,
          (1.8 + Math.random() * 2.4) * Math.max(0.8, scale * 0.65),
          (Math.random() - 0.5) * 3.4 * scale
        ),
        rotVel: new THREE.Vector3(2.5, 3.2, 2.0),
        life: 0.36 + Math.random() * 0.14,
        maxLife: 0.50,
        gravity: -1.8,
        baseScale: s,
        growRate: 0.85,
      });
    }

    if (scale >= 1.5) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf4efe2,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.ringGeo, ringMat);
      ring.position.set(origin.x, origin.y + 0.08, origin.z);
      this.scene.add(ring);
      this.rings.push({
        mesh: ring,
        life: 0.30,
        maxLife: 0.30,
        startScale: 0.7 * scale,
        endScale: 2.3 * scale,
        riseSpeed: 0.15,
      });
    }
  }

  /**
   * Cute light paw-step dust puff + hero-colored sparkle glint for trotting/sprinting kitties!
   */
  public spawnPawStepPuff(origin: THREE.Vector3, accentColor: number, isSprint = false): void {
    const puffMat = new THREE.MeshToonMaterial({
      color: 0xf6f3ea,
      transparent: true,
      opacity: 0.72,
    });
    const puff = new THREE.Mesh(this.puffGeo, puffMat);
    puff.position.set(
      origin.x + (Math.random() - 0.5) * 0.28,
      origin.y + 0.08,
      origin.z + (Math.random() - 0.5) * 0.28
    );
    const s = isSprint ? 0.34 + Math.random() * 0.14 : 0.24 + Math.random() * 0.10;
    puff.scale.setScalar(s);
    this.scene.add(puff);
    this.shards.push({
      mesh: puff,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * 1.4,
        0.95 + Math.random() * 0.9,
        (Math.random() - 0.5) * 1.4
      ),
      rotVel: new THREE.Vector3(2.2, 2.8, 1.6),
      life: 0.28 + Math.random() * 0.10,
      maxLife: 0.38,
      gravity: -1.1,
      baseScale: s,
      growRate: 0.9,
    });

    // Subtle colored comic sparkle glint!
    if (isSprint || Math.random() < 0.45) {
      const spMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(accentColor).lerp(new THREE.Color(0xfffbe0), 0.42).multiplyScalar(1.38),
        transparent: true,
        opacity: 0.92,
      });
      const spark = new THREE.Mesh(this.shardGeo, spMat);
      spark.position.set(
        origin.x + (Math.random() - 0.5) * 0.36,
        origin.y + 0.14,
        origin.z + (Math.random() - 0.5) * 0.36
      );
      const ss = isSprint ? 0.28 : 0.20;
      spark.scale.setScalar(ss);
      this.scene.add(spark);
      this.shards.push({
        mesh: spark,
        vel: new THREE.Vector3((Math.random() - 0.5) * 2.2, 2.0 + Math.random() * 1.4, (Math.random() - 0.5) * 2.2),
        rotVel: new THREE.Vector3(8, 10, 8),
        life: 0.24,
        maxLife: 0.24,
        gravity: 6.5,
        baseScale: ss,
        growRate: 0,
      });
    }
  }

  /**
   * Emits fast-moving comic plasma rings & fiery sparks along the Giant Robot's Chest Laser Beam.
   */
  public spawnBeamPulseRing(origin: THREE.Vector3, forward: THREE.Vector3, color = 0xffe468): void {
    const rMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(1.48),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.torusGeo, rMat);
    ring.position.copy(origin);
    ring.lookAt(origin.clone().add(forward));
    this.scene.add(ring);
    this.rings.push({
      mesh: ring,
      life: 0.34,
      maxLife: 0.34,
      startScale: 1.30,
      endScale: 3.4,
      riseSpeed: 0,
      spinSpeed: 8.5,
      forwardVel: forward.clone().multiplyScalar(84),
    });

    // Scatter fast sparks along the beam path
    const sparkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff088).multiplyScalar(1.55) });
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(this.sparkGeo, sparkMat);
      const dist = 4 + Math.random() * 28;
      m.position.copy(origin).addScaledVector(forward, dist);
      m.position.x += (Math.random() - 0.5) * 1.6;
      m.position.y += (Math.random() - 0.5) * 1.6;
      m.position.z += (Math.random() - 0.5) * 1.6;
      const vel = new THREE.Vector3((Math.random() - 0.5) * 14, 2 + Math.random() * 10, (Math.random() - 0.5) * 14);
      m.lookAt(m.position.clone().add(vel));
      m.scale.setScalar(1.1);
      this.scene.add(m);
      this.shards.push({
        mesh: m,
        vel,
        rotVel: new THREE.Vector3(0, 0, 0),
        life: 0.22,
        maxLife: 0.22,
        gravity: 16,
        baseScale: 1.1,
        growRate: 0,
      });
    }
  }

  /**
   * Comic-book plasma thruster exhaust plumes, inner energy rings, & sparks trailing behind Animal Mech & Giant Robot thrusters.
   */
  public spawnThrusterExhaust(origin: THREE.Vector3, backDir: THREE.Vector3, color: number, scale = 1.0, isDash = false): void {
    const col = new THREE.Color(color).multiplyScalar(isDash ? 1.55 : 1.42);
    const hotCol = new THREE.Color(0xfff8d8).multiplyScalar(1.65);

    // Outer plasma puff
    const puffMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: isDash ? 0.86 : 0.76,
      depthWrite: false,
    });
    const puff = new THREE.Mesh(this.puffGeo, puffMat);
    puff.position.copy(origin);
    const s = (isDash ? 0.44 : 0.34) * scale * (0.85 + Math.random() * 0.35);
    puff.scale.setScalar(s);
    this.scene.add(puff);
    this.shards.push({
      mesh: puff,
      vel: backDir
        .clone()
        .multiplyScalar((isDash ? 11.0 : 7.5) + Math.random() * 4.5)
        .add(new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.7 + Math.random() * 1.1, (Math.random() - 0.5) * 1.4)),
      rotVel: new THREE.Vector3(5, 6, 4),
      life: 0.22 + Math.random() * 0.08,
      maxLife: 0.30,
      gravity: -2.0,
      baseScale: s,
      growRate: 0.95,
    });

    // Hot inner flame streak
    const streakMat = new THREE.MeshBasicMaterial({
      color: hotCol,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    });
    const streak = new THREE.Mesh(this.sparkGeo, streakMat);
    streak.position.copy(origin);
    const vel = backDir.clone().multiplyScalar((isDash ? 16.5 : 12.0) + Math.random() * 6.0);
    streak.lookAt(origin.clone().add(vel));
    streak.scale.set(0.90 * scale, 0.90 * scale, (isDash ? 1.65 : 1.15) * scale);
    this.scene.add(streak);
    this.shards.push({
      mesh: streak,
      vel,
      rotVel: new THREE.Vector3(0, 0, 0),
      life: 0.16,
      maxLife: 0.16,
      gravity: 0,
      baseScale: scale,
      growRate: 0,
      stretchZ: true,
    });

    // Crisp comic afterburner shock-ring on high-speed dash / flight!
    if (isDash && Math.random() < 0.55) {
      const rMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.torusGeo, rMat);
      ring.position.copy(origin);
      ring.lookAt(origin.clone().add(backDir));
      this.scene.add(ring);
      this.rings.push({
        mesh: ring,
        life: 0.20,
        maxLife: 0.20,
        startScale: 0.24 * scale,
        endScale: 0.85 * scale,
        riseSpeed: 0,
        spinSpeed: 8.0,
        forwardVel: backDir.clone().multiplyScalar(8.0),
      });
    }
  }

  /**
   * Signature weapon & muzzle VFX for each of the 5 Animal Mechs!
   */
  public spawnMechAttackVfx(origin: THREE.Vector3, yaw: number, catId: string, color: number): void {
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

    if (catId === 'red') {
      // Shoulder Magma Plasma Cannon blast flare + fiery shock ring!
      const muzzle = origin.clone().add(new THREE.Vector3(0, 2.25, 0)).addScaledVector(right, 0.55).addScaledVector(fwd, 1.35);
      this.spawnImpactBurst(muzzle, 0xff6b18, 12, 1.15);
      const rMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xffd83b).multiplyScalar(1.55),
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.torusGeo, rMat);
      ring.position.copy(muzzle);
      ring.lookAt(muzzle.clone().add(fwd));
      this.scene.add(ring);
      this.rings.push({
        mesh: ring,
        life: 0.24,
        maxLife: 0.24,
        startScale: 0.35,
        endScale: 1.85,
        riseSpeed: 0,
        spinSpeed: 10,
        forwardVel: fwd.clone().multiplyScalar(14),
      });
    } else if (catId === 'blue') {
      // Hydro-Plasma Twin Cannons spiral cyan shock rings!
      const muzzle = origin.clone().add(new THREE.Vector3(0, 1.95, 0)).addScaledVector(fwd, 1.45);
      for (let i = 0; i < 2; i++) {
        const rMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(i === 0 ? 0x26ecff : 0x1868e0).multiplyScalar(1.48),
          transparent: true,
          opacity: 0.90,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(this.torusGeo, rMat);
        ring.position.copy(muzzle).addScaledVector(fwd, i * 0.55);
        ring.lookAt(muzzle.clone().addScaledVector(fwd, 4));
        this.scene.add(ring);
        this.rings.push({
          mesh: ring,
          life: 0.26,
          maxLife: 0.26,
          startScale: 0.42 + i * 0.18,
          endScale: 1.95 + i * 0.35,
          riseSpeed: 0,
          spinSpeed: i === 0 ? 12 : -12,
          forwardVel: fwd.clone().multiplyScalar(18),
        });
      }
    } else if (catId === 'yellow') {
      // Yellow Sabre Mech blazing twin lightning X-slash + electric arc!
      this.spawnSlashArc(origin.clone().add(new THREE.Vector3(0, 0.45, 0)), yaw - 0.25, 0xffe438, 2.05);
      this.spawnSlashArc(origin.clone().add(new THREE.Vector3(0, 0.85, 0)), yaw + 0.25, 0xffffff, 1.85);
      const from = origin.clone().add(new THREE.Vector3(0, 1.4, 0));
      const to = from.clone().addScaledVector(fwd, 4.8);
      this.spawnLightningArc(from, to, 0xffe848, 0.14);
    } else if (catId === 'pink') {
      // Pink Aero Mech twin wing-pod micro-missile launch flares!
      for (const side of [-1, 1]) {
        const pod = origin.clone().add(new THREE.Vector3(0, 1.95, 0)).addScaledVector(right, side * 1.15).addScaledVector(fwd, 0.55);
        this.spawnImpactBurst(pod, 0xff62b8, 8, 0.85);
        this.spawnDustPuff(pod, 0xffe6f4, 0.75, 2);
      }
    } else if (catId === 'green') {
      // Green Earth Mech twin shoulder siege mortars + ground seismic slam!
      for (const side of [-1, 1]) {
        const muzzle = origin.clone().add(new THREE.Vector3(0, 2.45, 0)).addScaledVector(right, side * 0.65).addScaledVector(fwd, 1.05);
        this.spawnImpactBurst(muzzle, 0x3cf078, 10, 1.05);
      }
      this.spawnGiantStomp(origin.clone().addScaledVector(fwd, 1.5), 0.72);
    } else {
      this.spawnSlashArc(origin, yaw, color, 1.85);
    }
  }

  /**
   * Colorful plasma + smoke trail emitted behind Giant Robot missiles in flight!
   */
  public spawnMissileTrail(origin: THREE.Vector3, backDir: THREE.Vector3, color: number): void {
    const puffMat = new THREE.MeshToonMaterial({
      color: 0xf0f4fa,
      transparent: true,
      opacity: 0.76,
    });
    const puff = new THREE.Mesh(this.puffGeo, puffMat);
    puff.position.copy(origin);
    const s = 0.42 + Math.random() * 0.18;
    puff.scale.setScalar(s);
    this.scene.add(puff);
    this.shards.push({
      mesh: puff,
      vel: backDir.clone().multiplyScalar(4.0).add(new THREE.Vector3((Math.random() - 0.5) * 1.5, 0.8, (Math.random() - 0.5) * 1.5)),
      rotVel: new THREE.Vector3(3, 4, 2),
      life: 0.30,
      maxLife: 0.30,
      gravity: -1.2,
      baseScale: s,
      growRate: 1.1,
    });

    const glowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(1.48),
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
    });
    const spark = new THREE.Mesh(this.sparkGeo, glowMat);
    spark.position.copy(origin);
    spark.lookAt(origin.clone().add(backDir));
    spark.scale.set(0.75, 0.75, 1.25);
    this.scene.add(spark);
    this.shards.push({
      mesh: spark,
      vel: backDir.clone().multiplyScalar(9.0),
      rotVel: new THREE.Vector3(0, 0, 0),
      life: 0.15,
      maxLife: 0.15,
      gravity: 0,
      baseScale: 0.8,
      growRate: 0,
      stretchZ: true,
    });
  }

  /**
   * Dramatic 5-color energy break-apart shockwave when the Giant Robot splits back into 5 Animal Mechs!
   */
  public spawnBreakApartBurst(origin: THREE.Vector3): void {
    const teamColors=CAT_ORDER.map(id=>CAT_SPECS[id].colorNum);
    teamColors.forEach((col, i) => {
      const rMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(col).multiplyScalar(1.45),
        transparent: true,
        opacity: 0.84,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.torusGeo, rMat);
      ring.position.copy(origin);
      ring.position.y += 1.6 + i * 1.45;
      this.scene.add(ring);
      this.rings.push({
        mesh: ring,
        life: 0.42,
        maxLife: 0.42,
        startScale: 1.8,
        endScale: 8.6,
        riseSpeed: 1.8,
        spinSpeed: i % 2 === 0 ? 7.5 : -7.5,
      });
    });
    this.spawnImpactBurst(origin.clone().add(new THREE.Vector3(0, 5.2, 0)), 0x52ebff, 28, 2.5);
  }

  /**
   * Iconic comic/anime horizontal diamond lens-flare flash across the Giant Robot's visor or chest core!
   */
  public spawnVisorFlare(origin: THREE.Vector3, rightDir: THREE.Vector3, color = 0x52ebff, scale = 1.0): void {
    const dir = rightDir.clone().normalize();
    const outerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(1.68),
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const outer = new THREE.Mesh(this.sparkGeo, outerMat);
    outer.position.copy(origin);
    outer.lookAt(origin.clone().add(dir));
    outer.scale.set(1.65 * scale, 1.65 * scale, 9.5 * scale);
    this.scene.add(outer);
    this.bursts.push({ mesh: outer, life: 0.32, maxLife: 0.32, baseScale: 1.0 });

    const coreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffffff).multiplyScalar(2.0),
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
    });
    const core = new THREE.Mesh(this.sparkGeo, coreMat);
    core.position.copy(origin);
    core.lookAt(origin.clone().add(dir));
    core.scale.set(0.85 * scale, 0.85 * scale, 12.5 * scale);
    this.scene.add(core);
    this.bursts.push({ mesh: core, life: 0.24, maxLife: 0.24, baseScale: 1.0 });

    // Cross glint star at visor center
    const glint = new THREE.Mesh(
      this.starGeo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xffffff).multiplyScalar(1.85),
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    glint.position.copy(origin);
    glint.scale.setScalar(1.35 * scale);
    this.scene.add(glint);
    this.bursts.push({ mesh: glint, life: 0.26, maxLife: 0.26, baseScale: 1.35 * scale });
  }

  /**
   * Crisp mechanical lock-in flash, counter-rotating rings, & sparks when an Animal Mech snaps into the Giant Robot!
   */
  public spawnLockInFlash(origin: THREE.Vector3, color: number, scale = 1.0): void {
    this.spawnImpactBurst(origin, color, 14, 1.35 * scale);
    for (let i = 0; i < 2; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: i === 0 ? new THREE.Color(color).multiplyScalar(1.58) : new THREE.Color(0xfff5b8).multiplyScalar(1.65),
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.torusGeo, rMat);
      ring.position.copy(origin);
      ring.rotation.set(i === 0 ? Math.PI * 0.5 : 0.4, i * 0.7, 0);
      this.scene.add(ring);
      this.rings.push({
        mesh: ring,
        life: 0.30,
        maxLife: 0.30,
        startScale: 0.45 * scale,
        endScale: (3.2 + i * 0.8) * scale,
        riseSpeed: 0.2,
        spinSpeed: i === 0 ? 12 : -12,
      });
    }
  }

  /**
   * High-energy ejection jet streak + thruster ring for Animal Mechs rocketing outward during Decombine!
   */
  public spawnSeparationStreak(origin: THREE.Vector3, dir: THREE.Vector3, color: number, scale = 1.0): void {
    const fwd = dir.clone().normalize();
    this.spawnThrusterExhaust(origin, fwd.clone().negate(), color, 1.35 * scale, true);
    this.spawnMotionTrail(origin, fwd, color, 1.55 * scale);
  }

  /**
   * Seismic Giant Robot stomp: billowing comic dust clouds, dual ink-outlined shockwave rings, and ground pebbles.
   */
  public spawnGiantStomp(origin: THREE.Vector3, scale = 1.0): void {
    this.spawnDustPuff(origin, 0xede6d6, 2.0 * scale, Math.max(3, Math.round(4 * scale)));

    // Dual expanding ground shockwaves (golden energy inner + crisp dark comic ink outer)
    const energyRing = new THREE.Mesh(
      this.ringGeo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xffe066).multiplyScalar(1.38),
        transparent: true,
        opacity: 0.86,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    energyRing.position.set(origin.x, origin.y + 0.12, origin.z);
    this.scene.add(energyRing);
    this.rings.push({
      mesh: energyRing,
      life: 0.34,
      maxLife: 0.34,
      startScale: 0.85 * scale,
      endScale: 4.8 * scale,
      riseSpeed: 0.25,
    });

    const inkRing = new THREE.Mesh(
      this.inkRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x0b0f1d,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    inkRing.position.set(origin.x, origin.y + 0.09, origin.z);
    this.scene.add(inkRing);
    this.rings.push({
      mesh: inkRing,
      life: 0.36,
      maxLife: 0.36,
      startScale: 0.92 * scale,
      endScale: 5.2 * scale,
      riseSpeed: 0.18,
    });

    // Flying ground pebble shards
    const pebbleMat = new THREE.MeshToonMaterial({ color: 0x5c6378 });
    const pebbleCount = Math.min(10, Math.round(6 * scale));
    for (let i = 0; i < pebbleCount; i++) {
      const p = new THREE.Mesh(this.shardGeo, pebbleMat);
      const ang = (i / pebbleCount) * Math.PI * 2 + Math.random() * 0.4;
      p.position.set(origin.x + Math.cos(ang) * 0.9 * scale, origin.y + 0.2, origin.z + Math.sin(ang) * 0.9 * scale);
      const s = (0.65 + Math.random() * 0.55) * scale;
      p.scale.setScalar(s);
      this.scene.add(p);
      this.shards.push({
        mesh: p,
        vel: new THREE.Vector3(Math.cos(ang) * (5 + Math.random() * 6) * scale, (5 + Math.random() * 6) * scale, Math.sin(ang) * (5 + Math.random() * 6) * scale),
        rotVel: new THREE.Vector3(10, 12, 9),
        life: 0.42 + Math.random() * 0.14,
        maxLife: 0.56,
        gravity: 26,
        baseScale: s,
        growRate: 0,
      });
    }
  }

  /**
   * Punchy multi-layered comic melee swing trail for the Giant Robot's Titan Haymaker Punch!
   */
  public spawnGiantPunchTrail(origin: THREE.Vector3, yaw: number, scale = 1.0): void {
    this.spawnSlashArc(origin.clone().add(new THREE.Vector3(0, 3.6, 0)), yaw - 0.15, 0x3cf078, 3.6 * scale);
    this.spawnSlashArc(origin.clone().add(new THREE.Vector3(0, 4.1, 0)), yaw + 0.18, 0xffd83b, 3.1 * scale);

    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const sparkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff4a8).multiplyScalar(1.55) });
    for (let i = 0; i < 10; i++) {
      const frac = i / 9;
      const ang = (frac - 0.5) * 1.8;
      const pos = origin
        .clone()
        .add(new THREE.Vector3(0, 3.8 + (Math.random() - 0.5) * 1.4, 0))
        .addScaledVector(fwd, Math.cos(ang) * 5.2 * scale)
        .addScaledVector(right, Math.sin(ang) * 5.2 * scale);
      const m = new THREE.Mesh(this.sparkGeo, sparkMat);
      m.position.copy(pos);
      const vel = fwd.clone().multiplyScalar(16 + Math.random() * 10).addScaledVector(right, -Math.cos(ang) * 12);
      m.lookAt(pos.clone().add(vel));
      m.scale.setScalar(1.35 * scale);
      this.scene.add(m);
      this.shards.push({
        mesh: m,
        vel,
        rotVel: new THREE.Vector3(0, 0, 0),
        life: 0.24,
        maxLife: 0.24,
        gravity: 10,
        baseScale: 1.35 * scale,
        growRate: 0,
      });
    }
  }

  /**
   * Converging inward-imploding energy rings pulled into the Giant Robot's Lion Chest Core during Laser Charge-Up!
   */
  public spawnLaserChargeRing(origin: THREE.Vector3, forward: THREE.Vector3, color = 0xffd83b): void {
    const rMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(1.58),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.torusGeo, rMat);
    ring.position.copy(origin).addScaledVector(forward, 1.4);
    ring.lookAt(origin.clone().addScaledVector(forward, 6));
    this.scene.add(ring);
    this.rings.push({
      mesh: ring,
      life: 0.22,
      maxLife: 0.22,
      startScale: 3.4,
      endScale: 0.35,
      riseSpeed: 0,
      spinSpeed: -14.0,
      forwardVel: forward.clone().multiplyScalar(-6.5),
    });
  }

  public spawnPhysicsDebris(
    origin: THREE.Vector3,
    color: number,
    count = 14,
    scale = 1.0,
    spreadRadius = 1.2,
    impulseDir?: THREE.Vector3
  ): void {
    const baseCol = new THREE.Color(color);
    const darkCol = baseCol.clone().multiplyScalar(0.55);
    const slabGeo = new THREE.BoxGeometry(0.45, 0.32, 0.42);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshToonMaterial({
        color: i % 3 === 0 ? darkCol : baseCol,
      });
      const mesh = new THREE.Mesh(i % 2 === 0 ? slabGeo : this.shardGeo, mat);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * spreadRadius * 2,
        origin.y + Math.random() * spreadRadius + 0.35,
        origin.z + (Math.random() - 0.5) * spreadRadius * 2
      );
      const s = scale * (0.65 + Math.random() * 1.15);
      mesh.scale.set(s * (0.8 + Math.random() * 0.6), s * (0.6 + Math.random() * 0.7), s * (0.8 + Math.random() * 0.6));
      mesh.castShadow = true;
      this.scene.add(mesh);

      const ang = Math.random() * Math.PI * 2;
      const spd = (4.5 + Math.random() * 11.0) * Math.max(0.85, scale * 0.85);
      const vel = new THREE.Vector3(
        Math.cos(ang) * spd,
        (6.5 + Math.random() * 10.5) * Math.max(0.85, scale * 0.8),
        Math.sin(ang) * spd
      );
      if (impulseDir) {
        vel.addScaledVector(impulseDir, 7.5 + Math.random() * 6.5);
      }
      this.shards.push({
        mesh,
        vel,
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        life: 1.45 + Math.random() * 0.75,
        maxLife: 2.2,
        gravity: 28,
        baseScale: s,
        growRate: -0.01, // marks as bouncing physics debris
      });
    }
  }

  public spawnSmokePlume(origin: THREE.Vector3, count = 3, scale = 1.2, withFire = false): void {
    for (let i = 0; i < count; i++) {
      const isEmber = withFire && i === 0;
      const mat = new THREE.MeshToonMaterial({
        color: isEmber ? 0xff6b22 : i % 2 === 0 ? 0x2a2f3d : 0x454c5c,
        transparent: true,
        opacity: isEmber ? 0.9 : 0.72,
      });
      const m = new THREE.Mesh(this.puffGeo, mat);
      m.position.set(
        origin.x + (Math.random() - 0.5) * 1.8 * scale,
        origin.y + Math.random() * 0.8,
        origin.z + (Math.random() - 0.5) * 1.8 * scale
      );
      const s = scale * (0.75 + Math.random() * 0.55);
      m.scale.setScalar(s);
      this.scene.add(m);
      this.shards.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 1.6,
          (2.6 + Math.random() * 2.4) * Math.max(0.8, scale * 0.65),
          (Math.random() - 0.5) * 1.6
        ),
        rotVel: new THREE.Vector3(1.4, 1.8, 1.1),
        life: 0.65 + Math.random() * 0.35,
        maxLife: 1.0,
        gravity: -1.4,
        baseScale: s,
        growRate: 1.2,
      });
    }
  }

  public spawnWaterGeyser(origin: THREE.Vector3): void {
    const waterCol = 0x62e2ff;
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? waterCol : 0xdffbff,
        transparent: true,
        opacity: 0.85,
      });
      const m = new THREE.Mesh(this.puffGeo, mat);
      m.position.set(origin.x, origin.y + 0.35, origin.z);
      const s = 0.38 + Math.random() * 0.25;
      m.scale.setScalar(s);
      this.scene.add(m);
      this.shards.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4.2, 10.5 + Math.random() * 6.5, (Math.random() - 0.5) * 4.2),
        rotVel: new THREE.Vector3(4, 5, 4),
        life: 0.72 + Math.random() * 0.25,
        maxLife: 0.97,
        gravity: 22,
        baseScale: s,
        growRate: 0.5,
      });
    }
  }

  public spawnLightningArc(from: THREE.Vector3, to: THREE.Vector3, color = 0xffe44d, radius = 0.16): void {
    const pts: THREE.Vector3[] = [];
    const segs = 7;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new THREE.Vector3().lerpVectors(from, to, t);
      if (i > 0 && i < segs) {
        p.x += (Math.random() - 0.5) * 1.65;
        p.y += (Math.random() - 0.5) * 1.65;
        p.z += (Math.random() - 0.5) * 1.65;
      }
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 14, radius, 5, false);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(1.65),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    this.scene.add(mesh);
    this.pillars.push({ mesh, life: 0.16, maxLife: 0.16, spinSpeed: 0 });
  }

  private createFresnelDomeMaterial(innerHex: number, rimHex: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        uInnerColor: { value: new THREE.Color(innerHex) },
        uRimColor: { value: new THREE.Color(rimHex) },
        uProgress: { value: 0 },
      },
      vertexShader: `
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalV = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uInnerColor;
        uniform vec3 uRimColor;
        uniform float uProgress;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          float ndotv = clamp(abs(dot(normalize(vNormalV), normalize(vViewDir))), 0.0, 1.0);
          // Crisp rim-only shockwave bubble so the interior stays clear and colorful — zero whiteout glare!
          float fresnel = pow(1.0 - ndotv, 3.1);
          float bands = 0.5 + 0.5 * sin(vLocalPos.y * 16.0 - uProgress * 20.0);
          float fade = (1.0 - uProgress) * (1.0 - uProgress * 0.35);
          float alpha = (fresnel * 0.62 + bands * 0.14 * fresnel) * fade;
          vec3 col = mix(uInnerColor, uRimColor, clamp(fresnel * 1.1 + uProgress * 0.3, 0.0, 1.0));
          gl_FragColor = vec4(col * 0.95, clamp(alpha, 0.0, 0.64));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
  }

  public spawnShockwaveDome(
    origin: THREE.Vector3,
    innerHex: number,
    rimHex: number,
    startScale: number,
    endScale: number,
    duration: number
  ): void {
    const mat = this.createFresnelDomeMaterial(innerHex, rimHex);
    const mesh = new THREE.Mesh(this.domeGeo, mat);
    mesh.position.copy(origin);
    mesh.scale.setScalar(startScale);
    mesh.renderOrder = 6;
    this.scene.add(mesh);
    this.domes.push({
      mesh,
      mat,
      life: duration,
      maxLife: duration,
      startScale,
      endScale,
    });
  }

  /**
   * High-intensity meltdown surge during the Mega Zord Victory Finisher buildup:
   * oblique plasma shockwave ring, radial streak sparks, lightning arcs, and blazing starburst!
   */
  public spawnMeltdownSurge(origin: THREE.Vector3, accentColor: number, stage: number): void {
    const primary = stage % 2 === 0 ? 0xffd83b : accentColor;
    const secondary = stage % 3 === 0 ? 0x48f0ff : 0xff6229;

    // Oblique expanding plasma shockwave ring whipping around the overloading monster
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(primary).multiplyScalar(1.55),
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.torusGeo, ringMat);
    ring.position.copy(origin);
    ring.rotation.set(
      (stage % 2 === 0 ? 1 : -1) * (0.35 + (stage % 3) * 0.22),
      stage * 0.6,
      (stage % 3 === 1 ? -0.45 : 0.35)
    );
    this.scene.add(ring);
    this.rings.push({
      mesh: ring,
      life: 0.44,
      maxLife: 0.44,
      startScale: 1.0,
      endScale: 8.8 + stage * 0.65,
      riseSpeed: 0.8,
      spinSpeed: stage % 2 === 0 ? 11.0 : -11.0,
      easeOut: true,
    });

    // Radial blazing streak particles shooting outward
    const streakCount = 14;
    for (let i = 0; i < streakCount; i++) {
      const theta = (i / streakCount) * Math.PI * 2 + Math.random() * 0.35;
      const elev = (Math.random() - 0.35) * Math.PI * 0.75;
      const dir = new THREE.Vector3(
        Math.cos(theta) * Math.cos(elev),
        Math.sin(elev),
        Math.sin(theta) * Math.cos(elev)
      ).normalize();
      const sMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(i % 2 === 0 ? primary : secondary).multiplyScalar(1.6),
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const streak = new THREE.Mesh(this.streakGeo, sMat);
      streak.position.copy(origin).addScaledVector(dir, 0.8);
      streak.lookAt(origin.clone().addScaledVector(dir, 5.0));
      const sc = 0.85 + Math.random() * 0.75;
      streak.scale.setScalar(sc);
      this.scene.add(streak);
      this.shards.push({
        mesh: streak,
        vel: dir.multiplyScalar(16 + Math.random() * 14),
        rotVel: new THREE.Vector3(0, 0, 0),
        life: 0.32 + Math.random() * 0.16,
        maxLife: 0.48,
        gravity: 6,
        baseScale: sc,
        growRate: 0,
        stretchZ: true,
      });
    }

    // Mini inner Fresnel energy flare
    this.spawnShockwaveDome(origin, 0xffffff, primary, 0.8, 5.6 + stage * 0.35, 0.34);
  }

  /**
   * Prismatic twin-core finisher beam surge linking Mega Zord Chest Core to the overloading monster!
   */
  public spawnFinisherEnergyBeam(from: THREE.Vector3, to: THREE.Vector3, accentColor: number): void {
    const dir = to.clone().sub(from);
    const len = Math.max(1.5, dir.length());
    const mid = from.clone().add(to).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize()
    );

    // Outer plasma jacket
    const outerGeo = new THREE.CylinderGeometry(0.95, 1.45, len, 12, 1, true);
    const outerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentColor).multiplyScalar(1.45),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.position.copy(mid);
    outerMesh.quaternion.copy(quat);
    this.scene.add(outerMesh);
    this.pillars.push({ mesh: outerMesh, life: 0.16, maxLife: 0.16, spinSpeed: 10 });

    // Blazing white-gold inner core
    const innerGeo = new THREE.CylinderGeometry(0.36, 0.56, len, 10, 1, true);
    const innerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xfff6c2).multiplyScalar(1.7),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.position.copy(mid);
    innerMesh.quaternion.copy(quat);
    this.scene.add(innerMesh);
    this.pillars.push({ mesh: innerMesh, life: 0.14, maxLife: 0.14, spinSpeed: -14 });
  }

  /**
   * Colossal multi-layered Supernova Victory Destruction when a Giant Math or Word Monster
   * is defeated in the 10-HP Final Strength Lock:
   * - Dual expanding Fresnel plasma shockwave domes
   * - 7 multi-axis tilted & grounded shockwave rings
   * - Towering prismatic sky-beam + twin counter-rotating helices
   * - 44 blazing radial star-spark streaks + 38 prismatic shards + 36 fluttering victory star-confetti
   * - 8-way forked plasma lightning crown & volumetric fireball core
   */
  public spawnMonsterDestructionNova(
    origin: THREE.Vector3,
    accentColor: number,
    secondaryColor = 0xffd83b
  ): void {
    const corePos = origin.clone().add(new THREE.Vector3(0, 4.8, 0));
    const shockPlan = buildSupernovaShockwavePlan(accentColor, secondaryColor, 0x48f0ff);
    const pSpec = buildSupernovaParticleSpec(accentColor);

    // 1. Crisp Rim-Only Translucent Fresnel Plasma Shockwave Sphere (dazzling silhouette, zero whiteout!)
    this.spawnShockwaveDome(corePos, secondaryColor, accentColor, 1.6, 17.5, 0.72);

    // 2. Towering Sky-Beam Finisher Pillar + Twin Counter-Rotating Energy Helices
    const pillarCore = new THREE.Mesh(
      this.pillarGeo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xffe680).multiplyScalar(1.15),
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pillarCore.position.copy(origin);
    pillarCore.scale.set(2.4, 5.2, 2.4);
    this.scene.add(pillarCore);
    this.pillars.push({ mesh: pillarCore, life: 0.82, maxLife: 0.82, spinSpeed: 4.2 });

    const helixA = new THREE.Mesh(
      this.helixGeo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(accentColor).multiplyScalar(1.22),
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    helixA.position.copy(origin);
    helixA.scale.set(4.6, 4.5, 4.6);
    this.scene.add(helixA);
    this.pillars.push({ mesh: helixA, life: 1.02, maxLife: 1.02, spinSpeed: -10.5 });

    const helixB = new THREE.Mesh(
      this.helixGeo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0x3ce8ff).multiplyScalar(1.20),
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    helixB.position.copy(origin);
    helixB.rotation.y = Math.PI;
    helixB.scale.set(5.6, 4.0, 5.6);
    this.scene.add(helixB);
    this.pillars.push({ mesh: helixB, life: 0.96, maxLife: 0.96, spinSpeed: 9.2 });

    // 3. 7-Layer Multi-Axis Tilted & Grounded Shockwave Rings (vibrant, razor-sharp, non-blinding!)
    for (const r of shockPlan) {
      const isInk = r.geometryKind === 'ink';
      const geo =
        r.geometryKind === 'torus'
          ? this.torusGeo
          : r.geometryKind === 'ink'
            ? this.inkRingGeo
            : this.ringGeo;
      const ringHex = r.colorHex === 0xffffff ? 0xffe46b : r.colorHex;
      const mat = new THREE.MeshBasicMaterial({
        color: isInk ? ringHex : new THREE.Color(ringHex).multiplyScalar(1.18),
        transparent: true,
        opacity: isInk ? 0.88 : 0.84,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.position.set(origin.x, origin.y + r.heightOffset, origin.z);
      ring.rotation.set(r.tiltX, 0, r.tiltZ);
      this.scene.add(ring);
      this.rings.push({
        mesh: ring,
        life: r.duration,
        maxLife: r.duration,
        startScale: r.startScale,
        endScale: r.endScale,
        riseSpeed: r.riseSpeed,
        spinSpeed: r.spinSpeed,
        easeOut: true,
      });
    }

    // 4. Dazzling 3D Radial Star-Spark Streak Fountain (44 high-velocity prismatic light streaks!)
    for (let i = 0; i < pSpec.starSparkCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / pSpec.starSparkCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.abs(Math.cos(phi)) * 0.85 + 0.15,
        Math.sin(phi) * Math.sin(theta)
      ).normalize();
      const colHex = pSpec.paletteHex[i % pSpec.paletteHex.length];
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(colHex).multiplyScalar(1.22),
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
      });
      const streak = new THREE.Mesh(this.streakGeo, mat);
      streak.position.copy(corePos).addScaledVector(dir, 1.2);
      streak.lookAt(corePos.clone().addScaledVector(dir, 8.0));
      const sc = 1.2 + (i % 4) * 0.34;
      streak.scale.setScalar(sc);
      this.scene.add(streak);
      const speed = 22 + (i % 5) * 6.5 + Math.random() * 8;
      this.shards.push({
        mesh: streak,
        vel: dir.multiplyScalar(speed),
        rotVel: new THREE.Vector3(0, 0, 0),
        life: 0.64 + Math.random() * 0.36,
        maxLife: 1.0,
        gravity: 11,
        baseScale: sc,
        growRate: 0,
        stretchZ: true,
        drag: 1.4,
      });
    }

    // 5. Celebratory Victory Star-Diamond Confetti Shower (36 fluttering rainbow-gold sparkles!)
    for (let i = 0; i < pSpec.confettiSparkleCount; i++) {
      const ang = (i / pSpec.confettiSparkleCount) * Math.PI * 2 + Math.random() * 0.3;
      const colHex = pSpec.paletteHex[(i + 1) % pSpec.paletteHex.length];
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(colHex).multiplyScalar(1.48),
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const star = new THREE.Mesh(this.diamondGeo, mat);
      star.position.set(
        corePos.x + Math.cos(ang) * (1.5 + Math.random() * 2.4),
        corePos.y + Math.random() * 3.0,
        corePos.z + Math.sin(ang) * (1.5 + Math.random() * 2.4)
      );
      const sc = 1.45 + Math.random() * 1.15;
      star.scale.setScalar(sc);
      this.scene.add(star);
      const radialSpd = 8 + Math.random() * 14;
      this.shards.push({
        mesh: star,
        vel: new THREE.Vector3(
          Math.cos(ang) * radialSpd,
          14 + Math.random() * 14,
          Math.sin(ang) * radialSpd
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16
        ),
        life: 1.35 + Math.random() * 0.75,
        maxLife: 2.1,
        gravity: 10.5,
        baseScale: sc,
        growRate: 0,
        flutter: true,
        drag: 1.8,
      });
    }

    // 6. Giant Comic Starburst Core + Prismatic Bouncing Armor Shards
    this.spawnImpactBurst(corePos, secondaryColor, 26, 3.8);
    this.spawnImpactBurst(corePos.clone().add(new THREE.Vector3(0, 2.6, 0)), accentColor, 22, 3.2);
    this.spawnPhysicsDebris(corePos, accentColor, Math.round(pSpec.prismaticShardCount * 0.45), 1.9, 3.4);
    this.spawnPhysicsDebris(corePos, secondaryColor, Math.round(pSpec.prismaticShardCount * 0.30), 1.55, 2.8);
    this.spawnPhysicsDebris(corePos, 0x20283d, Math.round(pSpec.prismaticShardCount * 0.25), 1.6, 2.6);

    // 7. 8-Way Forked Plasma Lightning Crown & Billowing Fireball Plumes
    for (let s = 0; s < pSpec.lightningBoltCount; s++) {
      const ang = (s / pSpec.lightningBoltCount) * Math.PI * 2;
      if (s % 2 === 0) {
        const smokePt = corePos
          .clone()
          .add(new THREE.Vector3(Math.cos(ang) * 3.2, (s % 4 - 1.5) * 1.1, Math.sin(ang) * 3.2));
        this.spawnSmokePlume(smokePt, 4, 2.7, true);
      }
      const boltEnd = corePos
        .clone()
        .add(new THREE.Vector3(Math.cos(ang) * 14.0, 5.2 + (s % 3) * 1.8, Math.sin(ang) * 14.0));
      const boltCol = s % 3 === 0 ? 0x48f0ff : s % 2 === 0 ? accentColor : secondaryColor;
      this.spawnLightningArc(corePos, boltEnd, boltCol, 0.30);
    }
  }

  /**
   * Celebratory secondary skyward firework ring & golden stardust cascade during victory afterglow!
   */
  public spawnVictoryAfterglowBurst(origin: THREE.Vector3, accentColor: number): void {
    const burstPos = origin.clone().add(new THREE.Vector3(0, 7.6, 0));
    const palette = [0xffd83b, 0x48f0ff, accentColor, 0xe8252c, 0xff5ec4, 0x22e066];

    // Golden sky-halo expanding smoothly overhead
    const haloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffd83b).multiplyScalar(1.55),
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(this.torusGeo, haloMat);
    halo.position.copy(burstPos);
    halo.rotation.set(0.22, 0, -0.18);
    this.scene.add(halo);
    this.rings.push({
      mesh: halo,
      life: 0.85,
      maxLife: 0.85,
      startScale: 1.5,
      endScale: 18.5,
      riseSpeed: 2.2,
      spinSpeed: 6.5,
      easeOut: true,
    });

    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const elev = (Math.random() - 0.15) * 1.1;
      const dir = new THREE.Vector3(
        Math.cos(ang) * Math.cos(elev),
        Math.sin(elev) + 0.35,
        Math.sin(ang) * Math.cos(elev)
      ).normalize();
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(palette[i % palette.length]).multiplyScalar(1.55),
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const spark = new THREE.Mesh(this.diamondGeo, mat);
      spark.position.copy(burstPos);
      const sc = 1.65 + (i % 3) * 0.45;
      spark.scale.setScalar(sc);
      this.scene.add(spark);
      this.shards.push({
        mesh: spark,
        vel: dir.multiplyScalar(12 + Math.random() * 11),
        rotVel: new THREE.Vector3(10, 14, 9),
        life: 0.95 + Math.random() * 0.45,
        maxLife: 1.4,
        gravity: 9.5,
        baseScale: sc,
        growRate: 0,
        flutter: true,
        drag: 1.6,
      });
    }
  }

  /**
   * Fiery explosive overload detonation when losing the 10-HP Timed Event blasts
   * the Mega Zord apart into the 5 individual single zords!
   */
  public spawnZordBreakExplosion(origin: THREE.Vector3): void {
    const corePos = origin.clone().add(new THREE.Vector3(0, 5.4, 0));

    // Fiery orange/red + electric cyan overload rings
    const blastColors = [0xffffff, 0xff5a1f, 0xffd83b, 0x52ebff, 0x0b0f1d];
    blastColors.forEach((col, i) => {
      const mat = new THREE.MeshBasicMaterial({
        color: col === 0x0b0f1d ? col : new THREE.Color(col).multiplyScalar(1.5),
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(i < 3 ? this.torusGeo : this.ringGeo, mat);
      ring.position.copy(origin);
      ring.position.y += i < 3 ? 2.2 + i * 2.1 : 0.22;
      this.scene.add(ring);
      this.rings.push({
        mesh: ring,
        life: 0.56 + i * 0.08,
        maxLife: 0.56 + i * 0.08,
        startScale: 1.6 + i * 0.3,
        endScale: 13.5 + i * 1.9,
        riseSpeed: i < 3 ? 2.1 : 0.2,
        spinSpeed: i % 2 === 0 ? 7.0 : -7.0,
      });
    });

    // Fiery comic starburst + sparks + armor fragments + smoke plumes
    this.spawnImpactBurst(corePos, 0xff4b26, 30, 3.0);
    this.spawnImpactBurst(corePos.clone().add(new THREE.Vector3(0, -1.2, 0)), 0xffd83b, 22, 2.4);
    this.spawnPhysicsDebris(corePos, 0xff6b22, 14, 1.35, 2.2);
    this.spawnPhysicsDebris(corePos, 0x3b445e, 10, 1.15, 2.0);
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2;
      const p = corePos.clone().add(new THREE.Vector3(Math.cos(ang) * 2.5, (k % 2) * 1.4, Math.sin(ang) * 2.5));
      this.spawnSmokePlume(p, 3, 2.1, true);
      const boltEnd = corePos.clone().add(new THREE.Vector3(Math.cos(ang) * 9.5, 2.5, Math.sin(ang) * 9.5));
      this.spawnLightningArc(corePos, boltEnd, k % 2 === 0 ? 0xff7b29 : 0x52ebff, 0.24);
    }
  }

  public update(dt: number): void {
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.life -= dt;
      s.vel.y -= s.gravity * dt;
      if (s.drag) {
        const damp = Math.exp(-s.drag * dt);
        s.vel.x *= damp;
        s.vel.z *= damp;
        if (s.flutter) s.vel.y *= Math.exp(-s.drag * 0.45 * dt);
      }
      if (s.flutter) {
        s.mesh.position.x += Math.sin(s.life * 14 + i) * 1.8 * dt;
        s.mesh.position.z += Math.cos(s.life * 12 + i) * 1.8 * dt;
      }
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.growRate < 0 && s.mesh.position.y < 0.22) {
        s.mesh.position.y = 0.22;
        s.vel.y = Math.abs(s.vel.y) * 0.42;
        s.vel.x *= 0.74;
        s.vel.z *= 0.74;
        s.rotVel.multiplyScalar(0.75);
      }
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;
      const frac = Math.max(0.01, s.life / s.maxLife);
      const grow = s.growRate > 0 ? 1 + (1 - frac) * s.growRate : 1;
      if (s.stretchZ) {
        s.mesh.scale.set(s.baseScale * frac, s.baseScale * frac, s.baseScale * (1.35 - frac * 0.35));
      } else if (s.growRate < 0) {
        // Physics debris keeps full size until final 25% fade-out
        const shrink = frac < 0.25 ? frac / 0.25 : 1.0;
        s.mesh.scale.setScalar(s.baseScale * shrink);
      } else {
        s.mesh.scale.setScalar(s.baseScale * grow * (s.growRate > 0 ? Math.min(1, frac * 2.2) : frac));
      }
      const mMat = s.mesh.material as THREE.MeshToonMaterial;
      if (mMat.transparent) {
        mMat.opacity = Math.min(0.95, frac * 1.25);
      }
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        if (s.growRate !== 0 || s.stretchZ || s.flutter) (s.mesh.material as THREE.Material).dispose();
        this.shards.splice(i, 1);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const p = 1 - Math.max(0, r.life / r.maxLife);
      const easeP = r.easeOut ? 1 - Math.pow(1 - p, 3) : p;
      const sc = THREE.MathUtils.lerp(r.startScale, r.endScale, easeP);
      r.mesh.scale.setScalar(sc);
      r.mesh.position.y += r.riseSpeed * dt;
      if (r.spinSpeed) r.mesh.rotation.z += r.spinSpeed * dt;
      if (r.forwardVel) {
        r.mesh.position.addScaledVector(r.forwardVel, dt);
      }
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * (1 - p * 0.25) * 0.94;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
      }
    }

    for (let i = this.domes.length - 1; i >= 0; i--) {
      const d = this.domes[i];
      d.life -= dt;
      const p = 1 - Math.max(0, d.life / d.maxLife);
      const easeP = 1 - Math.pow(1 - p, 3);
      const sc = THREE.MathUtils.lerp(d.startScale, d.endScale, easeP);
      d.mesh.scale.setScalar(sc);
      d.mat.uniforms.uProgress.value = p;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        d.mat.dispose();
        this.domes.splice(i, 1);
      }
    }

    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const pl = this.pillars[i];
      pl.life -= dt;
      const p = 1 - Math.max(0, pl.life / pl.maxLife);
      pl.mesh.scale.x *= 1 - dt * 1.15;
      pl.mesh.scale.z *= 1 - dt * 1.15;
      pl.mesh.rotation.y += pl.spinSpeed * dt;
      (pl.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.72;
      if (pl.life <= 0) {
        this.scene.remove(pl.mesh);
        (pl.mesh.material as THREE.Material).dispose();
        this.pillars.splice(i, 1);
      }
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.life -= dt;
      sl.mesh.rotation.y += sl.yawSpeed * dt;
      const p = 1 - Math.max(0, sl.life / sl.maxLife);
      (sl.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.95;
      sl.mesh.children.forEach((c) => {
        const cm = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
        if (cm) cm.opacity = (1 - p) * 0.92;
      });
      if (sl.life <= 0) {
        this.scene.remove(sl.mesh);
        (sl.mesh.material as THREE.Material).dispose();
        sl.mesh.children.forEach((c) => {
          const cm = (c as THREE.Mesh).material as THREE.Material;
          if (cm) cm.dispose();
        });
        this.slashes.splice(i, 1);
      }
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      const p = 1 - Math.max(0, b.life / b.maxLife);
      b.mesh.scale.setScalar(b.baseScale * (1.0 + p * 0.95));
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.95;
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
      }
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      const p = 1 - Math.max(0, c.life / c.maxLife);
      c.sprite.position.y += c.velY * dt * (1 - p * 0.6);
      const pop = p < 0.25 ? THREE.MathUtils.lerp(0.4, 1.18, p / 0.25) : THREE.MathUtils.lerp(1.18, 0.95, (p - 0.25) / 0.75);
      c.sprite.scale.set(c.baseScale * 1.45 * pop, c.baseScale * 0.72 * pop, 1);
      c.sprite.material.opacity = p > 0.6 ? 1 - (p - 0.6) / 0.4 : 1;
      if (c.life <= 0) {
        this.scene.remove(c.sprite);
        c.sprite.material.dispose();
        this.callouts.splice(i, 1);
      }
    }
  }
}
