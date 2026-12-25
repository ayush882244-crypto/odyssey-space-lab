"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download, Pause, Play, RotateCcw } from "lucide-react";
import type { HabitatMetrics, HabitatParams } from "@/lib/physics";
import {
  getExperimentDefaults,
  simulateTrajectory,
  type ExperimentConfig,
  type ExperimentKind,
} from "@/lib/rk4";
import { exportTrajectoryCSV } from "@/lib/format";
import { LabSlider, SectionHeader } from "./MetricPrimitives";

interface Props {
  params: HabitatParams;
  metrics: HabitatMetrics;
}

const EXPERIMENTS: Array<{ id: ExperimentKind; label: string; desc: string }> = [
  { id: "drop", label: "Free-Fall Drop", desc: "Release from rest; curves anti-spin" },
  { id: "vertical-toss", label: "Vertical Toss", desc: "Throw radially up; strong Coriolis loop" },
  { id: "pro-throw", label: "Pro-Spin Throw", desc: "Throw with rotation; heavier, drops faster" },
  { id: "anti-throw", label: "Anti-Spin Throw", desc: "Throw against spin; lighter, glides farther" },
  { id: "custom", label: "Custom Launch", desc: "Tune speed, angle & release height" },
];

export default function CoriolisLab({ params, metrics }: Props) {
  const [kind, setKind] = useState<ExperimentKind>("drop");
  const [expConfig, setExpConfig] = useState<ExperimentConfig>(() =>
    getExperimentDefaults("drop", params.dropHeight)
  );
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0); // 0..1
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  const rotCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inertCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const handleSelectExperiment = (newKind: ExperimentKind) => {
    setKind(newKind);
    setExpConfig(getExperimentDefaults(newKind, params.dropHeight));
    setProgress(0);
    setPlaying(true);
  };

  const sim = useMemo(
    () => simulateTrajectory(params.radius, params.rpm, expConfig),
    [params.radius, params.rpm, expConfig]
  );

  // Reset progress when key parameters change
  useEffect(() => {
    setProgress(0);
  }, [params.radius, params.rpm, expConfig.releaseHeight, expConfig.launchSpeed, expConfig.launchAngleDeg]);

  // Playback timer loop
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const durationMs = Math.max(1800, Math.min(6000, sim.impactTime * 1100)) / playbackSpeed;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(60, now - last);
      last = now;
      setProgress((prev) => {
        const next = prev + dt / durationMs;
        return next >= 1 ? 0 : next;
      });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, sim.impactTime, playbackSpeed]);

  const currentIndex = Math.min(
    sim.points.length - 1,
    Math.max(0, Math.floor(progress * (sim.points.length - 1)))
  );
  const currentPoint = sim.points[currentIndex];

  // Draw synchronized dual canvases (Rotating Frame vs Inertial Frame)
  useEffect(() => {
    const rotCanvas = rotCanvasRef.current;
    const inertCanvas = inertCanvasRef.current;
    if (!rotCanvas || !inertCanvas) return;

    const setup = (canvas: HTMLCanvasElement) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(200, Math.round(rect.width));
      const h = Math.max(200, Math.round(rect.height));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { ctx, w, h };
    };

    const drawGrid = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      ctx.fillStyle = "#060b13";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.07)";
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    };

    const drawArrow = (
      ctx: CanvasRenderingContext2D,
      x1: number,
      y1: number,
      dx: number,
      dy: number,
      color: string,
      label?: string
    ) => {
      const len = Math.hypot(dx, dy);
      if (len < 3) return;
      const x2 = x1 + dx;
      const y2 = y1 + dy;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      const angle = Math.atan2(dy, dx);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - 8 * Math.cos(angle - 0.45), y2 - 8 * Math.sin(angle - 0.45));
      ctx.lineTo(x2 - 8 * Math.cos(angle + 0.45), y2 - 8 * Math.sin(angle + 0.45));
      ctx.closePath();
      ctx.fill();

      if (label) {
        const ux = dx / len;
        const uy = dy / len;
        ctx.font = "10px monospace";
        ctx.textAlign = Math.abs(ux) > 0.5 ? (ux > 0 ? "left" : "right") : "center";
        ctx.fillText(label, x2 + ux * 9, y2 + uy * 11 + 3);
      }
      ctx.restore();
    };

    // ─── ROTATING FRAME LOCAL DECK VIEW ───
    const rSetup = setup(rotCanvas);
    if (rSetup) {
      const { ctx, w, h } = rSetup;
      drawGrid(ctx, w, h);

      // Determine zoom window in local deck coordinates (arcOffset, heightAboveFloor)
      let minArc = -1;
      let maxArc = 1;
      let maxH = expConfig.releaseHeight * 1.25;
      for (const p of sim.points) {
        if (p.arcOffset < minArc) minArc = p.arcOffset;
        if (p.arcOffset > maxArc) maxArc = p.arcOffset;
        if (p.heightAboveFloor > maxH) maxH = p.heightAboveFloor;
      }
      const spanX = Math.max(0.8, (maxArc - minArc) * 1.45);
      const spanY = Math.max(1.8, maxH * 1.32);
      const midArc = (minArc + maxArc) / 2;

      const pad = 38;
      const toX = (arc: number) => w / 2 + ((arc - midArc) / spanX) * (w - pad * 2);
      const toY = (height: number) => h - pad - (height / spanY) * (h - pad * 2);

      // Floor curve (curved slightly by true radius!)
      ctx.save();
      ctx.strokeStyle = "rgba(129, 140, 248, 0.7)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, toY(0));
      ctx.lineTo(w, toY(0));
      ctx.stroke();

      // Floor hatch marks
      ctx.strokeStyle = "rgba(129, 140, 248, 0.25)";
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 14) {
        ctx.beginPath();
        ctx.moveTo(x, toY(0));
        ctx.lineTo(x - 6, toY(0) + 10);
        ctx.stroke();
      }

      // Vertical plumb line at release point (arcOffset = 0)
      const plumbX = toX(0);
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
      ctx.beginPath();
      ctx.moveTo(plumbX, toY(0));
      ctx.lineTo(plumbX, toY(spanY * 0.92));
      ctx.stroke();
      ctx.setLineDash([]);

      // Full ghost trajectory
      ctx.strokeStyle = "rgba(245, 158, 11, 0.25)";
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      sim.points.forEach((p, idx) => {
        const px = toX(p.arcOffset);
        const py = toY(p.heightAboveFloor);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      // Active traced trajectory
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i <= currentIndex; i++) {
        const p = sim.points[i];
        const px = toX(p.arcOffset);
        const py = toY(p.heightAboveFloor);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Release point & landing point markers
      ctx.fillStyle = "#94a3b8";
      ctx.beginPath();
      ctx.arc(toX(0), toY(expConfig.releaseHeight), 3.5, 0, Math.PI * 2);
      ctx.fill();

      const last = sim.points[sim.points.length - 1];
      ctx.fillStyle = "#f43f5e";
      ctx.beginPath();
      ctx.arc(toX(last.arcOffset), toY(last.heightAboveFloor), 4, 0, Math.PI * 2);
      ctx.fill();

      // Current particle
      const curX = toX(currentPoint.arcOffset);
      const curY = toY(currentPoint.heightAboveFloor);
      ctx.fillStyle = "#fbbf24";
      ctx.shadowColor = "#f59e0b";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(curX, curY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Apparent acceleration vectors at particle (scaled smoothly)
      const accelScale = 34 / Math.max(2, metrics.centripetalAccel);
      // Centrifugal points straight down in local deck frame
      drawArrow(ctx, curX, curY, 0, Math.min(48, metrics.centripetalAccel * accelScale), "#818cf8", "a_cf");
      // Coriolis force arrow
      const corDx = Math.max(-55, Math.min(55, currentPoint.corX * accelScale * 1.4));
      const corDy = Math.max(-45, Math.min(45, -currentPoint.corY * accelScale * 1.4));
      drawArrow(ctx, curX, curY, corDx, corDy, "#f59e0b", "a_cor");

      // Labels
      ctx.font = "10px monospace";
      ctx.fillStyle = "#94a3b8";
      ctx.fillText("← ANTI-SPIN", 12, h - 12);
      ctx.fillText("PRO-SPIN →", w - 78, h - 12);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillText(
        `Δs = ${(last.arcOffset * 100).toFixed(1)} cm`,
        plumbX + 8,
        toY(0) + 22
      );
      ctx.fillStyle = "#64748b";
      ctx.fillText(`Window: ${spanX.toFixed(1)}m × ${spanY.toFixed(1)}m`, 12, 18);
      ctx.restore();
    }

    // ─── INERTIAL FRAME (HUB-CENTERED CHORD VIEW) ───
    const iSetup = setup(inertCanvas);
    if (iSetup) {
      const { ctx, w, h } = iSetup;
      drawGrid(ctx, w, h);

      const cx = w / 2;
      const cy = h / 2 + 8;
      const drawR = Math.min(w, h) * 0.39;
      const scale = drawR / params.radius;

      // Habitat rim circle
      ctx.save();
      ctx.strokeStyle = "rgba(34, 211, 238, 0.45)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, drawR, 0, Math.PI * 2);
      ctx.stroke();

      // Hub center
      ctx.fillStyle = "#334155";
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();

      // Rotating reference spoke lines at current t
      const theta = sim.omega * currentPoint.t;
      // Initial bottom spoke is at (0, -R) in physics => (cx, cy + drawR) in canvas
      // Canvas Y increases downward, so physics +y is canvas -y
      const mapPhys = (px: number, py: number) => ({
        x: cx + px * scale,
        y: cy - py * scale,
      });

      // Floor anchor point rotates CCW: angle from +x starts at -π/2 and increases by +theta
      const anchorAng = -Math.PI / 2 + theta;
      const anchorPhysX = params.radius * Math.cos(anchorAng);
      const anchorPhysY = params.radius * Math.sin(anchorAng);
      const anchorPt = mapPhys(anchorPhysX, anchorPhysY);

      // Draw faint initial spoke at t=0
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy + drawR);
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw rotating spoke at current time t
      ctx.strokeStyle = "rgba(129, 140, 248, 0.65)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(anchorPt.x, anchorPt.y);
      ctx.stroke();

      // Rotating floor marker
      ctx.fillStyle = "#818cf8";
      ctx.beginPath();
      ctx.arc(anchorPt.x, anchorPt.y, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Draw the TRUE STRAIGHT inertial chord!
      ctx.strokeStyle = "rgba(34, 211, 238, 0.3)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      const firstPt = mapPhys(sim.points[0].ix, sim.points[0].iy);
      const lastPt = mapPhys(
        sim.points[sim.points.length - 1].ix,
        sim.points[sim.points.length - 1].iy
      );
      ctx.moveTo(firstPt.x, firstPt.y);
      ctx.lineTo(lastPt.x, lastPt.y);
      ctx.stroke();

      // Active inertial trace
      const curInert = mapPhys(currentPoint.ix, currentPoint.iy);
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(firstPt.x, firstPt.y);
      ctx.lineTo(curInert.x, curInert.y);
      ctx.stroke();

      // Particle in inertial frame
      ctx.fillStyle = "#67e8f9";
      ctx.shadowColor = "#22d3ee";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(curInert.x, curInert.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Inertial velocity vector (constant!)
      const vLen = Math.min(48, Math.max(18, sim.initialSpeedInertial * 1.1));
      const vDirX = sim.points[0].ivx / Math.max(1e-6, sim.initialSpeedInertial);
      const vDirY = -sim.points[0].ivy / Math.max(1e-6, sim.initialSpeedInertial);
      drawArrow(ctx, curInert.x, curInert.y, vDirX * vLen, vDirY * vLen, "#22d3ee", "v_inert");

      // Spin direction arc indicator
      ctx.strokeStyle = "rgba(34, 211, 238, 0.5)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, drawR + 11, -0.5, 0.45);
      ctx.stroke();
      ctx.font = "10px monospace";
      ctx.fillStyle = "#22d3ee";
      ctx.fillText(`ω = ${sim.omega.toFixed(3)} rad/s CCW`, 12, 18);
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(
        `θ(t) = ${((theta * 180) / Math.PI).toFixed(1)}°`,
        w - 86,
        18
      );
      ctx.fillStyle = "#64748b";
      ctx.fillText("Straight inertial chord (F_net = 0)", 12, h - 12);
      ctx.restore();
    }
  }, [sim, currentIndex, currentPoint, params.radius, expConfig.releaseHeight, metrics.centripetalAccel]);

  return (
    <div className="space-y-4">
      <SectionHeader
        eyebrow="Module 02 · Non-Inertial Dynamics"
        title="Coriolis & Dual Reference Frame Simulator"
        description="Compare the curved trajectory perceived by an astronaut inside the rotating deck against the exact straight-line inertial chord (zero external force). Integrated via 4th-order Runge-Kutta (RK4)."
        right={
          <button
            onClick={() =>
              exportTrajectoryCSV(
                sim.points,
                `odyssey-coriolis-${kind}-R${Math.round(params.radius)}-${params.rpm.toFixed(1)}rpm.csv`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs font-mono text-slate-200 hover:border-cyan-400/50 hover:text-cyan-300 transition"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        }
      />

      {/* Experiment Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {EXPERIMENTS.map((exp) => (
          <button
            key={exp.id}
            onClick={() => handleSelectExperiment(exp.id)}
            className={`text-left rounded-lg border p-2.5 transition ${
              kind === exp.id
                ? "bg-cyan-500/12 border-cyan-400/50 text-cyan-100"
                : "bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
            }`}
          >
            <div className="text-xs font-semibold">{exp.label}</div>
            <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
              {exp.desc}
            </div>
          </button>
        ))}
      </div>

      {/* Dual Canvases */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="lab-panel overflow-hidden">
          <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-800/80">
            <span className="text-[11px] font-mono uppercase tracking-wider text-amber-300">
              Rotating Frame (Deck View)
            </span>
            <span className="text-[10px] font-mono text-slate-400">
              ẍ = ω²x + 2ωẏ · ÿ = ω²y − 2ωẋ
            </span>
          </div>
          <canvas ref={rotCanvasRef} className="w-full h-[320px] block" />
        </div>

        <div className="lab-panel overflow-hidden">
          <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-800/80">
            <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
              Inertial Frame (External View)
            </span>
            <span className="text-[10px] font-mono text-slate-400">
              a_inertial = 0 (Constant Velocity)
            </span>
          </div>
          <canvas ref={inertCanvasRef} className="w-full h-[320px] block" />
        </div>
      </div>

      {/* Playback bar + Launch controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lab-panel p-4 lg:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 px-3 py-1.5 text-xs font-mono text-cyan-200 hover:bg-cyan-500/30 transition"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playing ? "Pause" : "Play"}
            </button>
            <button
              onClick={() => setProgress(0)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-300 hover:text-white transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <div className="flex items-center gap-1 ml-auto text-[10px] font-mono text-slate-400">
              <span>Speed:</span>
              {[0.5, 1, 2].map((s) => (
                <button
                  key={s}
                  onClick={() => setPlaybackSpeed(s)}
                  className={`px-2 py-0.5 rounded border ${
                    playbackSpeed === s
                      ? "bg-slate-700 border-slate-500 text-white"
                      : "border-slate-800 text-slate-400"
                  }`}
                >
                  {s}×
                </button>
              ))}
            </div>
          </div>

          <LabSlider
            label="Time Scrubber"
            value={progress}
            min={0}
            max={1}
            step={0.005}
            displayValue={`${currentPoint.t.toFixed(2)} / ${sim.impactTime.toFixed(2)}`}
            unit="s"
            accent="#f59e0b"
            onChange={(v) => {
              setPlaying(false);
              setProgress(v);
            }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
            <LabSlider
              label="Release Height"
              value={expConfig.releaseHeight}
              min={0.5}
              max={Math.min(10, Math.max(2, params.radius * 0.45))}
              step={0.1}
              unit="m"
              accent="#818cf8"
              onChange={(releaseHeight) =>
                setExpConfig((c) => ({ ...c, releaseHeight }))
              }
            />
            <LabSlider
              label="Launch Speed"
              value={expConfig.launchSpeed}
              min={0}
              max={20}
              step={0.5}
              unit="m/s"
              accent="#22d3ee"
              onChange={(launchSpeed) =>
                setExpConfig((c) => ({ ...c, launchSpeed, kind: "custom" }))
              }
            />
            <LabSlider
              label="Launch Angle"
              value={expConfig.launchAngleDeg}
              min={-85}
              max={85}
              step={1}
              unit="°"
              sublabel="+pro / −anti"
              accent="#10b981"
              onChange={(launchAngleDeg) =>
                setExpConfig((c) => ({ ...c, launchAngleDeg, kind: "custom" }))
              }
            />
          </div>
        </div>

        {/* Live numerical telemetry & RK4 verification */}
        <div className="lab-panel p-4 flex flex-col justify-between gap-2.5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
            Trajectory Telemetry & RK4 Check
          </div>
          <div className="space-y-2 text-xs font-mono">
            <div className="flex justify-between">
              <span className="text-slate-400">Flight Time</span>
              <span className="text-slate-100 tabular-nums">{sim.impactTime.toFixed(3)} s</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Floor Deflection (RK4)</span>
              <span className="text-amber-300 tabular-nums">
                {(sim.arcDeflection * 100).toFixed(2)} cm
              </span>
            </div>
            {kind === "drop" && (
              <div className="flex justify-between">
                <span className="text-slate-400">1st-Order Analytic</span>
                <span className="text-slate-300 tabular-nums">
                  {(sim.analyticalDeflection * 100).toFixed(2)} cm
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-400">Peak Height</span>
              <span className="text-slate-100 tabular-nums">{sim.maxHeight.toFixed(2)} m</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Peak Coriolis Load</span>
              <span className="text-amber-300 tabular-nums">
                {sim.maxCoriolisAccel.toFixed(2)} m/s² ({sim.maxCoriolisG.toFixed(3)} g)
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-800 pt-2">
              <span className="text-slate-400">Max RK4 vs Exact Error</span>
              <span className="text-emerald-400 tabular-nums">
                {sim.maxRk4Error.toExponential(2)} m
              </span>
            </div>
          </div>
          <div className="text-[10px] text-slate-500 leading-relaxed">
            {sim.hitFloor
              ? "Negative arc offset means the object lands anti-spin (trailing behind the floor mark)."
              : "Trajectory remained airborne through the simulation horizon."}
          </div>
        </div>
      </div>
    </div>
  );
}
