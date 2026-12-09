import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';

import {
  CAT_ORDER,
  CAT_SPECS,
  CatAgent,
  CatId,
  CitizenUnit,
  EnemyUnit,
  FormMode,
  GiantSequenceState,
  PlayMode,
  Projectile,
  PropKind,
  isBossKind,
  isClashBossKind,
} from './types';
import { GameAudio } from './audio';
import { GamepadManager } from './gamepad';
import {
  loadBodyControlSetting,
  loadProgress,
  quitDesktopApp,
  saveBodyControlSetting,
  saveProgress,
  toggleAppFullscreen,
} from './platform';
import { buildTownWorld, DestructionFeedback, TownWorld } from './world';
import {
  animateCharacterModel,
  animateSittingKitty,
  createContactShadowMesh,
  loadAllModels,
  LoadedModels,
  resetKittyPose,
  setSharedSunDirection,
  updateSharedModelShaderTime,
} from './models';
import {
  DESTRUCTION_TOTAL_DURATION,
  evaluateDestructionTimeline,
} from './victoryDestructionLogic';
import {
  animateGiantMonster,
  createGiantMathMonster,
  createGiantWordMonster,
} from './giantMonsters';
import {
  CLASH_TRIGGER_HP,
  ClashActionResult,
  ClashBossKind,
  ClashQteState,
  answerMathClash,
  backspaceWordSlot,
  clearWordSlots,
  computeClashBossHit,
  createClashQteState,
  pickWordLetterByChar,
  pickWordTile,
  removeWordSlot,
  shouldTriggerClashOnContact,
  tickClashQte,
} from './clashQte';
import {
  GiantClashBossKind,
  createGiantSpawnerState,
  scheduleNextGiantSpawn,
  tickGiantSpawner,
} from './giantSpawner';
import { BodyControlCommand, buildSyntheticPose } from './bodyControlLogic';
import { BodyCameraTracker } from './bodyTracker';
import { MultiplayerLink } from './multiplayer';
import { TouchControls } from './touchControls';
import { GameUI } from './ui';
import { VfxManager } from './vfx';
import {
  animateOverhauledCitizen,
  createOverhauledCitizen,
  enhanceEnemyModel,
} from './npcOverhaul';
import {
  AMBIENT_STROLL_ROUTES,
  sampleAmbientCitizenRoute,
} from './npcOverhaulLogic';
import {
  DAY_NIGHT_PRESET_HOURS,
  advanceDayNight,
  createDayNightState,
  normalizeHours,
  sampleDayNight,
  type DayNightMode,
  type DayNightSample,
} from './dayNightCycle';

// Enable BVH accelerated raycasting
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

const SUN_OFFSET = new THREE.Vector3(44, 52, 18);

const ComicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uImpactPulse: { value: 0.0 },
    uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uImpactPulse;
    uniform vec2 uTexelSize;
    varying vec2 vUv;
    void main() {
      vec2 uv = vUv;
      vec2 centered = uv - 0.5;
      float dist = length(centered);

      // Subtle chromatic impact punch only during Giant Laser / Combine bursts
      vec2 offset = centered * uImpactPulse * 0.0022;
      float r = texture2D(tDiffuse, uv + offset).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, uv - offset).b;
      vec3 col = vec3(r, g, b);

      // Subtle crisp clarity pass (smooth, avoids harsh ringing on outlines)
      vec3 blur = (
        texture2D(tDiffuse, uv + vec2(uTexelSize.x, 0.0)).rgb +
        texture2D(tDiffuse, uv - vec2(uTexelSize.x, 0.0)).rgb +
        texture2D(tDiffuse, uv + vec2(0.0, uTexelSize.y)).rgb +
        texture2D(tDiffuse, uv - vec2(0.0, uTexelSize.y)).rgb
      ) * 0.25;
      col = clamp(col + (col - blur) * 0.14, 0.0, 1.25);

      // Balanced comfortable Pixar color harmony without highlight glare
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(lum), col, 1.12);
      vec3 coolShadow = vec3(0.94, 0.96, 1.04);
      vec3 warmHigh = vec3(0.99, 0.985, 0.96);
      col *= mix(coolShadow, warmHigh, smoothstep(0.20, 0.85, lum));
      col = clamp((col - 0.5) * 1.02 + 0.5, 0.0, 1.0);

      // Subtle atmospheric corner vignette
      float vig = 1.0 - smoothstep(0.60, 1.02, dist) * 0.14;
      col *= vig;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

class PowerFriendsGame {
  private canvas: HTMLCanvasElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera1!: THREE.PerspectiveCamera;
  private camera2!: THREE.PerspectiveCamera;
  private composer!: EffectComposer;
  private bloomPass!: UnrealBloomPass;
  private comicGradePass!: ShaderPass;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private bounceLight!: THREE.DirectionalLight;
  private streetLampLights: THREE.PointLight[] = [];
  private dayNightState = createDayNightState();
  private dayNightSample: DayNightSample = sampleDayNight(
    this.dayNightState.timeHours,
    this.dayNightState.mode
  );
  private currentKeyOffset = SUN_OFFSET.clone();
  private actionLight!: THREE.PointLight;
  private actionLightLife = 0;
  private projLight!: THREE.PointLight;
  private timer = new THREE.Timer();
  private elapsedTime = 0;

  private world!: TownWorld;
  private models!: LoadedModels;
  private vfx!: VfxManager;
  private audio = new GameAudio();
  private gamepads!: GamepadManager;
  private ui!: GameUI;
  private touch!: TouchControls;
  private net!: MultiplayerLink;
  private titlePerches = new Map<CatId, { anchor: THREE.Object3D; yaw: number; scale: number }>();
  private lookPointerId: number | null = null;
  private remoteCatId: CatId | null = null;
  private lastRemoteAttackSeq = -1;

  // Game State
  private screen: 'title' | 'playing' | 'gameover' = 'title';
  private victory = false;
  private mode: PlayMode = 'solo';
  private paused = false;
  private score = 0;
  private bestScore = 0;
  private lives = 5;
  private rescuedCount = 0;
  private enemiesDefeated = 0;

  private cats = new Map<CatId, CatAgent>();
  private catMeshes = new Map<CatId, { kitty: THREE.Group; hero: THREE.Group; mech: THREE.Group; wrap: THREE.Group }>();
  private catShadows = new Map<CatId, THREE.Mesh>();
  private p1Cat: CatId = 'red';
  private p2Cat: CatId = 'blue';

  // Giant Robot ("Feline Titan") + Cinematic Sequences + Co-op Gunner State
  private giantActive = false;
  private giantSequence: GiantSequenceState = 'none';
  private giantSeqTimer = 0;
  private giantSeqStageFlag = false;
  private giantSeqSubStage = 0;
  private giantSeqLightningAccum = 0;
  private giantSeqTrailAccum = 0;
  private giantSeqStartPos = new Map<CatId, THREE.Vector3>();
  private giantSeqEndPos = new Map<CatId, THREE.Vector3>();
  private giantGroup!: THREE.Group;
  private giantShadow!: THREE.Mesh;
  private giantShieldMesh!: THREE.Mesh;
  private giantPos = new THREE.Vector3(0, 0, 14);
  private giantVel = new THREE.Vector3();
  private giantYaw = Math.PI;
  private giantHp = 500;
  private giantMaxHp = 500;
  private giantAnimTime = 0;
  private giantStepPrevSin = 0;
  private giantPunchTimer = 0;
  private giantPunchCooldown = 0;
  private giantShieldTimer = 0;
  private giantShieldCooldown = 0;
  private giantMissileCooldown = 0;
  private gunnerYawOffset = 0;
  private gunnerPitch = 0;
  private reticleScreen = { x: 640, y: 360, visible: false };
  private mechStepPrevSin = new Map<CatId, number>();
  private catLandingSquash = new Map<CatId, number>();
  private catTurnRate = new Map<CatId, number>();
  private trailAccum = new Map<CatId, number>();
  private thrusterAccum = new Map<CatId, number>();
  private giantThrusterAccum = 0;
  private beamPulseAccum = 0;
  private laserBeamMesh!: THREE.Mesh;
  private laserHelixMesh!: THREE.Mesh;
  private laserHelixMesh2!: THREE.Mesh;
  private laserChargeOrb!: THREE.Mesh;
  private laserChargeTimer = 0;
  private laserTimer = 0;
  private laserCooldown = 0;
  private cameraShake = 0;

  // Entities
  private enemies: EnemyUnit[] = [];
  private enemyMeshes = new Map<number, THREE.Group>();
  private enemyShadows = new Map<number, THREE.Mesh>();
  private citizens: CitizenUnit[] = [];
  private citizenMeshes = new Map<number, THREE.Group>();
  private citizenShadows = new Map<number, THREE.Mesh>();
  private ambientCitizens: Array<{
    routeIdx: number;
    mesh: THREE.Group;
    shadow: THREE.Mesh;
    phase: number;
    t: number;
  }> = [];
  private projectiles: Projectile[] = [];
  private projMeshes: THREE.Mesh[] = [];

  // Cameras & Input
  private cam1Yaw = 0;
  private cam1Pitch = 0.28;
  private cam2Yaw = 0;
  private cam2Pitch = 0.28;
  private keys = new Set<string>();
  private dragLook = false;
  private lastPointer = { x: 0, y: 0 };
  private toastText = '';
  private toastTimer = 0;
  private attackSeq = 0;
  private remotePos = new THREE.Vector3();
  private remoteYaw = 0;
  private netSendAccum = 0;
  private simAccum = 0;
  private ready = false;
  private isSoftwareGl = false;
  private lastRenderW = 0;
  private lastRenderH = 0;
  private snapCameraNextFrame = false;

  // Mega Zord Strength Lock QTE State (Math Monster & Word Monster)
  private activeClash: ClashQteState | null = null;
  private clashBoss: EnemyUnit | null = null;
  private clashResolveTimer = 0;
  private clashSparkAccum = 0;
  private lastWordUsed = '';
  private giantSpawner = createGiantSpawnerState();
  private giantBreakExplosive = false;
  private destroyingBoss: {
    boss: EnemyUnit;
    timer: number;
    duration: number;
    burstAccum: number;
    beamAccum: number;
    stage: number;
    detonated: boolean;
    afterglowFired: boolean;
    basePos: THREE.Vector3;
    knockDir: THREE.Vector3;
  } | null = null;

  // Mega Zord Camera Body Control State
  private bodyTracker = new BodyCameraTracker();
  private bodyControlEnabled = loadBodyControlSetting();
  private lastBodyCommand: BodyControlCommand | null = null;
  private giantPunchSide: 'left' | 'right' = 'right';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  public async init(): Promise<void> {
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param) ?? '');
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });

    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.86;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x4ebeff);
    this.scene.fog = new THREE.Fog(0xbce3f8, 128, 325);

    // Controlled studio IBL reflections (0.38 keeps crisp metallic & glass speculars without whiteout glare)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.38;
    pmrem.dispose();

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera1 = new THREE.PerspectiveCamera(58, aspect, 0.2, 390);
    this.camera2 = new THREE.PerspectiveCamera(58, aspect * 0.5, 0.2, 390);

    // Comfortable animated-film dynamic Day-Night lighting rig: rich contrast, zero blinding glare
    setSharedSunDirection(SUN_OFFSET);
    this.hemiLight = new THREE.HemisphereLight(0x98d2f8, 0x384972, 0.54);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d0, 1.36);
    this.sunLight.position.set(SUN_OFFSET.x, SUN_OFFSET.y, SUN_OFFSET.z + 24);
    this.sunLight.target.position.set(0, 0, 24);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.bias = -0.00022;
    this.sunLight.shadow.normalBias = 0.022;
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 145;
    const d = 38;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x5ac8f5, 0.28);
    this.rimLight.position.set(-44, 26, -30);
    this.scene.add(this.rimLight);

    this.bounceLight = new THREE.DirectionalLight(0xf2b578, 0.12);
    this.bounceLight.position.set(-20, 9, 34);
    this.scene.add(this.bounceLight);

    // Streetlamp accent pools (soft in daytime, warm golden city pools at sunset & night!)
    const streetLampLightPositions: Array<[number, number, number]> = [
      [-12.2, 4.4, 29],
      [12.2, 4.4, 29],
      [-12.2, 4.4, 13],
      [12.2, 4.4, 13],
      [-26, 4.4, -4],
      [26, 4.4, -4],
    ];
    this.streetLampLights = [];
    for (const [lx, ly, lz] of streetLampLightPositions) {
      const pl = new THREE.PointLight(0xffcb68, 1.0, 17, 2);
      pl.position.set(lx, ly, lz);
      this.scene.add(pl);
      this.streetLampLights.push(pl);
    }

    // Hydrate saved Day-Night mode preference if present
    try {
      const savedMode = localStorage.getItem('pf_day_night_mode') as DayNightMode | null;
      if (savedMode && ['auto', 'day', 'sunset', 'night', 'dawn'].includes(savedMode)) {
        this.dayNightState.mode = savedMode;
        if (savedMode !== 'auto') {
          this.dayNightState.timeHours = DAY_NIGHT_PRESET_HOURS[savedMode];
        }
      }
    } catch {
      // Ignore storage access failures in sandboxed frames
    }

    this.actionLight = new THREE.PointLight(0xffd83b, 0, 18, 2);
    this.scene.add(this.actionLight);
    this.projLight = new THREE.PointLight(0x52ebff, 0, 12, 2);
    this.scene.add(this.projLight);

    // Post-processing: strictly high-threshold subtle bloom so sunlit surfaces NEVER bloom or blind!
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera1));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.10,
      0.22,
      1.85
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.comicGradePass = new ShaderPass(ComicGradeShader);
    this.comicGradePass.uniforms.uTexelSize.value.set(1 / window.innerWidth, 1 / Math.max(1, window.innerHeight));
    this.composer.addPass(this.comicGradePass);

    this.vfx = new VfxManager(this.scene);
    this.gamepads = new GamepadManager((msg) => {
      this.showToast(msg);
      this.syncUi();
    });

    // Load all 25 Blender GLB models (characters, mechs, enemies, citizens, town props)
    this.models = await loadAllModels();

    // Build Open-World Town using sculpted props & anisotropic textures
    const maxAniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    this.world = buildTownWorld(this.models, maxAniso);
    this.scene.add(this.world.group);
    this.applyDayNightVisuals();

    // Create 5 Cat Agents + Giant Defender + Feline Laser Beam
    this.setupSquadAndGiant();
    this.spawnCitizensAndEnemies();

    // Setup Multiplayer Link (Non-split-screen P2P Online Co-op)
    this.net = new MultiplayerLink(
      (payload) => {
        if (this.mode !== 'online') return;
        // If joining as guest and host is on our current cat, automatically yield to next free cat
        if (payload.catId === this.p1Cat && this.net.isGuest) {
          const nextFree = CAT_ORDER.find((c) => c !== payload.catId);
          if (nextFree) {
            this.switchCat(nextFree, 1);
          }
        }
        // Release previous cat controlled by remote friend if they switched cats
        if (this.remoteCatId && this.remoteCatId !== payload.catId) {
          const prevRemote = this.cats.get(this.remoteCatId);
          if (prevRemote && prevRemote.controlledBy === 'remote') {
            prevRemote.controlledBy = 'ai';
          }
        }
        this.remoteCatId = payload.catId;

        const remoteCat = this.cats.get(payload.catId);
        if (remoteCat && remoteCat.controlledBy !== 'p1') {
          remoteCat.controlledBy = 'remote';
          remoteCat.form = payload.form;
          this.remotePos.set(payload.x, payload.y, payload.z);
          this.remoteYaw = payload.yaw;
          if (remoteCat.pos.distanceTo(this.remotePos) > 16) {
            remoteCat.pos.copy(this.remotePos);
            remoteCat.yaw = this.remoteYaw;
          }
          if (this.lastRemoteAttackSeq !== -1 && payload.attackSeq !== this.lastRemoteAttackSeq) {
            remoteCat.attackTimer = 0.35;
            const spec = CAT_SPECS[payload.catId];
            if (remoteCat.form === 'hero') {
              this.vfx.spawnHeroAttackVfx(remoteCat.pos, remoteCat.yaw, payload.catId, spec.colorNum);
            } else if (remoteCat.form === 'mech') {
              this.vfx.spawnMechAttackVfx(remoteCat.pos, remoteCat.yaw, payload.catId, spec.colorNum);
            } else {
              this.vfx.spawnSlashArc(remoteCat.pos, remoteCat.yaw, spec.colorNum, 0.78);
            }
          }
          this.lastRemoteAttackSeq = payload.attackSeq;
        }
        if (payload.giantActive && this.giantSequence === 'none') {
          this.deployAllMechs();
          this.startCombineSequence(true);
        }
      },
      () => this.syncUi(),
      () => {
        if (this.remoteCatId) {
          const prev = this.cats.get(this.remoteCatId);
          if (prev && prev.controlledBy === 'remote') prev.controlledBy = 'ai';
          this.remoteCatId = null;
        }
        this.lastRemoteAttackSeq = -1;
        this.showToast('ONLINE FRIEND DISCONNECTED');
        this.syncUi();
      }
    );

    // Setup UI & Built-In Offline Touch Controls
    const uiRoot = document.getElementById('ui-root')!;
    this.ui = new GameUI(uiRoot, {
      onStart: (m) => this.startGame(m),
      onRestart: () => this.restartGame(),
      onReturnToMenu: () => this.returnToMainMenu(),
      onTogglePause: () => this.togglePause(),
      onCycleTouchMode: () => {
        this.touch.cycleMode();
        this.syncTouchGamepad();
        this.syncUi();
      },
      onToggleBodyControl: () => this.setBodyControlEnabled(!this.bodyControlEnabled),
      onSetDayNightMode: (mode) => this.setDayNightMode(mode),
      onRecalibrateBodyControl: () => {
        this.bodyTracker.recalibrate();
        this.showToast('BODY POSE RECALIBRATING — STAND FACING CAMERA!');
        this.syncUi();
      },
      onToggleFullscreen: () => toggleAppFullscreen(),
      onQuitApp: () => quitDesktopApp(),
      onSwitchCat: (id) => this.switchCat(id, 1),
      onMorph: () => this.morphToggle(1),
      onToggleMech: () => this.toggleMech(1),
      onToggleGiant: () => this.toggleGiantRobot(),
      onAttack: () => this.triggerAttack(1),
      onToggleMute: () => {
        this.audio.unlock();
        this.audio.toggleMute();
        this.syncUi();
      },
      onStartTabSync: () => this.net.startTabLink(),
      onCreateOffer: () => this.net.createHostOffer(),
      onAcceptOffer: (code) => this.net.acceptOfferCreateAnswer(code),
      onCompleteHost: (code) => this.net.completeHostConnection(code),
      onClashMathAnswer: (choice) => this.handleMathAnswer(choice),
      onClashWordTile: (tileId) => this.handleWordTilePick(tileId),
      onClashWordRemoveSlot: (slotIndex) => this.handleWordSlotRemove(slotIndex),
      onClashWordClear: () => this.handleWordClear(),
    });
    this.bodyTracker.attachPreviewCanvas(this.ui.getBodyPreviewCanvas());

    this.touch = new TouchControls(uiRoot, {
      onAttack: () => {
        this.audio.unlock();
        this.triggerAttack(1);
      },
      onMorph: () => {
        this.audio.unlock();
        this.morphToggle(1);
      },
      onMech: () => {
        this.audio.unlock();
        this.toggleMech(1);
      },
      onGiant: () => {
        this.audio.unlock();
        this.toggleGiantRobot();
      },
    });

    // Hydrate saved progress asynchronously
    loadProgress().then((prog) => {
      this.bestScore = prog.bestScore;
      this.syncUi();
    });

    this.bindEvents();
    this.ready = true;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      this.startGame('solo');
    } else {
      this.syncUi();
    }

    // Paint the initial frame synchronously at the current viewport dimensions so the canvas is never blank on first paint
    this.syncRendererSize();
    this.loop(performance.now());
    this.exposeWindowGame();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        window.setTimeout(cb, 80);
      }
    };
    window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.loop(performance.now()));
    } else {
      requestAnimationFrame((t) => this.loop(t));
    }
  }

  private setupSquadAndGiant(): void {
    const startOffsets: Record<CatId, [number, number]> = {
      red: [0, 24.0],
      blue: [-2.25, 25.0],
      yellow: [2.25, 25.0],
      pink: [-4.15, 26.2],
      green: [4.15, 26.2],
    };

    for (const id of CAT_ORDER) {
      const [sx, sz] = startOffsets[id];
      const agent: CatAgent = {
        id,
        form: 'kitty',
        pos: new THREE.Vector3(sx, 0.28, sz),
        vel: new THREE.Vector3(),
        yaw: Math.PI,
        grounded: true,
        wallRunning: false,
        wallNormal: new THREE.Vector3(),
        hp: 120,
        maxHp: 120,
        attackTimer: 0,
        attackCooldown: 0,
        morphFlash: 0,
        animTime: Math.random() * 5,
        controlledBy: id === this.p1Cat ? 'p1' : 'ai',
        aiTargetOffsetAngle: (CAT_ORDER.indexOf(id) / 5) * Math.PI * 2,
      };
      this.cats.set(id, agent);

      const wrap = new THREE.Group();
      const kitty = this.models.kitties[id].clone();
      const hero = this.models.heroes[id].clone();
      const mech = this.models.mechs[id].clone();
      hero.visible = false;
      mech.visible = false;
      wrap.add(kitty, hero, mech);
      wrap.position.copy(agent.pos);
      this.scene.add(wrap);
      this.catMeshes.set(id, { kitty, hero, mech, wrap });

      const catShadow = createContactShadowMesh(1, 1);
      catShadow.position.set(sx, 0.305, sz);
      catShadow.scale.setScalar(0.62);
      this.scene.add(catShadow);
      this.catShadows.set(id, catShadow);
    }

    // Giant Robot ("Feline Titan")
    this.giantGroup = this.models.giant.clone();
    this.giantGroup.visible = false;
    this.scene.add(this.giantGroup);

    // P2 Gunner Energy Aegis Shield Dome on Giant Robot
    this.giantShieldMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(5.6, 1),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0x52ebff).multiplyScalar(1.35),
        transparent: true,
        opacity: 0.28,
        wireframe: false,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const shieldWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(5.68, 1),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xffd83b).multiplyScalar(1.45),
        wireframe: true,
        transparent: true,
        opacity: 0.72,
      })
    );
    this.giantShieldMesh.add(shieldWire);
    this.giantShieldMesh.position.set(0, 5.2, 0);
    this.giantShieldMesh.visible = false;
    this.giantGroup.add(this.giantShieldMesh);

    this.giantShadow = createContactShadowMesh(4.4, 4.4);
    this.giantShadow.visible = false;
    this.scene.add(this.giantShadow);

    this.setupTitlePerches();

    // Massive Feline Laser Beam from Lion Chest! (HDR white-hot core + plasma sheath + ink shock collar)
    const beamGeo = new THREE.CylinderGeometry(1.75, 0.85, 68, 18, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, 34.0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xff8418).multiplyScalar(1.45),
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.laserBeamMesh = new THREE.Mesh(beamGeo, beamMat);
    this.laserBeamMesh.renderOrder = 2;

    const auraGeo = new THREE.CylinderGeometry(2.65, 1.25, 68, 18, 1, true);
    auraGeo.rotateX(Math.PI / 2);
    auraGeo.translate(0, 0, 34.0);
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xff3b0f,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const auraMesh = new THREE.Mesh(auraGeo, auraMat);
    auraMesh.renderOrder = 3;
    this.laserBeamMesh.add(auraMesh);

    const coreGeo = new THREE.CylinderGeometry(0.72, 0.38, 68, 14, 1, true);
    coreGeo.rotateX(Math.PI / 2);
    coreGeo.translate(0, 0, 34.0);
    const coreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xfffde6).multiplyScalar(2.1),
      side: THREE.DoubleSide,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.renderOrder = 1;
    this.laserBeamMesh.add(coreMesh);

    const muzzleFlare = new THREE.Mesh(
      new THREE.SphereGeometry(1.45, 16, 12),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xffe875).multiplyScalar(1.65),
        transparent: true,
        opacity: 0.92,
      })
    );
    this.laserBeamMesh.add(muzzleFlare);

    const shockCollar = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.14, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x0b0f1d })
    );
    shockCollar.position.z = 0.6;
    this.laserBeamMesh.add(shockCollar);

    // Spinning helical plasma ribbon wrapping the laser beam!
    const helixPts: THREE.Vector3[] = [];
    const helixSteps = 72;
    for (let i = 0; i <= helixSteps; i++) {
      const t = i / helixSteps;
      const ang = t * Math.PI * 2 * 7.5;
      const rad = 1.05 + t * 1.15;
      helixPts.push(new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad, t * 68));
    }
    const helixGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), 64, 0.16, 6, false);
    const helixMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xffef78).multiplyScalar(1.55),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.laserHelixMesh = new THREE.Mesh(helixGeo, helixMat);
    this.laserBeamMesh.add(this.laserHelixMesh);

    const helixMat2 = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xff5228).multiplyScalar(1.48),
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.laserHelixMesh2 = new THREE.Mesh(helixGeo, helixMat2);
    this.laserHelixMesh2.rotation.z = Math.PI;
    this.laserHelixMesh2.scale.set(1.18, 1.18, 1);
    this.laserBeamMesh.add(this.laserHelixMesh2);

    this.laserBeamMesh.position.set(0, 7.75, 2.05);
    this.laserBeamMesh.visible = false;
    this.giantGroup.add(this.laserBeamMesh);

    // Glowing Lion-mouth charge-up sphere for dramatic pre-fire surge!
    this.laserChargeOrb = new THREE.Mesh(
      new THREE.SphereGeometry(1.25, 16, 12),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xfff4a0).multiplyScalar(1.90),
        transparent: true,
        opacity: 0.96,
      })
    );
    const chargeShell = new THREE.Mesh(
      new THREE.SphereGeometry(1.85, 14, 10),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xff7218).multiplyScalar(1.48),
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
      })
    );
    this.laserChargeOrb.add(chargeShell);
    this.laserChargeOrb.position.set(0, 7.75, 2.10);
    this.laserChargeOrb.visible = false;
    this.giantGroup.add(this.laserChargeOrb);
  }

  private triggerActionFlash(pos: THREE.Vector3, colorHex: number, intensity = 38, duration = 0.28): void {
    this.actionLight.color.setHex(colorHex);
    this.actionLight.position.set(pos.x, pos.y + 2.6, pos.z);
    this.actionLight.intensity = Math.min(4.0, intensity * 0.08);
    this.actionLightLife = duration;
  }

  private spawnCitizensAndEnemies(): void {
    // Clear existing
    for (const m of this.enemyMeshes.values()) this.scene.remove(m);
    for (const m of this.enemyShadows.values()) this.scene.remove(m);
    for (const m of this.citizenMeshes.values()) this.scene.remove(m);
    for (const m of this.citizenShadows.values()) this.scene.remove(m);
    for (const ac of this.ambientCitizens) {
      this.scene.remove(ac.mesh);
      this.scene.remove(ac.shadow);
    }
    this.enemyMeshes.clear();
    this.enemyShadows.clear();
    this.citizenMeshes.clear();
    this.citizenShadows.clear();
    this.ambientCitizens = [];
    this.enemies = [];
    this.citizens = [];

    // 10 Overhauled Expressive Rescuable Citizens around town (streets, park, rooftops)
    const citCoords: [number, number, number][] = [
      [-6, 0.24, 6],
      [8, 0.24, -6],
      [-15, 0.24, -22],
      [15, 0.24, -22],
      [-28, 0, 16],
      [28, 0, 16],
      [-40, 10, 36],   // On rooftop!
      [40, 11, 36],    // On rooftop!
      [0, 0, 48],
      [0, 24, -64],    // On tallest north rooftop!
    ];
    const citColors = [0x34b4eb, 0xff7755, 0x55d877, 0xf6c324, 0xc77dff];
    citCoords.forEach(([x, y, z], idx) => {
      const unit: CitizenUnit = {
        id: idx + 1,
        pos: new THREE.Vector3(x, y, z),
        rescued: false,
        animPhase: idx * 1.1,
        color: citColors[idx % citColors.length],
      };
      this.citizens.push(unit);
      const mesh = createOverhauledCitizen(idx, { showRescueBeacon: true });
      mesh.position.copy(unit.pos);
      this.scene.add(mesh);
      this.citizenMeshes.set(unit.id, mesh);

      const cShadow = createContactShadowMesh(0.76, 0.76);
      cShadow.position.set(x, y + 0.025, z);
      this.scene.add(cShadow);
      this.citizenShadows.set(unit.id, cShadow);
    });

    // 12 Lively Ambient Strolling Townsfolk along Central Park paths, Hero Plaza & Midtown shopfronts
    AMBIENT_STROLL_ROUTES.forEach((route, ri) => {
      const mesh = createOverhauledCitizen(route.archetypeIdx, { showRescueBeacon: false });
      const initT = ri * 1.7;
      const pose = sampleAmbientCitizenRoute(ri, initT);
      mesh.position.set(pose.x, pose.y, pose.z);
      mesh.rotation.y = pose.yaw;
      this.scene.add(mesh);

      const aShadow = createContactShadowMesh(0.72, 0.72);
      aShadow.position.set(pose.x, pose.y + 0.02, pose.z);
      this.scene.add(aShadow);
      this.ambientCitizens.push({
        routeIdx: ri,
        mesh,
        shadow: aShadow,
        phase: ri * 0.9,
        t: initT,
      });
    });

    // 12 Overhauled Cyber-Armor Robot Rodent Grunts + 2 Mega Rat Bosses
    const gruntCoords: [number, number, number][] = [
      [-4, 0.24, 2],
      [6, 0.24, 0],
      [-12, 0.24, -14],
      [12, 0.24, -14],
      [-26, 0, 24],
      [26, 0, 24],
      [-40, 10, 38],
      [40, 11, 38],
      [-22, 0, -45],
      [22, 0, -45],
      [-50, 0, 10],
      [50, 0, 10],
    ];
    let eid = 1;
    for (const [x, y, z] of gruntCoords) {
      const unit: EnemyUnit = {
        id: eid++,
        kind: 'grunt',
        pos: new THREE.Vector3(x, y, z),
        vel: new THREE.Vector3(),
        yaw: 0,
        hp: 75,
        maxHp: 75,
        hitFlash: 0,
        attackCooldown: 1.0 + Math.random(),
        lockCooldown: 0,
        animTime: Math.random() * 4,
        alive: true,
      };
      this.enemies.push(unit);
      const mesh = this.models.ratGrunt.clone();
      enhanceEnemyModel(mesh, 'grunt');
      mesh.position.copy(unit.pos);
      this.scene.add(mesh);
      this.enemyMeshes.set(unit.id, mesh);

      const eShadow = createContactShadowMesh(0.88, 0.88);
      eShadow.position.set(x, y + 0.025, z);
      this.scene.add(eShadow);
      this.enemyShadows.set(unit.id, eShadow);
    }

    // Overhauled Cyber-Armor Mega Rat Bosses!
    const bossCoords: [number, number, number][] = [
      [14, 0, -56],
      [0, 0, 82],
    ];
    for (const [x, y, z] of bossCoords) {
      const boss: EnemyUnit = {
        id: eid++,
        kind: 'boss',
        displayName: 'MEGA RAT BOSS',
        pos: new THREE.Vector3(x, y, z),
        vel: new THREE.Vector3(),
        yaw: 0,
        hp: 420,
        maxHp: 420,
        hitFlash: 0,
        attackCooldown: 1.2,
        lockCooldown: 0,
        animTime: 0,
        alive: true,
      };
      this.enemies.push(boss);
      const mesh = this.models.ratBoss.clone();
      enhanceEnemyModel(mesh, 'boss');
      mesh.position.copy(boss.pos);
      this.scene.add(mesh);
      this.enemyMeshes.set(boss.id, mesh);

      const bShadow = createContactShadowMesh(2.65, 2.65);
      bShadow.position.set(x, y + 0.025, z);
      this.scene.add(bShadow);
      this.enemyShadows.set(boss.id, bShadow);
    }

    // Pre-build GIANT MATH MONSTER & GIANT WORD MONSTER inactive; they spawn randomly one at a time!
    const mathBoss: EnemyUnit = {
      id: eid++,
      kind: 'math_boss',
      displayName: 'GIANT MATH MONSTER',
      pos: new THREE.Vector3(-16, 0, -24),
      vel: new THREE.Vector3(),
      yaw: 0.35,
      hp: 600,
      maxHp: 600,
      hitFlash: 0,
      attackCooldown: 1.4,
      lockCooldown: 0,
      clashAnimAction: 'idle',
      clashAnimTimer: 0,
      animTime: 0,
      alive: false,
    };
    this.enemies.push(mathBoss);
    const mathMesh = createGiantMathMonster();
    mathMesh.position.copy(mathBoss.pos);
    mathMesh.rotation.y = mathBoss.yaw;
    mathMesh.visible = false;
    this.scene.add(mathMesh);
    this.enemyMeshes.set(mathBoss.id, mathMesh);
    const mathShadow = createContactShadowMesh(3.4, 3.4);
    mathShadow.position.set(mathBoss.pos.x, 0.03, mathBoss.pos.z);
    mathShadow.visible = false;
    this.scene.add(mathShadow);
    this.enemyShadows.set(mathBoss.id, mathShadow);

    const wordBoss: EnemyUnit = {
      id: eid++,
      kind: 'word_boss',
      displayName: 'GIANT WORD MONSTER',
      pos: new THREE.Vector3(16, 0, -24),
      vel: new THREE.Vector3(),
      yaw: -0.35,
      hp: 600,
      maxHp: 600,
      hitFlash: 0,
      attackCooldown: 1.4,
      lockCooldown: 0,
      clashAnimAction: 'idle',
      clashAnimTimer: 0,
      animTime: 1.2,
      alive: false,
    };
    this.enemies.push(wordBoss);
    const wordMesh = createGiantWordMonster();
    wordMesh.position.copy(wordBoss.pos);
    wordMesh.rotation.y = wordBoss.yaw;
    wordMesh.visible = false;
    this.scene.add(wordMesh);
    this.enemyMeshes.set(wordBoss.id, wordMesh);
    const wordShadow = createContactShadowMesh(3.4, 3.4);
    wordShadow.position.set(wordBoss.pos.x, 0.03, wordBoss.pos.z);
    wordShadow.visible = false;
    this.scene.add(wordShadow);
    this.enemyShadows.set(wordBoss.id, wordShadow);

    this.giantSpawner = createGiantSpawnerState();
  }

  private spawnGiantClashBoss(
    kind: GiantClashBossKind,
    x: number,
    z: number,
    yaw: number,
    locationLabel?: string
  ): EnemyUnit | null {
    // Hard invariant: Math Monster and Word Monster NEVER appear together
    for (const other of this.enemies) {
      if (isClashBossKind(other.kind) && other.kind !== kind && other.alive) {
        other.alive = false;
        const om = this.enemyMeshes.get(other.id);
        if (om) om.visible = false;
        const os = this.enemyShadows.get(other.id);
        if (os) os.visible = false;
      }
    }

    const boss = this.enemies.find((e) => e.kind === kind);
    if (!boss) return null;

    const floorY = this.world.getFloorHeightAt(x, z, 0);
    boss.pos.set(x, floorY, z);
    this.world.resolveHorizontalCollision(boss.pos, 3.2, 10.5, true);
    boss.pos.y = this.world.getFloorHeightAt(boss.pos.x, boss.pos.z, 0);
    boss.vel.set(0, 0, 0);
    boss.yaw = yaw;
    boss.hp = boss.maxHp;
    boss.hitFlash = 0;
    boss.attackCooldown = 1.6;
    boss.lockCooldown = 0;
    boss.clashAnimAction = 'idle';
    boss.clashAnimTimer = 0;
    boss.alive = true;

    const mesh = this.enemyMeshes.get(boss.id);
    if (mesh) {
      mesh.position.copy(boss.pos);
      mesh.rotation.y = boss.yaw;
      mesh.visible = true;
    }
    const shadow = this.enemyShadows.get(boss.id);
    if (shadow) {
      shadow.position.set(boss.pos.x, boss.pos.y + 0.03, boss.pos.z);
      shadow.visible = true;
    }

    const accentColor = kind === 'math_boss' ? 0xa8ff3e : 0xff9f1c;
    const accentHex = kind === 'math_boss' ? '#a8ff3e' : '#ff9f1c';
    const burstCenter = boss.pos.clone().add(new THREE.Vector3(0, 4.5, 0));
    this.audio.play('mech_summon', 0.92);
    this.vfx.spawnImpactBurst(burstCenter, accentColor, 32, 2.4);
    this.vfx.spawnGiantStomp(boss.pos, 1.75);
    this.vfx.spawnComicCallout(
      boss.pos.clone().add(new THREE.Vector3(0, 10.6, 0)),
      kind === 'math_boss' ? 'MATH MONSTER!' : 'WORD MONSTER!',
      accentHex,
      1.65
    );
    this.triggerActionFlash(burstCenter, accentColor, 40, 0.32);
    this.cameraShake = Math.max(this.cameraShake, 0.5);
    const where = locationLabel ? ` NEAR ${locationLabel}` : '';
    this.showToast(`${boss.displayName} APPEARED${where}! UNITE MEGA ZORD [G]!`);
    return boss;
  }

  private setupTitlePerches(): void {
    const head = this.giantGroup.getObjectByName('Head') ?? this.giantGroup;
    const armL = this.giantGroup.getObjectByName('ArmL') ?? this.giantGroup;
    const armR = this.giantGroup.getObjectByName('ArmR') ?? this.giantGroup;

    const addPerch = (catId: CatId, parent: THREE.Object3D, x: number, y: number, z: number, yaw: number, scale: number) => {
      const anchor = new THREE.Object3D();
      anchor.position.set(x, y, z);
      parent.add(anchor);
      this.titlePerches.set(catId, { anchor, yaw, scale });
    };

    // Red sits proudly atop the Giant Robot's head between the helmet ears
    addPerch('red', head, 0, 1.43, -0.02, 0, 1.44);
    // Pink & Blue sit side-by-side on the left shoulder pauldron
    addPerch('pink', armL, -0.76, 1.43, 0.08, 0.25, 1.34);
    addPerch('blue', armL, 0.06, 1.43, 0.16, 0.10, 1.34);
    // Yellow sits perched atop the right shoulder missile pod, Green on the inner right shoulder pauldron top
    addPerch('yellow', armR, 0.46, 2.28, -0.04, -0.22, 1.34);
    addPerch('green', armR, -0.34, 1.58, 0.28, -0.10, 1.34);
  }

  public startGame(mode: PlayMode = 'solo'): void {
    this.audio.unlock();
    this.audio.play('ui');
    this.mode = mode;
    this.screen = 'playing';
    this.victory = false;
    this.paused = false;
    this.p1Cat = 'red';
    this.p2Cat = 'blue';
    this.giantActive = false;
    this.giantSequence = 'none';
    this.giantBreakExplosive = false;
    this.destroyingBoss = null;
    this.giantGroup.visible = false;
    this.giantShadow.visible = false;

    // Ensure Giant Math & Word Monsters start hidden and spawn randomly one at a time
    for (const e of this.enemies) {
      if (isClashBossKind(e.kind)) {
        e.alive = false;
        const m = this.enemyMeshes.get(e.id);
        if (m) m.visible = false;
        const s = this.enemyShadows.get(e.id);
        if (s) s.visible = false;
      }
    }
    this.giantSpawner = createGiantSpawnerState();

    const startOffsets: Record<CatId, [number, number]> = {
      red: [0, 24.0],
      blue: [-2.25, 25.0],
      yellow: [2.25, 25.0],
      pink: [-4.15, 26.2],
      green: [4.15, 26.2],
    };

    for (const id of CAT_ORDER) {
      const c = this.cats.get(id)!;
      const [sx, sz] = startOffsets[id];
      c.controlledBy = id === this.p1Cat ? 'p1' : mode === 'split' && id === this.p2Cat ? 'p2' : 'ai';
      c.hp = c.maxHp;
      c.form = 'kitty';
      c.pos.set(sx, 0.28, sz);
      c.vel.set(0, 0, 0);
      c.yaw = Math.PI;
      c.wallRunning = false;

      const entry = this.catMeshes.get(id)!;
      resetKittyPose(entry.kitty);
      entry.wrap.visible = true;
      entry.wrap.position.copy(c.pos);
      entry.wrap.rotation.set(0, c.yaw, 0);
      entry.wrap.scale.setScalar(1.0);
      entry.kitty.visible = true;
      entry.hero.visible = false;
      entry.mech.visible = false;

      const cs = this.catShadows.get(id);
      if (cs) {
        cs.visible = true;
        cs.position.set(sx, 0.305, sz);
        cs.scale.setScalar(0.62);
      }
    }
    this.cam1Yaw = 0;
    this.cam1Pitch = 0.28;
    this.cam2Yaw = 0;
    this.cam2Pitch = 0.28;
    if (mode === 'online') {
      this.net.startTabLink();
    }
    this.showToast(mode === 'split' ? '2-PLAYER SPLIT-SCREEN' : 'POWER FRIENDS, GO!');
    this.syncTouchGamepad();
    this.syncUi();
    // Snap follow camera immediately so the title diorama never lingers for a frame
    const p1Start = this.cats.get(this.p1Cat)!;
    this.positionFollowCamera(this.camera1, p1Start.pos, this.cam1Yaw, this.cam1Pitch, 7.0, 1.4);
    if (!this.isSoftwareGl) this.renderFrame();
  }

  private resetWorldAndEntities(): void {
    this.score = 0;
    this.lives = 5;
    this.rescuedCount = 0;
    this.enemiesDefeated = 0;
    this.giantActive = false;
    this.giantSequence = 'none';
    this.giantSeqTimer = 0;
    this.giantGroup.visible = false;
    this.giantShadow.visible = false;
    this.giantShieldMesh.visible = false;
    this.laserBeamMesh.visible = false;
    this.laserChargeOrb.visible = false;
    this.laserChargeTimer = 0;
    this.laserTimer = 0;
    this.laserCooldown = 0;
    this.giantPunchTimer = 0;
    this.giantPunchCooldown = 0;
    this.giantShieldTimer = 0;
    this.giantShieldCooldown = 0;
    this.giantMissileCooldown = 0;
    this.gunnerYawOffset = 0;
    this.gunnerPitch = 0;
    this.reticleScreen.visible = false;
    this.actionLight.intensity = 0;
    this.actionLightLife = 0;
    this.projLight.intensity = 0;
    this.toastText = '';
    this.toastTimer = 0;
    this.cameraShake = 0;
    this.cam1Yaw = 0;
    this.cam1Pitch = 0.28;
    this.cam2Yaw = 0;
    this.cam2Pitch = 0.28;
    this.remoteCatId = null;
    this.lastRemoteAttackSeq = -1;
    this.activeClash = null;
    this.clashBoss = null;
    this.clashResolveTimer = 0;
    this.giantBreakExplosive = false;
    this.destroyingBoss = null;

    for (const pm of this.projMeshes) {
      this.scene.remove(pm);
    }
    this.projMeshes = [];
    this.projectiles = [];

    this.world.resetDestruction();
    for (const ring of this.world.rings) {
      ring.collected = false;
      ring.mesh.visible = true;
    }
    this.spawnCitizensAndEnemies();
  }

  private restartGame(): void {
    this.paused = false;
    this.resetWorldAndEntities();
    this.startGame(this.mode);
  }

  private setBodyControlEnabled(enabled: boolean): void {
    this.bodyControlEnabled = enabled;
    saveBodyControlSetting(enabled);
    this.syncBodyCameraLifecycle();
    if (this.screen === 'playing') {
      this.showToast(
        enabled
          ? this.giantActive
            ? 'MEGA ZORD BODY CAMERA CONTROL ON!'
            : 'BODY CAMERA CONTROL READY — UNITE MEGA ZORD WITH [G]!'
          : 'MEGA ZORD BODY CAMERA CONTROL OFF'
      );
    }
    this.syncUi();
  }

  private syncBodyCameraLifecycle(): void {
    const shouldRun =
      this.bodyControlEnabled &&
      this.screen === 'playing' &&
      (this.giantActive || this.giantSequence === 'combining');
    if (shouldRun) {
      if (!this.bodyTracker.isRunning()) {
        void this.bodyTracker.start();
      }
    } else if (this.bodyTracker.isRunning()) {
      this.bodyTracker.stop();
      this.lastBodyCommand = null;
    }
  }

  private returnToMainMenu(): void {
    this.net.closeRtc();
    this.paused = false;
    this.victory = false;
    this.resetWorldAndEntities();
    this.screen = 'title';
    this.syncBodyCameraLifecycle();
    this.syncTouchGamepad();
    this.syncUi();
  }

  private togglePause(): void {
    if (this.screen !== 'playing') return;
    this.paused = !this.paused;
    this.keys.clear();
    this.lookPointerId = null;
    this.dragLook = false;
    this.syncTouchGamepad();
    this.syncUi();
  }

  private getMechsReadyCount(): number {
    let count = 0;
    for (const c of this.cats.values()) {
      if (c.form === 'mech') count++;
    }
    return count;
  }

  private getDestructionFeedback(): DestructionFeedback {
    return {
      onPropHit: (pos: THREE.Vector3, color: number, kind: PropKind, destroyed: boolean, impulseDir?: THREE.Vector3) => {
        if (destroyed) {
          this.score += kind === 'car_parked' || kind === 'car_moving' || kind === 'fountain' ? 75 : 30;
          this.audio.play('explosion', 0.55);
          this.cameraShake = Math.max(this.cameraShake, kind.startsWith('car') ? 0.55 : 0.32);
          this.vfx.spawnPhysicsDebris(pos, color, kind.startsWith('car') ? 14 : 9, kind.startsWith('car') ? 1.15 : 0.8, 1.1, impulseDir);
          if (kind === 'hydrant' || kind === 'fountain') {
            this.vfx.spawnWaterGeyser(pos);
            this.vfx.spawnComicCallout(pos.clone().add(new THREE.Vector3(0, 2.2, 0)), 'SPLASH!', '#52ebff', 1.0);
          } else if (kind.startsWith('car')) {
            this.vfx.spawnImpactBurst(pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xff6622, 16, 1.45);
            this.vfx.spawnSmokePlume(pos, 4, 1.4, true);
            this.vfx.spawnComicCallout(pos.clone().add(new THREE.Vector3(0, 2.4, 0)), 'CRUNCH!', '#ff7b29', 1.15);
          } else {
            this.vfx.spawnImpactBurst(pos.clone().add(new THREE.Vector3(0, 0.9, 0)), color, 10, 0.95);
            if (Math.random() < 0.45) {
              this.vfx.spawnComicCallout(pos.clone().add(new THREE.Vector3(0, 1.8, 0)), 'SMASH!', '#ffd83b', 0.85);
            }
          }
        } else {
          this.vfx.spawnImpactBurst(pos.clone().add(new THREE.Vector3(0, 0.8, 0)), color, 5, 0.65);
        }
      },
      onBuildingHit: (pos: THREE.Vector3, color: number, collapsed: boolean, height: number, width: number, impulseDir?: THREE.Vector3) => {
        if (collapsed) {
          this.score += 250;
          this.audio.play('explosion', 0.85);
          this.cameraShake = Math.max(this.cameraShake, 1.15);
          this.comicGradePass.uniforms.uImpactPulse.value = Math.max(this.comicGradePass.uniforms.uImpactPulse.value, 0.72);
          this.vfx.spawnPhysicsDebris(pos, color, 28, 1.8, width * 0.45, impulseDir);
          this.vfx.spawnSmokePlume(pos, 8, 2.6, true);
          this.vfx.spawnImpactBurst(pos.clone().add(new THREE.Vector3(0, 2.5, 0)), 0xff6622, 24, 2.4);
          this.vfx.spawnComicCallout(pos.clone().add(new THREE.Vector3(0, 5.5, 0)), 'KA-BOOM!', '#ffd83b', 1.65);
          this.triggerActionFlash(pos, 0xff7b29, 85, 0.45);
        } else {
          this.audio.play('hit', 0.65);
          this.cameraShake = Math.max(this.cameraShake, 0.45);
          this.vfx.spawnPhysicsDebris(pos, color, 8, 1.0, 2.2, impulseDir);
          this.vfx.spawnSmokePlume(pos, 2, 1.3, false);
          this.vfx.spawnImpactBurst(pos, 0xff9a3b, 10, 1.25);
          if (height > 8 && Math.random() < 0.5) {
            this.vfx.spawnComicCallout(pos.clone().add(new THREE.Vector3(0, 2.4, 0)), 'CRASH!', '#ff5a36', 1.15);
          }
        }
      },
    };
  }

  public morphToggle(slot: 1 | 2 = 1): void {
    if (this.screen !== 'playing' || this.giantSequence !== 'none') return;
    const catId = slot === 1 ? this.p1Cat : this.p2Cat;
    const cat = this.cats.get(catId)!;
    if (cat.form === 'mech') {
      cat.form = 'hero';
      cat.morphFlash = 0.45;
      this.audio.play('morph');
      this.vfx.spawnMorphBurst(cat.pos, CAT_SPECS[catId].colorNum, false);
      this.triggerActionFlash(cat.pos, CAT_SPECS[catId].colorNum, 45, 0.32);
      this.showToast(`${CAT_SPECS[catId].name}: ARMORED HERO!`);
    } else if (cat.form === 'kitty') {
      cat.form = 'hero';
      cat.morphFlash = 0.5;
      this.audio.play('morph');
      this.vfx.spawnMorphBurst(cat.pos, CAT_SPECS[catId].colorNum, false);
      this.vfx.spawnComicCallout(cat.pos.clone().add(new THREE.Vector3(0, 2.0, 0)), 'MORPH!', CAT_SPECS[catId].colorHex, 1.05);
      this.triggerActionFlash(cat.pos, CAT_SPECS[catId].colorNum, 48, 0.35);
      this.showToast(`${CAT_SPECS[catId].name}: ARMORED HERO!`);
    } else {
      cat.form = 'kitty';
      cat.morphFlash = 0.4;
      this.audio.play('demorph');
      this.vfx.spawnDemorphBurst(cat.pos, CAT_SPECS[catId].colorNum);
      this.triggerActionFlash(cat.pos, CAT_SPECS[catId].colorNum, 28, 0.22);
      this.showToast(`${CAT_SPECS[catId].name}: KITTY FORM!`);
    }
    this.syncTouchGamepad();
    this.syncUi();
  }

  public switchCat(targetId: CatId, slot: 1 | 2 = 1): boolean {
    if (this.screen !== 'playing' || this.giantSequence !== 'none') return false;
    const target = this.cats.get(targetId);
    if (!target) return false;
    // Prevent stealing a cat controlled by another player or remote online friend
    if (target.controlledBy === 'p1' && slot !== 1) return false;
    if (target.controlledBy === 'p2' && slot !== 2) return false;
    if (target.controlledBy === 'remote') return false;

    const prevId = slot === 1 ? this.p1Cat : this.p2Cat;
    if (prevId === targetId) return true;
    const prev = this.cats.get(prevId)!;
    prev.controlledBy = 'ai';
    target.controlledBy = slot === 1 ? 'p1' : 'p2';
    if (slot === 1) this.p1Cat = targetId;
    else this.p2Cat = targetId;

    this.audio.play('meow');
    this.showToast(`Switched to ${CAT_SPECS[targetId].name}!`);
    this.syncTouchGamepad();
    this.syncUi();
    return true;
  }

  private cycleCat(slot: 1 | 2): void {
    const cur = slot === 1 ? this.p1Cat : this.p2Cat;
    const startIdx = CAT_ORDER.indexOf(cur);
    for (let i = 1; i <= CAT_ORDER.length; i++) {
      const candidate = CAT_ORDER[(startIdx + i) % CAT_ORDER.length];
      if (this.switchCat(candidate, slot)) return;
    }
  }

  public toggleMech(slot: 1 | 2 = 1): void {
    if (this.screen !== 'playing') return;
    if (this.giantActive) {
      if (slot === 1 && this.mode !== 'split') {
        this.fireGiantMissiles();
      } else if (slot === 2) {
        this.triggerGiantShield();
      }
      return;
    }
    if (this.giantSequence !== 'none') return;

    const catId = slot === 1 ? this.p1Cat : this.p2Cat;
    const cat = this.cats.get(catId)!;
    if (cat.form === 'kitty') {
      this.audio.play('ui');
      this.showToast(`Morph ${CAT_SPECS[catId].name} into Armored Hero first! [M / Y]`);
      this.syncUi();
      return;
    }
    if (cat.form === 'mech') {
      cat.form = 'hero';
      cat.morphFlash = 0.4;
      this.audio.play('demorph');
      this.vfx.spawnImpactBurst(cat.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), CAT_SPECS[catId].colorNum, 14, 1.2);
      this.triggerActionFlash(cat.pos, CAT_SPECS[catId].colorNum, 36, 0.28);
      this.showToast(`Exited ${CAT_SPECS[catId].mechName}`);
    } else {
      cat.form = 'mech';
      cat.morphFlash = 0.6;
      this.audio.play('mech_summon');
      this.vfx.spawnMorphBurst(cat.pos, CAT_SPECS[catId].colorNum, true);
      this.triggerActionFlash(cat.pos, CAT_SPECS[catId].colorNum, 65, 0.42);
      const readyCount = this.getMechsReadyCount();
      this.showToast(
        readyCount === 5
          ? `ALL 5 ANIMAL MECHS READY! PRESS [G / RB] TO UNITE!`
          : `${CAT_SPECS[catId].mechName.toUpperCase()} DEPLOYED! (${readyCount}/5)`
      );
    }
    this.syncTouchGamepad();
    this.syncUi();
  }

  public deployAllMechs(): void {
    if (this.screen !== 'playing' || this.giantSequence !== 'none') return;
    for (const id of CAT_ORDER) {
      const cat = this.cats.get(id)!;
      cat.form = 'mech';
      cat.morphFlash = 0.55;
      this.vfx.spawnMorphBurst(cat.pos, CAT_SPECS[id].colorNum, true);
    }
    this.audio.play('mech_summon');
    this.showToast('ALL 5 ANIMAL MECHS READY! PRESS [G / RB] TO UNITE!');
    this.syncTouchGamepad();
    this.syncUi();
  }

  public toggleGiantRobot(): void {
    if (this.screen !== 'playing' || this.activeClash || this.destroyingBoss) return;
    if (this.giantSequence === 'combining' || this.giantSequence === 'breaking') return;

    if (this.giantSequence === 'active') {
      this.startBreakApartSequence();
    } else {
      // Automatically rally all 5 cats into their Animal Mechs and unite into the Mega Zord!
      if (this.getMechsReadyCount() < 5) {
        const p1 = this.cats.get(this.p1Cat)!;
        CAT_ORDER.forEach((id, idx) => {
          const c = this.cats.get(id)!;
          if (c.form !== 'mech') {
            c.form = 'mech';
            c.morphFlash = 0.45;
            const ang = (idx / 5) * Math.PI * 2;
            c.pos.set(p1.pos.x + Math.sin(ang) * 7.5, 0, p1.pos.z + Math.cos(ang) * 7.5);
            c.pos.y = this.world.getFloorHeightAt(c.pos.x, c.pos.z, 2.0);
          }
        });
      }
      this.startCombineSequence(false);
    }
    this.syncTouchGamepad();
    this.syncUi();
  }

  private startCombineSequence(fromNet: boolean): void {
    const p1 = this.cats.get(this.p1Cat)!;
    this.giantSequence = 'combining';
    this.giantSeqTimer = 0;
    this.giantSeqStageFlag = false;
    this.giantSeqSubStage = 0;
    this.giantSeqLightningAccum = 0;
    this.giantSeqTrailAccum = 0;
    this.giantActive = false;

    this.giantPos.copy(p1.pos);
    this.giantPos.y = this.world.getFloorHeightAt(this.giantPos.x, this.giantPos.z, this.giantPos.y);
    this.giantYaw = p1.yaw;
    this.giantHp = this.giantMaxHp;
    this.gunnerYawOffset = 0;
    this.gunnerPitch = 0;

    // Orient camera heroically toward the front-quarter of the formation so players see the Lion chest & visor!
    this.cam1Yaw = this.giantYaw + 0.52;
    this.cam1Pitch = 0.24;

    // Record each mech's starting position and fire launch thruster burst on all 5 Animal Mechs
    for (const id of CAT_ORDER) {
      const c = this.cats.get(id)!;
      c.form = 'mech';
      this.giantSeqStartPos.set(id, c.pos.clone());
      const entry = this.catMeshes.get(id)!;
      entry.wrap.visible = true;
      entry.wrap.rotation.set(0, c.yaw, 0);
      entry.wrap.scale.setScalar(1.0);
      entry.kitty.visible = false;
      entry.hero.visible = false;
      entry.mech.visible = true;
      const cs = this.catShadows.get(id);
      if (cs) cs.visible = true;
      this.vfx.spawnDustPuff(c.pos, 0xede6d6, 1.55, 3);
      this.vfx.spawnImpactBurst(c.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), CAT_SPECS[id].colorNum, 10, 1.05);
    }
    this.giantGroup.visible = false;
    this.giantShadow.visible = false;
    this.giantShieldMesh.visible = false;
    this.laserBeamMesh.visible = false;
    this.laserChargeOrb.visible = false;
    this.laserTimer = 0;
    this.laserChargeTimer = 0;

    if (!fromNet) this.audio.play('combine');
    this.cameraShake = 0.72;
    this.vfx.spawnComicCallout(this.giantPos.clone().add(new THREE.Vector3(0, 5.2, 0)), 'FORM TITAN!', '#ffd83b', 1.55);
    this.showToast('ALL 5 ANIMAL MECHS LAUNCHING INTO FORMATION!');
    this.syncBodyCameraLifecycle();
  }

  private startBreakApartSequence(explosiveLoss = false): void {
    this.giantSequence = 'breaking';
    this.giantBreakExplosive = explosiveLoss;
    this.giantSeqTimer = 0;
    this.giantSeqStageFlag = false;
    this.giantSeqSubStage = 0;
    this.giantSeqLightningAccum = 0;
    this.giantSeqTrailAccum = 0;
    this.giantActive = false;
    this.laserBeamMesh.visible = false;
    this.laserChargeOrb.visible = false;
    this.laserTimer = 0;
    this.laserChargeTimer = 0;
    this.giantShieldMesh.visible = false;
    this.giantShieldTimer = 0;
    this.syncBodyCameraLifecycle();

    // Frame the front-quarter of the Giant Robot for the dramatic core overload & 5-way rocket split!
    this.cam1Yaw = this.giantYaw - 0.45;
    this.cam1Pitch = 0.30;

    // Compute clean tactical 5-point radial landing spots around giantPos (wider scatter on explosive loss!)
    const scatterDist = explosiveLoss ? 11.4 : 8.4;
    CAT_ORDER.forEach((id, idx) => {
      const ang = this.giantYaw + (idx / 5) * Math.PI * 2;
      const dest = new THREE.Vector3(
        this.giantPos.x + Math.sin(ang) * scatterDist,
        0,
        this.giantPos.z + Math.cos(ang) * scatterDist
      );
      this.world.resolveHorizontalCollision(dest, 1.8, 3.2);
      dest.y = this.world.getFloorHeightAt(dest.x, dest.z, 2.0);
      this.giantSeqEndPos.set(id, dest);
    });

    if (explosiveLoss) {
      this.audio.play('explosion', 0.95);
      this.audio.play('demorph', 0.85);
      this.vfx.spawnComicCallout(this.giantPos.clone().add(new THREE.Vector3(0, 11.0, 0)), 'ZORD OVERLOAD!', '#ff4d4d', 1.75);
      this.cameraShake = 1.25;
      this.showToast('TIMED EVENT LOST! MEGA ZORD EXPLODING INTO SINGLE ZORDS!');
    } else {
      this.audio.play('demorph');
      this.vfx.spawnComicCallout(this.giantPos.clone().add(new THREE.Vector3(0, 10.6, 0)), 'SEPARATE!', '#52ebff', 1.6);
      this.cameraShake = 0.75;
      this.showToast('CORE DISENGAGE — BREAKING INTO 5 ANIMAL MECHS!');
    }
  }

  private stepGiantSequence(dt: number): void {
    this.giantSeqTimer += dt;
    this.giantSeqLightningAccum += dt;
    this.giantSeqTrailAccum += dt;

    const yAxis = new THREE.Vector3(0, 1, 0);
    const toWorld = (localOff: THREE.Vector3) =>
      this.giantPos.clone().add(localOff.clone().applyAxisAngle(yAxis, this.giantYaw));

    // Wide aerial V-formation staging positions before sequential lock-in
    const aerialFormation: Record<CatId, THREE.Vector3> = {
      red: new THREE.Vector3(0, 10.2, 0),
      blue: new THREE.Vector3(-4.2, 4.4, 0.8),
      yellow: new THREE.Vector3(4.2, 4.4, 0.8),
      pink: new THREE.Vector3(-6.4, 11.4, -1.2),
      green: new THREE.Vector3(6.4, 10.6, 0.2),
    };

    // Exact anatomical socket positions on the Giant Robot (matched to giant_defender.glb!)
    const socketOffsets: Record<CatId, THREE.Vector3> = {
      red: new THREE.Vector3(0, 7.8, 0),
      blue: new THREE.Vector3(-1.35, 2.8, 0),
      yellow: new THREE.Vector3(1.35, 2.8, 0),
      pink: new THREE.Vector3(-3.3, 8.2, -0.8),
      green: new THREE.Vector3(3.3, 8.0, 0),
    };

    if (this.giantSequence === 'combining') {
      const totalDur = 3.55;
      const t = this.giantSeqTimer;
      const airLift = 3.2; // Giant Robot assembles mid-air before its seismic drop landing!

      if (t < 0.95) {
        // STAGE 1: Launch & V-Formation Ascent!
        const p = Math.min(1, t / 0.95);
        const ease = 1 - Math.pow(1 - p, 3);
        this.cam1Yaw += dt * 1.15;
        this.cam1Pitch = THREE.MathUtils.lerp(this.cam1Pitch, 0.20, 4 * dt);

        const emitTrail = this.giantSeqTrailAccum >= 0.055;
        if (emitTrail) this.giantSeqTrailAccum = 0;

        for (const id of CAT_ORDER) {
          const start = this.giantSeqStartPos.get(id) ?? this.giantPos;
          const target = toWorld(aerialFormation[id]);
          const cur = new THREE.Vector3().lerpVectors(start, target, ease);
          cur.y += Math.sin(p * Math.PI) * 3.8;
          const entry = this.catMeshes.get(id)!;
          entry.wrap.position.copy(cur);
          entry.wrap.rotation.set(-0.35 * Math.sin(p * Math.PI), this.giantYaw + (1 - ease) * Math.PI * 1.5, 0);
          entry.wrap.scale.setScalar(1.0 + p * 0.16);
          animateCharacterModel(entry.mech, 'mech', this.elapsedTime, 1.3, 0, false, 12, false, id);
          if (emitTrail) {
            const dir = target.clone().sub(cur).normalize();
            this.vfx.spawnSeparationStreak(cur, dir, CAT_SPECS[id].colorNum, 1.1);
          }
        }
        if (this.giantSeqLightningAccum >= 0.14) {
          this.giantSeqLightningAccum = 0;
          const redPos = this.catMeshes.get('red')!.wrap.position;
          const otherId = CAT_ORDER[1 + Math.floor(Math.random() * 4)];
          this.vfx.spawnLightningArc(this.catMeshes.get(otherId)!.wrap.position, redPos, CAT_SPECS[otherId].colorNum, 0.18);
        }
      } else if (t < 2.20) {
        // STAGE 2: Sequential Mechanical Lock-In (Legs -> Arms+Wings -> Core Ignition!)
        this.cam1Yaw += dt * 1.35;
        this.cam1Pitch = THREE.MathUtils.lerp(this.cam1Pitch, 0.16, 4 * dt);

        const coreWorld = toWorld(new THREE.Vector3(0, 7.8 + airLift, 0));
        const redEntry = this.catMeshes.get('red')!;
        redEntry.wrap.position.lerp(coreWorld, Math.min(1, 10 * dt));
        redEntry.wrap.rotation.set(0, this.giantYaw, 0);
        redEntry.wrap.scale.setScalar(1.22);

        // Sub-stage 2A (0.95s - 1.35s): BLUE (Left Leg) & YELLOW (Right Leg) slam into lower sockets!
        const legP = THREE.MathUtils.clamp((t - 0.95) / 0.40, 0, 1);
        const legEase = legP * legP * (3 - 2 * legP);
        for (const legId of ['blue', 'yellow'] as CatId[]) {
          const entry = this.catMeshes.get(legId)!;
          if (legP < 1) {
            const from = toWorld(aerialFormation[legId]);
            const to = toWorld(socketOffsets[legId].clone().add(new THREE.Vector3(0, airLift, 0)));
            entry.wrap.position.lerpVectors(from, to, legEase);
            entry.wrap.rotation.set(legEase * 0.55, this.giantYaw, 0);
            entry.wrap.scale.setScalar(1.16 * (1 - legEase * 0.18));
          } else {
            entry.wrap.position.copy(toWorld(socketOffsets[legId].clone().add(new THREE.Vector3(0, airLift, 0))));
            entry.wrap.scale.setScalar(0.95);
          }
        }
        if (t >= 1.32 && this.giantSeqSubStage < 1) {
          this.giantSeqSubStage = 1;
          this.audio.play('hit', 0.85);
          this.audio.play('mech_summon', 0.65);
          this.cameraShake = Math.max(this.cameraShake, 0.72);
          this.vfx.spawnLockInFlash(toWorld(socketOffsets.blue.clone().add(new THREE.Vector3(0, airLift, 0))), 0x1868e0, 1.35);
          this.vfx.spawnLockInFlash(toWorld(socketOffsets.yellow.clone().add(new THREE.Vector3(0, airLift, 0))), 0xf6b818, 1.35);
          this.vfx.spawnComicCallout(toWorld(new THREE.Vector3(0, 5.2 + airLift, 0)), 'LEGS LOCK!', '#52ebff', 1.35);
        }

        // Sub-stage 2B (1.35s - 1.78s): GREEN (Right Arm) & PINK (Left Arm + Wings) slam into shoulder sockets!
        const armP = THREE.MathUtils.clamp((t - 1.35) / 0.43, 0, 1);
        const armEase = armP * armP * (3 - 2 * armP);
        for (const armId of ['green', 'pink'] as CatId[]) {
          const entry = this.catMeshes.get(armId)!;
          const from = toWorld(aerialFormation[armId]);
          const to = toWorld(socketOffsets[armId].clone().add(new THREE.Vector3(0, airLift, 0)));
          entry.wrap.position.lerpVectors(from, to, armEase);
          entry.wrap.rotation.set(0, this.giantYaw, armId === 'green' ? -armEase * 0.4 : armEase * 0.4);
          entry.wrap.scale.setScalar(1.16 * (1 - armEase * 0.14));
        }
        if (t >= 1.75 && this.giantSeqSubStage < 2) {
          this.giantSeqSubStage = 2;
          this.audio.play('hit', 0.90);
          this.audio.play('morph', 0.75);
          this.cameraShake = Math.max(this.cameraShake, 0.85);
          this.vfx.spawnLockInFlash(toWorld(socketOffsets.green.clone().add(new THREE.Vector3(0, airLift, 0))), 0x227438, 1.45);
          this.vfx.spawnLockInFlash(toWorld(socketOffsets.pink.clone().add(new THREE.Vector3(0, airLift, 0))), 0xf0649e, 1.45);
          this.vfx.spawnComicCallout(toWorld(new THREE.Vector3(0, 10.2 + airLift, 0)), 'ARMS & WINGS!', '#ff72c8', 1.4);
        }

        // Sub-stage 2C (1.78s - 2.20s): 5-Color Core Energy Convergence!
        if (t >= 1.78) {
          const convP = Math.min(1, (t - 1.78) / 0.42);
          for (const id of CAT_ORDER) {
            const entry = this.catMeshes.get(id)!;
            entry.wrap.position.lerp(coreWorld, convP * 0.65);
            entry.wrap.scale.setScalar(Math.max(0.25, 1.0 - convP * 0.72));
          }
          this.comicGradePass.uniforms.uImpactPulse.value = Math.max(this.comicGradePass.uniforms.uImpactPulse.value, convP * 0.9);
          this.triggerActionFlash(coreWorld, 0xffd83b, 95, 0.25);
        }

        if (this.giantSeqLightningAccum >= 0.09) {
          this.giantSeqLightningAccum = 0;
          const randId = CAT_ORDER[Math.floor(Math.random() * CAT_ORDER.length)];
          const from = this.catMeshes.get(randId)!.wrap.position.clone();
          this.vfx.spawnLightningArc(from, coreWorld, CAT_SPECS[randId].colorNum, 0.24);
        }
      } else if (t < 2.82) {
        // STAGE 3: Giant Robot Materializes Mid-Air -> Drops into Seismic Superhero Stomp!
        const dropDur = 0.26;
        const dropP = Math.min(1, (t - 2.20) / dropDur);
        const dropY = this.giantPos.y + airLift * (1 - dropP * dropP);

        if (!this.giantSeqStageFlag) {
          this.giantSeqStageFlag = true;
          for (const id of CAT_ORDER) {
            const entry = this.catMeshes.get(id)!;
            entry.wrap.visible = false;
            entry.wrap.rotation.set(0, 0, 0);
            entry.wrap.scale.setScalar(1.0);
            const cs = this.catShadows.get(id);
            if (cs) cs.visible = false;
          }
          this.giantGroup.visible = true;
          this.giantGroup.rotation.y = this.giantYaw;
          this.giantShadow.visible = true;
          this.vfx.spawnLockInFlash(toWorld(new THREE.Vector3(0, 7.8 + airLift, 0)), 0xffd83b, 2.2);
          this.audio.play('morph', 0.9);
        }

        this.giantGroup.position.set(this.giantPos.x, dropY, this.giantPos.z);
        this.giantGroup.scale.setScalar(1.0);
        this.giantShadow.position.set(this.giantPos.x, this.giantPos.y + 0.03, this.giantPos.z);

        // Touchdown shockwave slam!
        if (dropP >= 1.0 && this.giantSeqSubStage < 3) {
          this.giantSeqSubStage = 3;
          this.vfx.spawnCombineBurst(this.giantPos);
          this.vfx.spawnGiantStomp(this.giantPos, 2.25);
          this.vfx.spawnDustPuff(this.giantPos, 0xede6d6, 3.6, 7);
          this.triggerActionFlash(this.giantPos.clone().add(new THREE.Vector3(0, 5.5, 0)), 0xffd83b, 130, 0.72);
          this.comicGradePass.uniforms.uImpactPulse.value = 1.0;
          this.cameraShake = 1.38;
          this.audio.play('explosion', 0.85);
          this.vfx.spawnComicCallout(this.giantPos.clone().add(new THREE.Vector3(0, 12.2, 0)), 'POWER TITAN!', '#ffd83b', 1.75);
          this.world.applyDestructionRadius(this.giantPos, 11.5, 115, undefined, this.getDestructionFeedback());
        }

        // Sweep camera low and heroic directly toward the FRONT 3/4 of the Giant Robot (Lion chest + Visor!)
        const heroFrontYaw = this.giantYaw + 0.34;
        let dy = heroFrontYaw - this.cam1Yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        this.cam1Yaw += dy * Math.min(1, 7.5 * dt);
        this.cam1Pitch = THREE.MathUtils.lerp(this.cam1Pitch, 0.14, 5 * dt);

        animateCharacterModel(this.giantGroup, 'giant', this.elapsedTime, 0, 0, true, 0, false, undefined, 0.35, 'combine_land');
      } else {
        // STAGE 4: Heroic Wing-Spread Rise & Visor Ignition Flare!
        this.giantGroup.position.copy(this.giantPos);
        this.giantGroup.rotation.y = this.giantYaw;
        this.giantGroup.scale.setScalar(1.0);

        if (this.giantSeqSubStage < 4) {
          this.giantSeqSubStage = 4;
          const right = new THREE.Vector3(Math.cos(this.giantYaw), 0, -Math.sin(this.giantYaw));
          const fwd = new THREE.Vector3(Math.sin(this.giantYaw), 0, Math.cos(this.giantYaw));
          const visorPos = this.giantPos.clone().add(new THREE.Vector3(0, 10.65, 0)).addScaledVector(fwd, 1.05);
          const chestPos = this.giantPos.clone().add(new THREE.Vector3(0, 7.75, 0)).addScaledVector(fwd, 2.05);
          this.vfx.spawnVisorFlare(visorPos, right, 0x52ebff, 1.35);
          this.vfx.spawnVisorFlare(chestPos, right, 0xffd83b, 1.15);
          this.audio.play('mech_summon', 0.85);
          this.triggerActionFlash(visorPos, 0x52ebff, 85, 0.42);
        }

        // Hold front-heroic angle for the visor flare, then glide smoothly behind Giant Robot for gameplay
        const stage4P = Math.min(1, (t - 2.82) / (totalDur - 2.82));
        const targetYaw = stage4P < 0.45 ? this.giantYaw + 0.25 : this.giantYaw + Math.PI;
        let dy = targetYaw - this.cam1Yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        this.cam1Yaw += dy * Math.min(1, (stage4P < 0.45 ? 6.0 : 5.2) * dt);
        this.cam1Pitch = THREE.MathUtils.lerp(this.cam1Pitch, stage4P < 0.45 ? 0.16 : 0.28, 4.5 * dt);

        animateCharacterModel(this.giantGroup, 'giant', this.elapsedTime, 0, 0, true, 0, false, undefined, 0.4, 'combine_pose');
      }

      if (t >= totalDur) {
        this.giantGroup.scale.setScalar(1.0);
        this.giantGroup.position.copy(this.giantPos);
        this.giantSequence = 'active';
        this.giantActive = true;
        this.showToast(
          this.bodyControlEnabled
            ? 'MEGA ZORD UNITED — CAMERA BODY PILOT ACTIVE!'
            : this.mode === 'split'
              ? 'POWER TITAN UNITED! UNIFIED CO-OP MODE!'
              : 'POWER TITAN COMBINED!'
        );
        this.syncBodyCameraLifecycle();
        this.syncTouchGamepad();
        this.syncUi();
      }
    } else if (this.giantSequence === 'breaking') {
      const explosive = this.giantBreakExplosive;
      const totalDur = explosive ? 2.35 : 2.15;
      const stage1End = explosive ? 0.50 : 0.62;
      const stage2End = explosive ? 1.82 : 1.72;
      const t = this.giantSeqTimer;

      if (t < stage1End) {
        // STAGE 1: Chest Core Overload & Armor Unlock / Explosive Detonation Charge!
        const p = t / stage1End;
        this.cam1Yaw -= dt * (explosive ? 1.45 : 1.15);
        this.cam1Pitch = THREE.MathUtils.lerp(this.cam1Pitch, 0.24, 4 * dt);
        const jitterAmp = explosive ? 0.105 : 0.055;
        this.giantGroup.scale.setScalar(1.0 + Math.sin(p * Math.PI * (explosive ? 7 : 4)) * jitterAmp);
        if (explosive) {
          this.giantGroup.position.set(
            this.giantPos.x + (Math.random() - 0.5) * 0.65,
            this.giantPos.y,
            this.giantPos.z + (Math.random() - 0.5) * 0.65
          );
        }
        animateCharacterModel(this.giantGroup, 'giant', this.elapsedTime, 0, 0, true, 0, false, undefined, 0.45, 'decombine_brace');

        if (this.giantSeqLightningAccum >= (explosive ? 0.065 : 0.09)) {
          this.giantSeqLightningAccum = 0;
          const core = toWorld(new THREE.Vector3(0, 7.75, 1.2));
          const randId = CAT_ORDER[Math.floor(Math.random() * CAT_ORDER.length)];
          const limbPos = toWorld(socketOffsets[randId]);
          this.vfx.spawnLightningArc(core, limbPos, explosive ? 0xff6229 : CAT_SPECS[randId].colorNum, explosive ? 0.28 : 0.22);
          if (explosive) {
            this.vfx.spawnImpactBurst(limbPos, 0xff5a1f, 8, 1.35);
            this.vfx.spawnSmokePlume(limbPos, 2, 1.5, true);
          }
          this.cameraShake = Math.max(this.cameraShake, explosive ? 0.92 : 0.48);
        }
        if (p > 0.55 && this.giantSeqSubStage < 1) {
          this.giantSeqSubStage = 1;
          const right = new THREE.Vector3(Math.cos(this.giantYaw), 0, -Math.sin(this.giantYaw));
          this.vfx.spawnVisorFlare(toWorld(new THREE.Vector3(0, 7.75, 2.0)), right, explosive ? 0xff4b26 : 0x52ebff, explosive ? 1.65 : 1.3);
          this.audio.play(explosive ? 'explosion' : 'mech_summon', 0.78);
        }
      } else if (t < stage2End) {
        // STAGE 2: Explosive 5-Way Detachment from Exact Anatomical Sockets & Parabolic Rocket Scatter!
        const p = Math.min(1, (t - stage1End) / (stage2End - stage1End));
        const ease = 1 - Math.pow(1 - p, 2.2);
        this.cam1Yaw -= dt * (explosive ? 1.15 : 0.95);
        this.cam1Pitch = THREE.MathUtils.lerp(this.cam1Pitch, 0.34, 3.5 * dt);

        if (!this.giantSeqStageFlag) {
          this.giantSeqStageFlag = true;
          this.giantGroup.visible = false;
          this.giantGroup.position.copy(this.giantPos);
          this.giantGroup.scale.setScalar(1.0);
          this.giantShadow.visible = false;
          this.vfx.spawnBreakApartBurst(this.giantPos);
          if (explosive) {
            this.vfx.spawnZordBreakExplosion(this.giantPos);
            this.vfx.spawnGiantStomp(this.giantPos, 2.2);
            this.vfx.spawnComicCallout(this.giantPos.clone().add(new THREE.Vector3(0, 11.4, 0)), 'ZORD SHATTERED!', '#ff6229', 1.8);
            this.triggerActionFlash(this.giantPos.clone().add(new THREE.Vector3(0, 6.2, 0)), 0xff5a1f, 145, 0.72);
            this.comicGradePass.uniforms.uImpactPulse.value = 1.0;
            this.cameraShake = 1.5;
            this.audio.play('explosion', 1.0);
          } else {
            this.triggerActionFlash(this.giantPos.clone().add(new THREE.Vector3(0, 6.5, 0)), 0x52ebff, 115, 0.58);
            this.comicGradePass.uniforms.uImpactPulse.value = 0.85;
            this.cameraShake = 1.05;
            this.audio.play('explosion', 0.65);
          }

          for (const id of CAT_ORDER) {
            const c = this.cats.get(id)!;
            c.form = 'mech';
            const startSocket = toWorld(socketOffsets[id]);
            this.vfx.spawnLockInFlash(startSocket, explosive ? 0xff7b29 : CAT_SPECS[id].colorNum, explosive ? 1.55 : 1.25);
            const entry = this.catMeshes.get(id)!;
            entry.wrap.visible = true;
            entry.kitty.visible = false;
            entry.hero.visible = false;
            entry.mech.visible = true;
            const cs = this.catShadows.get(id);
            if (cs) cs.visible = true;
          }
        }

        const emitTrail = this.giantSeqTrailAccum >= 0.05;
        if (emitTrail) this.giantSeqTrailAccum = 0;

        for (const id of CAT_ORDER) {
          const start = toWorld(socketOffsets[id]);
          const dest = this.giantSeqEndPos.get(id) ?? this.giantPos;
          const cur = new THREE.Vector3().lerpVectors(start, dest, ease);
          const arcLift = explosive ? (id === 'pink' ? 9.2 : 7.4) : (id === 'pink' ? 7.2 : 5.4);
          cur.y += Math.sin(p * Math.PI) * arcLift;
          const c = this.cats.get(id)!;
          c.pos.copy(cur);
          c.yaw = Math.atan2(dest.x - start.x, dest.z - start.z);
          const entry = this.catMeshes.get(id)!;
          entry.wrap.position.copy(cur);
          // Dynamic aerodynamic pitch & dramatic spin tumble on explosive ejection
          const pitchTilt = (0.5 - p) * (explosive ? 1.15 : 0.72);
          const rollSpin = explosive ? Math.sin(p * Math.PI) * Math.PI * 1.4 : 0;
          entry.wrap.rotation.set(pitchTilt, c.yaw, rollSpin);
          entry.wrap.scale.setScalar(1.0);
          animateCharacterModel(entry.mech, 'mech', this.elapsedTime, 1.35, 0, false, (0.5 - p) * 18, false, id);

          const cs = this.catShadows.get(id);
          if (cs) {
            cs.position.set(cur.x, dest.y + 0.03, cur.z);
          }
          if (emitTrail) {
            const dir = dest.clone().sub(start).normalize();
            this.vfx.spawnSeparationStreak(cur, dir, CAT_SPECS[id].colorNum, explosive ? 1.45 : 1.15);
            if (explosive) {
              this.vfx.spawnSmokePlume(cur, 1, 1.05, true);
            }
          }
        }
      } else {
        // STAGE 3: Synchronized 5-Point Touchdown & Squash Impact Recovery!
        const settleP = Math.min(1, (t - stage2End) / (totalDur - stage2End));
        if (this.giantSeqSubStage < 2) {
          this.giantSeqSubStage = 2;
          this.audio.play('hit', explosive ? 0.92 : 0.72);
          this.cameraShake = Math.max(this.cameraShake, explosive ? 0.85 : 0.55);
          for (const id of CAT_ORDER) {
            const dest = this.giantSeqEndPos.get(id) ?? this.giantPos;
            this.vfx.spawnDustPuff(dest, 0xede8dc, explosive ? 2.4 : 1.85, explosive ? 6 : 4);
            this.vfx.spawnImpactBurst(dest.clone().add(new THREE.Vector3(0, 0.5, 0)), explosive ? 0xff7b29 : CAT_SPECS[id].colorNum, 10, explosive ? 1.2 : 0.95);
          }
        }
        const squash = Math.sin(settleP * Math.PI) * (explosive ? 0.32 : 0.24);
        for (const id of CAT_ORDER) {
          const c = this.cats.get(id)!;
          const dest = this.giantSeqEndPos.get(id) ?? this.giantPos;
          c.pos.copy(dest);
          const entry = this.catMeshes.get(id)!;
          entry.wrap.position.copy(dest);
          entry.wrap.rotation.set(0, c.yaw, 0);
          entry.wrap.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6);
          animateCharacterModel(entry.mech, 'mech', this.elapsedTime, 0, 0, true, 0, false, id);
        }
      }

      if (t >= totalDur) {
        const wasExplosive = this.giantBreakExplosive;
        this.giantSequence = 'none';
        this.giantActive = false;
        this.giantBreakExplosive = false;
        for (const id of CAT_ORDER) {
          const c = this.cats.get(id)!;
          const dest = this.giantSeqEndPos.get(id) ?? this.giantPos;
          c.pos.copy(dest);
          c.vel.set(0, 0, 0);
          c.form = 'mech';
          c.morphFlash = 0.45;
          const entry = this.catMeshes.get(id)!;
          entry.wrap.rotation.set(0, c.yaw, 0);
          entry.wrap.scale.setScalar(1.0);
        }
        if (wasExplosive) {
          this.showToast('MEGA ZORD BROKEN INTO SINGLE ZORDS! PRESS [G] TO REFORM!');
        }
        // Smoothly align P1 (and P2) camera behind their Animal Mech when gameplay & split-screen resume
        const p1 = this.cats.get(this.p1Cat)!;
        this.cam1Yaw = p1.yaw + Math.PI;
        this.cam1Pitch = 0.28;
        if (this.mode === 'split') {
          const p2 = this.cats.get(this.p2Cat)!;
          this.cam2Yaw = p2.yaw + Math.PI;
          this.cam2Pitch = 0.28;
        }
        this.showToast(
          this.mode === 'split'
            ? 'TEAM BACK IN ANIMAL MECHS! SPLIT-SCREEN RESTORED!'
            : 'BACK IN ANIMAL MECHS!'
        );
        this.syncTouchGamepad();
        this.syncUi();
      }
    }
  }

  public fireGiantLaser(): void {
    if (!this.giantActive || this.laserCooldown > 0) return;
    this.laserChargeTimer = 0.28;
    this.laserTimer = 1.10;
    this.laserCooldown = 2.2;
    this.audio.play('chest_laser');
    this.cameraShake = Math.max(this.cameraShake, 1.05);

    const aimYaw = this.mode === 'split' ? this.giantYaw + this.gunnerYawOffset : this.giantYaw;
    const fwd = new THREE.Vector3(Math.sin(aimYaw), 0, Math.cos(aimYaw));
    const muzzleWorld = this.giantPos.clone().add(new THREE.Vector3(0, 7.30, 0)).addScaledVector(fwd, 2.3);
    this.vfx.spawnLaserChargeRing(muzzleWorld, fwd, 0xffe066);
    this.vfx.spawnImpactBurst(muzzleWorld, 0xffd83b, 20, 1.9);
    this.vfx.spawnComicCallout(muzzleWorld.clone().add(new THREE.Vector3(0, 2.8, 0)), 'POWER LASER!', '#ffd83b', 1.65);
    this.triggerActionFlash(muzzleWorld.clone().addScaledVector(fwd, 8), 0xffb830, 130, 1.15);
    this.comicGradePass.uniforms.uImpactPulse.value = 1.0;

    // Damage all enemies inside wide forward cone along aimYaw!
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const toE = e.pos.clone().sub(this.giantPos);
      const dist = toE.length();
      if (dist < 68) {
        toE.y = 0;
        toE.normalize();
        if (toE.dot(fwd) > 0.72 || dist < 10) {
          this.damageEnemy(e, 260, fwd);
        }
      }
    }

    // Carve massive destruction through buildings, props, and cars along the beam!
    this.world.applyDestructionBeam(this.giantPos, fwd, 68, 4.2, 220, this.getDestructionFeedback());
  }

  private triggerGiantPunch(side: 'left' | 'right' = 'right'): void {
    if (!this.giantActive || this.giantPunchCooldown > 0) return;
    this.giantPunchSide = side;
    this.giantPunchTimer = 0.42;
    this.giantPunchCooldown = 0.56;
    this.audio.play('attack_slash');
    this.cameraShake = Math.max(this.cameraShake, 0.72);

    const fwd = new THREE.Vector3(Math.sin(this.giantYaw), 0, Math.cos(this.giantYaw));
    const right = new THREE.Vector3(Math.cos(this.giantYaw), 0, -Math.sin(this.giantYaw));
    const sideOff = side === 'left' ? 1.4 : -1.4;
    const strikeCenter = this.giantPos.clone().addScaledVector(fwd, 6.2).addScaledVector(right, sideOff);
    this.vfx.spawnGiantPunchTrail(this.giantPos, this.giantYaw, 1.05);
    this.vfx.spawnImpactBurst(strikeCenter.clone().add(new THREE.Vector3(0, 3.0, 0)), side === 'left' ? 0x38ff88 : 0xf0649e, 18, 1.95);
    this.vfx.spawnComicCallout(
      strikeCenter.clone().add(new THREE.Vector3(0, 5.2, 0)),
      side === 'left' ? 'LEFT TITAN PUNCH!' : 'RIGHT TITAN PUNCH!',
      side === 'left' ? '#38ff88' : '#ff5a36',
      1.48
    );
    this.triggerActionFlash(strikeCenter, 0xff7b29, 80, 0.32);

    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.pos.distanceTo(strikeCenter) < 8.8) {
        this.damageEnemy(e, 145, fwd);
      }
    }
    this.world.applyDestructionRadius(strikeCenter, 8.2, 165, fwd, this.getDestructionFeedback());
  }

  private fireGiantMissiles(): void {
    if (!this.giantActive || this.giantMissileCooldown > 0) return;
    this.giantMissileCooldown = 2.6;
    this.audio.play('attack_energy');
    this.cameraShake = Math.max(this.cameraShake, 0.5);

    const aimYaw = this.mode === 'split' ? this.giantYaw + this.gunnerYawOffset : this.giantYaw;
    const fwd = new THREE.Vector3(Math.sin(aimYaw), this.mode === 'split' ? this.gunnerPitch * 0.45 : -0.08, Math.cos(aimYaw)).normalize();
    const right = new THREE.Vector3(Math.cos(this.giantYaw), 0, -Math.sin(this.giantYaw));
    const colors = [0xe52521, 0x1868e0, 0xf6b818, 0xf0649e, 0x227438, 0x52ebff];

    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const spread = ((Math.floor(i / 2) - 1) * 0.16);
      const dir = fwd.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
      const origin = this.giantPos
        .clone()
        .add(new THREE.Vector3(0, 7.8 + (i % 3) * 0.4, 0))
        .addScaledVector(right, side * 2.6)
        .addScaledVector(dir, 1.2);
      this.spawnProjectile(origin, dir.multiplyScalar(48), colors[i], 85, 0.72, false, false, false, true);
    }
    this.vfx.spawnComicCallout(this.giantPos.clone().add(new THREE.Vector3(0, 10.2, 0)), 'MISSILES!', '#52ebff', 1.4);
  }

  private triggerGiantShield(): void {
    if (!this.giantActive || this.giantShieldCooldown > 0) return;
    this.giantShieldTimer = 2.5;
    this.giantShieldCooldown = 5.0;
    this.giantShieldMesh.visible = true;
    this.audio.play('morph');
    this.vfx.spawnComicCallout(this.giantPos.clone().add(new THREE.Vector3(0, 10.2, 0)), 'AEGIS SHIELD!', '#52ebff', 1.35);
    this.showToast('P2 ENERGY AEGIS SHIELD ACTIVE!');
  }

  private triggerAttack(slot: 1 | 2 = 1): void {
    if (this.screen !== 'playing' || this.giantSequence === 'combining' || this.giantSequence === 'breaking') return;
    if (this.giantActive) {
      if (this.mode === 'split') {
        if (slot === 1) this.triggerGiantPunch();
        else this.fireGiantLaser();
      } else {
        if (this.laserCooldown <= 0) this.fireGiantLaser();
        else this.triggerGiantPunch();
      }
      return;
    }
    const catId = slot === 1 ? this.p1Cat : this.p2Cat;
    const cat = this.cats.get(catId)!;
    if (cat.attackCooldown > 0) return;
    const spec = CAT_SPECS[catId];
    cat.attackTimer = 0.35;
    cat.attackCooldown = catId === 'yellow' ? 0.25 : 0.38;
    this.attackSeq++;

    const fwd = new THREE.Vector3(Math.sin(cat.yaw), 0, Math.cos(cat.yaw));
    const power = cat.form === 'mech' ? spec.attackPower * 2.2 : cat.form === 'hero' ? spec.attackPower : spec.attackPower * 0.65;

    // Ranged energy projectiles for Pink Bow, Blue Aqua Mech, Red Lion Mech Cannon, Green Earth Mortars
    if (
      (cat.form === 'hero' && catId === 'pink') ||
      (cat.form === 'mech' && (catId === 'red' || catId === 'blue' || catId === 'pink' || catId === 'green'))
    ) {
      this.audio.play('attack_energy');
      if (cat.form === 'hero') {
        this.vfx.spawnHeroAttackVfx(cat.pos, cat.yaw, catId, spec.colorNum);
      } else {
        this.vfx.spawnMechAttackVfx(cat.pos, cat.yaw, catId, spec.colorNum);
      }
      const origin = cat.pos.clone().add(new THREE.Vector3(0, cat.form === 'mech' ? 2.15 : 1.2, 0)).addScaledVector(fwd, 1.3);
      this.spawnProjectile(origin, fwd.clone().multiplyScalar(42), spec.colorNum, power, cat.form === 'mech' ? 0.58 : 0.28, false, cat.form === 'hero' && catId === 'pink');
    } else {
      this.audio.play('attack_slash');
      if (cat.form === 'hero') {
        this.vfx.spawnHeroAttackVfx(cat.pos, cat.yaw, catId, spec.colorNum);
      } else if (cat.form === 'mech') {
        this.vfx.spawnMechAttackVfx(cat.pos, cat.yaw, catId, spec.colorNum);
      } else {
        this.vfx.spawnSlashArc(cat.pos, cat.yaw, spec.colorNum, 0.78);
      }
    }

    // Melee arc hit detection
    const range = cat.form === 'mech' ? 5.8 : cat.form === 'hero' ? 3.8 : 2.6;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dist = e.pos.distanceTo(cat.pos);
      if (dist <= range + (isBossKind(e.kind) ? 2.5 : 0.5)) {
        const dir = e.pos.clone().sub(cat.pos).setY(0).normalize();
        if (dir.dot(fwd) > 0.1 || dist < 2.2) {
          this.damageEnemy(e, power, fwd);
        }
      }
    }
  }

  private spawnProjectile(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    color: number,
    damage: number,
    radius: number,
    fromEnemy: boolean,
    isArrow = false,
    fromBoss = false,
    isMissile = false
  ): void {
    const coreGeo = isArrow
      ? new THREE.CylinderGeometry(radius * 0.22, radius * 0.42, radius * 5.2, 8)
      : new THREE.SphereGeometry(radius * 0.72, 12, 10);
    if (isArrow) coreGeo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(
      coreGeo,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(1.65) })
    );
    const haloGeo = isArrow
      ? new THREE.CylinderGeometry(radius * 0.52, radius * 0.85, radius * 6.0, 8)
      : new THREE.SphereGeometry(radius * 1.45, 12, 10);
    if (isArrow) haloGeo.rotateX(Math.PI / 2);
    const halo = new THREE.Mesh(
      haloGeo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(1.35),
        transparent: true,
        opacity: 0.72,
      })
    );
    mesh.add(halo);
    mesh.position.copy(pos);
    if (isArrow) {
      mesh.lookAt(pos.clone().add(vel));
    }
    this.scene.add(mesh);
    this.projMeshes.push(mesh);
    this.projectiles.push({ pos: pos.clone(), vel, color, damage, radius, life: isMissile ? 2.4 : 1.8, fromEnemy, fromBoss, isMissile });
  }

  private startClashLock(boss: EnemyUnit): boolean {
    if (!this.giantActive || this.activeClash || !boss.alive || !isClashBossKind(boss.kind)) {
      return false;
    }
    const kind: ClashBossKind = boss.kind === 'math_boss' ? 'math' : 'word';
    const bossName = boss.displayName ?? (kind === 'math' ? 'GIANT MATH MONSTER' : 'GIANT WORD MONSTER');

    // Lock Mega Zord and Giant Monster face-to-face holding each other!
    const mid = this.giantPos.clone().add(boss.pos).multiplyScalar(0.5);
    mid.x = THREE.MathUtils.clamp(mid.x, -this.world.bounds + 14, this.world.bounds - 14);
    mid.z = THREE.MathUtils.clamp(mid.z, -this.world.bounds + 14, this.world.bounds - 14);
    const dir = boss.pos.clone().sub(this.giantPos).setY(0);
    if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
    dir.normalize();

    const lockHalfDist = 3.15;
    this.giantPos.set(mid.x - dir.x * lockHalfDist, 0, mid.z - dir.z * lockHalfDist);
    this.giantPos.y = this.world.getFloorHeightAt(this.giantPos.x, this.giantPos.z, 0.5);
    this.giantVel.set(0, 0, 0);
    this.giantYaw = Math.atan2(dir.x, dir.z);

    boss.pos.set(mid.x + dir.x * lockHalfDist, 0, mid.z + dir.z * lockHalfDist);
    boss.pos.y = this.world.getFloorHeightAt(boss.pos.x, boss.pos.z, 0.5);
    boss.vel.set(0, 0, 0);
    boss.yaw = Math.atan2(-dir.x, -dir.z);
    boss.clashAnimAction = 'clash_lock';

    // Clear enemy projectiles during the clash lock
    for (const pm of this.projMeshes) this.scene.remove(pm);
    this.projMeshes = [];
    this.projectiles = [];
    this.laserTimer = 0;
    this.laserChargeTimer = 0;
    this.laserBeamMesh.visible = false;
    this.laserChargeOrb.visible = false;

    this.activeClash = createClashQteState(kind, boss.id, bossName, Math.random, this.lastWordUsed);
    if (this.activeClash.word) {
      this.lastWordUsed = this.activeClash.word.word;
    }
    this.clashBoss = boss;
    this.clashResolveTimer = 0;
    this.clashSparkAccum = 0;

    this.audio.play('combine', 0.85);
    this.audio.play('hit', 0.9);
    this.cameraShake = 0.95;
    const clashPoint = mid.clone().add(new THREE.Vector3(0, 5.2, 0));
    this.vfx.spawnImpactBurst(clashPoint, 0xffd83b, 22, 2.0);
    this.vfx.spawnComicCallout(clashPoint.clone().add(new THREE.Vector3(0, 2.8, 0)), 'STRENGTH LOCK!', '#ffd83b', 1.6);
    this.triggerActionFlash(clashPoint, 0xffd83b, 95, 0.45);

    // Cut immediately to dramatic kaiju side-profile grapple framing (facing open central park)
    const desiredCam = this.computeClashCameraPos(mid, dir, 0);
    this.camera1.position.copy(desiredCam);
    this.camera1.lookAt(mid.x, mid.y + 4.3, mid.z);

    this.syncUi();
    return true;
  }

  private computeClashCameraPos(mid: THREE.Vector3, dir: THREE.Vector3, sway: number): THREE.Vector3 {
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    // Prefer the side facing toward the open center plaza (0,0,0) so buildings/trees stay behind the giants
    if (side.x * -mid.x + side.z * -mid.z < 0) {
      side.negate();
    }
    return mid
      .clone()
      .addScaledVector(side, 18.8)
      .addScaledVector(dir, sway)
      .add(new THREE.Vector3(0, 7.4, 0));
  }

  private applyMegaZordDamage(dmg: number, breakOnZero = true): void {
    this.giantHp = Math.max(0, this.giantHp - dmg);
    this.cameraShake = Math.max(this.cameraShake, dmg >= 100 ? 1.35 : 0.72);
    this.audio.play(dmg >= 100 ? 'explosion' : 'hit', 0.9);
    const hitPt = this.giantPos.clone().add(new THREE.Vector3(0, 5.6, 0));
    this.vfx.spawnImpactBurst(hitPt, 0xff3b5c, dmg >= 100 ? 28 : 14, dmg >= 100 ? 2.2 : 1.3);
    this.vfx.spawnComicCallout(
      hitPt.clone().add(new THREE.Vector3(0, 2.2, 0)),
      dmg >= 100 ? `-${dmg} BIG HIT!` : `-${dmg} HP!`,
      '#ff4d6d',
      dmg >= 100 ? 1.55 : 1.18
    );

    if (breakOnZero && this.giantHp <= 0) {
      if (this.activeClash) {
        this.finishClashLock(false, 4.5);
        this.applySingleZordLossDamage(28);
        this.startBreakApartSequence(true);
      } else {
        this.lives = Math.max(0, this.lives - 1);
        if (this.lives <= 0) {
          this.victory = false;
          this.screen = 'gameover';
          this.persistProgress();
          this.syncTouchGamepad();
          this.syncUi();
        } else {
          this.giantHp = this.giantMaxHp;
          this.startBreakApartSequence(true);
        }
      }
    }
  }

  private applySingleZordLossDamage(dmg: number): void {
    for (const id of CAT_ORDER) {
      const c = this.cats.get(id)!;
      c.hp = Math.max(Math.round(c.maxHp * 0.25), c.hp - dmg);
    }
  }

  private startBossDestructionSequence(boss: EnemyUnit): void {
    const knockDir = boss.pos.clone().sub(this.giantPos).setY(0);
    if (knockDir.lengthSq() < 0.01) knockDir.set(0, 0, -1);
    knockDir.normalize();

    this.destroyingBoss = {
      boss,
      timer: 0,
      duration: DESTRUCTION_TOTAL_DURATION,
      burstAccum: 0,
      beamAccum: 0,
      stage: 0,
      detonated: false,
      afterglowFired: false,
      basePos: boss.pos.clone(),
      knockDir,
    };

    const accent = boss.kind === 'math_boss' ? 0xa8ff3e : 0xff9f1c;
    const hitPt = boss.pos.clone().add(new THREE.Vector3(0, 5.4, 0));
    this.audio.play('rescue', 0.95);
    this.audio.play('explosion', 0.9);
    this.cameraShake = 1.45;
    this.comicGradePass.uniforms.uImpactPulse.value = 0.95;
    this.vfx.spawnImpactBurst(hitPt, 0xffd83b, 36, 3.0);
    this.vfx.spawnImpactBurst(hitPt, accent, 24, 2.4);
    this.vfx.spawnShockwaveDome(hitPt, 0xffffff, accent, 1.0, 9.5, 0.48);
    this.vfx.spawnMeltdownSurge(hitPt, accent, 0);
    this.vfx.spawnComicCallout(hitPt.clone().add(new THREE.Vector3(0, 3.2, 0)), 'MEGA FINISHER!', '#78ff9b', 1.85);
    this.triggerActionFlash(hitPt, 0xffd83b, 140, 0.55);
  }

  private stepBossDestruction(dt: number): void {
    const seq = this.destroyingBoss;
    if (!seq) return;
    seq.timer += dt;
    seq.burstAccum += dt;
    seq.beamAccum += dt;
    const { boss } = seq;
    const t = seq.timer;
    const sample = evaluateDestructionTimeline(t, seq.detonated);
    const accent = boss.kind === 'math_boss' ? 0xa8ff3e : 0xff9f1c;
    const accentHex = boss.kind === 'math_boss' ? '#a8ff3e' : '#ff9f1c';
    const mesh = this.enemyMeshes.get(boss.id);
    const shadow = this.enemyShadows.get(boss.id);

    this.giantAnimTime += dt;
    boss.animTime += dt * 2.1;

    // Mega Zord heroic finisher pose during destruction
    animateCharacterModel(
      this.giantGroup,
      'giant',
      this.giantAnimTime,
      0,
      sample.phase === 'impact_freeze' || sample.phase === 'beam_overload' ? 0.95 : 0,
      true,
      0,
      false,
      undefined,
      0,
      sample.phase === 'impact_freeze' ? 'punch' : 'combine_pose'
    );

    // Prismatic finisher beam pulsing from Mega Zord Chest Lion Core into the overloading monster!
    if (sample.finisherBeamIntensity > 0.15 && seq.beamAccum >= 0.09) {
      seq.beamAccum = 0;
      const fwd = new THREE.Vector3(Math.sin(this.giantYaw), 0, Math.cos(this.giantYaw));
      const beamOrigin = this.giantPos.clone().add(new THREE.Vector3(0, 5.75, 0)).addScaledVector(fwd, 1.9);
      const beamTarget = boss.pos.clone().add(new THREE.Vector3(0, 4.8 + sample.bossLiftY * 0.5, 0));
      this.vfx.spawnFinisherEnergyBeam(beamOrigin, beamTarget, seq.stage % 2 === 0 ? 0x48f0ff : accent);
    }

    if (!seq.detonated && !sample.shouldDetonateNova && mesh) {
      // Stage 0 -> 1: Blast knockback + dazzling cascading shockwave meltdown!
      const meltdownP = sample.meltdownIntensity;
      const shakeAmp = 0.28 + meltdownP * 1.05;

      boss.pos.copy(seq.basePos).addScaledVector(seq.knockDir, sample.knockbackProgress * 5.6);
      this.world.resolveHorizontalCollision(boss.pos, 2.8, 9.5, true);
      const floorY = this.world.getFloorHeightAt(boss.pos.x, boss.pos.z, 0.5);
      boss.pos.y = floorY;

      mesh.position.set(
        boss.pos.x + (Math.random() - 0.5) * shakeAmp,
        floorY + sample.bossLiftY,
        boss.pos.z + (Math.random() - 0.5) * shakeAmp
      );
      mesh.rotation.set(
        -meltdownP * 0.42 + (Math.random() - 0.5) * 0.09,
        boss.yaw + Math.sin(t * 20) * 0.18 * meltdownP,
        Math.cos(t * 23) * 0.15 * meltdownP
      );
      mesh.scale.setScalar(sample.bossScalePulse);
      animateGiantMonster(mesh, boss.animTime, 0, 'hurt', 1.0);
      if (shadow) shadow.position.set(boss.pos.x, floorY + 0.03, boss.pos.z);

      // Escalating shockwave surges & chain explosions ripping across the giant monster!
      const burstInterval = meltdownP > 0.5 ? 0.14 : 0.18;
      if (seq.burstAccum >= burstInterval) {
        seq.burstAccum = 0;
        const rx = (Math.random() - 0.5) * 4.6;
        const ry = 2.0 + Math.random() * 6.8;
        const rz = (Math.random() - 0.5) * 4.6;
        const blastPt = boss.pos.clone().add(new THREE.Vector3(rx, ry, rz));
        this.vfx.spawnMeltdownSurge(blastPt, accent, seq.stage + 1);
        this.vfx.spawnImpactBurst(blastPt, seq.stage % 2 === 0 ? 0xff6229 : accent, 18, 2.1);
        this.vfx.spawnSmokePlume(blastPt, 3, 2.0, true);
        this.vfx.spawnPhysicsDebris(blastPt, accent, 6, 1.35, 1.5);
        this.vfx.spawnLightningArc(
          boss.pos.clone().add(new THREE.Vector3(0, 4.8, 0)),
          blastPt.clone().add(new THREE.Vector3(rx * 1.6, 2.4, rz * 1.6)),
          seq.stage % 2 === 0 ? 0xffd83b : 0x48f0ff,
          0.25
        );
        this.audio.play(seq.stage % 2 === 0 ? 'explosion' : 'hit', 0.78);
        this.cameraShake = Math.max(this.cameraShake, sample.cameraShake);
        this.triggerActionFlash(blastPt, seq.stage % 2 === 0 ? 0xffa62b : accent, 82, 0.18);
        if (seq.stage === 2) {
          this.vfx.spawnComicCallout(boss.pos.clone().add(new THREE.Vector3(0, 10.2, 0)), 'OVERLOAD!', '#ff6229', 1.65);
        } else if (seq.stage === 6) {
          this.vfx.spawnComicCallout(boss.pos.clone().add(new THREE.Vector3(0, 10.9, 0)), 'KA-BOOM!', accentHex, 1.85);
        }
        seq.stage += 1;
      }
    } else if (sample.shouldDetonateNova) {
      // Stage 2: COLOSSAL FINAL SUPERNOVA VICTORY DETONATION!
      seq.detonated = true;
      seq.stage = 99;
      boss.hp = 0;
      boss.alive = false;
      if (mesh) {
        mesh.visible = false;
        mesh.scale.setScalar(1.0);
        mesh.rotation.set(0, boss.yaw, 0);
      }
      if (shadow) shadow.visible = false;

      this.vfx.spawnMonsterDestructionNova(boss.pos, accent, 0xffd83b);
      this.vfx.spawnGiantStomp(boss.pos, 3.0);
      this.vfx.spawnComicCallout(boss.pos.clone().add(new THREE.Vector3(0, 11.6, 0)), 'OBLITERATED!', '#ffd83b', 2.1);
      this.triggerActionFlash(boss.pos.clone().add(new THREE.Vector3(0, 6.2, 0)), 0xffd83b, 95, 0.72);
      this.comicGradePass.uniforms.uImpactPulse.value = 0.58;
      this.cameraShake = sample.cameraShake;
      this.audio.play('explosion', 1.0);
      this.audio.play('rescue', 1.0);

      this.enemiesDefeated += 1;
      this.score += 1000;
      if (isClashBossKind(boss.kind)) {
        scheduleNextGiantSpawn(this.giantSpawner, boss.kind);
      }
      this.showToast(`${boss.displayName ?? 'GIANT MONSTER'} DESTROYED! +1000`);
    } else if (seq.detonated && !seq.afterglowFired && sample.phase === 'victory_afterglow') {
      // Stage 3: Celebratory rainbow-gold skyward firework halo & stardust afterglow!
      seq.afterglowFired = true;
      this.vfx.spawnVictoryAfterglowBurst(boss.pos, accent);
      this.audio.play('rescue', 0.85);
    }

    if (sample.isComplete) {
      this.destroyingBoss = null;
      this.checkVictory();
      this.syncUi();
    }
  }

  private handleClashOutcome(res: ClashActionResult): void {
    if (!this.activeClash || !this.clashBoss) return;

    if (res.outcome === 'wrong') {
      this.applyMegaZordDamage(res.zordDamage, true);
      this.syncUi();
      return;
    }

    if (res.outcome === 'win') {
      this.clashBoss.clashAnimAction = 'hurt';
      this.clashBoss.clashAnimTimer = 0.55;
      this.audio.play('rescue', 0.9);
      this.cameraShake = 1.1;
      const hitPt = this.clashBoss.pos.clone().add(new THREE.Vector3(0, 5.5, 0));
      this.vfx.spawnImpactBurst(hitPt, 0xffd83b, 26, 2.3);
      this.vfx.spawnComicCallout(hitPt.clone().add(new THREE.Vector3(0, 2.6, 0)), 'FINAL BLOW!', '#78ff9b', 1.7);
      this.clashResolveTimer = 0.45;
      this.syncUi();
      return;
    }

    if (res.outcome === 'timeout') {
      this.clashBoss.clashAnimAction = 'big_hit';
      this.clashBoss.clashAnimTimer = 0.65;
      // Take heavy damage on Mega Zord AND carry visible damage onto the ejected single zords!
      this.applyMegaZordDamage(res.zordDamage, false);
      this.applySingleZordLossDamage(28);
      this.clashResolveTimer = 0.55;
      this.syncUi();
    }
  }

  private handleMathAnswer(choice: number): void {
    if (!this.activeClash || this.activeClash.status !== 'active') return;
    this.audio.unlock();
    const res = answerMathClash(this.activeClash, choice);
    this.handleClashOutcome(res);
  }

  private handleWordTilePick(tileId: number): void {
    if (!this.activeClash || this.activeClash.status !== 'active') return;
    this.audio.unlock();
    this.audio.play('ui', 0.65);
    const res = pickWordTile(this.activeClash, tileId);
    this.handleClashOutcome(res);
    if (res.outcome === 'placed') this.syncUi();
  }

  private handleWordSlotRemove(slotIndex: number): void {
    if (!this.activeClash || this.activeClash.status !== 'active') return;
    this.audio.unlock();
    this.audio.play('ui', 0.5);
    removeWordSlot(this.activeClash, slotIndex);
    this.syncUi();
  }

  private handleWordClear(): void {
    if (!this.activeClash || this.activeClash.status !== 'active') return;
    this.audio.unlock();
    this.audio.play('ui', 0.5);
    clearWordSlots(this.activeClash);
    this.syncUi();
  }

  private finishClashLock(immediate = false, cooldownSec = 2.8): void {
    if (this.clashBoss) {
      const sepDir = this.clashBoss.pos.clone().sub(this.giantPos).setY(0);
      if (sepDir.lengthSq() < 0.01) sepDir.set(0, 0, -1);
      sepDir.normalize();
      if (!immediate && this.clashBoss.alive) {
        this.clashBoss.pos.addScaledVector(sepDir, 5.5);
        this.world.resolveHorizontalCollision(this.clashBoss.pos, 2.8, 9.5, true);
        this.giantPos.addScaledVector(sepDir, -4.5);
        this.world.resolveHorizontalCollision(this.giantPos, 3.2, 10, true);
      }
      this.clashBoss.lockCooldown = cooldownSec;
      if (this.clashBoss.clashAnimAction === 'clash_lock') {
        this.clashBoss.clashAnimAction = 'idle';
      }
    }
    this.activeClash = null;
    this.clashBoss = null;
    this.clashResolveTimer = 0;
    this.syncUi();
  }

  private stepClashLock(dt: number): void {
    if (!this.activeClash || !this.clashBoss) return;

    this.giantAnimTime += dt;
    this.clashBoss.animTime += dt;
    this.clashSparkAccum += dt;

    // Emit continuous clash energy sparks between locked hands
    if (this.clashSparkAccum >= 0.14) {
      this.clashSparkAccum = 0;
      const mid = this.giantPos.clone().add(this.clashBoss.pos).multiplyScalar(0.5);
      mid.y += 5.2;
      this.vfx.spawnImpactBurst(mid, this.activeClash.kind === 'math' ? 0xa8ff3e : 0xffd83b, 6, 1.0);
    }

    // Keep Mega Zord and Monster locked visually in grapple pose
    this.giantGroup.position.copy(this.giantPos);
    this.giantGroup.rotation.y = this.giantYaw;
    animateCharacterModel(
      this.giantGroup,
      'giant',
      this.giantAnimTime,
      0,
      0,
      true,
      0,
      false,
      undefined,
      0,
      'clash_lock'
    );
    const bossMesh = this.enemyMeshes.get(this.clashBoss.id);
    if (bossMesh) {
      bossMesh.position.copy(this.clashBoss.pos);
      bossMesh.rotation.y = this.clashBoss.yaw;
      const action =
        this.activeClash.status === 'won'
          ? 'hurt'
          : this.activeClash.status === 'lost'
            ? 'big_hit'
            : 'clash_lock';
      animateGiantMonster(bossMesh, this.clashBoss.animTime, 0, action, this.activeClash.pushBalance);
    }

    if (this.activeClash.status === 'active') {
      const tickRes = tickClashQte(this.activeClash, dt);
      if (tickRes.outcome === 'timeout') {
        this.handleClashOutcome(tickRes);
      }
    } else {
      this.clashResolveTimer -= dt;
      if (this.clashResolveTimer <= 0) {
        const won = this.activeClash.status === 'won';
        const lost = this.activeClash.status === 'lost';
        const targetBoss = this.clashBoss;
        if (won && targetBoss) {
          this.activeClash = null;
          this.clashBoss = null;
          this.clashResolveTimer = 0;
          this.startBossDestructionSequence(targetBoss);
          this.syncUi();
        } else if (lost) {
          // Exit timed event and shatter Mega Zord apart into 5 single zords in an explosive animation!
          this.finishClashLock(false, 4.5);
          this.startBreakApartSequence(true);
        } else {
          this.finishClashLock(false);
        }
      }
    }
  }

  private damageEnemy(e: EnemyUnit, dmg: number, knockDir: THREE.Vector3, bypassClashShield = false): void {
    if (!e.alive) return;
    if (this.destroyingBoss && this.destroyingBoss.boss.id === e.id) return;

    // Giant Math Monster & Giant Word Monster require the Mega Zord, take normal damage down to 10 HP,
    // and trigger the 60-second Final Strength Lock Timed Event ONLY at 10 HP!
    if (isClashBossKind(e.kind) && !bypassClashShield) {
      if (!this.giantActive) {
        this.audio.play('ui', 0.8);
        const shieldPt = e.pos.clone().add(new THREE.Vector3(0, 5.2, 0));
        this.vfx.spawnImpactBurst(shieldPt, 0x38e8ff, 12, 1.4);
        this.vfx.spawnComicCallout(shieldPt.clone().add(new THREE.Vector3(0, 2.0, 0)), 'NEED MEGA ZORD!', '#38e8ff', 1.35);
        this.showToast(`PRESS [G] TO UNITE MEGA ZORD TO FIGHT ${e.displayName ?? 'GIANT MONSTER'}!`);
        return;
      }

      const hit = computeClashBossHit(e.hp, dmg);
      if (hit.actualDamage > 0) {
        e.hp = hit.nextHp;
        e.hitFlash = 0.22;
        e.vel.addScaledVector(knockDir, 4.2);
        this.audio.play('hit');
        const hitPos = e.pos.clone().add(new THREE.Vector3(0, 4.8, 0));
        this.vfx.spawnImpactBurst(hitPos, e.kind === 'math_boss' ? 0xa8ff3e : 0xffd83b, 14, 1.75);
        const words = ['POW!', 'BAM!', 'SMASH!', 'WHAM!'];
        this.vfx.spawnComicCallout(
          hitPos,
          hit.justReachedThreshold ? '10 HP! FINAL LOCK!' : words[e.id % words.length],
          hit.justReachedThreshold ? '#ff5a36' : '#ffd83b',
          hit.justReachedThreshold ? 1.55 : 1.25
        );
        this.triggerActionFlash(hitPos, 0xffd83b, 38, 0.2);
      }

      if (hit.shouldTriggerClash) {
        if (!this.activeClash && e.lockCooldown <= 0) {
          this.startClashLock(e);
        } else if (e.lockCooldown > 0) {
          this.showToast(`${e.displayName ?? 'GIANT MONSTER'} IS AT ${CLASH_TRIGGER_HP} HP! FINAL LOCK READY SOON!`);
        }
      }
      return;
    }

    const isBoss = isBossKind(e.kind);
    e.hp -= dmg;
    e.hitFlash = 0.2;
    e.vel.addScaledVector(knockDir, isBoss ? 4 : 9);
    this.audio.play('hit');
    const hitPos = e.pos.clone().add(new THREE.Vector3(0, isBoss ? 4.2 : 1.1, 0));
    this.vfx.spawnImpactBurst(hitPos, 0xffd83b, 10, isBoss ? 1.6 : 0.9);
    if ((dmg >= 35 && dmg < 200) || isBoss) {
      const words = ['POW!', 'BAM!', 'SMASH!', 'WHAM!'];
      this.vfx.spawnComicCallout(hitPos, words[e.id % words.length], '#ff5a36', isBoss ? 1.25 : 0.88);
    }
    this.triggerActionFlash(hitPos, 0xffd83b, 32, 0.18);

    if (e.hp <= 0) {
      e.alive = false;
      const m = this.enemyMeshes.get(e.id);
      if (m) m.visible = false;
      const es = this.enemyShadows.get(e.id);
      if (es) es.visible = false;
      this.enemiesDefeated++;
      const pts = isClashBossKind(e.kind) ? 1000 : isBoss ? 500 : 100;
      this.score += pts;
      this.audio.play('explosion');
      this.vfx.spawnImpactBurst(
        e.pos.clone().add(new THREE.Vector3(0, isBoss ? 4.2 : 1.4, 0)),
        0xff6622,
        isBoss ? 32 : 18,
        isBoss ? 2.4 : 1.2
      );
      if (isBoss || dmg < 200) {
        this.vfx.spawnComicCallout(
          e.pos.clone().add(new THREE.Vector3(0, isBoss ? 5.6 : 2.2, 0)),
          isBoss ? 'MEGA KO!' : 'BOOM!',
          '#ffd83b',
          isBoss ? 1.55 : 0.95
        );
      }
      if (isClashBossKind(e.kind)) {
        scheduleNextGiantSpawn(this.giantSpawner, e.kind);
      }
      if (isBoss) {
        this.showToast(`${e.displayName ?? 'MEGA RAT BOSS'} DEFEATED! +${pts}`);
      }
      this.checkVictory();
    }
  }

  private showToast(msg: string): void {
    this.toastText = msg;
    this.toastTimer = 2.6;
  }

  private checkVictory(): void {
    const allRatBossesDown = this.enemies.filter((e) => e.kind === 'boss').every((b) => !b.alive);
    const hasActiveClashBoss = this.enemies.some((e) => e.alive && isClashBossKind(e.kind));
    const totalClashDefeated =
      this.giantSpawner.defeatedKinds.math_boss + this.giantSpawner.defeatedKinds.word_boss;
    if (this.rescuedCount >= this.citizens.length && allRatBossesDown && !hasActiveClashBoss) {
      if (totalClashDefeated === 0) {
        // Trigger one final random Giant Monster showdown before victory!
        this.giantSpawner.nextSpawnTimer = Math.min(this.giantSpawner.nextSpawnTimer, 1.5);
        return;
      }
      this.victory = true;
      this.screen = 'gameover';
      this.persistProgress();
      this.syncTouchGamepad();
      this.syncUi();
    }
  }

  private persistProgress(): void {
    if (this.score > this.bestScore) this.bestScore = this.score;
    saveProgress({
      bestScore: this.bestScore,
      totalRescued: this.rescuedCount,
      totalBossesDefeated: this.enemies.filter((e) => isBossKind(e.kind) && !e.alive).length,
    });
  }

  private syncRendererSize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    if (w === this.lastRenderW && h === this.lastRenderH) return;
    this.lastRenderW = w;
    this.lastRenderH = h;
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.comicGradePass.setSize(w, h);
    this.comicGradePass.uniforms.uTexelSize.value.set(1 / w, 1 / h);
    this.camera1.aspect = w / h;
    this.camera1.updateProjectionMatrix();
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      this.syncRendererSize();
    });

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.paused = true;
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.paused = false;
    });

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      const wasDown = this.keys.has(code);
      this.keys.add(code);
      if (wasDown) return;

      if (code === 'F11') {
        e.preventDefault();
        toggleAppFullscreen();
        return;
      }

      if (code === 'Escape' && this.screen === 'playing') {
        e.preventDefault();
        this.togglePause();
        return;
      }

      if (this.screen === 'title' && (code === 'Enter' || code === 'Space')) {
        e.preventDefault();
        this.startGame('solo');
        return;
      }

      if (this.screen !== 'playing' || this.paused) return;

      this.audio.unlock();

      // Dedicated Strength Lock QTE keyboard controls (blocks normal movement/break-apart keys!)
      if (this.activeClash && this.activeClash.status === 'active') {
        if (this.activeClash.kind === 'math' && this.activeClash.math) {
          const digitMatch = code.match(/^Digit([1-4])$/);
          if (digitMatch) {
            const idx = Number(digitMatch[1]) - 1;
            const choice = this.activeClash.math.choices[idx];
            if (choice !== undefined) this.handleMathAnswer(choice);
          }
        } else if (this.activeClash.kind === 'word') {
          if (code === 'Backspace') {
            e.preventDefault();
            backspaceWordSlot(this.activeClash);
            this.syncUi();
          } else if (code.startsWith('Key') && code.length === 4) {
            const ch = code[3];
            const res = pickWordLetterByChar(this.activeClash, ch);
            this.handleClashOutcome(res);
            if (res.outcome === 'placed') this.syncUi();
          }
        }
        return;
      }

      // P1 triggers
      if (code === 'KeyM') this.morphToggle(1);
      else if (code === 'KeyZ') this.toggleMech(1);
      else if (code === 'KeyG') this.toggleGiantRobot();
      else if (code === 'KeyF') this.triggerAttack(1);
      else if (code === 'Tab') {
        e.preventDefault();
        this.cycleCat(1);
      } else if (code === 'Digit1') this.switchCat('red', 1);
      else if (code === 'Digit2') this.switchCat('blue', 1);
      else if (code === 'Digit3') this.switchCat('yellow', 1);
      else if (code === 'Digit4') this.switchCat('pink', 1);
      else if (code === 'Digit5') this.switchCat('green', 1);

      // P2 Split-Screen & Co-op Giant Robot triggers
      if (this.mode === 'split') {
        if (this.giantActive) {
          if (code === 'KeyI' || code === 'Enter') this.fireGiantLaser();
          else if (code === 'KeyU') this.fireGiantMissiles();
          else if (code === 'KeyO') this.triggerGiantShield();
        } else {
          if (code === 'KeyU') this.morphToggle(2);
          else if (code === 'KeyO') this.toggleMech(2);
          else if (code === 'KeyI' || code === 'Enter') this.triggerAttack(2);
          else if (code === 'KeyP') this.cycleCat(2);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      if (this.screen !== 'playing' || this.paused) return;
      if (e.button === 0 || e.pointerType !== 'mouse') {
        if (this.lookPointerId === null) {
          this.lookPointerId = e.pointerId;
          this.dragLook = true;
          this.lastPointer = { x: e.clientX, y: e.clientY };
        }
      } else if (e.button === 2) {
        this.triggerAttack(1);
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragLook || e.pointerId !== this.lookPointerId || this.screen !== 'playing' || this.paused) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.cam1Yaw -= dx * 0.006;
      this.cam1Pitch = Math.max(0.05, Math.min(1.05, this.cam1Pitch + dy * 0.005));
    });
    const endLook = (e: PointerEvent) => {
      if (e.pointerId === this.lookPointerId) {
        this.lookPointerId = null;
        this.dragLook = false;
      }
    };
    window.addEventListener('pointerup', endLook);
    window.addEventListener('pointercancel', endLook);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private syncTouchGamepad(): void {
    const p1 = this.cats.get(this.p1Cat);
    const spec1 = CAT_SPECS[this.p1Cat];
    this.touch.updateState(
      this.screen === 'playing' && !this.paused,
      p1?.form === 'mech',
      this.giantActive,
      spec1.canFlyInMech,
      this.getMechsReadyCount()
    );
  }

  private loop(timeMs: number): void {
    this.timer.update(timeMs);
    const rawDt = Math.min(0.05, this.timer.getDelta());

    if (this.screen === 'playing') {
      if (!this.paused) {
        this.simAccum += rawDt;
        const step = 1 / 60;
        while (this.simAccum >= step) {
          this.stepSimulation(step);
          this.simAccum -= step;
        }
      } else {
        this.gamepads.poll();
        const pad1 = this.gamepads.getSlot(1);
        if (pad1.startPressed) {
          this.togglePause();
        }
        this.syncUi();
      }
    } else {
      this.gamepads.poll();
      const pad1 = this.gamepads.getSlot(1);
      const pad2 = this.gamepads.getSlot(2);
      if (this.screen === 'title' && (pad1.startPressed || pad1.jumpPressed)) {
        this.startGame(pad2.connected ? 'split' : 'solo');
      } else if (this.screen === 'gameover' && (pad1.startPressed || pad1.jumpPressed)) {
        this.restartGame();
      }
      this.elapsedTime += rawDt;
      advanceDayNight(this.dayNightState, rawDt * 0.5);
      this.applyDayNightVisuals();
      updateSharedModelShaderTime(this.elapsedTime);
      this.world.update(this.elapsedTime, rawDt);

      if (this.screen === 'title') {
        // Main Menu Diorama: Giant Robot standing heroically with all 5 cats sitting on its head and shoulders
        this.giantGroup.visible = true;
        this.giantGroup.position.set(0, 0.28, 17.5);
        this.giantGroup.rotation.set(0, 0, 0);
        this.giantGroup.scale.setScalar(1.0);
        this.giantShadow.visible = true;
        this.giantShadow.position.set(0, 0.305, 17.5);
        this.giantShadow.scale.setScalar(1.0);
        animateCharacterModel(this.giantGroup, 'giant', this.elapsedTime, 0, 0, true, 0, false, undefined, 0, 'none');
        this.giantGroup.updateMatrixWorld(true);

        CAT_ORDER.forEach((id, idx) => {
          const cat = this.cats.get(id)!;
          cat.animTime += rawDt;
          const m = this.catMeshes.get(id)!;
          m.wrap.visible = true;
          m.kitty.visible = true;
          m.hero.visible = false;
          m.mech.visible = false;
          const cs = this.catShadows.get(id);
          if (cs) cs.visible = false;

          const perch = this.titlePerches.get(id);
          if (perch) {
            perch.anchor.getWorldPosition(m.wrap.position);
            m.wrap.rotation.set(0, perch.yaw, 0);
            m.wrap.scale.setScalar(perch.scale);
          }
          animateSittingKitty(m.kitty, cat.animTime, idx * 1.15);
        });

        const aspect = window.innerWidth / Math.max(1, window.innerHeight);
        const isNarrow = window.innerWidth <= 780 || aspect < 1.05;
        const t = timeMs * 0.00028;
        if (isNarrow) {
          const aspectDistBoost = aspect < 0.85 ? (0.85 - aspect) * 18.0 : 0;
          this.camera1.position.set(
            Math.sin(t) * 2.8,
            9.8 + Math.cos(t * 0.7) * 0.35,
            37.5 + aspectDistBoost + Math.cos(t) * 0.8
          );
          this.camera1.lookAt(0, 7.3, 17.5);
        } else {
          // Asymmetric desktop hero framing: place Giant Robot + 5 sitting cats cleanly on the right 60% clear of the left menu column
          this.camera1.position.set(
            -2.4 + Math.sin(t) * 2.4,
            10.2 + Math.cos(t * 0.7) * 0.4,
            32.6 + Math.cos(t) * 0.7
          );
          this.camera1.lookAt(-3.6, 8.2, 17.5);
        }
      } else {
        const t = timeMs * 0.00028;
        this.camera1.position.set(Math.sin(t) * 5.2, 2.4, 30.8 + Math.cos(t) * 1.2);
        this.camera1.lookAt(0, 0.9, 21);
        for (const id of CAT_ORDER) {
          const cat = this.cats.get(id)!;
          cat.animTime += rawDt;
          const m = this.catMeshes.get(id)!;
          animateCharacterModel(m.kitty, 'kitty', cat.animTime, 0.05, 0, true, 0);
        }
      }
      this.syncUi();
    }
    this.renderFrame();

    this.scheduleNextFrame();
  }

  private processGamepadActions(dt: number): void {
    this.gamepads.poll();
    const gp1 = this.gamepads.getSlot(1);
    const gp2 = this.gamepads.getSlot(2);

    if (gp1.connected) {
      if (gp1.startPressed && this.screen === 'playing') {
        this.togglePause();
        return;
      }
      if (Math.abs(gp1.lookX) > 0) this.cam1Yaw -= gp1.lookX * 2.6 * dt;
      if (Math.abs(gp1.lookY) > 0) {
        this.cam1Pitch = Math.max(0.05, Math.min(1.05, this.cam1Pitch + gp1.lookY * 1.8 * dt));
      }
      if (gp1.giantPressed) this.toggleGiantRobot();
      if (this.giantSequence === 'none') {
        if (gp1.morphPressed) this.morphToggle(1);
        if (gp1.mechPressed) this.toggleMech(1);
        if (gp1.switchCatPressed) this.cycleCat(1);
        if (gp1.attackPressed || gp1.specialPressed) this.triggerAttack(1);
      } else if (this.giantActive) {
        if (this.mode === 'split') {
          if (gp1.attackPressed) this.triggerGiantPunch();
          if (gp1.specialPressed) this.triggerGiantPunch();
        } else {
          if (gp1.specialPressed) this.fireGiantLaser();
          if (gp1.attackPressed) this.triggerAttack(1);
          if (gp1.mechPressed) this.fireGiantMissiles();
          if (gp1.morphPressed) this.triggerGiantShield();
        }
      }
    }

    if (this.mode === 'split' && gp2.connected) {
      if (this.giantSequence === 'none') {
        if (Math.abs(gp2.lookX) > 0) this.cam2Yaw -= gp2.lookX * 2.6 * dt;
        if (Math.abs(gp2.lookY) > 0) {
          this.cam2Pitch = Math.max(0.05, Math.min(1.05, this.cam2Pitch + gp2.lookY * 1.8 * dt));
        }
        if (gp2.morphPressed) this.morphToggle(2);
        if (gp2.mechPressed) this.toggleMech(2);
        if (gp2.switchCatPressed) this.cycleCat(2);
        if (gp2.attackPressed || gp2.specialPressed) this.triggerAttack(2);
        if (gp2.giantPressed) this.toggleGiantRobot();
      } else if (this.giantActive) {
        if (gp2.attackPressed || gp2.specialPressed) this.fireGiantLaser();
        if (gp2.morphPressed || gp2.switchCatPressed) this.fireGiantMissiles();
        if (gp2.mechPressed) this.triggerGiantShield();
        if (gp2.giantPressed) this.toggleGiantRobot();
      }
    }
  }

  private resolveActorCollisions(): void {
    const pushApart = (
      a: THREE.Vector3,
      rA: number,
      b: THREE.Vector3,
      rB: number,
      weightA: number,
      weightB: number
    ) => {
      if (Math.abs(a.y - b.y) > 2.2) return;
      const dx = a.x - b.x;
      const dz = a.z - b.z;
      const minD = rA + rB;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const overlap = minD - d;
        const nx = dx / d;
        const nz = dz / d;
        a.x += nx * overlap * weightA;
        a.z += nz * overlap * weightA;
        b.x -= nx * overlap * weightB;
        b.z -= nz * overlap * weightB;
      }
    };

    const catList = Array.from(this.cats.values());
    if (this.giantSequence === 'none') {
      // Cat <-> Cat solid separation
      for (let i = 0; i < catList.length; i++) {
        const a = catList[i];
        const rA = a.form === 'mech' ? 1.55 : 0.55;
        for (let j = i + 1; j < catList.length; j++) {
          const b = catList[j];
          const rB = b.form === 'mech' ? 1.55 : 0.55;
          pushApart(a.pos, rA, b.pos, rB, 0.5, 0.5);
        }
        // Cat <-> Citizen (NPC) solid body
        for (const cit of this.citizens) {
          if (cit.rescued) continue;
          pushApart(a.pos, rA, cit.pos, 0.52, 1.0, 0.0);
        }
        // Cat <-> Enemy solid body
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const rE = isBossKind(e.kind) ? 2.4 : 0.65;
          pushApart(a.pos, rA, e.pos, rE, 0.55, 0.45);
        }
      }
    } else if (this.giantActive) {
      // Giant Robot <-> Enemy solid separation (skip active Strength Lock partner)
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (this.activeClash && e.id === this.activeClash.bossId) continue;
        const rE = isBossKind(e.kind) ? 2.5 : 0.75;
        pushApart(this.giantPos, 3.2, e.pos, rE, 0.15, 0.85);
      }
    }

    // Enemy <-> Enemy separation
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      if (!a.alive) continue;
      const rA = isBossKind(a.kind) ? 2.4 : 0.65;
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j];
        if (!b.alive) continue;
        const rB = isBossKind(b.kind) ? 2.4 : 0.65;
        pushApart(a.pos, rA, b.pos, rB, 0.5, 0.5);
      }
    }
  }

  private stepSimulation(dt: number): void {
    this.elapsedTime += dt;
    updateSharedModelShaderTime(this.elapsedTime);
    this.world.update(this.elapsedTime, dt, (smokePos, withFire) => {
      this.vfx.spawnSmokePlume(smokePos, 2, 1.4, withFire);
    });

    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.4);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = '';
    }
    if (this.actionLightLife > 0) {
      this.actionLightLife = Math.max(0, this.actionLightLife - dt);
      if (this.actionLightLife <= 0) this.actionLight.intensity = 0;
      else this.actionLight.intensity *= Math.max(0.0, 1 - dt * 2.2);
    }
    if (this.comicGradePass.uniforms.uImpactPulse.value > 0) {
      this.comicGradePass.uniforms.uImpactPulse.value = Math.max(
        0,
        this.comicGradePass.uniforms.uImpactPulse.value - dt * 2.6
      );
    }

    // Poll all connected hardware controllers & handle edge-triggered actions
    this.processGamepadActions(dt);

    // Camera keyboard orbit
    if (this.keys.has('KeyQ')) this.cam1Yaw += 2.1 * dt;
    if (this.keys.has('KeyE')) this.cam1Yaw -= 2.1 * dt;
    if (this.mode === 'split' && this.giantSequence === 'none') {
      if (this.keys.has('KeyJ')) this.cam2Yaw += 2.1 * dt;
      if (this.keys.has('KeyL')) this.cam2Yaw -= 2.1 * dt;
    }

    // During active Mega Zord Strength Lock QTE, focus simulation on the grapple & 60s countdown!
    if (this.activeClash) {
      this.stepClashLock(dt);
      this.vfx.update(dt);
      this.syncUi();
      return;
    }

    // During Giant Monster Finisher Destruction Cinematic, run chain explosions & supernova!
    if (this.destroyingBoss) {
      this.stepBossDestruction(dt);
      this.vfx.update(dt);
      this.syncUi();
      return;
    }

    // Update Giant Robot Cinematic, Active Giant Robot, or Individual Cats
    if (this.giantSequence === 'combining' || this.giantSequence === 'breaking') {
      this.stepGiantSequence(dt);
    } else if (this.giantActive) {
      this.stepGiantRobot(dt);
    } else {
      for (const id of CAT_ORDER) {
        this.stepCat(this.cats.get(id)!, dt);
      }
    }

    // Update Enemies
    this.stepEnemies(dt);
    // Random non-simultaneous Giant Math / Word Monster spawner (only during active gameplay)
    if (this.screen === 'playing') {
      const hasActiveClashBoss = this.enemies.some((e) => e.alive && isClashBossKind(e.kind));
      const spawnFocus = this.giantSequence !== 'none' ? this.giantPos : this.cats.get(this.p1Cat)!.pos;
      const spawnEvt = tickGiantSpawner(
        this.giantSpawner,
        dt,
        hasActiveClashBoss,
        spawnFocus.x,
        spawnFocus.z
      );
      if (spawnEvt) {
        this.spawnGiantClashBoss(
          spawnEvt.kind,
          spawnEvt.x,
          spawnEvt.z,
          spawnEvt.yaw,
          spawnEvt.locationLabel
        );
      }
    }
    // Resolve Solid Actor-to-Actor Collisions (Players, AI Cats, NPCs, Enemies)
    this.resolveActorCollisions();
    // Update Projectiles & VFX
    this.stepProjectiles(dt);
    if (this.projectiles.length > 0) {
      const latest = this.projectiles[this.projectiles.length - 1];
      this.projLight.position.copy(latest.pos);
      this.projLight.color.setHex(latest.color);
      this.projLight.intensity = 3.5;
    } else {
      this.projLight.intensity = 0;
    }
    this.vfx.update(dt);
    // Update Collectible Rings & Citizen Rescues
    this.stepWorldInteractions(dt);

    // Advance Day-Night clock and update skybox, ocean, clouds, streetlamps & global ambient lighting
    advanceDayNight(this.dayNightState, dt);
    this.applyDayNightVisuals();

    // Sync sun/moon shadow frustum around active player
    const focusPos = this.giantSequence !== 'none' ? this.giantPos : this.cats.get(this.p1Cat)!.pos;
    this.sunLight.position.set(
      focusPos.x + this.currentKeyOffset.x,
      focusPos.y + this.currentKeyOffset.y,
      focusPos.z + this.currentKeyOffset.z
    );
    this.sunLight.target.position.copy(focusPos);

    // Sync Multiplayer state at ~20Hz
    if (this.mode === 'online') {
      this.netSendAccum += dt;
      if (this.netSendAccum >= 0.05) {
        this.netSendAccum = 0;
        const p1 = this.cats.get(this.p1Cat)!;
        this.net.sendState({
          catId: this.p1Cat,
          form: p1.form,
          x: p1.pos.x,
          y: p1.pos.y,
          z: p1.pos.z,
          yaw: p1.yaw,
          giantActive: this.giantActive,
          score: this.score,
          attackSeq: this.attackSeq,
        });
      }
    }

    this.syncUi();
  }

  private readPlayerInput(slot: 1 | 2): { moveX: number; moveZ: number; jump: boolean; sprint: boolean } {
    let mx = 0;
    let mz = 0;
    let jump = false;
    let sprint = false;

    const gp = this.gamepads.getSlot(slot);

    if (slot === 1) {
      if (this.keys.has('KeyW')) mz -= 1;
      if (this.keys.has('KeyS')) mz += 1;
      if (this.keys.has('KeyA')) mx -= 1;
      if (this.keys.has('KeyD')) mx += 1;
      if (this.mode !== 'split') {
        if (this.keys.has('ArrowUp')) mz -= 1;
        if (this.keys.has('ArrowDown')) mz += 1;
        if (this.keys.has('ArrowLeft')) mx -= 1;
        if (this.keys.has('ArrowRight')) mx += 1;
      }
      jump = this.keys.has('Space');
      sprint = this.keys.has('ShiftLeft') || (this.mode !== 'split' && this.keys.has('ShiftRight'));

      const touchIn = this.touch.getInput();
      mx += touchIn.moveX;
      mz += touchIn.moveZ;
      if (touchIn.jumpHeld) jump = true;
      if (touchIn.sprintHeld) sprint = true;
    } else {
      if (this.keys.has('ArrowUp')) mz -= 1;
      if (this.keys.has('ArrowDown')) mz += 1;
      if (this.keys.has('ArrowLeft')) mx -= 1;
      if (this.keys.has('ArrowRight')) mx += 1;
      jump = this.keys.has('ShiftRight') || this.keys.has('Slash') || this.keys.has('Numpad0');
      sprint = this.keys.has('KeyK');
    }

    if (gp.connected) {
      mx += gp.moveX;
      mz += gp.moveZ;
      if (gp.jumpHeld) jump = true;
      if (gp.sprintHeld) sprint = true;
    }

    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    return { moveX: mx, moveZ: mz, jump, sprint };
  }

  private stepCat(cat: CatAgent, dt: number): void {
    const spec = CAT_SPECS[cat.id];
    cat.animTime += dt;
    if (cat.attackTimer > 0) cat.attackTimer = Math.max(0, cat.attackTimer - dt);
    if (cat.attackCooldown > 0) cat.attackCooldown = Math.max(0, cat.attackCooldown - dt);
    if (cat.morphFlash > 0) cat.morphFlash = Math.max(0, cat.morphFlash - dt);

    const baseSpeed =
      cat.form === 'mech' ? spec.speedMech : cat.form === 'hero' ? spec.speedHero : spec.speedKitty;

    if (cat.controlledBy === 'remote') {
      // Smoothly interpolate remote peer position and facing
      cat.pos.lerp(this.remotePos, 0.30);
      let yawDiff = this.remoteYaw - cat.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      cat.yaw += yawDiff * 0.35;
    } else if (cat.controlledBy === 'p1' || cat.controlledBy === 'p2') {
      const slot = cat.controlledBy === 'p1' ? 1 : 2;
      const yaw = slot === 1 ? this.cam1Yaw : this.cam2Yaw;
      const inp = this.readPlayerInput(slot);
      const speed = baseSpeed * (inp.sprint ? 1.38 : 1.0);

      // Rotate input relative to camera yaw
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);
      const worldX = inp.moveX * cosY + inp.moveZ * sinY;
      const worldZ = -inp.moveX * sinY + inp.moveZ * cosY;

      cat.vel.x = THREE.MathUtils.lerp(cat.vel.x, worldX * speed, 10 * dt);
      cat.vel.z = THREE.MathUtils.lerp(cat.vel.z, worldZ * speed, 10 * dt);

      if (Math.hypot(worldX, worldZ) > 0.15) {
        const targetYaw = Math.atan2(worldX, worldZ);
        let diff = targetYaw - cat.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const yawStep = diff * Math.min(1, 12 * dt);
        cat.yaw += yawStep;
        this.catTurnRate.set(cat.id, THREE.MathUtils.lerp(this.catTurnRate.get(cat.id) ?? 0, diff * 1.4, 0.35));
      }

      // Jump, Parkour Wall-Kick, & Pink Aero Mech Flight
      if (cat.form === 'mech' && spec.canFlyInMech && inp.jump) {
        cat.vel.y = THREE.MathUtils.lerp(cat.vel.y, 12.0, 7 * dt);
        cat.grounded = false;
      } else if (inp.jump && (cat.grounded || cat.wallRunning)) {
        cat.vel.y = spec.jumpPower * (cat.form === 'hero' ? 1.12 : 1.0);
        if (cat.wallRunning) {
          cat.vel.addScaledVector(cat.wallNormal, 10.5);
          cat.wallRunning = false;
        }
        cat.grounded = false;
        this.audio.play('jump');
      }
    } else {
      // AI Squad Buddy follows P1 or attacks nearby enemies!
      const p1 = this.cats.get(this.p1Cat)!;
      let targetPos = new THREE.Vector3(
        p1.pos.x + Math.cos(cat.aiTargetOffsetAngle) * 4.5,
        p1.pos.y,
        p1.pos.z + Math.sin(cat.aiTargetOffsetAngle) * 4.5
      );

      // Assist against nearby enemy
      let nearestEnemy: EnemyUnit | null = null;
      let bestDist = 16;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const d = e.pos.distanceTo(cat.pos);
        if (d < bestDist) {
          bestDist = d;
          nearestEnemy = e;
        }
      }
      if (nearestEnemy) {
        targetPos = nearestEnemy.pos.clone();
        if (bestDist < 3.4 && cat.attackCooldown <= 0) {
          cat.attackTimer = 0.35;
          cat.attackCooldown = 0.9;
          const dir = nearestEnemy.pos.clone().sub(cat.pos).setY(0).normalize();
          this.damageEnemy(nearestEnemy, spec.attackPower * 0.45, dir);
        }
      }

      const toT = targetPos.sub(cat.pos);
      toT.y = 0;
      const dist = toT.length();
      if (dist > 28) {
        cat.pos.set(p1.pos.x + Math.cos(cat.aiTargetOffsetAngle) * 4, p1.pos.y + 1, p1.pos.z + Math.sin(cat.aiTargetOffsetAngle) * 4);
      } else if (dist > 1.8) {
        toT.normalize();
        cat.vel.x = THREE.MathUtils.lerp(cat.vel.x, toT.x * baseSpeed * 0.92, 6 * dt);
        cat.vel.z = THREE.MathUtils.lerp(cat.vel.z, toT.z * baseSpeed * 0.92, 6 * dt);
        cat.yaw = Math.atan2(toT.x, toT.z);
      } else {
        cat.vel.x *= 0.85;
        cat.vel.z *= 0.85;
      }
    }

    // Gravity & Wall-Running Physics
    const gravity = cat.wallRunning ? 7.5 : 28.0;
    cat.vel.y -= gravity * dt;
    if (cat.wallRunning && cat.vel.y < -2.2) cat.vel.y = -2.2;

    cat.pos.addScaledVector(cat.vel, dt);

    // Building Wall Collision & Wall-Run Detection
    const radius = cat.form === 'mech' ? 1.55 : 0.55;
    const height = cat.form === 'mech' ? 3.2 : 1.8;
    const wn = this.world.resolveHorizontalCollision(cat.pos, radius, height);
    const horizSpeed = Math.hypot(cat.vel.x, cat.vel.z);
    if (wn && !cat.grounded && horizSpeed > 5.0 && cat.form !== 'mech') {
      cat.wallRunning = true;
      cat.wallNormal.copy(wn);
    } else {
      cat.wallRunning = false;
    }

    // Floor & Rooftop Grounding
    const wasGrounded = cat.grounded;
    const preLandVelY = cat.vel.y;
    const floorY = this.world.getFloorHeightAt(cat.pos.x, cat.pos.z, cat.pos.y);
    if (cat.pos.y <= floorY) {
      cat.pos.y = floorY;
      cat.vel.y = 0;
      cat.grounded = true;
      cat.wallRunning = false;
      if (!wasGrounded) {
        if (preLandVelY < -6) {
          this.catLandingSquash.set(cat.id, 0.22);
        }
        if (cat.form === 'mech') {
          this.vfx.spawnDustPuff(cat.pos, 0xede8dc, 1.5, 4);
        } else if (preLandVelY < -9) {
          this.vfx.spawnDustPuff(cat.pos, 0xe8edf5, 0.85, 2);
        }
      }
    } else {
      cat.grounded = false;
    }

    // Landing squash-and-stretch recovery
    const prevSquash = this.catLandingSquash.get(cat.id) ?? 0;
    const nextSquash = Math.max(0, prevSquash - dt);
    this.catLandingSquash.set(cat.id, nextSquash);
    const squashAmt = Math.sin((nextSquash / 0.22) * Math.PI) * 0.22;

    // Sync Visual Mesh & Articulation
    const entry = this.catMeshes.get(cat.id)!;
    entry.wrap.position.copy(cat.pos);
    entry.wrap.rotation.y = cat.yaw;
    entry.wrap.rotation.z = cat.wallRunning ? 0.35 : 0;
    const pop = cat.morphFlash > 0 ? 1 + Math.sin((cat.morphFlash / 0.5) * Math.PI) * 0.22 : 1.0;
    entry.wrap.scale.set(pop * (1 + squashAmt * 0.65), pop * (1 - squashAmt), pop * (1 + squashAmt * 0.65));

    // Update grounded contact shadow decal (tracks floor below, fades & narrows with height)
    const cShadow = this.catShadows.get(cat.id);
    if (cShadow) {
      const alt = Math.max(0, cat.pos.y - floorY);
      const baseR = cat.form === 'mech' ? 2.15 : cat.form === 'hero' ? 0.86 : 0.62;
      const heightFade = THREE.MathUtils.clamp(1 - alt * 0.10, 0.22, 1.0);
      cShadow.position.set(cat.pos.x, floorY + 0.025, cat.pos.z);
      cShadow.scale.setScalar(baseR * (0.72 + 0.28 * heightFade));
      (cShadow.material as THREE.MeshBasicMaterial).opacity = 0.90 * heightFade;
    }

    // Glowing Dash / Parkour / Wall-Run Motion Trails!
    if (cat.wallRunning || (horizSpeed > baseSpeed * 0.92 && (cat.controlledBy === 'p1' || cat.controlledBy === 'p2'))) {
      const tAcc = (this.trailAccum.get(cat.id) ?? 0) + dt;
      if (tAcc >= 0.055) {
        this.trailAccum.set(cat.id, 0);
        const dir = new THREE.Vector3(Math.sin(cat.yaw), 0, Math.cos(cat.yaw));
        this.vfx.spawnMotionTrail(cat.pos, dir, spec.colorNum, cat.form === 'mech' ? 1.5 : 0.9);
      } else {
        this.trailAccum.set(cat.id, tAcc);
      }
    }
    if (cat.wallRunning && Math.random() < 0.3) {
      this.vfx.spawnDustPuff(cat.pos.clone().add(new THREE.Vector3(0, 0.4, 0)));
    }
    if (cat.form === 'mech' && (!cat.grounded || horizSpeed > 5.5)) {
      const isDash = !cat.grounded || horizSpeed > baseSpeed * 1.05;
      const thAcc = (this.thrusterAccum.get(cat.id) ?? 0) + dt;
      const thRate = !cat.grounded ? 0.04 : isDash ? 0.048 : 0.085;
      if (thAcc >= thRate) {
        this.thrusterAccum.set(cat.id, 0);
        const backDir = new THREE.Vector3(-Math.sin(cat.yaw), 0, -Math.cos(cat.yaw));
        const right = new THREE.Vector3(Math.cos(cat.yaw), 0, -Math.sin(cat.yaw));
        for (const side of [-1, 1]) {
          const nozzle = cat.pos
            .clone()
            .add(new THREE.Vector3(0, 1.66, 0))
            .addScaledVector(backDir, 1.32)
            .addScaledVector(right, side * 0.42);
          this.vfx.spawnThrusterExhaust(nozzle, backDir, spec.colorNum, !cat.grounded ? 1.25 : isDash ? 1.15 : 0.92, isDash);
        }
      } else {
        this.thrusterAccum.set(cat.id, thAcc);
      }
    }
    if (cat.form === 'mech' && cat.grounded && horizSpeed > 4.0) {
      const curSin = Math.sin(cat.animTime * 9.5);
      const prevSin = this.mechStepPrevSin.get(cat.id) ?? 0;
      if ((prevSin < 0 && curSin >= 0) || (prevSin > 0 && curSin <= 0)) {
        this.vfx.spawnDustPuff(cat.pos, 0xe8e4d8, 1.15, 2);
      }
      this.mechStepPrevSin.set(cat.id, curSin);
    } else if (cat.form === 'kitty' && cat.grounded && horizSpeed > 3.2) {
      const gallopFreq = horizSpeed > baseSpeed * 0.85 ? 13.8 : 12.2;
      const curSin = Math.sin(cat.animTime * gallopFreq);
      const prevSin = this.mechStepPrevSin.get(cat.id) ?? 0;
      if ((prevSin < 0 && curSin >= 0) || (prevSin > 0 && curSin <= 0)) {
        this.vfx.spawnPawStepPuff(cat.pos, spec.colorNum, horizSpeed > baseSpeed * 0.92);
      }
      this.mechStepPrevSin.set(cat.id, curSin);
    } else if (cat.form === 'hero' && cat.grounded && horizSpeed > 4.2) {
      const curSin = Math.sin(cat.animTime * 13.0);
      const prevSin = this.mechStepPrevSin.get(cat.id) ?? 0;
      if ((prevSin < 0 && curSin >= 0) || (prevSin > 0 && curSin <= 0)) {
        this.vfx.spawnHeroStepSpark(cat.pos, spec.colorNum, horizSpeed > baseSpeed * 0.88);
      }
      this.mechStepPrevSin.set(cat.id, curSin);
    }

    entry.kitty.visible = cat.form === 'kitty';
    entry.hero.visible = cat.form === 'hero';
    entry.mech.visible = cat.form === 'mech';

    // Decay smoothed turn rate when not actively turning
    const smoothedTurn = THREE.MathUtils.lerp(this.catTurnRate.get(cat.id) ?? 0, 0, Math.min(1, 6 * dt));
    this.catTurnRate.set(cat.id, smoothedTurn);

    const activeObj = cat.form === 'kitty' ? entry.kitty : cat.form === 'hero' ? entry.hero : entry.mech;
    animateCharacterModel(
      activeObj,
      cat.form,
      cat.animTime,
      horizSpeed / baseSpeed,
      cat.attackTimer,
      cat.grounded,
      cat.vel.y,
      cat.wallRunning,
      cat.id,
      cat.morphFlash,
      'none',
      smoothedTurn
    );
  }

  private stepGiantRobot(dt: number): void {
    this.giantAnimTime += dt;
    if (this.laserCooldown > 0) this.laserCooldown = Math.max(0, this.laserCooldown - dt);
    if (this.giantPunchTimer > 0) this.giantPunchTimer = Math.max(0, this.giantPunchTimer - dt);
    if (this.giantPunchCooldown > 0) this.giantPunchCooldown = Math.max(0, this.giantPunchCooldown - dt);
    if (this.giantMissileCooldown > 0) this.giantMissileCooldown = Math.max(0, this.giantMissileCooldown - dt);
    if (this.giantShieldCooldown > 0) this.giantShieldCooldown = Math.max(0, this.giantShieldCooldown - dt);

    if (this.giantShieldTimer > 0) {
      this.giantShieldTimer = Math.max(0, this.giantShieldTimer - dt);
      this.giantShieldMesh.visible = this.giantShieldTimer > 0;
      this.giantShieldMesh.rotation.y += dt * 1.4;
      this.giantShieldMesh.rotation.x += dt * 0.7;
      const sc = 1.0 + Math.sin(this.giantAnimTime * 12) * 0.04;
      this.giantShieldMesh.scale.setScalar(sc);
    } else {
      this.giantShieldMesh.visible = false;
    }

    // P2 Gunner Independent Turret Aiming in 2P Co-op Giant Robot Mode
    if (this.mode === 'split') {
      let aimX = 0;
      let aimY = 0;
      if (this.keys.has('ArrowLeft')) aimX -= 1;
      if (this.keys.has('ArrowRight')) aimX += 1;
      if (this.keys.has('ArrowUp')) aimY += 1;
      if (this.keys.has('ArrowDown')) aimY -= 1;
      const gp2 = this.gamepads.getSlot(2);
      if (gp2.connected) {
        aimX += gp2.lookX || gp2.moveX;
        aimY -= gp2.lookY || gp2.moveZ;
      }
      this.gunnerYawOffset = THREE.MathUtils.clamp(this.gunnerYawOffset - aimX * 1.85 * dt, -1.1, 1.1);
      this.gunnerPitch = THREE.MathUtils.clamp(this.gunnerPitch + aimY * 1.25 * dt, -0.42, 0.42);
    } else {
      this.gunnerYawOffset = 0;
      this.gunnerPitch = 0;
    }

    if (this.laserChargeTimer > 0) {
      this.laserChargeTimer = Math.max(0, this.laserChargeTimer - dt);
      this.laserChargeOrb.visible = true;
      this.laserBeamMesh.visible = false;
      const chargeP = 1 - this.laserChargeTimer / 0.28;
      const orbScale = 0.55 + chargeP * 1.35 + Math.sin(this.giantAnimTime * 55) * 0.16;
      this.laserChargeOrb.scale.setScalar(orbScale);
      this.beamPulseAccum += dt;
      if (this.beamPulseAccum >= 0.06) {
        this.beamPulseAccum = 0;
        const aimYaw = this.giantYaw + this.gunnerYawOffset;
        const fwd = new THREE.Vector3(Math.sin(aimYaw), 0, Math.cos(aimYaw));
        const muzzleWorld = this.giantPos.clone().add(new THREE.Vector3(0, 7.30, 0)).addScaledVector(fwd, 2.0);
        const chargeCols = [0xe52521, 0x1868e0, 0xf6b818, 0xf0649e, 0x227438];
        const cCol = chargeCols[Math.floor(this.giantAnimTime * 20) % chargeCols.length];
        this.vfx.spawnLaserChargeRing(muzzleWorld, fwd, cCol);
        const arcOrigin = muzzleWorld.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4.5, (Math.random() - 0.5) * 3.5, (Math.random() - 0.5) * 4.5));
        this.vfx.spawnLightningArc(arcOrigin, muzzleWorld, 0xffe468, 0.16);
      }
    } else if (this.laserTimer > 0) {
      this.laserTimer -= dt;
      const active = this.laserTimer > 0;
      this.laserBeamMesh.visible = active;
      this.laserChargeOrb.visible = active;
      this.laserChargeOrb.scale.setScalar(1.35 + Math.sin(this.giantAnimTime * 64) * 0.24);
      this.laserBeamMesh.rotation.y = this.gunnerYawOffset;
      const pulse = 0.98 + Math.sin(this.giantAnimTime * 48) * 0.26;
      this.laserBeamMesh.scale.set(pulse, pulse, 1);
      this.laserHelixMesh.rotation.z += dt * 18.0;
      this.laserHelixMesh2.rotation.z -= dt * 15.0;
      this.beamPulseAccum += dt;
      if (this.beamPulseAccum >= 0.075) {
        this.beamPulseAccum = 0;
        const aimYaw = this.giantYaw + this.gunnerYawOffset;
        const fwd = new THREE.Vector3(Math.sin(aimYaw), 0, Math.cos(aimYaw));
        const muzzleWorld = this.giantPos.clone().add(new THREE.Vector3(0, 7.30, 0)).addScaledVector(fwd, 2.0);
        this.vfx.spawnBeamPulseRing(muzzleWorld, fwd, 0xffe468);
        // Explosive downrange beam impact burst!
        const impactPt = muzzleWorld.clone().addScaledVector(fwd, 26 + Math.random() * 24);
        impactPt.y = Math.max(1.2, impactPt.y - 3.8);
        this.vfx.spawnImpactBurst(impactPt, 0xff8418, 6, 1.35);
        this.actionLight.position.copy(muzzleWorld).addScaledVector(fwd, 10);
      }
    } else {
      this.laserBeamMesh.visible = false;
      this.laserChargeOrb.visible = false;
      this.beamPulseAccum = 0;
    }

    // Giant Robot back thruster trails when jumping/airborne!
    if (this.giantPos.y > 0.35) {
      this.giantThrusterAccum += dt;
      if (this.giantThrusterAccum >= 0.05) {
        this.giantThrusterAccum = 0;
        const backDir = new THREE.Vector3(-Math.sin(this.giantYaw), -0.45, -Math.cos(this.giantYaw)).normalize();
        const right = new THREE.Vector3(Math.cos(this.giantYaw), 0, -Math.sin(this.giantYaw));
        for (const side of [-1, 1]) {
          const thrPos = this.giantPos
            .clone()
            .add(new THREE.Vector3(0, 7.2, 0))
            .addScaledVector(backDir, 1.9)
            .addScaledVector(right, side * 0.9);
          this.vfx.spawnThrusterExhaust(thrPos, backDir, 0x38ecff, 1.65, true);
        }
      }
    }

    const inp = this.readPlayerInput(1);
    const sinY = Math.sin(this.cam1Yaw);
    const cosY = Math.cos(this.cam1Yaw);
    let worldX = inp.moveX * cosY + inp.moveZ * sinY;
    let worldZ = -inp.moveX * sinY + inp.moveZ * cosY;
    let wantJump = inp.jump;

    // Mega Zord Camera Body Control: map real-time body pose to walking, turning, punches & powers!
    if (this.bodyControlEnabled && this.giantActive && !this.activeClash) {
      const bCmd = this.bodyTracker.poll(performance.now(), dt);
      this.lastBodyCommand = bCmd;
      if (bCmd.tracking) {
        // Turn Mega Zord smoothly in the direction the player turns their shoulders/body
        if (Math.abs(bCmd.turnRate) > 0.01) {
          this.giantYaw += bCmd.turnRate * 2.15 * dt;
          // Smoothly glide follow camera behind the turning Mega Zord
          const desiredCamYaw = this.giantYaw + Math.PI;
          let camDiff = desiredCamYaw - this.cam1Yaw;
          while (camDiff > Math.PI) camDiff -= Math.PI * 2;
          while (camDiff < -Math.PI) camDiff += Math.PI * 2;
          this.cam1Yaw += camDiff * Math.min(1, 3.8 * dt);
        }

        // Fake-walk / march in place drives forward locomotion along Mega Zord facing direction
        if (bCmd.walkSpeed > 0.05 && Math.hypot(worldX, worldZ) < 0.1) {
          worldX = Math.sin(this.giantYaw) * bCmd.walkSpeed;
          worldZ = Math.cos(this.giantYaw) * bCmd.walkSpeed;
        }

        // Gesture-triggered Mega Zord powers
        if (bCmd.punchSide) this.triggerGiantPunch(bCmd.punchSide);
        if (bCmd.fireLaser) this.fireGiantLaser();
        if (bCmd.fireMissiles) this.fireGiantMissiles();
        if (bCmd.triggerShield) this.triggerGiantShield();
        if (bCmd.triggerJump) wantJump = true;
      }
    } else {
      this.lastBodyCommand = null;
    }

    const speed = 22;
    this.giantVel.x = THREE.MathUtils.lerp(this.giantVel.x, worldX * speed, 8 * dt);
    this.giantVel.z = THREE.MathUtils.lerp(this.giantVel.z, worldZ * speed, 8 * dt);

    if (Math.hypot(inp.moveX, inp.moveZ) > 0.15) {
      const targetYaw = Math.atan2(worldX, worldZ);
      let diff = targetYaw - this.giantYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.giantYaw += diff * Math.min(1, 8 * dt);
    }

    const wasGiantGrounded = this.giantPos.y <= 0.05;
    this.giantVel.y -= 28 * dt;
    this.giantPos.addScaledVector(this.giantVel, dt);
    // Solid collision against intact buildings while Giant Robot smashes through street props/cars!
    this.world.resolveHorizontalCollision(this.giantPos, 3.2, 11.5, true);

    if (this.giantPos.y <= 0) {
      this.giantPos.y = 0;
      this.giantVel.y = 0;
      if (!wasGiantGrounded) {
        // Seismic Giant Stomp Landing! Damages enemies, buildings, props, and cars!
        this.vfx.spawnGiantStomp(this.giantPos, 1.75);
        this.vfx.spawnImpactBurst(this.giantPos.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xffd83b, 18, 2.1);
        this.vfx.spawnComicCallout(this.giantPos.clone().add(new THREE.Vector3(0, 4.5, 0)), 'STOMP!', '#ffd83b', 1.55);
        this.audio.play('explosion', 0.72);
        this.cameraShake = Math.max(this.cameraShake, 0.95);
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (e.pos.distanceTo(this.giantPos) < 12.0) {
            const dir = e.pos.clone().sub(this.giantPos).setY(0).normalize();
            this.damageEnemy(e, 120, dir);
          }
        }
        this.world.applyDestructionRadius(this.giantPos, 11.5, 130, undefined, this.getDestructionFeedback());
      }
      if (wantJump) {
        this.giantVel.y = 18;
        this.audio.play('jump');
        this.vfx.spawnGiantStomp(this.giantPos, 1.15);
      }
    }

    // Keep P1 & P2 cats synced to Giant Robot position for state & camera
    const p1 = this.cats.get(this.p1Cat)!;
    p1.pos.copy(this.giantPos);
    p1.yaw = this.giantYaw;
    if (this.mode === 'split') {
      const p2 = this.cats.get(this.p2Cat)!;
      p2.pos.copy(this.giantPos);
      p2.yaw = this.giantYaw;
    }

    this.giantGroup.position.copy(this.giantPos);
    this.giantGroup.rotation.y = this.giantYaw;
    const giantFloorY = this.world.getFloorHeightAt(this.giantPos.x, this.giantPos.z, this.giantPos.y + 0.4);
    const giantAlt = Math.max(0, this.giantPos.y - giantFloorY);
    const giantFade = THREE.MathUtils.clamp(1 - giantAlt * 0.05, 0.35, 1.0);
    this.giantShadow.position.set(this.giantPos.x, giantFloorY + 0.03, this.giantPos.z);
    this.giantShadow.scale.setScalar(0.8 + 0.2 * giantFade);
    (this.giantShadow.material as THREE.MeshBasicMaterial).opacity = 0.92 * giantFade;

    const giantHoriz = Math.hypot(this.giantVel.x, this.giantVel.z);
    const spd = giantHoriz / speed;
    if (this.giantPos.y <= 0.05 && giantHoriz > 3.5) {
      // Giant Robot walking crushes street props & cars underfoot!
      const moveDir = new THREE.Vector3(this.giantVel.x, 0, this.giantVel.z).normalize();
      for (const prop of this.world.props) {
        if (prop.destroyed) continue;
        if (Math.hypot(prop.pos.x - this.giantPos.x, prop.pos.z - this.giantPos.z) < 3.6 + prop.radius) {
          this.world.applyDestructionRadius(prop.pos, 1.0, 95, moveDir, this.getDestructionFeedback());
        }
      }

      const curSin = Math.sin(this.giantAnimTime * 6.5);
      if ((this.giantStepPrevSin < 0 && curSin >= 0) || (this.giantStepPrevSin > 0 && curSin <= 0)) {
        const sideSign = curSin >= 0 ? 1 : -1;
        const right = new THREE.Vector3(Math.cos(this.giantYaw), 0, -Math.sin(this.giantYaw));
        const footPos = this.giantPos.clone().addScaledVector(right, sideSign * 1.15);
        this.vfx.spawnGiantStomp(footPos, 0.95);
        this.cameraShake = Math.max(this.cameraShake, 0.20);
      }
      this.giantStepPrevSin = curSin;
    }
    const giantAction: 'none' | 'punch' | 'punch_left' | 'laser_charge' | 'laser_fire' =
      this.laserChargeTimer > 0
        ? 'laser_charge'
        : this.laserTimer > 0
          ? 'laser_fire'
          : this.giantPunchTimer > 0
            ? this.giantPunchSide === 'left'
              ? 'punch_left'
              : 'punch'
            : 'none';
    const atkAnim = this.giantPunchTimer > 0 ? this.giantPunchTimer : this.laserTimer > 0 ? 0.25 : 0;
    animateCharacterModel(
      this.giantGroup,
      'giant',
      this.giantAnimTime,
      spd,
      atkAnim,
      this.giantPos.y <= 0.05,
      this.giantVel.y,
      false,
      undefined,
      0,
      giantAction,
      0,
      this.lastBodyCommand?.mirrorPose,
      dt
    );
  }

  private stepEnemies(dt: number): void {
    const target = this.giantSequence !== 'none' ? this.giantPos : this.cats.get(this.p1Cat)!.pos;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.animTime += dt;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      if (e.lockCooldown > 0) e.lockCooldown = Math.max(0, e.lockCooldown - dt);
      if (e.clashAnimTimer && e.clashAnimTimer > 0) {
        e.clashAnimTimer = Math.max(0, e.clashAnimTimer - dt);
        if (e.clashAnimTimer <= 0) e.clashAnimAction = 'idle';
      }

      const isBoss = isBossKind(e.kind);
      const isClashBoss = isClashBossKind(e.kind);
      const toP = target.clone().sub(e.pos);
      toP.y = 0;
      const dist = toP.length();
      const agroRange = isClashBoss ? 52 : isBoss ? 42 : 24;
      const spd = isClashBoss ? 6.6 : isBoss ? 5.8 : 6.4;
      const stopDist = isClashBoss && this.giantActive ? 3.5 : isBoss ? 5.2 : 2.1;

      if (dist < agroRange && dist > stopDist) {
        toP.normalize();
        e.vel.x = THREE.MathUtils.lerp(e.vel.x, toP.x * spd, 5 * dt);
        e.vel.z = THREE.MathUtils.lerp(e.vel.z, toP.z * spd, 5 * dt);
        e.yaw = Math.atan2(toP.x, toP.z);
      } else {
        e.vel.x *= 0.88;
        e.vel.z *= 0.88;
      }

      // Final Strength Lock QTE triggers on contact ONLY once the Giant Monster is weakened to 10 HP!
      if (
        isClashBoss &&
        this.giantActive &&
        !this.activeClash &&
        !this.destroyingBoss &&
        shouldTriggerClashOnContact(e.hp, e.lockCooldown) &&
        dist < 8.6
      ) {
        this.startClashLock(e);
        return;
      }

      // Standard ranged attacks for grunts & bosses (Giant Math/Word Monsters battle normally above 10 HP!)
      if (!isClashBoss && dist < (isBoss ? 28 : 14) && e.attackCooldown <= 0) {
        e.attackCooldown = isBoss ? 1.8 : 2.2;
        const dir = target.clone().sub(e.pos).normalize();
        const origin = e.pos.clone().add(new THREE.Vector3(0, isBoss ? 4.2 : 1.1, 0));
        this.spawnProjectile(
          origin,
          dir.multiplyScalar(22),
          0xb833ff,
          isBoss ? 18 : 8,
          isBoss ? 0.65 : 0.26,
          true,
          false,
          isBoss
        );
      } else if (isClashBoss && e.hp > CLASH_TRIGGER_HP && dist < 30 && e.attackCooldown <= 0) {
        // Active giant combat blasts while battling the monster down to 10 HP
        e.attackCooldown = this.giantActive ? 2.1 : 2.6;
        const dir = target.clone().sub(e.pos).normalize();
        const origin = e.pos.clone().add(new THREE.Vector3(0, 5.2, 0));
        this.spawnProjectile(
          origin,
          dir.multiplyScalar(this.giantActive ? 23 : 18),
          e.kind === 'math_boss' ? 0xa8ff3e : 0xff9f1c,
          this.giantActive ? 22 : 12,
          0.65,
          true,
          false,
          true
        );
      }

      e.pos.addScaledVector(e.vel, dt);
      this.world.resolveHorizontalCollision(
        e.pos,
        isClashBoss ? 2.8 : isBoss ? 2.1 : 0.6,
        isClashBoss ? 9.5 : isBoss ? 7 : 1.8,
        isBoss
      );
      if (isBoss && Math.hypot(e.vel.x, e.vel.z) > 1.8) {
        const moveDir = new THREE.Vector3(e.vel.x, 0, e.vel.z).normalize();
        for (const prop of this.world.props) {
          if (prop.destroyed) continue;
          if (Math.hypot(prop.pos.x - e.pos.x, prop.pos.z - e.pos.z) < 2.6 + prop.radius) {
            this.world.applyDestructionRadius(prop.pos, 1.2, 85, moveDir, this.getDestructionFeedback());
          }
        }
      }
      const fy = this.world.getFloorHeightAt(e.pos.x, e.pos.z, e.pos.y);
      e.pos.y = fy;

      const mesh = this.enemyMeshes.get(e.id);
      if (mesh) {
        mesh.position.copy(e.pos);
        mesh.rotation.y = e.yaw;
        const speedNorm = Math.min(1, Math.hypot(e.vel.x, e.vel.z) / spd);
        if (isClashBoss) {
          const act = e.clashAnimTimer && e.clashAnimTimer > 0 && e.clashAnimAction
            ? e.clashAnimAction
            : speedNorm > 0.1
              ? 'walk'
              : 'idle';
          animateGiantMonster(mesh, e.animTime, speedNorm, act, 0);
        } else {
          animateCharacterModel(mesh, e.kind as 'grunt' | 'boss', e.animTime, speedNorm, 0, true);
        }
      }
      const es = this.enemyShadows.get(e.id);
      if (es) {
        es.position.set(e.pos.x, fy + 0.025, e.pos.z);
      }
    }
  }

  private stepProjectiles(dt: number): void {
    const p1 = this.cats.get(this.p1Cat)!;
    const p2 = this.mode === 'split' ? this.cats.get(this.p2Cat) : null;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      this.projMeshes[i].position.copy(p.pos);
      if (p.isMissile && Math.random() < 0.65) {
        const backDir = p.vel.clone().normalize().negate();
        this.vfx.spawnMissileTrail(p.pos, backDir, p.color);
      }

      let remove = p.life <= 0 || p.pos.y <= 0.15;

      // Check projectile impact against intact city buildings
      if (!remove) {
        for (const b of this.world.buildings) {
          if (b.destroyed) continue;
          if (
            p.pos.y <= b.h &&
            Math.abs(p.pos.x - b.x) <= b.w * 0.5 + p.radius &&
            Math.abs(p.pos.z - b.z) <= b.d * 0.5 + p.radius
          ) {
            remove = true;
            if (!p.fromBoss && !p.isMissile) {
              this.vfx.spawnImpactBurst(p.pos, p.color, 6, 0.7);
            }
            break;
          }
        }
      }

      if (!remove) {
        if (p.fromEnemy) {
          if (this.giantActive) {
            if (p.pos.distanceTo(this.giantPos.clone().add(new THREE.Vector3(0, 4.5, 0))) < (this.giantShieldTimer > 0 ? 5.8 : 3.4)) {
              if (this.giantShieldTimer > 0) {
                // Energy Aegis Shield reflects the blast!
                p.fromEnemy = false;
                p.vel.multiplyScalar(-1.6);
                p.color = 0x52ebff;
                this.audio.play('morph', 0.5);
                this.vfx.spawnImpactBurst(p.pos, 0x52ebff, 10, 1.1);
              } else {
                this.giantHp = Math.max(10, this.giantHp - p.damage);
                this.cameraShake = Math.max(this.cameraShake, 0.35);
                remove = true;
              }
            }
          } else {
            const hitCat =
              p.pos.distanceTo(p1.pos.clone().add(new THREE.Vector3(0, 0.9, 0))) < 1.2
                ? p1
                : p2 && p.pos.distanceTo(p2.pos.clone().add(new THREE.Vector3(0, 0.9, 0))) < 1.2
                  ? p2
                  : null;
            if (hitCat) {
              hitCat.hp = Math.max(0, hitCat.hp - p.damage);
              this.audio.play('hit');
              remove = true;
              if (hitCat.hp <= 0) {
                this.lives = Math.max(0, this.lives - 1);
                hitCat.hp = hitCat.maxHp;
                hitCat.pos.set(0, 0.28, 24);
                hitCat.vel.set(0, 0, 0);
                this.showToast('HERO RECHARGED AT PLAZA!');
                if (this.lives <= 0) {
                  this.victory = false;
                  this.screen = 'gameover';
                  this.persistProgress();
                  this.syncTouchGamepad();
                  this.syncUi();
                }
              }
            }
          }
        } else {
          for (const e of this.enemies) {
            if (!e.alive) continue;
            const isBoss = isBossKind(e.kind);
            const center = e.pos.clone().add(new THREE.Vector3(0, isBoss ? 4.2 : 1.0, 0));
            if (p.pos.distanceTo(center) < (isBoss ? 3.8 : 1.35) + p.radius) {
              this.damageEnemy(e, p.damage, p.vel.clone().setY(0).normalize());
              remove = true;
              break;
            }
          }
        }
      }

      if (remove) {
        if (p.fromBoss || p.isMissile) {
          const blastDir = p.vel.clone().setY(0).normalize();
          this.vfx.spawnImpactBurst(p.pos, p.color, 14, p.isMissile ? 1.5 : 1.3);
          this.world.applyDestructionRadius(
            p.pos,
            p.isMissile ? 7.5 : 6.0,
            p.isMissile ? 115 : 85,
            blastDir,
            this.getDestructionFeedback()
          );
        }
        this.scene.remove(this.projMeshes[i]);
        this.projMeshes.splice(i, 1);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private stepWorldInteractions(dt: number): void {
    const p1 = this.cats.get(this.p1Cat)!;
    const p2 = this.mode === 'split' ? this.cats.get(this.p2Cat) : null;

    // Collectible Golden Cat Rings
    for (const r of this.world.rings) {
      if (r.collected) continue;
      r.mesh.rotation.y += 2.4 * dt;
      if (
        r.pos.distanceTo(p1.pos) < 3.0 ||
        (p2 && r.pos.distanceTo(p2.pos) < 3.0) ||
        (this.giantActive && r.pos.distanceTo(this.giantPos) < 6.0)
      ) {
        r.collected = true;
        r.mesh.visible = false;
        this.score += 150;
        this.audio.play('rescue');
        this.vfx.spawnImpactBurst(r.pos, 0xffd22e, 14, 1.1);
        this.showToast('GOLDEN CAT RING! +150');
      }
    }

    // Citizen Rescues (keep rooftop citizens grounded, turn to face approaching heroes & animate expressively!)
    const activeHeroPos = this.giantActive ? this.giantPos : p1.pos;
    for (const c of this.citizens) {
      c.animPhase += dt;
      const m = this.citizenMeshes.get(c.id);
      if (m && !c.rescued) {
        const floorY = this.world.getFloorHeightAt(c.pos.x, c.pos.z, c.pos.y + 0.5);
        if (c.pos.y > floorY) {
          c.pos.y = Math.max(floorY, c.pos.y - 18 * dt);
          m.position.copy(c.pos);
          const cs = this.citizenShadows.get(c.id);
          if (cs) cs.position.set(c.pos.x, floorY + 0.025, c.pos.z);
        }
        const hDist = Math.hypot(activeHeroPos.x - c.pos.x, activeHeroPos.z - c.pos.z);
        if (hDist < 24) {
          m.rotation.y = Math.atan2(activeHeroPos.x - c.pos.x, activeHeroPos.z - c.pos.z);
        }
        animateOverhauledCitizen(m, this.elapsedTime, c.animPhase, 'rescue', hDist);
        const reach = this.giantActive ? 7.5 : 3.2;
        if (c.pos.distanceTo(p1.pos) < reach || (p2 && c.pos.distanceTo(p2.pos) < reach)) {
          c.rescued = true;
          if (m) m.visible = false;
          const cs = this.citizenShadows.get(c.id);
          if (cs) cs.visible = false;
          this.rescuedCount++;
          this.score += 200;
          this.audio.play('rescue');
          this.vfx.spawnImpactBurst(c.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x45f585, 16, 1.2);
          this.showToast(`CITIZEN RESCUED (${this.rescuedCount}/${this.citizens.length})! +200`);
          this.checkVictory();
        }
      }
    }

    // Lively Ambient Strolling Townsfolk (stroll sidewalks/park & stop to cheer when heroes pass nearby!)
    for (const ac of this.ambientCitizens) {
      const hDist = Math.hypot(activeHeroPos.x - ac.mesh.position.x, activeHeroPos.z - ac.mesh.position.z);
      if (hDist >= 9.5) {
        ac.t += dt;
        const pose = sampleAmbientCitizenRoute(ac.routeIdx, ac.t);
        ac.mesh.position.set(pose.x, pose.y, pose.z);
        ac.mesh.rotation.y = pose.yaw;
        ac.shadow.position.set(pose.x, pose.y + 0.02, pose.z);
      } else {
        // Pause & turn enthusiastically toward the passing Power Friend or Mega Zord!
        ac.mesh.rotation.y = Math.atan2(
          activeHeroPos.x - ac.mesh.position.x,
          activeHeroPos.z - ac.mesh.position.z
        );
      }
      animateOverhauledCitizen(ac.mesh, this.elapsedTime, ac.phase, 'stroll', hDist);
    }
  }

  private positionFollowCamera(
    cam: THREE.PerspectiveCamera,
    targetPos: THREE.Vector3,
    yaw: number,
    pitch: number,
    dist: number,
    heightOffset: number
  ): void {
    const lookTarget = new THREE.Vector3(targetPos.x, targetPos.y + heightOffset, targetPos.z);
    const horiz = Math.cos(pitch) * dist;
    const vert = Math.sin(pitch) * dist;
    const desired = new THREE.Vector3(
      lookTarget.x + Math.sin(yaw) * horiz,
      lookTarget.y + vert,
      lookTarget.z + Math.cos(yaw) * horiz
    );

    // Clamp camera ray against non-destroyed building boxes so camera never clips inside a wall
    const dir = desired.clone().sub(lookTarget);
    let minT = 1.0;
    for (const b of this.world.buildings) {
      if (b.destroyed) continue;
      const bMinX = b.x - b.w * 0.5 - 0.6;
      const bMaxX = b.x + b.w * 0.5 + 0.6;
      const bMinZ = b.z - b.d * 0.5 - 0.6;
      const bMaxZ = b.z + b.d * 0.5 + 0.6;
      const bMaxY = b.h + 0.4;

      let t0 = 0;
      let t1 = minT;
      const axes: Array<[number, number, number, number]> = [
        [lookTarget.x, dir.x, bMinX, bMaxX],
        [lookTarget.y, dir.y, -1.0, bMaxY],
        [lookTarget.z, dir.z, bMinZ, bMaxZ],
      ];
      let hit = true;
      for (const [o, d, minB, maxB] of axes) {
        if (Math.abs(d) < 1e-6) {
          if (o < minB || o > maxB) {
            hit = false;
            break;
          }
        } else {
          let lo = (minB - o) / d;
          let hi = (maxB - o) / d;
          if (lo > hi) {
            const tmp = lo;
            lo = hi;
            hi = tmp;
          }
          t0 = Math.max(t0, lo);
          t1 = Math.min(t1, hi);
          if (t0 > t1) {
            hit = false;
            break;
          }
        }
      }
      if (hit && t0 > 0.05 && t0 < minT) {
        minT = Math.max(0.22, t0 - 0.05);
      }
    }

    if (minT < 1.0) {
      desired.copy(lookTarget).addScaledVector(dir, minT);
    }
    desired.y = Math.max(0.75, desired.y);

    if (this.snapCameraNextFrame) {
      cam.position.copy(desired);
      this.snapCameraNextFrame = false;
    } else {
      cam.position.lerp(desired, 0.20);
    }
    if (this.cameraShake > 0.01) {
      const sh = this.cameraShake * 0.55;
      cam.position.x += (Math.random() - 0.5) * sh;
      cam.position.y += (Math.random() - 0.5) * sh;
    }
    cam.lookAt(lookTarget);
  }

  private renderFrame(): void {
    this.syncRendererSize();
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);

    // Unified full-screen view whenever Giant Robot is active OR during combining/break-apart cinematics!
    const useSplitScreen = this.screen === 'playing' && this.mode === 'split' && this.giantSequence === 'none';

    if (useSplitScreen) {
      this.reticleScreen.visible = false;
      this.renderer.setScissorTest(true);
      const halfW = Math.floor(w / 2);

      // P1 Left Viewport
      const p1 = this.cats.get(this.p1Cat)!;
      const dist1 = p1.form === 'mech' ? 11.5 : 7.2;
      const h1 = p1.form === 'mech' ? 2.5 : 1.4;
      this.positionFollowCamera(this.camera1, p1.pos, this.cam1Yaw, this.cam1Pitch, dist1, h1);
      this.camera1.aspect = halfW / h;
      this.camera1.updateProjectionMatrix();
      this.renderer.setViewport(0, 0, halfW, h);
      this.renderer.setScissor(0, 0, halfW, h);
      this.renderer.render(this.scene, this.camera1);

      // P2 Right Viewport
      const p2 = this.cats.get(this.p2Cat)!;
      const dist2 = p2.form === 'mech' ? 11.5 : 7.2;
      const h2 = p2.form === 'mech' ? 2.5 : 1.4;
      this.positionFollowCamera(this.camera2, p2.pos, this.cam2Yaw, this.cam2Pitch, dist2, h2);
      this.camera2.aspect = (w - halfW) / h;
      this.camera2.updateProjectionMatrix();
      this.renderer.setViewport(halfW, 0, w - halfW, h);
      this.renderer.setScissor(halfW, 0, w - halfW, h);
      this.renderer.render(this.scene, this.camera2);

      this.renderer.setScissorTest(false);
    } else {
      if (this.screen === 'playing') {
        if (this.activeClash && this.clashBoss) {
          // Dramatic kaiju side-angle grapple framing in upper viewport (above QTE card!)
          const mid = this.giantPos.clone().add(this.clashBoss.pos).multiplyScalar(0.5);
          const dir = this.clashBoss.pos.clone().sub(this.giantPos).setY(0).normalize();
          const sway = Math.sin(this.elapsedTime * 0.9) * 1.1;
          const desiredCam = this.computeClashCameraPos(mid, dir, sway);
          this.camera1.position.lerp(desiredCam, 0.35);
          if (this.cameraShake > 0.01) {
            const sh = this.cameraShake * 0.45;
            this.camera1.position.x += (Math.random() - 0.5) * sh;
            this.camera1.position.y += (Math.random() - 0.5) * sh;
          }
          // Frame full height of both grappling giants cleanly above the QTE card
          this.camera1.lookAt(mid.x, mid.y + 4.3, mid.z);
        } else if (this.destroyingBoss) {
          // Sweeping low-angle dramatic kaiju destruction camera synced with timeline!
          const seq = this.destroyingBoss;
          const bPos = seq.boss.pos;
          const camSample = evaluateDestructionTimeline(seq.timer, seq.detonated);
          const orbitAng = this.giantYaw + camSample.cameraOrbitDeltaRad;
          const desiredCam = new THREE.Vector3(
            bPos.x + Math.sin(orbitAng) * camSample.cameraDistance,
            bPos.y + camSample.cameraHeight,
            bPos.z + Math.cos(orbitAng) * camSample.cameraDistance
          );
          if (this.snapCameraNextFrame) {
            this.camera1.position.copy(desiredCam);
            this.snapCameraNextFrame = false;
          } else {
            this.camera1.position.lerp(desiredCam, 0.24);
          }
          if (this.cameraShake > 0.01) {
            const sh = this.cameraShake * 0.55;
            this.camera1.position.x += (Math.random() - 0.5) * sh;
            this.camera1.position.y += (Math.random() - 0.5) * sh;
          }
          // Frame both Mega Zord and Supernova epicenter cleanly!
          const focusPt = bPos.clone().lerp(this.giantPos, 0.22);
          this.camera1.lookAt(focusPt.x, focusPt.y + 5.4, focusPt.z);
        } else {
          const p1 = this.cats.get(this.p1Cat)!;
          const isSeq = this.giantSequence !== 'none';
          let dist1 = p1.form === 'mech' ? 12.2 : 7.0;
          let h1 = p1.form === 'mech' ? 2.6 : 1.4;
          if (this.giantSequence === 'combining') {
            const t = this.giantSeqTimer;
            if (t < 0.95) {
              dist1 = 27.5;
              h1 = 7.6;
            } else if (t < 2.20) {
              dist1 = 22.5;
              h1 = 8.4;
            } else if (t < 2.82) {
              dist1 = 23.0;
              h1 = 6.4;
            } else {
              dist1 = 24.5;
              h1 = 7.4;
            }
          } else if (this.giantSequence === 'breaking') {
            const t = this.giantSeqTimer;
            dist1 = t < 0.62 ? 22.5 : 27.0;
            h1 = t < 0.62 ? 6.8 : 5.4;
          } else if (this.giantActive) {
            dist1 = 27.5;
            h1 = 6.6;
          }
          this.positionFollowCamera(
            this.camera1,
            isSeq ? this.giantPos : p1.pos,
            this.cam1Yaw,
            this.cam1Pitch,
            dist1,
            h1
          );
        }
      }
      this.camera1.aspect = w / h;
      this.camera1.updateProjectionMatrix();

      // Project P2 Gunner Aim Point to screen coordinates in 2P Co-op Giant Robot mode
      if (this.screen === 'playing' && this.mode === 'split' && this.giantActive && !this.activeClash) {
        const aimYaw = this.giantYaw + this.gunnerYawOffset;
        const aimPt = this.giantPos
          .clone()
          .add(new THREE.Vector3(Math.sin(aimYaw) * 28, 6.2 + this.gunnerPitch * 18, Math.cos(aimYaw) * 28));
        const proj = aimPt.project(this.camera1);
        this.reticleScreen.visible = proj.z < 1;
        this.reticleScreen.x = THREE.MathUtils.clamp((proj.x * 0.5 + 0.5) * w, 40, w - 40);
        this.reticleScreen.y = THREE.MathUtils.clamp((-proj.y * 0.5 + 0.5) * h, 40, h - 40);
      } else {
        this.reticleScreen.visible = false;
      }

      this.renderer.setViewport(0, 0, w, h);
      if (this.isSoftwareGl) {
        this.renderer.render(this.scene, this.camera1);
      } else {
        this.composer.render();
      }
    }
  }

  private syncUi(): void {
    const p1 = this.cats.get(this.p1Cat)!;
    const p2 = this.mode === 'split' ? this.cats.get(this.p2Cat) : undefined;
    const occupants = {} as Record<CatId, 'p1' | 'p2' | 'remote' | 'ai'>;
    const catForms = {} as Record<CatId, FormMode>;
    for (const id of CAT_ORDER) {
      const c = this.cats.get(id)!;
      occupants[id] = c.controlledBy;
      catForms[id] = c.form;
    }
    const focusPos = this.giantSequence !== 'none' ? this.giantPos : p1.pos;
    let activeBoss: EnemyUnit | undefined = this.clashBoss ?? undefined;
    if (!activeBoss) {
      let bestDist = 64;
      for (const e of this.enemies) {
        if (!e.alive || !isBossKind(e.kind)) continue;
        const d = e.pos.distanceTo(focusPos);
        if (d < bestDist) {
          bestDist = d;
          activeBoss = e;
        }
      }
    }

    const controllers = this.gamepads.getConnectedSlots().map((c) => ({
      slot: c.slot,
      label: c.label,
      brand: c.brand,
    }));

    this.ui.update({
      screen: this.screen,
      paused: this.paused,
      victory: this.victory,
      mode: this.mode,
      score: this.score,
      bestScore: this.bestScore,
      lives: this.lives,
      rescued: this.rescuedCount,
      totalCitizens: this.citizens.length,
      enemiesDefeated: this.enemiesDefeated,
      giantActive: this.giantActive,
      giantSequence: this.giantSequence,
      giantHp: this.giantHp,
      giantMaxHp: this.giantMaxHp,
      mechsReadyCount: this.getMechsReadyCount(),
      shieldActive: this.giantShieldTimer > 0,
      missileCooldown: this.giantMissileCooldown,
      reticle: this.reticleScreen,
      bossName: activeBoss?.displayName ?? 'MEGA RAT BOSS',
      bossHp: activeBoss ? activeBoss.hp : 0,
      bossMaxHp: activeBoss ? activeBoss.maxHp : 0,
      bossKind: activeBoss && isBossKind(activeBoss.kind) ? (activeBoss.kind as 'boss' | 'math_boss' | 'word_boss') : undefined,
      clash: this.activeClash,
      laserCooldown: this.laserCooldown,
      controllers,
      catForms,
      p1: {
        catId: this.p1Cat,
        form: p1.form,
        hp: this.giantActive ? this.giantHp : p1.hp,
        maxHp: this.giantActive ? this.giantMaxHp : p1.maxHp,
        wallRunning: p1.wallRunning,
      },
      p2: p2
        ? {
            catId: this.p2Cat,
            form: p2.form,
            hp: this.giantActive ? this.giantHp : p2.hp,
            maxHp: this.giantActive ? this.giantMaxHp : p2.maxHp,
          }
        : undefined,
      occupants,
      muted: this.audio.muted,
      touchMode: this.touch.mode,
      bodyControl: this.bodyTracker.getUiState(this.bodyControlEnabled),
      onlineStatus: this.net.statusText,
      toastText: this.toastText,
      dayNight: {
        timeHours: this.dayNightSample.timeHours,
        timeLabel: this.dayNightSample.timeLabel,
        phase: this.dayNightSample.phase,
        phaseLabel: this.dayNightSample.phaseLabel,
        mode: this.dayNightState.mode,
      },
    });
  }

  private applyDayNightVisuals(): void {
    const s = sampleDayNight(this.dayNightState.timeHours, this.dayNightState.mode);
    this.dayNightSample = s;

    this.currentKeyOffset.set(
      s.keyLightDir[0] * 70,
      s.keyLightDir[1] * 70,
      s.keyLightDir[2] * 70
    );

    this.sunLight.color.setHex(s.sunColorHex);
    this.sunLight.intensity = s.sunIntensity;
    this.hemiLight.color.setHex(s.hemiSkyHex);
    this.hemiLight.groundColor.setHex(s.hemiGroundHex);
    this.hemiLight.intensity = s.hemiIntensity;
    this.rimLight.color.setHex(s.rimColorHex);
    this.rimLight.intensity = s.rimIntensity;
    this.bounceLight.color.setHex(s.bounceColorHex);
    this.bounceLight.intensity = s.bounceIntensity;

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setHex(s.skyMidHex);
    }
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.setHex(s.fogColorHex);
    }

    this.scene.environmentIntensity = s.envIntensity;
    this.renderer.toneMappingExposure = s.exposure;

    for (let i = 0; i < this.streetLampLights.length; i++) {
      this.streetLampLights[i].intensity = s.streetLampIntensity;
    }

    setSharedSunDirection(this.currentKeyOffset);
    this.world?.applyDayNight(s);

    if (this.screen !== 'playing') {
      this.sunLight.position.set(
        this.currentKeyOffset.x,
        this.currentKeyOffset.y,
        this.currentKeyOffset.z + 18
      );
      this.sunLight.target.position.set(0, 0, 18);
    }
  }

  private setDayNightMode(mode: DayNightMode): void {
    this.dayNightState.mode = mode;
    if (mode !== 'auto') {
      this.dayNightState.timeHours = DAY_NIGHT_PRESET_HOURS[mode];
    }
    try {
      localStorage.setItem('pf_day_night_mode', mode);
    } catch {
      // Ignore storage failures
    }
    this.applyDayNightVisuals();
    const labelMap: Record<DayNightMode, string> = {
      auto: 'AUTO DAY-NIGHT CYCLE',
      day: 'BRIGHT MIDDAY SKY',
      sunset: 'GOLDEN HOUR SUNSET',
      night: 'STARLIGHT NIGHT',
      dawn: 'GOLDEN DAWN',
    };
    this.showToast(`SKY: ${labelMap[mode]}`);
    this.syncUi();
    if (this.ready) this.renderFrame();
  }

  private setTimeOfDay(hours: number): void {
    this.dayNightState.timeHours = normalizeHours(hours);
    this.applyDayNightVisuals();
    this.syncUi();
    if (this.ready) this.renderFrame();
  }

  private exposeWindowGame(): void {
    const self = this;
    window.game = {
      get state() {
        const p1 = self.cats.get(self.p1Cat)!;
        const p2 = self.mode === 'split' ? self.cats.get(self.p2Cat) : undefined;
        const destroyed = self.world.getDestroyedCounts();
        return {
          screen: self.screen,
          mode: self.mode,
          score: self.score,
          lives: self.lives,
          rescued: self.rescuedCount,
          totalCitizens: self.citizens.length,
          enemiesDefeated: self.enemiesDefeated,
          giantActive: self.giantActive,
          giantSequence: self.giantSequence,
          giantHp: self.giantHp,
          giantMaxHp: self.giantMaxHp,
          mechsReadyCount: self.getMechsReadyCount(),
          destroyedBuildings: destroyed.buildings,
          destroyedProps: destroyed.props,
          activeClashBosses: self.enemies
            .filter((e) => e.alive && isClashBossKind(e.kind))
            .map((e) => ({
              kind: e.kind as 'math_boss' | 'word_boss',
              x: Number(e.pos.x.toFixed(2)),
              z: Number(e.pos.z.toFixed(2)),
              hp: e.hp,
            })),
          nextGiantSpawnTimer: Number(self.giantSpawner.nextSpawnTimer.toFixed(2)),
          destroyingBoss: !!self.destroyingBoss,
          activeClash: {
            active: !!self.activeClash,
            kind: self.activeClash ? self.activeClash.kind : null,
            bossName: self.activeClash ? self.activeClash.bossName : '',
            timeRemaining: self.activeClash ? Number(self.activeClash.timeRemaining.toFixed(2)) : 0,
            status: self.activeClash ? self.activeClash.status : null,
            wrongCount: self.activeClash ? self.activeClash.wrongCount : 0,
            mathAnswer: self.activeClash?.math?.answer,
            wordTarget: self.activeClash?.word?.word,
          },
          controllers: self.gamepads.getConnectedSlots().map((c) => ({
            slot: c.slot,
            label: c.label,
            brand: c.brand,
          })),
          player: {
            catId: self.p1Cat,
            form: p1.form,
            x: Number(p1.pos.x.toFixed(2)),
            y: Number(p1.pos.y.toFixed(2)),
            z: Number(p1.pos.z.toFixed(2)),
            hp: p1.hp,
            wallRunning: p1.wallRunning,
          },
          p2: p2
            ? {
                catId: self.p2Cat,
                form: p2.form,
                x: Number(p2.pos.x.toFixed(2)),
                y: Number(p2.pos.y.toFixed(2)),
                z: Number(p2.pos.z.toFixed(2)),
              }
            : undefined,
          bodyControl: (() => {
            const ui = self.bodyTracker.getUiState(self.bodyControlEnabled);
            let giantRig:
              | {
                  leftArmDir: [number, number, number];
                  leftForearmDir: [number, number, number];
                  rightArmDir: [number, number, number];
                  rightForearmDir: [number, number, number];
                  leftLegDir: [number, number, number];
                  rightLegDir: [number, number, number];
                  headYaw: number;
                  torsoRoll: number;
                }
              | undefined;
            if (self.giantActive && self.giantGroup) {
              const downVec = (obj: THREE.Object3D | undefined, child?: THREE.Object3D): [number, number, number] => {
                if (!obj) return [0, -1, 0];
                const v = new THREE.Vector3(0, -1, 0);
                if (child) v.applyQuaternion(child.quaternion);
                v.applyQuaternion(obj.quaternion);
                return [Number(v.x.toFixed(2)), Number(v.y.toFixed(2)), Number(v.z.toFixed(2))];
              };
              // Screen-LEFT arm/leg = ArmR/LegR (+X); Screen-RIGHT arm/leg = ArmL/LegL (-X)
              const armLeft = self.giantGroup.getObjectByName('ArmR');
              const foreLeft = self.giantGroup.getObjectByName('ForearmR');
              const armRight = self.giantGroup.getObjectByName('ArmL');
              const foreRight = self.giantGroup.getObjectByName('ForearmL');
              const legLeft = self.giantGroup.getObjectByName('LegR');
              const legRight = self.giantGroup.getObjectByName('LegL');
              const headBone = self.giantGroup.getObjectByName('Head');
              const torsoBone = self.giantGroup.getObjectByName('Torso');
              giantRig = {
                leftArmDir: downVec(armLeft),
                leftForearmDir: downVec(armLeft, foreLeft),
                rightArmDir: downVec(armRight),
                rightForearmDir: downVec(armRight, foreRight),
                leftLegDir: downVec(legLeft),
                rightLegDir: downVec(legRight),
                headYaw: Number((headBone?.rotation.y ?? 0).toFixed(2)),
                torsoRoll: Number((torsoBone?.rotation.z ?? 0).toFixed(2)),
              };
            }
            return {
              enabled: ui.enabled,
              running: ui.running,
              status: ui.status,
              tracking: ui.tracking,
              walkSpeed: Number(ui.walkSpeed.toFixed(3)),
              turnRate: Number(ui.turnRate.toFixed(3)),
              activeGesture: ui.activeGesture,
              gestureLabel: ui.gestureLabel,
              giantRig,
            };
          })(),
          onlineStatus: self.net.statusText,
          dayNight: {
            timeHours: Number(self.dayNightSample.timeHours.toFixed(2)),
            timeLabel: self.dayNightSample.timeLabel,
            phase: self.dayNightSample.phase,
            phaseLabel: self.dayNightSample.phaseLabel,
            mode: self.dayNightState.mode,
            nightMix: Number(self.dayNightSample.nightMix.toFixed(3)),
            sunIntensity: Number(self.dayNightSample.sunIntensity.toFixed(3)),
            hemiIntensity: Number(self.dayNightSample.hemiIntensity.toFixed(3)),
          },
        };
      },
      sim(seconds: number) {
        if (!self.ready) return;
        const steps = Math.max(1, Math.round(seconds * 60));
        for (let i = 0; i < steps; i++) {
          self.stepSimulation(1 / 60);
        }
        self.syncUi();
        if (!self.isSoftwareGl) self.renderFrame();
      },
      pause() {
        self.paused = true;
      },
      resume() {
        self.paused = false;
      },
      startGame(mode?: PlayMode) {
        self.startGame(mode);
      },
      morphToggle(slot?: 1 | 2) {
        self.morphToggle(slot);
      },
      switchCat(catId: CatId, slot?: 1 | 2) {
        return self.switchCat(catId, slot);
      },
      toggleMech(slot?: 1 | 2) {
        self.toggleMech(slot);
      },
      deployAllMechs() {
        self.deployAllMechs();
      },
      toggleGiantRobot() {
        self.toggleGiantRobot();
      },
      fireGiantLaser() {
        self.fireGiantLaser();
      },
      teleportToNearestObjective() {
        const p1 = self.cats.get(self.p1Cat)!;
        const cit = self.citizens.find((c) => !c.rescued);
        if (cit) {
          p1.pos.copy(cit.pos);
          return;
        }
        const boss = self.enemies.find((e) => e.alive);
        if (boss) {
          p1.pos.copy(boss.pos).add(new THREE.Vector3(0, 0, 5));
        }
      },
      teleportToBoss(kind: 'math_boss' | 'word_boss' | 'boss') {
        const boss = self.enemies.find((e) => e.alive && e.kind === kind);
        if (!boss) return;
        const dest = boss.pos.clone().add(new THREE.Vector3(0, 0, 12));
        if (self.giantActive) {
          self.giantPos.copy(dest);
          self.giantYaw = Math.PI;
        } else {
          const p1 = self.cats.get(self.p1Cat)!;
          p1.pos.copy(dest);
          p1.yaw = Math.PI;
        }
      },
      hitActiveClashBoss(damage: number) {
        const boss = self.enemies.find((e) => e.alive && isClashBossKind(e.kind));
        if (!boss) return null;
        const dir = boss.pos.clone().sub(self.giantPos).setY(0);
        if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
        dir.normalize();
        self.damageEnemy(boss, damage, dir, false);
        self.syncUi();
        return boss.hp;
      },
      triggerClashLock(kind: 'math' | 'word') {
        const targetKind: GiantClashBossKind = kind === 'math' ? 'math_boss' : 'word_boss';
        let boss = self.enemies.find((e) => e.alive && e.kind === targetKind) ?? null;
        if (!boss) {
          const refPos = self.giantActive ? self.giantPos : self.cats.get(self.p1Cat)!.pos;
          boss = self.spawnGiantClashBoss(
            targetKind,
            Math.max(-36, Math.min(36, refPos.x)),
            Math.max(-44, Math.min(44, refPos.z - 14)),
            0
          );
        }
        if (!boss) return false;
        // Timed event triggers at 10 HP!
        boss.hp = CLASH_TRIGGER_HP;
        if (!self.giantActive) {
          self.deployAllMechs();
          self.giantSequence = 'active';
          self.giantActive = true;
          self.giantHp = self.giantMaxHp;
          self.giantGroup.visible = true;
          self.giantShadow.visible = true;
          for (const id of CAT_ORDER) {
            const entry = self.catMeshes.get(id)!;
            entry.wrap.visible = false;
            const cs = self.catShadows.get(id);
            if (cs) cs.visible = false;
          }
          self.giantPos.copy(boss.pos).add(new THREE.Vector3(0, 0, 7.5));
        }
        boss.lockCooldown = 0;
        return self.startClashLock(boss);
      },
      answerMathClash(choice: number) {
        self.handleMathAnswer(choice);
      },
      pickWordTile(tileId: number) {
        self.handleWordTilePick(tileId);
      },
      removeWordSlot(slotIndex: number) {
        self.handleWordSlotRemove(slotIndex);
      },
      setBodyControlEnabled(enabled: boolean) {
        self.setBodyControlEnabled(enabled);
      },
      setTimeOfDay(hours: number) {
        self.setTimeOfDay(hours);
      },
      setDayNightMode(mode: DayNightMode) {
        self.setDayNightMode(mode);
      },
      setCameraOrbit(yaw: number, pitch = 0.24) {
        self.cam1Yaw = yaw;
        self.cam1Pitch = pitch;
        self.snapCameraNextFrame = true;
        if (self.ready) self.renderFrame();
      },
      injectBodyPose(opts, dt = 1 / 30) {
        const pose = buildSyntheticPose(opts);
        const cmd = self.bodyTracker.injectSyntheticPose(pose, dt);
        self.lastBodyCommand = cmd;
        if (self.bodyControlEnabled && self.giantActive && !self.activeClash) {
          if (Math.abs(cmd.turnRate) > 0.01) {
            self.giantYaw += cmd.turnRate * 2.15 * dt;
            const desiredCamYaw = self.giantYaw + Math.PI;
            let camDiff = desiredCamYaw - self.cam1Yaw;
            while (camDiff > Math.PI) camDiff -= Math.PI * 2;
            while (camDiff < -Math.PI) camDiff += Math.PI * 2;
            self.cam1Yaw += camDiff * Math.min(1, 3.8 * dt);
          }
          if (cmd.punchSide) self.triggerGiantPunch(cmd.punchSide);
          if (cmd.fireLaser) self.fireGiantLaser();
          if (cmd.fireMissiles) self.fireGiantMissiles();
          if (cmd.triggerShield) self.triggerGiantShield();
          if (cmd.triggerJump && self.giantPos.y <= 0.05) {
            self.giantVel.y = 18;
            self.audio.play('jump');
            self.vfx.spawnGiantStomp(self.giantPos, 1.15);
          }
        }
        self.syncUi();
      },
    };
  }
}

async function boot(): Promise<void> {
  try {
    await document.fonts.ready;
  } catch {
    // Continue if FontFaceSet check fails
  }
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const game = new PowerFriendsGame(canvas);
  await game.init();
}

boot();
