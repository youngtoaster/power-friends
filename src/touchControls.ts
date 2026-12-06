import { isTouchCapable } from './platform';

export interface TouchInputState {
  moveX: number;
  moveZ: number;
  jumpHeld: boolean;
  sprintHeld: boolean;
}

export interface TouchCallbacks {
  onAttack(): void;
  onMorph(): void;
  onMech(): void;
  onGiant(): void;
}

export type TouchModeSetting = 'auto' | 'on' | 'off';

export class TouchControls {
  private layer: HTMLDivElement;
  private stickZone: HTMLDivElement;
  private stickKnob: HTMLDivElement;
  private btnAtk: HTMLButtonElement;
  private btnJump: HTMLButtonElement;
  private btnMorph: HTMLButtonElement;
  private btnMech: HTMLButtonElement;
  private btnGiant: HTMLButtonElement;

  private cb: TouchCallbacks;
  private stickPointerId: number | null = null;
  private jumpPointerId: number | null = null;
  private moveX = 0;
  private moveZ = 0;
  private jumpHeld = false;
  private sprintHeld = false;
  private gameActive = false;
  public mode: TouchModeSetting = 'auto';

  constructor(root: HTMLElement, cb: TouchCallbacks) {
    this.cb = cb;

    this.layer = document.createElement('div');
    this.layer.className = 'touch-pad-layer';
    this.layer.style.display = 'none';

    this.stickZone = document.createElement('div');
    this.stickZone.className = 'touch-stick-zone';
    this.stickKnob = document.createElement('div');
    this.stickKnob.className = 'touch-stick-knob';
    this.stickZone.appendChild(this.stickKnob);

    const actions = document.createElement('div');
    actions.className = 'touch-actions';

    this.btnMorph = this.makeActionBtn('MORPH', '#f6b818', '#12141e');
    this.btnMech = this.makeActionBtn('MECH', '#1868e0', '#ffffff');
    this.btnGiant = this.makeActionBtn('TITAN', '#7b2cbf', '#ffffff');
    this.btnJump = this.makeActionBtn('JUMP', '#227438', '#ffffff');
    this.btnAtk = this.makeActionBtn('ATK', '#e52521', '#ffffff', true);

    const spacer = document.createElement('div');
    actions.append(this.btnMorph, this.btnMech, this.btnGiant, spacer, this.btnJump, this.btnAtk);
    this.layer.append(this.stickZone, actions);
    root.appendChild(this.layer);

    this.bindStick();
    this.bindButtons();
  }

  private makeActionBtn(label: string, bg: string, fg: string, primary = false): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `touch-act-btn${primary ? ' primary' : ''}`;
    btn.style.background = bg;
    btn.style.color = fg;
    btn.textContent = label;
    return btn;
  }

  private bindStick(): void {
    const updateFromPointer = (clientX: number, clientY: number) => {
      const rect = this.stickZone.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = Math.max(24, rect.width * 0.38);
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      this.stickKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      const normX = dx / maxR;
      const normZ = dy / maxR;
      const mag = Math.hypot(normX, normZ);
      if (mag < 0.14) {
        this.moveX = 0;
        this.moveZ = 0;
        this.sprintHeld = false;
      } else {
        this.moveX = normX;
        this.moveZ = normZ;
        this.sprintHeld = mag > 0.90;
      }
    };

    const resetStick = () => {
      this.stickPointerId = null;
      this.moveX = 0;
      this.moveZ = 0;
      this.sprintHeld = false;
      this.stickKnob.style.transform = 'translate(0px, 0px)';
    };

    this.stickZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.stickPointerId !== null) return;
      this.stickPointerId = e.pointerId;
      this.stickZone.setPointerCapture?.(e.pointerId);
      updateFromPointer(e.clientX, e.clientY);
    });

    this.stickZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stickPointerId) return;
      e.preventDefault();
      e.stopPropagation();
      updateFromPointer(e.clientX, e.clientY);
    });

    const onEnd = (e: PointerEvent) => {
      if (e.pointerId !== this.stickPointerId) return;
      e.stopPropagation();
      resetStick();
    };
    this.stickZone.addEventListener('pointerup', onEnd);
    this.stickZone.addEventListener('pointercancel', onEnd);
  }

  private bindButtons(): void {
    const wireTap = (btn: HTMLButtonElement, fn: () => void) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      });
    };

    wireTap(this.btnAtk, () => this.cb.onAttack());
    wireTap(this.btnMorph, () => this.cb.onMorph());
    wireTap(this.btnMech, () => this.cb.onMech());
    wireTap(this.btnGiant, () => this.cb.onGiant());

    this.btnJump.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.jumpPointerId = e.pointerId;
      this.jumpHeld = true;
      this.btnJump.setPointerCapture?.(e.pointerId);
    });
    const endJump = (e: PointerEvent) => {
      if (e.pointerId !== this.jumpPointerId) return;
      e.stopPropagation();
      this.jumpPointerId = null;
      this.jumpHeld = false;
    };
    this.btnJump.addEventListener('pointerup', endJump);
    this.btnJump.addEventListener('pointercancel', endJump);
  }

  public setMode(mode: TouchModeSetting): void {
    this.mode = mode;
    this.refreshVisibility();
  }

  public cycleMode(): TouchModeSetting {
    this.mode = this.mode === 'auto' ? 'on' : this.mode === 'on' ? 'off' : 'auto';
    this.refreshVisibility();
    return this.mode;
  }

  public isVisible(): boolean {
    if (!this.gameActive) return false;
    if (this.mode === 'on') return true;
    if (this.mode === 'off') return false;
    return isTouchCapable();
  }

  public updateState(active: boolean, isMech: boolean, isGiant: boolean, canFly: boolean, mechsReadyCount: number): void {
    this.gameActive = active;
    if (!active) {
      this.moveX = 0;
      this.moveZ = 0;
      this.jumpHeld = false;
      this.sprintHeld = false;
      this.stickPointerId = null;
      this.jumpPointerId = null;
      this.stickKnob.style.transform = 'translate(0px, 0px)';
    }
    this.refreshVisibility();

    this.btnAtk.textContent = isGiant ? 'LASER' : 'ATK';
    this.btnJump.textContent = isGiant ? 'STOMP' : isMech && canFly ? 'FLY' : 'JUMP';
    this.btnMech.textContent = isGiant ? 'MSL' : isMech ? 'EXIT' : 'MECH';
    this.btnMorph.style.opacity = isGiant ? '0.35' : '1';
    this.btnGiant.textContent = isGiant ? 'SPLIT' : `TITAN\n${mechsReadyCount}/5`;
    this.btnGiant.style.background = isGiant || mechsReadyCount === 5 ? '#e52521' : '#52345c';
  }

  private refreshVisibility(): void {
    this.layer.style.display = this.isVisible() ? 'block' : 'none';
  }

  public getInput(): TouchInputState {
    return {
      moveX: this.moveX,
      moveZ: this.moveZ,
      jumpHeld: this.jumpHeld,
      sprintHeld: this.sprintHeld,
    };
  }
}
