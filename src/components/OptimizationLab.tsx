"use client";

import React, { useMemo, useState } from "react";
import { Crosshair, Sparkles, Target } from "lucide-react";
import {
  HABITAT_PRESETS,
  radiusForTargetG,
  rpmToOmega,
  tierColor,
  type HabitatMetrics,
  type HabitatParams,
} from "@/lib/physics";
import {
  DEFAULT_WEIGHTS,
  runOptimization,
  type OptimizationWeights,
} from "@/lib/optimizer";
import { LabSlider, SectionHeader, StatusBadge } from "./MetricPrimitives";

interface Props {
  params: HabitatParams;
  metrics: HabitatMetrics;
  onUpdateDesign: (radius: number, rpm: number) => void;
}

const LOG_R_MIN = Math.log10(5);
const LOG_R_MAX = Math.log10(1000);
const RPM_MIN = 0.5;
const RPM_MAX = 8.0;

export default function OptimizationLab({
  params,
  metrics,
  onUpdateDesign,
}: Props) {
  const [targetG, setTargetG] = useState(1.0);
  const [weights, setWeights] = useState<OptimizationWeights>(DEFAULT_WEIGHTS);

  const opt = useMemo(
    () =>
      runOptimization({
        targetG,
        personHeight: params.personHeight,
        walkingSpeed: params.walkingSpeed,
        headTurnRate: params.headTurnRate,
        minRadius: 5,
        maxRadius: 1000,
        minRpm: 0.6,
        maxRpm: 8.0,
        weights,
      }),
    [targetG, params.personHeight, params.walkingSpeed, params.headTurnRate, weights]
  );

  // SVG Design Map dimensions (Radius log-axis vs Spin Rate linear-axis)
  const mapW = 640;
  const mapH = 400;
  const pad = { top: 24, right: 24, bottom: 48, left: 60 };
  const plotW = mapW - pad.left - pad.right;
  const plotH = mapH - pad.top - pad.bottom;

  const rToX = (r: number) => {
    const clamped = Math.max(5, Math.min(1000, r));
    return pad.left + ((Math.log10(clamped) - LOG_R_MIN) / (LOG_R_MAX - LOG_R_MIN)) * plotW;
  };
  const xToR = (x: number) => {
    const frac = Math.max(0, Math.min(1, (x - pad.left) / plotW));
    return Math.pow(10, LOG_R_MIN + frac * (LOG_R_MAX - LOG_R_MIN));
  };
  const rpmToY = (rpm: number) => {
    const clamped = Math.max(RPM_MIN, Math.min(RPM_MAX, rpm));
    return pad.top + (1 - (clamped - RPM_MIN) / (RPM_MAX - RPM_MIN)) * plotH;
  };
  const yToRpm = (y: number) => {
    const frac = Math.max(0, Math.min(1, (y - pad.top) / plotH));
    return RPM_MAX - frac * (RPM_MAX - RPM_MIN);
  };

  // Build iso-g curve path helper
  const buildIsoGPath = (g: number) => {
    const segs: string[] = [];
    for (let i = 0; i <= 80; i++) {
      const rpm = RPM_MIN + (i / 80) * (RPM_MAX - RPM_MIN);
      const r = radiusForTargetG(g, rpm);
      if (r < 5 || r > 1000) continue;
      const x = rToX(r);
      const y = rpmToY(rpm);
      segs.push(`${segs.length === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return segs.join(" ");
  };

  // Build optimal comfort envelope polygon:
  // R >= 30m (grad <= 6%), rpm <= 2.0, g in [0.3, 1.05], v_t >= 10 m/s
  const buildOptimalZonePath = () => {
    const pts: Array<[number, number]> = [];
    // Bottom boundary: g = 0.30 from R=30 up to R=1000
    for (let i = 0; i <= 30; i++) {
      const r = 30 * Math.pow(1000 / 30, i / 30);
      const w = Math.sqrt((0.3 * 9.80665) / r);
      const rpm = Math.max(RPM_MIN, Math.min(2.0, (w * 60) / (2 * Math.PI)));
      pts.push([rToX(r), rpmToY(rpm)]);
    }
    // Top boundary: min(2.0 RPM, g = 1.05) from R=1000 back to R=30
    for (let i = 30; i >= 0; i--) {
      const r = 30 * Math.pow(1000 / 30, i / 30);
      const w = Math.sqrt((1.05 * 9.80665) / r);
      const rpmG = (w * 60) / (2 * Math.PI);
      const rpm = Math.max(RPM_MIN, Math.min(2.0, rpmG));
      pts.push([rToX(r), rpmToY(rpm)]);
    }
    return (
      pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ") + " Z"
    );
  };

  // Build tolerable comfort zone polygon: R >= 12m, rpm <= 4.0, g in [0.16, 1.25]
  const buildTolerableZonePath = () => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 36; i++) {
      const r = 12 * Math.pow(1000 / 12, i / 36);
      const w = Math.sqrt((0.16 * 9.80665) / r);
      const rpm = Math.max(RPM_MIN, Math.min(4.0, (w * 60) / (2 * Math.PI)));
      pts.push([rToX(r), rpmToY(rpm)]);
    }
    for (let i = 36; i >= 0; i--) {
      const r = 12 * Math.pow(1000 / 12, i / 36);
      const w = Math.sqrt((1.25 * 9.80665) / r);
      const rpm = Math.max(RPM_MIN, Math.min(4.0, (w * 60) / (2 * Math.PI)));
      pts.push([rToX(r), rpmToY(rpm)]);
    }
    return (
      pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ") + " Z"
    );
  };

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * mapW;
    const sy = ((e.clientY - rect.top) / rect.height) * mapH;
    if (sx < pad.left || sx > mapW - pad.right || sy < pad.top || sy > mapH - pad.bottom) return;
    const newR = Math.round(xToR(sx) * 10) / 10;
    const newRpm = Math.round(yToRpm(sy) * 100) / 100;
    onUpdateDesign(newR, newRpm);
  };

  // Pareto Front SVG (Gradient % vs Coriolis Ratio % along exact targetG!)
  const pW = 500;
  const pH = 260;
  const pPad = { top: 20, right: 20, bottom: 42, left: 52 };
  const pPlotW = pW - pPad.left - pPad.right;
  const pPlotH = pH - pPad.top - pPad.bottom;

  const maxGradP = Math.max(
    18,
    Math.min(40, ...opt.paretoFront.map((d) => d.gradientPercent))
  );
  const maxCorP = Math.max(
    25,
    Math.min(90, Math.max(...opt.paretoFront.map((d) => d.coriolisRatio * 100), metrics.walkingCoriolisRatio * 100) * 1.1)
  );
  const gradScaleMax = Math.max(
    20,
    Math.min(40, Math.max(...opt.paretoFront.map((d) => d.gradientPercent), metrics.gravityGradientPercent) * 1.12)
  );
  void maxGradP;

  const gToPX = (gradPct: number) =>
    pPad.left + (Math.min(gradScaleMax, gradPct) / gradScaleMax) * pPlotW;
  const cToPY = (corPct: number) =>
    pPad.top + (1 - Math.min(maxCorP, corPct) / maxCorP) * pPlotH;

  // Iso-g Scaling chart (vs Spin Rate RPM)
  const sW = 500;
  const sH = 260;
  const sPad = { top: 20, right: 20, bottom: 42, left: 52 };
  const sPlotW = sW - sPad.left - sPad.right;
  const sPlotH = sH - sPad.top - sPad.bottom;
  const rpmToSX = (rpm: number) => sPad.left + ((rpm - 0.7) / (7.5 - 0.7)) * sPlotW;
  const pctToSY = (pct: number) => sPad.top + (1 - Math.min(60, pct) / 60) * sPlotH;

  return (
    <div className="space-y-4">
      <SectionHeader
        eyebrow="Module 03 · Multi-Objective Optimization"
        title="Comfort Envelope & Pareto Design Space"
        description="Explore the trade-off between habitat radius R, spin rate ω, head-to-foot gravity gradient (Δg/g = h/R), and walking Coriolis ratio (2ωv / aᶜ). Click anywhere on the design map to test a habitat configuration."
        right={
          <div className="flex items-center gap-1.5">
            {[
              { label: "Moon 0.165g", g: 0.165 },
              { label: "Mars 0.38g", g: 0.38 },
              { label: "Earth 1.00g", g: 1.0 },
            ].map((t) => (
              <button
                key={t.g}
                onClick={() => setTargetG(t.g)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono border transition ${
                  Math.abs(targetG - t.g) < 0.01
                    ? "bg-cyan-500/20 border-cyan-400/50 text-cyan-200"
                    : "bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
      />

      {/* Main row: Design Map + Optimizer Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="lab-panel p-4 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="text-xs font-mono uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Crosshair className="w-3.5 h-3.5 text-cyan-400" />
              Radius vs. Spin Rate Comfort Map (Interactive)
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono">
              <span className="text-emerald-400">■ Optimal (≤2 RPM, Δg≤6%)</span>
              <span className="text-cyan-400">■ Tolerable (≤4 RPM, Δg≤15%)</span>
              <span className="text-amber-400">✦ Optimal Solver</span>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${mapW} ${mapH}`}
            className="w-full h-auto cursor-crosshair select-none rounded-lg bg-[#060b13] border border-slate-800/80"
            onClick={handleMapClick}
          >
            {/* Grid lines */}
            {[5, 10, 20, 30, 50, 100, 200, 500, 1000].map((r) => (
              <g key={r}>
                <line
                  x1={rToX(r)}
                  y1={pad.top}
                  x2={rToX(r)}
                  y2={mapH - pad.bottom}
                  stroke="rgba(148,163,184,0.1)"
                  strokeDasharray={r === 30 || r === 223.6 ? "3,3" : undefined}
                />
                <text
                  x={rToX(r)}
                  y={mapH - pad.bottom + 16}
                  textAnchor="middle"
                  fill="#64748b"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {r}m
                </text>
              </g>
            ))}
            {[1, 2, 3, 4, 5, 6, 7, 8].map((rpm) => (
              <g key={rpm}>
                <line
                  x1={pad.left}
                  y1={rpmToY(rpm)}
                  x2={mapW - pad.right}
                  y2={rpmToY(rpm)}
                  stroke={rpm === 2 || rpm === 4 ? "rgba(148,163,184,0.22)" : "rgba(148,163,184,0.08)"}
                  strokeDasharray={rpm === 2 || rpm === 4 ? "4,4" : undefined}
                />
                <text
                  x={pad.left - 8}
                  y={rpmToY(rpm) + 3}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {rpm}
                </text>
              </g>
            ))}

            {/* Comfort envelopes */}
            <path
              d={buildTolerableZonePath()}
              fill="rgba(34,211,238,0.09)"
              stroke="rgba(34,211,238,0.35)"
              strokeWidth="1"
            />
            <path
              d={buildOptimalZonePath()}
              fill="rgba(16,185,129,0.16)"
              stroke="rgba(16,185,129,0.55)"
              strokeWidth="1.2"
            />

            {/* Iso-g contours */}
            {[
              { g: 0.165, label: "0.17g Moon", color: "#64748b", labelRpm: 4.9, dx: 8, dy: -6 },
              { g: 0.38, label: "0.38g Mars", color: "#fb923c", labelRpm: 4.25, dx: 8, dy: -7 },
              { g: 0.7, label: "0.70g", color: "#818cf8", labelRpm: 3.45, dx: 12, dy: -10 },
              { g: 1.0, label: "1.00g Earth", color: "#22d3ee", labelRpm: 2.55, dx: 10, dy: -8 },
            ].map((iso) => {
              const rAtLabel = radiusForTargetG(iso.g, iso.labelRpm);
              const clampedR = Math.max(8, Math.min(720, rAtLabel));
              const lx = rToX(clampedR);
              const ly = rpmToY(
                Math.min(7.3, Math.sqrt((iso.g * 9.80665) / clampedR) * (60 / (2 * Math.PI)))
              );
              return (
                <g key={iso.g}>
                  <path
                    d={buildIsoGPath(iso.g)}
                    fill="none"
                    stroke={iso.color}
                    strokeWidth={iso.g === targetG ? 2.4 : 1.4}
                    strokeOpacity={iso.g === targetG ? 0.95 : 0.65}
                  />
                  <text
                    x={lx + iso.dx}
                    y={ly + iso.dy}
                    fill={iso.color}
                    fontSize="9.5"
                    fontFamily="monospace"
                    paintOrder="stroke"
                    stroke="#060b13"
                    strokeWidth="3"
                  >
                    {iso.label}
                  </text>
                </g>
              );
            })}

            {/* Historical / concept presets plotted */}
            {HABITAT_PRESETS.map((p) => {
              const px = rToX(p.radius);
              const py = rpmToY(p.rpm);
              const anchorEnd = p.radius > 420;
              return (
                <g key={p.id}>
                  <circle
                    cx={px}
                    cy={py}
                    r={3.5}
                    fill="#94a3b8"
                    stroke="#06090f"
                    strokeWidth="1"
                  />
                  <text
                    x={anchorEnd ? px - 6 : px + 6}
                    y={py + (p.id === "odyssey-opt" ? -7 : p.id === "mars-opt" ? 13 : 3)}
                    textAnchor={anchorEnd ? "end" : "start"}
                    fill="rgba(226,232,240,0.82)"
                    fontSize="8.5"
                    fontFamily="monospace"
                    paintOrder="stroke"
                    stroke="#060b13"
                    strokeWidth="2.5"
                  >
                    {p.shortName}
                  </text>
                </g>
              );
            })}

            {/* Optimal solver marker */}
            <g>
              <circle
                cx={rToX(opt.exactIsoGOptimal.radius)}
                cy={rpmToY(opt.exactIsoGOptimal.rpm)}
                r={9}
                fill="none"
                stroke="#f59e0b"
                strokeWidth="1.8"
                strokeDasharray="3,2"
              />
              <circle
                cx={rToX(opt.exactIsoGOptimal.radius)}
                cy={rpmToY(opt.exactIsoGOptimal.rpm)}
                r={4}
                fill="#f59e0b"
              />
            </g>

            {/* Current active habitat marker */}
            <g>
              <line
                x1={rToX(params.radius)}
                y1={pad.top}
                x2={rToX(params.radius)}
                y2={mapH - pad.bottom}
                stroke="rgba(248,250,252,0.22)"
                strokeDasharray="2,3"
              />
              <line
                x1={pad.left}
                y1={rpmToY(params.rpm)}
                x2={mapW - pad.right}
                y2={rpmToY(params.rpm)}
                stroke="rgba(248,250,252,0.22)"
                strokeDasharray="2,3"
              />
              <circle
                cx={rToX(params.radius)}
                cy={rpmToY(params.rpm)}
                r={8}
                fill={`${tierColor(metrics.overallTier)}33`}
                stroke={tierColor(metrics.overallTier)}
                strokeWidth="2"
              />
              <circle
                cx={rToX(params.radius)}
                cy={rpmToY(params.rpm)}
                r={3}
                fill="#ffffff"
              />
            </g>

            {/* Axis Titles */}
            <text
              x={pad.left + plotW / 2}
              y={mapH - 10}
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="11"
              fontFamily="monospace"
            >
              Habitat Floor Radius R (m, log scale)
            </text>
            <text
              x={16}
              y={pad.top + plotH / 2}
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="11"
              fontFamily="monospace"
              transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
            >
              Spin Rate N (RPM)
            </text>
          </svg>
        </div>

        {/* Weighted Multi-Objective Optimizer Panel */}
        <div className="lab-panel p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-mono uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Weighted-Sum Solver
              </div>
              <StatusBadge tier={opt.exactIsoGOptimal.overallTier} compact />
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Minimizes <code className="text-slate-200">J = w_g·|g−g*| + w_∇·(h/R) + w_C·Coriolis + w_R·log(R)</code> subject to exact target <strong className="text-cyan-300">{targetG.toFixed(2)} g</strong>.
            </p>

            <div className="space-y-3 pt-1">
              <LabSlider
                label="Target Gravity"
                value={targetG}
                min={0.16}
                max={1.0}
                step={0.01}
                unit="g"
                accent="#22d3ee"
                onChange={setTargetG}
              />
              <LabSlider
                label="w_∇ Head-to-Foot Gradient"
                value={weights.gradient}
                min={0}
                max={1}
                step={0.05}
                accent="#818cf8"
                onChange={(gradient) => setWeights((w) => ({ ...w, gradient }))}
              />
              <LabSlider
                label="w_C Coriolis & Spin Rate"
                value={weights.coriolis}
                min={0}
                max={1}
                step={0.05}
                accent="#f59e0b"
                onChange={(coriolis) => setWeights((w) => ({ ...w, coriolis }))}
              />
              <LabSlider
                label="w_R Structural Compactness"
                value={weights.compactness}
                min={0}
                max={1}
                step={0.05}
                accent="#10b981"
                onChange={(compactness) => setWeights((w) => ({ ...w, compactness }))}
              />
            </div>
          </div>

          {/* Recommended Optimal Result Box */}
          <div className="rounded-lg bg-amber-500/8 border border-amber-500/30 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300 flex items-center gap-1">
                <Target className="w-3 h-3" /> Optimal Iso-g Design
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                Score {opt.exactIsoGOptimal.comfortScore}/100
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono text-xs">
              <div>
                <div className="text-[10px] text-slate-400">Radius R*</div>
                <div className="text-slate-100 font-semibold tabular-nums">
                  {opt.exactIsoGOptimal.radius.toFixed(1)} m
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Spin Rate N*</div>
                <div className="text-slate-100 font-semibold tabular-nums">
                  {opt.exactIsoGOptimal.rpm.toFixed(2)} RPM
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Δg/g Gradient</div>
                <div className="text-indigo-300 tabular-nums">
                  {opt.exactIsoGOptimal.gradientPercent.toFixed(2)}%
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Coriolis Ratio</div>
                <div className="text-amber-300 tabular-nums">
                  {(opt.exactIsoGOptimal.coriolisRatio * 100).toFixed(1)}%
                </div>
              </div>
            </div>
            <button
              onClick={() =>
                onUpdateDesign(
                  Math.round(opt.exactIsoGOptimal.radius * 10) / 10,
                  Math.round(opt.exactIsoGOptimal.rpm * 100) / 100
                )
              }
              className="w-full mt-1 rounded-md bg-amber-500/20 border border-amber-400/50 py-1.5 text-xs font-mono font-medium text-amber-200 hover:bg-amber-500/30 transition"
            >
              Apply Optimal (R*, ω*) to Lab
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Row: Pareto Front + Iso-g Analytical Scaling Laws */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="lab-panel p-4">
          <div className="text-xs font-mono uppercase tracking-wider text-slate-300 mb-1">
            Pareto Trade-Off Front ({targetG.toFixed(2)} g)
          </div>
          <p className="text-[11px] text-slate-400 mb-2">
            Gradient vs. Walking Coriolis Ratio along exact target gravity. Bottom-left minimizes both discomfort metrics.
          </p>
          <svg viewBox={`0 0 ${pW} ${pH}`} className="w-full h-auto rounded bg-[#060b13] border border-slate-800/80">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => (
              <g key={t}>
                <line
                  x1={pPad.left}
                  y1={pPad.top + t * pPlotH}
                  x2={pW - pPad.right}
                  y2={pPad.top + t * pPlotH}
                  stroke="rgba(148,163,184,0.08)"
                />
                <text
                  x={pPad.left - 6}
                  y={pPad.top + t * pPlotH + 3}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  {((1 - t) * maxCorP).toFixed(0)}%
                </text>
                <line
                  x1={pPad.left + t * pPlotW}
                  y1={pPad.top}
                  x2={pPad.left + t * pPlotW}
                  y2={pH - pPad.bottom}
                  stroke="rgba(148,163,184,0.08)"
                />
                <text
                  x={pPad.left + t * pPlotW}
                  y={pH - pPad.bottom + 14}
                  textAnchor="middle"
                  fill="#64748b"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  {(t * gradScaleMax).toFixed(0)}%
                </text>
              </g>
            ))}

            {/* Pareto curve */}
            <path
              d={opt.paretoFront
                .map(
                  (pt, i) =>
                    `${i === 0 ? "M" : "L"}${gToPX(pt.gradientPercent).toFixed(1)},${cToPY(pt.coriolisRatio * 100).toFixed(1)}`
                )
                .join(" ")}
              fill="none"
              stroke="#22d3ee"
              strokeWidth="2.2"
            />
            {opt.paretoFront
              .filter((_, i) => i % 5 === 0)
              .map((pt, i) => (
                <circle
                  key={i}
                  cx={gToPX(pt.gradientPercent)}
                  cy={cToPY(pt.coriolisRatio * 100)}
                  r={2.8}
                  fill={tierColor(pt.overallTier)}
                  className="cursor-pointer"
                  onClick={() =>
                    onUpdateDesign(
                      Math.round(pt.radius * 10) / 10,
                      Math.round(pt.rpm * 100) / 100
                    )
                  }
                />
              ))}

            {/* Optimal marker */}
            <circle
              cx={gToPX(opt.exactIsoGOptimal.gradientPercent)}
              cy={cToPY(opt.exactIsoGOptimal.coriolisRatio * 100)}
              r={6}
              fill="#f59e0b"
              stroke="#06090f"
              strokeWidth="1.5"
            />
            {/* Active marker */}
            <circle
              cx={gToPX(metrics.gravityGradientPercent)}
              cy={cToPY(metrics.walkingCoriolisRatio * 100)}
              r={5}
              fill="#ffffff"
              stroke={tierColor(metrics.overallTier)}
              strokeWidth="2"
            />

            <text x={pPad.left + pPlotW / 2} y={pH - 8} textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace">
              Head-to-Foot Gravity Gradient (h/R %)
            </text>
            <text
              x={14}
              y={pPad.top + pPlotH / 2}
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="10"
              fontFamily="monospace"
              transform={`rotate(-90 14 ${pPad.top + pPlotH / 2})`}
            >
              Walking Coriolis Ratio (%)
            </text>
          </svg>
        </div>

        <div className="lab-panel p-4">
          <div className="text-xs font-mono uppercase tracking-wider text-slate-300 mb-1">
            Exact Iso-g Scaling Laws ({targetG.toFixed(2)} g)
          </div>
          <p className="text-[11px] text-slate-400 mb-2">
            At fixed gravity, <span className="text-indigo-300">Δg/g ∝ ω²</span> while <span className="text-amber-300">Coriolis ∝ ω</span> and radius shrinks as <span className="text-cyan-300">R ∝ ω⁻²</span>.
          </p>
          <svg viewBox={`0 0 ${sW} ${sH}`} className="w-full h-auto rounded bg-[#060b13] border border-slate-800/80">
            {[0, 15, 30, 45, 60].map((v) => (
              <g key={v}>
                <line
                  x1={sPad.left}
                  y1={pctToSY(v)}
                  x2={sW - sPad.right}
                  y2={pctToSY(v)}
                  stroke="rgba(148,163,184,0.08)"
                />
                <text
                  x={sPad.left - 6}
                  y={pctToSY(v) + 3}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  {v}%
                </text>
              </g>
            ))}
            {[1, 2, 3, 4, 5, 6, 7].map((rpm) => (
              <g key={rpm}>
                <line
                  x1={rpmToSX(rpm)}
                  y1={sPad.top}
                  x2={rpmToSX(rpm)}
                  y2={sH - sPad.bottom}
                  stroke={rpm === 2 ? "rgba(16,185,129,0.28)" : "rgba(148,163,184,0.08)"}
                  strokeDasharray={rpm === 2 ? "3,3" : undefined}
                />
                <text
                  x={rpmToSX(rpm)}
                  y={sH - sPad.bottom + 14}
                  textAnchor="middle"
                  fill="#64748b"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  {rpm}
                </text>
              </g>
            ))}

            {/* Gradient % curve */}
            <path
              d={opt.isoGCurve
                .map(
                  (pt, i) =>
                    `${i === 0 ? "M" : "L"}${rpmToSX(pt.rpm).toFixed(1)},${pctToSY(pt.gradientPercent).toFixed(1)}`
                )
                .join(" ")}
              fill="none"
              stroke="#818cf8"
              strokeWidth="2.2"
            />
            {/* Coriolis ratio % curve */}
            <path
              d={opt.isoGCurve
                .map(
                  (pt, i) =>
                    `${i === 0 ? "M" : "L"}${rpmToSX(pt.rpm).toFixed(1)},${pctToSY(pt.coriolisRatio * 100).toFixed(1)}`
                )
                .join(" ")}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="2.2"
            />

            {/* Active RPM vertical guide */}
            {params.rpm >= 0.7 && params.rpm <= 7.5 && (
              <line
                x1={rpmToSX(params.rpm)}
                y1={sPad.top}
                x2={rpmToSX(params.rpm)}
                y2={sH - sPad.bottom}
                stroke="rgba(248,250,252,0.45)"
                strokeDasharray="3,2"
              />
            )}

            <g fontSize="9.5" fontFamily="monospace">
              <text x={sPad.left + 10} y={sPad.top + 14} fill="#818cf8">
                — Gradient Δg/g (∝ ω²)
              </text>
              <text x={sPad.left + 10} y={sPad.top + 28} fill="#f59e0b">
                — Coriolis Ratio (∝ ω)
              </text>
              <text
                x={rpmToSX(2) + 5}
                y={sPad.top + 44}
                fill="#10b981"
                paintOrder="stroke"
                stroke="#060b13"
                strokeWidth="3"
              >
                2 RPM ref ({rpmToOmega(2).toFixed(2)} rad/s)
              </text>
            </g>
            <text x={sPad.left + sPlotW / 2} y={sH - 8} textAnchor="middle" fill="#94a3b8" fontSize="10" fontFamily="monospace">
              Spin Rate N (RPM)
            </text>
            <text
              x={14}
              y={sPad.top + sPlotH / 2}
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="10"
              fontFamily="monospace"
              transform={`rotate(-90 14 ${sPad.top + sPlotH / 2})`}
            >
              Variation / Ratio (%)
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
}
