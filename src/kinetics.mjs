export function computeDensityFactor({ count, area, coeff = 0.12, min = 0.88, max = 1 }) {
  const safeArea = Math.max(1, area);
  const density = Math.max(0, count / safeArea);
  const normalizedDensity = density * 1000;
  const factor = 1 - coeff * normalizedDensity;
  return Math.min(max, Math.max(min, factor));
}

export function computeTargetRms({ temperature, densityFactor, baseSpeed = 1.1 }) {
  const safeTemperature = Math.max(0.01, temperature);
  return baseSpeed * Math.sqrt(safeTemperature) * densityFactor;
}

export function computeThermostatScale({
  currentRms,
  targetRms,
  alpha = 0.18,
  minScale = 0.98,
  maxScale = 1.02
}) {
  if (currentRms <= 1e-6) {
    return 1;
  }

  const rawScale = 1 + alpha * (targetRms / currentRms - 1);
  return Math.min(maxScale, Math.max(minScale, rawScale));
}

export function computeRmsSpeed(molecules) {
  if (!molecules.length) {
    return 0;
  }

  let sumSquares = 0;
  for (const molecule of molecules) {
    sumSquares += molecule.vx * molecule.vx + molecule.vy * molecule.vy;
  }

  return Math.sqrt(sumSquares / molecules.length);
}

export function clampVelocity({ vx, vy, maxSpeed = 3.2 }) {
  const magnitude = Math.hypot(vx, vy);
  if (magnitude === 0 || magnitude <= maxSpeed) {
    return { vx, vy };
  }

  const scale = maxSpeed / magnitude;
  return {
    vx: vx * scale,
    vy: vy * scale
  };
}
