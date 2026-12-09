import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceDayNight,
  classifyDayNightPhase,
  createDayNightState,
  DAY_NIGHT_PRESET_HOURS,
  formatClock12h,
  normalizeHours,
  sampleDayNight,
} from './dayNightCycle';

describe('dayNightCycle pure logic', () => {
  it('normalizes hours cleanly into [0, 24) and formats 12-hour clock strings', () => {
    assert.equal(normalizeHours(0), 0);
    assert.equal(normalizeHours(24), 0);
    assert.equal(normalizeHours(-1.5), 22.5);
    assert.equal(normalizeHours(30.25), 6.25);

    assert.equal(formatClock12h(0), '12:00 AM');
    assert.equal(formatClock12h(6.5), '6:30 AM');
    assert.equal(formatClock12h(12.0), '12:00 PM');
    assert.equal(formatClock12h(18.25), '6:15 PM');
    assert.equal(formatClock12h(23.75), '11:45 PM');
  });

  it('classifies all 6 time-of-day phases accurately', () => {
    assert.equal(classifyDayNightPhase(6.2).phase, 'dawn');
    assert.equal(classifyDayNightPhase(9.0).phase, 'morning');
    assert.equal(classifyDayNightPhase(13.0).phase, 'day');
    assert.equal(classifyDayNightPhase(18.0).phase, 'sunset');
    assert.equal(classifyDayNightPhase(20.0).phase, 'twilight');
    assert.equal(classifyDayNightPhase(23.0).phase, 'night');
    assert.equal(classifyDayNightPhase(2.0).phase, 'night');
  });

  it('keeps lighting strictly non-blinding in daylight and clearly readable at night across all 24 hours', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const s = sampleDayNight(h, 'auto');
      // Never blinding!
      assert.ok(s.sunIntensity <= 1.40, `sunIntensity too high at ${h}h: ${s.sunIntensity}`);
      assert.ok(s.exposure <= 0.88, `exposure too high at ${h}h: ${s.exposure}`);
      assert.ok(s.envIntensity <= 0.40, `envIntensity too high at ${h}h: ${s.envIntensity}`);
      assert.ok(s.lampHaloOpacity <= 0.40, `lampHaloOpacity too bright at ${h}h: ${s.lampHaloOpacity}`);

      // Always readable at night!
      assert.ok(s.sunIntensity >= 0.58, `sunIntensity too dark at ${h}h: ${s.sunIntensity}`);
      assert.ok(s.hemiIntensity >= 0.34, `hemiIntensity too dark at ${h}h: ${s.hemiIntensity}`);
      assert.ok(s.keyLightDir[1] >= 0.28, `keyLightDir.y too flat at ${h}h: ${s.keyLightDir[1]}`);

      // Unit vectors
      const sunLen = Math.hypot(...s.sunDir);
      const moonLen = Math.hypot(...s.moonDir);
      const keyLen = Math.hypot(...s.keyLightDir);
      assert.ok(Math.abs(sunLen - 1) < 1e-5, `sunDir not normalized at ${h}h`);
      assert.ok(Math.abs(moonLen - 1) < 1e-5, `moonDir not normalized at ${h}h`);
      assert.ok(Math.abs(keyLen - 1) < 1e-5, `keyLightDir not normalized at ${h}h`);
    }
  });

  it('wraps seamlessly across midnight (23.99h -> 0.01h) with no color/intensity jump', () => {
    const before = sampleDayNight(23.99);
    const after = sampleDayNight(0.01);
    assert.ok(Math.abs(before.sunIntensity - after.sunIntensity) < 0.02);
    assert.ok(Math.abs(before.hemiIntensity - after.hemiIntensity) < 0.02);
    assert.ok(Math.abs(before.starOpacity - after.starOpacity) < 0.02);
    assert.equal(before.skyTopHex, after.skyTopHex);
  });

  it('shows stars & strong streetlamps at night and bright sun with dimmed lamps at midday', () => {
    const midday = sampleDayNight(DAY_NIGHT_PRESET_HOURS.day, 'day');
    const sunset = sampleDayNight(DAY_NIGHT_PRESET_HOURS.sunset, 'sunset');
    const night = sampleDayNight(DAY_NIGHT_PRESET_HOURS.night, 'night');

    assert.equal(midday.starOpacity, 0);
    assert.ok(midday.sunVisibility > 0.9);
    assert.ok(midday.streetLampIntensity < 1.5);

    assert.ok(sunset.sunIntensity > night.sunIntensity && sunset.sunIntensity < midday.sunIntensity);
    assert.ok(sunset.streetLampIntensity > midday.streetLampIntensity);

    assert.ok(night.starOpacity > 0.95);
    assert.ok(night.moonVisibility > 0.85);
    assert.ok(night.streetLampIntensity > 6.5);
    assert.ok(night.nightMix > 0.95);
  });

  it('advances smoothly in auto mode and glides toward preset hour in fixed modes', () => {
    const state = createDayNightState(10.0, 'auto', 120);
    advanceDayNight(state, 10);
    assert.ok(Math.abs(state.timeHours - 12.0) < 1e-6);

    state.mode = 'night';
    for (let i = 0; i < 60; i++) advanceDayNight(state, 0.05);
    assert.ok(Math.abs(state.timeHours - DAY_NIGHT_PRESET_HOURS.night) < 0.05);
  });
});
