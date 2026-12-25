export const G0 = 9.80665; // Standard Earth gravity (m/s^2)
export const RPM_TO_RAD_S = (2 * Math.PI) / 60;
export const RAD_S_TO_RPM = 60 / (2 * Math.PI);

export type ComfortTier = "optimal" | "tolerable" | "caution" | "unsafe";

export interface HabitatParams {
  radius: number; // Floor radius R (m)
  rpm: number; // Spin rate N (RPM)
  personHeight: number; // Standing human height h (m)
  walkingSpeed: number; // Nominal walking speed v_w (m/s)
  headTurnRate: number; // Head yaw/pitch turn rate perpendicular to spin axis (rad/s)
  dropHeight: number; // Object drop release height above floor (m)
}

export interface CriterionEvaluation {
  id: string;
  label: string;
  value: number;
  unit: string;
  formatted: string;
  tier: ComfortTier;
  optimalLimit: string;
  tolerableLimit: string;
  note: string;
}

export interface HabitatMetrics {
  radius: number;
  rpm: number;
  omega: number; // rad/s
  period: number; // s
  circumference: number; // m
  tangentialSpeed: number; // m/s at floor
  centripetalAccel: number; // m/s^2 at floor
  floorG: number; // g0 units at floor
  headRadius: number; // m
  headAccel: number; // m/s^2
  headG: number; // g0 units
  gravityDiffG: number; // Δg in g0 units
  gravityGradientFraction: number; // h / R
  gravityGradientPercent: number; // 100 * h / R
  // Walking Coriolis & apparent weight
  walkingProG: number; // walking with spin
  walkingAntiG: number; // walking against spin
  walkingAsymmetryG: number; // g_pro - g_anti
  walkingCoriolisRatio: number; // 2*omega*v_w / a_c = 2*v_w / v_t
  walkingCoriolisAccel: number; // m/s^2
  // Radial/drop dynamics
  dropTimeApprox: number; // s (approx sqrt(2*h_d/a_c))
  dropDeflectionApprox: number; // m (first-order analytical)
  // Vestibular cross-coupled angular acceleration
  crossCoupledRadS2: number; // omega * headTurnRate (rad/s^2)
  crossCoupledDegS2: number; // deg/s^2
  // Overall assessment
  overallTier: ComfortTier;
  comfortScore: number; // 0-100 composite index
  criteria: CriterionEvaluation[];
}

export interface HabitatPreset {
  id: string;
  name: string;
  shortName: string;
  category: "optimal" | "historical" | "concept" | "planetary";
  radius: number;
  rpm: number;
  targetG: number;
  description: string;
  year: string;
}

export const DEFAULT_PARAMS: HabitatParams = {
  radius: 223.6,
  rpm: 2.0,
  personHeight: 1.8,
  walkingSpeed: 1.4,
  headTurnRate: 1.2,
  dropHeight: 1.8,
};

export const HABITAT_PRESETS: HabitatPreset[] = [
  {
    id: "odyssey-opt",
    name: "ODYSSEY 1g Optimal (2 RPM)",
    shortName: "ODYSSEY 1g",
    category: "optimal",
    radius: 223.6,
    rpm: 2.0,
    targetG: 1.0,
    description:
      "Classical minimum-radius full-Earth-gravity habitat inside the strict Hall (1999) ≤2 RPM comfort boundary.",
    year: "Reference",
  },
  {
    id: "stanford-torus",
    name: "Stanford Torus (1 RPM)",
    shortName: "Stanford Torus",
    category: "historical",
    radius: 895,
    rpm: 1.0,
    targetG: 1.0,
    description:
      "1975 NASA Ames summer study torus generating 1.0 g with negligible Coriolis effects and 0.2% head-to-foot gradient.",
    year: "1975",
  },
  {
    id: "mars-opt",
    name: "Artificial Mars (0.38g Optimal)",
    shortName: "Mars 0.38g",
    category: "planetary",
    radius: 85.0,
    rpm: 2.0,
    targetG: 0.38,
    description:
      "Compact Mars-analog wheel delivering 0.38 g at 2.0 RPM with only 2.1% gravity gradient and gentle vestibular load.",
    year: "Reference",
  },
  {
    id: "odyssey-compact",
    name: "Compact 1g Ring (3 RPM)",
    shortName: "Compact 1g",
    category: "concept",
    radius: 99.4,
    rpm: 3.0,
    targetG: 1.0,
    description:
      "Adaptable 1.0 g habitat trading moderate spin rate for less than half the diameter of a 2 RPM station.",
    year: "Reference",
  },
  {
    id: "von-braun",
    name: "Von Braun Wheel (1952)",
    shortName: "Von Braun",
    category: "historical",
    radius: 38.0,
    rpm: 3.0,
    targetG: 0.38,
    description:
      "Iconic 76 m diameter Collier's station concept producing ~0.38 g at the rim with noticeable but tolerable spin.",
    year: "1952",
  },
  {
    id: "nautilus-x",
    name: "Nautilus-X Centrifuge",
    shortName: "Nautilus-X",
    category: "concept",
    radius: 12.0,
    rpm: 6.0,
    targetG: 0.48,
    description:
      "Short-radius onboard crew centrifuge. Severe 15% gravity gradient and strong Coriolis deflection limit prolonged stays.",
    year: "2011",
  },
  {
    id: "discovery-2001",
    name: "Discovery Centrifuge (2001)",
    shortName: "Discovery",
    category: "historical",
    radius: 5.8,
    rpm: 5.0,
    targetG: 0.165,
    description:
      "Film-era lunar-gravity ring (~0.17 g). Extreme 31% head-to-foot gradient and 92% walking Coriolis ratio.",
    year: "1968",
  },
];

export function rpmToOmega(rpm: number): number {
  return rpm * RPM_TO_RAD_S;
}

export function omegaToRpm(omega: number): number {
  return omega * RAD_S_TO_RPM;
}

/** Exact radius needed for target g at given RPM */
export function radiusForTargetG(targetG: number, rpm: number): number {
  const omega = rpmToOmega(rpm);
  if (omega <= 0) return Infinity;
  return (targetG * G0) / (omega * omega);
}

/** Exact RPM needed for target g at given radius */
export function rpmForTargetG(targetG: number, radius: number): number {
  if (radius <= 0) return Infinity;
  const omega = Math.sqrt((targetG * G0) / radius);
  return omegaToRpm(omega);
}

const TIER_RANK: Record<ComfortTier, number> = {
  optimal: 0,
  tolerable: 1,
  caution: 2,
  unsafe: 3,
};

export function worstTier(tiers: ComfortTier[]): ComfortTier {
  return tiers.reduce<ComfortTier>(
    (acc, t) => (TIER_RANK[t] > TIER_RANK[acc] ? t : acc),
    "optimal"
  );
}

export function tierColor(tier: ComfortTier): string {
  switch (tier) {
    case "optimal":
      return "#10b981"; // emerald-500
    case "tolerable":
      return "#22d3ee"; // cyan-400
    case "caution":
      return "#f59e0b"; // amber-500
    case "unsafe":
      return "#f43f5e"; // rose-500
  }
}

export function tierLabel(tier: ComfortTier): string {
  switch (tier) {
    case "optimal":
      return "Optimal Comfort";
    case "tolerable":
      return "Adaptable / Tolerable";
    case "caution":
      return "Marginal / High Stress";
    case "unsafe":
      return "Outside Safe Envelope";
  }
}

function classifyGravity(g: number): ComfortTier {
  if (g >= 0.3 && g <= 1.05) return "optimal";
  if (g >= 0.16 && g <= 1.25) return "tolerable";
  if (g >= 0.1 && g <= 1.5) return "caution";
  return "unsafe";
}

function classifySpinRate(rpm: number): ComfortTier {
  if (rpm <= 2.0) return "optimal";
  if (rpm <= 4.0) return "tolerable";
  if (rpm <= 6.0) return "caution";
  return "unsafe";
}

function classifyGradient(pct: number): ComfortTier {
  if (pct <= 6.0) return "optimal";
  if (pct <= 15.0) return "tolerable";
  if (pct <= 25.0) return "caution";
  return "unsafe";
}

function classifyRimSpeed(vt: number): ComfortTier {
  if (vt >= 10.0) return "optimal";
  if (vt >= 6.0) return "tolerable";
  if (vt >= 3.5) return "caution";
  return "unsafe";
}

function classifyCoriolisRatio(ratio: number): ComfortTier {
  if (ratio <= 0.15) return "optimal";
  if (ratio <= 0.35) return "tolerable";
  if (ratio <= 0.6) return "caution";
  return "unsafe";
}

function classifyVestibular(degS2: number): ComfortTier {
  // omega_cc = omega * head_turn_rate; ~14 deg/s^2 at 2 RPM & 1.2 rad/s
  if (degS2 <= 15.0) return "optimal";
  if (degS2 <= 30.0) return "tolerable";
  if (degS2 <= 45.0) return "caution";
  return "unsafe";
}

/** Smooth 0..100 score weighting Hall (1999) + NASA-STD-3001 comfort factors */
export function computeComfortScore(metrics: {
  floorG: number;
  rpm: number;
  gravityGradientPercent: number;
  tangentialSpeed: number;
  walkingCoriolisRatio: number;
  crossCoupledRadS2: number;
}): number {
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

  // Gravity score peaks on [0.35, 1.0], gentle rolloff outside
  let sG = 1;
  if (metrics.floorG < 0.35) {
    sG = clamp01((metrics.floorG - 0.05) / 0.3);
  } else if (metrics.floorG > 1.05) {
    sG = clamp01(1 - (metrics.floorG - 1.05) / 0.65);
  }

  // Spin rate score (ideal <= 2 RPM)
  const sRpm =
    metrics.rpm <= 2.0 ? 1 : clamp01(1 - (metrics.rpm - 2.0) / 6.0);

  // Gravity gradient score (ideal <= 2%, strong <= 6%, drops toward 30%)
  const sGrad =
    metrics.gravityGradientPercent <= 2.0
      ? 1
      : clamp01(1 - (metrics.gravityGradientPercent - 2.0) / 28.0);

  // Tangential speed score (ideal >= 10 m/s)
  const sVt =
    metrics.tangentialSpeed >= 10.0
      ? 1
      : clamp01((metrics.tangentialSpeed - 1.5) / 8.5);

  // Coriolis ratio score (ideal <= 0.1)
  const sCor =
    metrics.walkingCoriolisRatio <= 0.1
      ? 1
      : clamp01(1 - (metrics.walkingCoriolisRatio - 0.1) / 0.85);

  const raw = 0.25 * sG + 0.25 * sRpm + 0.2 * sGrad + 0.12 * sVt + 0.18 * sCor;
  return Math.round(raw * 100);
}

export function evaluateHabitat(params: HabitatParams): HabitatMetrics {
  const radius = Math.max(1, params.radius);
  const rpm = Math.max(0.05, params.rpm);
  const personHeight = Math.max(0.5, Math.min(2.5, params.personHeight));
  const walkingSpeed = Math.max(0.2, Math.min(5, params.walkingSpeed));
  const headTurnRate = Math.max(0.1, Math.min(4, params.headTurnRate));
  const dropHeight = Math.max(0.2, Math.min(Math.max(0.5, radius - 0.5), params.dropHeight));

  const omega = rpmToOmega(rpm);
  const period = (2 * Math.PI) / omega;
  const circumference = 2 * Math.PI * radius;
  const tangentialSpeed = omega * radius;
  const centripetalAccel = omega * omega * radius;
  const floorG = centripetalAccel / G0;

  const headRadius = Math.max(0.1, radius - personHeight);
  const headAccel = omega * omega * headRadius;
  const headG = headAccel / G0;
  const gravityDiffG = floorG - headG;
  const gravityGradientFraction = personHeight / radius;
  const gravityGradientPercent = gravityGradientFraction * 100;

  // Apparent gravity when walking along the circumference
  const vPro = tangentialSpeed + walkingSpeed;
  const vAnti = Math.max(0, tangentialSpeed - walkingSpeed);
  const walkingProG = (vPro * vPro) / (radius * G0);
  const walkingAntiG = (vAnti * vAnti) / (radius * G0);
  const walkingAsymmetryG = walkingProG - walkingAntiG;
  const walkingCoriolisAccel = 2 * omega * walkingSpeed;
  const walkingCoriolisRatio =
    centripetalAccel > 0 ? walkingCoriolisAccel / centripetalAccel : Infinity;

  // First-order drop approximation in rotating frame
  const dropTimeApprox = Math.sqrt((2 * dropHeight) / Math.max(1e-6, centripetalAccel));
  const dropDeflectionApprox =
    (2 * Math.SQRT2 / 3) * dropHeight * Math.sqrt(dropHeight / radius);

  // Vestibular cross-coupled angular acceleration magnitude
  const crossCoupledRadS2 = omega * headTurnRate;
  const crossCoupledDegS2 = crossCoupledRadS2 * (180 / Math.PI);

  const gTier = classifyGravity(floorG);
  const rpmTier = classifySpinRate(rpm);
  const gradTier = classifyGradient(gravityGradientPercent);
  const vtTier = classifyRimSpeed(tangentialSpeed);
  const corTier = classifyCoriolisRatio(walkingCoriolisRatio);
  const vestTier = classifyVestibular(crossCoupledDegS2);

  const criteria: CriterionEvaluation[] = [
    {
      id: "gravity",
      label: "Artificial Gravity (Floor)",
      value: floorG,
      unit: "g",
      formatted: `${floorG.toFixed(3)} g`,
      tier: gTier,
      optimalLimit: "0.30 – 1.05 g",
      tolerableLimit: "0.16 – 1.25 g",
      note: `${centripetalAccel.toFixed(2)} m/s² centripetal acceleration`,
    },
    {
      id: "spin",
      label: "Angular Velocity (Spin Rate)",
      value: rpm,
      unit: "RPM",
      formatted: `${rpm.toFixed(2)} RPM`,
      tier: rpmTier,
      optimalLimit: "≤ 2.0 RPM",
      tolerableLimit: "≤ 4.0 RPM",
      note: `${omega.toFixed(3)} rad/s · ${period.toFixed(1)} s period`,
    },
    {
      id: "gradient",
      label: "Head-to-Foot Gravity Gradient",
      value: gravityGradientPercent,
      unit: "%",
      formatted: `${gravityGradientPercent.toFixed(2)}%`,
      tier: gradTier,
      optimalLimit: "≤ 6.0%",
      tolerableLimit: "≤ 15.0%",
      note: `Δg = ${gravityDiffG.toFixed(4)} g across ${personHeight.toFixed(2)} m`,
    },
    {
      id: "coriolis",
      label: "Walking Coriolis Ratio (2ωv / aᶜ)",
      value: walkingCoriolisRatio,
      unit: "",
      formatted: `${(walkingCoriolisRatio * 100).toFixed(1)}%`,
      tier: corTier,
      optimalLimit: "≤ 15%",
      tolerableLimit: "≤ 35%",
      note: `Pro/anti-spin Δg = ${walkingAsymmetryG.toFixed(3)} g at ${walkingSpeed.toFixed(1)} m/s`,
    },
    {
      id: "rimSpeed",
      label: "Tangential Rim Velocity",
      value: tangentialSpeed,
      unit: "m/s",
      formatted: `${tangentialSpeed.toFixed(1)} m/s`,
      tier: vtTier,
      optimalLimit: "≥ 10.0 m/s",
      tolerableLimit: "≥ 6.0 m/s",
      note: `${(tangentialSpeed * 3.6).toFixed(1)} km/h floor rim speed`,
    },
    {
      id: "vestibular",
      label: "Vestibular Cross-Coupling",
      value: crossCoupledDegS2,
      unit: "°/s²",
      formatted: `${crossCoupledDegS2.toFixed(1)} °/s²`,
      tier: vestTier,
      optimalLimit: "≤ 15 °/s²",
      tolerableLimit: "≤ 30 °/s²",
      note: `For ${headTurnRate.toFixed(1)} rad/s head turn (ω × θ̇)`,
    },
  ];

  const overallTier = worstTier([gTier, rpmTier, gradTier, vtTier, corTier]);
  const comfortScore = computeComfortScore({
    floorG,
    rpm,
    gravityGradientPercent,
    tangentialSpeed,
    walkingCoriolisRatio,
    crossCoupledRadS2,
  });

  return {
    radius,
    rpm,
    omega,
    period,
    circumference,
    tangentialSpeed,
    centripetalAccel,
    floorG,
    headRadius,
    headAccel,
    headG,
    gravityDiffG,
    gravityGradientFraction,
    gravityGradientPercent,
    walkingProG,
    walkingAntiG,
    walkingAsymmetryG,
    walkingCoriolisRatio,
    walkingCoriolisAccel,
    dropTimeApprox,
    dropDeflectionApprox,
    crossCoupledRadS2,
    crossCoupledDegS2,
    overallTier,
    comfortScore,
    criteria,
  };
}
