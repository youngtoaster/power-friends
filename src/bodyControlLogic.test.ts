import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSyntheticPose,
  createBodyPoseProcessorState,
  processBodyPoseFrame,
  resetBodyCalibration,
} from './bodyControlLogic';

function calibrateNeutral(state: ReturnType<typeof createBodyPoseProcessorState>): void {
  const neutral = buildSyntheticPose();
  for (let i = 0; i < 10; i++) {
    processBodyPoseFrame(state, neutral, 1 / 30);
  }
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

  it('fires left and right Titan Punches with proper cooldowns', () => {
    const st = createBodyPoseProcessorState();
    calibrateNeutral(st);

    // Rapid right punch thrust
    processBodyPoseFrame(st, buildSyntheticPose({ rightPunchZ: 0.1 }), 1 / 30);
    const punchR = processBodyPoseFrame(st, buildSyntheticPose({ rightPunchZ: 1.0 }), 1 / 30);
    assert.equal(punchR.punchSide, 'right');

    // Immediate next frame should NOT double-trigger due to cooldown
    const repeatR = processBodyPoseFrame(st, buildSyntheticPose({ rightPunchZ: 1.0 }), 1 / 30);
    assert.equal(repeatR.punchSide, null);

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

    // Return to neutral briefly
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
});
