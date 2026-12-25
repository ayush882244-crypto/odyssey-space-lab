"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  Activity,
  BookOpen,
  Compass,
  FlaskConical,
  Lock,
  Orbit,
  RotateCcw,
  Sliders,
  Unlock,
} from "lucide-react";
import {
  DEFAULT_PARAMS,
  evaluateHabitat,
  HABITAT_PRESETS,
  radiusForTargetG,
  tierColor,
  type HabitatParams,
} from "@/lib/physics";
import {
  LabSlider,
  SectionHeader,
  StatusBadge,
  TelemetryCard,
} from "./MetricPrimitives";
import CoriolisLab from "./CoriolisLab";
import OptimizationLab from "./OptimizationLab";
import PhysiologyMatrix from "./PhysiologyMatrix";
import MethodologyView from "./MethodologyView";
import ResearchOutputs from "./ResearchOutputs";

const HabitatViewport3D = dynamic(() => import("./HabitatViewport3D"), {
  ssr: false,
  loading: () => (
    <div className="lab-panel h-[490px] sm:h-[560px] flex flex-col items-center justify-center gap-3 text-slate-400">
      <div className="h-8 w-8 rounded-full border-2 border-cyan-400/30 border-t-cyan-400 animate-spin" />
      <span className="text-xs font-mono uppercase tracking-widest">
        Initializing 3D Habitat Engine…
      </span>
    </div>
  ),
});

type LabTab = "overview" | "coriolis" | "optimize" | "physiology" | "research" | "theory";

const NAV_TABS: Array<{
  id: LabTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Overview & 3D Lab", shortLabel: "3D Lab", icon: Orbit },
  { id: "coriolis", label: "Coriolis & Frames", shortLabel: "Coriolis", icon: Compass },
  { id: "optimize", label: "Optimization & Pareto", shortLabel: "Optimize", icon: Sliders },
  { id: "physiology", label: "Physiology & Matrix", shortLabel: "Physiology", icon: Activity },
  { id: "research", label: "Real Code & Figures", shortLabel: "Code/Plots", icon: FlaskConical },
  { id: "theory", label: "Theory & Methods", shortLabel: "Theory", icon: BookOpen },
];

export default function OdysseyLabApp() {
  const [params, setParams] = useState<HabitatParams>(DEFAULT_PARAMS);
  const [activeTab, setActiveTab] = useState<LabTab>("overview");
  const [showVectors, setShowVectors] = useState(true);
  const [isoLockG, setIsoLockG] = useState<number | null>(null);

  const metrics = useMemo(() => evaluateHabitat(params), [params]);

  const handleRadiusChange = (radius: number) => {
    setParams((prev) => {
      if (isoLockG !== null) {
        const omega = Math.sqrt((isoLockG * 9.80665) / Math.max(1, radius));
        const rpm = Math.max(0.5, Math.min(8.0, (omega * 60) / (2 * Math.PI)));
        return { ...prev, radius, rpm: Math.round(rpm * 100) / 100 };
      }
      return { ...prev, radius };
    });
  };

  const handleRpmChange = (rpm: number) => {
    setParams((prev) => {
      if (isoLockG !== null) {
        const r = Math.max(
          5,
          Math.min(1000, radiusForTargetG(isoLockG, rpm))
        );
        return { ...prev, rpm, radius: Math.round(r * 10) / 10 };
      }
      return { ...prev, rpm };
    });
  };

  const handleSelectDesign = (radius: number, rpm: number) => {
    setIsoLockG(null);
    setParams((prev) => ({ ...prev, radius, rpm }));
  };

  const toggleIsoLock = (targetG: number) => {
    if (isoLockG === targetG) {
      setIsoLockG(null);
      return;
    }
    setIsoLockG(targetG);
    const r = Math.max(5, Math.min(1000, radiusForTargetG(targetG, params.rpm)));
    setParams((prev) => ({ ...prev, radius: Math.round(r * 10) / 10 }));
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Top Aerospace Console Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#06090f]/88 backdrop-blur-xl">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between gap-4 py-3">
            {/* Brand Identity */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-cyan-500/25 via-indigo-500/20 to-slate-900 border border-cyan-400/40 flex items-center justify-center shrink-0">
                <Orbit className="w-5 h-5 text-cyan-300" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-base sm:text-lg font-bold tracking-[0.14em] text-slate-100">
                    ODYSSEY
                  </h1>
                  <span className="hidden md:inline-block rounded border border-slate-700/80 bg-slate-900/90 px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-widest text-slate-400">
                    Virtual Lab v1.0
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 truncate max-w-[360px]">
                  Artificial Gravity &amp; Non-Inertial Habitat Dynamics
                </p>
              </div>
            </div>

            {/* Live Compact Telemetry Strip */}
            <div className="hidden lg:flex items-center gap-4 rounded-lg bg-slate-900/70 border border-slate-800/90 px-3.5 py-1.5 font-mono text-xs tabular-nums">
              <div>
                <span className="text-slate-500 mr-1.5">R</span>
                <span className="text-slate-100">{metrics.radius.toFixed(1)}m</span>
              </div>
              <div className="h-3.5 w-px bg-slate-800" />
              <div>
                <span className="text-slate-500 mr-1.5">N</span>
                <span className="text-slate-100">{metrics.rpm.toFixed(2)} RPM</span>
              </div>
              <div className="h-3.5 w-px bg-slate-800" />
              <div>
                <span className="text-slate-500 mr-1.5">g</span>
                <span className="text-indigo-300 font-semibold">{metrics.floorG.toFixed(3)}</span>
              </div>
              <div className="h-3.5 w-px bg-slate-800" />
              <div>
                <span className="text-slate-500 mr-1.5">Δg/g</span>
                <span className="text-cyan-300">{metrics.gravityGradientPercent.toFixed(2)}%</span>
              </div>
              <div className="h-3.5 w-px bg-slate-800" />
              <StatusBadge tier={metrics.overallTier} compact />
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex items-center gap-1 overflow-x-auto pb-2 -mb-px no-scrollbar">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-md text-[11px] lg:text-xs font-medium whitespace-nowrap transition border ${
                    isActive
                      ? "bg-cyan-500/14 border-cyan-400/40 text-cyan-200"
                      : "border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/70"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {activeTab === "overview" && (
          <div className="space-y-5">
            {/* Academic framing strip */}
            <div className="lab-panel px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-cyan-400">
                  Design, Simulation &amp; Optimization of a Rotating Space Habitat
                </div>
                <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                  Research Question: <em>How can the radius and angular velocity of a rotating space habitat be optimized to generate Earth-like artificial gravity while minimizing gravity variation and Coriolis effects?</em>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] font-mono text-slate-400">
                  Comfort Score
                </span>
                <span
                  className="font-mono text-lg font-bold tabular-nums"
                  style={{ color: tierColor(metrics.overallTier) }}
                >
                  {metrics.comfortScore}
                  <span className="text-xs text-slate-500 font-normal">/100</span>
                </span>
              </div>
            </div>

            {/* Hero Grid: 3D Habitat Viewport + Control Rail */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              <div className="xl:col-span-8">
                <HabitatViewport3D
                  metrics={metrics}
                  showVectors={showVectors}
                  onToggleVectors={() => setShowVectors((v) => !v)}
                />
              </div>

              {/* Control Rail */}
              <div className="xl:col-span-4 lab-panel p-4 flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                      Habitat Design Controls
                    </span>
                    <button
                      onClick={() => {
                        setIsoLockG(null);
                        setParams(DEFAULT_PARAMS);
                      }}
                      className="text-[10px] font-mono text-slate-400 hover:text-cyan-300 flex items-center gap-1 transition"
                      title="Reset to ODYSSEY 1g Optimal"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset
                    </button>
                  </div>

                  {/* Iso-g Lock Buttons */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      {isoLockG !== null ? (
                        <Lock className="w-3 h-3 text-cyan-400" />
                      ) : (
                        <Unlock className="w-3 h-3 text-slate-500" />
                      )}
                      Iso-Gravity Constraint Lock
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { label: "0.17g Moon", g: 0.165 },
                        { label: "0.38g Mars", g: 0.38 },
                        { label: "1.00g Earth", g: 1.0 },
                      ].map((lock) => (
                        <button
                          key={lock.g}
                          onClick={() => toggleIsoLock(lock.g)}
                          className={`py-1.5 px-1 rounded-md text-[10px] font-mono border transition ${
                            isoLockG === lock.g
                              ? "bg-cyan-500/20 border-cyan-400/50 text-cyan-200"
                              : "bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {lock.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Primary Decision Variables */}
                  <div className="space-y-3.5 pt-1">
                    <LabSlider
                      label="Floor Radius R"
                      value={params.radius}
                      min={5}
                      max={1000}
                      step={0.5}
                      unit="m"
                      accent="#22d3ee"
                      onChange={handleRadiusChange}
                    />
                    <LabSlider
                      label="Spin Rate N"
                      sublabel={`${metrics.omega.toFixed(3)} rad/s`}
                      value={params.rpm}
                      min={0.5}
                      max={8.0}
                      step={0.05}
                      unit="RPM"
                      accent="#818cf8"
                      onChange={handleRpmChange}
                    />
                  </div>

                  {/* Secondary Crew & Motion Parameters */}
                  <div className="border-t border-slate-800/80 pt-3 space-y-3">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                      Human Physiology Parameters
                    </div>
                    <LabSlider
                      label="Crew Height h"
                      value={params.personHeight}
                      min={1.4}
                      max={2.1}
                      step={0.05}
                      unit="m"
                      accent="#94a3b8"
                      onChange={(personHeight) =>
                        setParams((p) => ({ ...p, personHeight }))
                      }
                    />
                    <LabSlider
                      label="Walking Speed v_w"
                      value={params.walkingSpeed}
                      min={0.5}
                      max={3.0}
                      step={0.1}
                      unit="m/s"
                      accent="#f59e0b"
                      onChange={(walkingSpeed) =>
                        setParams((p) => ({ ...p, walkingSpeed }))
                      }
                    />
                  </div>
                </div>

                {/* Preset Switcher */}
                <div className="border-t border-slate-800/80 pt-3 space-y-2">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                    Load Habitat Concept Preset
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {HABITAT_PRESETS.map((preset) => {
                      const active =
                        Math.abs(params.radius - preset.radius) < 0.8 &&
                        Math.abs(params.rpm - preset.rpm) < 0.08;
                      return (
                        <button
                          key={preset.id}
                          onClick={() => handleSelectDesign(preset.radius, preset.rpm)}
                          className={`px-2 py-1 rounded text-[10px] font-mono border transition ${
                            active
                              ? "bg-indigo-500/20 border-indigo-400/50 text-indigo-200"
                              : "bg-slate-900/70 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                          }`}
                          title={preset.description}
                        >
                          {preset.shortName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* 6 Live Telemetry Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <TelemetryCard
                label="Floor Gravity"
                value={metrics.floorG.toFixed(3)}
                unit="g"
                subtext={`${metrics.centripetalAccel.toFixed(2)} m/s²`}
                tier={metrics.criteria[0].tier}
              />
              <TelemetryCard
                label="Spin Rate"
                value={metrics.rpm.toFixed(2)}
                unit="RPM"
                subtext={`T = ${metrics.period.toFixed(1)} s/rev`}
                tier={metrics.criteria[1].tier}
              />
              <TelemetryCard
                label="Δg/g Gradient"
                value={metrics.gravityGradientPercent.toFixed(2)}
                unit="%"
                subtext={`Head: ${metrics.headG.toFixed(3)} g`}
                tier={metrics.criteria[2].tier}
              />
              <TelemetryCard
                label="Coriolis Ratio"
                value={(metrics.walkingCoriolisRatio * 100).toFixed(1)}
                unit="%"
                subtext={`2ωv / a_c @ ${params.walkingSpeed.toFixed(1)} m/s`}
                tier={metrics.criteria[3].tier}
              />
              <TelemetryCard
                label="Rim Velocity"
                value={metrics.tangentialSpeed.toFixed(1)}
                unit="m/s"
                subtext={`${(metrics.tangentialSpeed * 3.6).toFixed(0)} km/h`}
                tier={metrics.criteria[4].tier}
              />
              <TelemetryCard
                label="Drop Deflection"
                value={(metrics.dropDeflectionApprox * 100).toFixed(1)}
                unit="cm"
                subtext={`From ${params.dropHeight.toFixed(1)} m height`}
                accent="#f59e0b"
              />
            </div>

            {/* Human Comfort Envelope Criteria Grid */}
            <div className="lab-panel p-4">
              <SectionHeader
                eyebrow="Real-Time Envelope Evaluation"
                title="Human Factors & Comfort Compliance Matrix"
                description="Live evaluation against classic rotating-habitat comfort boundaries (Hall 1999, Stone 1973, Gilruth 1969, NASA-STD-3001)."
                right={<StatusBadge tier={metrics.overallTier} />}
              />
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {metrics.criteria.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg bg-slate-900/65 border border-slate-800/90 p-3 flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-medium text-slate-200">
                          {c.label}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                          Opt: {c.optimalLimit} · Tol: {c.tolerableLimit}
                        </div>
                      </div>
                      <StatusBadge tier={c.tier} compact />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        className="font-mono text-base font-semibold tabular-nums"
                        style={{ color: tierColor(c.tier) }}
                      >
                        {c.formatted}
                      </span>
                      <span className="text-[10px] text-slate-400 text-right">
                        {c.note}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "coriolis" && (
          <CoriolisLab params={params} metrics={metrics} />
        )}

        {activeTab === "optimize" && (
          <OptimizationLab
            params={params}
            metrics={metrics}
            onUpdateDesign={handleSelectDesign}
          />
        )}

        {activeTab === "physiology" && (
          <PhysiologyMatrix
            params={params}
            metrics={metrics}
            onSelectPreset={(r, rpm) => {
              handleSelectDesign(r, rpm);
              setActiveTab("overview");
            }}
          />
        )}

        {activeTab === "research" && <ResearchOutputs />}

        {activeTab === "theory" && (
          <MethodologyView params={params} metrics={metrics} />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/60 mt-8 py-4 text-center text-[11px] font-mono text-slate-500">
        ODYSSEY — Virtual Engineering Laboratory for Artificial Gravity &amp; Human Space Habitation · Non-Inertial Dynamics · RK4 Solver
      </footer>
    </div>
  );
}
