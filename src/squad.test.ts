import { it } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, MeshStandardMaterial, Group, Vector3 } from 'three';
import { activateTeam, ranger, companion, titan, teams, order } from './squad';
import { CAT_SPECS } from './types';

const art = new MeshStandardMaterial();
function checkRig(model: Group, joints: string[]) {
  const copy = model.clone();
  for (const joint of joints) assert.ok(copy.getObjectByName(joint), joint);
  const bounds = new Box3().setFromObject(copy, true);
  assert.ok(
    bounds
      .getSize(new Vector3())
      .toArray()
      .every((n) => Number.isFinite(n) && n > 0),
  );
}
for (const team of ['cats', 'dogs'] as const) {
  it(team + ' retain all combat and animation joints', () => {
    for (const id of order) {
      checkRig(ranger(team, id, art), [
        'Head',
        'Torso',
        'ArmR',
        'ArmL',
        'ForearmR',
        'ForearmL',
        'ShinL',
        'ShinR',
        'TailSeg3',
      ]);
      for (const mech of [true, false])
        checkRig(companion(team, id, art, mech), ['Head', 'Body', 'Tail', 'LegFL', 'LegBR', 'LegFR', 'LegBL']);
    }
    checkRig(titan(team, art), [
      'Torso',
      'Head',
      'ArmR',
      'ArmL',
      'ForearmR',
      'ForearmL',
      'LegL',
      'LegR',
      'ShinR',
      'ShinL',
      'WingL',
      'WingR',
    ]);
  });
}
it('switching squads preserves role slots and restores the original roster', () => {
  const original = structuredClone(CAT_SPECS);
  activateTeam('dogs');
  for (const id of order) {
    assert.equal(CAT_SPECS[id].id, id);
    assert.equal(CAT_SPECS[id].name, teams.dogs[id].name);
    assert.equal(CAT_SPECS[id].attackPower, original[id].attackPower);
  }
  activateTeam('cats');
  assert.deepEqual(CAT_SPECS, original);
});
