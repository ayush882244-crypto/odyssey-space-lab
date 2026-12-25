#!/usr/bin/env python3
"""
ODYSSEY — Original Scientific Simulation & Multi-Objective Optimization Engine
==============================================================================
Academic Title:
    Design, Simulation and Optimization of a Rotating Space Habitat Using
    Artificial Gravity and Non-Inertial Reference Frame Dynamics

Author:
    Generated & executed live for the ODYSSEY Virtual Engineering Laboratory

Key Components:
    1. Exact 2D Rotating-Frame Equations of Motion with RK4 Integrator
    2. Closed-Form Inertial Chord Verification & Jacobi Energy Conservation
    3. RK4 Step-Size Halving Study (empirically verifies O(dt^4) convergence)
    4. Multi-Objective Optimization (Iso-g Utopia Knee + Pareto Dominance Front)
    5. 5,000-Crew Monte Carlo Human Anthropometry & Motion Sensitivity Analysis
    6. Structural Rim Stress & Rotational Kinetic Energy Scaling
    7. Publication-Grade 300-DPI Aerospace Visualizations (Matplotlib)

Dependencies: numpy, matplotlib (zero SciPy/pandas required)
Run:
    python3 odyssey_lab.py
"""

from __future__ import annotations

import csv
import json
import math
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon
from matplotlib.lines import Line2D
from mpl_toolkits.mplot3d import Axes3D  # noqa: F401

# ---------------------------------------------------------------------------
# Physical Constants & Output Paths
# ---------------------------------------------------------------------------
G0 = 9.80665  # Standard Earth gravity [m/s^2]
RPM_TO_RAD = (2.0 * np.pi) / 60.0
RAD_TO_RPM = 60.0 / (2.0 * np.pi)

ROOT = Path(__file__).resolve().parent
OUT_DIR = ROOT.parent / "public" / "research"
OUT_DIR.mkdir(parents=True, exist_ok=True)

# Material densities & yield strengths for hoop-stress check (thin rotating ring: sigma = rho * v_t^2)
MATERIALS = {
    "Al-7075-T6": {"rho": 2810.0, "yield_mpa": 503.0},
    "Ti-6Al-4V": {"rho": 4430.0, "yield_mpa": 880.0},
    "Carbon-Epoxy (T800)": {"rho": 1580.0, "yield_mpa": 1800.0},
}

# Classic historical & reference rotating habitat concepts
BENCHMARKS = [
    {"name": "ODYSSEY 1g (2 RPM)", "short": "ODYSSEY 1g", "R": 223.56, "rpm": 2.0, "year": "Ref"},
    {"name": "Stanford Torus", "short": "Stanford", "R": 894.26, "rpm": 1.0, "year": "1975"},
    {"name": "Mars 0.38g Optimal", "short": "Mars 0.38g", "R": 84.95, "rpm": 2.0, "year": "Ref"},
    {"name": "Compact 1g (3 RPM)", "short": "Compact 1g", "R": 99.36, "rpm": 3.0, "year": "Ref"},
    {"name": "Von Braun Wheel", "short": "Von Braun", "R": 38.0, "rpm": 3.0, "year": "1952"},
    {"name": "Nautilus-X", "short": "Nautilus-X", "R": 12.0, "rpm": 6.0, "year": "2011"},
    {"name": "Discovery (2001)", "short": "Discovery", "R": 5.8, "rpm": 5.0, "year": "1968"},
]

# ---------------------------------------------------------------------------
# Aerospace Dark Publication Theme
# ---------------------------------------------------------------------------
BG = "#06090f"
PANEL = "#0b111c"
GRID = "#1e293b"
TEXT = "#e6edf6"
MUTED = "#8b9bb4"
CYAN = "#22d3ee"
INDIGO = "#818cf8"
AMBER = "#f59e0b"
EMERALD = "#10b981"
ROSE = "#f43f5e"
ORANGE = "#fb923c"


def apply_aerospace_style() -> None:
    plt.rcParams.update(
        {
            "figure.facecolor": BG,
            "axes.facecolor": PANEL,
            "axes.edgecolor": "#334155",
            "axes.labelcolor": TEXT,
            "axes.titlecolor": TEXT,
            "axes.grid": True,
            "grid.color": GRID,
            "grid.alpha": 0.55,
            "grid.linewidth": 0.65,
            "xtick.color": MUTED,
            "ytick.color": MUTED,
            "text.color": TEXT,
            "font.family": "DejaVu Sans",
            "font.size": 9.5,
            "legend.facecolor": "#080d16",
            "legend.edgecolor": "#334155",
            "legend.labelcolor": TEXT,
            "savefig.facecolor": BG,
            "savefig.edgecolor": BG,
            "savefig.dpi": 240,
        }
    )


# ---------------------------------------------------------------------------
# Core Non-Inertial Dynamics & Exact RK4 Integrator
# ---------------------------------------------------------------------------
@dataclass
class TrajectorySummary:
    label: str
    radius_m: float
    rpm: float
    hit_floor: bool
    flight_time_s: float
    arc_deflection_cm: float
    analytic_drop_cm: float
    max_height_m: float
    max_coriolis_g: float
    max_rk4_error_m: float
    max_jacobi_rel_drift: float


def rotating_eom(state: np.ndarray, omega: float) -> np.ndarray:
    """
    Rotating-frame equations of motion (CCW spin about +z, zero external force):
        x'' = omega^2 * x + 2 * omega * y'
        y'' = omega^2 * y - 2 * omega * x'
    state = [x, y, vx, vy]
    """
    x, y, vx, vy = state
    w2 = omega * omega
    two_w = 2.0 * omega
    return np.array([vx, vy, w2 * x + two_w * vy, w2 * y - two_w * vx], dtype=np.float64)


def rk4_step(state: np.ndarray, dt: float, omega: float) -> np.ndarray:
    k1 = rotating_eom(state, omega)
    k2 = rotating_eom(state + 0.5 * dt * k1, omega)
    k3 = rotating_eom(state + 0.5 * dt * k2, omega)
    k4 = rotating_eom(state + dt * k3, omega)
    return state + (dt / 6.0) * (k1 + 2.0 * k2 + 2.0 * k3 + k4)


def jacobi_energy(state: np.ndarray, omega: float) -> float:
    """Exact conserved pseudo-energy in the steadily rotating frame."""
    x, y, vx, vy = state
    return 0.5 * (vx * vx + vy * vy) - 0.5 * (omega * omega) * (x * x + y * y)


def simulate_motion(
    radius: float,
    rpm: float,
    release_height: float,
    launch_speed: float = 0.0,
    launch_angle_deg: float = 0.0,
    dt: float = 0.002,
    max_time: float = 12.0,
    label: str = "Experiment",
) -> Tuple[Dict[str, np.ndarray], TrajectorySummary]:
    """
    Simulate free motion from (0, -(R - h)) in rotating frame and compare
    every step against the exact closed-form inertial straight-line chord.
    """
    omega = rpm * RPM_TO_RAD
    x0, y0 = 0.0, -(radius - release_height)
    ang = math.radians(launch_angle_deg)
    rvx0 = launch_speed * math.sin(ang)  # +x = pro-spin
    rvy0 = launch_speed * math.cos(ang)  # +y = upward toward hub

    # Inertial velocity at t = 0: v_i = v_rot + omega x r
    ivx0 = rvx0 - omega * y0
    ivy0 = rvy0 + omega * x0

    state = np.array([x0, y0, rvx0, rvy0], dtype=np.float64)
    e0 = jacobi_energy(state, omega)

    t_list, rx_list, ry_list = [0.0], [x0], [y0]
    ix_list, iy_list = [x0], [y0]
    h_list, arc_list = [release_height], [0.0]
    err_list, edrift_list = [0.0], [0.0]
    cor_g_list = [2.0 * omega * math.hypot(rvx0, rvy0) / G0]

    t = 0.0
    hit_floor = False
    n_steps = int(math.ceil(max_time / dt))

    for _ in range(n_steps):
        prev = state.copy()
        prev_t = t
        state = rk4_step(state, dt, omega)
        t += dt

        r_now = math.hypot(state[0], state[1])
        if t > 0.02 and r_now >= radius:
            # High-precision RK4 bisection to locate exact floor contact ||r(t)|| = R
            lo, hi = 0.0, dt
            best_s = state
            for _ in range(28):
                mid = 0.5 * (lo + hi)
                s_mid = rk4_step(prev, mid, omega)
                if math.hypot(s_mid[0], s_mid[1]) >= radius:
                    hi = mid
                    best_s = s_mid
                else:
                    lo = mid
            state = best_s
            t = prev_t + hi
            hit_floor = True

        ix = x0 + ivx0 * t
        iy = y0 + ivy0 * t
        cos_t, sin_t = math.cos(omega * t), math.sin(omega * t)
        exact_rx = ix * cos_t + iy * sin_t
        exact_ry = -ix * sin_t + iy * cos_t

        err = math.hypot(state[0] - exact_rx, state[1] - exact_ry)
        e_now = jacobi_energy(state, omega)
        rel_drift = abs(e_now - e0) / max(1.0, abs(e0))

        h_floor = max(0.0, radius - math.hypot(state[0], state[1]))
        arc_off = math.atan2(state[0], -state[1]) * radius
        cor_g = (2.0 * omega * math.hypot(state[2], state[3])) / G0

        t_list.append(t)
        rx_list.append(state[0])
        ry_list.append(state[1])
        ix_list.append(ix)
        iy_list.append(iy)
        h_list.append(h_floor)
        arc_list.append(arc_off)
        err_list.append(err)
        edrift_list.append(rel_drift)
        cor_g_list.append(cor_g)

        if hit_floor:
            break

    data = {
        "t": np.array(t_list),
        "rx": np.array(rx_list),
        "ry": np.array(ry_list),
        "ix": np.array(ix_list),
        "iy": np.array(iy_list),
        "height": np.array(h_list),
        "arc": np.array(arc_list),
        "error": np.array(err_list),
        "energy_drift": np.array(edrift_list),
        "coriolis_g": np.array(cor_g_list),
    }

    analytic_cm = -((2.0 * math.sqrt(2.0)) / 3.0) * release_height * math.sqrt(
        release_height / radius
    ) * 100.0

    summary = TrajectorySummary(
        label=label,
        radius_m=round(radius, 3),
        rpm=round(rpm, 3),
        hit_floor=hit_floor,
        flight_time_s=round(float(data["t"][-1]), 5),
        arc_deflection_cm=round(float(data["arc"][-1] * 100.0), 4),
        analytic_drop_cm=round(analytic_cm, 4),
        max_height_m=round(float(np.max(data["height"])), 4),
        max_coriolis_g=round(float(np.max(data["coriolis_g"])), 5),
        max_rk4_error_m=float(np.max(data["error"])),
        max_jacobi_rel_drift=float(np.max(data["energy_drift"])),
    )
    return data, summary


def run_rk4_convergence_study() -> List[Dict[str, float]]:
    """Verify O(dt^4) convergence using step-size halving on a strong-Coriolis toss."""
    R, rpm, h, v0 = 12.0, 6.0, 1.5, 6.0
    omega = rpm * RPM_TO_RAD
    t_end = 1.2
    x0, y0 = 0.0, -(R - h)
    rvx0, rvy0 = 0.0, v0
    ivx0, ivy0 = rvx0 - omega * y0, rvy0

    ix_ex = x0 + ivx0 * t_end
    iy_ex = y0 + ivy0 * t_end
    cos_t, sin_t = math.cos(omega * t_end), math.sin(omega * t_end)
    exact_x = ix_ex * cos_t + iy_ex * sin_t
    exact_y = -ix_ex * sin_t + iy_ex * cos_t

    dts = [0.2, 0.1, 0.05, 0.025, 0.0125, 0.00625]
    rows: List[Dict[str, float]] = []
    prev_err = None
    prev_dt = None

    for dt in dts:
        steps = int(round(t_end / dt))
        s = np.array([x0, y0, rvx0, rvy0], dtype=np.float64)
        for _ in range(steps):
            s = rk4_step(s, dt, omega)
        err = math.hypot(s[0] - exact_x, s[1] - exact_y)
        order = (
            math.log(prev_err / max(err, 1e-16)) / math.log(prev_dt / dt)
            if prev_err is not None and prev_dt is not None
            else None
        )
        rows.append({"dt": dt, "steps": steps, "pos_error_m": err, "observed_order": order})
        prev_err, prev_dt = err, dt

    return rows


# ---------------------------------------------------------------------------
# Multi-Objective Optimization & Structural Check
# ---------------------------------------------------------------------------
def evaluate_point(
    R: float, rpm: float, h: float = 1.8, vw: float = 1.4, head_turn: float = 1.2
) -> Dict[str, float]:
    omega = rpm * RPM_TO_RAD
    vt = omega * R
    ac = omega * omega * R
    g_floor = ac / G0
    grad_pct = (h / R) * 100.0
    cor_ratio = (2.0 * vw) / max(1e-6, vt)
    cor_pct = cor_ratio * 100.0
    vest_deg_s2 = math.degrees(omega * head_turn)
    drop_cm = ((2.0 * math.sqrt(2.0)) / 3.0) * h * math.sqrt(h / R) * 100.0
    ek_kj_per_kg = 0.5 * vt * vt / 1000.0  # rotational kinetic energy density
    # Thin rotating ring hoop stress (Ti-6Al-4V baseline)
    hoop_ti_mpa = (MATERIALS["Ti-6Al-4V"]["rho"] * vt * vt) / 1e6
    hoop_cf_mpa = (MATERIALS["Carbon-Epoxy (T800)"]["rho"] * vt * vt) / 1e6
    return {
        "R": R,
        "rpm": rpm,
        "omega": omega,
        "vt": vt,
        "g_floor": g_floor,
        "grad_pct": grad_pct,
        "cor_pct": cor_pct,
        "vest_deg_s2": vest_deg_s2,
        "drop_cm": drop_cm,
        "ek_kj_per_kg": ek_kj_per_kg,
        "hoop_ti_mpa": hoop_ti_mpa,
        "hoop_cf_mpa": hoop_cf_mpa,
        "circumference_m": 2.0 * np.pi * R,
    }


def compute_iso_g_pareto(target_g: float = 1.0, n_pts: int = 120) -> Tuple[List[Dict[str, float]], Dict[str, float]]:
    """
    Sweep exact iso-g manifold R(omega) = target_g * g0 / omega^2 over [0.8, 7.0] RPM.
    Find the Utopia-Point knee minimizing normalized distance across:
      f1 = head-to-foot gradient (%)
      f2 = walking Coriolis ratio (%)
      f3 = log-scaled habitat radius (structural proxy)
    """
    rpms = np.linspace(0.8, 7.0, n_pts)
    pts: List[Dict[str, float]] = []
    for rpm in rpms:
        omega = float(rpm) * RPM_TO_RAD
        R = (target_g * G0) / (omega * omega)
        if 5.0 <= R <= 1600.0:
            pts.append(evaluate_point(R, float(rpm)))

    # Normalize objectives to [0, 1] and pick minimum weighted Euclidean distance to utopia (0,0,0)
    grads = np.array([p["grad_pct"] for p in pts])
    cors = np.array([p["cor_pct"] for p in pts])
    r_log = np.array([math.log10(p["R"]) for p in pts])

    g_norm = (grads - grads.min()) / max(1e-9, grads.max() - grads.min())
    c_norm = (cors - cors.min()) / max(1e-9, cors.max() - cors.min())
    r_norm = (r_log - r_log.min()) / max(1e-9, r_log.max() - r_log.min())

    # Equal human-comfort emphasis vs structural compactness (0.35 / 0.35 / 0.30)
    dist = np.sqrt(0.35 * g_norm**2 + 0.35 * c_norm**2 + 0.30 * r_norm**2)
    best_idx = int(np.argmin(dist))
    for i, p in enumerate(pts):
        p["utopia_dist"] = float(dist[i])
    return pts, pts[best_idx]


def run_monte_carlo(n_samples: int = 5000, seed: int = 42) -> Dict[str, Dict[str, float]]:
    """
    Monte Carlo crew anthropometry & motion study (N=5,000 simulated crew members).
    Stature h ~ N(1.72, 0.095 m), walk speed v_w ~ N(1.38, 0.22 m/s),
    head turn rate ~ N(1.20, 0.28 rad/s).
    """
    rng = np.random.default_rng(seed)
    h = np.clip(rng.normal(1.72, 0.095, n_samples), 1.45, 2.08)
    vw = np.clip(rng.normal(1.38, 0.22, n_samples), 0.55, 2.40)
    ht = np.clip(rng.normal(1.20, 0.28, n_samples), 0.35, 2.60)

    configs = {
        "Nautilus-X (12m, 6 RPM)": (12.0, 6.0),
        "Compact 1g (99.4m, 3 RPM)": (99.36, 3.0),
        "ODYSSEY 1g (223.6m, 2 RPM)": (223.56, 2.0),
        "Stanford Torus (894m, 1 RPM)": (894.26, 1.0),
    }

    results: Dict[str, Dict[str, float]] = {}
    for name, (R, rpm) in configs.items():
        omega = rpm * RPM_TO_RAD
        vt = omega * R
        grad = (h / R) * 100.0
        cor = (2.0 * vw / vt) * 100.0
        vest = np.degrees(omega * ht)
        # Strict optimal comfort probability: grad <= 6%, cor <= 15%, vest <= 20 deg/s^2
        p_opt = float(np.mean((grad <= 6.0) & (cor <= 15.0) & (vest <= 20.0)) * 100.0)
        results[name] = {
            "R": R,
            "rpm": rpm,
            "grad_mean": round(float(grad.mean()), 3),
            "grad_p95": round(float(np.percentile(grad, 95)), 3),
            "cor_mean": round(float(cor.mean()), 3),
            "cor_p95": round(float(np.percentile(cor, 95)), 3),
            "vest_p95": round(float(np.percentile(vest, 95)), 2),
            "comfort_prob_pct": round(p_opt, 2),
            "_grad_samples": grad,
            "_cor_samples": cor,
        }
    return results


# ---------------------------------------------------------------------------
# Publication-Grade Figures (300/240 DPI Dark Aerospace Aesthetic)
# ---------------------------------------------------------------------------
def plot_fig1_design_map(utopia_1g: Dict[str, float]) -> None:
    fig, ax = plt.subplots(figsize=(10.5, 6.4))

    # Tolerable envelope: R >= 12, rpm <= 4, g in [0.16, 1.25]
    r_tol = np.geomspace(12, 1200, 60)
    low_tol = np.clip(np.sqrt(0.16 * G0 / r_tol) * RAD_TO_RPM, 0.5, 4.0)
    hi_tol = np.clip(np.sqrt(1.25 * G0 / r_tol) * RAD_TO_RPM, 0.5, 4.0)
    poly_tol = np.vstack([np.column_stack([r_tol, low_tol]), np.column_stack([r_tol[::-1], hi_tol[::-1]])])
    ax.add_patch(Polygon(poly_tol, closed=True, facecolor=CYAN, alpha=0.10, edgecolor=CYAN, lw=1.0, ls="--", label="Tolerable (≤4 RPM, Δg≤15%)"))

    # Optimal envelope: R >= 30, rpm <= 2, g in [0.30, 1.05]
    r_opt = np.geomspace(30, 1200, 60)
    low_opt = np.clip(np.sqrt(0.30 * G0 / r_opt) * RAD_TO_RPM, 0.5, 2.0)
    hi_opt = np.clip(np.sqrt(1.05 * G0 / r_opt) * RAD_TO_RPM, 0.5, 2.0)
    poly_opt = np.vstack([np.column_stack([r_opt, low_opt]), np.column_stack([r_opt[::-1], hi_opt[::-1]])])
    ax.add_patch(Polygon(poly_opt, closed=True, facecolor=EMERALD, alpha=0.18, edgecolor=EMERALD, lw=1.3, label="Optimal (≤2 RPM, Δg≤6%)"))

    # Iso-g curves
    rpms = np.linspace(0.55, 8.0, 200)
    iso_specs = [
        (0.165, "0.165g Moon", "#94a3b8", 1.3, 5.2),
        (0.38, "0.38g Mars", ORANGE, 1.6, 4.2),
        (0.70, "0.70g Sub-Earth", INDIGO, 1.6, 3.35),
        (1.00, "1.00g Earth", CYAN, 2.5, 2.55),
    ]
    for g, lbl, col, lw, lbl_rpm in iso_specs:
        R_iso = (g * G0) / ((rpms * RPM_TO_RAD) ** 2)
        mask = (R_iso >= 5) & (R_iso <= 1200)
        ax.plot(R_iso[mask], rpms[mask], color=col, lw=lw, alpha=0.95)
        r_lbl = (g * G0) / ((lbl_rpm * RPM_TO_RAD) ** 2)
        if 6 < r_lbl < 950:
            ax.text(
                r_lbl * 1.07,
                lbl_rpm + 0.16,
                lbl,
                color=col,
                fontsize=8.5,
                fontweight="bold",
                bbox=dict(boxstyle="round,pad=0.18", facecolor=BG, edgecolor="none", alpha=0.78),
            )

    # Benchmark concepts
    for b in BENCHMARKS:
        ha = "right" if b["R"] > 500 else "left"
        dx = 0.88 if ha == "right" else 1.12
        dy = -0.34 if b["short"] == "ODYSSEY 1g" else 0.10
        ax.scatter(b["R"], b["rpm"], s=42, color="#f8fafc", edgecolor=BG, linewidth=1.2, zorder=6)
        ax.text(
            b["R"] * dx,
            b["rpm"] + dy,
            f"{b['short']} ({b['year']})",
            color="#cbd5e1",
            fontsize=8,
            ha=ha,
            va="center",
            bbox=dict(boxstyle="round,pad=0.14", facecolor=BG, edgecolor="none", alpha=0.7),
        )

    # Utopia optimal star
    ax.scatter(
        utopia_1g["R"],
        utopia_1g["rpm"],
        s=240,
        marker="*",
        color=AMBER,
        edgecolor="#fef3c7",
        linewidth=0.9,
        zorder=8,
        label=f"1g Utopia Knee (R={utopia_1g['R']:.1f}m, {utopia_1g['rpm']:.2f} RPM)",
    )

    # Hall 2 RPM & 30m gradient reference lines
    ax.axhline(2.0, color=EMERALD, ls=":", lw=1.0, alpha=0.6)
    ax.axvline(30.0, color=INDIGO, ls=":", lw=1.0, alpha=0.55)
    ax.text(31.5, 7.45, "Δg/g = 6%\n(R = 30 m)", color=INDIGO, fontsize=7.5, va="top")

    ax.set_xscale("log")
    ax.set_xlim(5, 1200)
    ax.set_ylim(0.5, 8.0)
    ax.set_xticks([5, 10, 20, 30, 50, 100, 200, 500, 1000])
    ax.get_xaxis().set_major_formatter(matplotlib.ticker.ScalarFormatter())
    ax.set_xlabel("Habitat Floor Radius  R  [m, log scale]", fontsize=10.5)
    ax.set_ylabel("Angular Velocity  N  [RPM]", fontsize=10.5)
    ax.set_title(
        "ODYSSEY Design Space — Artificial Gravity Comfort Envelopes & Iso-g Contours",
        fontsize=12.5,
        fontweight="bold",
        pad=12,
    )
    ax.legend(loc="upper right", fontsize=8.3, framealpha=0.92)
    fig.tight_layout()
    fig.savefig(OUT_DIR / "fig1_comfort_design_map.png")
    plt.close(fig)


def plot_fig2_coriolis_dual(
    drop_opt: Dict[str, np.ndarray],
    drop_naut: Dict[str, np.ndarray],
    toss_naut: Dict[str, np.ndarray],
    pro_naut: Dict[str, np.ndarray],
    anti_naut: Dict[str, np.ndarray],
) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(11.6, 5.2))

    # Left: Rotating Deck Local View comparing Optimal vs Compact trajectories
    ax = axes[0]
    ax.plot(drop_opt["arc"] * 100, drop_opt["height"], color=EMERALD, lw=2.3, label=f"ODYSSEY 1g Drop (Δs={drop_opt['arc'][-1]*100:.1f} cm)")
    ax.plot(drop_naut["arc"] * 100, drop_naut["height"], color=AMBER, lw=2.3, label=f"Nautilus-X Drop (Δs={drop_naut['arc'][-1]*100:.1f} cm)")
    ax.plot(toss_naut["arc"] * 100, toss_naut["height"], color=CYAN, lw=2.0, ls="--", label=f"Vertical Toss (Δs=+{toss_naut['arc'][-1]*100:.1f} cm)")
    ax.plot(pro_naut["arc"] * 100, pro_naut["height"], color=INDIGO, lw=1.8, alpha=0.95, label=f"Pro-Spin Throw (+{pro_naut['arc'][-1]*100:.0f} cm)")
    ax.plot(anti_naut["arc"] * 100, anti_naut["height"], color=ROSE, lw=1.8, alpha=0.95, label=f"Anti-Spin Throw ({anti_naut['arc'][-1]*100:.0f} cm)")
    ax.set_xlim(min(float(anti_naut["arc"].min()), -4.0) * 108, max(float(pro_naut["arc"].max()), 5.5) * 108)
    ax.axvline(0, color="#64748b", ls=":", lw=1.1)
    ax.axhline(0, color=INDIGO, lw=2.2)
    ax.set_xlabel("Rim Arc Offset Δs  [cm]  (− Anti-Spin / + Pro-Spin)")
    ax.set_ylabel("Height Above Habitat Floor  [m]")
    ax.set_title("Rotating Reference Frame (Local Deck View)", fontweight="bold")
    ax.legend(loc="upper right", fontsize=7.6, framealpha=0.92)

    # Right: Inertial Frame Straight-Line Chords (Nautilus-X R = 12 m)
    ax = axes[1]
    R = 12.0
    ang = np.linspace(0, 2 * np.pi, 240)
    ax.plot(R * np.cos(ang), R * np.sin(ang), color=CYAN, lw=1.8, alpha=0.65, label="Habitat Rim (R = 12 m)")
    ax.plot(drop_naut["ix"], drop_naut["iy"], color=AMBER, lw=2.3, label="Free-Fall Inertial Chord")
    ax.plot(toss_naut["ix"], toss_naut["iy"], color=CYAN, lw=2.2, ls="--", label="Vertical Toss Inertial Chord")
    ax.plot(pro_naut["ix"], pro_naut["iy"], color=INDIGO, lw=1.9, label="Pro-Spin Chord")
    ax.plot(anti_naut["ix"], anti_naut["iy"], color=ROSE, lw=1.9, label="Anti-Spin Chord")
    ax.scatter([0], [0], s=32, color="#94a3b8", zorder=5)
    ax.scatter([drop_naut["ix"][0]], [drop_naut["iy"][0]], s=46, color="#f8fafc", edgecolor=BG, zorder=6, label="Release Point")
    ax.set_aspect("equal", "box")
    ax.set_xlim(-14.2, 14.2)
    ax.set_ylim(-14.2, 14.2)
    ax.set_xlabel("Inertial X  [m]")
    ax.set_ylabel("Inertial Y  [m]")
    ax.set_title("Inertial Reference Frame (F_net = 0 Straight Chords)", fontweight="bold")
    ax.legend(loc="upper right", fontsize=7.5, framealpha=0.92)

    fig.suptitle(
        "Non-Inertial Coriolis Dynamics — Exact RK4 Integration vs. Straight Inertial Motion",
        fontsize=12.5,
        fontweight="bold",
        y=0.99,
    )
    fig.tight_layout(rect=[0, 0, 1, 0.95])
    fig.savefig(OUT_DIR / "fig2_coriolis_dual_frame.png")
    plt.close(fig)


def plot_fig3_pareto_scaling(pareto_pts: List[Dict[str, float]], utopia: Dict[str, float]) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(11.6, 5.1))

    grads = np.array([p["grad_pct"] for p in pareto_pts])
    cors = np.array([p["cor_pct"] for p in pareto_pts])
    rs = np.array([p["R"] for p in pareto_pts])
    rpms = np.array([p["rpm"] for p in pareto_pts])

    # Panel 1: Pareto front colored by log10(R)
    ax = axes[0]
    sc = ax.scatter(grads, cors, c=rs, cmap="cool", s=34, norm=matplotlib.colors.LogNorm(vmin=15, vmax=1500), zorder=4)
    ax.plot(grads, cors, color=CYAN, lw=1.0, alpha=0.45, zorder=3)
    ax.scatter(
        utopia["grad_pct"],
        utopia["cor_pct"],
        s=220,
        marker="*",
        color=AMBER,
        edgecolor="#fef3c7",
        zorder=7,
        label=f"Utopia Knee: R={utopia['R']:.0f}m, {utopia['rpm']:.2f} RPM",
    )
    cbar = fig.colorbar(sc, ax=ax, pad=0.02)
    cbar.set_label("Floor Radius R [m]", color=TEXT, fontsize=8.5)
    cbar.ax.yaxis.set_tick_params(color=MUTED)
    plt.setp(plt.getp(cbar.ax.axes, "yticklabels"), color=MUTED)
    ax.set_xlabel("Head-to-Foot Gravity Gradient  Δg/g = h/R  [%]")
    ax.set_ylabel("Walking Coriolis Ratio  2ωv / a_c  [%]")
    ax.set_title("Pareto Trade-Off Front (Exact 1.00 g Manifold)", fontweight="bold")
    ax.legend(loc="upper left", fontsize=8.2)

    # Panel 2: Exact Iso-g Analytical Scaling Laws
    ax = axes[1]
    ax.plot(rpms, grads, color=INDIGO, lw=2.4, label="Gradient Δg/g  (∝ ω²)")
    ax.plot(rpms, cors, color=AMBER, lw=2.4, label="Walking Coriolis  (∝ ω)")
    ax.axvline(2.0, color=EMERALD, ls="--", lw=1.2, alpha=0.85, label="Hall Optimal Limit (2.0 RPM)")
    ax.axvline(utopia["rpm"], color=CYAN, ls=":", lw=1.3, alpha=0.9, label=f"Utopia Knee ({utopia['rpm']:.2f} RPM)")
    ax.set_xlabel("Spin Rate  N  [RPM]")
    ax.set_ylabel("Discomfort Metric  [%]")
    ax.set_ylim(0, max(35, min(55, float(max(grads.max(), cors.max())) * 1.05)))
    ax.set_title("Exact Iso-1.0g Scaling Laws vs. Spin Rate", fontweight="bold")
    ax.legend(loc="upper left", fontsize=8.2)

    fig.suptitle(
        "Multi-Objective Optimization — Minimizing Gravity Gradient & Coriolis Effects at 1.0 g",
        fontsize=12.5,
        fontweight="bold",
        y=0.99,
    )
    fig.tight_layout(rect=[0, 0, 1, 0.95])
    fig.savefig(OUT_DIR / "fig3_pareto_scaling.png")
    plt.close(fig)


def plot_fig4_monte_carlo(mc: Dict[str, Dict[str, float]]) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(11.6, 5.0))
    colors = [ROSE, INDIGO, EMERALD, CYAN]

    for idx, (name, res) in enumerate(mc.items()):
        c = colors[idx % len(colors)]
        axes[0].hist(res["_grad_samples"], bins=36, density=True, histtype="stepfilled", alpha=0.22, color=c)
        axes[0].hist(res["_grad_samples"], bins=36, density=True, histtype="step", lw=1.8, color=c, label=f"{name}  (P95={res['grad_p95']:.2f}%)")
        axes[1].hist(res["_cor_samples"], bins=36, density=True, histtype="stepfilled", alpha=0.22, color=c)
        axes[1].hist(res["_cor_samples"], bins=36, density=True, histtype="step", lw=1.8, color=c, label=f"{name}  (P95={res['cor_p95']:.1f}%)")

    axes[0].axvline(6.0, color=EMERALD, ls="--", lw=1.3, label="6% Optimal Limit")
    axes[1].axvline(15.0, color=EMERALD, ls="--", lw=1.3, label="15% Optimal Limit")

    axes[0].set_xlabel("Head-to-Foot Gravity Gradient  Δg/g  [%]")
    axes[0].set_ylabel("Probability Density")
    axes[0].set_title("Stature Variability Impact (h ~ N(1.72, 0.095 m))", fontweight="bold")
    axes[0].legend(fontsize=7.3, loc="upper right")

    axes[1].set_xlabel("Walking Coriolis Ratio  2ωv / a_c  [%]")
    axes[1].set_ylabel("Probability Density")
    axes[1].set_title("Walking Speed Impact (v_w ~ N(1.38, 0.22 m/s))", fontweight="bold")
    axes[1].legend(fontsize=7.3, loc="upper right")

    fig.suptitle(
        "Monte Carlo Human-Factors Sensitivity Study  (N = 5,000 Simulated Crew Members)",
        fontsize=12.5,
        fontweight="bold",
        y=0.99,
    )
    fig.tight_layout(rect=[0, 0, 1, 0.95])
    fig.savefig(OUT_DIR / "fig4_monte_carlo_physiology.png")
    plt.close(fig)


def plot_fig5_rk4_verification(conv_rows: List[Dict[str, float]], toss_data: Dict[str, np.ndarray]) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(11.6, 4.9))

    dts = np.array([r["dt"] for r in conv_rows])
    errs = np.array([r["pos_error_m"] for r in conv_rows])

    # Fit log-log slope (empirical convergence order)
    slope, intercept = np.polyfit(np.log10(dts), np.log10(errs), 1)
    ref_line = (10 ** intercept) * (dts ** 4) * (errs[0] / ((10 ** intercept) * (dts[0] ** 4)))

    ax = axes[0]
    ax.loglog(dts, errs, "o-", color=CYAN, lw=2.3, ms=7, label=f"Measured RK4 Error (slope = {slope:.3f})")
    ax.loglog(dts, ref_line, "--", color=AMBER, lw=1.6, label="Theoretical O(Δt⁴) Reference")
    ax.set_xlabel("Time Step  Δt  [s, log scale]")
    ax.set_ylabel("Position Error vs. Exact Chord  [m, log scale]")
    ax.set_title("RK4 Empirical Order-of-Accuracy Verification", fontweight="bold")
    ax.legend(loc="lower right", fontsize=8.3)

    ax = axes[1]
    ax.semilogy(toss_data["t"], np.maximum(toss_data["energy_drift"], 1e-16), color=EMERALD, lw=2.0, label="Jacobi Energy Drift |ΔE / E₀|")
    ax.semilogy(toss_data["t"], np.maximum(toss_data["error"], 1e-16), color=INDIGO, lw=2.0, ls="--", label="Trajectory Error ||r_RK4 − r_exact|| [m]")
    ax.set_xlabel("Simulation Time  t  [s]")
    ax.set_ylabel("Relative Drift / Absolute Error  [log scale]")
    ax.set_title("Energy Drift & Exact Error (Nautilus-X Toss)", fontweight="bold")
    ax.legend(loc="lower right", fontsize=8.1)

    fig.suptitle(
        "Numerical Validation — 4th-Order Runge-Kutta Solver & Jacobi Invariant Conservation",
        fontsize=12.5,
        fontweight="bold",
        y=0.99,
    )
    fig.tight_layout(rect=[0, 0, 1, 0.95])
    fig.savefig(OUT_DIR / "fig5_rk4_convergence.png")
    plt.close(fig)


def plot_fig6_3d_surface_and_helix(utopia_1g: Dict[str, float]) -> None:
    """
    Two-panel 3D scientific figure:
      Left:  3D Multi-Objective Comfort Score Surface over (log10(R), RPM)
      Right: 3D Rotating-Frame Coriolis Trajectory vs. Inertial Chord inside Cylinder
    """
    fig = plt.figure(figsize=(12.4, 5.6))

    # --- Panel 1: 3D Comfort Score Surface ---
    ax1 = fig.add_subplot(121, projection="3d")
    ax1.set_facecolor(PANEL)
    r_vals = np.geomspace(6.0, 1000.0, 65)
    rpm_vals = np.linspace(0.6, 8.0, 65)
    R_grid, N_grid = np.meshgrid(r_vals, rpm_vals)
    W_grid = N_grid * RPM_TO_RAD
    G_grid = (W_grid ** 2 * R_grid) / G0
    Vt_grid = W_grid * R_grid
    Grad_grid = (1.8 / R_grid) * 100.0
    Cor_grid = (2.0 * 1.4 / np.maximum(0.01, Vt_grid)) * 100.0

    # Smooth 0..100 comfort surface
    s_g = np.where(
        G_grid < 0.35,
        np.clip((G_grid - 0.05) / 0.30, 0, 1),
        np.where(G_grid > 1.05, np.clip(1.0 - (G_grid - 1.05) / 0.65, 0, 1), 1.0),
    )
    s_rpm = np.where(N_grid <= 2.0, 1.0, np.clip(1.0 - (N_grid - 2.0) / 6.0, 0, 1))
    s_grad = np.where(Grad_grid <= 2.0, 1.0, np.clip(1.0 - (Grad_grid - 2.0) / 28.0, 0, 1))
    s_vt = np.where(Vt_grid >= 10.0, 1.0, np.clip((Vt_grid - 1.5) / 8.5, 0, 1))
    s_cor = np.where(Cor_grid <= 10.0, 1.0, np.clip(1.0 - (Cor_grid - 10.0) / 85.0, 0, 1))
    Score = 100.0 * (0.25 * s_g + 0.25 * s_rpm + 0.20 * s_grad + 0.12 * s_vt + 0.18 * s_cor)

    X_log = np.log10(R_grid)
    surf = ax1.plot_surface(
        X_log,
        N_grid,
        Score,
        cmap="turbo",
        alpha=0.86,
        linewidth=0.2,
        edgecolor="#0b111c",
        antialiased=True,
    )

    # Overlay exact 1.0g Earth ridge on the 3D surface
    n_ridge = np.linspace(0.95, 7.5, 80)
    r_ridge = (1.0 * G0) / ((n_ridge * RPM_TO_RAD) ** 2)
    mask = (r_ridge >= 6.0) & (r_ridge <= 1000.0)
    n_r, r_r = n_ridge[mask], r_ridge[mask]
    w_r = n_r * RPM_TO_RAD
    vt_r = w_r * r_r
    gr_r = (1.8 / r_r) * 100.0
    co_r = (2.0 * 1.4 / vt_r) * 100.0
    sc_r = 100.0 * (
        0.25
        + 0.25 * np.where(n_r <= 2.0, 1.0, np.clip(1.0 - (n_r - 2.0) / 6.0, 0, 1))
        + 0.20 * np.where(gr_r <= 2.0, 1.0, np.clip(1.0 - (gr_r - 2.0) / 28.0, 0, 1))
        + 0.12 * np.where(vt_r >= 10.0, 1.0, np.clip((vt_r - 1.5) / 8.5, 0, 1))
        + 0.18 * np.where(co_r <= 10.0, 1.0, np.clip(1.0 - (co_r - 10.0) / 85.0, 0, 1))
    )
    ax1.plot(np.log10(r_r), n_r, sc_r + 1.5, color="#f8fafc", lw=2.5, label="Exact 1.0g Ridge", zorder=10)
    ax1.scatter(
        [math.log10(utopia_1g["R"])],
        [utopia_1g["rpm"]],
        [float(np.interp(utopia_1g["rpm"], n_r, sc_r)) + 4.5],
        color=AMBER,
        s=150,
        marker="*",
        edgecolor="#fef3c7",
        zorder=15,
        label="Utopia Knee",
    )

    ax1.set_xticks([1.0, 1.5, 2.0, 2.5, 3.0])
    ax1.set_xticklabels(["10", "32", "100", "316", "1000"])
    ax1.set_xlabel("Radius R [m]", labelpad=7, color=TEXT, fontsize=9)
    ax1.set_ylabel("Spin N [RPM]", labelpad=7, color=TEXT, fontsize=9)
    ax1.set_zlabel("Comfort Score", labelpad=6, color=TEXT, fontsize=9)
    ax1.set_title("3D Comfort Response Surface & 1.0g Ridge", fontweight="bold", pad=10, fontsize=10.5)
    ax1.view_init(elev=27, azim=-128)
    for pane in (ax1.xaxis.pane, ax1.yaxis.pane, ax1.zaxis.pane):
        pane.fill = True
        pane.set_facecolor((0.04, 0.06, 0.10, 0.85))
        pane.set_edgecolor("#1e293b")
    ax1.tick_params(colors=MUTED, labelsize=8)
    ax1.legend(loc="upper left", fontsize=7.6)

    # --- Panel 2: 3D Coriolis Throw inside Rotating Habitat Cylinder ---
    ax2 = fig.add_subplot(122, projection="3d")
    ax2.set_facecolor(PANEL)

    R_cyl, rpm_cyl = 12.0, 6.0
    omega_cyl = rpm_cyl * RPM_TO_RAD
    vz0 = 3.2  # axial throw velocity [m/s] along cylinder Z axis
    toss_data, _ = simulate_motion(R_cyl, rpm_cyl, release_height=1.2, launch_speed=5.5, launch_angle_deg=0.0, dt=0.004)
    z_traj = vz0 * toss_data["t"]

    # Translucent rotating habitat cylinder wireframe
    theta_c = np.linspace(0, 2 * np.pi, 48)
    z_c = np.linspace(0, max(float(z_traj.max()), 5.0) * 1.12, 16)
    Th, Zg = np.meshgrid(theta_c, z_c)
    ax2.plot_wireframe(
        R_cyl * np.cos(Th),
        R_cyl * np.sin(Th),
        Zg,
        color=CYAN,
        alpha=0.14,
        lw=0.6,
        rstride=2,
        cstride=3,
    )

    # Curved 3D Coriolis trajectory in rotating frame
    ax2.plot(toss_data["rx"], toss_data["ry"], z_traj, color=AMBER, lw=3.0, label="Rotating-Frame 3D Curve (RK4)")
    # Exact straight-line 3D inertial chord
    ax2.plot(toss_data["ix"], toss_data["iy"], z_traj, color=CYAN, lw=2.3, ls="--", label="Inertial 3D Straight Chord")
    ax2.scatter([toss_data["rx"][0]], [toss_data["ry"][0]], [0], color="#f8fafc", s=55, edgecolor=BG, label="Release Point")
    ax2.scatter([toss_data["rx"][-1]], [toss_data["ry"][-1]], [z_traj[-1]], color=ROSE, s=60, edgecolor=BG, label="Rotating Impact")

    ax2.set_xlabel("X [m]", labelpad=5, color=TEXT, fontsize=9)
    ax2.set_ylabel("Y [m]", labelpad=5, color=TEXT, fontsize=9)
    ax2.set_zlabel("Axial Z [m]", labelpad=5, color=TEXT, fontsize=9)
    ax2.set_title("3D Coriolis Arc vs. Inertial Chord (R = 12 m)", fontweight="bold", pad=10, fontsize=10.5)
    ax2.view_init(elev=22, azim=-58)
    for pane in (ax2.xaxis.pane, ax2.yaxis.pane, ax2.zaxis.pane):
        pane.fill = True
        pane.set_facecolor((0.04, 0.06, 0.10, 0.85))
        pane.set_edgecolor("#1e293b")
    ax2.tick_params(colors=MUTED, labelsize=8)
    ax2.legend(loc="upper left", fontsize=7.6)

    fig.suptitle(
        "ODYSSEY 3D Scientific Output — Optimization Surface & Non-Inertial Cylindrical Trajectory",
        fontsize=12.5,
        fontweight="bold",
        y=0.98,
    )
    fig.tight_layout(rect=[0, 0, 1, 0.94])
    fig.savefig(OUT_DIR / "fig6_3d_optimization_surface.png")
    plt.close(fig)


# ---------------------------------------------------------------------------
# Main Pipeline
# ---------------------------------------------------------------------------
def main() -> None:
    apply_aerospace_style()

    print("Running ODYSSEY original NumPy scientific simulation pipeline...")

    # 1. Trajectory experiments (exact RK4 vs inertial chord)
    drop_opt_data, drop_opt_sum = simulate_motion(
        223.56, 2.0, release_height=1.8, dt=0.002, label="ODYSSEY 1g Drop (223.6m, 2 RPM)"
    )
    drop_naut_data, drop_naut_sum = simulate_motion(
        12.0, 6.0, release_height=1.8, dt=0.002, label="Nautilus-X Drop (12m, 6 RPM)"
    )
    toss_naut_data, toss_naut_sum = simulate_motion(
        12.0, 6.0, release_height=1.2, launch_speed=5.5, launch_angle_deg=0.0, dt=0.002, label="Nautilus-X Vertical Toss"
    )
    pro_naut_data, pro_naut_sum = simulate_motion(
        12.0, 6.0, release_height=1.5, launch_speed=6.5, launch_angle_deg=45.0, dt=0.002, label="Nautilus-X Pro-Spin Throw"
    )
    anti_naut_data, anti_naut_sum = simulate_motion(
        12.0, 6.0, release_height=1.5, launch_speed=6.5, launch_angle_deg=-45.0, dt=0.002, label="Nautilus-X Anti-Spin Throw"
    )

    # 2. RK4 convergence verification
    conv_rows = run_rk4_convergence_study()
    dts = np.array([r["dt"] for r in conv_rows])
    errs = np.array([r["pos_error_m"] for r in conv_rows])
    measured_order = float(np.polyfit(np.log10(dts), np.log10(errs), 1)[0])

    # 3. Iso-1.0g Pareto Front & Utopia Knee
    pareto_1g, utopia_1g = compute_iso_g_pareto(target_g=1.0, n_pts=120)
    _, utopia_mars = compute_iso_g_pareto(target_g=0.38, n_pts=120)

    # 4. Monte Carlo 5,000-crew human variability study
    mc_raw = run_monte_carlo(n_samples=5000, seed=42)

    # 5. Generate all 6 publication-grade figures (including 3D surface & 3D trajectory!)
    plot_fig1_design_map(utopia_1g)
    plot_fig2_coriolis_dual(drop_opt_data, drop_naut_data, toss_naut_data, pro_naut_data, anti_naut_data)
    plot_fig3_pareto_scaling(pareto_1g, utopia_1g)
    plot_fig4_monte_carlo(mc_raw)
    plot_fig5_rk4_verification(conv_rows, toss_naut_data)
    plot_fig6_3d_surface_and_helix(utopia_1g)

    # 6. Export CSVs
    with open(OUT_DIR / "pareto_front.csv", "w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(pareto_1g[0].keys()))
        writer.writeheader()
        writer.writerows(pareto_1g)

    with open(OUT_DIR / "convergence_study.csv", "w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(conv_rows[0].keys()))
        writer.writeheader()
        writer.writerows(conv_rows)

    with open(OUT_DIR / "rk4_drop_trajectory.csv", "w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["t_s", "rot_x_m", "rot_y_m", "inert_x_m", "inert_y_m", "height_m", "arc_offset_m", "rk4_error_m", "jacobi_rel_drift"])
        step = max(1, len(drop_opt_data["t"]) // 200)
        for i in range(0, len(drop_opt_data["t"]), step):
            writer.writerow(
                [
                    f"{drop_opt_data['t'][i]:.5f}",
                    f"{drop_opt_data['rx'][i]:.6f}",
                    f"{drop_opt_data['ry'][i]:.6f}",
                    f"{drop_opt_data['ix'][i]:.6f}",
                    f"{drop_opt_data['iy'][i]:.6f}",
                    f"{drop_opt_data['height'][i]:.6f}",
                    f"{drop_opt_data['arc'][i]:.6f}",
                    f"{drop_opt_data['error'][i]:.3e}",
                    f"{drop_opt_data['energy_drift'][i]:.3e}",
                ]
            )

    # Clean JSON summary (strip numpy arrays from Monte Carlo)
    mc_clean = {
        k: {mk: mv for mk, mv in v.items() if not mk.startswith("_")}
        for k, v in mc_raw.items()
    }

    benchmark_metrics = [
        {**b, **evaluate_point(b["R"], b["rpm"])} for b in BENCHMARKS
    ]

    summary_payload = {
        "engine": "ODYSSEY Python Scientific Pipeline (Pure NumPy + Matplotlib)",
        "rk4_empirical_order": round(measured_order, 4),
        "utopia_1g": {k: round(v, 5) for k, v in utopia_1g.items()},
        "utopia_mars_038g": {k: round(v, 5) for k, v in utopia_mars.items()},
        "trajectories": [
            asdict(drop_opt_sum),
            asdict(drop_naut_sum),
            asdict(toss_naut_sum),
            asdict(pro_naut_sum),
            asdict(anti_naut_sum),
        ],
        "convergence": conv_rows,
        "monte_carlo_5000": mc_clean,
        "benchmarks": benchmark_metrics,
        "figures": [
            "fig1_comfort_design_map.png",
            "fig2_coriolis_dual_frame.png",
            "fig3_pareto_scaling.png",
            "fig4_monte_carlo_physiology.png",
            "fig5_rk4_convergence.png",
            "fig6_3d_optimization_surface.png",
        ],
    }

    with open(OUT_DIR / "odyssey_results.json", "w") as f:
        json.dump(summary_payload, f, indent=2, allow_nan=False)

    # Also save a copy of this exact script in public/research for direct browser download!
    (OUT_DIR / "odyssey_lab.py").write_text(Path(__file__).read_text(), encoding="utf-8")

    print(f"Done! Results & 5 high-DPI figures saved to: {OUT_DIR}")
    print(f"  RK4 Empirical Order       : {measured_order:.4f} (theoretical = 4.0000)")
    print(f"  1.0g Utopia Knee          : R = {utopia_1g['R']:.2f} m, N = {utopia_1g['rpm']:.2f} RPM, Δg/g = {utopia_1g['grad_pct']:.2f}%, Coriolis = {utopia_1g['cor_pct']:.2f}%")
    print(f"  0.38g Mars Utopia Knee    : R = {utopia_mars['R']:.2f} m, N = {utopia_mars['rpm']:.2f} RPM, Δg/g = {utopia_mars['grad_pct']:.2f}%, Coriolis = {utopia_mars['cor_pct']:.2f}%")
    print(f"  ODYSSEY 1g Drop (RK4)     : {drop_opt_sum.arc_deflection_cm:.3f} cm vs Analytic {drop_opt_sum.analytic_drop_cm:.3f} cm (err={drop_opt_sum.max_rk4_error_m:.2e} m)")
    print(f"  Nautilus-X Toss EnergyDr. : {toss_naut_sum.max_jacobi_rel_drift:.2e}")


if __name__ == "__main__":
    main()
