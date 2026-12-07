export interface PoseLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export type Quat4 = [number, number, number, number]; // [x, y, z, w]
export type Vec3 = [number, number, number];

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
  /** Independent limb tracking flags so hiding one limb never freezes the others */
  leftArmActive: boolean;
  rightArmActive: boolean;
  leftLegActive: boolean;
  rightLegActive: boolean;
  /**
   * Exact 3D unit quaternions [x, y, z, w] in Torso-local space (for arms)
   * and Root-local space (for legs), where rest bone points along (0, -1, 0).
   * - leftArmQuat drives Mega Zord's screen-LEFT arm (ArmR at +X, Green)
   * - rightArmQuat drives Mega Zord's screen-RIGHT arm (ArmL at -X, Pink)
   * - leftLegQuat drives Mega Zord's screen-LEFT leg (LegR at +X, Yellow)
   * - rightLegQuat drives Mega Zord's screen-RIGHT leg (LegL at -X, Blue)
   */
  leftArmQuat: Quat4;
  /** Elbow bend (X rotation, negative bends forearm along rotated +Z) */
  leftForearmX: number;
  rightArmQuat: Quat4;
  rightForearmX: number;
  leftLegQuat: Quat4;
  /** Knee bend (X rotation, positive bends shin backward along rotated -Z) */
  leftShinX: number;
  rightLegQuat: Quat4;
  rightShinX: number;
  /** Torso orientation (XYZ Euler radians in Root space) */
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  /** Head orientation (XYZ Euler radians in Torso-local space) */
  headPitch: number;
  headYaw: number;
  headRoll: number;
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
  /** Continuous live full-body 3D pose mirrored 1:1 onto the Mega Zord rig */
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
  headPitchOffset: number;
}

interface OneEuroChannel {
  initialized: boolean;
  xPrev: number;
  dxPrev: number;
}

interface OneEuroVec3 {
  x: OneEuroChannel;
  y: OneEuroChannel;
  z: OneEuroChannel;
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
  /** Per-landmark 1-Euro adaptive 3D smoothers (steady when still, instant when fast) */
  landmarkFilters: Record<number, OneEuroVec3>;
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
  LEFT_EYE: 2,
  RIGHT_EYE: 5,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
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

export const IDENTITY_QUAT: Quat4 = [0, 0, 0, 1];

export function createNeutralMirrorPose(): BodyMirrorPose {
  return {
    active: false,
    leftArmActive: false,
    rightArmActive: false,
    leftLegActive: false,
    rightLegActive: false,
    leftArmQuat: [0, 0, 0, 1],
    leftForearmX: -0.25,
    rightArmQuat: [0, 0, 0, 1],
    rightForearmX: -0.25,
    leftLegQuat: [0, 0, 0, 1],
    leftShinX: 0.08,
    rightLegQuat: [0, 0, 0, 1],
    rightShinX: 0.08,
    torsoPitch: 0,
    torsoYaw: 0,
    torsoRoll: 0,
    headPitch: 0,
    headYaw: 0,
    headRoll: 0,
  };
}

function cloneMirrorPose(src: BodyMirrorPose, activeOverride?: boolean): BodyMirrorPose {
  return {
    active: activeOverride ?? src.active,
    leftArmActive: src.leftArmActive,
    rightArmActive: src.rightArmActive,
    leftLegActive: src.leftLegActive,
    rightLegActive: src.rightLegActive,
    leftArmQuat: [src.leftArmQuat[0], src.leftArmQuat[1], src.leftArmQuat[2], src.leftArmQuat[3]],
    leftForearmX: src.leftForearmX,
    rightArmQuat: [src.rightArmQuat[0], src.rightArmQuat[1], src.rightArmQuat[2], src.rightArmQuat[3]],
    rightForearmX: src.rightForearmX,
    leftLegQuat: [src.leftLegQuat[0], src.leftLegQuat[1], src.leftLegQuat[2], src.leftLegQuat[3]],
    leftShinX: src.leftShinX,
    rightLegQuat: [src.rightLegQuat[0], src.rightLegQuat[1], src.rightLegQuat[2], src.rightLegQuat[3]],
    rightShinX: src.rightShinX,
    torsoPitch: src.torsoPitch,
    torsoYaw: src.torsoYaw,
    torsoRoll: src.torsoRoll,
    headPitch: src.headPitch,
    headYaw: src.headYaw,
    headRoll: src.headRoll,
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
      headPitchOffset: 0,
    },
    prevTimeSec: 0,
    prevWristLZ: 0,
    prevWristRZ: 0,
    prevKneeDiff: 0,
    prevShoulderTilt: 0,
    prevShoulderMidY: 0.35,
    hasPrev: false,
    landmarkFilters: {},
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
    lastActionLabel: 'READY — MOVE ARMS, MARCH OR PUNCH!',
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
    headPitchOffset: 0,
  };
  state.landmarkFilters = {};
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

// ============================================================================
// Pure 3D Vector, Quaternion & 1-Euro Filter Math (Zero External Dependencies)
// ============================================================================

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function oneEuroAlpha(cutoffHz: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * Math.max(0.01, cutoffHz));
  return 1 / (1 + tau / Math.max(1e-4, dt));
}

function stepOneEuroChannel(ch: OneEuroChannel, value: number, dt: number, minCutoff: number, beta: number, dCutoff = 1.0): number {
  if (!ch.initialized) {
    ch.initialized = true;
    ch.xPrev = value;
    ch.dxPrev = 0;
    return value;
  }
  const dx = (value - ch.xPrev) / Math.max(1e-4, dt);
  const aD = oneEuroAlpha(dCutoff, dt);
  const edx = ch.dxPrev + aD * (dx - ch.dxPrev);
  const cutoff = minCutoff + beta * Math.abs(edx);
  const a = oneEuroAlpha(cutoff, dt);
  const xHat = ch.xPrev + a * (value - ch.xPrev);
  ch.xPrev = xHat;
  ch.dxPrev = edx;
  return xHat;
}

function filterLandmark3D(
  filters: Record<number, OneEuroVec3>,
  idx: number,
  pt: PoseLandmark,
  dt: number,
  minCutoff: number,
  beta: number
): Vec3 {
  let f = filters[idx];
  if (!f) {
    f = {
      x: { initialized: false, xPrev: 0, dxPrev: 0 },
      y: { initialized: false, xPrev: 0, dxPrev: 0 },
      z: { initialized: false, xPrev: 0, dxPrev: 0 },
    };
    filters[idx] = f;
  }
  return [
    stepOneEuroChannel(f.x, pt.x, dt, minCutoff, beta),
    stepOneEuroChannel(f.y, pt.y, dt, minCutoff, beta),
    stepOneEuroChannel(f.z, pt.z, dt, minCutoff, beta),
  ];
}

function vis(lm: PoseLandmark | undefined, fallbackLm?: PoseLandmark): number {
  if (!lm) return 0;
  if (lm.visibility !== undefined) return lm.visibility;
  if (fallbackLm && fallbackLm.visibility !== undefined) return fallbackLm.visibility;
  return 1;
}

function dist2(a: PoseLandmark, b: PoseLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function vecLen(v: Vec3): number {
  return Math.hypot(v[0], v[1], v[2]);
}

function vecNorm(v: Vec3, fallback: Vec3 = [0, -1, 0]): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-6) return [fallback[0], fallback[1], fallback[2]];
  return [v[0] / len, v[1] / len, v[2] / len];
}

function vecDot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function vecCross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

/**
 * Converts a MediaPipe 3D delta (b - a) into Mega Zord's right-handed local frame:
 *   MediaPipe raw webcam / worldLandmarks: +x = user's LEFT, +y = DOWN, +z = AWAY from camera
 *   Mega Zord local space (facing +Z, camera behind): +X = Zord's LEFT (screen-LEFT), +Y = UP, +Z = FORWARD
 * Determinant = (+1)*(-1)*(-1) = +1 (pure right-handed frame, zero handedness flip!).
 */
function mpDeltaToZord(a: Vec3, b: Vec3, xScale = 1, zScale = 1): Vec3 {
  return [
    (b[0] - a[0]) * xScale,
    -(b[1] - a[1]),
    -(b[2] - a[2]) * zScale,
  ];
}

/**
 * Applies inverse XYZ Euler rotation R_z(-rz) * R_y(-ry) * R_x(-rx) to a vector,
 * transforming a Mega Zord root-space direction into Torso-local space.
 */
function inverseEulerXYZ(v: Vec3, rx: number, ry: number, rz: number): Vec3 {
  // Three.js default Euler order 'XYZ': M = Rx * Ry * Rz -> M^-1 = Rz^-1 * Ry^-1 * Rx^-1
  // Step 1: Rx(-rx)
  const cx = Math.cos(-rx);
  const sx = Math.sin(-rx);
  const x1 = v[0];
  const y1 = v[1] * cx - v[2] * sx;
  const z1 = v[1] * sx + v[2] * cx;
  // Step 2: Ry(-ry)
  const cy = Math.cos(-ry);
  const sy = Math.sin(-ry);
  const x2 = x1 * cy + z1 * sy;
  const y2 = y1;
  const z2 = -x1 * sy + z1 * cy;
  // Step 3: Rz(-rz)
  const cz = Math.cos(-rz);
  const sz = Math.sin(-rz);
  return [
    x2 * cz - y2 * sz,
    x2 * sz + y2 * cz,
    z2,
  ];
}

/**
 * Converts a right-handed 3x3 orthonormal rotation matrix with columns [colX, colY, colZ]
 * into a unit quaternion [x, y, z, w] matching Three.js Matrix4.makeBasis + Quaternion.setFromRotationMatrix.
 */
export function basisToQuat(colX: Vec3, colY: Vec3, colZ: Vec3): Quat4 {
  const m00 = colX[0], m01 = colY[0], m02 = colZ[0];
  const m10 = colX[1], m11 = colY[1], m12 = colZ[1];
  const m20 = colX[2], m21 = colY[2], m22 = colZ[2];
  const trace = m00 + m11 + m22;
  let x = 0, y = 0, z = 0, w = 1;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0);
    w = 0.25 / s;
    x = (m21 - m12) * s;
    y = (m02 - m20) * s;
    z = (m10 - m01) * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m00 - m11 - m22);
    w = (m21 - m12) / s;
    x = 0.25 * s;
    y = (m01 + m10) / s;
    z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m11 - m00 - m22);
    w = (m02 - m20) / s;
    x = (m01 + m10) / s;
    y = 0.25 * s;
    z = (m12 + m21) / s;
  } else {
    const s = 2.0 * Math.sqrt(1.0 + m22 - m00 - m11);
    w = (m10 - m01) / s;
    x = (m02 + m20) / s;
    y = (m12 + m21) / s;
    z = 0.25 * s;
  }
  const mag = Math.hypot(x, y, z, w) || 1;
  return [x / mag, y / mag, z / mag, w / mag];
}

/** Rotates a 3D vector by unit quaternion [x, y, z, w] — exported for unit tests & verification. */
export function rotateVecByQuat(v: Vec3, q: Quat4): Vec3 {
  const [qx, qy, qz, qw] = q;
  const ix = qw * v[0] + qy * v[2] - qz * v[1];
  const iy = qw * v[1] + qz * v[0] - qx * v[2];
  const iz = qw * v[2] + qx * v[1] - qy * v[0];
  const iw = -qx * v[0] - qy * v[1] - qz * v[2];
  return [
    ix * qw + iw * -qx + iy * -qz - iz * -qy,
    iy * qw + iw * -qy + iz * -qx - ix * -qz,
    iz * qw + iw * -qz + ix * -qy - iy * -qx,
  ];
}

export function quatSlerp(a: Quat4, b: Quat4, tRaw: number): Quat4 {
  const t = clamp(tRaw, 0, 1);
  let bx = b[0], by = b[1], bz = b[2], bw = b[3];
  let dot = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (dot < 0) {
    dot = -dot;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }
  if (dot > 0.9995) {
    const rx = a[0] + t * (bx - a[0]);
    const ry = a[1] + t * (by - a[1]);
    const rz = a[2] + t * (bz - a[2]);
    const rw = a[3] + t * (bw - a[3]);
    const inv = 1 / (Math.hypot(rx, ry, rz, rw) || 1);
    return [rx * inv, ry * inv, rz * inv, rw * inv];
  }
  const theta0 = Math.acos(clamp(dot, -1, 1));
  const sinTheta0 = Math.sin(theta0);
  const theta = theta0 * t;
  const s0 = Math.sin(theta0 - theta) / sinTheta0;
  const s1 = Math.sin(theta) / sinTheta0;
  return [
    a[0] * s0 + bx * s1,
    a[1] * s0 + by * s1,
    a[2] * s0 + bz * s1,
    a[3] * s0 + bw * s1,
  ];
}

/**
 * Exact analytical 2-bone limb solver (zero gimbal lock!).
 * Given unit upper-limb direction `upperDir` (shoulder->elbow or hip->knee) and unit lower-limb
 * direction `lowerDir` (elbow->wrist or knee->ankle) in the parent bone's local space:
 * - Rest upper bone points along (0, -1, 0).
 * - For arms (`bendTowardPlusZ = true`): lower bone rotates by `rotation.x = -bend` (toward local +Z).
 * - For legs (`bendTowardPlusZ = false`): lower bone rotates by `rotation.x = +bend` (toward local -Z).
 * Guarantees:
 *   rotateVecByQuat([0, -1, 0], quat) === upperDir
 *   rotateVecByQuat(lowerRestRotatedByHinge, quat) === lowerDir
 */
export function solveTwoBoneLimb(
  upperDirRaw: Vec3,
  lowerDirRaw: Vec3 | null,
  fallbackRefZ: Vec3,
  bendTowardPlusZ: boolean,
  maxBendRad = 2.5
): { quat: Quat4; hingeX: number } {
  const u = vecNorm(upperDirRaw, [0, -1, 0]);
  const colY: Vec3 = [-u[0], -u[1], -u[2]];

  // Compute natural fallback colZ perpendicular to u (continuous across all poses)
  const refDot = vecDot(fallbackRefZ, u);
  let fallbackZ: Vec3 = [
    fallbackRefZ[0] - refDot * u[0],
    fallbackRefZ[1] - refDot * u[1],
    fallbackRefZ[2] - refDot * u[2],
  ];
  if (vecLen(fallbackZ) < 1e-3) {
    fallbackZ = vecCross(u, [0, 1, 0]);
    if (vecLen(fallbackZ) < 1e-3) fallbackZ = [1, 0, 0];
  }
  fallbackZ = vecNorm(fallbackZ, [0, 0, 1]);

  let colZ: Vec3 = fallbackZ;
  let bend = 0;

  if (lowerDirRaw && vecLen(lowerDirRaw) > 1e-4) {
    const f = vecNorm(lowerDirRaw, u);
    const cosBend = clamp(vecDot(u, f), -1, 1);
    bend = clamp(Math.acos(cosBend), 0, maxBendRad);

    const fPerp: Vec3 = [
      f[0] - cosBend * u[0],
      f[1] - cosBend * u[1],
      f[2] - cosBend * u[2],
    ];
    const perpLen = vecLen(fPerp);
    // Smoothly blend in the measured bend plane once the joint bends past ~7 deg
    // so straight limbs never jitter or spin wildly around their bone axis.
    if (perpLen > 0.08) {
      const sign = bendTowardPlusZ ? 1 : -1;
      const measuredZ: Vec3 = [
        (sign * fPerp[0]) / perpLen,
        (sign * fPerp[1]) / perpLen,
        (sign * fPerp[2]) / perpLen,
      ];
      const w = smoothstep(0.10, 0.34, perpLen);
      // Avoid 180-degree antiparallel cancellation during partial blend
      const blendDir: Vec3 =
        vecDot(fallbackZ, measuredZ) < -0.92 && w < 0.8
          ? measuredZ
          : [
              lerp(fallbackZ[0], measuredZ[0], w),
              lerp(fallbackZ[1], measuredZ[1], w),
              lerp(fallbackZ[2], measuredZ[2], w),
            ];
      // Re-orthogonalize against u
      const bdDot = vecDot(blendDir, u);
      const orthoZ: Vec3 = [
        blendDir[0] - bdDot * u[0],
        blendDir[1] - bdDot * u[1],
        blendDir[2] - bdDot * u[2],
      ];
      if (vecLen(orthoZ) > 1e-4) {
        colZ = vecNorm(orthoZ, fallbackZ);
      }
    }
  }

  const colX = vecNorm(vecCross(colY, colZ), [1, 0, 0]);
  // Final re-cross guarantees strict orthonormal basis
  const finalZ = vecNorm(vecCross(colX, colY), colZ);
  const quat = basisToQuat(colX, colY, finalZ);
  const hingeX = bendTowardPlusZ ? -bend : bend;
  return { quat, hingeX };
}

function angleAtJoint(a: PoseLandmark, b: PoseLandmark, c: PoseLandmark): number {
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const baz = (a.z - b.z) * 0.7;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const bcz = (c.z - b.z) * 0.7;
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
    mirrorPose: cloneMirrorPose(state.mirrorPose, false),
  };
}

/**
 * Processes a frame of 33 MediaPipe Pose landmarks (+ optional metric 3D worldLandmarks)
 * into smooth, exact 1:1 Mega Zord full-body puppeteering + gesture controls.
 * Pure & deterministic — safe to unit-test with synthetic pose sequences.
 */
export function processBodyPoseFrame(
  state: BodyPoseProcessorState,
  landmarks: PoseLandmark[] | null | undefined,
  dtRaw: number,
  worldLandmarks?: PoseLandmark[] | null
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
    state.mirrorPose.active = false;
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
    state.mirrorPose.active = false;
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

  // Choose metric 3D worldLandmarks when available for true distortion-free 3D skeleton tracking
  const useWorld = Boolean(worldLandmarks && worldLandmarks.length >= 29);
  const src3D = useWorld ? worldLandmarks! : landmarks;

  // Read neutral head vertical ratio for head-pitch calibration
  const rawEarL = src3D[LM.LEFT_EAR];
  const rawEarR = src3D[LM.RIGHT_EAR];
  const rawNose3D = src3D[LM.NOSE];
  const rawShL3D = src3D[LM.LEFT_SHOULDER];
  const rawShR3D = src3D[LM.RIGHT_SHOULDER];
  const earsVisible =
    vis(rawEarL, landmarks[LM.LEFT_EAR]) > 0.35 && vis(rawEarR, landmarks[LM.RIGHT_EAR]) > 0.35;
  const rawHeadPitchSample = (() => {
    if (vis(rawNose3D, nose) < 0.35) return 0;
    if (earsVisible) {
      const earMid: Vec3 = [
        (rawEarL.x + rawEarR.x) * 0.5,
        (rawEarL.y + rawEarR.y) * 0.5,
        (rawEarL.z + rawEarR.z) * 0.5,
      ];
      const dv = mpDeltaToZord(earMid, [rawNose3D.x, rawNose3D.y, rawNose3D.z]);
      return Math.atan2(-dv[1], Math.max(0.03, Math.hypot(dv[0], dv[2])));
    }
    const shMid3: Vec3 = [
      (rawShL3D.x + rawShR3D.x) * 0.5,
      (rawShL3D.y + rawShR3D.y) * 0.5,
      (rawShL3D.z + rawShR3D.z) * 0.5,
    ];
    const dv = mpDeltaToZord(shMid3, [rawNose3D.x, rawNose3D.y, rawNose3D.z]);
    return Math.atan2(-dv[1], Math.max(0.04, dv[2] + 0.14));
  })();

  // Auto-calibrate over first 8 frames (~0.25s)
  if (!state.calibration.ready) {
    const n = state.calibration.samples;
    const w = 1 / (n + 1);
    state.calibration.shoulderMidX = lerp(state.calibration.shoulderMidX, shMidX, w);
    state.calibration.shoulderMidY = lerp(state.calibration.shoulderMidY, shMidY, w);
    state.calibration.shoulderWidth = lerp(state.calibration.shoulderWidth, shWidthRaw, w);
    state.calibration.shoulderZDiff = lerp(state.calibration.shoulderZDiff, shZDiff, w);
    state.calibration.hipMidY = lerp(state.calibration.hipMidY, hipMidY, w);
    state.calibration.headPitchOffset = lerp(state.calibration.headPitchOffset, rawHeadPitchSample, w);
    state.calibration.samples = n + 1;
    if (state.calibration.samples >= 8) {
      state.calibration.ready = true;
    }
  } else {
    const standingCalm =
      state.walkEnergy < 0.12 &&
      Math.abs(shMidY - state.calibration.shoulderMidY) < state.calibration.shoulderWidth * 0.18;
    if (standingCalm) {
      state.calibration.shoulderWidth = lerp(state.calibration.shoulderWidth, shWidthRaw, dt * 0.6);
      state.calibration.shoulderMidY = lerp(state.calibration.shoulderMidY, shMidY, dt * 0.35);
      state.calibration.shoulderMidX = lerp(state.calibration.shoulderMidX, shMidX, dt * 0.2);
    }
  }

  const sw = Math.max(0.1, state.calibration.shoulderWidth);

  // ------------------------------------------------------------------
  // 1. TURN DIRECTION (Body twist + gentle horizontal steer)
  // ------------------------------------------------------------------
  const twistSignal = (shZDiff - state.calibration.shoulderZDiff) / (sw * 0.62);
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
  // ------------------------------------------------------------------
  const kneesVisible = vis(kneeL) > 0.4 && vis(kneeR) > 0.4;
  const kneeDiff = kneesVisible ? (kneeL.y - kneeR.y) / sw : 0;
  const shoulderTilt = (shL.y - shR.y) / sw;

  let stepImpulse = 0;
  if (state.hasPrev) {
    if (kneesVisible) {
      const kneeVel = Math.abs(kneeDiff - state.prevKneeDiff) / dt;
      if (kneeVel > 0.85) {
        stepImpulse = Math.max(stepImpulse, clamp((kneeVel - 0.85) * 0.48, 0, 1.25));
      }
    }
    const tiltVel = Math.abs(shoulderTilt - state.prevShoulderTilt) / dt;
    const bounceVel = Math.abs(shMidY - state.prevShoulderMidY) / (sw * dt);
    const upperRhythm = tiltVel * 0.65 + bounceVel * 0.72;
    const isJumpingHigh = state.calibration.shoulderMidY - shMidY > sw * 0.25;
    if (!isJumpingHigh && upperRhythm > 0.92) {
      stepImpulse = Math.max(stepImpulse, clamp((upperRhythm - 0.92) * 0.44, 0, 1.0));
    }
  }

  if (stepImpulse > 0.05) {
    state.walkEnergy = clamp(state.walkEnergy + stepImpulse * dt * 5.8, 0, 1);
  } else {
    state.walkEnergy = Math.max(0, state.walkEnergy - dt * 1.45);
  }
  const walkSpeed = state.walkEnergy > 0.14 ? clamp(state.walkEnergy, 0, 1) : 0;

  // ------------------------------------------------------------------
  // 3. GESTURE POWERS (Shield, Missiles, Chest Laser, Jump, Left/Right Punch)
  // ------------------------------------------------------------------
  const leftWristVis = vis(wrL) > 0.35;
  const rightWristVis = vis(wrR) > 0.35;
  const leftElbowVis = vis(elL) > 0.35;
  const rightElbowVis = vis(elR) > 0.35;
  const wristsVisible = leftWristVis && rightWristVis;

  let fireLaser = false;
  let fireMissiles = false;
  let triggerShield = false;
  let triggerJump = false;
  let punchSide: 'left' | 'right' | null = null;

  // A. Cross-Arms X-Guard -> AEGIS SHIELD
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

  // E. Single-Arm Forward Punch Thrust (Velocity-Gated so holding an arm forward NEVER spams!)
  if (state.hasPrev && !isShieldPose && !bothHandsHigh && !bothPushedForward) {
    const leftForwardVel = leftWristVis ? (state.prevWristLZ - wrL.z) / (sw * dt) : 0;
    const rightForwardVel = rightWristVis ? (state.prevWristRZ - wrR.z) / (sw * dt) : 0;

    const leftDepth = leftWristVis ? (shL.z - wrL.z) / sw : 0;
    const rightDepth = rightWristVis ? (shR.z - wrR.z) / sw : 0;

    const leftAngle = leftElbowVis && leftWristVis ? angleAtJoint(shL, elL, wrL) : Math.PI;
    const rightAngle = rightElbowVis && rightWristVis ? angleAtJoint(shR, elR, wrR) : Math.PI;

    const leftAtStrikeHeight = leftWristVis && wrL.y > headRefY - sw * 0.25 && wrL.y < hipMidY + sw * 0.1;
    const rightAtStrikeHeight = rightWristVis && wrR.y > headRefY - sw * 0.25 && wrR.y < hipMidY + sw * 0.1;

    const leftPunchReady =
      leftWristVis &&
      state.punchCooldownL <= 0 &&
      leftAtStrikeHeight &&
      leftAngle > 2.0 &&
      leftForwardVel > 1.45 &&
      leftDepth > 0.24;

    const rightPunchReady =
      rightWristVis &&
      state.punchCooldownR <= 0 &&
      rightAtStrikeHeight &&
      rightAngle > 2.0 &&
      rightForwardVel > 1.45 &&
      rightDepth > 0.24;

    if (leftPunchReady && (!rightPunchReady || leftForwardVel >= rightForwardVel)) {
      punchSide = 'left';
      state.punchCooldownL = 0.56;
      state.lastActionKind = 'punch_left';
      state.lastActionLabel = 'LEFT TITAN PUNCH!';
      state.lastActionTimer = 0.7;
    } else if (rightPunchReady) {
      punchSide = 'right';
      state.punchCooldownR = 0.56;
      state.lastActionKind = 'punch_right';
      state.lastActionLabel = 'RIGHT TITAN PUNCH!';
      state.lastActionTimer = 0.7;
    }
  }

  // ------------------------------------------------------------------
  // 4. TRUE 1:1 FULL-BODY 3D POSE SOLVER (1-Euro Filtered + Exact 2-Bone Quaternions)
  // ------------------------------------------------------------------
  // Adaptive 1-Euro parameters: steady when hands are still, ultra-fast when swinging/waving
  const minCutoff = 1.8;
  const beta = 0.55;
  const getFiltered = (idx: number): Vec3 =>
    filterLandmark3D(state.landmarkFilters, idx, src3D[idx], dt, minCutoff, beta);

  const fShL = getFiltered(LM.LEFT_SHOULDER);
  const fShR = getFiltered(LM.RIGHT_SHOULDER);
  const fShMid: Vec3 = [
    (fShL[0] + fShR[0]) * 0.5,
    (fShL[1] + fShR[1]) * 0.5,
    (fShL[2] + fShR[2]) * 0.5,
  ];

  // A. TORSO ORIENTATION (Pitch, Yaw, Roll in Mega Zord Root space)
  const shAxis = mpDeltaToZord(fShR, fShL); // points toward +X (LEFT) when facing straight
  // Twist yaw: when turning LEFT, left shoulder moves back (-Z) -> shAxis.z < 0 -> yaw > 0
  const measuredTorsoYaw = clamp(
    Math.atan2(-shAxis[2], Math.max(0.04, Math.abs(shAxis[0]))),
    -0.75,
    0.75
  );

  let measuredTorsoPitch = 0;
  let measuredTorsoRoll = clamp(Math.atan2(shAxis[1], Math.max(0.04, Math.abs(shAxis[0]))), -0.45, 0.45);
  const hips3DVisible =
    vis(src3D[LM.LEFT_HIP], hipL) > 0.35 && vis(src3D[LM.RIGHT_HIP], hipR) > 0.35;
  let fHipL: Vec3 | null = null;
  let fHipR: Vec3 | null = null;

  if (hips3DVisible) {
    fHipL = getFiltered(LM.LEFT_HIP);
    fHipR = getFiltered(LM.RIGHT_HIP);
    const fHipMid: Vec3 = [
      (fHipL[0] + fHipR[0]) * 0.5,
      (fHipL[1] + fHipR[1]) * 0.5,
      (fHipL[2] + fHipR[2]) * 0.5,
    ];
    const spine = mpDeltaToZord(fHipMid, fShMid); // points along +Y when upright
    if (spine[1] > 0.04) {
      // Lean forward (+Z) -> +torsoPitch; lean left (+X) -> -torsoRoll (R_z(-a) tilts +Y to +X)
      measuredTorsoPitch = clamp(Math.atan2(spine[2], spine[1]), -0.48, 0.58);
      const spineRoll = clamp(-Math.atan2(spine[0], spine[1]), -0.48, 0.48);
      measuredTorsoRoll = lerp(measuredTorsoRoll, spineRoll, 0.65);
    }
  }

  const poseAlpha = 1 - Math.exp(-dt * 18);
  state.mirrorPose.active = true;
  state.mirrorPose.torsoPitch = lerp(state.mirrorPose.torsoPitch, measuredTorsoPitch, poseAlpha);
  state.mirrorPose.torsoYaw = lerp(state.mirrorPose.torsoYaw, measuredTorsoYaw, poseAlpha);
  state.mirrorPose.torsoRoll = lerp(state.mirrorPose.torsoRoll, measuredTorsoRoll, poseAlpha);

  const tPitch = state.mirrorPose.torsoPitch;
  const tYaw = state.mirrorPose.torsoYaw;
  const tRoll = state.mirrorPose.torsoRoll;

  // B. LEFT ARM (User's LEFT -> Mega Zord screen-LEFT ArmR + ForearmR, independent tracking!)
  const leftArmTracked =
    vis(src3D[LM.LEFT_SHOULDER], shL) > 0.35 && vis(src3D[LM.LEFT_ELBOW], elL) > 0.35;
  state.mirrorPose.leftArmActive = leftArmTracked;
  if (leftArmTracked) {
    const fElL = getFiltered(LM.LEFT_ELBOW);
    const upperRoot = mpDeltaToZord(fShL, fElL);
    const upperLocal = inverseEulerXYZ(upperRoot, tPitch, tYaw, tRoll);
    let lowerLocal: Vec3 | null = null;
    if (vis(src3D[LM.LEFT_WRIST], wrL) > 0.35) {
      const fWrL = getFiltered(LM.LEFT_WRIST);
      const lowerRoot = mpDeltaToZord(fElL, fWrL);
      lowerLocal = inverseEulerXYZ(lowerRoot, tPitch, tYaw, tRoll);
    }
    // Ergonomic fallback Z for left arm: slightly inward (-X), up (+Y), forward (+Z)
    const solvedL = solveTwoBoneLimb(upperLocal, lowerLocal, [-0.28, 0.32, 0.90], true, 2.55);
    state.mirrorPose.leftArmQuat = quatSlerp(state.mirrorPose.leftArmQuat, solvedL.quat, poseAlpha);
    state.mirrorPose.leftForearmX = lerp(state.mirrorPose.leftForearmX, solvedL.hingeX, poseAlpha);
  }

  // C. RIGHT ARM (User's RIGHT -> Mega Zord screen-RIGHT ArmL + ForearmL, independent tracking!)
  const rightArmTracked =
    vis(src3D[LM.RIGHT_SHOULDER], shR) > 0.35 && vis(src3D[LM.RIGHT_ELBOW], elR) > 0.35;
  state.mirrorPose.rightArmActive = rightArmTracked;
  if (rightArmTracked) {
    const fElR = getFiltered(LM.RIGHT_ELBOW);
    const upperRoot = mpDeltaToZord(fShR, fElR);
    const upperLocal = inverseEulerXYZ(upperRoot, tPitch, tYaw, tRoll);
    let lowerLocal: Vec3 | null = null;
    if (vis(src3D[LM.RIGHT_WRIST], wrR) > 0.35) {
      const fWrR = getFiltered(LM.RIGHT_WRIST);
      const lowerRoot = mpDeltaToZord(fElR, fWrR);
      lowerLocal = inverseEulerXYZ(lowerRoot, tPitch, tYaw, tRoll);
    }
    // Ergonomic fallback Z for right arm: slightly inward (+X), up (+Y), forward (+Z)
    const solvedR = solveTwoBoneLimb(upperLocal, lowerLocal, [0.28, 0.32, 0.90], true, 2.55);
    state.mirrorPose.rightArmQuat = quatSlerp(state.mirrorPose.rightArmQuat, solvedR.quat, poseAlpha);
    state.mirrorPose.rightForearmX = lerp(state.mirrorPose.rightForearmX, solvedR.hingeX, poseAlpha);
  }

  // D. LEFT LEG (User's LEFT -> Mega Zord screen-LEFT LegR + ShinR, independent tracking!)
  const leftLegTracked =
    hips3DVisible &&
    fHipL !== null &&
    vis(src3D[LM.LEFT_KNEE], kneeL) > 0.45 &&
    vis(src3D[LM.LEFT_ANKLE], landmarks[LM.LEFT_ANKLE]) > 0.38;
  state.mirrorPose.leftLegActive = leftLegTracked;
  if (leftLegTracked && fHipL) {
    const fKneeL = getFiltered(LM.LEFT_KNEE);
    const fAnkleL = getFiltered(LM.LEFT_ANKLE);
    const thighL = mpDeltaToZord(fHipL, fKneeL);
    const shinL = mpDeltaToZord(fKneeL, fAnkleL);
    // Kneecap fallback points forward (+Z) and slightly up (+Y)
    const solvedLegL = solveTwoBoneLimb(thighL, shinL, [0, 0.18, 0.98], false, 2.25);
    state.mirrorPose.leftLegQuat = quatSlerp(state.mirrorPose.leftLegQuat, solvedLegL.quat, poseAlpha);
    state.mirrorPose.leftShinX = lerp(state.mirrorPose.leftShinX, solvedLegL.hingeX, poseAlpha);
  }

  // E. RIGHT LEG (User's RIGHT -> Mega Zord screen-RIGHT LegL + ShinL, independent tracking!)
  const rightLegTracked =
    hips3DVisible &&
    fHipR !== null &&
    vis(src3D[LM.RIGHT_KNEE], kneeR) > 0.45 &&
    vis(src3D[LM.RIGHT_ANKLE], landmarks[LM.RIGHT_ANKLE]) > 0.38;
  state.mirrorPose.rightLegActive = rightLegTracked;
  if (rightLegTracked && fHipR) {
    const fKneeR = getFiltered(LM.RIGHT_KNEE);
    const fAnkleR = getFiltered(LM.RIGHT_ANKLE);
    const thighR = mpDeltaToZord(fHipR, fKneeR);
    const shinR = mpDeltaToZord(fKneeR, fAnkleR);
    const solvedLegR = solveTwoBoneLimb(thighR, shinR, [0, 0.18, 0.98], false, 2.25);
    state.mirrorPose.rightLegQuat = quatSlerp(state.mirrorPose.rightLegQuat, solvedLegR.quat, poseAlpha);
    state.mirrorPose.rightShinX = lerp(state.mirrorPose.rightShinX, solvedLegR.hingeX, poseAlpha);
  }

  // F. HEAD ORIENTATION (Pitch, Yaw, Roll in Torso-local space)
  let targetHeadYaw = 0;
  let targetHeadPitch = 0;
  let targetHeadRoll = 0;
  if (vis(src3D[LM.NOSE], nose) > 0.35) {
    const fNose = getFiltered(LM.NOSE);
    const shWidth3D = Math.max(0.08, vecLen(shAxis));
    const noseRel = inverseEulerXYZ(mpDeltaToZord(fShMid, fNose), tPitch, tYaw, tRoll);
    // Horizontal shift of nose relative to torso center (+X = looking LEFT -> +headYaw)
    targetHeadYaw = clamp((noseRel[0] / (shWidth3D * 0.42)) * 0.85, -0.85, 0.85);

    if (earsVisible) {
      const fEarL = getFiltered(LM.LEFT_EAR);
      const fEarR = getFiltered(LM.RIGHT_EAR);
      const earAxis = inverseEulerXYZ(mpDeltaToZord(fEarR, fEarL), tPitch, tYaw, tRoll);
      const earYaw = clamp(Math.atan2(-earAxis[2], Math.max(0.02, Math.abs(earAxis[0]))), -0.9, 0.9);
      targetHeadYaw = clamp(lerp(targetHeadYaw, earYaw, 0.55), -0.85, 0.85);
      targetHeadRoll = clamp(Math.atan2(earAxis[1], Math.max(0.02, Math.abs(earAxis[0]))), -0.5, 0.5);

      const earMid: Vec3 = [
        (fEarL[0] + fEarR[0]) * 0.5,
        (fEarL[1] + fEarR[1]) * 0.5,
        (fEarL[2] + fEarR[2]) * 0.5,
      ];
      const faceFwd = inverseEulerXYZ(mpDeltaToZord(earMid, fNose), tPitch, tYaw, tRoll);
      const rawPitch = Math.atan2(-faceFwd[1], Math.max(0.03, Math.hypot(faceFwd[0], faceFwd[2])));
      targetHeadPitch = clamp(rawPitch - state.calibration.headPitchOffset, -0.55, 0.55);
    } else {
      const rawPitch = Math.atan2(-noseRel[1], Math.max(0.04, noseRel[2] + 0.14));
      targetHeadPitch = clamp((rawPitch - state.calibration.headPitchOffset) * 0.8, -0.45, 0.45);
    }
  }
  state.mirrorPose.headYaw = lerp(state.mirrorPose.headYaw, targetHeadYaw, poseAlpha);
  state.mirrorPose.headPitch = lerp(state.mirrorPose.headPitch, targetHeadPitch, poseAlpha);
  state.mirrorPose.headRoll = lerp(state.mirrorPose.headRoll, targetHeadRoll, poseAlpha);

  // Store previous frame kinematics
  state.prevWristLZ = wrL.z;
  state.prevWristRZ = wrR.z;
  state.prevKneeDiff = kneeDiff;
  state.prevShoulderTilt = shoulderTilt;
  state.prevShoulderMidY = shMidY;
  state.hasPrev = true;

  // Choose live HUD gesture label
  let activeGesture: BodyGestureKind = 'idle';
  let gestureLabel = '1:1 BODY SYNC ACTIVE — MOVE TO PILOT!';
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
    gestureLabel = '1:1 BODY SYNC ACTIVE — MOVE TO PILOT!';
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
    mirrorPose: cloneMirrorPose(state.mirrorPose),
  };
}

export interface SyntheticPoseOptions {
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
  /** Explicit 3D unit limb directions in Mega Zord space (+X=LEFT, +Y=UP, +Z=FORWARD) for 1:1 tracking tests */
  leftUpperArmDir?: Vec3;
  leftForearmDir?: Vec3;
  rightUpperArmDir?: Vec3;
  rightForearmDir?: Vec3;
  leftThighDir?: Vec3;
  leftShinDir?: Vec3;
  rightThighDir?: Vec3;
  rightShinDir?: Vec3;
  headLookLeft?: number; // -1 (right) to +1 (left)
  torsoLeanLeft?: number; // -1 (right) to +1 (left)
}

/**
 * Generates a realistic 33-landmark synthetic body pose for deterministic testing
 * and gesture preview demos.
 */
export function buildSyntheticPose(opts: SyntheticPoseOptions = {}): PoseLandmark[] {
  const pts: PoseLandmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.98 }));
  const turn = opts.turnLeft ?? 0;
  const lift = (opts.jumpLift ?? 0) * 0.11;
  const march = opts.marchAmp ?? 0;
  const kSin = Math.sin(opts.kneePhase ?? 0) * march;
  const leanLeft = (opts.torsoLeanLeft ?? 0) * 0.08;

  const shY = 0.34 - lift;
  const shW = 0.24;
  const zTwist = turn * 0.14;
  const xShift = turn * 0.06;

  // Head (nose + ears)
  const lookL = opts.headLookLeft ?? 0;
  pts[LM.NOSE] = {
    x: 0.5 + xShift + leanLeft + lookL * 0.06,
    y: 0.21 - lift,
    z: -0.05,
    visibility: 0.99,
  };
  pts[LM.LEFT_EAR] = {
    x: 0.5 + xShift + leanLeft + 0.055,
    y: 0.21 - lift,
    z: 0.01 + lookL * 0.04,
    visibility: 0.98,
  };
  pts[LM.RIGHT_EAR] = {
    x: 0.5 + xShift + leanLeft - 0.055,
    y: 0.21 - lift,
    z: 0.01 - lookL * 0.04,
    visibility: 0.98,
  };

  // Shoulders (raw webcam: LEFT_SHOULDER has larger x)
  pts[LM.LEFT_SHOULDER] = {
    x: 0.5 + xShift + leanLeft + shW * 0.5,
    y: shY + kSin * 0.015 + (opts.torsoLeanLeft ?? 0) * 0.03,
    z: zTwist,
    visibility: 0.99,
  };
  pts[LM.RIGHT_SHOULDER] = {
    x: 0.5 + xShift + leanLeft - shW * 0.5,
    y: shY - kSin * 0.015 - (opts.torsoLeanLeft ?? 0) * 0.03,
    z: -zTwist,
    visibility: 0.99,
  };

  // Hips
  pts[LM.LEFT_HIP] = { x: 0.5 + xShift + 0.09, y: 0.62 - lift, z: 0, visibility: 0.98 };
  pts[LM.RIGHT_HIP] = { x: 0.5 + xShift - 0.09, y: 0.62 - lift, z: 0, visibility: 0.98 };

  // Helper to place a child joint along a Mega Zord local direction (+X=LEFT, +Y=UP, +Z=FWD)
  const addZordDir = (origin: PoseLandmark, dir: Vec3, len: number): PoseLandmark => {
    const u = vecNorm(dir, [0, -1, 0]);
    return {
      x: origin.x + u[0] * len,
      y: origin.y - u[1] * len,
      z: origin.z - u[2] * len,
      visibility: 0.98,
    };
  };

  // Knees & ankles (alternating march OR explicit 3D directions)
  if (opts.leftThighDir) {
    pts[LM.LEFT_KNEE] = addZordDir(pts[LM.LEFT_HIP], opts.leftThighDir, 0.16);
    pts[LM.LEFT_ANKLE] = addZordDir(pts[LM.LEFT_KNEE], opts.leftShinDir ?? [0, -1, 0], 0.16);
  } else {
    pts[LM.LEFT_KNEE] = {
      x: 0.5 + xShift + 0.09,
      y: 0.78 - lift - Math.max(0, kSin) * 0.12,
      z: -Math.max(0, kSin) * 0.1,
      visibility: 0.95,
    };
    pts[LM.LEFT_ANKLE] = {
      x: 0.5 + xShift + 0.09,
      y: 0.93 - lift - Math.max(0, kSin) * 0.08,
      z: 0,
      visibility: 0.92,
    };
  }
  if (opts.rightThighDir) {
    pts[LM.RIGHT_KNEE] = addZordDir(pts[LM.RIGHT_HIP], opts.rightThighDir, 0.16);
    pts[LM.RIGHT_ANKLE] = addZordDir(pts[LM.RIGHT_KNEE], opts.rightShinDir ?? [0, -1, 0], 0.16);
  } else {
    pts[LM.RIGHT_KNEE] = {
      x: 0.5 + xShift - 0.09,
      y: 0.78 - lift - Math.max(0, -kSin) * 0.12,
      z: -Math.max(0, -kSin) * 0.1,
      visibility: 0.95,
    };
    pts[LM.RIGHT_ANKLE] = {
      x: 0.5 + xShift - 0.09,
      y: 0.93 - lift - Math.max(0, -kSin) * 0.08,
      z: 0,
      visibility: 0.92,
    };
  }

  // Default neutral arms hanging cleanly down at sides
  pts[LM.LEFT_ELBOW] = { x: pts[LM.LEFT_SHOULDER].x + 0.015, y: shY + 0.14, z: 0.0, visibility: 0.98 };
  pts[LM.LEFT_WRIST] = { x: pts[LM.LEFT_SHOULDER].x + 0.02, y: shY + 0.28, z: -0.01, visibility: 0.98 };
  pts[LM.RIGHT_ELBOW] = { x: pts[LM.RIGHT_SHOULDER].x - 0.015, y: shY + 0.14, z: 0.0, visibility: 0.98 };
  pts[LM.RIGHT_WRIST] = { x: pts[LM.RIGHT_SHOULDER].x - 0.02, y: shY + 0.28, z: -0.01, visibility: 0.98 };

  if (opts.armsCrossed) {
    pts[LM.LEFT_ELBOW] = { x: pts[LM.LEFT_SHOULDER].x + 0.04, y: shY + 0.14, z: -0.04, visibility: 0.98 };
    pts[LM.RIGHT_ELBOW] = { x: pts[LM.RIGHT_SHOULDER].x - 0.04, y: shY + 0.14, z: -0.04, visibility: 0.98 };
    pts[LM.LEFT_WRIST] = { x: 0.5 + xShift - 0.04, y: shY + 0.11, z: -0.09, visibility: 0.98 };
    pts[LM.RIGHT_WRIST] = { x: 0.5 + xShift + 0.04, y: shY + 0.11, z: -0.09, visibility: 0.98 };
  } else if (opts.handsOverhead) {
    pts[LM.LEFT_ELBOW] = { x: pts[LM.LEFT_SHOULDER].x + 0.04, y: shY - 0.13, z: -0.01, visibility: 0.98 };
    pts[LM.RIGHT_ELBOW] = { x: pts[LM.RIGHT_SHOULDER].x - 0.04, y: shY - 0.13, z: -0.01, visibility: 0.98 };
    pts[LM.LEFT_WRIST] = { x: pts[LM.LEFT_SHOULDER].x + 0.03, y: 0.06 - lift, z: -0.03, visibility: 0.98 };
    pts[LM.RIGHT_WRIST] = { x: pts[LM.RIGHT_SHOULDER].x - 0.03, y: 0.06 - lift, z: -0.03, visibility: 0.98 };
  } else if (opts.doubleLaser) {
    pts[LM.LEFT_ELBOW] = { x: pts[LM.LEFT_SHOULDER].x - 0.01, y: shY + 0.04, z: -0.12, visibility: 0.98 };
    pts[LM.RIGHT_ELBOW] = { x: pts[LM.RIGHT_SHOULDER].x + 0.01, y: shY + 0.04, z: -0.12, visibility: 0.98 };
    pts[LM.LEFT_WRIST] = { x: 0.5 + xShift + 0.09, y: shY + 0.04, z: -0.25, visibility: 0.98 };
    pts[LM.RIGHT_WRIST] = { x: 0.5 + xShift - 0.09, y: shY + 0.04, z: -0.25, visibility: 0.98 };
  } else if (opts.armsWideLaser) {
    pts[LM.LEFT_ELBOW] = { x: pts[LM.LEFT_SHOULDER].x + 0.15, y: shY, z: 0, visibility: 0.98 };
    pts[LM.RIGHT_ELBOW] = { x: pts[LM.RIGHT_SHOULDER].x - 0.15, y: shY, z: 0, visibility: 0.98 };
    pts[LM.LEFT_WRIST] = { x: pts[LM.LEFT_SHOULDER].x + 0.30, y: shY, z: 0, visibility: 0.98 };
    pts[LM.RIGHT_WRIST] = { x: pts[LM.RIGHT_SHOULDER].x - 0.30, y: shY, z: 0, visibility: 0.98 };
  } else {
    if ((opts.leftPunchZ ?? 0) > 0) {
      const p = opts.leftPunchZ!;
      pts[LM.LEFT_ELBOW] = { x: pts[LM.LEFT_SHOULDER].x + 0.01, y: shY + 0.03, z: -0.13 * p, visibility: 0.98 };
      pts[LM.LEFT_WRIST] = { x: pts[LM.LEFT_SHOULDER].x + 0.01, y: shY + 0.03, z: -0.26 * p, visibility: 0.98 };
    }
    if ((opts.rightPunchZ ?? 0) > 0) {
      const p = opts.rightPunchZ!;
      pts[LM.RIGHT_ELBOW] = { x: pts[LM.RIGHT_SHOULDER].x - 0.01, y: shY + 0.03, z: -0.13 * p, visibility: 0.98 };
      pts[LM.RIGHT_WRIST] = { x: pts[LM.RIGHT_SHOULDER].x - 0.01, y: shY + 0.03, z: -0.26 * p, visibility: 0.98 };
    }
  }

  // Explicit 3D directional overrides for exact 1:1 tracking tests
  if (opts.leftUpperArmDir) {
    pts[LM.LEFT_ELBOW] = addZordDir(pts[LM.LEFT_SHOULDER], opts.leftUpperArmDir, 0.14);
    pts[LM.LEFT_WRIST] = addZordDir(pts[LM.LEFT_ELBOW], opts.leftForearmDir ?? opts.leftUpperArmDir, 0.14);
  }
  if (opts.rightUpperArmDir) {
    pts[LM.RIGHT_ELBOW] = addZordDir(pts[LM.RIGHT_SHOULDER], opts.rightUpperArmDir, 0.14);
    pts[LM.RIGHT_WRIST] = addZordDir(pts[LM.RIGHT_ELBOW], opts.rightForearmDir ?? opts.rightUpperArmDir, 0.14);
  }

  return pts;
}
