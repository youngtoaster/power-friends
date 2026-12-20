import './art.css';
import {setPortrait} from './portraits';
import {order} from './squad';
import { CAT_ORDER, CAT_SPECS, CatId, FormMode, GiantSequenceState, PlayMode } from './types';
import { isDesktopApp } from './platform';
import { TouchModeSetting } from './touchControls';
import { ClashQteState, createCatHeadSvg, createMonsterHeadSvg } from './clashQte';
import { BodyTrackerUiState } from './bodyTracker';
import type { DayNightMode, DayNightPhase } from './dayNightCycle';

export interface HudSnapshot {
  screen: 'title' | 'playing' | 'gameover';
  paused: boolean;
  victory: boolean;
  mode: PlayMode;
  score: number;
  bestScore: number;
  lives: number;
  rescued: number;
  totalCitizens: number;
  enemiesDefeated: number;
  giantActive: boolean;
  giantSequence: GiantSequenceState;
  giantHp: number;
  giantMaxHp: number;
  mechsReadyCount: number;
  shieldActive: boolean;
  missileCooldown: number;
  reticle?: { x: number; y: number; visible: boolean };
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  bossKind?: 'boss' | 'math_boss' | 'word_boss';
  clash: ClashQteState | null;
  laserCooldown: number;
  controllers: Array<{ slot: number; label: string; brand: string }>;
  catForms: Record<CatId, FormMode>;
  p1: {
    catId: CatId;
    form: FormMode;
    hp: number;
    maxHp: number;
    wallRunning: boolean;
  };
  p2?: {
    catId: CatId;
    form: FormMode;
    hp: number;
    maxHp: number;
  };
  occupants: Record<CatId, 'p1' | 'p2' | 'remote' | 'ai'>;
  muted: boolean;
  touchMode: TouchModeSetting;
  bodyControl: BodyTrackerUiState;
  onlineStatus: string;
  toastText: string;
  dayNight: {
    timeHours: number;
    timeLabel: string;
    phase: DayNightPhase;
    phaseLabel: string;
    mode: DayNightMode;
  };
}

export interface UiCallbacks {
  onStart(mode: PlayMode): void;
  onRestart(): void;
  onReturnToMenu(): void;
  onTogglePause(): void;
  onCycleTouchMode(): void;
  onToggleBodyControl(): void;
  onSetDayNightMode(mode: DayNightMode): void;
  onRecalibrateBodyControl(): void;
  onToggleFullscreen(): void;
  onQuitApp(): void;
  onSwitchCat(catId: CatId): void;
  onMorph(): void;
  onToggleMech(): void;
  onToggleGiant(): void;
  onAttack(): void;
  onToggleMute(): void;
  onStartTabSync(): void;
  onCreateOffer(): Promise<string>;
  onAcceptOffer(code: string): Promise<string>;
  onCompleteHost(code: string): Promise<void>;
  onClashMathAnswer(choice: number): void;
  onClashWordTile(tileId: number): void;
  onClashWordRemoveSlot(slotIndex: number): void;
  onClashWordClear(): void;
}

const ICON_VOLUME_ON = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`;
const ICON_VOLUME_OFF = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
const ICON_MENU = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`;
const ICON_HELP = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
const ICON_SETTINGS = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
const ICON_MAX = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>`;
const ICON_PLAY = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
const ICON_CLOSE = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
const ICON_SUN = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`;
const ICON_MOON = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;

const CHOICE_BTN_CLASSES = ['pf-btn-hero', 'pf-btn-blue', 'pf-btn-emerald', 'pf-btn-magenta'];
const HUD_HERO_TEXT_HEX: Record<CatId, string> = {
  red: '#ff646c',
  blue: '#62c4ff',
  yellow: '#ffe05a',
  pink: '#ff82ce',
  green: '#62f598',
};

function renderPillSwitch(id: string, checked: boolean, ariaLabel: string): string {
  return `
    <button id="${id}" type="button" role="switch" aria-checked="${checked}" aria-label="${ariaLabel}" class="pf-switch">
      <span class="pf-switch-track">
        <span class="pf-switch-knob"></span>
        <span class="pf-switch-label">${checked ? 'ON' : 'OFF'}</span>
      </span>
    </button>
  `;
}

export class GameUI {
  private root: HTMLElement;
  private cb: UiCallbacks;
  private coopOpen = false;
  private controlsOpen = false;
  private settingsOpen = false;
  private offerText = '';
  private answerText = '';
  private lastScreen = '';
  private lastClashRenderKey = '';
  private lastClashWrongCount = 0;

  private titleEl!: HTMLDivElement;
  private hudEl!: HTMLDivElement;
  private pauseEl!: HTMLDivElement;
  private controlsEl!: HTMLDivElement;
  private settingsEl!: HTMLDivElement;
  private bodyPipEl!: HTMLDivElement;
  private bodyPipCanvas!: HTMLCanvasElement;
  private gameoverEl!: HTMLDivElement;
  private coopEl!: HTMLDivElement;
  private splitDividerEl!: HTMLDivElement;
  private reticleEl!: HTMLDivElement;
  private cinemaBannerEl!: HTMLDivElement;
  private clashEl!: HTMLDivElement;

  constructor(root: HTMLElement, cb: UiCallbacks) {
    this.root = root;
    this.cb = cb;
    this.buildDom();
  }

  public getBodyPreviewCanvas(): HTMLCanvasElement | null {
    return this.bodyPipCanvas ?? null;
  }

  public openSettings(open: boolean): void {
    this.settingsOpen = open;
    this.settingsEl.style.display = open ? 'flex' : 'none';
  }

  private buildDom(): void {
    this.root.innerHTML = '';
    const desktop = isDesktopApp();

    // Center split-screen divider
    this.splitDividerEl = document.createElement('div');
    this.splitDividerEl.style.cssText =
      'display:none;position:fixed;top:0;bottom:0;left:50%;width:3px;transform:translateX(-50%);background:rgba(10,16,36,0.9);box-shadow:0 0 12px rgba(255,216,74,0.65);z-index:1;pointer-events:none;transition:opacity 0.25s ease;';
    this.root.appendChild(this.splitDividerEl);

    // P2 Gunner Reticle for 2P Unified Giant Robot Mode
    this.reticleEl = document.createElement('div');
    this.reticleEl.style.cssText =
      'display:none;position:fixed;width:54px;height:54px;transform:translate(-50%,-50%);pointer-events:none;z-index:11;';
    this.reticleEl.innerHTML = `
      <div style="position:absolute;inset:0;border:2px solid #52e8ff;border-radius:50%;box-shadow:0 0 14px rgba(82,232,255,0.8),inset 0 0 8px rgba(82,232,255,0.35);"></div>
      <div style="position:absolute;left:50%;top:50%;width:8px;height:8px;transform:translate(-50%,-50%);background:#ffd84a;border-radius:50%;box-shadow:0 0 8px #ffd84a;"></div>
      <div style="position:absolute;left:50%;top:-19px;transform:translateX(-50%);font-family:'ChakraPetch',sans-serif;font-size:10px;color:#52e8ff;text-shadow:0 1px 4px rgba(0,0,0,0.85);white-space:nowrap;">P2 AIM</div>
    `;
    this.root.appendChild(this.reticleEl);

    // Cinematic Combine / Break-Apart Banner
    this.cinemaBannerEl = document.createElement('div');
    this.cinemaBannerEl.style.cssText =
      'display:none;position:fixed;left:50%;bottom:34px;transform:translateX(-50%);padding:11px 28px;background:linear-gradient(90deg,rgba(224,31,45,0.92),rgba(236,167,18,0.94),rgba(23,98,223,0.92));backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,0.45);border-radius:14px;box-shadow:0 16px 36px rgba(4,8,22,0.58);font-family:"Bangers",sans-serif;font-size:32px;letter-spacing:0.08em;color:#fff;text-shadow:0 2px 6px rgba(0,0,0,0.55);z-index:20;pointer-events:none;white-space:nowrap;';
    this.root.appendChild(this.cinemaBannerEl);

    // =====================================================================
    // MAIN MENU / TITLE SCREEN
    // =====================================================================
    this.titleEl = document.createElement('div');
    this.titleEl.className = 'title-shell';
    this.titleEl.innerHTML = `
      <div class="title-panel">
        <div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;">
          <img src="assets/branding/power_friends_logo.png" alt="POWER FRIENDS" class="pf-logo-img" />
        </div>

        <div class="title-dock">
          <button id="btn-play-solo" data-start="true" class="pf-btn pf-btn-display pf-btn-hero" style="padding:14px 18px;font-size:27px;">
            ${ICON_PLAY}<span>PLAY SOLO</span>
          </button>

          <div class="title-secondary-row">
            <button id="btn-play-split" class="pf-btn pf-btn-blue" style="padding:11px 12px;font-size:13px;">
              2P SPLIT-SCREEN
            </button>
            <button id="btn-play-online" class="pf-btn pf-btn-emerald" style="padding:11px 12px;font-size:13px;">
              ONLINE CO-OP
            </button>
          </div>

          <div style="display:flex;flex-direction:column;gap:5px;padding-top:2px;">
            <div style="display:flex;justify-content:space-between;align-items:center;font-family:'ChakraPetch',sans-serif;font-size:10.5px;letter-spacing:0.08em;color:#adc0e6;">
              <span>SKY &amp; TIME CYCLE</span>
              <span id="title-sky-clock" class="tabular" style="color:#ffd84a;">10:30 AM · Morning</span>
            </div>
            <div id="title-sky-bar" class="pf-seg-group" role="group" aria-label="Time of Day Preset">
              <button type="button" class="pf-seg-btn" data-sky-mode="auto" aria-pressed="true">Auto</button>
              <button type="button" class="pf-seg-btn" data-sky-mode="day" aria-pressed="false">Day</button>
              <button type="button" class="pf-seg-btn" data-sky-mode="sunset" aria-pressed="false">Sunset</button>
              <button type="button" class="pf-seg-btn" data-sky-mode="night" aria-pressed="false">Night</button>
            </div>
          </div>

          <div class="title-utility-row">
            <button id="title-btn-settings" class="pf-btn pf-btn-glass-gold" title="Settings" style="flex:1;padding:8px 10px;font-size:12px;">
              ${ICON_SETTINGS}<span>Settings</span>
            </button>
            <button id="title-btn-controls" class="pf-btn pf-btn-glass" title="Controls" style="flex:1;padding:8px 10px;font-size:12px;">
              ${ICON_HELP}<span>Controls</span>
            </button>
            <button id="title-btn-mute" class="pf-btn pf-btn-glass" title="Toggle Audio" aria-label="Toggle Audio" style="padding:8px 12px;">
              ${ICON_VOLUME_ON}
            </button>
            <button id="title-btn-full" class="pf-btn pf-btn-glass" title="Fullscreen" aria-label="Fullscreen" style="padding:8px 12px;">
              ${ICON_MAX}
            </button>
            ${
              desktop
                ? `<button id="title-btn-quit" class="pf-btn pf-btn-danger" style="padding:8px 11px;font-size:12px;">Quit</button>`
                : ''
            }
          </div>
        </div>

        <div style="display:flex;flex-direction:column;align-items:center;gap:3px;font-family:'ChakraPetch',sans-serif;font-size:11px;text-align:center;text-shadow:0 2px 6px rgba(0,0,0,0.85);">
          <span id="title-controllers" style="color:#96f7be;"></span>
          <span id="title-best" class="tabular" style="color:#ffd84a;"></span>
        </div>
      </div>
    `;
    this.root.appendChild(this.titleEl);

    this.titleEl.querySelector('#btn-play-solo')!.addEventListener('click', () => this.cb.onStart('solo'));
    this.titleEl.querySelector('#btn-play-split')!.addEventListener('click', () => this.cb.onStart('split'));
    this.titleEl.querySelector('#btn-play-online')!.addEventListener('click', () => {
      this.cb.onStart('online');
      this.coopOpen = true;
      this.syncCoopVisibility();
    });
    this.titleEl.querySelector('#title-btn-settings')!.addEventListener('click', () => {
      this.openSettings(!this.settingsOpen);
    });
    this.titleEl.querySelector('#title-btn-controls')!.addEventListener('click', () => {
      this.controlsOpen = !this.controlsOpen;
      this.controlsEl.style.display = this.controlsOpen ? 'flex' : 'none';
    });
    this.titleEl.querySelector('#title-btn-mute')!.addEventListener('click', () => this.cb.onToggleMute());
    this.titleEl.querySelector('#title-btn-full')!.addEventListener('click', () => this.cb.onToggleFullscreen());
    this.titleEl.querySelector('#title-btn-quit')?.addEventListener('click', () => this.cb.onQuitApp());
    this.titleEl.querySelectorAll<HTMLButtonElement>('#title-sky-bar [data-sky-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.skyMode as DayNightMode;
        if (m) this.cb.onSetDayNightMode(m);
      });
    });

    // =====================================================================
    // CONTROLS HELP MODAL
    // =====================================================================
    this.controlsEl = document.createElement('div');
    this.controlsEl.className = 'pf-modal-backdrop';
    this.controlsEl.style.zIndex = '40';
    this.controlsEl.innerHTML = `
      <div class="pf-modal-card" style="padding:22px 24px;max-width:640px;display:flex;flex-direction:column;gap:14px;">
        <div class="pf-modal-header">
          <h2 class="pf-modal-title">HOW TO PLAY</h2>
          <button id="ctrl-close" class="pf-btn pf-btn-danger" style="min-height:40px;padding:6px 14px;font-size:12px;">
            ${ICON_CLOSE}<span>Close</span>
          </button>
        </div>
        <div style="display:grid;gap:10px;font-size:13px;line-height:1.5;color:#dbe6ff;">
          <div class="pf-subcard">
            <div style="font-family:'ChakraPetch',sans-serif;font-size:12px;letter-spacing:0.06em;color:#78ff9b;margin-bottom:5px;">
              GIANT MATH &amp; WORD MONSTERS — STRENGTH LOCK FINISHER
            </div>
            Press <span class="pf-kbd">G</span> to unite all 5 Animal Zords into the Mega Zord. Battle the Giant Math or Word Monster down to <strong>10 HP</strong> and strike to trigger a 1-minute Strength Lock. Answer the math equation or spell the picture word to finish the monster!
          </div>
          <div class="pf-subcard">
            <div style="font-family:'ChakraPetch',sans-serif;font-size:12px;letter-spacing:0.06em;color:#ffd84a;margin-bottom:6px;">
              SOLO &amp; P1 KEYBOARD / MOUSE
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;">
              <span><span class="pf-kbd">WASD</span> Move</span>
              <span><span class="pf-kbd">Shift</span> Sprint</span>
              <span><span class="pf-kbd">Space</span> Jump / Fly</span>
              <span><span class="pf-kbd">F</span> Attack / Laser</span>
              <span><span class="pf-kbd">M</span> Morph</span>
              <span><span class="pf-kbd">Z</span> Animal Zord</span>
              <span><span class="pf-kbd">G</span> Mega Zord</span>
              <span><span class="pf-kbd">1–5</span> Switch Hero</span>
              <span><span class="pf-kbd">Q/E</span> Camera</span>
              <span><span class="pf-kbd">Esc</span> Pause</span>
            </div>
          </div>
          <div class="pf-subcard">
            <div style="font-family:'ChakraPetch',sans-serif;font-size:12px;letter-spacing:0.06em;color:#52e8ff;margin-bottom:6px;">
              2P SPLIT-SCREEN &amp; CONTROLLERS
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;">
              <span><span class="pf-kbd">Arrows</span> P2 Move/Aim</span>
              <span><span class="pf-kbd">R-Shift</span> Jump</span>
              <span><span class="pf-kbd">I</span> Attack/Laser</span>
              <span><span class="pf-kbd">U</span> Morph/Missiles</span>
              <span><span class="pf-kbd">O</span> Zord/Shield</span>
              <span><span class="pf-kbd">P</span> Switch Hero</span>
            </div>
            <div style="margin-top:6px;font-size:12px;color:#9eb5e0;">
              Full plug-and-play support for up to 4 PS5 / Xbox controllers and touch screens.
            </div>
          </div>
        </div>
      </div>
    `;
    this.root.appendChild(this.controlsEl);
    this.controlsEl.querySelector('#ctrl-close')!.addEventListener('click', () => {
      this.controlsOpen = false;
      this.controlsEl.style.display = 'none';
    });

    // =====================================================================
    // SETTINGS MODAL (Sky Day-Night Cycle + Mega Zord Camera Body Control + Audio + Touch)
    // =====================================================================
    this.settingsEl = document.createElement('div');
    this.settingsEl.id = 'settings-modal';
    this.settingsEl.className = 'pf-modal-backdrop';
    this.settingsEl.style.zIndex = '42';
    this.settingsEl.innerHTML = `
      <div class="pf-modal-card" style="padding:22px 24px;max-width:610px;display:flex;flex-direction:column;gap:13px;">
        <div class="pf-modal-header">
          <h2 class="pf-modal-title">SETTINGS</h2>
          <button id="settings-close" class="pf-btn pf-btn-danger" style="min-height:40px;padding:6px 14px;font-size:12px;">
            ${ICON_CLOSE}<span>Close</span>
          </button>
        </div>

        <!-- Day-Night Cycle Control -->
        <div class="pf-subcard" style="display:flex;flex-direction:column;gap:9px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <div>
              <div style="font-family:'ChakraPetch',sans-serif;font-size:13px;color:#ffd84a;letter-spacing:0.05em;">
                DAY-NIGHT SKY &amp; LIGHTING CYCLE
              </div>
              <div style="font-size:12px;color:#adc0e6;">
                Auto-cycles dawn, midday, golden sunset, and starlight night, or lock a favorite sky.
              </div>
            </div>
            <span id="setting-sky-clock" class="tabular" style="font-family:'ChakraPetch',sans-serif;font-size:12px;color:#52e8ff;white-space:nowrap;">10:30 AM</span>
          </div>
          <div id="setting-sky-bar" class="pf-seg-group" style="grid-template-columns:repeat(5,1fr);" role="group" aria-label="Day-Night Sky Mode">
            <button type="button" class="pf-seg-btn" data-sky-mode="auto" aria-pressed="true">Auto</button>
            <button type="button" class="pf-seg-btn" data-sky-mode="dawn" aria-pressed="false">Dawn</button>
            <button type="button" class="pf-seg-btn" data-sky-mode="day" aria-pressed="false">Day</button>
            <button type="button" class="pf-seg-btn" data-sky-mode="sunset" aria-pressed="false">Sunset</button>
            <button type="button" class="pf-seg-btn" data-sky-mode="night" aria-pressed="false">Night</button>
          </div>
        </div>

        <!-- Mega Zord Camera Body Control -->
        <div class="pf-toggle-row">
          <div style="display:flex;flex-direction:column;gap:3px;">
            <label for="setting-body-toggle" style="font-family:'ChakraPetch',sans-serif;font-size:13px;color:#52e8ff;letter-spacing:0.05em;cursor:pointer;">
              MEGA ZORD CAMERA BODY CONTROL
            </label>
            <div style="font-size:12px;color:#b8c9ec;line-height:1.35;">
              Mirrors your arms, hands, walking, and turns 1:1 with the Mega Zord using your camera.
            </div>
          </div>
          ${renderPillSwitch('setting-body-toggle', false, 'Mega Zord Camera Body Control')}
        </div>

        <!-- Body Gesture Reference Grid (Clean Hairline Cards) -->
        <div style="display:flex;flex-direction:column;gap:6px;">
          <div style="font-family:'ChakraPetch',sans-serif;font-size:11px;letter-spacing:0.07em;color:#adc0e6;">
            BODY CONTROL MOVES &amp; GESTURES
          </div>
          <div class="gesture-list">
            <div class="gesture-card">
              <div class="gesture-head" style="color:#62ff8c;"><span class="gesture-dot" style="background:#62ff8c;color:#62ff8c;"></span>March in Place</div>
              <span style="color:#b8c9ec;">Walks Mega Zord forward</span>
            </div>
            <div class="gesture-card">
              <div class="gesture-head" style="color:#52e8ff;"><span class="gesture-dot" style="background:#52e8ff;color:#52e8ff;"></span>Turn or Lean Left / Right</div>
              <span style="color:#b8c9ec;">Steers Mega Zord direction</span>
            </div>
            <div class="gesture-card">
              <div class="gesture-head" style="color:#ff6b52;"><span class="gesture-dot" style="background:#ff6b52;color:#ff6b52;"></span>Move Arms / Throw Punch</div>
              <span style="color:#b8c9ec;">1:1 Arm mirror &amp; Titan Punch</span>
            </div>
            <div class="gesture-card">
              <div class="gesture-head" style="color:#ffd84a;"><span class="gesture-dot" style="background:#ffd84a;color:#ffd84a;"></span>Arms Wide / Push Forward</div>
              <span style="color:#b8c9ec;">Fires Power Chest Laser</span>
            </div>
            <div class="gesture-card">
              <div class="gesture-head" style="color:#ff78c4;"><span class="gesture-dot" style="background:#ff78c4;color:#ff78c4;"></span>Raise Both Hands High</div>
              <span style="color:#b8c9ec;">Launches Shoulder Missiles</span>
            </div>
            <div class="gesture-card">
              <div class="gesture-head" style="color:#78d4ff;"><span class="gesture-dot" style="background:#78d4ff;color:#78d4ff;"></span>Cross Arms / Hop Up</div>
              <span style="color:#b8c9ec;">Aegis Shield / Stomp Jump</span>
            </div>
          </div>
        </div>

        <!-- Sound & Touch Pad Row -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div class="pf-toggle-row" style="padding:10px 13px;">
            <label for="setting-sound-toggle" style="font-family:'ChakraPetch',sans-serif;font-size:13px;color:#eef4ff;cursor:pointer;">SOUND</label>
            ${renderPillSwitch('setting-sound-toggle', true, 'Game Sound')}
          </div>
          <div class="pf-toggle-row" style="padding:10px 13px;">
            <span style="font-family:'ChakraPetch',sans-serif;font-size:13px;color:#eef4ff;">TOUCH PAD</span>
            <button id="setting-touch-cycle" type="button" class="pf-btn pf-btn-glass" style="min-height:38px;padding:5px 14px;font-size:12px;">AUTO</button>
          </div>
        </div>
      </div>
    `;
    this.root.appendChild(this.settingsEl);

    this.settingsEl.querySelector('#settings-close')!.addEventListener('click', () => this.openSettings(false));
    this.settingsEl.querySelector('#setting-body-toggle')!.addEventListener('click', () => this.cb.onToggleBodyControl());
    this.settingsEl.querySelector('#setting-sound-toggle')!.addEventListener('click', () => this.cb.onToggleMute());
    this.settingsEl.querySelector('#setting-touch-cycle')!.addEventListener('click', () => this.cb.onCycleTouchMode());
    this.settingsEl.querySelectorAll<HTMLButtonElement>('#setting-sky-bar [data-sky-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.skyMode as DayNightMode;
        if (m) this.cb.onSetDayNightMode(m);
      });
    });

    // =====================================================================
    // MEGA ZORD CAMERA BODY CONTROL PIP HUD
    // =====================================================================
    this.bodyPipEl = document.createElement('div');
    this.bodyPipEl.id = 'body-control-pip';
    this.bodyPipEl.className = 'body-pip';
    this.bodyPipEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <span style="font-family:'ChakraPetch',sans-serif;font-size:12px;letter-spacing:0.06em;color:#52e8ff;">BODY PILOT CAM</span>
        <span id="body-pip-status" style="font-family:'ChakraPetch',sans-serif;font-size:10px;color:#62ff8c;">ONLINE</span>
      </div>
      <canvas id="body-pip-canvas" class="body-pip-canvas" width="240" height="160"></canvas>
      <div id="body-pip-gesture" style="font-family:'ChakraPetch',sans-serif;font-size:11px;font-weight:700;color:#ffd84a;text-align:center;min-height:15px;">
        READY — MARCH OR PUNCH!
      </div>
      <div class="body-pip-bars">
        <div>
          <span>WALK</span>
          <div class="body-pip-track">
            <div id="body-pip-walk-bar" style="height:100%;width:0%;background:linear-gradient(90deg,#24c95b,#62ff8c);transition:width 0.08s;"></div>
          </div>
        </div>
        <div>
          <span>TURN</span>
          <div class="body-pip-track">
            <div id="body-pip-turn-bar" style="position:absolute;top:0;bottom:0;left:50%;width:0%;background:#52e8ff;"></div>
          </div>
        </div>
      </div>
      <div style="display:flex;gap:6px;">
        <button id="body-pip-recal" type="button" class="pf-btn pf-btn-glass" style="flex:1;min-height:36px;padding:4px 8px;font-size:11px;">Recalibrate</button>
        <button id="body-pip-off" type="button" class="pf-btn pf-btn-danger" style="min-height:36px;padding:4px 10px;font-size:11px;">Off</button>
      </div>
    `;
    this.root.appendChild(this.bodyPipEl);
    this.bodyPipCanvas = this.bodyPipEl.querySelector('#body-pip-canvas') as HTMLCanvasElement;
    this.bodyPipEl.querySelector('#body-pip-recal')!.addEventListener('click', () => this.cb.onRecalibrateBodyControl());
    this.bodyPipEl.querySelector('#body-pip-off')!.addEventListener('click', () => this.cb.onToggleBodyControl());

    // =====================================================================
    // GAMEPLAY HUD
    // =====================================================================
    this.hudEl = document.createElement('div');
    this.hudEl.style.cssText =
      'display:none;position:fixed;inset:0;padding:max(14px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));flex-direction:column;justify-content:space-between;pointer-events:none;z-index:12;';
    this.hudEl.innerHTML = `
      <div class="mission-top" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
        <!-- Top-Left P1 Command Status Card -->
        <div id="hud-p1-card" class="pf-panel hud-hero-card">
          <div style="display:flex;align-items:baseline;justify-content:space-between;gap:10px;">
            <span id="hud-p1-name" style="font-family:'Bangers',sans-serif;font-size:23px;letter-spacing:0.055em;color:#ffd84a;line-height:1;">RED CAT</span>
            <span id="hud-p1-form" style="font-family:'ChakraPetch',sans-serif;font-size:10.5px;color:#82dcff;letter-spacing:0.07em;">ANIMAL FORM</span>
          </div>
          <div class="hud-hp-track">
            <div id="hud-p1-hp" class="hud-hp-fill" style="width:100%;background:linear-gradient(90deg,#1fc762,#62ff96);"></div>
          </div>
          <div class="hud-meta-line tabular">
            <span id="hud-score">SCORE 0</span>
            <span class="hud-meta-sep">·</span>
            <span id="hud-rescue">RESCUE 0/10</span>
            <span class="hud-meta-sep">·</span>
            <span id="hud-lives">LIVES 5</span>
          </div>
          <div id="hud-clock" class="hud-clock-line tabular" style="display:flex;align-items:center;gap:5px;">
            <span id="hud-clock-icon">${ICON_SUN}</span>
            <span id="hud-clock-text">10:30 AM · Morning</span>
          </div>
          <div id="hud-controllers" style="display:none;margin-top:4px;font-family:'ChakraPetch',sans-serif;font-size:10px;color:#78ff9b;"></div>
        </div>

        <!-- Top-Center Objective / Boss Meter -->
        <div class="mission-center" style="display:flex;flex-direction:column;align-items:center;gap:8px;flex:1;max-width:468px;">
          <div id="hud-objective" class="pf-panel" style="padding:7px 15px;font-family:'ChakraPetch',sans-serif;font-size:11.5px;letter-spacing:0.03em;color:#eef5ff;text-align:center;">
            Press [G] to Unite Mega Zord &amp; defeat Giant Math &amp; Word Monsters
          </div>
          <div id="hud-boss-wrap" class="pf-panel" style="display:none;width:100%;max-width:376px;padding:9px 14px;border-color:rgba(255,216,74,0.35);">
            <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;">
              <div id="hud-boss-name" style="font-family:'Bangers',sans-serif;font-size:20px;letter-spacing:0.055em;color:#a8ff3e;line-height:1;">GIANT MATH MONSTER</div>
              <div id="hud-boss-hp-num" class="tabular" style="font-family:'ChakraPetch',sans-serif;font-size:11px;color:#eef3ff;">600 / 600</div>
            </div>
            <div class="hud-hp-track" style="margin-top:5px;">
              <div id="hud-boss-hp" class="hud-hp-fill" style="width:100%;background:linear-gradient(90deg,#7c3aed,#a8ff3e);"></div>
            </div>
          </div>
          <div id="hud-toast" style="display:none;padding:7px 18px;border-radius:12px;background:linear-gradient(180deg,#ffe05a,#eca712);color:#0b1124;font-family:'Bangers',sans-serif;font-size:21px;letter-spacing:0.06em;border:1px solid rgba(255,250,210,0.8);box-shadow:0 12px 26px rgba(4,8,22,0.52);text-align:center;"></div>
        </div>

        <!-- Top-Right Utility Controls & P2 Card -->
        <div class="mission-tools" style="display:flex;flex-direction:column;align-items:flex-end;gap:8px;">
          <div style="display:flex;gap:7px;flex-wrap:wrap;justify-content:flex-end;">
            <button id="btn-coop" class="pf-btn pf-btn-emerald" style="padding:7px 12px;font-size:12px;">Co-op</button>
            <button id="btn-settings-hud" class="pf-btn pf-btn-glass" aria-label="Settings" title="Settings" style="padding:7px 11px;font-size:12px;">
              ${ICON_SETTINGS}
            </button>
            <button id="btn-mute" class="pf-btn pf-btn-glass" aria-label="Toggle Sound" style="padding:7px 11px;font-size:12px;">
              ${ICON_VOLUME_ON}<span>ON</span>
            </button>
            <button id="btn-pause" class="pf-btn pf-btn-glass-gold" aria-label="Pause Menu" style="padding:7px 13px;font-size:12px;">
              ${ICON_MENU}<span>Menu</span>
            </button>
          </div>
          <div id="hud-p2-card" class="pf-panel" style="display:none;padding:9px 13px;min-width:205px;border-top:2px solid #52e8ff;">
            <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;">
              <span id="hud-p2-name" style="font-family:'Bangers',sans-serif;font-size:19px;letter-spacing:0.05em;color:#78c4ff;">P2: BLUE CAT</span>
              <span id="hud-p2-form" style="font-family:'ChakraPetch',sans-serif;font-size:10.5px;color:#9de1ff;">ANIMAL</span>
            </div>
            <div class="hud-hp-track" style="height:8px;margin-top:5px;">
              <div id="hud-p2-hp" class="hud-hp-fill" style="width:100%;background:linear-gradient(90deg,#1a8cff,#52e8ff);"></div>
            </div>
            <div id="hud-p2-controls" style="margin-top:5px;font-size:10px;color:#adc0e6;">Arrows/Pad2 · I Atk · U Morph · O Mech · P Hero</div>
          </div>
        </div>
      </div>

      <!-- Bottom Center Action Dock + Co-op Giant Bar + 5-Cat Squad Switcher -->
      <div id="hud-bottom-wrap" style="display:flex;flex-direction:column;align-items:center;gap:8px;margin:0 auto;max-width:780px;">
        <div id="hud-coop-giant-bar" class="pf-panel" style="display:none;padding:7px 15px;font-family:'ChakraPetch',sans-serif;font-size:11px;color:#eef5ff;text-align:center;line-height:1.4;border-color:rgba(255,216,74,0.45);">
          <span style="color:#ffd84a;">P1 PILOT:</span> WASD/Pad1 Move · Space/A Stomp · F/X Punch &nbsp;|&nbsp;
          <span style="color:#52e8ff;">P2 GUNNER:</span> Arrows/Pad2 Aim · I/RT Chest Laser · U/Y Missiles · O/B Shield
        </div>

        <div id="hud-desktop-acts" style="display:flex;flex-wrap:wrap;justify-content:center;gap:7px;">
          <button id="btn-act-morph" class="pf-btn pf-btn-gold" style="padding:7px 13px;font-size:12px;">
            <span class="pf-kbd">M</span><span class="act-label">Morph Up</span>
          </button>
          <button id="btn-act-mech" class="pf-btn pf-btn-blue" style="padding:7px 13px;font-size:12px;">
            <span class="pf-kbd">Z</span><span class="act-label">Call Zord</span>
          </button>
          <button id="btn-act-giant" class="pf-btn pf-btn-hero" style="padding:7px 15px;font-size:12.5px;">
            <span class="pf-kbd">G</span><span class="act-label">Unite Mega Zord</span>
          </button>
          <button id="btn-act-atk" class="pf-btn pf-btn-magenta" style="padding:7px 13px;font-size:12px;">
            <span class="pf-kbd">F</span><span class="act-label">Attack</span>
          </button>
        </div>

        <div id="hud-squad-bar" class="pf-panel hud-squad-dock"></div>
      </div>
    `;
    this.root.appendChild(this.hudEl);

    this.hudEl.querySelector('#btn-act-morph')!.addEventListener('click', () => this.cb.onMorph());
    this.hudEl.querySelector('#btn-act-mech')!.addEventListener('click', () => this.cb.onToggleMech());
    this.hudEl.querySelector('#btn-act-giant')!.addEventListener('click', () => this.cb.onToggleGiant());
    this.hudEl.querySelector('#btn-act-atk')!.addEventListener('click', () => this.cb.onAttack());
    this.hudEl.querySelector('#btn-mute')!.addEventListener('click', () => this.cb.onToggleMute());
    this.hudEl.querySelector('#btn-settings-hud')!.addEventListener('click', () => this.openSettings(!this.settingsOpen));
    this.hudEl.querySelector('#btn-pause')!.addEventListener('click', () => this.cb.onTogglePause());
    this.hudEl.querySelector('#btn-coop')!.addEventListener('click', () => {
      this.coopOpen = !this.coopOpen;
      this.syncCoopVisibility();
    });

    const squadBar = this.hudEl.querySelector('#hud-squad-bar')!;
    CAT_ORDER.forEach((catId, idx) => {
      const spec = CAT_SPECS[catId];
      const btn = document.createElement('button');
      btn.id = `squad-btn-${catId}`;
      btn.className = 'pf-squad-btn';
      btn.innerHTML = `<span class="pf-squad-dot" style="background:${spec.colorHex};color:${spec.colorHex};"></span><span class="sq-label">${idx + 1} ${spec.name.split(' ')[0].toUpperCase()}</span>`;
      btn.addEventListener('click', () => this.cb.onSwitchCat(catId));
      squadBar.appendChild(btn);
    });

    // =====================================================================
    // STRENGTH LOCK CLASH QTE OVERLAY (Math Monster & Word Monster)
    // =====================================================================
    this.clashEl = document.createElement('div');
    this.clashEl.id = 'clash-qte-overlay';
    this.clashEl.className = 'clash-overlay';
    this.clashEl.innerHTML = `
      <div class="clash-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div>
            <div style="font-family:'ChakraPetch',sans-serif;font-size:11px;letter-spacing:0.10em;color:#52e8ff;">MEGA ZORD STRENGTH LOCK</div>
            <div id="clash-title" style="font-family:'Bangers',sans-serif;font-size:29px;letter-spacing:0.055em;color:#ffd84a;text-shadow:0 2px 10px rgba(255,216,74,0.28);line-height:1.05;">CLASH VS GIANT MATH MONSTER</div>
          </div>
          <div style="text-align:right;">
            <div style="font-family:'ChakraPetch',sans-serif;font-size:10px;letter-spacing:0.08em;color:#adc0e6;">TIME LEFT</div>
            <div id="clash-timer-text" class="tabular" style="font-family:'Bangers',sans-serif;font-size:34px;color:#62ff8c;line-height:1;">1:00</div>
          </div>
        </div>

        <div style="display:grid;gap:7px;">
          <div class="hud-hp-track" style="margin-top:0;height:10px;">
            <div id="clash-timer-bar" class="hud-hp-fill" style="width:100%;background:linear-gradient(90deg,#2ec46a,#52e8ff);transition:width 0.1s linear;"></div>
          </div>
          <div class="tabular" style="display:flex;justify-content:space-between;align-items:center;gap:12px;font-family:'ChakraPetch',sans-serif;font-size:11.5px;">
            <span id="clash-zord-hp" style="color:#62ff8c;">MEGA ZORD: 500/500 HP</span>
            <span id="clash-feedback" style="color:#ffd84a;text-align:center;flex:1;">SOLVE TO OVERPOWER!</span>
            <span id="clash-boss-hp" style="color:#ff84b2;">MONSTER: 600/600 HP</span>
          </div>
        </div>

        <div id="clash-body"></div>
      </div>
    `;
    this.root.appendChild(this.clashEl);

    // =====================================================================
    // PAUSE MENU MODAL
    // =====================================================================
    this.pauseEl = document.createElement('div');
    this.pauseEl.className = 'pf-modal-backdrop';
    this.pauseEl.style.zIndex = '35';
    this.pauseEl.innerHTML = `
      <div class="pf-modal-card" style="padding:24px 26px;max-width:400px;display:flex;flex-direction:column;gap:10px;text-align:center;">
        <h2 class="pf-modal-title" style="font-size:40px;margin-bottom:4px;">PAUSED</h2>
        <button id="pause-resume" class="pf-btn pf-btn-display pf-btn-emerald" style="padding:12px;font-size:23px;">Resume Game</button>
        <button id="pause-settings" class="pf-btn pf-btn-glass-gold" style="padding:11px;font-size:13px;">${ICON_SETTINGS}<span>Settings, Sky &amp; Body Control</span></button>
        <button id="pause-restart" class="pf-btn pf-btn-blue" style="padding:11px;font-size:13px;">Restart Mission</button>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button id="pause-touch" class="pf-btn pf-btn-glass" style="padding:10px 8px;font-size:11.5px;">Touch: Auto</button>
          <button id="pause-controls" class="pf-btn pf-btn-glass" style="padding:10px 8px;font-size:11.5px;">Controls Guide</button>
        </div>
        <button id="pause-full" class="pf-btn pf-btn-glass" style="padding:10px;font-size:12px;">${ICON_MAX}<span>Toggle Fullscreen</span></button>
        <button id="pause-menu" class="pf-btn pf-btn-gold" style="padding:11px;font-size:13px;margin-top:2px;">Main Menu</button>
        ${
          desktop
            ? `<button id="pause-quit" class="pf-btn pf-btn-danger" style="padding:10px;font-size:12.5px;">Quit to Desktop</button>`
            : ''
        }
      </div>
    `;
    this.root.appendChild(this.pauseEl);
    this.pauseEl.querySelector('#pause-resume')!.addEventListener('click', () => this.cb.onTogglePause());
    this.pauseEl.querySelector('#pause-settings')!.addEventListener('click', () => this.openSettings(true));
    this.pauseEl.querySelector('#pause-restart')!.addEventListener('click', () => this.cb.onRestart());
    this.pauseEl.querySelector('#pause-touch')!.addEventListener('click', () => this.cb.onCycleTouchMode());
    this.pauseEl.querySelector('#pause-controls')!.addEventListener('click', () => {
      this.controlsOpen = true;
      this.controlsEl.style.display = 'flex';
    });
    this.pauseEl.querySelector('#pause-full')!.addEventListener('click', () => this.cb.onToggleFullscreen());
    this.pauseEl.querySelector('#pause-menu')!.addEventListener('click', () => this.cb.onReturnToMenu());
    this.pauseEl.querySelector('#pause-quit')?.addEventListener('click', () => this.cb.onQuitApp());

    // =====================================================================
    // ONLINE CO-OP MODAL
    // =====================================================================
    this.coopEl = document.createElement('div');
    this.coopEl.className = 'pf-modal-card';
    this.coopEl.style.cssText =
      'display:none;position:fixed;top:76px;right:16px;width:min(392px,calc(100vw - 32px));padding:16px 18px;pointer-events:auto;z-index:25;';
    this.coopEl.innerHTML = `
      <div class="pf-modal-header" style="padding-bottom:10px;margin-bottom:10px;">
        <span style="font-family:'Bangers',sans-serif;font-size:24px;letter-spacing:0.05em;color:#ffd84a;">ONLINE CO-OP</span>
        <button id="coop-close" class="pf-btn pf-btn-danger" style="min-height:36px;padding:4px 11px;font-size:11px;">${ICON_CLOSE}<span>Close</span></button>
      </div>
      <div id="coop-status" style="font-family:'ChakraPetch',sans-serif;font-size:12px;color:#52e8ff;margin-bottom:6px;">Status: Offline</div>
      <div style="font-size:12px;color:#adc0e6;margin-bottom:10px;line-height:1.4;">
        Connect two separate screens over Internet or Wi-Fi/LAN without split-screen.
      </div>
      <button id="coop-tab" class="pf-btn pf-btn-blue" style="width:100%;padding:9px;font-size:12px;margin-bottom:8px;">
        Same-Device Window Link
      </button>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
        <button id="coop-host" class="pf-btn pf-btn-emerald" style="padding:8px;font-size:11.5px;">1. Host Invite</button>
        <button id="coop-join" class="pf-btn pf-btn-magenta" style="padding:8px;font-size:11.5px;">2. Join Code</button>
      </div>
      <textarea id="coop-input" rows="3" placeholder="Paste Friend Invite or Reply Code here..." style="width:100%;background:rgba(6,10,24,0.86);color:#eef4ff;border:1px solid rgba(164,206,255,0.24);border-radius:10px;padding:8px 10px;font-size:11px;font-family:monospace;resize:none;user-select:text;-webkit-user-select:text;"></textarea>
      <div style="display:flex;gap:8px;margin-top:8px;">
        <button id="coop-copy" class="pf-btn pf-btn-glass" style="padding:8px 14px;font-size:12px;">Copy</button>
        <button id="coop-apply" class="pf-btn pf-btn-gold" style="flex:1;padding:8px;font-size:12px;">
          3. Connect Reply
        </button>
      </div>
      <div id="coop-feedback" style="margin-top:8px;font-family:'ChakraPetch',sans-serif;font-size:11px;color:#ffd84a;min-height:15px;"></div>
    `;
    this.root.appendChild(this.coopEl);

    const ta = this.coopEl.querySelector('#coop-input') as HTMLTextAreaElement;
    const fb = this.coopEl.querySelector('#coop-feedback') as HTMLElement;

    this.coopEl.querySelector('#coop-close')!.addEventListener('click', () => {
      this.coopOpen = false;
      this.syncCoopVisibility();
    });
    this.coopEl.querySelector('#coop-tab')!.addEventListener('click', () => {
      fb.style.color = '#78ff9b';
      fb.textContent = 'Local tab link active — open a second game window to link.';
      this.cb.onStartTabSync();
    });
    this.coopEl.querySelector('#coop-copy')!.addEventListener('click', async () => {
      if (!ta.value.trim()) {
        fb.style.color = '#ff8a8a';
        fb.textContent = 'No code in box to copy.';
        return;
      }
      try {
        await navigator.clipboard.writeText(ta.value.trim());
        fb.style.color = '#78ff9b';
        fb.textContent = 'Code copied to clipboard.';
      } catch {
        ta.select();
        fb.style.color = '#ffd84a';
        fb.textContent = 'Selected code — press Ctrl+C to copy.';
      }
    });
    this.coopEl.querySelector('#coop-host')!.addEventListener('click', async () => {
      try {
        fb.style.color = '#9de1ff';
        fb.textContent = 'Generating Invite Code...';
        this.offerText = await this.cb.onCreateOffer();
        ta.value = this.offerText;
        ta.select();
        try {
          await navigator.clipboard.writeText(this.offerText);
          fb.style.color = '#78ff9b';
          fb.textContent = 'Invite Code copied. Send it to your friend, then paste their Reply Code.';
        } catch {
          fb.style.color = '#ffd84a';
          fb.textContent = 'Invite Code ready. Copy and send it to your friend.';
        }
      } catch (err) {
        fb.style.color = '#ff8a8a';
        fb.textContent = err instanceof Error ? err.message : 'Failed to create Invite Code';
      }
    });
    this.coopEl.querySelector('#coop-join')!.addEventListener('click', async () => {
      try {
        fb.style.color = '#9de1ff';
        fb.textContent = 'Creating Reply Code...';
        this.answerText = await this.cb.onAcceptOffer(ta.value);
        ta.value = this.answerText;
        ta.select();
        try {
          await navigator.clipboard.writeText(this.answerText);
          fb.style.color = '#78ff9b';
          fb.textContent = 'Reply Code copied. Send it back to the Host.';
        } catch {
          fb.style.color = '#ffd84a';
          fb.textContent = 'Reply Code ready. Copy and send it back to the Host.';
        }
      } catch (err) {
        fb.style.color = '#ff8a8a';
        fb.textContent = err instanceof Error ? err.message : 'Invalid Host Invite Code';
      }
    });
    this.coopEl.querySelector('#coop-apply')!.addEventListener('click', async () => {
      try {
        fb.style.color = '#9de1ff';
        fb.textContent = 'Connecting to friend...';
        await this.cb.onCompleteHost(ta.value);
        fb.style.color = '#78ff9b';
        fb.textContent = 'Handshake sent — waiting for connection open.';
      } catch (err) {
        fb.style.color = '#ff8a8a';
        fb.textContent = err instanceof Error ? err.message : 'Invalid Reply Code';
      }
    });

    // =====================================================================
    // GAME OVER / VICTORY MODAL
    // =====================================================================
    this.gameoverEl = document.createElement('div');
    this.gameoverEl.className = 'pf-modal-backdrop mission-end';
    this.gameoverEl.style.zIndex = '30';
    this.gameoverEl.innerHTML = `
      <div class="pf-modal-card" style="padding:28px 30px;text-align:center;max-width:450px;">
        <h2 id="go-title" class="pf-modal-title" style="font-size:48px;">TOWN SAVED</h2>
        <p id="go-stats" class="tabular" style="margin:12px 0 22px;font-size:15px;color:#dce8ff;line-height:1.5;"></p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button id="btn-replay" class="pf-btn pf-btn-display pf-btn-hero" style="padding:12px 26px;font-size:23px;">Play Again</button>
          <button id="btn-go-menu" class="pf-btn pf-btn-glass-gold" style="padding:12px 22px;font-size:13px;">Main Menu</button>
        </div>
      </div>
    `;
    this.root.appendChild(this.gameoverEl);
    this.gameoverEl.querySelector('#btn-replay')!.addEventListener('click', () => this.cb.onRestart());
    this.gameoverEl.querySelector('#btn-go-menu')!.addEventListener('click', () => this.cb.onReturnToMenu());
  }

  private syncCoopVisibility(): void {
    this.coopEl.style.display = this.coopOpen ? 'block' : 'none';
  }

  private syncPillSwitch(btn: HTMLButtonElement | null, checked: boolean): void {
    if (!btn) return;
    btn.setAttribute('aria-checked', String(checked));
    const lbl = btn.querySelector('.pf-switch-label');
    if (lbl) lbl.textContent = checked ? 'ON' : 'OFF';
  }

  private renderClashOverlay(s: HudSnapshot): void {
    const clash = s.clash;
    if (!clash || s.screen !== 'playing') {
      this.clashEl.style.display = 'none';
      this.lastClashRenderKey = '';
      this.lastClashWrongCount = 0;
      return;
    }

    this.clashEl.style.display = 'block';

    if (clash.wrongCount > this.lastClashWrongCount) {
      this.lastClashWrongCount = clash.wrongCount;
      this.clashEl.classList.remove('shake');
      void this.clashEl.offsetWidth;
      this.clashEl.classList.add('shake');
    }

    this.clashEl.querySelector<HTMLElement>('.clash-card')!.dataset.kind=clash.kind==='math'?'math_boss':'word_boss';
    const titleEl = this.clashEl.querySelector('#clash-title') as HTMLElement;
    titleEl.textContent =
      clash.kind === 'math'
        ? 'FINAL STRENGTH LOCK: DESTROY MATH MONSTER!'
        : 'FINAL STRENGTH LOCK: DESTROY WORD MONSTER!';

    const secs = Math.ceil(clash.timeRemaining);
    const m = Math.floor(secs / 60);
    const rem = secs % 60;
    const timerText = this.clashEl.querySelector('#clash-timer-text') as HTMLElement;
    timerText.textContent = `${m}:${rem < 10 ? '0' : ''}${rem}`;
    timerText.style.color = secs <= 15 ? '#ff4d6d' : secs <= 30 ? '#ffd84a' : '#62ff8c';

    const pct = Math.max(0, Math.min(100, (clash.timeRemaining / clash.duration) * 100));
    const timerBar = this.clashEl.querySelector('#clash-timer-bar') as HTMLElement;
    timerBar.style.width = `${pct}%`;
    timerBar.style.background =
      secs <= 15
        ? 'linear-gradient(90deg,#ff3b5c,#ff7b29)'
        : secs <= 30
          ? 'linear-gradient(90deg,#f59e0b,#ffd84a)'
          : 'linear-gradient(90deg,#2ec46a,#52e8ff)';

    (this.clashEl.querySelector('#clash-zord-hp') as HTMLElement).textContent =
      `MEGA ZORD: ${Math.max(0, Math.round(s.giantHp))}/${s.giantMaxHp} HP`;
    (this.clashEl.querySelector('#clash-boss-hp') as HTMLElement).textContent =
      `${clash.bossName}: ${Math.max(0, Math.round(s.bossHp))}/${s.bossMaxHp} HP`;

    const fbEl = this.clashEl.querySelector('#clash-feedback') as HTMLElement;
    fbEl.textContent = clash.lastFeedback;
    fbEl.style.color =
      clash.lastFeedbackKind === 'win'
        ? '#62ff8c'
        : clash.lastFeedbackKind === 'wrong' || clash.lastFeedbackKind === 'timeout'
          ? '#ff6b81'
          : '#ffd84a';

    const bodyKey =
      clash.kind === 'math' && clash.math
        ? `math|${clash.bossId}|${clash.math.catCount}|${clash.math.operator}|${clash.math.monsterCount}|${clash.status}`
        : clash.kind === 'word' && clash.word
          ? `word|${clash.bossId}|${clash.word.word}|${clash.word.slots.join(',')}|${clash.word.tiles.map((t) => (t.used ? '1' : '0')).join('')}|${clash.status}`
          : '';

    if (bodyKey === this.lastClashRenderKey) return;
    this.lastClashRenderKey = bodyKey;

    const bodyEl = this.clashEl.querySelector('#clash-body') as HTMLElement;
    bodyEl.innerHTML = '';

    if (clash.kind === 'math' && clash.math) {
      const q = clash.math;
      const catIcons = Array.from({ length: q.catCount }, () => createCatHeadSvg(42)).join('');
      const monsterIcons = Array.from({ length: q.monsterCount }, () => createMonsterHeadSvg(42)).join('');

      const eqBox = document.createElement('div');
      eqBox.className = 'clash-equation-box';
      eqBox.innerHTML = `
        <div class="clash-head-group">
          <div class="clash-head-grid">${catIcons}</div>
          <div class="tabular" style="font-family:'ChakraPetch',sans-serif;font-size:12px;color:#ffb43b;">${q.catCount} CAT ${q.catCount === 1 ? 'HEAD' : 'HEADS'}</div>
        </div>
        <div style="font-family:'Bangers',sans-serif;font-size:48px;color:#ffffff;padding:0 4px;">
          ${q.operator === '-' ? '−' : '+'}
        </div>
        <div class="clash-head-group">
          <div class="clash-head-grid">${monsterIcons}</div>
          <div class="tabular" style="font-family:'ChakraPetch',sans-serif;font-size:12px;color:#a8ff3e;">${q.monsterCount} MONSTER ${q.monsterCount === 1 ? 'HEAD' : 'HEADS'}</div>
        </div>
        <div style="font-family:'Bangers',sans-serif;font-size:44px;color:#ffd84a;padding:0 4px;">
          = ?
        </div>
      `;
      bodyEl.appendChild(eqBox);

      const grid = document.createElement('div');
      grid.className = 'clash-choices-grid';
      grid.style.marginTop = '10px';
      q.choices.forEach((choice, idx) => {
        const btn = document.createElement('button');
        btn.className = `pf-btn clash-choice-btn tabular ${CHOICE_BTN_CLASSES[idx % CHOICE_BTN_CLASSES.length]}`;
        btn.dataset.choice = String(choice);
        btn.disabled = clash.status !== 'active';
        btn.setAttribute('aria-label', `Answer ${choice}`);
        btn.innerHTML = `<span class="pf-kbd" style="position:absolute;top:6px;left:8px;">${idx + 1}</span><span>${choice}</span>`;
        btn.addEventListener('click', () => this.cb.onClashMathAnswer(choice));
        grid.appendChild(btn);
      });
      bodyEl.appendChild(grid);
    } else if (clash.kind === 'word' && clash.word) {
      const w = clash.word;
      const layout = document.createElement('div');
      layout.className = 'clash-word-layout';

      const pic = document.createElement('div');
      pic.className = 'clash-picture-box';
      pic.innerHTML = w.svg;
      layout.appendChild(pic);

      const rightCol = document.createElement('div');
      rightCol.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:10px;flex:1;min-width:240px;';

      const hint = document.createElement('div');
      hint.style.cssText = 'font-family:"ChakraPetch",sans-serif;font-size:12px;color:#9de1ff;text-align:center;';
      hint.textContent = `HINT: ${w.hint.toUpperCase()} — CLICK LETTERS TO FILL THE SPOTS!`;
      rightCol.appendChild(hint);

      const slotsRow = document.createElement('div');
      slotsRow.className = 'clash-word-slots';
      w.slots.forEach((tileId, slotIdx) => {
        const slotBtn = document.createElement('button');
        const tile = tileId !== null ? w.tiles.find((t) => t.id === tileId) : null;
        slotBtn.className = `clash-slot-btn${tile ? ' filled' : ''}`;
        slotBtn.dataset.slotIndex = String(slotIdx);
        slotBtn.disabled = clash.status !== 'active' || !tile;
        slotBtn.setAttribute('aria-label', tile ? `Remove letter ${tile.letter} from spot ${slotIdx + 1}` : `Open spot ${slotIdx + 1}`);
        slotBtn.textContent = tile ? tile.letter : '_';
        if (tile) {
          slotBtn.addEventListener('click', () => this.cb.onClashWordRemoveSlot(slotIdx));
        }
        slotsRow.appendChild(slotBtn);
      });
      rightCol.appendChild(slotsRow);

      const bankRow = document.createElement('div');
      bankRow.className = 'clash-tile-bank';
      w.tiles.forEach((tile) => {
        const tileBtn = document.createElement('button');
        tileBtn.className = `pf-btn pf-btn-blue clash-tile-btn${tile.used ? ' used' : ''}`;
        tileBtn.dataset.tileId = String(tile.id);
        tileBtn.dataset.letter = tile.letter;
        tileBtn.disabled = clash.status !== 'active' || tile.used;
        tileBtn.setAttribute('aria-label', `Pick letter ${tile.letter}`);
        tileBtn.textContent = tile.letter;
        tileBtn.addEventListener('click', () => this.cb.onClashWordTile(tile.id));
        bankRow.appendChild(tileBtn);
      });

      const clearBtn = document.createElement('button');
      clearBtn.className = 'pf-btn pf-btn-glass-gold';
      clearBtn.style.cssText = 'padding:0 14px;height:58px;font-size:13px;';
      clearBtn.textContent = 'Clear';
      clearBtn.disabled = clash.status !== 'active';
      clearBtn.addEventListener('click', () => this.cb.onClashWordClear());
      bankRow.appendChild(clearBtn);

      rightCol.appendChild(bankRow);
      layout.appendChild(rightCol);
      bodyEl.appendChild(layout);
    }
  }

  public update(s: HudSnapshot): void {
    document.body.dataset.state = s.screen === 'playing' && s.paused ? 'paused' : s.screen;

    if (s.screen !== this.lastScreen) {
      this.lastScreen = s.screen;
      this.titleEl.style.display = s.screen === 'title' ? 'grid' : 'none';
      this.hudEl.style.display = s.screen === 'playing' ? 'flex' : 'none';
      this.gameoverEl.style.display = s.screen === 'gameover' ? 'flex' : 'none';
      if (s.screen !== 'playing') {
        this.coopOpen = false;
        this.syncCoopVisibility();
      }
    }

    this.pauseEl.style.display = s.screen === 'playing' && s.paused ? 'flex' : 'none';
    const touchLabel =
      s.touchMode === 'auto' ? 'Touch: Auto' : s.touchMode === 'on' ? 'Touch: On' : 'Touch: Off';
    (this.pauseEl.querySelector('#pause-touch') as HTMLElement).textContent = touchLabel;

    // Sync Day-Night segmented controls & clock across Title, Settings, and HUD
    const dn = s.dayNight;
    const skyClockStr = `${dn.timeLabel} · ${dn.phaseLabel}`;
    const titleSkyClock = this.titleEl.querySelector('#title-sky-clock');
    if (titleSkyClock) titleSkyClock.textContent = skyClockStr;
    const settingSkyClock = this.settingsEl.querySelector('#setting-sky-clock');
    if (settingSkyClock) settingSkyClock.textContent = skyClockStr;

    this.root.querySelectorAll<HTMLButtonElement>('[data-sky-mode]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.skyMode === dn.mode));
    });

    // Sync Settings Modal pill switches
    this.syncPillSwitch(
      this.settingsEl.querySelector('#setting-body-toggle') as HTMLButtonElement | null,
      s.bodyControl.enabled
    );
    this.syncPillSwitch(
      this.settingsEl.querySelector('#setting-sound-toggle') as HTMLButtonElement | null,
      !s.muted
    );
    const settingTouchBtn = this.settingsEl.querySelector('#setting-touch-cycle') as HTMLElement;
    settingTouchBtn.textContent = s.touchMode.toUpperCase();

    // Sync Mega Zord Body Control PIP HUD
    const showBodyPip =
      s.screen === 'playing' &&
      !s.paused &&
      !s.clash &&
      s.bodyControl.enabled &&
      (s.giantActive || s.giantSequence === 'combining');
    this.bodyPipEl.style.display = showBodyPip ? 'flex' : 'none';
    if (showBodyPip) {
      const stEl = this.bodyPipEl.querySelector('#body-pip-status') as HTMLElement;
      const gEl = this.bodyPipEl.querySelector('#body-pip-gesture') as HTMLElement;
      const walkBar = this.bodyPipEl.querySelector('#body-pip-walk-bar') as HTMLElement;
      const turnBar = this.bodyPipEl.querySelector('#body-pip-turn-bar') as HTMLElement;

      const bc = s.bodyControl;
      if (bc.status === 'active') {
        stEl.textContent = bc.tracking ? (bc.calibrated ? 'TRACKING' : 'CALIBRATING') : 'SEARCHING';
        stEl.style.color = bc.tracking ? '#62ff8c' : '#ffd84a';
        gEl.textContent = bc.gestureLabel;
      } else if (bc.status === 'starting' || bc.status === 'loading_model') {
        stEl.textContent = 'STARTING';
        stEl.style.color = '#ffd84a';
        gEl.textContent = bc.statusText;
      } else {
        stEl.textContent = bc.status === 'denied' ? 'BLOCKED' : 'NO CAM';
        stEl.style.color = '#ff7b8a';
        gEl.textContent = bc.statusText;
      }

      walkBar.style.width = `${Math.round(Math.max(0, Math.min(1, bc.walkSpeed)) * 100)}%`;
      const tPct = Math.round(Math.min(1, Math.abs(bc.turnRate)) * 50);
      if (bc.turnRate >= 0) {
        turnBar.style.left = `${50 - tPct}%`;
        turnBar.style.width = `${tPct}%`;
      } else {
        turnBar.style.left = '50%';
        turnBar.style.width = `${tPct}%`;
      }
    }

    const titleMuteBtn = this.titleEl.querySelector('#title-btn-mute') as HTMLElement;
    titleMuteBtn.innerHTML = s.muted ? ICON_VOLUME_OFF : ICON_VOLUME_ON;

    const isUnifiedFullScreen = s.giantSequence !== 'none';
    this.splitDividerEl.style.display =
      s.screen === 'playing' && s.mode === 'split' && !isUnifiedFullScreen ? 'block' : 'none';

    if (s.screen === 'playing' && (s.giantSequence === 'combining' || s.giantSequence === 'breaking')) {
      this.cinemaBannerEl.style.display = 'block';
      this.cinemaBannerEl.textContent =
        s.giantSequence === 'combining'
          ? 'MEGA ZORD COMBINING!'
          : 'BREAKING APART INTO ANIMAL ZORDS';
    } else {
      this.cinemaBannerEl.style.display = 'none';
    }

    if (s.screen === 'playing' && s.reticle && s.reticle.visible && !s.clash) {
      this.reticleEl.style.display = 'block';
      this.reticleEl.style.left = `${s.reticle.x}px`;
      this.reticleEl.style.top = `${s.reticle.y}px`;
    } else {
      this.reticleEl.style.display = 'none';
    }

    const ctrlSummary =
      s.controllers.length > 0
        ? `CONTROLLERS: ${s.controllers.map((c) => `P${c.slot} ${c.label}`).join(' · ')}`
        : '';

    const titleCtrl = this.titleEl.querySelector('#title-controllers') as HTMLElement;
    if (titleCtrl) {
      titleCtrl.textContent = ctrlSummary || 'Keyboard, Touch & up to 4 PS5 / Xbox Controllers';
    }

    const bestEl = this.titleEl.querySelector('#title-best') as HTMLElement;
    if (bestEl) {
      bestEl.textContent = s.bestScore > 0 ? `BEST SCORE: ${s.bestScore}` : '';
    }

    this.renderClashOverlay(s);

    if (s.screen === 'gameover') {
      (this.gameoverEl.querySelector('#go-title') as HTMLElement).textContent = s.victory
        ? 'POWER FRIENDS VICTORY'
        : 'RECHARGE AND RETRY';
      (this.gameoverEl.querySelector('#go-stats') as HTMLElement).textContent =
        `Score ${s.score} · Citizens Rescued ${s.rescued}/${s.totalCitizens} · Monsters Defeated ${s.enemiesDefeated}`;
      return;
    }

    if (s.screen !== 'playing') return;

    const hudCtrl = this.hudEl.querySelector('#hud-controllers') as HTMLElement;
    if (ctrlSummary) {
      hudCtrl.style.display = 'block';
      hudCtrl.textContent = ctrlSummary;
    } else {
      hudCtrl.style.display = 'none';
    }

    const spec1 = CAT_SPECS[s.p1.catId];
    const p1Card = this.hudEl.querySelector('#hud-p1-card') as HTMLElement;
    p1Card.style.setProperty('--hero-accent', s.giantActive ? '#ffd84a' : spec1.colorHex);

    const p1Name = this.hudEl.querySelector('#hud-p1-name') as HTMLElement;
    p1Name.textContent = s.giantActive ? 'MEGA ZORD' : spec1.name.toUpperCase();
    p1Name.style.color = s.giantActive ? '#ffd84a' : spec1.name.endsWith('Dog') ? '#fff' : HUD_HERO_TEXT_HEX[s.p1.catId];

    const p1Form = this.hudEl.querySelector('#hud-p1-form') as HTMLElement;
    p1Form.textContent = s.giantActive
      ? s.mode === 'split'
        ? 'P1 PILOT'
        : 'POWER TITAN'
      : s.p1.form === 'mech'
        ? spec1.mechName.toUpperCase()
        : s.p1.form === 'hero'
          ? 'ARMORED HERO'
          : s.p1.wallRunning
            ? 'WALL-RUN'
            : 'ANIMAL FORM';

    const hpPct = Math.max(0, Math.min(100, (s.p1.hp / s.p1.maxHp) * 100));
    const hpBar = this.hudEl.querySelector('#hud-p1-hp') as HTMLElement;
    hpBar.style.width = `${hpPct}%`;
    hpBar.style.background =
      hpPct <= 25
        ? 'linear-gradient(90deg,#ff3b5c,#ff7b29)'
        : hpPct <= 55
          ? 'linear-gradient(90deg,#f59e0b,#ffd84a)'
          : 'linear-gradient(90deg,#1fc762,#62ff96)';

    (this.hudEl.querySelector('#hud-score') as HTMLElement).textContent = `SCORE ${s.score}`;
    (this.hudEl.querySelector('#hud-rescue') as HTMLElement).textContent = `RESCUE ${s.rescued}/${s.totalCitizens}`;
    (this.hudEl.querySelector('#hud-lives') as HTMLElement).textContent = `LIVES ${s.lives}`;

    const isNightPhase = dn.phase === 'night' || dn.phase === 'twilight';
    const clockIcon = this.hudEl.querySelector('#hud-clock-icon') as HTMLElement;
    const clockText = this.hudEl.querySelector('#hud-clock-text') as HTMLElement;
    clockIcon.innerHTML = isNightPhase ? ICON_MOON : ICON_SUN;
    clockIcon.style.color = isNightPhase ? '#8cc8ff' : dn.phase === 'sunset' || dn.phase === 'dawn' ? '#ffb35c' : '#ffd84a';
    clockText.textContent = skyClockStr;

    const objEl = this.hudEl.querySelector('#hud-objective') as HTMLElement;
    if (s.clash) {
      objEl.style.display = 'none';
    } else {
      objEl.style.display = 'block';
      if (s.giantActive) {
        if (s.mode === 'split') {
          objEl.textContent =
            `CO-OP MEGA ZORD · Giant Bosses to 10 HP for Final Lock · Laser: ${s.laserCooldown <= 0 ? 'READY' : s.laserCooldown.toFixed(1) + 's'}`;
        } else {
          objEl.textContent =
            'Bring Giant Monsters to 10 HP for Final Lock · [F] Chest Laser';
        }
      } else if (s.p1.form === 'mech') {
        objEl.textContent = `${spec1.mechName} · Press [G] to Unite Mega Zord vs Giant Monsters`;
      } else {
        objEl.textContent = 'Unite the Titan [G] to fight giant monsters';
      }
    }

    const bossWrap = this.hudEl.querySelector('#hud-boss-wrap') as HTMLElement;
    if (s.bossMaxHp > 0 && s.bossHp > 0 && !s.clash) {
      bossWrap.style.display = 'block';
      bossWrap.dataset.kind=s.bossKind??'boss';
      const isFinisherReady =
        (s.bossKind === 'math_boss' || s.bossKind === 'word_boss') && s.bossHp <= 10;
      const bn = this.hudEl.querySelector('#hud-boss-name') as HTMLElement;
      bn.textContent = isFinisherReady ? `${s.bossName} · FINAL LOCK READY!` : s.bossName;
      bn.style.color = isFinisherReady
        ? '#ff5a36'
        : s.bossKind === 'math_boss'
          ? '#a8ff3e'
          : s.bossKind === 'word_boss'
            ? '#ffd84a'
            : '#ff70e0';
      (this.hudEl.querySelector('#hud-boss-hp-num') as HTMLElement).textContent = isFinisherReady
        ? '10 HP — HIT TO FINISH!'
        : `${Math.max(0, Math.round(s.bossHp))} / ${s.bossMaxHp}`;
      const bh = this.hudEl.querySelector('#hud-boss-hp') as HTMLElement;
      bh.style.width = `${Math.max(isFinisherReady ? 4 : 0, (s.bossHp / s.bossMaxHp) * 100)}%`;
      bh.style.background = isFinisherReady
        ? 'linear-gradient(90deg,#ff3b5c,#ffd84a)'
        : s.bossKind === 'math_boss'
          ? 'linear-gradient(90deg,#7c3aed,#a8ff3e)'
          : s.bossKind === 'word_boss'
            ? 'linear-gradient(90deg,#ea580c,#ffd84a)'
            : 'linear-gradient(90deg,#ff3b7f,#c73bff)';
    } else {
      bossWrap.style.display = 'none';
    }

    const toastEl = this.hudEl.querySelector('#hud-toast') as HTMLElement;
    if (s.toastText && !s.clash) {
      toastEl.style.display = 'block';
      toastEl.textContent = s.toastText;
    } else {
      toastEl.style.display = 'none';
    }

    const muteBtn = this.hudEl.querySelector('#btn-mute') as HTMLElement;
    muteBtn.innerHTML = `${s.muted ? ICON_VOLUME_OFF : ICON_VOLUME_ON}<span>${s.muted ? 'OFF' : 'ON'}</span>`;

    const coopBtn = this.hudEl.querySelector('#btn-coop') as HTMLElement;
    coopBtn.style.display = s.mode === 'split' ? 'none' : 'inline-flex';

    const coopStatus = this.coopEl.querySelector('#coop-status') as HTMLElement;
    coopStatus.textContent = `Status: ${s.onlineStatus}`;

    // P2 card
    const p2Card = this.hudEl.querySelector('#hud-p2-card') as HTMLElement;
    if (s.mode === 'split' && s.p2) {
      p2Card.style.display = 'block';
      const spec2 = CAT_SPECS[s.p2.catId];
      (this.hudEl.querySelector('#hud-p2-name') as HTMLElement).textContent = s.giantActive
        ? 'P2: ZORD GUNNER'
        : `P2: ${spec2.name.toUpperCase()}`;
      (this.hudEl.querySelector('#hud-p2-form') as HTMLElement).textContent = s.giantActive
        ? s.shieldActive
          ? 'SHIELD'
          : 'WEAPONS'
        : s.p2.form === 'mech'
          ? 'ZORD'
          : s.p2.form === 'hero'
            ? 'HERO'
            : 'ANIMAL';
      (this.hudEl.querySelector('#hud-p2-hp') as HTMLElement).style.width = `${Math.max(
        0,
        (s.p2.hp / s.p2.maxHp) * 100
      )}%`;
      (this.hudEl.querySelector('#hud-p2-controls') as HTMLElement).textContent = s.giantActive
        ? 'Arrows/Pad2 Aim · I/RT Laser · U Missiles · O Shield'
        : 'Arrows/Pad2 · I Atk · U Morph · O Zord · P Hero';
    } else {
      p2Card.style.display = 'none';
    }

    const bottomWrap = this.hudEl.querySelector('#hud-bottom-wrap') as HTMLElement;
    bottomWrap.style.display =
      s.giantSequence === 'combining' || s.giantSequence === 'breaking' || !!s.clash ? 'none' : 'flex';

    const coopGiantBar = this.hudEl.querySelector('#hud-coop-giant-bar') as HTMLElement;
    coopGiantBar.style.display = s.giantActive && s.mode === 'split' ? 'block' : 'none';

    // Action button dynamic labels (preserving clean keycaps!)
    (this.hudEl.querySelector('#btn-act-morph .act-label') as HTMLElement).textContent =
      s.p1.form === 'kitty' ? 'Morph Up' : 'Animal Form';
    (this.hudEl.querySelector('#btn-act-mech .act-label') as HTMLElement).textContent =
      s.giantActive ? 'Missiles' : s.p1.form === 'mech' ? 'Exit Zord' : 'Call Zord';

    const giantBtn = this.hudEl.querySelector('#btn-act-giant') as HTMLElement;
    (giantBtn.querySelector('.act-label') as HTMLElement).textContent =
      s.giantActive ? 'Break Apart' : 'Unite Mega Zord';
    giantBtn.classList.toggle('pf-btn-amber', s.giantActive);
    giantBtn.classList.toggle('pf-btn-hero', !s.giantActive);

    (this.hudEl.querySelector('#btn-act-atk .act-label') as HTMLElement).textContent = s.giantActive
      ? s.mode === 'split'
        ? 'Giant Punch'
        : 'Chest Laser'
      : 'Attack';

    // Squad bar occupancy & active styling
    CAT_ORDER.forEach((catId, idx) => {
      const btn = this.hudEl.querySelector(`#squad-btn-${catId}`) as HTMLButtonElement;
      const lbl = btn.querySelector('.sq-label') as HTMLElement;
      const occ = s.occupants[catId];
      const form = s.catForms[catId];
      const formTag = form === 'mech' ? ' · Z' : form === 'hero' ? ' · H' : '';
      const spec = CAT_SPECS[catId];
      const dot = btn.querySelector<HTMLElement>('.pf-squad-dot')!;
      setPortrait(dot, spec.name.endsWith('Dog')?'dogs':'cats', order.indexOf(catId));
      const short = spec.name.split(' ')[0].toUpperCase();
      btn.classList.toggle('is-active', occ === 'p1');
      if (occ === 'p1') {
        lbl.textContent = `P1 ${short}${formTag}`;
        btn.disabled = false;
        btn.style.borderColor = spec.colorHex;
      } else if (occ === 'p2') {
        lbl.textContent = `P2 ${short}${formTag}`;
        btn.disabled = true;
        btn.style.borderColor = '#52e8ff';
      } else if (occ === 'remote') {
        lbl.textContent = `NET ${short}${formTag}`;
        btn.disabled = true;
        btn.style.borderColor = '#62ff8c';
      } else {
        lbl.textContent = `${idx + 1} ${short}${formTag}`;
        btn.disabled = false;
        btn.style.borderColor = form === 'mech' ? 'rgba(98,255,140,0.55)' : 'rgba(255,255,255,0.18)';
      }
    });
  }
}
