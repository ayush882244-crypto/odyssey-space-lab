"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Maximize2,
  X,
} from "lucide-react";
import { SectionHeader, TelemetryCard } from "./MetricPrimitives";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";
const researchUrl = (file: string) => `${BASE_PATH}/research/${file}`;

interface TrajectorySummary {
  label: string;
  radius_m: number;
  rpm: number;
  hit_floor: boolean;
  flight_time_s: number;
  arc_deflection_cm: number;
  analytic_drop_cm: number;
  max_height_m: number;
  max_coriolis_g: number;
  max_rk4_error_m: number;
  max_jacobi_rel_drift: number;
}

interface MonteCarloRow {
  R: number;
  rpm: number;
  grad_mean: number;
  grad_p95: number;
  cor_mean: number;
  cor_p95: number;
  vest_p95: number;
  comfort_prob_pct: number;
}

interface ResearchSummary {
  engine: string;
  rk4_empirical_order: number;
  utopia_1g: {
    R: number;
    rpm: number;
    grad_pct: number;
    cor_pct: number;
    vt: number;
    hoop_ti_mpa: number;
    ek_kj_per_kg: number;
  };
  utopia_mars_038g: {
    R: number;
    rpm: number;
    grad_pct: number;
    cor_pct: number;
  };
  trajectories: TrajectorySummary[];
  monte_carlo_5000: Record<string, MonteCarloRow>;
}

const FIGURE_ITEMS = [
  {
    file: "fig6_3d_optimization_surface.png",
    title: "Fig. 6 — 3D Comfort Surface & 3D Coriolis Cylinder Trajectory",
    caption:
      "Full 3D multi-objective comfort response surface over (log R, RPM) with the exact 1.0 g Earth ridge and Utopia knee star (left), paired with a 3D rotating-frame Coriolis throw vs. straight-line inertial chord inside a cylinder (right).",
  },
  {
    file: "fig1_comfort_design_map.png",
    title: "Fig. 1 — Comfort Envelope & Iso-g Design Space",
    caption:
      "Log-radius vs. spin-rate comfort map showing Hall optimal (≤2 RPM, Δg≤6%) & tolerable envelopes, iso-g contours, historical concepts, and the computed 1.0 g Utopia knee.",
  },
  {
    file: "fig2_coriolis_dual_frame.png",
    title: "Fig. 2 — Dual-Frame Coriolis Trajectories (RK4)",
    caption:
      "Direct comparison of Free-Fall Drops, Vertical Toss (+445.6 cm pro-spin loop!), Pro-Spin Throw (+533 cm), and Anti-Spin Throw (−290 cm) vs. exact inertial straight-line chords.",
  },
  {
    file: "fig3_pareto_scaling.png",
    title: "Fig. 3 — Pareto Front & Exact Iso-1.0g Scaling Laws",
    caption:
      "Non-dominated trade-off curve colored by floor radius R alongside analytical scaling laws (Δg/g ∝ ω² vs. Coriolis ∝ ω) at constant Earth gravity.",
  },
  {
    file: "fig4_monte_carlo_physiology.png",
    title: "Fig. 4 — Monte Carlo Human-Factors Sensitivity (N = 5,000)",
    caption:
      "Distribution of head-to-foot gradient and walking Coriolis ratio across 5,000 simulated crew members with realistic stature and walking-speed variability.",
  },
  {
    file: "fig5_rk4_convergence.png",
    title: "Fig. 5 — RK4 Convergence & Jacobi Energy Invariant",
    caption:
      "Step-size halving study verifying exact 4th-order O(Δt⁴) accuracy (measured slope = 3.9997) and machine-scale Jacobi pseudo-energy drift (~1.5×10⁻¹⁴).",
  },
];

export default function ResearchOutputs() {
  const [summary, setSummary] = useState<ResearchSummary | null>(null);
  const [pySource, setPySource] = useState<string>("");
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lightbox, setLightbox] = useState<{ file: string; title: string; caption: string } | null>(null);

  useEffect(() => {
    fetch(researchUrl("odyssey_results.json"))
      .then((r) => r.json())
      .then((d: ResearchSummary) => setSummary(d))
      .catch(() => {});

    fetch(researchUrl("odyssey_lab.py"))
      .then((r) => r.text())
      .then((txt) => setPySource(txt))
      .catch(() => {});
  }, []);

  const handleCopyCode = () => {
    if (!pySource) return;
    navigator.clipboard.writeText(pySource).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        eyebrow="Module 06 · Reproducible Science & Generated Output"
        title="Original Python Engine, Verified Data & Publication Figures"
        description="Every plot, table, and error metric below was computed directly by ODYSSEY's standalone pure-NumPy/Matplotlib simulation engine (odyssey_lab.py) — zero placeholder numbers, full source code included."
        right={
          <div className="flex flex-wrap items-center gap-1.5">
            <a
              href={researchUrl("odyssey_lab.py")}
              download
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/50 px-3 py-1.5 text-xs font-mono text-cyan-200 hover:bg-cyan-500/30 transition"
            >
              <Download className="w-3.5 h-3.5" />
              odyssey_lab.py
            </a>
            <a
              href={researchUrl("odyssey_results.json")}
              download
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs font-mono text-slate-200 hover:border-cyan-400/40 transition"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              JSON
            </a>
            <a
              href={researchUrl("pareto_front.csv")}
              download
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs font-mono text-slate-200 hover:border-cyan-400/40 transition"
            >
              Pareto CSV
            </a>
            <a
              href={researchUrl("rk4_drop_trajectory.csv")}
              download
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs font-mono text-slate-200 hover:border-cyan-400/40 transition"
            >
              RK4 CSV
            </a>
          </div>
        }
      />

      {/* Verified numerical headline cards */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <TelemetryCard
            label="RK4 Convergence Order"
            value={summary.rk4_empirical_order.toFixed(4)}
            subtext="Theoretical exact: 4.0000"
            accent="#22d3ee"
          />
          <TelemetryCard
            label="1.0g Utopia Knee"
            value={`${summary.utopia_1g.R.toFixed(1)} m`}
            unit={`@ ${summary.utopia_1g.rpm.toFixed(2)} RPM`}
            subtext={`Δg/g ${summary.utopia_1g.grad_pct.toFixed(2)}% · Cor ${summary.utopia_1g.cor_pct.toFixed(1)}%`}
            accent="#f59e0b"
          />
          <TelemetryCard
            label="1g Drop Chord Error"
            value={summary.trajectories[0].max_rk4_error_m.toExponential(2)}
            unit="m"
            subtext="Sub-picometer RK4 vs exact"
            accent="#10b981"
          />
          <TelemetryCard
            label="Jacobi Energy Drift"
            value={summary.trajectories[2].max_jacobi_rel_drift.toExponential(2)}
            subtext="Nautilus-X high-spin toss"
            accent="#818cf8"
          />
        </div>
      )}

      {/* Publication Figure Gallery */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {FIGURE_ITEMS.map((fig, idx) => (
          <div
            key={fig.file}
            className={`lab-panel overflow-hidden group ${
              idx === 0 ? "lg:col-span-2" : ""
            }`}
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800/80">
              <div className="text-xs font-mono font-semibold text-slate-200">
                {fig.title}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setLightbox(fig)}
                  className="p-1 rounded text-slate-400 hover:text-cyan-300 hover:bg-slate-800/80 transition"
                  title="Expand figure"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                <a
                  href={researchUrl(fig.file)}
                  download
                  className="p-1 rounded text-slate-400 hover:text-cyan-300 hover:bg-slate-800/80 transition"
                  title="Download high-DPI PNG"
                >
                  <Download className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
            <div
              className="bg-[#06090f] cursor-zoom-in overflow-hidden"
              onClick={() => setLightbox(fig)}
            >
              <img
                src={researchUrl(fig.file)}
                alt={fig.title}
                className="w-full h-auto block transition-transform duration-300 group-hover:scale-[1.01]"
              />
            </div>
            <p className="px-4 py-2.5 text-[11px] text-slate-400 leading-relaxed border-t border-slate-800/60">
              {fig.caption}
            </p>
          </div>
        ))}
      </div>

      {/* Monte Carlo 5,000-Crew Reliability Table */}
      {summary && (
        <div className="lab-panel overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between">
            <div className="text-xs font-mono uppercase tracking-wider text-emerald-300">
              Monte Carlo 5,000-Crew Sensitivity Results (Python Seed = 42)
            </div>
            <span className="text-[10px] font-mono text-slate-500">
              Strict optimal: Δg ≤ 6%, Cor ≤ 15%, Vest ≤ 20 °/s²
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left font-mono">
              <thead className="bg-slate-900/80 text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-2.5">Habitat Design</th>
                  <th className="px-3 py-2.5 text-right">Mean Δg/g</th>
                  <th className="px-3 py-2.5 text-right">P95 Δg/g</th>
                  <th className="px-3 py-2.5 text-right">Mean Coriolis</th>
                  <th className="px-3 py-2.5 text-right">P95 Coriolis</th>
                  <th className="px-3 py-2.5 text-right">P95 Vestibular</th>
                  <th className="px-4 py-2.5 text-right">Comfort Pass %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {Object.entries(summary.monte_carlo_5000).map(([name, row]) => (
                  <tr key={name} className="hover:bg-slate-800/40 transition">
                    <td className="px-4 py-2.5 font-sans font-medium text-slate-100">
                      {name}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-300 tabular-nums">
                      {row.grad_mean.toFixed(2)}%
                    </td>
                    <td className="px-3 py-2.5 text-right text-indigo-300 tabular-nums">
                      {row.grad_p95.toFixed(2)}%
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-300 tabular-nums">
                      {row.cor_mean.toFixed(2)}%
                    </td>
                    <td className="px-3 py-2.5 text-right text-amber-300 tabular-nums">
                      {row.cor_p95.toFixed(2)}%
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-300 tabular-nums">
                      {row.vest_p95.toFixed(1)} °/s²
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                        row.comfort_prob_pct >= 99
                          ? "text-emerald-400"
                          : row.comfort_prob_pct >= 50
                            ? "text-cyan-300"
                            : "text-rose-400"
                      }`}
                    >
                      {row.comfort_prob_pct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Expandable Runnable Python Source Viewer */}
      <div className="lab-panel overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-mono uppercase tracking-wider text-slate-200">
              Source Code: odyssey_lab.py (Pure NumPy + Matplotlib)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-[11px] font-mono text-slate-300 hover:text-white transition"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              {copied ? "Copied" : "Copy Code"}
            </button>
            <button
              onClick={() => setShowCode((s) => !s)}
              className="inline-flex items-center gap-1 rounded-md bg-slate-800 border border-slate-700 px-2.5 py-1 text-[11px] font-mono text-cyan-300 hover:bg-slate-700 transition"
            >
              {showCode ? "Hide Source" : "View Full Source"}
            </button>
            <a
              href={researchUrl("odyssey_lab.py")}
              target="_blank"
              rel="noreferrer"
              className="p-1 text-slate-400 hover:text-cyan-300"
              title="Open raw file"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
        {showCode ? (
          <pre className="p-4 bg-[#05080f] text-[11px] font-mono text-slate-200 overflow-x-auto max-h-[540px] leading-relaxed">
            <code>{pySource || "Loading odyssey_lab.py…"}</code>
          </pre>
        ) : (
          <div className="px-4 py-3 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
            <span>
              Run locally with zero SciPy/pandas install:{" "}
              <code className="text-cyan-300 bg-slate-900 px-1.5 py-0.5 rounded">
                python3 research/odyssey_lab.py
              </code>
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              {pySource ? `${pySource.split("\n").length} lines · self-contained` : "pure NumPy + Matplotlib"}
            </span>
          </div>
        )}
      </div>

      {/* Lightbox Modal for High-DPI Figure Inspection */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/88 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="max-w-6xl w-full lab-panel overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800">
              <span className="text-xs font-mono font-semibold text-slate-100">
                {lightbox.title}
              </span>
              <button
                onClick={() => setLightbox(null)}
                className="p-1 rounded text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={researchUrl(lightbox.file)}
              alt={lightbox.title}
              className="w-full h-auto block max-h-[78vh] object-contain bg-[#06090f]"
            />
            <p className="px-4 py-2.5 text-xs text-slate-300 border-t border-slate-800">
              {lightbox.caption}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
