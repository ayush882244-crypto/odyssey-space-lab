import type { HabitatMetrics, HabitatPreset } from "./physics";
import type { TrajectoryPoint } from "./rk4";

export function fmt(val: number, digits = 2): string {
  if (!Number.isFinite(val)) return "—";
  return val.toFixed(digits);
}

export function downloadTextFile(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportTrajectoryCSV(points: TrajectoryPoint[], filename: string) {
  const header = [
    "t_s",
    "rot_x_m",
    "rot_y_m",
    "rot_vx_ms",
    "rot_vy_ms",
    "inert_x_m",
    "inert_y_m",
    "height_m",
    "arc_offset_m",
    "coriolis_ax_ms2",
    "coriolis_ay_ms2",
    "rk4_error_m",
  ].join(",");

  const rows = points.map((p) =>
    [
      p.t.toFixed(5),
      p.rx.toFixed(5),
      p.ry.toFixed(5),
      p.rvx.toFixed(5),
      p.rvy.toFixed(5),
      p.ix.toFixed(5),
      p.iy.toFixed(5),
      p.heightAboveFloor.toFixed(5),
      p.arcOffset.toFixed(5),
      p.corX.toFixed(5),
      p.corY.toFixed(5),
      p.errorM.toExponential(3),
    ].join(",")
  );

  downloadTextFile(filename, [header, ...rows].join("\n"), "text/csv;charset=utf-8;");
}

export function exportReportJSON(
  metrics: HabitatMetrics,
  presetsCompared: Array<{ preset: HabitatPreset; metrics: HabitatMetrics }>
) {
  const payload = {
    generatedAt: new Date().toISOString(),
    project: "ODYSSEY — Virtual Engineering Laboratory for Artificial Gravity",
    activeDesign: {
      radius_m: metrics.radius,
      spinRate_rpm: metrics.rpm,
      omega_rad_s: metrics.omega,
      period_s: metrics.period,
      tangentialSpeed_m_s: metrics.tangentialSpeed,
      floorGravity_g: metrics.floorG,
      headGravity_g: metrics.headG,
      gravityGradient_pct: metrics.gravityGradientPercent,
      walkingCoriolisRatio: metrics.walkingCoriolisRatio,
      walkingProG: metrics.walkingProG,
      walkingAntiG: metrics.walkingAntiG,
      dropDeflectionApprox_m: metrics.dropDeflectionApprox,
      crossCoupled_deg_s2: metrics.crossCoupledDegS2,
      comfortScore: metrics.comfortScore,
      overallTier: metrics.overallTier,
    },
    benchmarks: presetsCompared.map(({ preset, metrics: m }) => ({
      name: preset.name,
      year: preset.year,
      radius_m: m.radius,
      spinRate_rpm: m.rpm,
      floorGravity_g: Number(m.floorG.toFixed(3)),
      gradient_pct: Number(m.gravityGradientPercent.toFixed(2)),
      coriolisRatio_pct: Number((m.walkingCoriolisRatio * 100).toFixed(1)),
      comfortScore: m.comfortScore,
      overallTier: m.overallTier,
    })),
  };

  downloadTextFile(
    `odyssey-report-R${Math.round(metrics.radius)}-${metrics.rpm.toFixed(1)}rpm.json`,
    JSON.stringify(payload, null, 2),
    "application/json"
  );
}
