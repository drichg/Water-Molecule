import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampVelocity,
  computeDensityFactor,
  computeRmsSpeed,
  computeTargetRms,
  computeThermostatScale
} from '../src/kinetics.mjs';

test('target RMS rises with temperature at fixed density', () => {
  const densityFactor = 0.95;
  const low = computeTargetRms({ temperature: 0.4, densityFactor, baseSpeed: 1.1 });
  const high = computeTargetRms({ temperature: 2.6, densityFactor, baseSpeed: 1.1 });
  assert.ok(high > low, `expected ${high} > ${low}`);
});

test('density factor decreases slightly as density rises', () => {
  const sparse = computeDensityFactor({ count: 30, area: 800 * 600, coeff: 0.12 });
  const dense = computeDensityFactor({ count: 160, area: 800 * 600, coeff: 0.12 });
  assert.ok(dense < sparse, `expected dense ${dense} < sparse ${sparse}`);
  assert.ok(dense > 0.85, 'density effect should remain subtle');
});

test('thermostat scale clamps to configured bounds', () => {
  const up = computeThermostatScale({
    currentRms: 0.01,
    targetRms: 2.0,
    alpha: 0.2,
    minScale: 0.98,
    maxScale: 1.02
  });

  const down = computeThermostatScale({
    currentRms: 10.0,
    targetRms: 0.2,
    alpha: 0.2,
    minScale: 0.98,
    maxScale: 1.02
  });

  assert.equal(up, 1.02);
  assert.equal(down, 0.98);
});

test('RMS speed matches expected value', () => {
  const rms = computeRmsSpeed([
    { vx: 3, vy: 4 },
    { vx: 0, vy: 0 }
  ]);
  const expected = Math.sqrt(12.5);
  assert.equal(Number(rms.toFixed(6)), Number(expected.toFixed(6)));
});

test('velocity clamp enforces max magnitude', () => {
  const capped = clampVelocity({ vx: 6, vy: 8, maxSpeed: 5 });
  assert.equal(Number(Math.hypot(capped.vx, capped.vy).toFixed(6)), 5);
  assert.ok(capped.vx > 0);
  assert.ok(capped.vy > 0);
});
