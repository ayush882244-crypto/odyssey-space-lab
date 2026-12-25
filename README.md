# ODYSSEY — Virtual Engineering Laboratory for Artificial Gravity

**Academic Title:** *Design, Simulation and Optimization of a Rotating Space Habitat Using Artificial Gravity and Non-Inertial Reference Frame Dynamics*

**Research Problem:** *How can the radius and angular velocity of a rotating space habitat be optimized to generate Earth-like artificial gravity while minimizing gravity variation and Coriolis effects?*

## Modules

1. **Overview & 3D Rotating Habitat (`HabitatViewport3D`)** — Interactive Three.js rotating torus habitat with live centrifugal gravity (`a_c`), tangential velocity (`v_t`), and Coriolis (`2ω × v`) vector overlays, orbit controls, camera presets, and toggleable **Inertial vs. Co-Rotating** reference frames.
2. **Coriolis & Dual Reference Frame Dynamics Lab (`CoriolisLab`)** — Synchronized dual 2D HTML5 Canvas simulators comparing rotating-frame curved trajectories against exact inertial straight-line chords for Free-Fall Drops, Vertical Tosses, Pro-Spin Throws, Anti-Spin Throws, and Custom Launches. Solved via **4th-order Runge-Kutta (RK4)** with real-time analytical verification error and CSV export.
3. **Comfort Envelope & Multi-Objective Optimization (`OptimizationLab`)** — Interactive log-radius vs. spin-rate comfort map with iso-gravity contours (`0.17 g`, `0.38 g`, `0.70 g`, `1.00 g`), classic Hall (1999) / Stone (1973) comfort zones, live weighted-sum solver (`w_g, w_∇, w_C, w_R`), Pareto trade-off frontier, and exact iso-g scaling curves (`Δg/g ∝ ω²`, `Coriolis ∝ ω`, `R ∝ ω⁻²`).
4. **Human Physiology & Benchmark Matrix (`PhysiologyMatrix`)** — Body-segment gravity gradient profile (feet to head), pro-spin vs. anti-spin walking apparent weight asymmetry, vestibular cross-coupled angular acceleration (`ω × θ̇`), historical habitat comparison table, and JSON report export.
5. **Theory & Mathematical Formulation (`MethodologyView`)** — Rotating-frame equations of motion, numerical RK4 integration scheme, multi-objective optimization formulation, and dynamic research synthesis.

## Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Verify

```bash
npm run typecheck
npm run build
```
