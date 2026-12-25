"use client";

import React from "react";
import type { HabitatMetrics, HabitatParams } from "@/lib/physics";
import { SectionHeader } from "./MetricPrimitives";

interface Props {
  params: HabitatParams;
  metrics: HabitatMetrics;
}

export default function MethodologyView({ params, metrics }: Props) {
  return (
    <div className="space-y-4">
      <SectionHeader
        eyebrow="Module 05 · Mathematical Formulation & References"
        title="Non-Inertial Dynamics & Research Synthesis"
        description="Complete analytical derivation powering ODYSSEY's real-time physics engine, numerical integration scheme, multi-objective optimization problem, and human-factors literature boundaries."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="lab-panel p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-cyan-300 uppercase tracking-wider">
            1. Rotating Reference Frame Equations
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            In a cylindrical/toroidal habitat spinning steadily about the z-axis at constant angular velocity{" "}
            <code className="text-cyan-200">ω = ω ẑ</code>, Newton&apos;s second law for a free body (<code className="text-slate-200">a_inertial = 0</code>) transforms into:
          </p>
          <div className="rounded-lg bg-[#060b13] border border-slate-800 p-3.5 font-mono text-xs text-slate-100 space-y-1.5 overflow-x-auto">
            <div>a_rot = −2(ω × v_rot) − ω × (ω × r)</div>
            <div className="text-indigo-300 pt-1">ẍ = ω² x + 2ω ẏ</div>
            <div className="text-indigo-300">ÿ = ω² y − 2ω ẋ</div>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            ODYSSEY integrates this coupled ODE system using a{" "}
            <strong className="text-slate-200">4th-order Runge-Kutta (RK4)</strong> solver with 2,080 substeps per trajectory and continuously verifies position against the exact closed-form inertial chord transformed by rotation matrix <code className="text-slate-300">R(−ωt)</code>.
          </p>
        </div>

        <div className="lab-panel p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-indigo-300 uppercase tracking-wider">
            2. Artificial Gravity &amp; Coriolis Metrics
          </h3>
          <div className="rounded-lg bg-[#060b13] border border-slate-800 p-3.5 font-mono text-xs text-slate-100 space-y-2 overflow-x-auto">
            <div>
              <span className="text-slate-400">Floor gravity: </span>
              g_eff = ω²R / g₀ = <span className="text-cyan-300">{metrics.floorG.toFixed(3)} g</span>
            </div>
            <div>
              <span className="text-slate-400">Head-to-foot Δg/g: </span>
              h / R = <span className="text-indigo-300">{metrics.gravityGradientPercent.toFixed(2)}%</span>
            </div>
            <div>
              <span className="text-slate-400">Walking Coriolis: </span>
              2ωv_w / a_c = 2v_w / (ωR) = <span className="text-amber-300">{(metrics.walkingCoriolisRatio * 100).toFixed(1)}%</span>
            </div>
            <div>
              <span className="text-slate-400">Pro / Anti walk: </span>
              g± = (ωR ± v_w)² / (R·g₀)
            </div>
            <div>
              <span className="text-slate-400">Drop deflection: </span>
              Δs ≈ (2√2/3)·h_d·√(h_d/R) = <span className="text-amber-300">{(metrics.dropDeflectionApprox * 100).toFixed(2)} cm</span>
            </div>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            For fixed Earth gravity (<code className="text-slate-200">R = g₀ / ω²</code>), gravity gradient shrinks quadratically (<code className="text-indigo-300">Δg/g ∝ ω²</code>) while walking Coriolis ratio and drop deflection shrink linearly (<code className="text-amber-300">∝ ω</code>).
          </p>
        </div>

        <div className="lab-panel p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-amber-300 uppercase tracking-wider">
            3. Multi-Objective Optimization Problem
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            To answer the core research question without sending <code className="text-slate-200">R → ∞</code> trivially, ODYSSEY minimizes a normalized weighted-sum objective across bounded radius and spin rate:
          </p>
          <div className="rounded-lg bg-[#060b13] border border-slate-800 p-3.5 font-mono text-xs text-slate-100 space-y-1.5">
            <div>min_(R, ω)  J(R, ω) = w_g·J_g + w_∇·J_∇ + w_C·J_C + w_R·J_R</div>
            <div className="text-slate-400">subject to  5 m ≤ R ≤ 1000 m,  0.6 ≤ N ≤ 8.0 RPM</div>
          </div>
          <ul className="text-xs text-slate-400 space-y-1 list-disc pl-4 leading-relaxed">
            <li><strong className="text-slate-200">J_g</strong> penalizes deviation from the target artificial gravity g*.</li>
            <li><strong className="text-slate-200">J_∇</strong> penalizes head-to-foot gravity variation <code className="text-slate-300">h/R</code>.</li>
            <li><strong className="text-slate-200">J_C</strong> combines walking Coriolis ratio and vestibular spin rate load.</li>
            <li><strong className="text-slate-200">J_R</strong> acts as a structural scale/mass proxy preventing unbounded radius.</li>
          </ul>
        </div>

        <div className="lab-panel p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-emerald-300 uppercase tracking-wider">
            4. Key Finding (Current Design Synthesis)
          </h3>
          <div className="rounded-lg bg-emerald-500/8 border border-emerald-500/25 p-3.5 text-xs text-slate-200 leading-relaxed space-y-2">
            <p>
              For full <strong className="text-cyan-300">1.0 g Earth gravity</strong>, the classical Pareto knee sits near{" "}
              <strong className="text-emerald-300">R ≈ 223.6 m, N = 2.0 RPM</strong> (ω = 0.209 rad/s, v_t = 46.8 m/s):
            </p>
            <ul className="list-disc pl-4 text-slate-300 space-y-1">
              <li>Head-to-foot gradient drops to <strong>0.81%</strong> (nearly indistinguishable from Earth).</li>
              <li>Walking Coriolis ratio falls to <strong>6.0%</strong> at 1.4 m/s.</li>
              <li>Spin rate stays within the strict <strong>≤ 2.0 RPM</strong> Hall (1999) comfort envelope.</li>
            </ul>
            <p className="text-[11px] text-slate-400 pt-1 border-t border-slate-800/80">
              Active configuration ({params.radius.toFixed(1)} m @ {params.rpm.toFixed(2)} RPM) delivers{" "}
              <strong className="text-slate-200">{metrics.floorG.toFixed(3)} g</strong> with{" "}
              <strong className="text-slate-200">{metrics.gravityGradientPercent.toFixed(2)}%</strong> gradient and comfort score{" "}
              <strong className="text-slate-200">{metrics.comfortScore}/100</strong>.
            </p>
          </div>
          <div className="text-[10px] font-mono text-slate-500 leading-relaxed">
            Literature envelopes synthesized from: Hall, T.W. (1999) &quot;Artificial Gravity in Theory and Practice&quot;; Stone, R.W. (1973); Gilruth, R.R. (1969); NASA-STD-3001 Vol. 2; Clément, G. &amp; Bukley, A. (2007).
          </div>
        </div>
      </div>
    </div>
  );
}
