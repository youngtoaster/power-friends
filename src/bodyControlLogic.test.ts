import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  LM,
  Vec3,
  buildSyntheticPose,
  createBodyPoseProcessorState,
  processBodyPoseFrame,
  resetBodyCalibration,
  rotateVecByQuat,
} from './bodyControlLogic';

function calibrateNeutral(state: ReturnType<typeof createBodyPoseProcessorState>): void {
  const neutral = buildSyntheticPose();
  for (let i = 0; i < 10; i++) {
    processBodyPoseFrame(state, neutral, 1 / 30);
  }
}

function forearmWorldDir(armQuat: [number, number, number, number], forearmX: number): Vec3 {
  // Forearm hangs along (0, -1, 0) in forearm local space, rotated by Rx(forearmX) then armQuat
  const localDir: Vec3 = [0, -Math.cos(forearmX), -Math.sin(forearmX)];
  return rotateVecByQuat(localDir, armQuat);
}

function assertVecClose(actual: Vec3, expected: Vec3, tol = 0.12, label = ''): void {
  const err = Math.hypot(actual[0] - expected[0], actual[1] - expected[1], actual[2] - expected[2]);
  assert.ok(
    err <= tol,
    `${label} expected [${expected.map((v) => v.toFixed(2)).join(', ')}], got [${actual.map((v) => v.toFixed(2)).join(', ')}] (err=${err.toFixed(3)})`
  );
}

describe('Mega Zord Body Pose Control Engine', () => {
  it('calibrates cleanly and stays still with zero drift on neutral pose', () => {
    const st = createBodyPoseProcessorState();
    calibrateNeutral(st);
    const cmd = processBodyPoseFrame(st, buildSyntheticPose(), 1 / 30);
    assert.equal(cmd.tracking, true);
    assert.equal(cmd.calibrated, true);
    assert.equal(cmd.walkSpeed, 0);
    assert.ok(Math.abs(cmd.turnRate) < 0.05);
    assert.equal(cmd.punchSide, null);
    assert.equal(cmd.fireLaser, false);
    assert.equal(cmd.fireMissiles, false);
    assert.equal(cmd.triggerShield, false);
    assert.equal(cmd.triggerJump, false);
  });

  it('detects fake walking / marching in place and decays smoothly when stopped', () => {
    const st = createBodyPoseProcessorState();
    calibrateNeutral(st);

    let peakWalk = 0;
    for (let i = 0; i < 24; i++) {
      const pose = buildSyntheticPose({ kneePhase: i * 0.55, marchAmp: 1.0 });
      const cmd = processBodyPoseFrame(st, pose, 1 / 30);
      peakWalk = Math.max(peakWalk, cmd.walkSpeed);
    }
    assert.ok(peakWalk > 0.5, `Expected strong walk speed when marching, got ${peakWalk}`);

    // Stop marching for ~1 second -> decays back to 0
    let finalWalk = peakWalk;
    for (let i = 0; i < 36; i++) {
      const cmd = processBodyPoseFrame(st, buildSyntheticPose(), 1 / 30);
      finalWalk = cmd.walkSpeed;
    }
    assert.equal(finalWalk, 0);
  });

  it('turns left and right smoothly when player rotates their torso', () => {
    const st = createBodyPoseProcessorState();
    calibrateNeutral(st);

    let leftTurn = 0;
    for (let i = 0; i < 12; i++) {
      leftTurn = processBodyPoseFrame(st, buildSyntheticPose({ turnLeft: 0.9 }), 1 / 30).turnRate;
    }
    assert.ok(leftTurn > 0.45, `Expected positive left turn rate, got ${leftTurn}`);

    let rightTurn = 0;
    for (let i = 0; i < 20; i++) {
      rightTurn = processBodyPoseFrame(st, buildSyntheticPose({ turnLeft: -0.9 }), 1 / 30).turnRate;
    }
    assert.ok(rightTurn < -0.45, `Expected negative right turn rate, got ${rightTurn}`);
  });

  it('fires left and right Titan Punches on velocity thrust and NEVER spams while holding arm still', () => {
    const st = createBodyPoseProcessorState();
    calibrateNeutral(st);

    // Rapid right punch thrust
    processBodyPoseFrame(st, buildSyntheticPose({ rightPunchZ: 0.1 }), 1 / 30);
    const punchR = processBodyPoseFrame(st, buildSyntheticPose({ rightPunchZ: 1.0 }), 1 / 30);
    assert.equal(punchR.punchSide, 'right');

    // Holding the right arm still extended forward for 1.2s (past cooldown) must NOT re-trigger punch!
    for (let i = 0; i < 36; i++) {
      const hold = processBodyPoseFrame(st, buildSyntheticPose({ rightPunchZ: 1.0 }), 1 / 30);
      assert.equal(hold.punchSide, null, `Holding arm still must not spam punch on frame ${i}`);
    }

    // Opposite arm punch should still trigger cleanly!
    processBodyPoseFrame(st, buildSyntheticPose({ leftPunchZ: 0.1 }), 1 / 30);
    const punchL = processBodyPoseFrame(st, buildSyntheticPose({ leftPunchZ: 1.0 }), 1 / 30);
    assert.equal(punchL.punchSide, 'left');
  });

  it('triggers Chest Laser, Shoulder Missiles, Aegis Shield, and Seismic Jump gestures distinctly', () => {
    const st = createBodyPoseProcessorState();
    calibrateNeutral(st);

    // 1. Cross arms -> Shield
    let shieldFired = false;
    for (let i = 0; i < 12; i++) {
      const cmd = processBodyPoseFrame(st, buildSyntheticPose({ armsCrossed: true }), 1 / 30);
      if (cmd.triggerShield) shieldFired = true;
      assert.equal(cmd.fireLaser, false);
      assert.equal(cmd.fireMissiles, false);
    }
    assert.equal(shieldFired, true);

    for (let i = 0; i < 5; i++) processBodyPoseFrame(st, buildSyntheticPose(), 1 / 30);

    // 2. Both hands overhead -> Shoulder Missiles
    let missilesFired = false;
    for (let i = 0; i < 12; i++) {
      const cmd = processBodyPoseFrame(st, buildSyntheticPose({ handsOverhead: true }), 1 / 30);
      if (cmd.fireMissiles) missilesFired = true;
    }
    assert.equal(missilesFired, true);

    for (let i = 0; i < 5; i++) processBodyPoseFrame(st, buildSyntheticPose(), 1 / 30);

    // 3. Double forward push -> Chest Laser
    let laserFired = false;
    for (let i = 0; i < 12; i++) {
      const cmd = processBodyPoseFrame(st, buildSyntheticPose({ doubleLaser: true }), 1 / 30);
      if (cmd.fireLaser) laserFired = true;
    }
    assert.equal(laserFired, true);

    for (let i = 0; i < 5; i++) processBodyPoseFrame(st, buildSyntheticPose(), 1 / 30);

    // 4. Hop upward -> Jump / Seismic Stomp
    const jumpCmd = processBodyPoseFrame(st, buildSyntheticPose({ jumpLift: 1.0 }), 1 / 30);
    assert.equal(jumpCmd.triggerJump, true);

    // 5. Reset calibration clears ready flag cleanly
    resetBodyCalibration(st);
    assert.equal(st.calibration.ready, false);
  });

  it('maps left and right arms & bent elbows 1:1 in exact 3D directions with zero inversion', () => {
    const st = createBodyPoseProcessorState();
    calibrateNeutral(st);

    // Raise ONLY user's LEFT arm straight out to LEFT (+X) with elbow bent 90 deg UP (+Y) (waving hello!)
    // Right arm hangs straight down (0, -1, 0)
    const waveLeft = buildSyntheticPose({
      leftUpperArmDir: [1, 0, 0],
      leftForearmDir: [0, 1, 0],
      rightUpperArmDir: [0, -1, 0],
      rightForearmDir: [0, -1, 0],
    });
    let cmd = processBodyPoseFrame(st, waveLeft, 1 / 30);
    for (let i = 0; i < 20; i++) {
      cmd = processBodyPoseFrame(st, waveLeft, 1 / 30);
    }

    assert.equal(cmd.mirrorPose.leftArmActive, true);
    assert.equal(cmd.mirrorPose.rightArmActive, true);

    const leftUpperActual = rotateVecByQuat([0, -1, 0], cmd.mirrorPose.leftArmQuat);
    const leftForeActual = forearmWorldDir(cmd.mirrorPose.leftArmQuat, cmd.mirrorPose.leftForearmX);
    const rightUpperActual = rotateVecByQuat([0, -1, 0], cmd.mirrorPose.rightArmQuat);
    const rightForeActual = forearmWorldDir(cmd.mirrorPose.rightArmQuat, cmd.mirrorPose.rightForearmX);

    assertVecClose(leftUpperActual, [1, 0, 0], 0.1, 'Left upper arm out left (+X)');
    assertVecClose(leftForeActual, [0, 1, 0], 0.12, 'Left forearm bent 90deg up (+Y)');
    assertVecClose(rightUpperActual, [0, -1, 0], 0.1, 'Right upper arm stays down (-Y)');
    assertVecClose(rightForeActual, [0, -1, 0], 0.1, 'Right forearm stays down (-Y)');

    // Now raise ONLY user's RIGHT arm straight UP (+Y) and point LEFT arm straight FORWARD (+Z)
    const asymmetricPose = buildSyntheticPose({
      leftUpperArmDir: [0, 0, 1],
      leftForearmDir: [0, 0, 1],
      rightUpperArmDir: [0, 1, 0],
      rightForearmDir: [0, 1, 0],
    });
    for (let i = 0; i < 25; i++) {
      cmd = processBodyPoseFrame(st, asymmetricPose, 1 / 30);
    }
    const leftFwd = rotateVecByQuat([0, -1, 0], cmd.mirrorPose.leftArmQuat);
    const rightUp = rotateVecByQuat([0, -1, 0], cmd.mirrorPose.rightArmQuat);
    assertVecClose(leftFwd, [0, 0, 1], 0.12, 'Left arm straight forward (+Z)');
    assertVecClose(rightUp, [0, 1, 0], 0.12, 'Right arm straight overhead (+Y)');
  });

  it('tracks legs, shins, head, torso, and single-arm occlusion independently in 3D', () => {
    const st = createBodyPoseProcessorState();
    calibrateNeutral(st);

    // Lift LEFT knee forward (0, -0.5, 0.866) with shin hanging straight down (0, -1, 0)
    // Look LEFT and lean torso slightly LEFT
    const kickPose = buildSyntheticPose({
      leftThighDir: [0, -0.5, 0.866],
      leftShinDir: [0, -1, 0],
      rightThighDir: [0, -1, 0],
      rightShinDir: [0, -1, 0],
      headLookLeft: 0.8,
      torsoLeanLeft: 0.6,
    });
    // Occlude right elbow/wrist — left arm & both legs must STILL track independently!
    kickPose[LM.RIGHT_ELBOW].visibility = 0.05;
    kickPose[LM.RIGHT_WRIST].visibility = 0.05;

    let cmd = processBodyPoseFrame(st, kickPose, 1 / 30);
    for (let i = 0; i < 20; i++) {
      cmd = processBodyPoseFrame(st, kickPose, 1 / 30);
    }

    assert.equal(cmd.mirrorPose.leftArmActive, true);
    assert.equal(cmd.mirrorPose.rightArmActive, false);
    assert.equal(cmd.mirrorPose.leftLegActive, true);
    assert.equal(cmd.mirrorPose.rightLegActive, true);

    const leftThighActual = rotateVecByQuat([0, -1, 0], cmd.mirrorPose.leftLegQuat);
    const leftShinActual = forearmWorldDir(cmd.mirrorPose.leftLegQuat, cmd.mirrorPose.leftShinX);
    assertVecClose(leftThighActual, [0, -0.5, 0.866], 0.12, 'Left thigh lifted forward');
    assertVecClose(leftShinActual, [0, -1, 0], 0.12, 'Left shin hanging straight down');
    assert.ok(cmd.mirrorPose.leftShinX > 0.7, `Expected positive knee bend, got ${cmd.mirrorPose.leftShinX}`);
    assert.ok(cmd.mirrorPose.headYaw > 0.25, `Expected positive left head yaw, got ${cmd.mirrorPose.headYaw}`);
    assert.ok(cmd.mirrorPose.torsoRoll < -0.1, `Expected negative torsoRoll leaning left (+X), got ${cmd.mirrorPose.torsoRoll}`);
  });
});
