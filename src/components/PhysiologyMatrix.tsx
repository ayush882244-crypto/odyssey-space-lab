"use client";

import React from "react";
import { Download } from "lucide-react";
import {
  evaluateHabitat,
  HABITAT_PRESETS,
  tierColor,
  type HabitatMetrics,
  type HabitatParams,
} from "@/lib/physics";
import { exportReportJSON } from "@/lib/format";
import { SectionHeader, StatusBadge } from "./MetricPrimitives";

interface Props {
  params: HabitatParams;
  metrics: HabitatMetrics;
  onSelectPreset: (radius: number, rpm: number) => void;
}

export default function PhysiologyMatrix({
  params,
  metrics,
  onSelectPreset,
}: Props) {
  // Body segment gravity readings (from feet r = R to head r = R - h)
  const segments = [
    { label: "Top of Head", frac: 1.0 },
    { label: "Eyes / Vestibular", frac: 0.93 },
    { label: "Shoulders / Heart", frac: 0.8 },
    { label: "Center of Mass", frac: 0.56 },
    { label: "Knees", frac: 0.28 },
    { label: "Feet (Floor)", frac: 0.0 },
  ].map((s) => {
    const r = Math.max(0.1, params.radius - s.frac * params.personHeight);
    const g = (metrics.omega * metrics.omega * r) / 9.80665;
    return { ...s, r, g, pctOfFloor: metrics.floorG > 0 ? (g / metrics.floorG) * 100 : 100 };
  });

  const compared = HABITAT_PRESETS.map((preset) => ({
    preset,
    metrics: evaluateHabitat({
      ...params,
      radius: preset.radius,
      rpm: preset.rpm,
    }),
  }));

  return (
    <div className="space-y-4">
      <SectionHeader
        eyebrow="Module 04 · Human Factors & Benchmarking"
        title="Physiology Profile & Habitat Comparison Matrix"
        description="Analyze how artificial gravity varies across the human body, quantify pro-spin vs. anti-spin walking asymmetry, and benchmark your active configuration against historical and reference space habitat designs."
        right={
          <button
            onClick={() => exportReportJSON(metrics, compared)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-mono text-slate-200 hover:border-cyan-400/50 hover:text-cyan-300 transition"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON Report
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Head-to-Foot Gravity Differential */}
        <div className="lab-panel p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-mono uppercase tracking-wider text-indigo-300">
              Head-to-Foot Gravity Gradient (h = {params.personHeight.toFixed(2)} m)
            </div>
            <span className="text-xs font-mono font-semibold text-indigo-300 tabular-nums">
              Δg/g = {metrics.gravityGradientPercent.toFixed(2)}%
            </span>
          </div>

          <div className="space-y-2.5 pt-1">
            {segments.map((seg) => (
              <div key={seg.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">{seg.label}</span>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {seg.g.toFixed(3)} g{" "}
                    <span className="text-slate-500">
                      ({seg.pctOfFloor.toFixed(1)}%)
                    </span>
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(4, Math.min(100, seg.pctOfFloor))}%`,
                      background:
                        "linear-gradient(90deg, rgba(129,140,248,0.65), rgba(34,211,238,0.9))",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 text-[11px] text-slate-400 leading-relaxed">
            Fluid shift &amp; balance perception depend on the gradient across the body. Keeping{" "}
            <strong className="text-emerald-400">Δg/g ≤ 6%</strong> (requiring{" "}
            <code className="text-slate-200">R ≥ {(params.personHeight / 0.06).toFixed(0)} m</code> for a{" "}
            {params.personHeight.toFixed(2)} m astronaut) makes standing gravity feel nearly uniform.
          </div>
        </div>

        {/* Walking Apparent Weight Asymmetry & Vestibular Load */}
        <div className="lab-panel p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-amber-300">
              Walking Apparent Weight &amp; Coriolis Load (v_w = {params.walkingSpeed.toFixed(1)} m/s)
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3">
                <div className="text-[10px] font-mono uppercase text-slate-400">
                  Anti-Spin Walk
                </div>
                <div className="font-mono text-lg font-semibold text-cyan-300 mt-1 tabular-nums">
                  {metrics.walkingAntiG.toFixed(3)} g
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Feels {(((metrics.walkingAntiG - metrics.floorG) / Math.max(0.01, metrics.floorG)) * 100).toFixed(1)}%
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/80 border border-indigo-500/30 p-3">
                <div className="text-[10px] font-mono uppercase text-slate-400">
                  Standing / Axial
                </div>
                <div className="font-mono text-lg font-semibold text-indigo-300 mt-1 tabular-nums">
                  {metrics.floorG.toFixed(3)} g
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">Baseline rim</div>
              </div>
              <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-3">
                <div className="text-[10px] font-mono uppercase text-slate-400">
                  Pro-Spin Walk
                </div>
                <div className="font-mono text-lg font-semibold text-amber-300 mt-1 tabular-nums">
                  {metrics.walkingProG.toFixed(3)} g
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  Feels +{(((metrics.walkingProG - metrics.floorG) / Math.max(0.01, metrics.floorG)) * 100).toFixed(1)}%
                </div>
              </div>
            </div>

            {/* Comparative bar */}
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-[11px] font-mono text-slate-400">
                <span>Direction Asymmetry (g_pro − g_anti)</span>
                <span className="text-amber-300 tabular-nums">
                  {metrics.walkingAsymmetryG.toFixed(3)} g
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                <div
                  className="h-full bg-amber-400 rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, (metrics.walkingAsymmetryG / Math.max(0.05, metrics.floorG)) * 100)}%`,
                  }}
                />
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-slate-300">Vestibular Cross-Coupling (ω × θ̇_head)</span>
              <span className="text-cyan-300 tabular-nums">
                {metrics.crossCoupledDegS2.toFixed(1)} °/s²
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Turning the head at {params.headTurnRate.toFixed(1)} rad/s off the spin axis generates illusory tumbling torque in the semicircular canals. Adapting above 4 RPM typically requires staged conditioning.
            </p>
          </div>
        </div>
      </div>

      {/* Benchmark Matrix Table */}
      <div className="lab-panel overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between">
          <div className="text-xs font-mono uppercase tracking-wider text-slate-300">
            Historical &amp; Reference Habitat Benchmark Matrix
          </div>
          <span className="text-[10px] font-mono text-slate-500">
            Click any row to load into simulator
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-900/80 text-[10px] font-mono uppercase tracking-wider text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-2.5">Concept</th>
                <th className="px-3 py-2.5 text-right">Radius (m)</th>
                <th className="px-3 py-2.5 text-right">Spin (RPM)</th>
                <th className="px-3 py-2.5 text-right">Floor g</th>
                <th className="px-3 py-2.5 text-right">Δg/g</th>
                <th className="px-3 py-2.5 text-right">Coriolis</th>
                <th className="px-3 py-2.5 text-right">Rim v_t</th>
                <th className="px-3 py-2.5 text-right">Score</th>
                <th className="px-4 py-2.5">Envelope</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono">
              {compared.map(({ preset, metrics: m }) => {
                const isActive =
                  Math.abs(params.radius - preset.radius) < 0.8 &&
                  Math.abs(params.rpm - preset.rpm) < 0.08;
                return (
                  <tr
                    key={preset.id}
                    onClick={() => onSelectPreset(preset.radius, preset.rpm)}
                    className={`cursor-pointer transition ${
                      isActive
                        ? "bg-cyan-500/10"
                        : "hover:bg-slate-800/40"
                    }`}
                  >
                    <td className="px-4 py-2.5 font-sans">
                      <div className="font-medium text-slate-100">{preset.name}</div>
                      <div className="text-[10px] text-slate-500">{preset.year}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-200 tabular-nums">
                      {m.radius.toFixed(1)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-200 tabular-nums">
                      {m.rpm.toFixed(2)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-indigo-300 tabular-nums">
                      {m.floorG.toFixed(3)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-200 tabular-nums">
                      {m.gravityGradientPercent.toFixed(2)}%
                    </td>
                    <td className="px-3 py-2.5 text-right text-amber-300 tabular-nums">
                      {(m.walkingCoriolisRatio * 100).toFixed(1)}%
                    </td>
                    <td className="px-3 py-2.5 text-right text-cyan-300 tabular-nums">
                      {m.tangentialSpeed.toFixed(1)} m/s
                    </td>
                    <td
                      className="px-3 py-2.5 text-right font-semibold tabular-nums"
                      style={{ color: tierColor(m.overallTier) }}
                    >
                      {m.comfortScore}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge tier={m.overallTier} compact />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
