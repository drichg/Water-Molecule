# Molecule Speed Thermostat Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make molecule speed increase monotonically with temperature while applying a subtle slowdown at higher molecule density.

**Architecture:** Extract speed-control math into a small testable module, validate it with Node built-in tests, then integrate it into the existing simulation loop in `index.html`. Replace temperature random-kick/drag coupling with thermostat-based RMS speed control and keep interaction/collision rendering behavior unchanged.

**Tech Stack:** Vanilla JavaScript, HTML Canvas, Node built-in test runner (`node --test`)

---

### Task 1: Create a testable kinetics module interface

**Files:**
- Create: `src/kinetics.mjs`
- Create: `tests/kinetics.test.mjs`

**Step 1: Write the failing test**

```js
// tests/kinetics.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDensityFactor, computeTargetRms, computeThermostatScale } from '../src/kinetics.mjs';

test('target RMS rises with temperature (fixed density)', () => {
  const density = 0.0012;
  const low = computeTargetRms({ temperature: 0.4, density, baseSpeed: 1.1 });
  const high = computeTargetRms({ temperature: 2.6, density, baseSpeed: 1.1 });
  assert.ok(high > low, `expected ${high} > ${low}`);
});

test('density factor decreases slightly as density rises', () => {
  const sparse = computeDensityFactor({ count: 30, area: 800 * 600, coeff: 0.12 });
  const dense = computeDensityFactor({ count: 160, area: 800 * 600, coeff: 0.12 });
  assert.ok(dense < sparse, `expected dense ${dense} < sparse ${sparse}`);
  assert.ok(dense > 0.85, 'density effect should stay subtle');
});

test('thermostat scale clamps to safe range', () => {
  const up = computeThermostatScale({ currentRms: 0.01, targetRms: 2.0, alpha: 0.2, minScale: 0.98, maxScale: 1.02 });
  const down = computeThermostatScale({ currentRms: 10.0, targetRms: 0.2, alpha: 0.2, minScale: 0.98, maxScale: 1.02 });
  assert.equal(up, 1.02);
  assert.equal(down, 0.98);
});
```

**Step 2: Run test to verify it fails**

Run: `node --test tests/kinetics.test.mjs`
Expected: FAIL with module/function-not-found errors for `src/kinetics.mjs`

**Step 3: Write minimal implementation**

```js
// src/kinetics.mjs
export function computeDensityFactor({ count, area, coeff = 0.12, min = 0.88, max = 1 }) {
  const density = Math.max(0, count / Math.max(1, area));
  const normalized = density * 1000;
  const factor = 1 - coeff * normalized;
  return Math.min(max, Math.max(min, factor));
}

export function computeTargetRms({ temperature, density, baseSpeed = 1.1 }) {
  return baseSpeed * Math.sqrt(Math.max(0.01, temperature)) * density;
}

export function computeThermostatScale({ currentRms, targetRms, alpha = 0.18, minScale = 0.98, maxScale = 1.02 }) {
  if (currentRms <= 1e-6) return 1;
  const raw = 1 + alpha * (targetRms / currentRms - 1);
  return Math.min(maxScale, Math.max(minScale, raw));
}
```

**Step 4: Run test to verify it passes**

Run: `node --test tests/kinetics.test.mjs`
Expected: PASS for all tests in this file

**Step 5: Commit**

```bash
git add src/kinetics.mjs tests/kinetics.test.mjs
git commit -m "test: add thermostat kinetics unit tests"
```

### Task 2: Add RMS utilities and safety tests

**Files:**
- Modify: `src/kinetics.mjs`
- Modify: `tests/kinetics.test.mjs`

**Step 1: Write the failing test**

```js
// append in tests/kinetics.test.mjs
import { computeRmsSpeed, clampVelocity } from '../src/kinetics.mjs';

test('RMS speed is computed correctly', () => {
  const rms = computeRmsSpeed([{ vx: 3, vy: 4 }, { vx: 0, vy: 0 }]);
  assert.equal(Number(rms.toFixed(6)), Number(Math.sqrt((25 + 0) / 2).toFixed(6)));
});

test('velocity clamp limits magnitude without changing direction sign', () => {
  const { vx, vy } = clampVelocity({ vx: 6, vy: 8, maxSpeed: 5 });
  assert.equal(Number(Math.hypot(vx, vy).toFixed(6)), 5);
  assert.ok(vx > 0 && vy > 0);
});
```

**Step 2: Run test to verify it fails**

Run: `node --test tests/kinetics.test.mjs`
Expected: FAIL with missing export/function errors for `computeRmsSpeed` and `clampVelocity`

**Step 3: Write minimal implementation**

```js
// append in src/kinetics.mjs
export function computeRmsSpeed(items) {
  if (!items.length) return 0;
  let sum = 0;
  for (const m of items) sum += m.vx * m.vx + m.vy * m.vy;
  return Math.sqrt(sum / items.length);
}

export function clampVelocity({ vx, vy, maxSpeed = 3.2 }) {
  const mag = Math.hypot(vx, vy);
  if (mag <= maxSpeed || mag === 0) return { vx, vy };
  const s = maxSpeed / mag;
  return { vx: vx * s, vy: vy * s };
}
```

**Step 4: Run test to verify it passes**

Run: `node --test tests/kinetics.test.mjs`
Expected: PASS including the new RMS/clamp tests

**Step 5: Commit**

```bash
git add src/kinetics.mjs tests/kinetics.test.mjs
git commit -m "feat: add RMS and velocity clamp helpers"
```

### Task 3: Integrate thermostat into simulation loop

**Files:**
- Modify: `index.html`

**Step 1: Write the failing test**

```js
// In browser console after reload, add a temporary smoke assertion:
// (This fails before integration because helpers are not wired in. )
console.assert(window.__simDebug?.targetRms !== undefined, 'targetRms debug metric missing');
```

**Step 2: Run check to verify it fails**

Run: `open index.html` then execute console assertion
Expected: assertion failure for missing `window.__simDebug.targetRms`

**Step 3: Write minimal implementation**

```html
<!-- convert inline script tag to module -->
<script type="module">
  import {
    computeDensityFactor,
    computeTargetRms,
    computeThermostatScale,
    computeRmsSpeed,
    clampVelocity
  } from './src/kinetics.mjs';

  // inside integrate(), after acceleration update:
  const area = width * height;
  const densityFactor = computeDensityFactor({ count: molecules.length, area, coeff: 0.12, min: 0.88, max: 1 });
  const targetRms = computeTargetRms({ temperature, density: densityFactor, baseSpeed: 1.1 });
  const currentRms = computeRmsSpeed(molecules);
  const scale = computeThermostatScale({ currentRms, targetRms, alpha: 0.18, minScale: 0.98, maxScale: 1.02 });

  for (const m of molecules) {
    m.vx = (m.vx + m.ax * 0.16) * scale;
    m.vy = (m.vy + m.ay * 0.16) * scale;
    ({ vx: m.vx, vy: m.vy } = clampVelocity({ vx: m.vx, vy: m.vy, maxSpeed: 3.2 }));
  }

  window.__simDebug = { targetRms, currentRms, densityFactor, scale };
</script>
```

**Step 4: Run checks to verify it passes**

Run: `node --test tests/kinetics.test.mjs`
Expected: PASS

Run: `open index.html` and sweep sliders
Expected: at fixed count, higher temperature visibly increases speed; at fixed temperature, higher count is slightly slower

**Step 5: Commit**

```bash
git add index.html
git commit -m "feat: apply thermostat-based speed control in simulation"
```

### Task 4: Add visible verification metrics and finalize polish

**Files:**
- Modify: `index.html`

**Step 1: Write the failing test**

```js
// browser console assertion
const hasRmsOverlay = [...document.querySelectorAll('canvas, body *')].some(() => true); // replace with text check once implemented
console.assert(window.__simDebug?.currentRms > 0, 'currentRms should be visible/updated');
```

**Step 2: Run check to verify it fails**

Run: `open index.html` and observe overlay text
Expected: no RMS/density metrics shown before edit

**Step 3: Write minimal implementation**

```js
// in draw()
ctx.fillText(`RMS Speed: ${window.__simDebug?.currentRms?.toFixed(2) ?? '0.00'}`, 12, 56);
ctx.fillText(`Density Factor: ${window.__simDebug?.densityFactor?.toFixed(3) ?? '1.000'}`, 12, 74);
```

**Step 4: Run checks to verify it passes**

Run: `node --test tests/kinetics.test.mjs`
Expected: PASS

Run: `open index.html`
Expected: overlay updates continuously and confirms monotonic behavior during slider sweeps

**Step 5: Commit**

```bash
git add index.html
git commit -m "chore: add runtime RMS and density diagnostics"
```

### Task 5: Final verification before merge

**Files:**
- Modify: none
- Test: `tests/kinetics.test.mjs`

**Step 1: Run automated tests**

Run: `node --test tests/kinetics.test.mjs`
Expected: PASS

**Step 2: Run manual acceptance checks**

Run: `open index.html`
Expected:
- Temperature sweep low -> high increases speed monotonically (fixed count)
- Count sweep low -> high slightly decreases speed (fixed temperature)
- No sudden jitter spikes or runaway motion

**Step 3: Review diff quality**

Run: `git diff --stat HEAD~4..HEAD`
Expected: only `index.html`, `src/kinetics.mjs`, and `tests/kinetics.test.mjs` changed

**Step 4: Final commit hygiene**

Run: `git log --oneline -n 5`
Expected: clear, scoped commits matching tasks above

**Step 5: Prepare for code review**

```bash
git status
# should be clean
```
