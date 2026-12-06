export type ControllerBrand = 'ps' | 'xbox' | 'standard';

export interface ControllerSlotInfo {
  slot: number; // 1-based player slot (1..4)
  padIndex: number;
  brand: ControllerBrand;
  label: string;
  id: string;
}

export interface GamepadInputState {
  connected: boolean;
  brand: ControllerBrand;
  label: string;
  moveX: number;
  moveZ: number;
  lookX: number;
  lookY: number;
  jumpHeld: boolean;
  sprintHeld: boolean;
  specialHeld: boolean;
  // Edge-triggered presses
  jumpPressed: boolean;
  attackPressed: boolean;
  morphPressed: boolean;
  mechPressed: boolean;
  switchCatPressed: boolean;
  giantPressed: boolean;
  specialPressed: boolean;
  startPressed: boolean;
}

const DEADZONE = 0.18;

function detectBrand(id: string): { brand: ControllerBrand; label: string } {
  const lower = id.toLowerCase();
  if (
    lower.includes('dualsense') ||
    lower.includes('dualshock') ||
    lower.includes('playstation') ||
    lower.includes('054c') ||
    lower.includes('sony') ||
    lower.includes('ps5') ||
    lower.includes('ps4')
  ) {
    return { brand: 'ps', label: lower.includes('dualsense') || lower.includes('0ce6') ? 'PS5' : 'PS' };
  }
  if (
    lower.includes('xbox') ||
    lower.includes('xinput') ||
    lower.includes('045e') ||
    lower.includes('microsoft')
  ) {
    return { brand: 'xbox', label: 'XBOX' };
  }
  return { brand: 'standard', label: 'PAD' };
}

function applyRadialDeadzone(x: number, y: number): [number, number] {
  const mag = Math.hypot(x, y);
  if (mag < DEADZONE) return [0, 0];
  const scaled = Math.min(1, (mag - DEADZONE) / (1 - DEADZONE));
  return [(x / mag) * scaled, (y / mag) * scaled];
}

function isBtnDown(gp: Gamepad, idx: number, threshold = 0.35): boolean {
  const b = gp.buttons[idx];
  if (!b) return false;
  return b.pressed || b.value > threshold;
}

function makeEmptyState(): GamepadInputState {
  return {
    connected: false,
    brand: 'standard',
    label: '',
    moveX: 0,
    moveZ: 0,
    lookX: 0,
    lookY: 0,
    jumpHeld: false,
    sprintHeld: false,
    specialHeld: false,
    jumpPressed: false,
    attackPressed: false,
    morphPressed: false,
    mechPressed: false,
    switchCatPressed: false,
    giantPressed: false,
    specialPressed: false,
    startPressed: false,
  };
}

/**
 * Multi-Controller Gamepad Manager supporting up to 4 simultaneous PS5 DualSense,
 * Xbox Series/One, and standard W3C gamepads via navigator.getGamepads().
 *
 * Standard Button Layout (PS5 / Xbox):
 *  - Left Stick / D-Pad : Move
 *  - Right Stick        : Camera / P2 Turret Aim
 *  - Button 0 (Cross/A) : Jump / Fly / Giant Stomp
 *  - Button 2 (Square/X): Attack / Melee Punch
 *  - Button 3 (Tri/Y)   : Morph / Demorph (or P2 Missiles in Giant Co-op)
 *  - Button 1 (Circle/B): Summon / Exit Animal Mech (or P2 Shield in Giant Co-op)
 *  - Button 4 (L1/LB)   : Switch Cat
 *  - Button 5 (R1/RB)   : Combine / Break-Apart Giant Robot
 *  - Button 6 (L2/LT)   : Sprint / Boost
 *  - Button 7 (R2/RT)   : Special / Chest Laser
 *  - Button 9 (Opt/Menu): Start / Replay
 */
export class GamepadManager {
  private prevButtons = new Map<number, boolean[]>();
  private states: GamepadInputState[] = [
    makeEmptyState(),
    makeEmptyState(),
    makeEmptyState(),
    makeEmptyState(),
  ];
  private connectedSlots: ControllerSlotInfo[] = [];
  private onNotify?: (msg: string) => void;

  constructor(onNotify?: (msg: string) => void) {
    this.onNotify = onNotify;
    if (typeof window !== 'undefined') {
      window.addEventListener('gamepadconnected', (e) => {
        const gp = (e as GamepadEvent).gamepad;
        const { label } = detectBrand(gp.id);
        this.poll();
        const assigned = this.connectedSlots.find((s) => s.padIndex === gp.index);
        const slotNum = assigned ? assigned.slot : gp.index + 1;
        this.onNotify?.(`P${slotNum} ${label} CONTROLLER CONNECTED!`);
      });
      window.addEventListener('gamepaddisconnected', (e) => {
        const gp = (e as GamepadEvent).gamepad;
        this.prevButtons.delete(gp.index);
        const { label } = detectBrand(gp.id);
        this.poll();
        this.onNotify?.(`${label} CONTROLLER DISCONNECTED`);
      });
    }
  }

  public poll(): void {
    const rawPads = navigator.getGamepads ? navigator.getGamepads() : [];
    const activePads: Gamepad[] = [];
    for (let i = 0; i < rawPads.length; i++) {
      const gp = rawPads[i];
      if (gp && gp.connected) {
        activePads.push(gp);
        if (activePads.length >= 4) break;
      }
    }

    this.connectedSlots = [];

    for (let slotIdx = 0; slotIdx < 4; slotIdx++) {
      const gp = activePads[slotIdx];
      if (!gp) {
        this.states[slotIdx] = makeEmptyState();
        continue;
      }

      const { brand, label } = detectBrand(gp.id);
      this.connectedSlots.push({
        slot: slotIdx + 1,
        padIndex: gp.index,
        brand,
        label,
        id: gp.id,
      });

      const prev = this.prevButtons.get(gp.index) ?? [];
      const cur: boolean[] = [];
      for (let b = 0; b < 18; b++) {
        cur[b] = isBtnDown(gp, b, b === 6 || b === 7 ? 0.35 : 0.5);
      }
      const justPressed = (b: number) => Boolean(cur[b] && !prev[b]);

      // Left stick + D-pad fallback
      let [mx, mz] = applyRadialDeadzone(gp.axes[0] ?? 0, gp.axes[1] ?? 0);
      if (cur[12]) mz -= 1; // D-pad Up
      if (cur[13]) mz += 1; // D-pad Down
      if (cur[14]) mx -= 1; // D-pad Left
      if (cur[15]) mx += 1; // D-pad Right
      const mLen = Math.hypot(mx, mz);
      if (mLen > 1) {
        mx /= mLen;
        mz /= mLen;
      }

      // Right stick (axes 2 & 3 on standard PS5/Xbox mapping)
      const [lx, ly] = applyRadialDeadzone(gp.axes[2] ?? 0, gp.axes[3] ?? 0);

      this.states[slotIdx] = {
        connected: true,
        brand,
        label,
        moveX: mx,
        moveZ: mz,
        lookX: lx,
        lookY: ly,
        jumpHeld: cur[0],
        sprintHeld: cur[6] || cur[10], // L2/LT or L3
        specialHeld: cur[7],
        jumpPressed: justPressed(0),
        mechPressed: justPressed(1),
        attackPressed: justPressed(2),
        morphPressed: justPressed(3),
        switchCatPressed: justPressed(4),
        giantPressed: justPressed(5),
        specialPressed: justPressed(7),
        startPressed: justPressed(9),
      };

      this.prevButtons.set(gp.index, cur);
    }
  }

  public getSlot(slot: 1 | 2 | 3 | 4): GamepadInputState {
    return this.states[slot - 1] ?? makeEmptyState();
  }

  public getConnectedSlots(): ControllerSlotInfo[] {
    return this.connectedSlots;
  }
}
