import { CAT_ORDER, CAT_SPECS, CatId, FormMode, GiantSequenceState, PlayMode } from './types';
import { isDesktopApp } from './platform';
import { TouchModeSetting } from './touchControls';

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
  mechsReadyCount: number;
  shieldActive: boolean;
  missileCooldown: number;
  reticle?: { x: number; y: number; visible: boolean };
  bossHp: number;
  bossMaxHp: number;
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
  onlineStatus: string;
  toastText: string;
}

export interface UiCallbacks {
  onStart(mode: PlayMode): void;
  onRestart(): void;
  onReturnToMenu(): void;
  onTogglePause(): void;
  onCycleTouchMode(): void;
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
}

const ICON_VOLUME_ON = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`;
const ICON_VOLUME_OFF = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
const ICON_MENU = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`;
const ICON_HELP = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
const ICON_MAX = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>`;

export class GameUI {
  private root: HTMLElement;
  private cb: UiCallbacks;
  private coopOpen = false;
  private controlsOpen = false;
  private offerText = '';
  private answerText = '';
  private lastScreen = '';

  private titleEl!: HTMLDivElement;
  private hudEl!: HTMLDivElement;
  private pauseEl!: HTMLDivElement;
  private controlsEl!: HTMLDivElement;
  private gameoverEl!: HTMLDivElement;
  private coopEl!: HTMLDivElement;
  private splitDividerEl!: HTMLDivElement;
  private reticleEl!: HTMLDivElement;
  private cinemaBannerEl!: HTMLDivElement;

  constructor(root: HTMLElement, cb: UiCallbacks) {
    this.root = root;
    this.cb = cb;
    this.buildDom();
  }

  private buildDom(): void {
    this.root.innerHTML = '';
    const desktop = isDesktopApp();

    // Center split-screen divider
    this.splitDividerEl = document.createElement('div');
    this.splitDividerEl.style.cssText =
      'display:none;position:fixed;top:0;bottom:0;left:50%;width:4px;transform:translateX(-50%);background:#12141e;box-shadow:0 0 0 2px #f6c324;z-index:1;pointer-events:none;transition:opacity 0.25s ease;';
    this.root.appendChild(this.splitDividerEl);

    // P2 Gunner Reticle for 2P Unified Giant Robot Mode
    this.reticleEl = document.createElement('div');
    this.reticleEl.style.cssText =
      'display:none;position:fixed;width:54px;height:54px;transform:translate(-50%,-50%);pointer-events:none;z-index:11;';
    this.reticleEl.innerHTML = `
      <div style="position:absolute;inset:0;border:3px solid #52ebff;border-radius:50%;box-shadow:0 0 10px #52ebff,inset 0 0 8px rgba(82,235,255,0.45);"></div>
      <div style="position:absolute;left:50%;top:50%;width:8px;height:8px;transform:translate(-50%,-50%);background:#ffd83b;border-radius:50%;border:2px solid #12141e;"></div>
      <div style="position:absolute;left:50%;top:-18px;transform:translateX(-50%);font-family:'ChakraPetch',sans-serif;font-size:10px;color:#52ebff;text-shadow:0 1px 3px #000;white-space:nowrap;">P2 AIM</div>
    `;
    this.root.appendChild(this.reticleEl);

    // Cinematic Combine / Break-Apart Banner
    this.cinemaBannerEl = document.createElement('div');
    this.cinemaBannerEl.style.cssText =
      'display:none;position:fixed;left:50%;bottom:32px;transform:translateX(-50%);padding:10px 26px;background:linear-gradient(90deg,#e52521,#f6b818,#1868e0);border:4px solid #12141e;border-radius:14px;box-shadow:6px 6px 0 #12141e;font-family:"Bangers",sans-serif;font-size:32px;letter-spacing:0.08em;color:#fff;text-shadow:3px 3px 0 #12141e;z-index:20;pointer-events:none;white-space:nowrap;';
    this.root.appendChild(this.cinemaBannerEl);

    // MAIN MENU / TITLE SCREEN (Asymmetric left column on desktop, top+bottom frame on mobile so Giant Robot & 5 sitting cats are unobstructed)
    this.titleEl = document.createElement('div');
    this.titleEl.className = 'title-shell';
    this.titleEl.innerHTML = `
      <div class="title-panel">
        <div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;">
          <img src="assets/branding/power_friends_logo.png" alt="POWER FRIENDS" class="pf-logo-img" />
          <div style="padding:4px 12px;border-radius:999px;background:#10172a;color:#ffd83b;font-family:'ChakraPetch',sans-serif;font-size:12px;border:2px solid #ffd83b;box-shadow:0 3px 0 #12141e;">
            Offline Standalone 3D Action Adventure
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:9px;width:100%;">
          <div class="title-mode-stack">
            <button id="btn-play-solo" class="comic-btn" style="padding:11px 16px;font-size:22px;white-space:nowrap;background:#e52521;color:#fff;">
              PLAY SOLO
            </button>
            <button id="btn-play-split" class="comic-btn" style="padding:11px 16px;font-size:22px;white-space:nowrap;background:#1868e0;color:#fff;">
              2P SPLIT-SCREEN
            </button>
            <button id="btn-play-online" class="comic-btn" style="padding:11px 16px;font-size:22px;white-space:nowrap;background:#227438;color:#fff;">
              ONLINE CO-OP
            </button>
          </div>

          <div style="display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:8px;">
            <button id="title-btn-controls" class="comic-btn" title="Controls" style="padding:7px 12px;font-size:14px;background:#1b2646;color:#fff;display:flex;align-items:center;gap:6px;">
              ${ICON_HELP}<span>CONTROLS</span>
            </button>
            <button id="title-btn-mute" class="comic-btn" title="Audio" style="padding:7px 12px;font-size:14px;background:#1b2646;color:#fff;display:flex;align-items:center;gap:6px;">
              ${ICON_VOLUME_ON}
            </button>
            <button id="title-btn-full" class="comic-btn" style="padding:7px 12px;font-size:14px;background:#263052;color:#fff;display:flex;align-items:center;gap:6px;">
              ${ICON_MAX}<span>FULL</span>
            </button>
            ${
              desktop
                ? `<button id="title-btn-quit" class="comic-btn" style="padding:7px 12px;font-size:14px;background:#3a1d2e;color:#ffd2d2;">QUIT</button>`
                : ''
            }
          </div>

          <div style="display:flex;flex-direction:column;align-items:center;gap:2px;font-family:'ChakraPetch',sans-serif;font-size:11px;text-align:center;text-shadow:0 2px 4px #000;">
            <span id="title-controllers" style="color:#78ff9b;"></span>
            <span id="title-best" style="color:#ffd83b;"></span>
          </div>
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
    this.titleEl.querySelector('#title-btn-controls')!.addEventListener('click', () => {
      this.controlsOpen = !this.controlsOpen;
      this.controlsEl.style.display = this.controlsOpen ? 'flex' : 'none';
    });
    this.titleEl.querySelector('#title-btn-mute')!.addEventListener('click', () => this.cb.onToggleMute());
    this.titleEl.querySelector('#title-btn-full')!.addEventListener('click', () => this.cb.onToggleFullscreen());
    this.titleEl.querySelector('#title-btn-quit')?.addEventListener('click', () => this.cb.onQuitApp());

    // CONTROLS HELP MODAL
    this.controlsEl = document.createElement('div');
    this.controlsEl.style.cssText =
      'display:none;position:fixed;inset:0;align-items:center;justify-content:center;background:rgba(10,15,32,0.78);pointer-events:auto;z-index:40;padding:16px;';
    this.controlsEl.innerHTML = `
      <div class="comic-plate" style="padding:20px 24px;max-width:600px;width:100%;color:#eef3ff;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h2 style="margin:0;font-family:'Bangers',sans-serif;font-size:32px;color:#ffd83b;letter-spacing:0.04em;">HOW TO PLAY POWER FRIENDS</h2>
          <button id="ctrl-close" class="comic-btn" style="padding:4px 14px;font-size:16px;background:#e52521;color:#fff;">CLOSE</button>
        </div>
        <div style="display:grid;gap:10px;font-size:13px;line-height:1.45;">
          <div style="padding:10px 12px;background:#0b1020;border-radius:8px;border:2px solid #263052;">
            <div style="font-family:'ChakraPetch',sans-serif;color:#ffd83b;margin-bottom:4px;">KEYBOARD & MOUSE (P1 / SOLO)</div>
            WASD or Arrows: Move • Shift: Sprint • Space: Jump / Pink Mech Fly • Drag Mouse: Camera • Q/E: Orbit Camera • F or Right-Click: Attack / Laser • M: Morph Hero • Z: Summon Animal Mech • G: Combine Giant Robot (5/5 Mechs) • 1-5 or Tab: Switch Cat • Esc: Pause Menu
          </div>
          <div style="padding:10px 12px;background:#0b1020;border-radius:8px;border:2px solid #263052;">
            <div style="font-family:'ChakraPetch',sans-serif;color:#52ebff;margin-bottom:4px;">2P SPLIT-SCREEN (P2)</div>
            Arrow Keys: Move • Right Shift / Slash / Num0: Jump • K: Sprint • I or Enter: Attack / Chest Laser • U: Morph / Missiles • O: Animal Mech / Shield • P: Switch Cat
          </div>
          <div style="padding:10px 12px;background:#0b1020;border-radius:8px;border:2px solid #263052;">
            <div style="font-family:'ChakraPetch',sans-serif;color:#78ff9b;margin-bottom:4px;">PS5 / XBOX CONTROLLERS & ANDROID TOUCH</div>
            Controllers: L-Stick Move • R-Stick Cam • Cross/A Jump • Square/X Attack • Tri/Y Morph • Circle/B Mech • L1/LB Switch Cat • R1/RB Giant Robot • Options/Start Pause.<br>
            Touchscreen / Android: Left thumbstick moves & sprints, drag anywhere on screen to aim camera, tap right-side buttons for Attack, Jump/Fly, Morph, Mech, and Giant Titan.
          </div>
        </div>
      </div>
    `;
    this.root.appendChild(this.controlsEl);
    this.controlsEl.querySelector('#ctrl-close')!.addEventListener('click', () => {
      this.controlsOpen = false;
      this.controlsEl.style.display = 'none';
    });

    // GAMEPLAY HUD
    this.hudEl = document.createElement('div');
    this.hudEl.style.cssText =
      'display:none;position:fixed;inset:0;padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));flex-direction:column;justify-content:space-between;pointer-events:none;z-index:12;';
    this.hudEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
        <!-- Top-Left P1 Status -->
        <div id="hud-p1-card" class="comic-plate" style="padding:10px 14px;min-width:220px;max-width:280px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span id="hud-p1-name" style="font-family:'Bangers',sans-serif;font-size:21px;letter-spacing:0.04em;color:#ffd83b;">RED CAT</span>
            <span id="hud-p1-form" style="font-family:'ChakraPetch',sans-serif;font-size:11px;padding:2px 8px;border-radius:999px;background:#263052;color:#9de1ff;">KITTY FORM</span>
          </div>
          <div style="margin-top:6px;height:10px;background:#0b0f1c;border-radius:999px;border:2px solid #12141e;overflow:hidden;">
            <div id="hud-p1-hp" style="height:100%;width:100%;background:#3de068;transition:width 0.1s;"></div>
          </div>
          <div style="margin-top:6px;display:flex;gap:12px;font-family:'ChakraPetch',sans-serif;font-size:12px;color:#e6ecff;">
            <span id="hud-score">SCORE 0</span>
            <span id="hud-rescue">RESCUE 0/10</span>
            <span id="hud-lives">LIVES 5</span>
          </div>
          <div id="hud-controllers" style="display:none;margin-top:5px;font-family:'ChakraPetch',sans-serif;font-size:10px;color:#78ff9b;"></div>
        </div>

        <!-- Top-Center Objective / Boss -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px;flex:1;max-width:440px;">
          <div id="hud-objective" class="comic-plate" style="padding:6px 14px;font-family:'ChakraPetch',sans-serif;font-size:12px;color:#fff;text-align:center;">
            Rescue citizens & defeat Robot Rodents
          </div>
          <div id="hud-boss-wrap" class="comic-plate" style="display:none;width:100%;max-width:340px;padding:6px 12px;">
            <div style="font-family:'Bangers',sans-serif;font-size:16px;color:#ff6bff;text-align:center;">MEGA RAT BOSS</div>
            <div style="margin-top:3px;height:10px;background:#100a1c;border-radius:999px;border:2px solid #12141e;overflow:hidden;">
              <div id="hud-boss-hp" style="height:100%;width:100%;background:linear-gradient(90deg,#ff3b7f,#c73bff);"></div>
            </div>
          </div>
          <div id="hud-toast" style="display:none;padding:6px 16px;border-radius:999px;background:#ffd83b;color:#12141e;font-family:'Bangers',sans-serif;font-size:20px;border:2px solid #12141e;box-shadow:0 3px 0 #12141e;text-align:center;"></div>
        </div>

        <!-- Top-Right Utility & P2 -->
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
            <button id="btn-coop" class="comic-btn" style="padding:6px 12px;font-size:16px;background:#227438;color:#fff;">CO-OP</button>
            <button id="btn-mute" class="comic-btn" style="padding:6px 12px;font-size:16px;background:#263052;color:#fff;display:flex;align-items:center;gap:6px;">
              ${ICON_VOLUME_ON}<span>ON</span>
            </button>
            <button id="btn-pause" class="comic-btn" style="padding:6px 12px;font-size:16px;background:#1b2646;color:#ffd83b;display:flex;align-items:center;gap:6px;">
              ${ICON_MENU}<span>MENU</span>
            </button>
          </div>
          <div id="hud-p2-card" class="comic-plate" style="display:none;padding:8px 12px;min-width:195px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span id="hud-p2-name" style="font-family:'Bangers',sans-serif;font-size:18px;color:#78c4ff;">P2: BLUE CAT</span>
              <span id="hud-p2-form" style="font-family:'ChakraPetch',sans-serif;font-size:11px;padding:2px 6px;border-radius:999px;background:#263052;color:#fff;">KITTY</span>
            </div>
            <div style="margin-top:4px;height:8px;background:#0b0f1c;border-radius:999px;border:2px solid #12141e;overflow:hidden;">
              <div id="hud-p2-hp" style="height:100%;width:100%;background:#40bfff;"></div>
            </div>
            <div id="hud-p2-controls" style="margin-top:4px;font-size:10px;color:#c9d6ff;">Arrows/Pad2 • I Atk • U Morph • O Mech • P Cat</div>
          </div>
        </div>
      </div>

      <!-- Bottom Center Controls + Co-op Giant Bar + Squad Switcher -->
      <div id="hud-bottom-wrap" style="display:flex;flex-direction:column;align-items:center;gap:7px;margin:0 auto;max-width:740px;">
        <div id="hud-coop-giant-bar" class="comic-plate" style="display:none;padding:7px 14px;font-family:'ChakraPetch',sans-serif;font-size:11px;color:#fff;text-align:center;line-height:1.4;border-color:#ffd83b;">
          <span style="color:#ffd83b;">P1 PILOT:</span> WASD/Pad1 Move • Space/A Stomp • F/X Punch &nbsp;|&nbsp;
          <span style="color:#52ebff;">P2 GUNNER:</span> Arrows/Pad2 Aim • I/X/RT Chest Laser • U/Y Missiles • O/B Shield
        </div>
        <div id="hud-desktop-acts" style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px;">
          <button id="btn-act-morph" class="comic-btn" style="padding:6px 12px;font-size:15px;background:#f6b818;color:#12141e;">[M] MORPH</button>
          <button id="btn-act-mech" class="comic-btn" style="padding:6px 12px;font-size:15px;background:#1868e0;color:#fff;">[Z] MECH</button>
          <button id="btn-act-giant" class="comic-btn" style="padding:6px 12px;font-size:15px;background:#e52521;color:#fff;">[G] GIANT ROBOT (0/5)</button>
          <button id="btn-act-atk" class="comic-btn" style="padding:6px 12px;font-size:15px;background:#f0649e;color:#fff;">[F] ATTACK</button>
        </div>
        <div id="hud-squad-bar" class="comic-plate" style="display:flex;gap:6px;padding:6px 8px;pointer-events:auto;"></div>
      </div>
    `;
    this.root.appendChild(this.hudEl);

    this.hudEl.querySelector('#btn-act-morph')!.addEventListener('click', () => this.cb.onMorph());
    this.hudEl.querySelector('#btn-act-mech')!.addEventListener('click', () => this.cb.onToggleMech());
    this.hudEl.querySelector('#btn-act-giant')!.addEventListener('click', () => this.cb.onToggleGiant());
    this.hudEl.querySelector('#btn-act-atk')!.addEventListener('click', () => this.cb.onAttack());
    this.hudEl.querySelector('#btn-mute')!.addEventListener('click', () => this.cb.onToggleMute());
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
      btn.className = 'comic-btn';
      btn.style.cssText = `padding:5px 10px;font-size:13px;min-height:44px;background:${spec.colorHex};color:${catId === 'yellow' || catId === 'pink' ? '#12141e' : '#fff'};display:flex;align-items:center;gap:4px;`;
      btn.textContent = `${idx + 1} ${spec.name.split(' ')[0].toUpperCase()}`;
      btn.addEventListener('click', () => this.cb.onSwitchCat(catId));
      squadBar.appendChild(btn);
    });

    // PAUSE MENU OVERLAY
    this.pauseEl = document.createElement('div');
    this.pauseEl.style.cssText =
      'display:none;position:fixed;inset:0;align-items:center;justify-content:center;background:rgba(10,15,32,0.78);pointer-events:auto;z-index:35;padding:16px;';
    this.pauseEl.innerHTML = `
      <div class="comic-plate" style="padding:22px 26px;max-width:380px;width:100%;display:flex;flex-direction:column;gap:10px;text-align:center;">
        <h2 style="margin:0 0 4px;font-family:'Bangers',sans-serif;font-size:40px;color:#ffd83b;text-shadow:3px 3px 0 #12141e;">PAUSED</h2>
        <button id="pause-resume" class="comic-btn" style="padding:10px;font-size:20px;background:#227438;color:#fff;">RESUME GAME</button>
        <button id="pause-restart" class="comic-btn" style="padding:10px;font-size:20px;background:#1868e0;color:#fff;">RESTART MISSION</button>
        <button id="pause-touch" class="comic-btn" style="padding:10px;font-size:18px;background:#263052;color:#fff;">TOUCH PAD: AUTO</button>
        <button id="pause-controls" class="comic-btn" style="padding:10px;font-size:18px;background:#263052;color:#fff;">CONTROLS GUIDE</button>
        <button id="pause-full" class="comic-btn" style="padding:10px;font-size:18px;background:#263052;color:#fff;">TOGGLE FULLSCREEN</button>
        <button id="pause-menu" class="comic-btn" style="padding:10px;font-size:20px;background:#f6b818;color:#12141e;">MAIN MENU</button>
        ${
          desktop
            ? `<button id="pause-quit" class="comic-btn" style="padding:10px;font-size:18px;background:#e52521;color:#fff;">QUIT TO DESKTOP</button>`
            : ''
        }
      </div>
    `;
    this.root.appendChild(this.pauseEl);
    this.pauseEl.querySelector('#pause-resume')!.addEventListener('click', () => this.cb.onTogglePause());
    this.pauseEl.querySelector('#pause-restart')!.addEventListener('click', () => this.cb.onRestart());
    this.pauseEl.querySelector('#pause-touch')!.addEventListener('click', () => this.cb.onCycleTouchMode());
    this.pauseEl.querySelector('#pause-controls')!.addEventListener('click', () => {
      this.controlsOpen = true;
      this.controlsEl.style.display = 'flex';
    });
    this.pauseEl.querySelector('#pause-full')!.addEventListener('click', () => this.cb.onToggleFullscreen());
    this.pauseEl.querySelector('#pause-menu')!.addEventListener('click', () => this.cb.onReturnToMenu());
    this.pauseEl.querySelector('#pause-quit')?.addEventListener('click', () => this.cb.onQuitApp());

    // ONLINE CO-OP MODAL (Non-split-screen P2P multiplayer)
    this.coopEl = document.createElement('div');
    this.coopEl.className = 'comic-plate';
    this.coopEl.style.cssText =
      'display:none;position:fixed;top:76px;right:16px;width:min(380px,calc(100vw - 32px));padding:14px;pointer-events:auto;z-index:25;';
    this.coopEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <span style="font-family:'Bangers',sans-serif;font-size:22px;color:#ffd83b;">ONLINE CO-OP (NO SPLIT-SCREEN)</span>
        <button id="coop-close" class="comic-btn" style="padding:3px 10px;min-height:36px;font-size:14px;background:#e52521;color:#fff;">CLOSE</button>
      </div>
      <div id="coop-status" style="font-family:'ChakraPetch',sans-serif;font-size:12px;color:#9de1ff;margin-bottom:6px;">Status: Offline</div>
      <div style="font-size:11px;color:#b8c7ee;margin-bottom:8px;line-height:1.35;">
        Solo & 2P Split-Screen work 100% offline. Online Co-op connects two separate screens over Internet or Wi-Fi/LAN.
      </div>
      <button id="coop-tab" class="comic-btn" style="width:100%;padding:8px;font-size:15px;background:#1868e0;color:#fff;margin-bottom:8px;">
        SAME-DEVICE WINDOW LINK
      </button>
      <div style="display:flex;gap:6px;margin-bottom:6px;">
        <button id="coop-host" class="comic-btn" style="flex:1;padding:6px;font-size:14px;background:#227438;color:#fff;">1. HOST INVITE</button>
        <button id="coop-join" class="comic-btn" style="flex:1;padding:6px;font-size:14px;background:#f0649e;color:#fff;">2. JOIN CODE</button>
      </div>
      <textarea id="coop-input" rows="3" placeholder="Paste Friend Invite or Reply Code here..." style="width:100%;background:#0b0f1c;color:#fff;border:2px solid #2e3b64;border-radius:8px;padding:6px;font-size:11px;font-family:monospace;resize:none;user-select:text;-webkit-user-select:text;"></textarea>
      <div style="display:flex;gap:6px;margin-top:6px;">
        <button id="coop-copy" class="comic-btn" style="padding:7px 12px;font-size:14px;background:#263052;color:#fff;">COPY</button>
        <button id="coop-apply" class="comic-btn" style="flex:1;padding:7px;font-size:15px;background:#f6b818;color:#12141e;">
          3. CONNECT WITH REPLY
        </button>
      </div>
      <div id="coop-feedback" style="margin-top:6px;font-family:'ChakraPetch',sans-serif;font-size:11px;color:#ffd83b;min-height:15px;"></div>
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
        fb.style.color = '#ffd83b';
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
          fb.style.color = '#ffd83b';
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
          fb.style.color = '#ffd83b';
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

    // GAMEOVER / VICTORY OVERLAY
    this.gameoverEl = document.createElement('div');
    this.gameoverEl.style.cssText =
      'display:none;position:fixed;inset:0;align-items:center;justify-content:center;background:rgba(10,15,32,0.80);pointer-events:auto;z-index:30;padding:16px;';
    this.gameoverEl.innerHTML = `
      <div class="comic-plate" style="padding:26px 30px;text-align:center;max-width:440px;width:100%;">
        <h2 id="go-title" style="margin:0;font-family:'Bangers',sans-serif;font-size:48px;color:#ffd83b;text-shadow:3px 3px 0 #12141e;">TOWN SAVED</h2>
        <p id="go-stats" style="margin:10px 0 18px;font-size:16px;color:#eef3ff;"></p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button id="btn-replay" class="comic-btn" style="padding:12px 24px;font-size:22px;background:#e52521;color:#fff;">PLAY AGAIN</button>
          <button id="btn-go-menu" class="comic-btn" style="padding:12px 20px;font-size:22px;background:#263052;color:#ffd83b;">MAIN MENU</button>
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

  public update(s: HudSnapshot): void {
    if (s.screen !== this.lastScreen) {
      this.lastScreen = s.screen;
      this.titleEl.style.display = s.screen === 'title' ? 'flex' : 'none';
      this.hudEl.style.display = s.screen === 'playing' ? 'flex' : 'none';
      this.gameoverEl.style.display = s.screen === 'gameover' ? 'flex' : 'none';
      if (s.screen !== 'playing') {
        this.coopOpen = false;
        this.syncCoopVisibility();
      }
    }

    this.pauseEl.style.display = s.screen === 'playing' && s.paused ? 'flex' : 'none';
    const touchLabel =
      s.touchMode === 'auto' ? 'TOUCH PAD: AUTO' : s.touchMode === 'on' ? 'TOUCH PAD: ON' : 'TOUCH PAD: OFF';
    (this.pauseEl.querySelector('#pause-touch') as HTMLElement).textContent = touchLabel;

    const titleMuteBtn = this.titleEl.querySelector('#title-btn-mute') as HTMLElement;
    titleMuteBtn.innerHTML = s.muted ? ICON_VOLUME_OFF : ICON_VOLUME_ON;

    // Unified full-screen during Giant Robot & its cinematics
    const isUnifiedFullScreen = s.giantSequence !== 'none';
    this.splitDividerEl.style.display =
      s.screen === 'playing' && s.mode === 'split' && !isUnifiedFullScreen ? 'block' : 'none';

    // Cinematic banner
    if (s.screen === 'playing' && (s.giantSequence === 'combining' || s.giantSequence === 'breaking')) {
      this.cinemaBannerEl.style.display = 'block';
      this.cinemaBannerEl.textContent =
        s.giantSequence === 'combining'
          ? 'POWER TITAN COMBINING'
          : 'BREAKING APART INTO ANIMAL MECHS';
    } else {
      this.cinemaBannerEl.style.display = 'none';
    }

    // P2 Gunner Reticle
    if (s.screen === 'playing' && s.reticle && s.reticle.visible) {
      this.reticleEl.style.display = 'block';
      this.reticleEl.style.left = `${s.reticle.x}px`;
      this.reticleEl.style.top = `${s.reticle.y}px`;
    } else {
      this.reticleEl.style.display = 'none';
    }

    const ctrlSummary =
      s.controllers.length > 0
        ? `CONTROLLERS: ${s.controllers.map((c) => `P${c.slot} ${c.label}`).join(' • ')}`
        : '';

    const titleCtrl = this.titleEl.querySelector('#title-controllers') as HTMLElement;
    if (titleCtrl) {
      titleCtrl.textContent = ctrlSummary || 'Supports Keyboard, Touch, and up to 4 PS5 / Xbox Controllers';
    }

    const bestEl = this.titleEl.querySelector('#title-best') as HTMLElement;
    if (bestEl) {
      bestEl.textContent = s.bestScore > 0 ? `BEST SCORE: ${s.bestScore}` : '';
    }

    if (s.screen === 'gameover') {
      (this.gameoverEl.querySelector('#go-title') as HTMLElement).textContent = s.victory
        ? 'POWER FRIENDS VICTORY'
        : 'RECHARGE AND RETRY';
      (this.gameoverEl.querySelector('#go-stats') as HTMLElement).textContent =
        `Final Score: ${s.score}  •  Citizens Rescued: ${s.rescued}/${s.totalCitizens}  •  Mecha Rodents Defeated: ${s.enemiesDefeated}`;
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
    const p1Name = this.hudEl.querySelector('#hud-p1-name') as HTMLElement;
    p1Name.textContent = s.giantActive ? 'POWER TITAN' : spec1.name.toUpperCase();
    p1Name.style.color = s.giantActive ? '#ffd83b' : spec1.colorHex;

    const p1Form = this.hudEl.querySelector('#hud-p1-form') as HTMLElement;
    p1Form.textContent = s.giantActive
      ? s.mode === 'split'
        ? 'P1 PILOT'
        : 'GIANT ROBOT'
      : s.p1.form === 'mech'
        ? spec1.mechName.toUpperCase()
        : s.p1.form === 'hero'
          ? 'ARMORED HERO'
          : s.p1.wallRunning
            ? 'WALL-RUN'
            : 'KITTY FORM';

    const hpPct = Math.max(0, Math.min(100, (s.p1.hp / s.p1.maxHp) * 100));
    (this.hudEl.querySelector('#hud-p1-hp') as HTMLElement).style.width = `${hpPct}%`;
    (this.hudEl.querySelector('#hud-score') as HTMLElement).textContent = `SCORE ${s.score}`;
    (this.hudEl.querySelector('#hud-rescue') as HTMLElement).textContent = `RESCUE ${s.rescued}/${s.totalCitizens}`;
    (this.hudEl.querySelector('#hud-lives') as HTMLElement).textContent = `LIVES ${s.lives}`;

    const objEl = this.hudEl.querySelector('#hud-objective') as HTMLElement;
    if (s.giantActive) {
      if (s.mode === 'split') {
        objEl.textContent =
          `UNIFIED CO-OP TITAN • Laser: ${s.laserCooldown <= 0 ? 'READY' : s.laserCooldown.toFixed(1) + 's'} • Missiles: ${s.missileCooldown <= 0 ? 'READY' : s.missileCooldown.toFixed(1) + 's'}${s.shieldActive ? ' • SHIELD ON' : ''}`;
      } else {
        objEl.textContent =
          s.laserCooldown <= 0
            ? 'POWER LASER READY [F / RT] • Punch & Stomp buildings'
            : `Laser recharging (${s.laserCooldown.toFixed(1)}s) • [F] Giant Punch • [Z] Missiles`;
      }
    } else if (s.p1.form === 'mech') {
      objEl.textContent = `${spec1.mechName} (${s.mechsReadyCount}/5 Mechs Ready)${spec1.canFlyInMech ? ' • Hold Space/Fly to Fly' : ''}`;
    } else {
      objEl.textContent = `Morph [M] & summon all 5 Animal Mechs [Z] to unite (${s.mechsReadyCount}/5 Ready)`;
    }

    const bossWrap = this.hudEl.querySelector('#hud-boss-wrap') as HTMLElement;
    if (s.bossMaxHp > 0 && s.bossHp > 0) {
      bossWrap.style.display = 'block';
      (this.hudEl.querySelector('#hud-boss-hp') as HTMLElement).style.width = `${(s.bossHp / s.bossMaxHp) * 100}%`;
    } else {
      bossWrap.style.display = 'none';
    }

    const toastEl = this.hudEl.querySelector('#hud-toast') as HTMLElement;
    if (s.toastText) {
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
        ? 'P2: TITAN GUNNER'
        : `P2: ${spec2.name.toUpperCase()}`;
      (this.hudEl.querySelector('#hud-p2-form') as HTMLElement).textContent = s.giantActive
        ? s.shieldActive
          ? 'SHIELD'
          : 'WEAPONS'
        : s.p2.form === 'mech'
          ? 'MECH'
          : s.p2.form === 'hero'
            ? 'HERO'
            : 'KITTY';
      (this.hudEl.querySelector('#hud-p2-hp') as HTMLElement).style.width = `${Math.max(
        0,
        (s.p2.hp / s.p2.maxHp) * 100
      )}%`;
      (this.hudEl.querySelector('#hud-p2-controls') as HTMLElement).textContent = s.giantActive
        ? 'Arrows/Pad2 Aim • I/RT Laser • U Missiles • O Shield'
        : 'Arrows/Pad2 • I Atk • U Morph • O Mech • P Cat';
    } else {
      p2Card.style.display = 'none';
    }

    // Hide bottom bar during cinematics for clean dramatic framing
    const bottomWrap = this.hudEl.querySelector('#hud-bottom-wrap') as HTMLElement;
    bottomWrap.style.display = s.giantSequence === 'combining' || s.giantSequence === 'breaking' ? 'none' : 'flex';

    // Co-op Giant Robot control bar
    const coopGiantBar = this.hudEl.querySelector('#hud-coop-giant-bar') as HTMLElement;
    coopGiantBar.style.display = s.giantActive && s.mode === 'split' ? 'block' : 'none';

    // Action button labels
    (this.hudEl.querySelector('#btn-act-morph') as HTMLElement).textContent =
      s.p1.form === 'kitty' ? '[M] MORPH UP' : '[M] KITTY FORM';
    (this.hudEl.querySelector('#btn-act-mech') as HTMLElement).textContent =
      s.giantActive ? '[Z] MISSILES' : s.p1.form === 'mech' ? '[Z] EXIT MECH' : '[Z] CALL MECH';
    const giantBtn = this.hudEl.querySelector('#btn-act-giant') as HTMLElement;
    giantBtn.textContent = s.giantActive
      ? '[G] BREAK APART'
      : s.mechsReadyCount === 5
        ? '[G] UNITE TITAN (5/5)'
        : `[G] GIANT ROBOT (${s.mechsReadyCount}/5)`;
    giantBtn.style.background = s.giantActive || s.mechsReadyCount === 5 ? '#e52521' : '#553a48';
    (this.hudEl.querySelector('#btn-act-atk') as HTMLElement).textContent = s.giantActive
      ? s.mode === 'split'
        ? '[F] GIANT PUNCH'
        : '[F] CHEST LASER'
      : '[F] ATTACK';

    // Squad bar occupancy + form readiness tag (quiet text tags, no emoji slop)
    CAT_ORDER.forEach((catId, idx) => {
      const btn = this.hudEl.querySelector(`#squad-btn-${catId}`) as HTMLButtonElement;
      const occ = s.occupants[catId];
      const form = s.catForms[catId];
      const formTag = form === 'mech' ? ' [M]' : form === 'hero' ? ' [H]' : '';
      const spec = CAT_SPECS[catId];
      const short = spec.name.split(' ')[0].toUpperCase();
      if (occ === 'p1') {
        btn.textContent = `P1 ${short}${formTag}`;
        btn.disabled = false;
        btn.style.outline = '3px solid #ffffff';
      } else if (occ === 'p2') {
        btn.textContent = `P2 ${short}${formTag}`;
        btn.disabled = true;
        btn.style.outline = '2px solid #40bfff';
      } else if (occ === 'remote') {
        btn.textContent = `NET ${short}${formTag}`;
        btn.disabled = true;
        btn.style.outline = '2px solid #78ff9b';
      } else {
        btn.textContent = `${idx + 1} ${short}${formTag}`;
        btn.disabled = false;
        btn.style.outline = form === 'mech' ? '2px solid #78ff9b' : 'none';
      }
    });
  }
}
