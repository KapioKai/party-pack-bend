// Party Pack Bend — Offline Three.js 3D TV Game-Show Stage
// Powered by Bend's formally checked scene3d_state payload.
// Gracefully falls back to a silent no-op if WebGL is unavailable.

import * as THREE from "./vendor/three.module.min.js";

const NOOP_STAGE = Object.freeze({
  update() {},
  resize() {},
  destroy() {},
});

const MAX_PEDESTALS = 8;
const CONFETTI_COUNT = 180;
const DUST_COUNT = 96;

const DEFAULT_COLORS = Object.freeze({
  bg: "#11100f",
  primary: "#d4ff3f",
  accent: "#f04e23",
});

const CONFETTI_PALETTE = [
  0xf04e23,
  0xf04e23,
  0xf7b731,
  0xd4ff3f,
  0x4be88d,
  0xf8f7ff,
];

function toNum(value, fallback) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function parseColor(value, fallback) {
  try {
    if (typeof value === "number" && Number.isFinite(value)) {
      return new THREE.Color(value);
    }
    if (typeof value === "string") {
      const s = value.trim();
      if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) {
        return new THREE.Color(s);
      }
      if (/^0x[0-9a-f]{6}$/i.test(s)) {
        return new THREE.Color(Number(s));
      }
    }
  } catch {
    // Fall through to safe default color.
  }
  return new THREE.Color(fallback);
}

function parseScene(sceneState) {
  if (!sceneState) return null;
  if (typeof sceneState === "string") {
    try {
      const parsed = JSON.parse(sceneState);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }
  return typeof sceneState === "object" ? sceneState : null;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function acquireWebGLContext(canvasEl) {
  const opts = {
    alpha: false,
    antialias: true,
    depth: true,
    stencil: false,
    powerPreference: "high-performance",
    preserveDrawingBuffer: false,
    failIfMajorPerformanceCaveat: false,
  };
  const names = ["webgl2", "webgl", "experimental-webgl"];
  for (let i = 0; i < names.length; i += 1) {
    try {
      const ctx = canvasEl.getContext(names[i], opts);
      if (ctx) return ctx;
    } catch {
      // Try next context name without logging errors.
    }
  }
  return null;
}

/**
 * Mount the 3D TV game-show stage onto a canvas element.
 * Returns { update(sceneState), resize(w, h), destroy() }.
 */
export function initStage3D(canvasEl) {
  if (
    !canvasEl ||
    typeof window === "undefined" ||
    typeof canvasEl.getContext !== "function"
  ) {
    return NOOP_STAGE;
  }

  const gl = acquireWebGLContext(canvasEl);
  if (!gl) {
    return NOOP_STAGE;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      context: gl,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
  } catch {
    return NOOP_STAGE;
  }

  const disposables = {
    geometries: [],
    materials: [],
  };
  const trackGeo = (g) => {
    disposables.geometries.push(g);
    return g;
  };
  const trackMat = (m) => {
    disposables.materials.push(m);
    return m;
  };

  let contextLost = false;
  let destroyed = false;
  let rafId = 0;

  const onContextLost = (ev) => {
    ev.preventDefault();
    contextLost = true;
  };
  const onContextRestored = () => {
    contextLost = false;
  };
  canvasEl.addEventListener("webglcontextlost", onContextLost, false);
  canvasEl.addEventListener("webglcontextrestored", onContextRestored, false);

  const motionQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
  let reducedMotion = Boolean(motionQuery && motionQuery.matches);
  const onMotionChange = (ev) => {
    reducedMotion = Boolean(ev.matches);
  };
  if (motionQuery) {
    if (typeof motionQuery.addEventListener === "function") {
      motionQuery.addEventListener("change", onMotionChange);
    } else if (typeof motionQuery.addListener === "function") {
      motionQuery.addListener(onMotionChange);
    }
  }

  // Renderer defaults
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = false;

  const initW = Math.max(
    1,
    Math.floor(canvasEl.clientWidth || window.innerWidth || 1280),
  );
  const initH = Math.max(
    1,
    Math.floor(canvasEl.clientHeight || window.innerHeight || 720),
  );

  // Scene & atmospheric stage fog
  const scene = new THREE.Scene();
  const bgColor = parseColor(DEFAULT_COLORS.bg, DEFAULT_COLORS.bg);
  const targetBg = bgColor.clone();
  const primaryColor = parseColor(DEFAULT_COLORS.primary, DEFAULT_COLORS.primary);
  const targetPrimary = primaryColor.clone();
  const accentColor = parseColor(DEFAULT_COLORS.accent, DEFAULT_COLORS.accent);
  const targetAccent = accentColor.clone();

  scene.background = bgColor;
  const fog = new THREE.FogExp2(bgColor.getHex(), 0.042);
  scene.fog = fog;

  // Camera
  const camera = new THREE.PerspectiveCamera(44, initW / initH, 0.1, 80);
  const camTargetPos = new THREE.Vector3(0, 4.4, 11.2);
  const camCurrentPos = camTargetPos.clone();
  const camLookAt = new THREE.Vector3(0, 1.35, -0.4);
  camera.position.copy(camCurrentPos);
  camera.lookAt(camLookAt);

  // Lighting
  const hemiLight = new THREE.HemisphereLight(0x9b8dff, 0x160f38, 0.95);
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(0x3a2f70, 0.55);
  scene.add(ambientLight);

  const centerKeyLight = new THREE.PointLight(0xffffff, 24, 24, 1.4);
  centerKeyLight.position.set(0, 6.8, 2.2);
  scene.add(centerKeyLight);

  const leftSpot = new THREE.SpotLight(
    primaryColor.getHex(),
    72,
    34,
    Math.PI * 0.24,
    0.65,
    1.2,
  );
  leftSpot.position.set(-7.5, 8.2, 4.2);
  leftSpot.target.position.set(-1.1, 0.4, -0.5);
  scene.add(leftSpot, leftSpot.target);

  const rightSpot = new THREE.SpotLight(
    accentColor.getHex(),
    72,
    34,
    Math.PI * 0.24,
    0.65,
    1.2,
  );
  rightSpot.position.set(7.5, 8.2, 4.2);
  rightSpot.target.position.set(1.1, 0.4, -0.5);
  scene.add(rightSpot, rightSpot.target);

  // Subtle volumetric light cones matching left/right spotlights
  const beamGeo = trackGeo(new THREE.ConeGeometry(2.6, 11.5, 24, 1, true));
  beamGeo.translate(0, -5.75, 0);
  const leftBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: primaryColor.getHex(),
      transparent: true,
      opacity: 0.06,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const rightBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: accentColor.getHex(),
      transparent: true,
      opacity: 0.06,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const leftBeam = new THREE.Mesh(beamGeo, leftBeamMat);
  leftBeam.position.copy(leftSpot.position);
  leftBeam.rotation.z = -0.52;
  leftBeam.rotation.x = 0.25;
  scene.add(leftBeam);

  const rightBeam = new THREE.Mesh(beamGeo, rightBeamMat);
  rightBeam.position.copy(rightSpot.position);
  rightBeam.rotation.z = 0.52;
  rightBeam.rotation.x = 0.25;
  scene.add(rightBeam);

  // Neon studio floor & concentric glowing grid rings
  const floorGroup = new THREE.Group();
  scene.add(floorGroup);

  const floorGeo = trackGeo(new THREE.CircleGeometry(24, 64));
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x110d2b,
      roughness: 0.26,
      metalness: 0.65,
    }),
  );
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorGroup.add(floorMesh);

  // Subtle studio grid
  const floorGrid = new THREE.GridHelper(26, 26, 0x3b3180, 0x1e1848);
  floorGrid.position.y = 0.008;
  const gridMats = Array.isArray(floorGrid.material)
    ? floorGrid.material
    : [floorGrid.material];
  for (let i = 0; i < gridMats.length; i += 1) {
    gridMats[i].transparent = true;
    gridMats[i].opacity = 0.42;
    trackMat(gridMats[i]);
  }
  trackGeo(floorGrid.geometry);
  floorGroup.add(floorGrid);

  // Elevated studio dais
  const daisGeo = trackGeo(new THREE.CylinderGeometry(6.1, 6.6, 0.14, 64));
  const daisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x191440,
      roughness: 0.28,
      metalness: 0.55,
    }),
  );
  const dais = new THREE.Mesh(daisGeo, daisMat);
  dais.position.y = 0.07;
  floorGroup.add(dais);

  // Glowing floor ring halos
  const makeFloorRing = (radius, tube, colorHex, y, opacity = 0.85) => {
    const g = trackGeo(new THREE.TorusGeometry(radius, tube, 10, 80));
    const m = trackMat(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity,
      }),
    );
    const mesh = new THREE.Mesh(g, m);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.y = y;
    floorGroup.add(mesh);
    return { mesh, mat: m };
  };

  const innerFloorRing = makeFloorRing(3.4, 0.035, primaryColor.getHex(), 0.146, 0.65);
  const daisRimRing = makeFloorRing(6.12, 0.055, accentColor.getHex(), 0.142, 0.9);
  const outerFloorRing = makeFloorRing(8.9, 0.03, primaryColor.getHex(), 0.02, 0.45);

  // Cyclorama back arc neon pillars for studio depth
  const pillarCount = 12;
  const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 7.6, 8));
  const pillarPrimaryMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: primaryColor.getHex(),
      transparent: true,
      opacity: 0.42,
    }),
  );
  const pillarAccentMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: accentColor.getHex(),
      transparent: true,
      opacity: 0.36,
    }),
  );
  for (let i = 0; i < pillarCount; i += 1) {
    const frac = i / (pillarCount - 1);
    const angle = Math.PI + (frac - 0.5) * Math.PI * 1.1;
    const rad = 11.4;
    const pillar = new THREE.Mesh(
      pillarGeo,
      i % 2 === 0 ? pillarPrimaryMat : pillarAccentMat,
    );
    pillar.position.set(Math.sin(angle) * rad, 3.8, Math.cos(angle) * rad);
    scene.add(pillar);
  }

  // Overhead rotating holographic truss / ring halo
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 5.7, -1.2);
  scene.add(haloGroup);

  const trussGeo = trackGeo(new THREE.TorusGeometry(5.6, 0.12, 12, 64));
  const trussMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262052,
      roughness: 0.35,
      metalness: 0.85,
    }),
  );
  const trussRing = new THREE.Mesh(trussGeo, trussMat);
  trussRing.rotation.x = Math.PI / 2;
  haloGroup.add(trussRing);

  const neonHaloGeo = trackGeo(new THREE.TorusGeometry(5.28, 0.055, 10, 72));
  const neonHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: accentColor.getHex(),
      transparent: true,
      opacity: 0.9,
    }),
  );
  const neonHalo = new THREE.Mesh(neonHaloGeo, neonHaloMat);
  neonHalo.rotation.x = Math.PI / 2;
  haloGroup.add(neonHalo);

  const holoGyroGeo = trackGeo(new THREE.TorusGeometry(4.4, 0.032, 8, 64));
  const holoGyroMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: primaryColor.getHex(),
      transparent: true,
      opacity: 0.55,
    }),
  );
  const holoGyro = new THREE.Mesh(holoGyroGeo, holoGyroMat);
  holoGyro.rotation.x = Math.PI * 0.42;
  haloGroup.add(holoGyro);

  const beaconGeo = trackGeo(new THREE.OctahedronGeometry(0.14, 0));
  const beaconMat = trackMat(
    new THREE.MeshBasicMaterial({ color: accentColor.getHex() }),
  );
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(Math.cos(a) * 5.6, -0.16, Math.sin(a) * 5.6);
    haloGroup.add(beacon);
  }

  // Up to 8 glowing 3D player pedestals placed strictly from Bend's scene.pedestals
  const pedestalRoot = new THREE.Group();
  pedestalRoot.position.y = 0.14; // sit cleanly on top of the studio dais
  scene.add(pedestalRoot);

  const baseGeo = trackGeo(new THREE.CylinderGeometry(0.92, 1.0, 0.18, 28));
  const shaftGeo = trackGeo(new THREE.CylinderGeometry(0.76, 0.84, 1.0, 28));
  const capGeo = trackGeo(new THREE.CylinderGeometry(0.94, 0.86, 0.1, 28));
  const rimGeo = trackGeo(new THREE.TorusGeometry(0.96, 0.055, 10, 36));
  const glowRingGeo = trackGeo(new THREE.RingGeometry(0.98, 1.16, 36));
  const crownGeo = trackGeo(new THREE.OctahedronGeometry(0.22, 0));

  const pedestals = [];
  for (let i = 0; i < MAX_PEDESTALS; i += 1) {
    const group = new THREE.Group();
    group.visible = false;

    const bodyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d174a,
        roughness: 0.34,
        metalness: 0.62,
      }),
    );
    const baseMesh = new THREE.Mesh(baseGeo, bodyMat);
    baseMesh.position.y = 0.09;
    group.add(baseMesh);

    const shaftMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x261f5e,
        emissive: 0x110c32,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.55,
      }),
    );
    const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
    group.add(shaftMesh);

    const capMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd4ff3f,
        emissive: 0xd4ff3f,
        emissiveIntensity: 0.25,
        roughness: 0.24,
        metalness: 0.45,
      }),
    );
    const capMesh = new THREE.Mesh(capGeo, capMat);
    group.add(capMesh);

    const rimMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf04e23,
        transparent: true,
        opacity: 0.85,
      }),
    );
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.rotation.x = Math.PI / 2;
    group.add(rimMesh);

    const floorHaloMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xd4ff3f,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const floorHalo = new THREE.Mesh(glowRingGeo, floorHaloMat);
    floorHalo.rotation.x = -Math.PI / 2;
    floorHalo.position.y = 0.015;
    group.add(floorHalo);

    const crownMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf7b731,
        transparent: true,
        opacity: 0.95,
      }),
    );
    const crown = new THREE.Mesh(crownGeo, crownMat);
    crown.visible = false;
    group.add(crown);

    pedestalRoot.add(group);
    pedestals.push({
      group,
      baseMesh,
      shaftMesh,
      shaftMat,
      capMesh,
      capMat,
      rimMesh,
      rimMat,
      floorHaloMat,
      crown,
      active: false,
      submitted: false,
      isLeader: false,
      score: 0,
      targetX: 0,
      targetZ: 0,
      targetH: 0.8,
      targetR: 0.55,
      currentX: 0,
      currentZ: 0,
      currentH: 0.8,
      currentR: 0.55,
      targetColor: parseColor(DEFAULT_COLORS.primary, DEFAULT_COLORS.primary),
      currentColor: parseColor(DEFAULT_COLORS.primary, DEFAULT_COLORS.primary),
    });
  }

  // Ambient floating dust motes
  const dustPositions = new Float32Array(DUST_COUNT * 3);
  const dustSpeeds = new Float32Array(DUST_COUNT);
  for (let i = 0; i < DUST_COUNT; i += 1) {
    const r = 2 + Math.random() * 10.5;
    const a = Math.random() * Math.PI * 2;
    dustPositions[i * 3] = Math.cos(a) * r;
    dustPositions[i * 3 + 1] = 0.5 + Math.random() * 7.2;
    dustPositions[i * 3 + 2] = Math.sin(a) * r - 1.0;
    dustSpeeds[i] = 0.14 + Math.random() * 0.24;
  }
  const dustGeo = trackGeo(new THREE.BufferGeometry());
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xd4cff0,
      size: 0.065,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // 3D Confetti Burst particle system (InstancedMesh)
  const confettiGeo = trackGeo(new THREE.PlaneGeometry(0.18, 0.095));
  const confettiMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    }),
  );
  const confettiMesh = new THREE.InstancedMesh(
    confettiGeo,
    confettiMat,
    CONFETTI_COUNT,
  );
  confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  confettiMesh.visible = false;
  scene.add(confettiMesh);

  const confettiState = [];
  const tempObj = new THREE.Object3D();
  const tempColor = new THREE.Color();
  for (let i = 0; i < CONFETTI_COUNT; i += 1) {
    tempColor.setHex(CONFETTI_PALETTE[i % CONFETTI_PALETTE.length]);
    confettiMesh.setColorAt(i, tempColor);
    confettiState.push({
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      vrx: 0,
      vry: 0,
      vrz: 0,
      phase: Math.random() * Math.PI * 2,
    });
  }
  if (confettiMesh.instanceColor) {
    confettiMesh.instanceColor.needsUpdate = true;
  }

  let confettiActive = false;
  let confettiAge = 0;
  let prevConfettiFlag = false;
  let prevPhase = "";
  let spotlightIntensity = 1.0;
  let isPodium = false;

  function triggerConfettiBurst() {
    confettiActive = true;
    confettiAge = 0;
    confettiMesh.visible = true;
    for (let i = 0; i < CONFETTI_COUNT; i += 1) {
      const p = confettiState[i];
      const angle = Math.random() * Math.PI * 2;
      const spread = 1.4 + Math.random() * 5.2;
      p.x = (Math.random() - 0.5) * 4.5;
      p.y = 5.4 + Math.random() * 2.4;
      p.z = -0.6 + (Math.random() - 0.5) * 2.4;
      p.vx = Math.cos(angle) * spread * 0.42;
      p.vy = 2.0 + Math.random() * 3.8;
      p.vz = Math.sin(angle) * spread * 0.35;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.rz = Math.random() * Math.PI;
      p.vrx = (Math.random() - 0.5) * 10;
      p.vry = (Math.random() - 0.5) * 10;
      p.vrz = (Math.random() - 0.5) * 10;
    }
  }

  function applyPedestalGeometry(slot, nowSec, idx) {
    const h = Math.max(0.28, slot.currentH);
    const r = Math.max(0.32, slot.currentR);
    slot.group.position.set(slot.currentX, 0, slot.currentZ);
    slot.baseMesh.scale.set(r, 1, r);
    slot.shaftMesh.scale.set(r, h, r);
    slot.shaftMesh.position.y = 0.18 + h * 0.5;
    slot.capMesh.scale.set(r, 1, r);
    slot.capMesh.position.y = 0.18 + h + 0.05;
    slot.rimMesh.scale.set(r, r, 1);
    slot.rimMesh.position.y = 0.18 + h + 0.08;
    slot.floorHaloMat.color.copy(slot.currentColor);

    const pulse = reducedMotion
      ? 0.5
      : 0.5 + 0.5 * Math.sin(nowSec * (slot.submitted ? 6.0 : 2.1) + idx * 0.8);

    slot.capMat.color.copy(slot.currentColor);
    slot.capMat.emissive.copy(slot.currentColor);
    slot.capMat.emissiveIntensity = slot.submitted ? 0.65 + pulse * 0.3 : 0.22;

    slot.shaftMat.emissive.copy(slot.currentColor);
    slot.shaftMat.emissiveIntensity = slot.submitted ? 0.42 : 0.14;

    if (slot.submitted) {
      slot.rimMat.color.setHex(0xffffff).lerp(slot.currentColor, 0.35);
      slot.rimMat.opacity = 0.92 + pulse * 0.08;
      slot.floorHaloMat.opacity = 0.48 + pulse * 0.2;
    } else {
      slot.rimMat.color.copy(slot.currentColor);
      slot.rimMat.opacity = 0.55 + pulse * 0.2;
      slot.floorHaloMat.opacity = 0.2 + pulse * 0.08;
    }

    if (isPodium && slot.isLeader) {
      slot.crown.visible = true;
      slot.crown.position.y =
        0.18 + h + 0.58 + (reducedMotion ? 0 : Math.sin(nowSec * 3.0) * 0.1);
      if (!reducedMotion) {
        slot.crown.rotation.y = nowSec * 2.2;
      }
    } else {
      slot.crown.visible = false;
    }
  }

  function resize(w, h) {
    if (destroyed) return;
    const width = Math.max(1, Math.floor(toNum(w, canvasEl.clientWidth || window.innerWidth || 1280)));
    const height = Math.max(1, Math.floor(toNum(h, canvasEl.clientHeight || window.innerHeight || 720)));
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function update(sceneState) {
    if (destroyed) return;
    const s = parseScene(sceneState);
    if (!s) return;

    targetBg.copy(parseColor(s.bg, DEFAULT_COLORS.bg));
    targetPrimary.copy(parseColor(s.primary, DEFAULT_COLORS.primary));
    targetAccent.copy(parseColor(s.accent, DEFAULT_COLORS.accent));

    if (s.camera && typeof s.camera === "object") {
      camTargetPos.set(
        clamp(toNum(s.camera.x, 0), -14, 14),
        clamp(toNum(s.camera.y, 4.4), 1.6, 12),
        clamp(toNum(s.camera.z, 11.2), 5.5, 22),
      );
      if (s.camera.look_y !== undefined || s.camera.lookY !== undefined) {
        camLookAt.y = clamp(
          toNum(s.camera.look_y ?? s.camera.lookY, 1.35),
          0.2,
          5.0,
        );
      }
    }

    spotlightIntensity = clamp(toNum(s.spotlight, 1.0), 0.25, 2.5);
    isPodium = Boolean(s.is_podium);

    const phase = typeof s.phase === "string" ? s.phase : "";
    const wantConfetti = Boolean(s.confetti);
    if (wantConfetti && (!prevConfettiFlag || phase !== prevPhase)) {
      if (!reducedMotion) {
        triggerConfettiBurst();
      }
    }
    prevConfettiFlag = wantConfetti;
    prevPhase = phase;

    // Pedestal placement strictly driven by Bend's non-overlapping scene.pedestals
    const list = Array.isArray(s.pedestals) ? s.pedestals : [];
    const count = Math.min(list.length, MAX_PEDESTALS);
    let maxScore = -Infinity;
    for (let i = 0; i < count; i += 1) {
      const sc = toNum(list[i] && list[i].score, 0);
      if (sc > maxScore) maxScore = sc;
    }

    for (let i = 0; i < MAX_PEDESTALS; i += 1) {
      const slot = pedestals[i];
      if (i >= count || !list[i] || typeof list[i] !== "object") {
        slot.active = false;
        slot.group.visible = false;
        continue;
      }

      const item = list[i];
      const wasActive = slot.active;
      slot.active = true;
      slot.group.visible = true;
      slot.targetX = clamp(toNum(item.x, 0), -9, 9);
      slot.targetZ = clamp(toNum(item.z, -1.5), -9, 9);
      slot.targetH = clamp(toNum(item.h, 0.8), 0.28, 3.8);
      slot.score = Math.max(0, toNum(item.score, 0));
      slot.isLeader = maxScore > 0 && slot.score === maxScore;
      slot.targetR = clamp(toNum(item.radius, 0.55), 0.32, 0.95);
      slot.submitted = Boolean(item.submitted);
      slot.targetColor.copy(
        parseColor(item.color, i % 2 === 0 ? DEFAULT_COLORS.primary : DEFAULT_COLORS.accent),
      );

      // Snap immediately when first appearing or when reduced motion is active
      if (!wasActive || reducedMotion) {
        slot.currentX = slot.targetX;
        slot.currentZ = slot.targetZ;
        slot.currentH = slot.targetH;
        slot.currentR = slot.targetR;
        slot.currentColor.copy(slot.targetColor);
      }
    }
  }

  let lastMs = performance.now();
  function tick(nowMs) {
    if (destroyed) return;
    rafId = requestAnimationFrame(tick);
    if (contextLost) return;

    const dt = clamp((nowMs - lastMs) * 0.001, 0, 0.05);
    lastMs = nowMs;
    const nowSec = nowMs * 0.001;
    const lerpAmt = reducedMotion ? 1 : clamp(dt * 4.5, 0, 1);

    // Smooth color transitions
    bgColor.lerp(targetBg, lerpAmt * 0.8);
    fog.color.copy(bgColor);
    primaryColor.lerp(targetPrimary, lerpAmt);
    accentColor.lerp(targetAccent, lerpAmt);

    leftSpot.color.copy(primaryColor);
    rightSpot.color.copy(accentColor);
    leftSpot.intensity = 62 * spotlightIntensity;
    rightSpot.intensity = 62 * spotlightIntensity;
    leftBeamMat.color.copy(primaryColor);
    rightBeamMat.color.copy(accentColor);
    leftBeamMat.opacity = 0.045 * spotlightIntensity;
    rightBeamMat.opacity = 0.045 * spotlightIntensity;

    innerFloorRing.mat.color.copy(primaryColor);
    daisRimRing.mat.color.copy(accentColor);
    outerFloorRing.mat.color.copy(primaryColor);
    pillarPrimaryMat.color.copy(primaryColor);
    pillarAccentMat.color.copy(accentColor);
    neonHaloMat.color.copy(accentColor);
    holoGyroMat.color.copy(primaryColor);
    beaconMat.color.copy(accentColor);

    // Overhead holographic ring & spotlight sweep
    if (!reducedMotion) {
      haloGroup.rotation.y = nowSec * 0.22;
      holoGyro.rotation.z = nowSec * 0.35;
      holoGyro.rotation.x = Math.PI * 0.42 + Math.sin(nowSec * 0.5) * 0.14;

      const sway = Math.sin(nowSec * 0.48) * 1.4;
      leftSpot.target.position.set(-1.1 + sway * 0.45, 0.4, -0.5 + Math.cos(nowSec * 0.35) * 0.6);
      rightSpot.target.position.set(1.1 - sway * 0.45, 0.4, -0.5 + Math.sin(nowSec * 0.38) * 0.6);
      leftBeam.rotation.z = -0.52 + sway * 0.06;
      rightBeam.rotation.z = 0.52 - sway * 0.06;
    }

    // Smooth camera orbit driven by Bend's scene.camera
    camCurrentPos.lerp(camTargetPos, reducedMotion ? 1 : clamp(dt * 3.0, 0, 1));
    if (reducedMotion) {
      camera.position.copy(camCurrentPos);
    } else {
      camera.position.set(
        camCurrentPos.x + Math.sin(nowSec * 0.24) * 0.65,
        camCurrentPos.y + Math.sin(nowSec * 0.36) * 0.14,
        camCurrentPos.z + Math.cos(nowSec * 0.2) * 0.32,
      );
    }
    camera.lookAt(camLookAt);

    // Update pedestals smoothly
    for (let i = 0; i < MAX_PEDESTALS; i += 1) {
      const slot = pedestals[i];
      if (!slot.active) continue;
      slot.currentX += (slot.targetX - slot.currentX) * lerpAmt;
      slot.currentZ += (slot.targetZ - slot.currentZ) * lerpAmt;
      slot.currentH += (slot.targetH - slot.currentH) * lerpAmt;
      slot.currentR += (slot.targetR - slot.currentR) * lerpAmt;
      slot.currentColor.lerp(slot.targetColor, lerpAmt);
      applyPedestalGeometry(slot, nowSec, i);
    }

    // Ambient floating dust motes
    if (!reducedMotion) {
      const posAttr = dustGeo.getAttribute("position");
      const arr = posAttr.array;
      for (let i = 0; i < DUST_COUNT; i += 1) {
        const yIdx = i * 3 + 1;
        arr[yIdx] += dustSpeeds[i] * dt;
        if (arr[yIdx] > 8.2) {
          arr[yIdx] = 0.4;
        }
      }
      posAttr.needsUpdate = true;
    }

    // 3D Confetti burst update
    if (confettiActive) {
      confettiAge += dt;
      let anyVisible = false;
      for (let i = 0; i < CONFETTI_COUNT; i += 1) {
        const p = confettiState[i];
        p.vy -= 4.2 * dt;
        p.vx *= 1 - 0.65 * dt;
        p.vz *= 1 - 0.65 * dt;
        p.x += (p.vx + Math.sin(nowSec * 3.8 + p.phase) * 0.55) * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rx += p.vrx * dt;
        p.ry += p.vry * dt;
        p.rz += p.vrz * dt;

        if (p.y > 0.08 && confettiAge < 6.5) {
          anyVisible = true;
          const fadeScale = confettiAge > 5.0 ? clamp((6.5 - confettiAge) / 1.5, 0, 1) : 1;
          tempObj.position.set(p.x, p.y, p.z);
          tempObj.rotation.set(p.rx, p.ry, p.rz);
          tempObj.scale.set(fadeScale, fadeScale, fadeScale);
        } else {
          tempObj.position.set(0, -10, 0);
          tempObj.scale.set(0, 0, 0);
        }
        tempObj.updateMatrix();
        confettiMesh.setMatrixAt(i, tempObj.matrix);
      }
      confettiMesh.instanceMatrix.needsUpdate = true;
      if (!anyVisible) {
        confettiActive = false;
        confettiMesh.visible = false;
      }
    }

    try {
      renderer.render(scene, camera);
    } catch {
      // Never leak transient render errors to console/pageerror.
    }
  }

  resize(initW, initH);
  rafId = requestAnimationFrame(tick);

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (rafId) cancelAnimationFrame(rafId);
    canvasEl.removeEventListener("webglcontextlost", onContextLost, false);
    canvasEl.removeEventListener("webglcontextrestored", onContextRestored, false);
    if (motionQuery) {
      if (typeof motionQuery.removeEventListener === "function") {
        motionQuery.removeEventListener("change", onMotionChange);
      } else if (typeof motionQuery.removeListener === "function") {
        motionQuery.removeListener(onMotionChange);
      }
    }
    for (let i = 0; i < disposables.geometries.length; i += 1) {
      disposables.geometries[i].dispose();
    }
    for (let i = 0; i < disposables.materials.length; i += 1) {
      disposables.materials[i].dispose();
    }
    try {
      renderer.dispose();
    } catch {
      // Ignore dispose errors during teardown.
    }
  }

  return { update, resize, destroy };
}
