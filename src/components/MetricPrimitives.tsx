"use client";

import React from "react";
import { tierColor, tierLabel, type ComfortTier } from "@/lib/physics";

export function StatusBadge({
  tier,
  compact = false,
}: {
  tier: ComfortTier;
  compact?: boolean;
}) {
  const color = tierColor(tier);
  const label = compact
    ? tier === "optimal"
      ? "OPTIMAL"
      : tier === "tolerable"
        ? "TOLERABLE"
        : tier === "caution"
          ? "CAUTION"
          : "UNSAFE"
    : tierLabel(tier);

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-mono font-medium tracking-wider uppercase border"
      style={{
        color,
        borderColor: `${color}44`,
        backgroundColor: `${color}14`,
      }}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}` }}
      />
      {label}
    </span>
  );
}

export function LabSlider({
  label,
  value,
  min,
  max,
  step,
  unit,
  displayValue,
  accent = "#22d3ee",
  onChange,
  sublabel,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  displayValue?: string;
  accent?: string;
  onChange: (val: number) => void;
  sublabel?: string;
}) {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <span className="text-xs font-medium text-slate-300">{label}</span>
          {sublabel && (
            <span className="ml-1.5 text-[10px] font-mono text-slate-500">
              {sublabel}
            </span>
          )}
        </div>
        <span
          className="text-xs font-mono font-semibold tabular-nums"
          style={{ color: accent }}
        >
          {displayValue ?? value.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)}
          {unit ? ` ${unit}` : ""}
        </span>
      </div>
      <div className="relative flex items-center">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="lab-slider"
          style={
            {
              "--thumb-color": accent,
              background: `linear-gradient(90deg, ${accent} ${pct}%, rgba(148,163,184,0.18) ${pct}%)`,
            } as React.CSSProperties
          }
        />
      </div>
      <div className="flex justify-between text-[10px] font-mono text-slate-500 tabular-nums">
        <span>
          {min}
          {unit ? ` ${unit}` : ""}
        </span>
        <span>
          {max}
          {unit ? ` ${unit}` : ""}
        </span>
      </div>
    </div>
  );
}

export function TelemetryCard({
  label,
  value,
  unit,
  subtext,
  accent = "#22d3ee",
  tier,
}: {
  label: string;
  value: string;
  unit?: string;
  subtext?: string;
  accent?: string;
  tier?: ComfortTier;
}) {
  const effectiveColor = tier ? tierColor(tier) : accent;
  return (
    <div className="lab-panel lab-panel-hover p-3.5 flex flex-col justify-between gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
          {label}
        </span>
        {tier && (
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{
              backgroundColor: effectiveColor,
              boxShadow: `0 0 8px ${effectiveColor}`,
            }}
            title={tierLabel(tier)}
          />
        )}
      </div>
      <div className="flex items-baseline gap-1.5">
        <span
          className="font-mono text-2xl font-semibold tracking-tight tabular-nums leading-none"
          style={{ color: tier ? effectiveColor : "#f1f5f9" }}
        >
          {value}
        </span>
        {unit && (
          <span className="text-xs font-mono text-slate-400">{unit}</span>
        )}
      </div>
      {subtext && (
        <span className="text-[11px] text-slate-400 truncate">{subtext}</span>
      )}
    </div>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  right,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
      <div>
        <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-cyan-400/90 mb-1">
          {eyebrow}
        </div>
        <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-100 tracking-tight">
          {title}
        </h2>
        {description && (
          <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}
