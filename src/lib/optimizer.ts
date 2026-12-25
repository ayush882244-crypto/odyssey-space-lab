import {
  G0,
  ComfortTier,
  computeComfortScore,
  evaluateHabitat,
  omegaToRpm,
  rpmToOmega,
  radiusForTargetG,
} from "./physics";

export interface OptimizationWeights {
  gravity: number; // Weight for matching target g (0..1)
  gradient: number; // Weight for minimizing head-to-foot Δg/g (0..1)
  coriolis: number; // Weight for minimizing Coriolis ratio & spin rate (0..1)
  compactness: number; // Weight for keeping radius buildable / compact (0..1)
}

export interface OptimizationConfig {
  targetG: number;
  personHeight: number;
  walkingSpeed: number;
  headTurnRate: number;
  maxRadius: number; // Search upper bound (m)
  minRadius: number; // Search lower bound (m)
  minRpm: number;
  maxRpm: number;
  weights: OptimizationWeights;
}

export interface OptimizationCandidate {
  radius: number;
  rpm: number;
  omega: number;
  floorG: number;
  gravityError: number;
  gradientPercent: number;
  coriolisRatio: number;
  rimSpeed: number;
  dropDeflectionM: number;
  comfortScore: number;
  overallTier: ComfortTier;
  objective: number;
}

export interface IsoGPoint {
  rpm: number;
  omega: number;
  radius: number;
  circumferenceKm: number;
  gradientPercent: number;
  coriolisRatio: number;
  rimSpeed: number;
  dropDeflectionCm: number;
  vestibularDegS2: number;
  comfortScore: number;
}

export interface OptimizationResult {
  optimal: OptimizationCandidate;
  exactIsoGOptimal: OptimizationCandidate;
  paretoFront: OptimizationCandidate[];
  isoGCurve: IsoGPoint[];
}

export const DEFAULT_WEIGHTS: OptimizationWeights = {
  gravity: 0.35,
  gradient: 0.25,
  coriolis: 0.25,
  compactness: 0.15,
};

function evaluateObjective(
  radius: number,
  rpm: number,
  cfg: OptimizationConfig
): OptimizationCandidate {
  const omega = rpmToOmega(rpm);
  const floorG = (omega * omega * radius) / G0;
  const gravityError = Math.abs(floorG - cfg.targetG);
  const gradientPercent = (cfg.personHeight / radius) * 100;
  const rimSpeed = omega * radius;
  const coriolisRatio = (2 * cfg.walkingSpeed) / Math.max(0.01, rimSpeed);
  const dropDeflectionM =
    ((2 * Math.SQRT2) / 3) * 1.8 * Math.sqrt(1.8 / radius);

  const wSum =
    cfg.weights.gravity +
    cfg.weights.gradient +
    cfg.weights.coriolis +
    cfg.weights.compactness || 1;
  const wg = cfg.weights.gravity / wSum;
  const wgrad = cfg.weights.gradient / wSum;
  const wcor = cfg.weights.coriolis / wSum;
  const wr = cfg.weights.compactness / wSum;

  // Normalized penalty terms (all scaled to ~[0, 1] across typical feasible space)
  const jG = Math.min(2.5, gravityError / 0.25); // 0.25 g error -> 1.0
  const jGrad = Math.min(2.5, gradientPercent / 10.0); // 10% gradient -> 1.0
  // Combined Coriolis ratio + vestibular spin penalty (ref 3 RPM)
  const jCor = Math.min(2.5, 0.55 * (coriolisRatio / 0.25) + 0.45 * (rpm / 3.0));
  // Smooth log-scale radius cost capturing construction/mass penalty
  const jR = Math.min(
    2.5,
    Math.log10(Math.max(5, radius) / 5) / Math.log10(Math.max(10, cfg.maxRadius) / 5)
  );

  // Add quadratic barrier so gravity accuracy remains strong when weight > 0
  const objective =
    wg * (jG * 1.8 + jG * jG * 2.2) +
    wgrad * jGrad +
    wcor * jCor +
    wr * jR;

  const full = evaluateHabitat({
    radius,
    rpm,
    personHeight: cfg.personHeight,
    walkingSpeed: cfg.walkingSpeed,
    headTurnRate: cfg.headTurnRate,
    dropHeight: 1.8,
  });

  return {
    radius,
    rpm,
    omega,
    floorG,
    gravityError,
    gradientPercent,
    coriolisRatio,
    rimSpeed,
    dropDeflectionM,
    comfortScore: computeComfortScore({
      floorG,
      rpm,
      gravityGradientPercent: gradientPercent,
      tangentialSpeed: rimSpeed,
      walkingCoriolisRatio: coriolisRatio,
      crossCoupledRadS2: omega * cfg.headTurnRate,
    }),
    overallTier: full.overallTier,
    objective,
  };
}

/** Generate exact iso-g curve across spin rates (0.7 to 8.0 RPM) */
export function buildIsoGCurve(
  targetG: number,
  personHeight: number,
  walkingSpeed: number,
  headTurnRate: number,
  numPoints = 64
): IsoGPoint[] {
  const pts: IsoGPoint[] = [];
  const minRpm = 0.7;
  const maxRpm = 7.5;
  for (let i = 0; i < numPoints; i++) {
    const t = i / (numPoints - 1);
    const rpm = minRpm + t * (maxRpm - minRpm);
    const omega = rpmToOmega(rpm);
    const radius = radiusForTargetG(targetG, rpm);
    const rimSpeed = omega * radius;
    const gradientPercent = (personHeight / radius) * 100;
    const coriolisRatio = (2 * walkingSpeed) / Math.max(0.01, rimSpeed);
    const dropDeflectionCm =
      ((2 * Math.SQRT2) / 3) * 1.8 * Math.sqrt(1.8 / radius) * 100;
    const vestibularDegS2 = omega * headTurnRate * (180 / Math.PI);

    pts.push({
      rpm,
      omega,
      radius,
      circumferenceKm: (2 * Math.PI * radius) / 1000,
      gradientPercent,
      coriolisRatio,
      rimSpeed,
      dropDeflectionCm,
      vestibularDegS2,
      comfortScore: computeComfortScore({
        floorG: targetG,
        rpm,
        gravityGradientPercent: gradientPercent,
        tangentialSpeed: rimSpeed,
        walkingCoriolisRatio: coriolisRatio,
        crossCoupledRadS2: omega * headTurnRate,
      }),
    });
  }
  return pts;
}

/**
 * Computes:
 * 1) Global optimal (R*, ω*) over the 2D bounded domain (log-grid + local refinement)
 * 2) Exact constrained iso-g optimal (g = targetG exactly)
 * 3) Non-dominated Pareto frontier minimizing (gradientPercent, coriolisRatio, radius) on targetG ± 3%
 */
export function runOptimization(cfg: OptimizationConfig): OptimizationResult {
  const rSteps = 44;
  const wSteps = 40;
  const logMinR = Math.log(cfg.minRadius);
  const logMaxR = Math.log(cfg.maxRadius);

  let best: OptimizationCandidate | null = null;

  // 2D search over (R, RPM)
  for (let i = 0; i < rSteps; i++) {
    const r = Math.exp(logMinR + (i / (rSteps - 1)) * (logMaxR - logMinR));
    for (let j = 0; j < wSteps; j++) {
      const rpm = cfg.minRpm + (j / (wSteps - 1)) * (cfg.maxRpm - cfg.minRpm);
      const cand = evaluateObjective(r, rpm, cfg);
      if (!best || cand.objective < best.objective) {
        best = cand;
      }
    }
  }

  // Local coordinate refinement around best grid candidate
  let curR = best!.radius;
  let curRpm = best!.rpm;
  let stepR = 0.08; // fractional step
  let stepRpm = 0.15;
  for (let iter = 0; iter < 18; iter++) {
    let improved = false;
    const trials: Array<[number, number]> = [
      [curR * (1 + stepR), curRpm],
      [curR * (1 - stepR), curRpm],
      [curR, curRpm + stepRpm],
      [curR, curRpm - stepRpm],
      [curR * (1 + stepR), curRpm - stepRpm * 0.5],
      [curR * (1 - stepR), curRpm + stepRpm * 0.5],
    ];
    for (const [nr, nw] of trials) {
      if (nr < cfg.minRadius || nr > cfg.maxRadius) continue;
      if (nw < cfg.minRpm || nw > cfg.maxRpm) continue;
      const cand = evaluateObjective(nr, nw, cfg);
      if (cand.objective < best!.objective) {
        best = cand;
        curR = nr;
        curRpm = nw;
        improved = true;
      }
    }
    if (!improved) {
      stepR *= 0.55;
      stepRpm *= 0.55;
    }
  }

  // Exact constrained iso-g optimization along g = targetG
  let bestIso: OptimizationCandidate | null = null;
  const paretoCandidates: OptimizationCandidate[] = [];
  const isoSamples = 90;
  for (let i = 0; i < isoSamples; i++) {
    const rpm = cfg.minRpm + (i / (isoSamples - 1)) * (cfg.maxRpm - cfg.minRpm);
    const rExact = radiusForTargetG(cfg.targetG, rpm);
    if (rExact >= cfg.minRadius && rExact <= cfg.maxRadius) {
      const cand = evaluateObjective(rExact, rpm, cfg);
      paretoCandidates.push(cand);
      if (!bestIso || cand.objective < bestIso.objective) {
        bestIso = cand;
      }
    }
  }

  // Ensure Pareto front is populated even if targetG falls near bounds
  if (paretoCandidates.length === 0) {
    const clampedR = Math.min(cfg.maxRadius, Math.max(cfg.minRadius, best!.radius));
    const fallback = evaluateObjective(clampedR, best!.rpm, cfg);
    paretoCandidates.push(fallback);
    bestIso = fallback;
  }

  // Sort along radius ascending (which sweeps high-gradient/high-coriolis -> low-gradient/low-coriolis)
  const paretoFront = paretoCandidates.sort((a, b) => a.radius - b.radius);

  const isoGCurve = buildIsoGCurve(
    cfg.targetG,
    cfg.personHeight,
    cfg.walkingSpeed,
    cfg.headTurnRate
  );

  return {
    optimal: best!,
    exactIsoGOptimal: bestIso!,
    paretoFront,
    isoGCurve,
  };
}
