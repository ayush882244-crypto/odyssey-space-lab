import { G0, rpmToOmega } from "./physics";

export type ExperimentKind =
  | "drop"
  | "vertical-toss"
  | "pro-throw"
  | "anti-throw"
  | "custom";

export interface ExperimentConfig {
  kind: ExperimentKind;
  releaseHeight: number; // height above floor (m)
  launchSpeed: number; // m/s (for throw/toss)
  launchAngleDeg: number; // relative to local vertical upward (0 = straight up, +90 = pro-spin, -90 = anti-spin)
}

export interface TrajectoryPoint {
  t: number; // time (s)
  // Rotating frame coordinates (origin at hub, floor at radius R, initial release at (0, -(R - h)))
  rx: number; // m (+x is pro-spin tangent direction at release)
  ry: number; // m (+y is toward hub / upward from floor at release)
  rvx: number; // m/s
  rvy: number; // m/s
  // Exact inertial frame coordinates (aligned with rotating frame at t = 0)
  ix: number;
  iy: number;
  ivx: number;
  ivy: number;
  // Exact analytical solution transformed into rotating frame (for RK4 verification)
  exactRx: number;
  exactRy: number;
  // Instantaneous apparent accelerations in rotating frame
  acx: number; // centrifugal x
  acy: number; // centrifugal y
  corX: number; // Coriolis x
  corY: number; // Coriolis y
  // Local deck coordinates relative to release floor point (0, -R)
  heightAboveFloor: number; // m
  arcOffset: number; // m (+ pro-spin, - anti-spin along rim)
  errorM: number; // ||RK4 - exact|| (m)
}

export interface SimulationResult {
  points: TrajectoryPoint[];
  impactTime: number; // s
  hitFloor: boolean;
  arcDeflection: number; // m (+ pro-spin, - anti-spin)
  analyticalDeflection: number; // m (first-order drop formula)
  maxHeight: number; // m above floor
  maxCoriolisAccel: number; // m/s^2
  maxCoriolisG: number; // g0
  maxRk4Error: number; // m
  omega: number; // rad/s (habitat spins CCW: +theta is +x at bottom (0,-R))
  radius: number; // m
  initialSpeedInertial: number; // m/s
  releaseAngleRad: number;
}

interface State4 {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/**
 * Equations of motion in the rotating frame (CCW spin, omega = +ω ẑ):
 *   a_rot = ω² r - 2 ω × v_rot
 * Since ω × v = (-ω vy, ω vx):
 *   ẍ = ω² x + 2 ω vy
 *   ÿ = ω² y - 2 ω vx
 */
function derivatives(s: State4, omega: number): State4 {
  const w2 = omega * omega;
  const twoW = 2 * omega;
  return {
    x: s.vx,
    y: s.vy,
    vx: w2 * s.x + twoW * s.vy,
    vy: w2 * s.y - twoW * s.vx,
  };
}

function rk4Step(s: State4, dt: number, omega: number): State4 {
  const k1 = derivatives(s, omega);
  const s2: State4 = {
    x: s.x + 0.5 * dt * k1.x,
    y: s.y + 0.5 * dt * k1.y,
    vx: s.vx + 0.5 * dt * k1.vx,
    vy: s.vy + 0.5 * dt * k1.vy,
  };
  const k2 = derivatives(s2, omega);
  const s3: State4 = {
    x: s.x + 0.5 * dt * k2.x,
    y: s.y + 0.5 * dt * k2.y,
    vx: s.vx + 0.5 * dt * k2.vx,
    vy: s.vy + 0.5 * dt * k2.vy,
  };
  const k3 = derivatives(s3, omega);
  const s4: State4 = {
    x: s.x + dt * k3.x,
    y: s.y + dt * k3.y,
    vx: s.vx + dt * k3.vx,
    vy: s.vy + dt * k3.vy,
  };
  const k4 = derivatives(s4, omega);

  return {
    x: s.x + (dt / 6) * (k1.x + 2 * k2.x + 2 * k3.x + k4.x),
    y: s.y + (dt / 6) * (k1.y + 2 * k2.y + 2 * k3.y + k4.y),
    vx: s.vx + (dt / 6) * (k1.vx + 2 * k2.vx + 2 * k3.vx + k4.vx),
    vy: s.vy + (dt / 6) * (k1.vy + 2 * k2.vy + 2 * k3.vy + k4.vy),
  };
}

export function getExperimentDefaults(
  kind: ExperimentKind,
  dropHeight = 1.8
): ExperimentConfig {
  switch (kind) {
    case "drop":
      return { kind, releaseHeight: dropHeight, launchSpeed: 0, launchAngleDeg: 0 };
    case "vertical-toss":
      return { kind, releaseHeight: 1.2, launchSpeed: 5.5, launchAngleDeg: 0 };
    case "pro-throw":
      return { kind, releaseHeight: 1.5, launchSpeed: 8.0, launchAngleDeg: 55 };
    case "anti-throw":
      return { kind, releaseHeight: 1.5, launchSpeed: 8.0, launchAngleDeg: -55 };
    case "custom":
      return { kind, releaseHeight: 1.5, launchSpeed: 6.5, launchAngleDeg: 25 };
  }
}

export function simulateTrajectory(
  radius: number,
  rpm: number,
  config: ExperimentConfig,
  maxDuration = 20
): SimulationResult {
  const R = Math.max(2, radius);
  const omega = rpmToOmega(Math.max(0.05, rpm));
  const h = Math.max(0.1, Math.min(R - 0.5, config.releaseHeight));

  // Initial position at bottom of rotating cylinder: (0, -(R - h))
  // CCW rotation => floor point (0, -R) moves in +x (pro-spin) direction!
  const x0 = 0;
  const y0 = -(R - h);
  const angleRad = (config.launchAngleDeg * Math.PI) / 180;
  const rvx0 = config.launchSpeed * Math.sin(angleRad); // +x is pro-spin
  const rvy0 = config.launchSpeed * Math.cos(angleRad); // +y is upward toward hub

  // Inertial velocity at t = 0: v_inertial = v_rot + ω × r
  // ω × (x0, y0) = (-ω y0, ω x0) = (ω(R - h), 0)
  const ivx0 = rvx0 - omega * y0;
  const ivy0 = rvy0 + omega * x0;
  const initialSpeedInertial = Math.hypot(ivx0, ivy0);

  // Estimate simulation horizon dynamically from local g
  const localA = omega * omega * R;
  const estFlight =
    config.kind === "drop"
      ? Math.sqrt((2 * h) / Math.max(0.05, localA)) * 1.6 + 0.5
      : Math.max(3, (2 * Math.max(1, config.launchSpeed)) / Math.max(0.2, localA) * 1.8 + 1);
  const tLimit = Math.min(maxDuration, Math.max(1.5, estFlight));

  const substepsPerRecord = 8;
  const targetSamples = 260;
  const recordDt = tLimit / targetSamples;
  const dt = recordDt / substepsPerRecord;

  let state: State4 = { x: x0, y: y0, vx: rvx0, vy: rvy0 };
  let t = 0;
  const points: TrajectoryPoint[] = [];
  let maxHeight = h;
  let maxCoriolisAccel = 0;
  let maxRk4Error = 0;
  let hitFloor = false;
  let impactTime = tLimit;

  const pushSample = (curT: number, s: State4) => {
    const ix = x0 + ivx0 * curT;
    const iy = y0 + ivy0 * curT;
    // Transform inertial position into rotating frame rotated by +θ = +ωt
    const theta = omega * curT;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const exactRx = ix * cosT + iy * sinT;
    const exactRy = -ix * sinT + iy * cosT;

    const rMag = Math.hypot(s.x, s.y);
    const heightAboveFloor = Math.max(0, R - rMag);
    // Arc angle relative to initial floor point (0, -R) which is angle -π/2
    const relAngle = Math.atan2(s.x, -s.y); // 0 at bottom, + for +x (pro-spin)
    const arcOffset = relAngle * R;

    const w2 = omega * omega;
    const acx = w2 * s.x;
    const acy = w2 * s.y;
    const corX = 2 * omega * s.vy;
    const corY = -2 * omega * s.vx;
    const corMag = Math.hypot(corX, corY);
    const errorM = Math.hypot(s.x - exactRx, s.y - exactRy);

    if (heightAboveFloor > maxHeight) maxHeight = heightAboveFloor;
    if (corMag > maxCoriolisAccel) maxCoriolisAccel = corMag;
    if (errorM > maxRk4Error) maxRk4Error = errorM;

    points.push({
      t: curT,
      rx: s.x,
      ry: s.y,
      rvx: s.vx,
      rvy: s.vy,
      ix,
      iy,
      ivx: ivx0,
      ivy: ivy0,
      exactRx,
      exactRy,
      acx,
      acy,
      corX,
      corY,
      heightAboveFloor,
      arcOffset,
      errorM,
    });
  };

  pushSample(0, state);

  for (let i = 0; i < targetSamples; i++) {
    let prev = state;
    let prevT = t;
    let impacted = false;

    for (let j = 0; j < substepsPerRecord; j++) {
      prev = state;
      prevT = t;
      state = rk4Step(state, dt, omega);
      t += dt;

      const rNow = Math.hypot(state.x, state.y);
      if (t > 0.02 && rNow >= R) {
        // Linear interpolation to exact floor contact
        const rPrev = Math.hypot(prev.x, prev.y);
        const denom = Math.max(1e-12, rNow - rPrev);
        const frac = Math.max(0, Math.min(1, (R - rPrev) / denom));
        state = {
          x: prev.x + frac * (state.x - prev.x),
          y: prev.y + frac * (state.y - prev.y),
          vx: prev.vx + frac * (state.vx - prev.vx),
          vy: prev.vy + frac * (state.vy - prev.vy),
        };
        t = prevT + frac * dt;
        impacted = true;
        hitFloor = true;
        impactTime = t;
        break;
      }
    }

    pushSample(t, state);
    if (impacted) break;
  }

  const last = points[points.length - 1];
  // First-order drop formula (negative = anti-spin deflection when dropped)
  const analyticalDeflection =
    config.kind === "drop"
      ? -((2 * Math.SQRT2) / 3) * h * Math.sqrt(h / R)
      : -((2 * Math.SQRT2) / 3) * h * Math.sqrt(h / R);

  return {
    points,
    impactTime,
    hitFloor,
    arcDeflection: last.arcOffset,
    analyticalDeflection,
    maxHeight,
    maxCoriolisAccel,
    maxCoriolisG: maxCoriolisAccel / G0,
    maxRk4Error,
    omega,
    radius: R,
    initialSpeedInertial,
    releaseAngleRad: angleRad,
  };
}
