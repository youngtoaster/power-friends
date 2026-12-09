import type * as THREE from 'three';
import type { SyntheticPoseOptions } from './bodyControlLogic';

export type CatId = 'red' | 'blue' | 'yellow' | 'pink' | 'green';

export type FormMode = 'kitty' | 'hero' | 'mech';

export type PlayMode = 'solo' | 'split' | 'online';

export interface CatSpec {
  id: CatId;
  name: string;
  role: string;
  mechName: string;
  weaponName: string;
  colorHex: string;
  colorNum: number;
  accentHex: string;
  speedKitty: number;
  speedHero: number;
  speedMech: number;
  jumpPower: number;
  attackPower: number;
  canFlyInMech: boolean;
  mechSpecialDesc: string;
}

export const CAT_ORDER: CatId[] = ['red', 'blue', 'yellow', 'pink', 'green'];

export const CAT_SPECS: Record<CatId, CatSpec> = {
  red: {
    id: 'red',
    name: 'Red Cat',
    role: 'The Leader',
    mechName: 'Red Lion Mech',
    weaponName: 'Flaming Lion Sword',
    colorHex: '#e52521',
    colorNum: 0xe52521,
    accentHex: '#f6b91e',
    speedKitty: 11.5,
    speedHero: 15.0,
    speedMech: 24.0,
    jumpPower: 12.5,
    attackPower: 34,
    canFlyInMech: false,
    mechSpecialDesc: 'Shoulder Magma Cannon',
  },
  blue: {
    id: 'blue',
    name: 'Blue Cat',
    role: 'The Strategist',
    mechName: 'Blue Aqua Mech',
    weaponName: 'Hydro Bo Staff',
    colorHex: '#1868e0',
    colorNum: 0x1868e0,
    accentHex: '#d8ebff',
    speedKitty: 11.5,
    speedHero: 14.5,
    speedMech: 25.0,
    jumpPower: 13.0,
    attackPower: 28,
    canFlyInMech: false,
    mechSpecialDesc: 'Tail Hydro-Plasma Twin Cannons',
  },
  yellow: {
    id: 'yellow',
    name: 'Yellow Cat',
    role: 'The Speedster',
    mechName: 'Yellow Sabre Mech',
    weaponName: 'Twin Dagger-Claws',
    colorHex: '#f6b818',
    colorNum: 0xf6b818,
    accentHex: '#22242a',
    speedKitty: 14.0,
    speedHero: 19.0,
    speedMech: 31.0,
    jumpPower: 14.0,
    attackPower: 26,
    canFlyInMech: false,
    mechSpecialDesc: 'Twin Jet Boosters & Sabre Rush',
  },
  pink: {
    id: 'pink',
    name: 'Pink Cat',
    role: 'The Spy',
    mechName: 'Pink Aero Mech',
    weaponName: 'Aero Energy Bow',
    colorHex: '#f0649e',
    colorNum: 0xf0649e,
    accentHex: '#fff0f6',
    speedKitty: 12.5,
    speedHero: 16.0,
    speedMech: 27.0,
    jumpPower: 14.2,
    attackPower: 27,
    canFlyInMech: true,
    mechSpecialDesc: 'Stealth Flight & Micro-Missiles',
  },
  green: {
    id: 'green',
    name: 'Green Cat',
    role: 'The Heavy/Brawler',
    mechName: 'Green Earth Mech',
    weaponName: 'Giant Claw Gauntlets',
    colorHex: '#227438',
    colorNum: 0x227438,
    accentHex: '#d8a520',
    speedKitty: 10.5,
    speedHero: 13.0,
    speedMech: 22.0,
    jumpPower: 12.0,
    attackPower: 42,
    canFlyInMech: false,
    mechSpecialDesc: 'Armored Ram & Twin Mortars',
  },
};

export interface BuildingBox {
  id: number;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  origH: number;
  color: number;
  climbable: boolean;
  hp: number;
  maxHp: number;
  damageStage: 0 | 1 | 2 | 3; // 0 intact, 1 cracked, 2 heavy smoke/fire, 3 collapsed rubble
  destroyed: boolean;
}

export type PropKind =
  | 'tree'
  | 'bench'
  | 'lamp'
  | 'traffic_light'
  | 'cafe'
  | 'hydrant'
  | 'planter'
  | 'flowerbed'
  | 'fountain'
  | 'car_parked'
  | 'car_moving';

export interface DestructibleProp {
  id: number;
  kind: PropKind;
  pos: THREE.Vector3;
  radius: number;
  height: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  hitFlash: number;
  color: number;
  mesh: THREE.Object3D;
  shadow?: THREE.Object3D;
  extraMeshes?: THREE.Object3D[];
}

export type GiantSequenceState = 'none' | 'combining' | 'active' | 'breaking';

export interface CatAgent {
  id: CatId;
  form: FormMode;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  grounded: boolean;
  wallRunning: boolean;
  wallNormal: THREE.Vector3;
  hp: number;
  maxHp: number;
  attackTimer: number;
  attackCooldown: number;
  morphFlash: number;
  animTime: number;
  controlledBy: 'p1' | 'p2' | 'remote' | 'ai';
  aiTargetOffsetAngle: number;
}

export type EnemyKind = 'grunt' | 'boss' | 'math_boss' | 'word_boss';

export function isBossKind(kind: EnemyKind): boolean {
  return kind === 'boss' || kind === 'math_boss' || kind === 'word_boss';
}

export function isClashBossKind(kind: EnemyKind): kind is 'math_boss' | 'word_boss' {
  return kind === 'math_boss' || kind === 'word_boss';
}

export interface EnemyUnit {
  id: number;
  kind: EnemyKind;
  displayName?: string;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  attackCooldown: number;
  lockCooldown: number;
  clashAnimAction?: 'idle' | 'walk' | 'clash_lock' | 'hurt' | 'big_hit';
  clashAnimTimer?: number;
  animTime: number;
  alive: boolean;
}

export interface CitizenUnit {
  id: number;
  pos: THREE.Vector3;
  rescued: boolean;
  animPhase: number;
  color: number;
}

export interface Projectile {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: number;
  damage: number;
  radius: number;
  life: number;
  fromEnemy: boolean;
  fromBoss?: boolean;
  isMissile?: boolean;
}

export interface GameHandle {
  state: {
    screen: 'title' | 'playing' | 'gameover';
    mode: PlayMode;
    score: number;
    lives: number;
    rescued: number;
    totalCitizens: number;
    enemiesDefeated: number;
    giantActive: boolean;
    giantSequence: GiantSequenceState;
    giantHp: number;
    giantMaxHp: number;
    mechsReadyCount: number;
    destroyedBuildings: number;
    destroyedProps: number;
    activeClashBosses: Array<{
      kind: 'math_boss' | 'word_boss';
      x: number;
      z: number;
      hp: number;
    }>;
    nextGiantSpawnTimer: number;
    destroyingBoss: boolean;
    activeClash: {
      active: boolean;
      kind: 'math' | 'word' | null;
      bossName: string;
      timeRemaining: number;
      status: 'active' | 'won' | 'lost' | null;
      wrongCount: number;
      mathAnswer?: number;
      wordTarget?: string;
    };
    controllers: Array<{ slot: number; label: string; brand: string }>;
    player: {
      catId: CatId;
      form: FormMode;
      x: number;
      y: number;
      z: number;
      hp: number;
      wallRunning: boolean;
    };
    p2?: {
      catId: CatId;
      form: FormMode;
      x: number;
      y: number;
      z: number;
    };
    bodyControl: {
      enabled: boolean;
      running: boolean;
      status: string;
      tracking: boolean;
      walkSpeed: number;
      turnRate: number;
      activeGesture: string;
      gestureLabel: string;
      giantRig?: {
        leftArmDir: [number, number, number];
        leftForearmDir: [number, number, number];
        rightArmDir: [number, number, number];
        rightForearmDir: [number, number, number];
        leftLegDir: [number, number, number];
        rightLegDir: [number, number, number];
        headYaw: number;
        torsoRoll: number;
      };
    };
    onlineStatus: string;
    dayNight: {
      timeHours: number;
      timeLabel: string;
      phase: string;
      phaseLabel: string;
      mode: 'auto' | 'day' | 'sunset' | 'night' | 'dawn';
      nightMix: number;
      sunIntensity: number;
      hemiIntensity: number;
    };
  };
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startGame(mode?: PlayMode): void;
  morphToggle(playerSlot?: 1 | 2): void;
  switchCat(catId: CatId, playerSlot?: 1 | 2): boolean;
  toggleMech(playerSlot?: 1 | 2): void;
  deployAllMechs(): void;
  toggleGiantRobot(): void;
  fireGiantLaser(): void;
  teleportToNearestObjective(): void;
  teleportToBoss(kind: 'math_boss' | 'word_boss' | 'boss'): void;
  hitActiveClashBoss(damage: number): number | null;
  triggerClashLock(kind: 'math' | 'word'): boolean;
  answerMathClash(choice: number): void;
  pickWordTile(tileId: number): void;
  removeWordSlot(slotIndex: number): void;
  setBodyControlEnabled(enabled: boolean): void;
  setTimeOfDay(hours: number): void;
  setDayNightMode(mode: 'auto' | 'day' | 'sunset' | 'night' | 'dawn'): void;
  setCameraOrbit(yaw: number, pitch?: number): void;
  injectBodyPose(opts: SyntheticPoseOptions, dt?: number): void;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T | null>;
        set<T>(key: string, value: T): Promise<T>;
        onAutoSave(
          cb: (reason: string) => unknown,
          opts?: { intervalMs?: number; key?: string }
        ): () => void;
      };
      gamepad?: {
        setControls(controls: unknown): void;
      };
    };
  }
}
