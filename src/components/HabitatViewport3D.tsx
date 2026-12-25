"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  Camera,
  Compass,
  Cylinder,
  Eye,
  Maximize2,
  Minimize2,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Users,
} from "lucide-react";
import { tierColor, type HabitatMetrics } from "@/lib/physics";

type CameraPreset = "hero" | "interior" | "spire" | "axial" | "eva";
type FrameMode = "inertial" | "corotating";
type HabitatModel = "torus" | "cylinder";

interface Props {
  metrics: HabitatMetrics;
  showVectors: boolean;
  onToggleVectors: () => void;
}

interface WalkingCrew {
  pivot: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  phase: number;
  speed: number;
  angle: number;
  zOffset: number;
}

// ---------------------------------------------------------------------------
// Procedural Canvas Textures
// ---------------------------------------------------------------------------
function createMetalHullTextures() {
  const w = 1024;
  const h = 512;
  const colorC = document.createElement("canvas");
  colorC.width = w;
  colorC.height = h;
  const ctx = colorC.getContext("2d")!;
  ctx.fillStyle = "#aeb9c7";
  ctx.fillRect(0, 0, w, h);

  const cols = 32;
  const rows = 12;
  const pw = w / cols;
  const ph = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const n = ((r * 37 + c * 53) % 44) - 22;
      const base = 165 + n;
      ctx.fillStyle = `rgb(${base}, ${base + 7}, ${base + 15})`;
      ctx.fillRect(c * pw + 1, r * ph + 1, pw - 2, ph - 2);

      // Warm golden & ice-blue station viewport window strips along mid-hull
      if ((r === 4 || r === 5 || r === 7) && (c + r) % 2 === 0) {
        for (let k = 0; k < 3; k++) {
          ctx.fillStyle = (c + k) % 3 === 0 ? "#fde68a" : (c + k) % 3 === 1 ? "#fbbf24" : "#7dd3fc";
          ctx.globalAlpha = 0.85;
          ctx.fillRect(c * pw + 4 + k * 9, r * ph + ph * 0.36, 5.5, 4.5);
        }
        ctx.globalAlpha = 1;
      }
    }
  }
  // Fine brushed streaks & darker seam shadows
  ctx.fillStyle = "rgba(15,23,42,0.18)";
  for (let r = 0; r <= rows; r++) ctx.fillRect(0, r * ph, w, 1.5);
  for (let c = 0; c <= cols; c++) ctx.fillRect(c * pw, 0, 1.5, h);

  const bumpC = document.createElement("canvas");
  bumpC.width = w;
  bumpC.height = h;
  const bctx = bumpC.getContext("2d")!;
  bctx.fillStyle = "#888888";
  bctx.fillRect(0, 0, w, h);
  bctx.strokeStyle = "#222222";
  bctx.lineWidth = 2.5;
  for (let r = 0; r <= rows; r++) {
    bctx.beginPath();
    bctx.moveTo(0, r * ph);
    bctx.lineTo(w, r * ph);
    bctx.stroke();
  }
  for (let c = 0; c <= cols; c++) {
    bctx.beginPath();
    bctx.moveTo(c * pw, 0);
    bctx.lineTo(c * pw, h);
    bctx.stroke();
  }

  const map = new THREE.CanvasTexture(colorC);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 2);

  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 2);
  return { map, bumpMap };
}

function createBuildingTexture(warm = true) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = warm ? "#d6dce5" : "#b8c7d9";
  ctx.fillRect(0, 0, 128, 256);

  for (let y = 10; y < 246; y += 16) {
    for (let x = 8; x < 120; x += 18) {
      const lit = ((x * 13 + y * 29) % 10) > 2;
      ctx.fillStyle = lit
        ? warm
          ? ((x + y) % 3 === 0 ? "#fde68a" : "#fef3c7")
          : "#bae6fd"
        : "#334155";
      ctx.fillRect(x, y, 12, 9);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createLandscapeTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  // Rich emerald parkland gradient with sunlit pastures
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#14532d");
  grad.addColorStop(0.28, "#166534");
  grad.addColorStop(0.5, "#15803d");
  grad.addColorStop(0.72, "#166534");
  grad.addColorStop(1, "#14532d");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle green farm & park patches
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = i % 3 === 0 ? "rgba(74, 222, 128, 0.22)" : i % 3 === 1 ? "rgba(22, 101, 52, 0.38)" : "rgba(187, 247, 208, 0.14)";
    ctx.fillRect((i * 71) % 1024, (i * 29) % 256, 36 + (i % 5) * 18, 22 + (i % 4) * 10);
  }
  // Curved reflective river/canal ribbon down center
  ctx.fillStyle = "#0284c7";
  ctx.fillRect(0, 114, 1024, 28);
  ctx.fillStyle = "rgba(125, 211, 252, 0.45)";
  ctx.fillRect(0, 122, 1024, 8);
  // Transit roadways along banks
  ctx.fillStyle = "#94a3b8";
  ctx.fillRect(0, 98, 1024, 5);
  ctx.fillRect(0, 153, 1024, 5);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  return tex;
}

function createSolarTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 256, 512);
  grad.addColorStop(0, "#0b2a52");
  grad.addColorStop(0.5, "#071c38");
  grad.addColorStop(1, "#0f3768");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  ctx.strokeStyle = "#60a5fa";
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = 0.52;
  for (let x = 0; x <= 256; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y <= 512; y += 20) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 5;
  ctx.strokeRect(2, 2, 252, 508);
  return new THREE.CanvasTexture(c);
}

function createEarthTextures() {
  const w = 1024;
  const h = 512;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;

  // Rich orbital sapphire ocean
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#e2e8f0");
  grad.addColorStop(0.10, "#0369a1");
  grad.addColorStop(0.45, "#075985");
  grad.addColorStop(0.72, "#0c4a6e");
  grad.addColorStop(0.92, "#082f49");
  grad.addColorStop(1, "#cbd5e1");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Continents & coastlines (soft organic ellipses)
  for (let i = 0; i < 30; i++) {
    const cx = (i * 97 + 45) % w;
    const cy = 90 + ((i * 53) % 330);
    const rx = 38 + (i % 5) * 24;
    const ry = 20 + (i % 4) * 14;
    ctx.fillStyle = i % 3 === 0 ? "rgba(180, 148, 98, 0.36)" : "rgba(21, 128, 61, 0.44)";
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, (i % 7) * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dramatic swirling cloud decks
  for (let i = 0; i < 95; i++) {
    const cx = (i * 113) % w;
    const cy = 35 + ((i * 47) % 440);
    const rx = 28 + (i % 6) * 24;
    const ry = 6 + (i % 4) * 6;
    ctx.fillStyle = `rgba(248, 250, 252, ${0.14 + (i % 4) * 0.08})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0.14 * ((i % 5) - 2), 0, Math.PI * 2);
    ctx.fill();
  }

  // Warm golden city-light clusters on lower terminator regions
  ctx.fillStyle = "rgba(253, 224, 71, 0.85)";
  for (let i = 0; i < 240; i++) {
    const gx = (i * 89) % w;
    const gy = 180 + ((i * 37) % 210);
    const sz = i % 7 === 0 ? 2.5 : 1.3;
    ctx.fillRect(gx, gy, sz, sz);
  }

  return new THREE.CanvasTexture(c);
}

// ---------------------------------------------------------------------------
// Reusable 3D Articulated Astronaut Builder
// ---------------------------------------------------------------------------
function createAstronaut(scale = 1, withTether = false): {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
} {
  const g = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.42,
    metalness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.4,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
    metalness: 0.95,
    roughness: 0.1,
  });
  const accentMat = new THREE.MeshBasicMaterial({ color: withTether ? 0x22d3ee : 0xf59e0b });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.22), suitMat);
  torso.position.y = 0.58;
  g.add(torso);

  // Chest control pack + tiny LED
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.08), trimMat);
  chest.position.set(0, 0.62, 0.12);
  g.add(chest);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), accentMat);
  led.position.set(0.04, 0.65, 0.165);
  g.add(led);

  // Life-support backpack (PLSS)
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.38, 0.16), suitMat);
  pack.position.set(0, 0.62, -0.17);
  g.add(pack);

  // Helmet + reflective golden visor
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 16), suitMat);
  helmet.position.set(0, 0.92, 0);
  g.add(helmet);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12, 0, Math.PI, 0.2, Math.PI * 0.55), visorMat);
  visor.position.set(0, 0.92, 0.05);
  visor.rotation.y = -Math.PI / 2;
  g.add(visor);

  // Legs
  const legGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.38, 10);
  const leftLeg = new THREE.Mesh(legGeo, suitMat);
  leftLeg.position.set(-0.085, 0.2, 0);
  g.add(leftLeg);
  const rightLeg = new THREE.Mesh(legGeo, suitMat);
  rightLeg.position.set(0.085, 0.2, 0);
  g.add(rightLeg);

  // Arms
  const armGeo = new THREE.CylinderGeometry(0.05, 0.042, 0.34, 10);
  const leftArm = new THREE.Mesh(armGeo, suitMat);
  leftArm.position.set(-0.22, 0.58, 0);
  leftArm.rotation.z = 0.22;
  g.add(leftArm);
  const rightArm = new THREE.Mesh(armGeo, suitMat);
  rightArm.position.set(0.22, 0.58, 0);
  rightArm.rotation.z = -0.22;
  g.add(rightArm);

  g.scale.setScalar(scale);
  return { group: g, leftLeg, rightLeg, leftArm, rightArm };
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------
export default function HabitatViewport3D({
  metrics,
  showVectors,
  onToggleVectors,
}: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [paused, setPaused] = useState(false);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [model, setModel] = useState<HabitatModel>("torus");
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("hero");
  const [frameMode, setFrameMode] = useState<FrameMode>("inertial");
  const [webglError, setWebglError] = useState<string | null>(null);

  const metricsRef = useRef(metrics);
  const pausedRef = useRef(paused);
  const autoOrbitRef = useRef(autoOrbit);
  const showVectorsRef = useRef(showVectors);
  const frameModeRef = useRef(frameMode);
  const modelRef = useRef(model);

  const targetCamRef = useRef({ theta: 0.58, phi: 0.88, dist: 20.5, lookY: -0.3 });
  const camRef = useRef({
    theta: 0.58,
    phi: 0.88,
    dist: 20.5,
    lookY: -0.3,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    metricsRef.current = metrics;
  }, [metrics]);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);
  useEffect(() => {
    showVectorsRef.current = showVectors;
  }, [showVectors]);
  useEffect(() => {
    frameModeRef.current = frameMode;
  }, [frameMode]);
  useEffect(() => {
    modelRef.current = model;
  }, [model]);

  useEffect(() => {
    if (cameraPreset === "hero") {
      targetCamRef.current = { theta: 0.58, phi: 0.88, dist: 20.5, lookY: -0.3 };
    } else if (cameraPreset === "interior") {
      setAutoOrbit(false);
      targetCamRef.current = { theta: 0.14, phi: 1.48, dist: 7.4, lookY: -2.0 };
    } else if (cameraPreset === "spire") {
      setAutoOrbit(false);
      targetCamRef.current = { theta: 0.85, phi: 0.42, dist: 11.4, lookY: 0.0 };
    } else if (cameraPreset === "axial") {
      setAutoOrbit(false);
      targetCamRef.current = { theta: 0.0, phi: 0.08, dist: 17.8, lookY: 0.0 };
    } else if (cameraPreset === "eva") {
      setAutoOrbit(false);
      targetCamRef.current = { theta: 0.68, phi: 1.68, dist: 12.6, lookY: -1.6 };
    }
  }, [cameraPreset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglError("WebGL context unavailable in this browser.");
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setClearColor(0x03060c, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x040812, 0.0046);

    const camera = new THREE.PerspectiveCamera(
      43,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      360
    );

    // ─── Dramatic Cinematic Space Lighting ───
    scene.add(new THREE.AmbientLight(0x475569, 1.35));

    const sunLight = new THREE.DirectionalLight(0xfff4dd, 3.6);
    sunLight.position.set(28, 18, 22);
    scene.add(sunLight);

    // Intense blue-cyan Earthshine bouncing up from the planet horizon!
    const earthBounce = new THREE.DirectionalLight(0x38bdf8, 2.2);
    earthBounce.position.set(0, -28, 10);
    scene.add(earthBounce);

    const rimBack = new THREE.DirectionalLight(0x818cf8, 0.95);
    rimBack.position.set(-22, 12, -24);
    scene.add(rimBack);

    const hubGlow = new THREE.PointLight(0x22d3ee, 3.5, 24);
    scene.add(hubGlow);

    // Warm golden city interior lights around torus deck
    const cityLightAngles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
    const cityLightsGroup = new THREE.Group();
    cityLightAngles.forEach((a) => {
      const pl = new THREE.PointLight(0xfde68a, 2.4, 11);
      pl.position.set(Math.cos(a) * 5.6, Math.sin(a) * 5.6, 0.2);
      cityLightsGroup.add(pl);
    });

    // ─── Deep Multi-Temperature Starfield ───
    const starGeo = new THREE.BufferGeometry();
    const starCount = 2600;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 82 + Math.random() * 140;
      const u = Math.random();
      const v = Math.random();
      const th = 2 * Math.PI * u;
      const ph = Math.acos(2 * v - 1);
      starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      starPos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
      starPos[i * 3 + 2] = r * Math.cos(ph);

      const t = Math.random();
      if (t > 0.8) {
        starCol[i * 3] = 0.72;
        starCol[i * 3 + 1] = 0.88;
        starCol[i * 3 + 2] = 1.0;
      } else if (t < 0.14) {
        starCol[i * 3] = 1.0;
        starCol[i * 3 + 1] = 0.9;
        starCol[i * 3 + 2] = 0.74;
      } else {
        starCol[i * 3] = 0.93;
        starCol[i * 3 + 1] = 0.95;
        starCol[i * 3 + 2] = 1.0;
      }
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute("color", new THREE.BufferAttribute(starCol, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ size: 0.28, vertexColors: true, transparent: true, opacity: 0.92 })
    );
    scene.add(stars);

    // ─── Curved Sunlit Earth Horizon Directly Below Station ───
    const earthTex = createEarthTextures();
    const earthGroup = new THREE.Group();
    earthGroup.position.set(0, -49, -18);
    const earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(42, 72, 64),
      new THREE.MeshStandardMaterial({
        map: earthTex,
        emissive: 0x0a3456,
        emissiveIntensity: 0.55,
        roughness: 0.72,
        metalness: 0.08,
      })
    );
    earthMesh.rotation.z = 0.18;
    earthGroup.add(earthMesh);

    // Bright Rayleigh blue atmosphere shell
    earthGroup.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(43.25, 64, 48),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.22,
          side: THREE.BackSide,
        })
      )
    );
    earthGroup.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(44.4, 56, 42),
        new THREE.MeshBasicMaterial({
          color: 0x0ea5e9,
          transparent: true,
          opacity: 0.09,
          side: THREE.BackSide,
        })
      )
    );
    scene.add(earthGroup);

    // Shared procedural materials
    const { map: hullMap, bumpMap: hullBump } = createMetalHullTextures();
    const bldgWarmTex = createBuildingTexture(true);
    const bldgCoolTex = createBuildingTexture(false);
    const landscapeTex = createLandscapeTexture();
    const solarTex = createSolarTexture();

    const hullMat = new THREE.MeshStandardMaterial({
      map: hullMap,
      bumpMap: hullBump,
      bumpScale: 0.045,
      metalness: 0.80,
      roughness: 0.28,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      metalness: 0.88,
      roughness: 0.34,
    });
    const brightSteelMat = new THREE.MeshStandardMaterial({
      color: 0xdbe3ee,
      metalness: 0.76,
      roughness: 0.25,
    });
    const glassCanopyMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.26,
      roughness: 0.12,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    const landscapeMat = new THREE.MeshStandardMaterial({
      map: landscapeTex,
      emissive: 0x0a2e1c,
      emissiveIntensity: 0.42,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const bldgWarmMat = new THREE.MeshStandardMaterial({
      map: bldgWarmTex,
      emissive: 0x452f0c,
      emissiveIntensity: 0.45,
      roughness: 0.45,
      metalness: 0.35,
    });
    const bldgCoolMat = new THREE.MeshStandardMaterial({
      map: bldgCoolTex,
      emissive: 0x0c3452,
      emissiveIntensity: 0.42,
      roughness: 0.35,
      metalness: 0.5,
    });
    const amberGlowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.82 });
    const statusRingMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.6 });

    // =========================================================================
    // MODEL A: COLOSSAL 6-SPOKE STANFORD TORUS WITH INTERIOR RESIDENTIAL CITY
    // =========================================================================
    const torusRoot = new THREE.Group();
    torusRoot.add(cityLightsGroup);
    const R = 5.9;
    const tubeR = 1.02;

    // Outer metallic armored half-shell (outer floor + sides facing space)
    const outerShellGeo = new THREE.TorusGeometry(R, tubeR, 28, 96);
    const outerShell = new THREE.Mesh(outerShellGeo, hullMat);
    // Keep full ribbed outer shell on back/outer half and open glass canopy on front!
    outerShell.visible = false;
    torusRoot.add(outerShell);

    // Build custom cutaway torus shell: bottom metallic hull + top arched vaulted glass skylight
    const hullArc = new THREE.Mesh(
      new THREE.TorusGeometry(R, tubeR, 24, 96, Math.PI * 2),
      hullMat
    );
    // Actually carve visual depth using a thicker outer armor rim + lush inner floor band + transparent glass front arch!
    hullArc.scale.set(1, 1, 0.72);
    hullArc.position.z = -0.35;
    torusRoot.add(hullArc);

    // Lush emerald green residential floor strip wrapping 360° inside the torus!
    const innerFloorGeo = new THREE.CylinderGeometry(R + 0.55, R + 0.55, 1.32, 96, 1, true);
    innerFloorGeo.rotateX(Math.PI / 2);
    const innerFloor = new THREE.Mesh(innerFloorGeo, landscapeMat);
    innerFloor.position.z = 0.08;
    torusRoot.add(innerFloor);

    // Outer armored perimeter ring framing the glowing windows
    const outerArmorRing = new THREE.Mesh(
      new THREE.TorusGeometry(R + 0.62, 0.24, 16, 112),
      hullMat
    );
    outerArmorRing.position.z = 0.1;
    torusRoot.add(outerArmorRing);

    // Vaulted transparent glass skylight canopy spanning over the interior city!
    const canopyRing = new THREE.Mesh(
      new THREE.TorusGeometry(R, tubeR * 0.96, 16, 96),
      glassCanopyMat
    );
    canopyRing.position.z = 0.22;
    torusRoot.add(canopyRing);

    // Crisp structural rib arches (36 around ring) framing the glowing golden city interior
    const ribGeo = new THREE.TorusGeometry(tubeR + 0.03, 0.042, 8, 28);
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const rib = new THREE.Mesh(ribGeo, darkMetalMat);
      rib.position.set(Math.cos(a) * R, Math.sin(a) * R, 0.22);
      rib.rotation.z = a;
      rib.rotation.x = Math.PI / 2;
      torusRoot.add(rib);

      // Warm golden interior ceiling strip lights on every 3rd rib
      if (i % 3 === 0) {
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.42), amberGlowMat);
        bulb.position.set(Math.cos(a) * (R + 0.45), Math.sin(a) * (R + 0.45), 0.65);
        bulb.rotation.z = a;
        torusRoot.add(bulb);
      }
    }

    // 144 Real 3D Residential Buildings & Glass Towers + Park Trees wrapping 360° inside the rim!
    const cityGroup = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.9 });
    const treeGeo = new THREE.ConeGeometry(0.09, 0.22, 6);

    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      // Place twin residential district rows (left & right of the central blue canal)
      for (const zSide of [-0.28, 0.34]) {
        const bH = 0.18 + ((i * 19 + (zSide > 0 ? 7 : 3)) % 11) * 0.042;
        const bW = 0.20 + (i % 3) * 0.06;
        const bD = 0.22 + ((i + 1) % 2) * 0.06;
        const bldg = new THREE.Mesh(
          boxGeo,
          (i + (zSide > 0 ? 1 : 0)) % 2 === 0 ? bldgWarmMat : bldgCoolMat
        );
        const rad = R + 0.54 - bH / 2;
        bldg.position.set(Math.cos(a) * rad, Math.sin(a) * rad, 0.08 + zSide);
        bldg.scale.set(bH, bW, bD);
        bldg.rotation.z = a;
        cityGroup.add(bldg);
      }
      // Lush park trees between towers
      if (i % 2 === 0) {
        const tree = new THREE.Mesh(treeGeo, treeMat);
        const ta = a + 0.04;
        tree.position.set(Math.cos(ta) * (R + 0.44), Math.sin(ta) * (R + 0.44), -0.02);
        tree.rotation.z = ta + Math.PI / 2;
        cityGroup.add(tree);
      }
    }
    torusRoot.add(cityGroup);

    // Outer dynamic comfort-status deck ring
    const statusRing = new THREE.Mesh(
      new THREE.TorusGeometry(R + 0.88, 0.045, 10, 112),
      statusRingMat
    );
    statusRing.position.z = 0.1;
    torusRoot.add(statusRing);

    // Glowing cyan viewport accent bands
    const cyanBandF = new THREE.Mesh(new THREE.TorusGeometry(R - 0.58, 0.04, 10, 112), cyanGlowMat);
    cyanBandF.position.z = 0.72;
    torusRoot.add(cyanBandF);
    const cyanBandB = cyanBandF.clone();
    cyanBandB.position.z = -0.78;
    torusRoot.add(cyanBandB);

    // 6 Colossal Lattice-Truss Structural Spokes connecting hub to torus!
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const spk = new THREE.Group();
      spk.rotation.z = ang;
      const spkLen = R - 1.15;

      // Pressurized elevator core tube
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, spkLen, 14), brightSteelMat);
      core.position.y = 0.85 + spkLen / 2;
      spk.add(core);

      // 4 outer truss girders forming a realistic aerospace lattice
      for (const xO of [-0.22, 0.22]) {
        for (const zO of [-0.22, 0.22]) {
          const g = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, spkLen, 6), darkMetalMat);
          g.position.set(xO, 0.85 + spkLen / 2, zO);
          spk.add(g);
        }
      }

      // Cross-bracing collars along spoke
      for (let d = 1.6; d < R - 0.8; d += 1.05) {
        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.5), darkMetalMat);
        collar.position.y = d;
        spk.add(collar);
      }
      torusRoot.add(spk);
    }

    // Multi-tiered Central Zero-G Docking Hub & Spire
    const hubGroup = new THREE.Group();
    const hubMain = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 2.5, 32), hullMat);
    hubMain.rotation.x = Math.PI / 2;
    hubGroup.add(hubMain);

    const hubDomeF = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      brightSteelMat
    );
    hubDomeF.rotation.x = Math.PI / 2;
    hubDomeF.position.z = 1.25;
    hubGroup.add(hubDomeF);

    const hubRear = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.92, 1.8, 24), darkMetalMat);
    hubRear.rotation.x = Math.PI / 2;
    hubRear.position.z = -2.0;
    hubGroup.add(hubRear);

    for (const zR of [-1.25, 0, 1.25]) {
      const hr = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.055, 10, 36), cyanGlowMat);
      hr.position.z = zR;
      hubGroup.add(hr);
    }
    torusRoot.add(hubGroup);

    // =========================================================================
    // MODEL B: O'NEILL CYLINDER CUTAWAY WITH 3 LAND STRIPS & SOLAR MIRRORS
    // =========================================================================
    const cylRoot = new THREE.Group();
    const cylR = 4.4;
    const cylLen = 10.6;

    // 3 green land strips alternating with 3 giant arched glass skylight strips
    for (let i = 0; i < 6; i++) {
      const start = (i / 6) * Math.PI * 2;
      const segLen = (Math.PI * 2) / 6;
      const panelGeo = new THREE.CylinderGeometry(cylR, cylR, cylLen, 20, 1, true, start, segLen);
      panelGeo.rotateX(Math.PI / 2);
      const isLand = i % 2 === 0;
      const panel = new THREE.Mesh(panelGeo, isLand ? landscapeMat : glassCanopyMat);
      cylRoot.add(panel);

      if (isLand) {
        // Miniature skyline buildings & park trees along each O'Neill land strip
        const mid = start + segLen / 2;
        for (let k = -4; k <= 4; k++) {
          const zPos = k * 1.05;
          for (const lat of [-0.18, 0.18]) {
            const ang = mid + lat;
            const bH = 0.28 + Math.abs((k * 13 + i * 7) % 5) * 0.12;
            const b = new THREE.Mesh(boxGeo, k % 2 === 0 ? bldgWarmMat : bldgCoolMat);
            b.position.set(Math.sin(ang) * (cylR - bH / 2), Math.cos(ang) * (cylR - bH / 2), zPos);
            b.scale.set(0.32, bH, 0.34);
            b.rotation.z = -ang;
            cylRoot.add(b);
          }
        }
      }
    }

    // Glowing warm-amber structural bulkhead rings inside the cylinder (like Image 3!)
    for (let z = -cylLen / 2; z <= cylLen / 2 + 0.01; z += 1.32) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(cylR + 0.06, 0.12, 12, 64), hullMat);
      ring.position.z = z;
      cylRoot.add(ring);

      const glow = new THREE.Mesh(new THREE.TorusGeometry(cylR - 0.04, 0.045, 8, 64), amberGlowMat);
      glow.position.z = z;
      cylRoot.add(glow);
    }

    // 3 colossal angled external solar mirror petals fanning open at the sunlit end
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const mirror = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 7.6, 0.06),
        new THREE.MeshStandardMaterial({
          color: 0xe0f2fe,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.25,
          metalness: 0.95,
          roughness: 0.12,
          side: THREE.DoubleSide,
        })
      );
      mirror.position.set(Math.sin(a) * (cylR + 2.6), Math.cos(a) * (cylR + 2.6), -cylLen / 2 - 2.2);
      mirror.rotation.z = -a;
      mirror.rotation.x = 0.65;
      cylRoot.add(mirror);
    }

    // Cylinder central hub spokes
    for (const zEnd of [-cylLen / 2, cylLen / 2]) {
      for (let i = 0; i < 4; i++) {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, cylR * 2, 10), brightSteelMat);
        s.position.z = zEnd;
        s.rotation.z = (i * Math.PI) / 4;
        cylRoot.add(s);
      }
    }
    cylRoot.visible = false;

    // Combined rotating habitat root
    const habitatGroup = new THREE.Group();
    habitatGroup.add(torusRoot);
    habitatGroup.add(cylRoot);
    scene.add(habitatGroup);

    // ─── Animated Walking Astronauts Inside the Rotating Habitat Rim! ───
    const walkingCrew: WalkingCrew[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const astro = createAstronaut(0.46);
      const pivot = new THREE.Group();
      pivot.add(astro.group);
      // Orient head inward toward hub (feet planted on floor radius!)
      astro.group.rotation.z = Math.PI;
      habitatGroup.add(pivot);
      walkingCrew.push({
        pivot,
        leftLeg: astro.leftLeg,
        rightLeg: astro.rightLeg,
        leftArm: astro.leftArm,
        rightArm: astro.rightArm,
        phase: i * 1.15,
        speed: 0.032 + (i % 3) * 0.008,
        angle: a,
        zOffset: i % 2 === 0 ? 0.08 : 0.16,
      });
    }

    // ─── Non-Rotating Axial Spine & Photovoltaic Solar Wing Arrays ───
    const staticHub = new THREE.Group();
    scene.add(staticHub);

    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 8.2, 14), darkMetalMat);
    spine.rotation.x = Math.PI / 2;
    staticHub.add(spine);

    const solarMat = new THREE.MeshStandardMaterial({
      map: solarTex,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.55,
      metalness: 0.85,
      roughness: 0.18,
      side: THREE.DoubleSide,
    });
    for (const side of [-1, 1]) {
      for (const zW of [-2.85, 2.85]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(1.32, 4.1, 0.04), solarMat);
        wing.position.set(side * 2.25, 0, zW);
        wing.rotation.z = Math.PI / 2;
        staticHub.add(wing);
      }
    }

    // ─── 2 Foreground Tethered EVA Astronauts (like Reference Image 4!) ───
    const evaGroup = new THREE.Group();
    scene.add(evaGroup);
    const eva1 = createAstronaut(0.82, true);
    eva1.group.position.set(4.8, -1.6, 5.8);
    eva1.group.rotation.set(0.2, -0.55, 0.35);
    evaGroup.add(eva1.group);

    const eva2 = createAstronaut(0.68, true);
    eva2.group.position.set(6.4, -2.2, 4.6);
    eva2.group.rotation.set(-0.15, -0.7, -0.25);
    evaGroup.add(eva2.group);

    // Subtle safety tether curve connecting EVA crew toward station
    const tetherLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(4.8, -1.2, 5.8),
        new THREE.Vector3(4.5, -2.1, 3.8),
        new THREE.Vector3(4.3, -2.8, 1.4),
      ]),
      new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45 })
    );
    evaGroup.add(tetherLine);

    // ─── Live Physics Vector Arrows + Coriolis Drop Trail ───
    const vectorGroup = new THREE.Group();
    vectorGroup.position.set(0, -R, 0.85);
    habitatGroup.add(vectorGroup);

    const vtArrow = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, -0.35, 0.25),
      2.3,
      0x22d3ee,
      0.38,
      0.24
    );
    vectorGroup.add(vtArrow);

    const gArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(0, 0.25, 0.25),
      1.9,
      0x818cf8,
      0.38,
      0.24
    );
    vectorGroup.add(gArrow);

    const corArrow = new THREE.ArrowHelper(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 0.15, 0.25),
      1.4,
      0xf59e0b,
      0.32,
      0.2
    );
    vectorGroup.add(corArrow);

    // Live 3D amber Coriolis drop arc + dashed cyan straight chord
    const dropBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
    );
    habitatGroup.add(dropBall);

    const trailCount = 52;
    const trailPos = new Float32Array(trailCount * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPos, 3));
    const trailLine = new THREE.Line(
      trailGeo,
      new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.95 })
    );
    habitatGroup.add(trailLine);

    const chordGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -(R - 2.1), 1.05),
      new THREE.Vector3(0, -R, 1.05),
    ]);
    const chordLine = new THREE.Line(
      chordGeo,
      new THREE.LineDashedMaterial({
        color: 0x22d3ee,
        dashSize: 0.18,
        gapSize: 0.12,
        transparent: true,
        opacity: 0.72,
      })
    );
    chordLine.computeLineDistances();
    habitatGroup.add(chordLine);

    // ─── Smooth Pointer Drag & Zoom ───
    const dom = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      camRef.current.dragging = true;
      camRef.current.lastX = e.clientX;
      camRef.current.lastY = e.clientY;
      setAutoOrbit(false);
      dom.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!camRef.current.dragging) return;
      const dx = e.clientX - camRef.current.lastX;
      const dy = e.clientY - camRef.current.lastY;
      camRef.current.lastX = e.clientX;
      camRef.current.lastY = e.clientY;
      targetCamRef.current.theta -= dx * 0.0062;
      targetCamRef.current.phi = Math.max(
        0.06,
        Math.min(Math.PI - 0.06, targetCamRef.current.phi - dy * 0.0062)
      );
    };
    const onPointerUp = (e: PointerEvent) => {
      camRef.current.dragging = false;
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetCamRef.current.dist = Math.max(
        5.5,
        Math.min(30, targetCamRef.current.dist + e.deltaY * 0.012)
      );
    };

    dom.addEventListener("pointerdown", onPointerDown);
    dom.addEventListener("pointermove", onPointerMove);
    dom.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("pointercancel", onPointerUp);
    dom.addEventListener("wheel", onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // ─── Animation Loop ───
    let animId = 0;
    let lastTime = performance.now();
    let angle = 0;

    const animate = (now: number) => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const m = metricsRef.current;
      const isTorus = modelRef.current === "torus";
      torusRoot.visible = isTorus;
      cylRoot.visible = !isTorus;

      // Spin physically proportional to real omega
      const visualOmega = m.omega * 1.9;
      if (!pausedRef.current) {
        angle += visualOmega * dt;
        if (autoOrbitRef.current && !camRef.current.dragging) {
          targetCamRef.current.theta += dt * 0.095;
        }
      }

      // Smooth damped camera
      const damp = Math.min(1, dt * 5.2);
      camRef.current.theta += (targetCamRef.current.theta - camRef.current.theta) * damp;
      camRef.current.phi += (targetCamRef.current.phi - camRef.current.phi) * damp;
      camRef.current.dist += (targetCamRef.current.dist - camRef.current.dist) * damp;
      camRef.current.lookY += (targetCamRef.current.lookY - camRef.current.lookY) * damp;

      // Scale subtly with habitat radius + tint comfort status ring
      const normScale = 0.78 + Math.min(0.32, Math.log10(Math.max(5, m.radius) / 5) * 0.14);
      habitatGroup.scale.setScalar(normScale);
      statusRingMat.color.set(tierColor(m.overallTier));

      // Animate walking astronauts inside the rim!
      const walkR = isTorus ? R + 0.44 : cylR - 0.12;
      walkingCrew.forEach((c) => {
        if (!pausedRef.current) {
          c.angle += c.speed * dt;
          c.phase += dt * 4.5;
        }
        c.pivot.position.set(
          Math.cos(c.angle) * walkR,
          Math.sin(c.angle) * walkR,
          isTorus ? c.zOffset : (c.zOffset - 0.12) * 28
        );
        c.pivot.rotation.z = c.angle - Math.PI / 2;
        const swing = Math.sin(c.phase) * 0.42;
        c.leftLeg.rotation.x = swing;
        c.rightLeg.rotation.x = -swing;
        c.leftArm.rotation.x = -swing * 0.75;
        c.rightArm.rotation.x = swing * 0.75;
      });

      // Gentle zero-g drift for foreground EVA astronauts
      const tSec = now * 0.001;
      eva1.group.position.y = -1.6 + Math.sin(tSec * 0.55) * 0.24;
      eva1.group.rotation.z = 0.35 + Math.sin(tSec * 0.38) * 0.08;
      eva2.group.position.y = -2.2 + Math.cos(tSec * 0.48) * 0.22;
      eva2.group.rotation.z = -0.25 + Math.cos(tSec * 0.35) * 0.08;

      // Update physics vector arrows & Coriolis drop arc
      const activeR = isTorus ? R : cylR;
      vectorGroup.position.set(0, -activeR, isTorus ? 0.92 : 2.2);
      vectorGroup.visible = showVectorsRef.current;
      gArrow.setLength(Math.max(0.75, Math.min(2.8, m.floorG * 1.85)), 0.38, 0.24);
      vtArrow.setLength(Math.max(0.9, Math.min(3.1, Math.log10(1 + m.tangentialSpeed) * 1.25)), 0.38, 0.24);
      corArrow.setLength(Math.max(0.55, Math.min(2.6, m.walkingCoriolisRatio * 2.6)), 0.32, 0.2);

      const cycle = (now * 0.00052) % 1;
      const dropDepth = 2.1;
      const deflScale = Math.max(0.35, Math.min(2.1, m.walkingCoriolisRatio * 3.0 + 0.3));
      for (let i = 0; i < trailCount; i++) {
        const u = (i / (trailCount - 1)) * cycle;
        trailPos[i * 3] = -deflScale * Math.pow(u, 1.85);
        trailPos[i * 3 + 1] = -(activeR - dropDepth * (1 - u * u));
        trailPos[i * 3 + 2] = isTorus ? 1.12 : 2.2;
      }
      trailGeo.attributes.position.needsUpdate = true;
      dropBall.position.set(
        -deflScale * Math.pow(cycle, 1.85),
        -(activeR - dropDepth * (1 - cycle * cycle)),
        isTorus ? 1.12 : 2.2
      );
      dropBall.visible = showVectorsRef.current;
      trailLine.visible = showVectorsRef.current;
      chordLine.visible = showVectorsRef.current;

      // Inertial vs Co-Rotating camera frame
      if (frameModeRef.current === "inertial") {
        habitatGroup.rotation.z = angle;
        stars.rotation.z = 0;
        earthGroup.rotation.z = 0;
      } else {
        habitatGroup.rotation.z = 0;
        stars.rotation.z = -angle * 0.7;
        earthGroup.rotation.z = -angle * 0.14;
      }

      const { theta, phi, dist, lookY } = camRef.current;
      camera.position.set(
        dist * Math.sin(phi) * Math.sin(theta),
        dist * Math.cos(phi) + lookY,
        dist * Math.sin(phi) * Math.cos(theta)
      );
      camera.lookAt(0, lookY, 0);

      earthMesh.rotation.y += dt * 0.012;
      renderer.render(scene, camera);
    };

    animId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      dom.removeEventListener("pointerdown", onPointerDown);
      dom.removeEventListener("pointermove", onPointerMove);
      dom.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("pointercancel", onPointerUp);
      dom.removeEventListener("wheel", onWheel);
      hullMap.dispose();
      hullBump.dispose();
      bldgWarmTex.dispose();
      bldgCoolTex.dispose();
      landscapeTex.dispose();
      solarTex.dispose();
      earthTex.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglError) {
    return (
      <div className="lab-panel h-[520px] flex items-center justify-center text-sm text-slate-400">
        {webglError}
      </div>
    );
  }

  return (
    <div
      className={`lab-panel relative overflow-hidden ${
        fullscreen
          ? "fixed inset-3 z-50 h-auto rounded-xl border-cyan-500/40 shadow-2xl"
          : "h-[490px] sm:h-[560px]"
      }`}
    >
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top-Left Sleek Glassmorphic HUD */}
      <div className="pointer-events-none absolute top-3 left-3 flex flex-col gap-1.5">
        <div className="flex items-center gap-2 rounded-md bg-slate-950/75 backdrop-blur-md border border-slate-700/60 px-2.5 py-1">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
          <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-slate-100">
            {model === "torus" ? "Stanford Torus" : "O'Neill Cylinder"} · {frameMode === "inertial" ? "Inertial" : "Co-Rotating"}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
          <span className="rounded bg-slate-950/78 border border-slate-800 px-2 py-0.5 text-indigo-300">
            ● g<sub>eff</sub> {metrics.floorG.toFixed(3)} g
          </span>
          <span className="rounded bg-slate-950/78 border border-slate-800 px-2 py-0.5 text-cyan-300">
            ● {metrics.rpm.toFixed(2)} RPM · v<sub>t</sub> {metrics.tangentialSpeed.toFixed(1)} m/s
          </span>
          <span className="rounded bg-slate-950/78 border border-slate-800 px-2 py-0.5 text-amber-300">
            ● Δg/g {metrics.gravityGradientPercent.toFixed(2)}% · Cor {(metrics.walkingCoriolisRatio * 100).toFixed(1)}%
          </span>
        </div>
      </div>

      {/* Top-Right Habitat Model + Frame Toggle + Fullscreen */}
      <div className="absolute top-3 right-3 flex flex-wrap items-center justify-end gap-1.5">
        <div className="flex items-center gap-0.5 rounded-lg bg-slate-950/82 backdrop-blur-md border border-slate-700/60 p-1">
          <button
            onClick={() => setModel("torus")}
            className={`px-2 py-1 rounded text-[10px] font-mono uppercase tracking-wider transition ${
              model === "torus"
                ? "bg-amber-500/20 text-amber-200 border border-amber-400/40"
                : "text-slate-400 hover:text-slate-200 border border-transparent"
            }`}
          >
            Torus
          </button>
          <button
            onClick={() => setModel("cylinder")}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono uppercase tracking-wider transition ${
              model === "cylinder"
                ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40"
                : "text-slate-400 hover:text-slate-200 border border-transparent"
            }`}
          >
            <Cylinder className="w-3 h-3" />
            O&apos;Neill
          </button>
        </div>

        <div className="flex items-center gap-0.5 rounded-lg bg-slate-950/82 backdrop-blur-md border border-slate-700/60 p-1">
          <button
            onClick={() => setFrameMode("inertial")}
            className={`px-2 py-1 rounded text-[10px] font-mono uppercase tracking-wider transition ${
              frameMode === "inertial"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-400/40"
                : "text-slate-400 hover:text-slate-200 border border-transparent"
            }`}
          >
            Inertial
          </button>
          <button
            onClick={() => setFrameMode("corotating")}
            className={`px-2 py-1 rounded text-[10px] font-mono uppercase tracking-wider transition ${
              frameMode === "corotating"
                ? "bg-indigo-500/20 text-indigo-300 border border-indigo-400/40"
                : "text-slate-400 hover:text-slate-200 border border-transparent"
            }`}
          >
            Co-Rot
          </button>
        </div>

        <button
          onClick={() => setFullscreen((f) => !f)}
          className="p-2 rounded-lg bg-slate-950/82 backdrop-blur-md border border-slate-700/60 text-slate-300 hover:text-cyan-300 transition"
          title={fullscreen ? "Exit fullscreen" : "Fullscreen exhibition view"}
        >
          {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Bottom Interactive Controls */}
      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg bg-slate-950/82 backdrop-blur-md border border-slate-700/60 p-1">
          <button
            onClick={() => setPaused((p) => !p)}
            className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono text-slate-200 hover:bg-slate-800/80 transition"
          >
            {paused ? <Play className="w-3 h-3 text-emerald-400" /> : <Pause className="w-3 h-3 text-cyan-400" />}
            {paused ? "Play" : "Pause"}
          </button>
          <button
            onClick={() => setAutoOrbit((o) => !o)}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono transition ${
              autoOrbit ? "text-emerald-300 bg-emerald-500/15" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Orbit className="w-3 h-3" />
            Orbit
          </button>
          <button
            onClick={onToggleVectors}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono transition ${
              showVectors ? "text-cyan-300 bg-cyan-500/15" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Compass className="w-3 h-3" />
            Vectors
          </button>
        </div>

        <div className="flex items-center gap-0.5 rounded-lg bg-slate-950/82 backdrop-blur-md border border-slate-700/60 p-1">
          {(["hero", "interior", "spire", "axial", "eva"] as CameraPreset[]).map((preset) => (
            <button
              key={preset}
              onClick={() => setCameraPreset(preset)}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono uppercase tracking-wider transition ${
                cameraPreset === preset
                  ? "bg-slate-700/90 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {preset === "hero" && <Camera className="w-3 h-3" />}
              {preset === "axial" && <RotateCcw className="w-3 h-3" />}
              {preset === "eva" && <Users className="w-3 h-3" />}
              {(preset === "interior" || preset === "spire") && <Eye className="w-3 h-3" />}
              {preset}
            </button>
          ))}
        </div>
      </div>

      <div className="pointer-events-none hidden sm:block absolute bottom-12 right-3 rounded bg-slate-950/75 backdrop-blur-sm border border-slate-800/80 px-2 py-0.5 text-[10px] font-mono text-slate-300">
        Drag to rotate · Scroll to zoom · 6 walking crew + 2 EVA · Visual spin 1.9×
      </div>
    </div>
  );
}
