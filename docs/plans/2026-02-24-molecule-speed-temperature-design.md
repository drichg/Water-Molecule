# Molecule Speed vs Temperature Design

Date: 2026-02-24
Topic: polish simulation behavior and fix molecule speed across temperatures

## Context
The current single-file simulation (`index.html`) already supports molecule count and temperature controls. Speed behavior currently comes from a mix of pairwise forces, random thermal kick, and temperature-scaled drag. This can feel inconsistent across the slider range.

Goal: make speed behavior physically monotonic with temperature (higher temperature -> higher average speed), while adding a slight density effect (more molecules -> slightly lower speed at same temperature).

## Chosen Approach
Use a **kinetic thermostat** in the integration step.

- Keep pairwise interactions and drawing logic unchanged.
- Compute current RMS speed each frame.
- Compute a target RMS speed from temperature and density.
- Gently scale all velocities toward that target.

This approach was selected because it provides the strongest monotonic guarantee with minimal change to existing architecture.

## Architecture
- Preserve existing pairwise force model in `applyInteractions()`.
- Replace temperature-driven speed behavior in `integrate()` with thermostat control:
  - `currentRms = sqrt(mean(vx^2 + vy^2))`
  - `targetRms = baseSpeed * sqrt(temperature) * densityFactor`
  - `scale = 1 + alpha * (targetRms / currentRms - 1)`
  - clamp `scale` to safe bounds before applying to all molecule velocities.
- Keep wall collision/reflection behavior unchanged.

## Data Flow
Per-frame sequence:
1. `applyInteractions()` updates accelerations.
2. Integrate velocity from acceleration.
3. Compute current RMS speed.
4. Compute density factor from molecule count and canvas area.
5. Compute target RMS speed from temperature and density.
6. Apply gentle global thermostat scaling.
7. Integrate position and apply boundary collisions.

Inputs:
- `temperature`
- `molecules.length`
- `width`, `height`

Tunables:
- `baseSpeed` (visual baseline)
- `alpha` (convergence rate)
- density coefficient (small)

Expected behavior:
- At fixed count, increasing temperature monotonically increases average speed.
- At fixed temperature, increasing count slightly decreases average speed.

## Error Handling and Stability
- If `currentRms` is near zero, avoid division-by-zero and use safe fallback scaling.
- Clamp per-frame scaling (example range `0.98..1.02`) to avoid abrupt velocity jumps.
- Clamp maximum velocity magnitude to avoid numerical runaway.
- Recompute density each frame to stay robust under resize and count changes.
- Initialize newly added molecules with speeds near the current target range for smooth transitions.

## Testing Plan
Manual checks:
1. Hold molecule count fixed, sweep temperature low -> high, verify monotonic speed increase.
2. Hold temperature fixed, increase molecule count, verify slight speed decrease.
3. Resize and reset repeatedly, verify no stalls or blowups.

Instrumentation:
- Display current average/RMS speed in overlay text for quick validation.

Acceptance criteria:
- No obvious jitter spikes when temperature changes.
- High temperature is visibly faster than low temperature at the same count.
- Density effect is noticeable but subtle and does not dominate temperature.

## Out of Scope
- Major rework of pairwise force constants.
- New UI controls beyond existing sliders/buttons.
- Physically rigorous thermodynamic simulation.
