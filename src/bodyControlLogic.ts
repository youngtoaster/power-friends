export interface PoseLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export type BodyGestureKind =
  | 'idle'
  | 'walk'
  | 'turn_left'
  | 'turn_right'
  | 'punch_left'
  | 'punch_right'
  | 'laser'
  | 'missiles'
  | 'shield'
  | 'jump';

export interface BodyMirrorPose {
  active: boolean;
  /** Shoulder pitch (X rotation): 0 = down at sides, -PI/2 = straight forward, -PI = straight up */
  leftArmX: number;
  /** Shoulder abduction/roll (Z rotation): positive = out to Mega Zord's left */
  leftArmZ: number;
  /** Elbow bend (X rotation, negative bends forearm up/forward) */
  leftForearmX: number;
  rightArmX: number;
  rightArmZ: number;
  rightForearmX: number;
  torsoYaw: number;
  torsoRoll: number;
  headYaw: number;
}

export interface BodyControlCommand {
  tracking: boolean;
  calibrated: boolean;
  /** 0..1 forward walk speed from marching / fake walking in place */
  walkSpeed: number;
  /** -1..1 turn steering (+1 = turn left, -1 = turn right) */
  turnRate: number;
  /** One-shot triggers (true on the single frame a gesture fires) */
  punchSide: 'left' | 'right' | null;
  fireLaser: boolean;
  fireMissiles: boolean;
  triggerShield: boolean;
  triggerJump: boolean;
  /** Human-readable live action state for HUD indicator */
  activeGesture: BodyGestureKind;
  gestureLabel: string;
  /** Continuous live upper-body angles mirrored onto the Mega Zord rig */
  mirrorPose: BodyMirrorPose;
}

export interface BodyCalibration {
  samples: number;
  ready: boolean;
  shoulderMidX: number;
  shoulderMidY: number;
  shoulderWidth: number;
  shoulderZDiff: number;
  hipMidY: number;
}

export interface BodyPoseProcessorState {
  calibration: BodyCalibration;
  prevTimeSec: number;
  prevWristLZ: number;
  prevWristRZ: number;
  prevKneeDiff: number;
  prevShoulderTilt: number;
  prevShoulderMidY: number;
  hasPrev: boolean;
  /** Smoothed outputs */
  walkEnergy: number;
  smoothedTurn: number;
  mirrorPose: BodyMirrorPose;
  /** Hold timers for intentional multi-limb gestures */
  laserHold: number;
  missilesHold: number;
  shieldHold: number;
  /** Cooldowns (seconds) */
  punchCooldownL: number;
  punchCooldownR: number;
  laserCooldown: number;
  missilesCooldown: number;
  shieldCooldown: number;
  jumpCooldown: number;
  /** Brief display hold for triggered action label */
  lastActionLabel: string;
  lastActionKind: BodyGestureKind;
  lastActionTimer: number;
}

// Standard MediaPipe PoseLandmarker landmark indices
export const LM = {
  NOSE: 0,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

export function createNeutralMirrorPose(): BodyMirrorPose {
  return {
    active: false,
    leftArmX: -0.28,
    leftArmZ: 0.18,
    leftForearmX: -0.55,
    rightArmX: -0.28,
    rightArmZ: -0.18,
    rightForearmX: -0.55,
    torsoYaw: 0,
    torsoRoll: 0,
    headYaw: 0,
  };
}

export function createBodyPoseProcessorState(): BodyPoseProcessorState {
  return {
    calibration: {
      samples: 0,
      ready: false,
      shoulderMidX: 0.5,
      shoulderMidY: 0.35,
      shoulderWidth: 0.24,
      shoulderZDiff: 0,
      hipMidY: 0.65,
    },
    prevTimeSec: 0,
    prevWristLZ: 0,
    prevWristRZ: 0,
    prevKneeDiff: 0,
    prevShoulderTilt: 0,
    prevShoulderMidY: 0.35,
    hasPrev: false,
    walkEnergy: 0,
    smoothedTurn: 0,
    mirrorPose: createNeutralMirrorPose(),
    laserHold: 0,
    missilesHold: 0,
    shieldHold: 0,
    punchCooldownL: 0,
    punchCooldownR: 0,
    laserCooldown: 0,
    missilesCooldown: 0,
    shieldCooldown: 0,
    jumpCooldown: 0,
    lastActionLabel: 'READY — STEP OR PUNCH!',
    lastActionKind: 'idle',
    lastActionTimer: 0,
  };
}

export function resetBodyCalibration(state: BodyPoseProcessorState): void {
  state.calibration = {
    samples: 0,
    ready: false,
    shoulderMidX: 0.5,
    shoulderMidY: 0.35,
    shoulderWidth: 0.24,
    shoulderZDiff: 0,
    hipMidY: 0.65,
  };
  state.walkEnergy = 0;
  state.smoothedTurn = 0;
  state.laserHold = 0;
  state.missilesHold = 0;
  state.shieldHold = 0;
  state.hasPrev = false;
  state.lastActionLabel = 'CALIBRATING... STAND STILL';
  state.lastActionKind = 'idle';
  state.lastActionTimer = 0.8;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function vis(lm: PoseLandmark | undefined): number {
  if (!lm) return 0;
  return lm.visibility === undefined ? 1 : lm.visibility;
}

function dist2(a: PoseLandmark, b: PoseLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function dist3(a: PoseLandmark, b: PoseLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function angleAtJoint(a: PoseLandmark, b: PoseLandmark, c: PoseLandmark): number {
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const baz = (a.z - b.z) * 0.65;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const bcz = (c.z - b.z) * 0.65;
  const magA = Math.hypot(bax, bay, baz);
  const magC = Math.hypot(bcx, bcy, bcz);
  if (magA < 1e-5 || magC < 1e-5) return Math.PI;
  const cos = clamp((bax * bcx + bay * bcy + baz * bcz) / (magA * magC), -1, 1);
  return Math.acos(cos);
}

function emptyCommand(state: BodyPoseProcessorState, tracking: boolean): BodyControlCommand {
  return {
    tracking,
    calibrated: state.calibration.ready,
    walkSpeed: state.walkEnergy,
    turnRate: state.smoothedTurn,
    punchSide: null,
    fireLaser: false,
    fireMissiles: false,
    triggerShield: false,
    triggerJump: false,
    activeGesture: 'idle',
    gestureLabel: tracking ? 'CALIBRATING... STAND FACING CAMERA' : 'STEP INTO CAMERA VIEW',
    mirrorPose: { ...state.mirrorPose, active: false },
  };
}

/**
 * Processes a frame of 33 MediaPipe Pose landmarks into smooth, fluid Mega Zord controls.
 * Pure & deterministic — safe to unit-test with synthetic pose sequences.
 */
export function processBodyPoseFrame(
  state: BodyPoseProcessorState,
  landmarks: PoseLandmark[] | null | undefined,
  dtRaw: number
): BodyControlCommand {
  const dt = clamp(dtRaw, 1 / 120, 0.12);

  // Decay cooldowns every frame
  state.punchCooldownL = Math.max(0, state.punchCooldownL - dt);
  state.punchCooldownR = Math.max(0, state.punchCooldownR - dt);
  state.laserCooldown = Math.max(0, state.laserCooldown - dt);
  state.missilesCooldown = Math.max(0, state.missilesCooldown - dt);
  state.shieldCooldown = Math.max(0, state.shieldCooldown - dt);
  state.jumpCooldown = Math.max(0, state.jumpCooldown - dt);
  state.lastActionTimer = Math.max(0, state.lastActionTimer - dt);

  if (!landmarks || landmarks.length < 25) {
    state.walkEnergy = Math.max(0, state.walkEnergy - dt * 2.2);
    state.smoothedTurn = lerp(state.smoothedTurn, 0, dt * 6);
    state.hasPrev = false;
    state.laserHold = 0;
    state.missilesHold = 0;
    state.shieldHold = 0;
    return emptyCommand(state, false);
  }

  const nose = landmarks[LM.NOSE];
  const shL = landmarks[LM.LEFT_SHOULDER];
  const shR = landmarks[LM.RIGHT_SHOULDER];
  const elL = landmarks[LM.LEFT_ELBOW];
  const elR = landmarks[LM.RIGHT_ELBOW];
  const wrL = landmarks[LM.LEFT_WRIST];
  const wrR = landmarks[LM.RIGHT_WRIST];
  const hipL = landmarks[LM.LEFT_HIP];
  const hipR = landmarks[LM.RIGHT_HIP];
  const kneeL = landmarks[LM.LEFT_KNEE];
  const kneeR = landmarks[LM.RIGHT_KNEE];

  if (vis(shL) < 0.35 || vis(shR) < 0.35) {
    state.walkEnergy = Math.max(0, state.walkEnergy - dt * 2.2);
    state.smoothedTurn = lerp(state.smoothedTurn, 0, dt * 6);
    state.hasPrev = false;
    return emptyCommand(state, false);
  }

  const shMidX = (shL.x + shR.x) * 0.5;
  const shMidY = (shL.y + shR.y) * 0.5;
  const shMidZ = (shL.z + shR.z) * 0.5;
  const shWidthRaw = Math.max(0.08, dist2(shL, shR));
  const shZDiff = shL.z - shR.z;
  const hipsVisible = vis(hipL) > 0.35 && vis(hipR) > 0.35;
  const hipMidY = hipsVisible ? (hipL.y + hipR.y) * 0.5 : shMidY + shWidthRaw * 1.45;
  const chestY = lerp(shMidY, hipMidY, 0.38);

  // Auto-calibrate over first 8 frames (~0.25s-0.5s)
  if (!state.calibration.ready) {
    const n = state.calibration.samples;
    const w = 1 / (n + 1);
    state.calibration.shoulderMidX = lerp(state.calibration.shoulderMidX, shMidX, w);
    state.calibration.shoulderMidY = lerp(state.calibration.shoulderMidY, shMidY, w);
    state.calibration.shoulderWidth = lerp(state.calibration.shoulderWidth, shWidthRaw, w);
    state.calibration.shoulderZDiff = lerp(state.calibration.shoulderZDiff, shZDiff, w);
    state.calibration.hipMidY = lerp(state.calibration.hipMidY, hipMidY, w);
    state.calibration.samples = n + 1;
    if (state.calibration.samples >= 8) {
      state.calibration.ready = true;
    }
  } else {
    // Gently adapt baseline shoulder width & neutral Y while standing still so slight distance shifts stay natural
    const standingCalm = state.walkEnergy < 0.12 && Math.abs(shMidY - state.calibration.shoulderMidY) < state.calibration.shoulderWidth * 0.18;
    if (standingCalm) {
      state.calibration.shoulderWidth = lerp(state.calibration.shoulderWidth, shWidthRaw, dt * 0.6);
      state.calibration.shoulderMidY = lerp(state.calibration.shoulderMidY, shMidY, dt * 0.35);
      state.calibration.shoulderMidX = lerp(state.calibration.shoulderMidX, shMidX, dt * 0.2);
    }
  }

  const sw = Math.max(0.1, state.calibration.shoulderWidth);

  // ------------------------------------------------------------------
  // 1. TURN DIRECTION (Body twist + gentle horizontal steer)
  // Note: In mirrored selfie view, turning user's body LEFT pushes RIGHT shoulder forward (z smaller)
  // and LEFT shoulder back (z larger), so shL.z - shR.z > 0 means turning LEFT (+1)!
  // Also stepping/leaning toward camera-right (x > center in raw webcam = user's left side) steers LEFT (+1).
  // ------------------------------------------------------------------
  const twistSignal = (shZDiff - state.calibration.shoulderZDiff) / (sw * 0.62);
  // Raw camera x: smaller x is user's RIGHT, larger x is user's LEFT
  const shiftSignal = (shMidX - state.calibration.shoulderMidX) / (sw * 0.95);
  const rawTurn = clamp(twistSignal * 0.78 + shiftSignal * 0.42, -1.35, 1.35);
  const deadzone = 0.16;
  let targetTurn = 0;
  if (Math.abs(rawTurn) > deadzone) {
    const sign = Math.sign(rawTurn);
    const mag = clamp((Math.abs(rawTurn) - deadzone) / (1.05 - deadzone), 0, 1);
    targetTurn = sign * Math.pow(mag, 1.3);
  }
  state.smoothedTurn = lerp(state.smoothedTurn, targetTurn, 1 - Math.exp(-dt * 9.5));

  // ------------------------------------------------------------------
  // 2. FAKE WALK / MARCH IN PLACE
  // Supports BOTH full-body knee marching AND upper-body rhythmic march bounce!
  // ------------------------------------------------------------------
  const kneesVisible = vis(kneeL) > 0.4 && vis(kneeR) > 0.4;
  const kneeDiff = kneesVisible ? (kneeL.y - kneeR.y) / sw : 0;
  const shoulderTilt = (shL.y - shR.y) / sw;

  let stepImpulse = 0;
  if (state.hasPrev) {
    if (kneesVisible) {
      const kneeVel = Math.abs(kneeDiff - state.prevKneeDiff) / dt;
      // Clear alternating knee lift speed
      if (kneeVel > 0.85) {
        stepImpulse = Math.max(stepImpulse, clamp((kneeVel - 0.85) * 0.48, 0, 1.25));
      }
    }
    // Upper-body march fallback (works seated or waist-up on laptops):
    // Alternating shoulder sway + vertical bounce when fake-walking in place
    const tiltVel = Math.abs(shoulderTilt - state.prevShoulderTilt) / dt;
    const bounceVel = Math.abs(shMidY - state.prevShoulderMidY) / (sw * dt);
    const upperRhythm = tiltVel * 0.65 + bounceVel * 0.72;
    // Ignore giant jumps when computing walk rhythm
    const isJumpingHigh = state.calibration.shoulderMidY - shMidY > sw * 0.25;
    if (!isJumpingHigh && upperRhythm > 0.92) {
      stepImpulse = Math.max(stepImpulse, clamp((upperRhythm - 0.92) * 0.44, 0, 1.0));
    }
  }

  if (stepImpulse > 0.05) {
    state.walkEnergy = clamp(state.walkEnergy + stepImpulse * dt * 5.8, 0, 1);
  } else {
    // Smooth momentum decay so walking feels continuous between footsteps
    state.walkEnergy = Math.max(0, state.walkEnergy - dt * 1.45);
  }
  const walkSpeed = state.walkEnergy > 0.14 ? clamp(state.walkEnergy, 0, 1) : 0;

  // ------------------------------------------------------------------
  // 3. GESTURE POWERS (Shield, Missiles, Chest Laser, Jump, Left/Right Punch)
  // ------------------------------------------------------------------
  const wristsVisible = vis(wrL) > 0.35 && vis(wrR) > 0.35;
  const elbowsVisible = vis(elL) > 0.35 && vis(elR) > 0.35;

  let fireLaser = false;
  let fireMissiles = false;
  let triggerShield = false;
  let triggerJump = false;
  let punchSide: 'left' | 'right' | null = null;

  // A. Cross-Arms X-Guard -> AEGIS SHIELD
  // Wrists close together or crossed over chest (user's left wrist moves to smaller x than right wrist)
  const wristDist = wristsVisible ? dist2(wrL, wrR) / sw : 99;
  const wristsAtChest =
    wristsVisible &&
    wrL.y > shMidY - sw * 0.15 &&
    wrL.y < hipMidY + sw * 0.1 &&
    wrR.y > shMidY - sw * 0.15 &&
    wrR.y < hipMidY + sw * 0.1;
  const wristsCrossed = wristsVisible && wrL.x < wrR.x + sw * 0.18 && wristDist < 0.58;
  const isShieldPose = wristsAtChest && wristsCrossed;

  if (isShieldPose && state.shieldCooldown <= 0) {
    state.shieldHold += dt;
    if (state.shieldHold >= 0.20) {
      triggerShield = true;
      state.shieldHold = 0;
      state.shieldCooldown = 3.6;
      state.lastActionKind = 'shield';
      state.lastActionLabel = 'AEGIS SHIELD!';
      state.lastActionTimer = 1.1;
    }
  } else {
    state.shieldHold = Math.max(0, state.shieldHold - dt * 2.5);
  }

  // B. Both Hands High Overhead -> SHOULDER MISSILES
  const headRefY = vis(nose) > 0.35 ? nose.y : shMidY - sw * 0.45;
  const bothHandsHigh =
    wristsVisible &&
    wrL.y < headRefY - sw * 0.14 &&
    wrR.y < headRefY - sw * 0.14;

  if (bothHandsHigh && !isShieldPose && state.missilesCooldown <= 0) {
    state.missilesHold += dt;
    if (state.missilesHold >= 0.20) {
      fireMissiles = true;
      state.missilesHold = 0;
      state.missilesCooldown = 2.6;
      state.lastActionKind = 'missiles';
      state.lastActionLabel = 'MISSILE BARRAGE!';
      state.lastActionTimer = 1.1;
    }
  } else {
    state.missilesHold = Math.max(0, state.missilesHold - dt * 2.5);
  }

  // C. Chest Laser Pose -> POWER CHEST LASER
  // Either BOTH hands pushed straight forward in front of chest (double palm blast)
  // OR arms thrown wide in a heroic T-pose at shoulder height (chest reactor open!)
  const bothPushedForward =
    wristsVisible &&
    wristsAtChest &&
    !wristsCrossed &&
    wrL.z < shMidZ - sw * 0.36 &&
    wrR.z < shMidZ - sw * 0.36;
  const armsWideOpen =
    wristsVisible &&
    Math.abs(wrL.x - wrR.x) > sw * 2.35 &&
    Math.abs(wrL.y - shMidY) < sw * 0.45 &&
    Math.abs(wrR.y - shMidY) < sw * 0.45;
  const isLaserPose = (bothPushedForward || armsWideOpen) && !isShieldPose && !bothHandsHigh;

  if (isLaserPose && state.laserCooldown <= 0) {
    state.laserHold += dt;
    if (state.laserHold >= 0.20) {
      fireLaser = true;
      state.laserHold = 0;
      state.laserCooldown = 2.4;
      state.lastActionKind = 'laser';
      state.lastActionLabel = 'POWER CHEST LASER!';
      state.lastActionTimer = 1.25;
    }
  } else {
    state.laserHold = Math.max(0, state.laserHold - dt * 2.5);
  }

  // D. Jump / Hop -> SEISMIC STOMP JUMP
  if (state.calibration.ready && state.hasPrev && state.jumpCooldown <= 0) {
    const liftAboveNeutral = (state.calibration.shoulderMidY - shMidY) / sw;
    const upwardVel = (state.prevShoulderMidY - shMidY) / (sw * dt);
    if (liftAboveNeutral > 0.24 && upwardVel > 0.65) {
      triggerJump = true;
      state.jumpCooldown = 1.15;
      state.lastActionKind = 'jump';
      state.lastActionLabel = 'SEISMIC JUMP!';
      state.lastActionTimer = 0.9;
    }
  }

  // E. Single-Arm Forward Punch (Left or Right) -> TITAN PUNCH!
  // Suppressed while holding Shield, Missiles, or Double-Hand Laser pose
  if (state.hasPrev && wristsVisible && !isShieldPose && !bothHandsHigh && !bothPushedForward) {
    const leftForwardVel = (state.prevWristLZ - wrL.z) / (sw * dt);
    const rightForwardVel = (state.prevWristRZ - wrR.z) / (sw * dt);

    const leftDepth = (shL.z - wrL.z) / sw;
    const rightDepth = (shR.z - wrR.z) / sw;

    const leftAngle = elbowsVisible ? angleAtJoint(shL, elL, wrL) : Math.PI;
    const rightAngle = elbowsVisible ? angleAtJoint(shR, elR, wrR) : Math.PI;

    const leftAtStrikeHeight = wrL.y > headRefY - sw * 0.25 && wrL.y < hipMidY + sw * 0.1;
    const rightAtStrikeHeight = wrR.y > headRefY - sw * 0.25 && wrR.y < hipMidY + sw * 0.1;

    const leftPunchReady =
      state.punchCooldownL <= 0 &&
      leftAtStrikeHeight &&
      leftAngle > 2.05 &&
      ((leftForwardVel > 1.35 && leftDepth > 0.26) || leftDepth > 0.56);

    const rightPunchReady =
      state.punchCooldownR <= 0 &&
      rightAtStrikeHeight &&
      rightAngle > 2.05 &&
      ((rightForwardVel > 1.35 && rightDepth > 0.26) || rightDepth > 0.56);

    if (leftPunchReady && (!rightPunchReady || leftForwardVel >= rightForwardVel)) {
      punchSide = 'left';
      state.punchCooldownL = 0.58;
      state.lastActionKind = 'punch_left';
      state.lastActionLabel = 'LEFT TITAN PUNCH!';
      state.lastActionTimer = 0.7;
    } else if (rightPunchReady) {
      punchSide = 'right';
      state.punchCooldownR = 0.58;
      state.lastActionKind = 'punch_right';
      state.lastActionLabel = 'RIGHT TITAN PUNCH!';
      state.lastActionTimer = 0.7;
    }
  }

  // ------------------------------------------------------------------
  // 4. LIVE UPPER-BODY MIRRORING ANGLES FOR MEGA ZORD RIG
  // ------------------------------------------------------------------
  const mirrorAlpha = 1 - Math.exp(-dt * 12);
  const computeArmAngles = (
    sh: PoseLandmark,
    el: PoseLandmark,
    wr: PoseLandmark,
    isLeft: boolean
  ): { armX: number; armZ: number; forearmX: number } => {
    // Vector shoulder -> wrist (normalized by arm scale)
    const armLen = Math.max(sw * 0.9, dist3(sh, el) + dist3(el, wr));
    // dy: positive down, negative up
    const dy = (wr.y - sh.y) / armLen;
    // forward: positive when hand is pushed toward camera (negative z)
    const dfwd = clamp((sh.z - wr.z) / armLen, -0.4, 1.1);
    // outward: positive when hand moves away from torso center
    const dout = isLeft ? (wr.x - sh.x) / armLen : (sh.x - wr.x) / armLen;

    // Pitch X: 0 when arm hangs down (dy=+1, dfwd=0), -PI/2 when straight forward, -PI*0.92 when straight overhead
    const pitchForwardOrUp = -Math.atan2(Math.max(0.02, dfwd + Math.max(0, -dy) * 0.9), Math.max(-0.9, dy));
    const armX = clamp(pitchForwardOrUp, -2.75, 0.45);
    const rollMag = clamp(dout * 1.45, -0.35, 1.45);
    const armZ = isLeft ? rollMag : -rollMag;

    // Elbow bend (PI = straight, PI/2 = 90deg bend -> forearmX around -1.35)
    const elbowAngle = elbowsVisible ? angleAtJoint(sh, el, wr) : Math.PI * 0.85;
    const bendAmt = clamp((Math.PI - elbowAngle) / Math.PI, 0, 0.85);
    const forearmX = -0.18 - bendAmt * 1.65;
    return { armX, armZ, forearmX };
  };

  if (wristsVisible && elbowsVisible) {
    const lAng = computeArmAngles(shL, elL, wrL, true);
    const rAng = computeArmAngles(shR, elR, wrR, false);
    state.mirrorPose.active = true;
    state.mirrorPose.leftArmX = lerp(state.mirrorPose.leftArmX, lAng.armX, mirrorAlpha);
    state.mirrorPose.leftArmZ = lerp(state.mirrorPose.leftArmZ, lAng.armZ, mirrorAlpha);
    state.mirrorPose.leftForearmX = lerp(state.mirrorPose.leftForearmX, lAng.forearmX, mirrorAlpha);
    state.mirrorPose.rightArmX = lerp(state.mirrorPose.rightArmX, rAng.armX, mirrorAlpha);
    state.mirrorPose.rightArmZ = lerp(state.mirrorPose.rightArmZ, rAng.armZ, mirrorAlpha);
    state.mirrorPose.rightForearmX = lerp(state.mirrorPose.rightForearmX, rAng.forearmX, mirrorAlpha);
  }
  state.mirrorPose.torsoYaw = lerp(state.mirrorPose.torsoYaw, clamp(state.smoothedTurn * 0.42, -0.45, 0.45), mirrorAlpha);
  state.mirrorPose.torsoRoll = lerp(state.mirrorPose.torsoRoll, clamp(-shoulderTilt * 0.35, -0.24, 0.24), mirrorAlpha);
  const noseOffset = vis(nose) > 0.35 ? (nose.x - shMidX) / sw : 0;
  state.mirrorPose.headYaw = lerp(state.mirrorPose.headYaw, clamp(noseOffset * 0.7 + state.smoothedTurn * 0.3, -0.55, 0.55), mirrorAlpha);

  // Store previous frame kinematics
  state.prevWristLZ = wrL.z;
  state.prevWristRZ = wrR.z;
  state.prevKneeDiff = kneeDiff;
  state.prevShoulderTilt = shoulderTilt;
  state.prevShoulderMidY = shMidY;
  state.hasPrev = true;

  // Choose live HUD gesture label
  let activeGesture: BodyGestureKind = 'idle';
  let gestureLabel = 'READY — MARCH, TURN, OR PUNCH!';
  if (state.lastActionTimer > 0) {
    activeGesture = state.lastActionKind;
    gestureLabel = state.lastActionLabel;
  } else if (walkSpeed > 0.15) {
    activeGesture = 'walk';
    gestureLabel =
      Math.abs(state.smoothedTurn) > 0.25
        ? state.smoothedTurn > 0
          ? 'MARCHING + TURNING LEFT'
          : 'MARCHING + TURNING RIGHT'
        : 'MARCHING FORWARD!';
  } else if (Math.abs(state.smoothedTurn) > 0.22) {
    activeGesture = state.smoothedTurn > 0 ? 'turn_left' : 'turn_right';
    gestureLabel = state.smoothedTurn > 0 ? 'TURNING LEFT' : 'TURNING RIGHT';
  } else if (!state.calibration.ready) {
    gestureLabel = 'CALIBRATING POSE...';
  } else if (chestY > 0) {
    gestureLabel = 'BODY LINK ACTIVE — MOVE TO PILOT!';
  }

  return {
    tracking: true,
    calibrated: state.calibration.ready,
    walkSpeed,
    turnRate: state.smoothedTurn,
    punchSide,
    fireLaser,
    fireMissiles,
    triggerShield,
    triggerJump,
    activeGesture,
    gestureLabel,
    mirrorPose: { ...state.mirrorPose },
  };
}

/**
 * Generates a realistic 33-landmark synthetic body pose for deterministic testing
 * and gesture preview demos.
 */
export function buildSyntheticPose(opts: {
  turnLeft?: number; // -1 (right) to +1 (left)
  kneePhase?: number; // radians for marching knees
  marchAmp?: number; // 0..1
  leftPunchZ?: number; // 0..1 forward punch extension
  rightPunchZ?: number; // 0..1 forward punch extension
  handsOverhead?: boolean;
  armsCrossed?: boolean;
  doubleLaser?: boolean;
  armsWideLaser?: boolean;
  jumpLift?: number; // 0..1 upward lift
} = {}): PoseLandmark[] {
  const pts: PoseLandmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.98 }));
  const turn = opts.turnLeft ?? 0;
  const lift = (opts.jumpLift ?? 0) * 0.11;
  const march = opts.marchAmp ?? 0;
  const kSin = Math.sin(opts.kneePhase ?? 0) * march;

  const shY = 0.34 - lift;
  const shW = 0.24;
  const zTwist = turn * 0.14;
  const xShift = turn * 0.06;

  // Nose
  pts[LM.NOSE] = { x: 0.5 + xShift, y: 0.21 - lift, z: -0.05, visibility: 0.99 };
  // Shoulders (raw webcam: LEFT_SHOULDER has larger x)
  pts[LM.LEFT_SHOULDER] = { x: 0.5 + xShift + shW * 0.5, y: shY + kSin * 0.015, z: zTwist, visibility: 0.99 };
  pts[LM.RIGHT_SHOULDER] = { x: 0.5 + xShift - shW * 0.5, y: shY - kSin * 0.015, z: -zTwist, visibility: 0.99 };

  // Hips
  pts[LM.LEFT_HIP] = { x: 0.5 + xShift + 0.09, y: 0.62 - lift, z: 0, visibility: 0.98 };
  pts[LM.RIGHT_HIP] = { x: 0.5 + xShift - 0.09, y: 0.62 - lift, z: 0, visibility: 0.98 };

  // Knees & ankles (alternating march)
  pts[LM.LEFT_KNEE] = { x: 0.5 + xShift + 0.09, y: 0.78 - lift - Math.max(0, kSin) * 0.12, z: -Math.max(0, kSin) * 0.1, visibility: 0.95 };
  pts[LM.RIGHT_KNEE] = { x: 0.5 + xShift - 0.09, y: 0.78 - lift - Math.max(0, -kSin) * 0.12, z: -Math.max(0, -kSin) * 0.1, visibility: 0.95 };
  pts[LM.LEFT_ANKLE] = { x: 0.5 + xShift + 0.09, y: 0.93 - lift - Math.max(0, kSin) * 0.08, z: 0, visibility: 0.9 };
  pts[LM.RIGHT_ANKLE] = { x: 0.5 + xShift - 0.09, y: 0.93 - lift - Math.max(0, -kSin) * 0.08, z: 0, visibility: 0.9 };

  // Default neutral arms down at sides
  pts[LM.LEFT_ELBOW] = { x: pts[LM.LEFT_SHOULDER].x + 0.04, y: shY + 0.14, z: 0.02, visibility: 0.98 };
  pts[LM.LEFT_WRIST] = { x: pts[LM.LEFT_SHOULDER].x + 0.05, y: shY + 0.27, z: -0.02, visibility: 0.98 };
  pts[LM.RIGHT_ELBOW] = { x: pts[LM.RIGHT_SHOULDER].x - 0.04, y: shY + 0.14, z: 0.02, visibility: 0.98 };
  pts[LM.RIGHT_WRIST] = { x: pts[LM.RIGHT_SHOULDER].x - 0.05, y: shY + 0.27, z: -0.02, visibility: 0.98 };

  if (opts.armsCrossed) {
    // Cross wrists in front of chest (X-guard)
    pts[LM.LEFT_ELBOW] = { x: pts[LM.LEFT_SHOULDER].x + 0.04, y: shY + 0.14, z: -0.04, visibility: 0.98 };
    pts[LM.RIGHT_ELBOW] = { x: pts[LM.RIGHT_SHOULDER].x - 0.04, y: shY + 0.14, z: -0.04, visibility: 0.98 };
    pts[LM.LEFT_WRIST] = { x: 0.5 + xShift - 0.04, y: shY + 0.11, z: -0.09, visibility: 0.98 };
    pts[LM.RIGHT_WRIST] = { x: 0.5 + xShift + 0.04, y: shY + 0.11, z: -0.09, visibility: 0.98 };
  } else if (opts.handsOverhead) {
    pts[LM.LEFT_ELBOW] = { x: pts[LM.LEFT_SHOULDER].x + 0.06, y: shY - 0.10, z: -0.02, visibility: 0.98 };
    pts[LM.RIGHT_ELBOW] = { x: pts[LM.RIGHT_SHOULDER].x - 0.06, y: shY - 0.10, z: -0.02, visibility: 0.98 };
    pts[LM.LEFT_WRIST] = { x: pts[LM.LEFT_SHOULDER].x + 0.04, y: 0.07 - lift, z: -0.04, visibility: 0.98 };
    pts[LM.RIGHT_WRIST] = { x: pts[LM.RIGHT_SHOULDER].x - 0.04, y: 0.07 - lift, z: -0.04, visibility: 0.98 };
  } else if (opts.doubleLaser) {
    pts[LM.LEFT_ELBOW] = { x: pts[LM.LEFT_SHOULDER].x - 0.02, y: shY + 0.08, z: -0.10, visibility: 0.98 };
    pts[LM.RIGHT_ELBOW] = { x: pts[LM.RIGHT_SHOULDER].x + 0.02, y: shY + 0.08, z: -0.10, visibility: 0.98 };
    pts[LM.LEFT_WRIST] = { x: 0.5 + xShift + 0.08, y: shY + 0.07, z: -0.22, visibility: 0.98 };
    pts[LM.RIGHT_WRIST] = { x: 0.5 + xShift - 0.08, y: shY + 0.07, z: -0.22, visibility: 0.98 };
  } else if (opts.armsWideLaser) {
    pts[LM.LEFT_ELBOW] = { x: pts[LM.LEFT_SHOULDER].x + 0.16, y: shY + 0.01, z: 0, visibility: 0.98 };
    pts[LM.RIGHT_ELBOW] = { x: pts[LM.RIGHT_SHOULDER].x - 0.16, y: shY + 0.01, z: 0, visibility: 0.98 };
    pts[LM.LEFT_WRIST] = { x: pts[LM.LEFT_SHOULDER].x + 0.30, y: shY, z: 0, visibility: 0.98 };
    pts[LM.RIGHT_WRIST] = { x: pts[LM.RIGHT_SHOULDER].x - 0.30, y: shY, z: 0, visibility: 0.98 };
  } else {
    if ((opts.leftPunchZ ?? 0) > 0) {
      const p = opts.leftPunchZ!;
      pts[LM.LEFT_ELBOW] = { x: pts[LM.LEFT_SHOULDER].x + 0.01, y: shY + 0.06, z: -0.10 * p, visibility: 0.98 };
      pts[LM.LEFT_WRIST] = { x: pts[LM.LEFT_SHOULDER].x + 0.01, y: shY + 0.05, z: -0.22 * p, visibility: 0.98 };
    }
    if ((opts.rightPunchZ ?? 0) > 0) {
      const p = opts.rightPunchZ!;
      pts[LM.RIGHT_ELBOW] = { x: pts[LM.RIGHT_SHOULDER].x - 0.01, y: shY + 0.06, z: -0.10 * p, visibility: 0.98 };
      pts[LM.RIGHT_WRIST] = { x: pts[LM.RIGHT_SHOULDER].x - 0.01, y: shY + 0.05, z: -0.22 * p, visibility: 0.98 };
    }
  }

  return pts;
}
