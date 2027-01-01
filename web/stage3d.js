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

const TOKENS = Object.freeze({
  carbon: 0x11100f,
  surface: 0x1b1917,
  elevated: 0x262320,
  cream: 0xf6f1e7,
  signal: 0xd4ff3f,
  vermilion: 0xf04e23,
  marigold: 0xf7b731,
  emerald: 0x24d17e,
});

const DEFAULT_COLORS = Object.freeze({
  primary: "#d4ff3f",
  accent: "#f04e23",
});

const CONFETTI_PALETTE = [
  TOKENS.vermilion,
  TOKENS.vermilion,
  TOKENS.marigold,
  TOKENS.signal,
  TOKENS.emerald,
  TOKENS.cream,
];

const PHASE_MOODS = Object.freeze({
  lobby: Object.freeze({
    hemiIntensity: 0.85,
    ambientIntensity: 0.42,
    keyIntensity: 20,
    rimColor: TOKENS.cream,
    rimIntensity: 1.05,
    spotMult: 0.92,
    beamOpacity: 0.036,
    ringOpacity: 0.62,
    haloSpeed: 0.14,
    swayAmp: 0.85,
    exposure: 1.05,
    dustColor: TOKENS.cream,
    dustOpacity: 0.34,
    primaryOverride: TOKENS.signal,
    accentOverride: TOKENS.vermilion,
    primaryMix: 0,
    accentMix: 0,
  }),
  vote: Object.freeze({
    hemiIntensity: 0.56,
    ambientIntensity: 0.28,
    keyIntensity: 14,
    rimColor: TOKENS.vermilion,
    rimIntensity: 1.75,
    spotMult: 1.32,
    beamOpacity: 0.068,
    ringOpacity: 0.9,
    haloSpeed: 0.34,
    swayAmp: 1.9,
    exposure: 1.12,
    dustColor: TOKENS.marigold,
    dustOpacity: 0.44,
    primaryOverride: TOKENS.marigold,
    accentOverride: TOKENS.vermilion,
    primaryMix: 0.38,
    accentMix: 0.58,
  }),
  reveal: Object.freeze({
    hemiIntensity: 0.94,
    ambientIntensity: 0.44,
    keyIntensity: 28,
    rimColor: TOKENS.signal,
    rimIntensity: 1.95,
    spotMult: 1.56,
    beamOpacity: 0.084,
    ringOpacity: 0.96,
    haloSpeed: 0.44,
    swayAmp: 1.15,
    exposure: 1.18,
    dustColor: TOKENS.signal,
    dustOpacity: 0.52,
    primaryOverride: TOKENS.signal,
    accentOverride: TOKENS.marigold,
    primaryMix: 0.55,
    accentMix: 0.48,
  }),
  scoreboard: Object.freeze({
    hemiIntensity: 1.02,
    ambientIntensity: 0.48,
    keyIntensity: 30,
    rimColor: TOKENS.marigold,
    rimIntensity: 1.85,
    spotMult: 1.4,
    beamOpacity: 0.072,
    ringOpacity: 0.94,
    haloSpeed: 0.26,
    swayAmp: 1.1,
    exposure: 1.16,
    dustColor: TOKENS.marigold,
    dustOpacity: 0.5,
    primaryOverride: TOKENS.signal,
    accentOverride: TOKENS.marigold,
    primaryMix: 0.35,
    accentMix: 0.65,
  }),
  active: Object.freeze({
    hemiIntensity: 0.78,
    ambientIntensity: 0.36,
    keyIntensity: 22,
    rimColor: TOKENS.cream,
    rimIntensity: 1.2,
    spotMult: 1.06,
    beamOpacity: 0.046,
    ringOpacity: 0.74,
    haloSpeed: 0.22,
    swayAmp: 1.3,
    exposure: 1.08,
    dustColor: TOKENS.cream,
    dustOpacity: 0.38,
    primaryOverride: TOKENS.signal,
    accentOverride: TOKENS.vermilion,
    primaryMix: 0,
    accentMix: 0,
  }),
});

function getPhaseMood(phase) {
  const p = typeof phase === "string" ? phase.toLowerCase() : "";
  if (!p || p === "lobby") return PHASE_MOODS.lobby;
  if (p === "scoreboard" || p === "gameover" || p === "podium") {
    return PHASE_MOODS.scoreboard;
  }
  if (p === "reveal" || p === "boomerang" || p.includes("reveal")) {
    return PHASE_MOODS.reveal;
  }
  if (
    p === "vote" ||
    p === "guess" ||
    p.includes("vote") ||
    p.includes("guess")
  ) {
    return PHASE_MOODS.vote;
  }
  return PHASE_MOODS.active;
}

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
    alpha: true,
    premultipliedAlpha: true,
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
      alpha: true,
      premultipliedAlpha: true,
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
  let loopRunning = false;
  let pageHidden = typeof document !== "undefined" ? Boolean(document.hidden) : false;
  let confettiActive = false;
  let phaseFlash = 0;
  let settledFrames = 0;
  let lastRenderMs = 0;
  const MIN_FRAME_MS = 33;

  const scheduleTick = () => {
    if (destroyed || pageHidden || contextLost || loopRunning) return;
    loopRunning = true;
    rafId = requestAnimationFrame(tick);
  };

  const stopTick = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    loopRunning = false;
  };

  const wake = () => {
    settledFrames = 0;
    lastRenderMs = 0;
    scheduleTick();
  };

  const onContextLost = (ev) => {
    ev.preventDefault();
    contextLost = true;
    stopTick();
  };
  const onContextRestored = () => {
    contextLost = false;
    wake();
  };
  const onVisibilityChange = () => {
    pageHidden = typeof document !== "undefined" ? Boolean(document.hidden) : false;
    if (pageHidden) {
      stopTick();
    } else {
      lastMs = performance.now();
      wake();
    }
  };
  canvasEl.addEventListener("webglcontextlost", onContextLost, false);
  canvasEl.addEventListener("webglcontextrestored", onContextRestored, false);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange, false);
  }

  const motionQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
  let reducedMotion = Boolean(motionQuery && motionQuery.matches);
  const onMotionChange = (ev) => {
    reducedMotion = Boolean(ev.matches);
    if (reducedMotion) {
      phaseFlash = 0;
      confettiActive = false;
      confettiMesh.visible = false;
    }
    wake();
  };
  if (motionQuery) {
    if (typeof motionQuery.addEventListener === "function") {
      motionQuery.addEventListener("change", onMotionChange);
    } else if (typeof motionQuery.addListener === "function") {
      motionQuery.addListener(onMotionChange);
    }
  }

  // Renderer defaults — strictly transparent so #tv-stage-backdrop shows cleanly behind the 3D stage
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = PHASE_MOODS.lobby.exposure;
  renderer.setClearColor(0x000000, 0);
  renderer.setClearAlpha(0);
  renderer.shadowMap.enabled = false;

  const initW = Math.max(
    1,
    Math.floor(canvasEl.clientWidth || window.innerWidth || 1280),
  );
  const initH = Math.max(
    1,
    Math.floor(canvasEl.clientHeight || window.innerHeight || 720),
  );

  // Scene with transparent background and no opaque fog so photographic backdrops shine cleanly
  const scene = new THREE.Scene();
  scene.background = null;
  scene.fog = null;

  const primaryColor = parseColor(DEFAULT_COLORS.primary, DEFAULT_COLORS.primary);
  const targetPrimary = primaryColor.clone();
  const baseTargetPrimary = primaryColor.clone();
  const accentColor = parseColor(DEFAULT_COLORS.accent, DEFAULT_COLORS.accent);
  const targetAccent = accentColor.clone();
  const baseTargetAccent = accentColor.clone();
  const moodRimColor = new THREE.Color(PHASE_MOODS.lobby.rimColor);
  const targetRimColor = moodRimColor.clone();
  const moodDustColor = new THREE.Color(PHASE_MOODS.lobby.dustColor);
  const targetDustColor = moodDustColor.clone();
  const tempMoodColor = new THREE.Color();

  // Camera
  const camera = new THREE.PerspectiveCamera(44, initW / initH, 0.1, 80);
  const camTargetPos = new THREE.Vector3(0, 4.4, 11.2);
  const camCurrentPos = camTargetPos.clone();
  const camLookAt = new THREE.Vector3(0, 1.35, -0.4);
  camera.position.copy(camCurrentPos);
  camera.lookAt(camLookAt);

  // Broadcast Print Studio lighting (warm bone-cream key, carbon bounce, crisp rear rim)
  const hemiLight = new THREE.HemisphereLight(
    TOKENS.cream,
    TOKENS.surface,
    PHASE_MOODS.lobby.hemiIntensity,
  );
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(
    TOKENS.elevated,
    PHASE_MOODS.lobby.ambientIntensity,
  );
  scene.add(ambientLight);

  const centerKeyLight = new THREE.PointLight(
    TOKENS.cream,
    PHASE_MOODS.lobby.keyIntensity,
    26,
    1.4,
  );
  centerKeyLight.position.set(0, 6.8, 2.6);
  scene.add(centerKeyLight);

  const rearRimLight = new THREE.DirectionalLight(
    PHASE_MOODS.lobby.rimColor,
    PHASE_MOODS.lobby.rimIntensity,
  );
  rearRimLight.position.set(0, 5.4, -8.5);
  scene.add(rearRimLight);

  const leftSpot = new THREE.SpotLight(
    primaryColor.getHex(),
    66,
    34,
    Math.PI * 0.23,
    0.62,
    1.2,
  );
  leftSpot.position.set(-7.5, 8.2, 4.2);
  leftSpot.target.position.set(-1.1, 0.4, -0.5);
  scene.add(leftSpot, leftSpot.target);

  const rightSpot = new THREE.SpotLight(
    accentColor.getHex(),
    66,
    34,
    Math.PI * 0.23,
    0.62,
    1.2,
  );
  rightSpot.position.set(7.5, 8.2, 4.2);
  rightSpot.target.position.set(1.1, 0.4, -0.5);
  scene.add(rightSpot, rightSpot.target);

  // Subtle volumetric light cones matching left/right spotlights
  const beamGeo = trackGeo(new THREE.ConeGeometry(2.5, 11.4, 24, 1, true));
  beamGeo.translate(0, -5.7, 0);
  const leftBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: primaryColor.getHex(),
      transparent: true,
      opacity: PHASE_MOODS.lobby.beamOpacity,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const rightBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: accentColor.getHex(),
      transparent: true,
      opacity: PHASE_MOODS.lobby.beamOpacity,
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

  // Broadcast Print Studio translucent floor & concentric registration rings
  const floorGroup = new THREE.Group();
  scene.add(floorGroup);

  const floorGeo = trackGeo(new THREE.CircleGeometry(15.5, 64));
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: TOKENS.carbon,
      roughness: 0.36,
      metalness: 0.45,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    }),
  );
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorGroup.add(floorMesh);

  // Subtle print-registration studio grid
  const floorGrid = new THREE.GridHelper(22, 22, TOKENS.cream, 0x5c554c);
  floorGrid.position.y = 0.008;
  const gridMats = Array.isArray(floorGrid.material)
    ? floorGrid.material
    : [floorGrid.material];
  for (let i = 0; i < gridMats.length; i += 1) {
    gridMats[i].transparent = true;
    gridMats[i].opacity = 0.08;
    gridMats[i].depthWrite = false;
    trackMat(gridMats[i]);
  }
  trackGeo(floorGrid.geometry);
  floorGroup.add(floorGrid);

  // Elevated studio dais (light glass-smoke ring letting colorful stage backdrops shine)
  const daisGeo = trackGeo(new THREE.CylinderGeometry(6.1, 6.6, 0.14, 64));
  const daisMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: TOKENS.surface,
      roughness: 0.32,
      metalness: 0.48,
      transparent: true,
      opacity: 0.28,
    }),
  );
  const dais = new THREE.Mesh(daisGeo, daisMat);
  dais.position.y = 0.07;
  floorGroup.add(dais);

  // Glowing floor ring halos
  const makeFloorRing = (radius, tube, colorHex, y, opacity = 0.78) => {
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

  const innerFloorRing = makeFloorRing(3.4, 0.032, primaryColor.getHex(), 0.146, 0.58);
  const daisRimRing = makeFloorRing(6.12, 0.052, accentColor.getHex(), 0.142, 0.85);
  const outerFloorRing = makeFloorRing(8.9, 0.026, TOKENS.cream, 0.02, 0.32);

  // Cyclorama back arc accent pillars framing the photographic backdrop
  const pillarCount = 12;
  const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 7.6, 8));
  const pillarPrimaryMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: primaryColor.getHex(),
      transparent: true,
      opacity: 0.34,
    }),
  );
  const pillarAccentMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: accentColor.getHex(),
      transparent: true,
      opacity: 0.3,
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

  // Overhead rotating broadcast truss / ring halo
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 5.7, -1.2);
  scene.add(haloGroup);

  const trussGeo = trackGeo(new THREE.TorusGeometry(5.6, 0.11, 12, 64));
  const trussMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: TOKENS.elevated,
      roughness: 0.34,
      metalness: 0.78,
    }),
  );
  const trussRing = new THREE.Mesh(trussGeo, trussMat);
  trussRing.rotation.x = Math.PI / 2;
  haloGroup.add(trussRing);

  const neonHaloGeo = trackGeo(new THREE.TorusGeometry(5.28, 0.052, 10, 72));
  const neonHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: accentColor.getHex(),
      transparent: true,
      opacity: 0.85,
    }),
  );
  const neonHalo = new THREE.Mesh(neonHaloGeo, neonHaloMat);
  neonHalo.rotation.x = Math.PI / 2;
  haloGroup.add(neonHalo);

  const holoGyroGeo = trackGeo(new THREE.TorusGeometry(4.4, 0.03, 8, 64));
  const holoGyroMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: primaryColor.getHex(),
      transparent: true,
      opacity: 0.52,
    }),
  );
  const holoGyro = new THREE.Mesh(holoGyroGeo, holoGyroMat);
  holoGyro.rotation.x = Math.PI * 0.42;
  haloGroup.add(holoGyro);

  const beaconGeo = trackGeo(new THREE.OctahedronGeometry(0.13, 0));
  const beaconMat = trackMat(
    new THREE.MeshBasicMaterial({ color: TOKENS.marigold }),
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
        color: TOKENS.surface,
        roughness: 0.34,
        metalness: 0.56,
      }),
    );
    const baseMesh = new THREE.Mesh(baseGeo, bodyMat);
    baseMesh.position.y = 0.09;
    group.add(baseMesh);

    const shaftMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: TOKENS.elevated,
        emissive: TOKENS.carbon,
        emissiveIntensity: 0.35,
        roughness: 0.28,
        metalness: 0.52,
      }),
    );
    const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
    group.add(shaftMesh);

    const capMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: TOKENS.signal,
        emissive: TOKENS.signal,
        emissiveIntensity: 0.25,
        roughness: 0.24,
        metalness: 0.45,
      }),
    );
    const capMesh = new THREE.Mesh(capGeo, capMat);
    group.add(capMesh);

    const rimMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: TOKENS.vermilion,
        transparent: true,
        opacity: 0.85,
      }),
    );
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.rotation.x = Math.PI / 2;
    group.add(rimMesh);

    const floorHaloMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: TOKENS.signal,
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
        color: TOKENS.marigold,
        transparent: true,
        opacity: 0.96,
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

  // Ambient floating studio dust motes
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
      color: PHASE_MOODS.lobby.dustColor,
      size: 0.06,
      transparent: true,
      opacity: PHASE_MOODS.lobby.dustOpacity,
      depthWrite: false,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // 3D Confetti Burst particle system (InstancedMesh)
  const confettiGeo = trackGeo(new THREE.PlaneGeometry(0.18, 0.095));
  const confettiMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: TOKENS.cream,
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

  let confettiAge = 0;
  let prevConfettiFlag = false;
  let prevPhase = "";
  let currentMood = PHASE_MOODS.lobby;
  let animSec = 0;
  let haloAngle = 0;
  let gyroAngle = 0;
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
    wake();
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
      slot.rimMat.color.setHex(TOKENS.cream).lerp(slot.currentColor, 0.32);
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
    const dpr = clamp(window.devicePixelRatio || 1, 1, 1.25);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    wake();
  }

  function update(sceneState) {
    if (destroyed) return;
    const s = parseScene(sceneState);
    if (!s) return;

    const phase = typeof s.phase === "string" ? s.phase : "";
    const nextMood = getPhaseMood(phase);
    const phaseChanged = phase !== prevPhase;
    currentMood = nextMood;

    baseTargetPrimary.copy(parseColor(s.primary, DEFAULT_COLORS.primary));
    baseTargetAccent.copy(parseColor(s.accent, DEFAULT_COLORS.accent));
    targetPrimary.copy(baseTargetPrimary);
    if (nextMood.primaryMix > 0) {
      tempMoodColor.setHex(nextMood.primaryOverride);
      targetPrimary.lerp(tempMoodColor, nextMood.primaryMix);
    }
    targetAccent.copy(baseTargetAccent);
    if (nextMood.accentMix > 0) {
      tempMoodColor.setHex(nextMood.accentOverride);
      targetAccent.lerp(tempMoodColor, nextMood.accentMix);
    }
    targetRimColor.setHex(nextMood.rimColor);
    targetDustColor.setHex(nextMood.dustColor);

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

    if (phaseChanged && prevPhase !== "" && !reducedMotion) {
      if (nextMood === PHASE_MOODS.reveal || nextMood === PHASE_MOODS.scoreboard) {
        phaseFlash = 1.0;
      } else if (nextMood === PHASE_MOODS.vote) {
        phaseFlash = 0.55;
      }
    }

    const wantConfetti = Boolean(s.confetti);
    if (wantConfetti && (!prevConfettiFlag || phaseChanged)) {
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
    wake();
  }

  let lastMs = performance.now();
  function tick(nowMs) {
    loopRunning = false;
    rafId = 0;
    if (destroyed || pageHidden || contextLost) return;

    if (lastRenderMs > 0 && nowMs - lastRenderMs < MIN_FRAME_MS) {
      scheduleTick();
      return;
    }
    lastRenderMs = nowMs;

    const dt = clamp((nowMs - lastMs) * 0.001, 0, 0.05);
    lastMs = nowMs;
    if (!reducedMotion) {
      animSec += dt;
      phaseFlash = Math.max(0, phaseFlash - dt * 2.1);
    } else {
      phaseFlash = 0;
    }

    const lerpAmt = reducedMotion ? 1 : clamp(dt * 5.2, 0, 1);
    const moodLerp = reducedMotion ? 1 : clamp(dt * 4.0, 0, 1);

    // Smooth Broadcast Print Studio color & phase mood transitions
    primaryColor.lerp(targetPrimary, lerpAmt);
    accentColor.lerp(targetAccent, lerpAmt);
    moodRimColor.lerp(targetRimColor, moodLerp);
    moodDustColor.lerp(targetDustColor, moodLerp);

    const flashBoost = reducedMotion ? 0 : phaseFlash * 0.45;
    hemiLight.intensity += (currentMood.hemiIntensity + flashBoost * 0.3 - hemiLight.intensity) * moodLerp;
    ambientLight.intensity += (currentMood.ambientIntensity - ambientLight.intensity) * moodLerp;
    centerKeyLight.intensity += (currentMood.keyIntensity + flashBoost * 10 - centerKeyLight.intensity) * moodLerp;
    rearRimLight.color.copy(moodRimColor);
    rearRimLight.intensity += (currentMood.rimIntensity + flashBoost * 0.9 - rearRimLight.intensity) * moodLerp;
    renderer.toneMappingExposure += (currentMood.exposure + flashBoost * 0.14 - renderer.toneMappingExposure) * moodLerp;

    const effectiveSpot = spotlightIntensity * currentMood.spotMult + flashBoost * 0.35;
    leftSpot.color.copy(primaryColor);
    rightSpot.color.copy(accentColor);
    leftSpot.intensity = 62 * effectiveSpot;
    rightSpot.intensity = 62 * effectiveSpot;
    leftBeamMat.color.copy(primaryColor);
    rightBeamMat.color.copy(accentColor);
    leftBeamMat.opacity = clamp(currentMood.beamOpacity * spotlightIntensity + flashBoost * 0.025, 0.02, 0.13);
    rightBeamMat.opacity = clamp(currentMood.beamOpacity * spotlightIntensity + flashBoost * 0.025, 0.02, 0.13);

    innerFloorRing.mat.color.copy(primaryColor);
    innerFloorRing.mat.opacity += (currentMood.ringOpacity * 0.88 - innerFloorRing.mat.opacity) * moodLerp;
    daisRimRing.mat.color.copy(accentColor);
    daisRimRing.mat.opacity += (currentMood.ringOpacity + flashBoost * 0.12 - daisRimRing.mat.opacity) * moodLerp;
    outerFloorRing.mat.color.copy(moodRimColor);
    outerFloorRing.mat.opacity += (currentMood.ringOpacity * 0.52 - outerFloorRing.mat.opacity) * moodLerp;
    pillarPrimaryMat.color.copy(primaryColor);
    pillarAccentMat.color.copy(accentColor);
    neonHaloMat.color.copy(accentColor);
    neonHaloMat.opacity = clamp(currentMood.ringOpacity + flashBoost * 0.12, 0.45, 0.98);
    holoGyroMat.color.copy(primaryColor);
    holoGyroMat.opacity = clamp(currentMood.ringOpacity * 0.72, 0.3, 0.82);
    beaconMat.color.copy(moodRimColor);
    dustMat.color.copy(moodDustColor);
    dustMat.opacity += (currentMood.dustOpacity - dustMat.opacity) * moodLerp;

    // Overhead broadcast ring & spotlight sweep (frozen under reduced motion)
    if (!reducedMotion) {
      haloAngle += dt * currentMood.haloSpeed;
      gyroAngle += dt * (currentMood.haloSpeed * 1.55);
      haloGroup.rotation.y = haloAngle;
      holoGyro.rotation.z = gyroAngle;
      holoGyro.rotation.x = Math.PI * 0.42 + Math.sin(animSec * 0.5) * 0.14;

      const sway = Math.sin(animSec * 0.52) * currentMood.swayAmp;
      leftSpot.target.position.set(-1.1 + sway * 0.45, 0.4, -0.5 + Math.cos(animSec * 0.35) * 0.6);
      rightSpot.target.position.set(1.1 - sway * 0.45, 0.4, -0.5 + Math.sin(animSec * 0.38) * 0.6);
      leftBeam.rotation.z = -0.52 + sway * 0.06;
      rightBeam.rotation.z = 0.52 - sway * 0.06;
    }

    // Smooth camera orbit driven by Bend's scene.camera
    camCurrentPos.lerp(camTargetPos, reducedMotion ? 1 : clamp(dt * 3.0, 0, 1));
    if (reducedMotion) {
      camera.position.copy(camCurrentPos);
    } else {
      camera.position.set(
        camCurrentPos.x + Math.sin(animSec * 0.24) * 0.6,
        camCurrentPos.y + Math.sin(animSec * 0.36) * 0.12,
        camCurrentPos.z + Math.cos(animSec * 0.2) * 0.3,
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
      applyPedestalGeometry(slot, animSec, i);
    }

    // Ambient floating dust motes (frozen under reduced motion)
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

    // 3D Confetti burst update (cleared immediately under reduced motion)
    if (confettiActive && !reducedMotion) {
      confettiAge += dt;
      let anyVisible = false;
      for (let i = 0; i < CONFETTI_COUNT; i += 1) {
        const p = confettiState[i];
        p.vy -= 4.2 * dt;
        p.vx *= 1 - 0.65 * dt;
        p.vz *= 1 - 0.65 * dt;
        p.x += (p.vx + Math.sin(animSec * 3.8 + p.phase) * 0.55) * dt;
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

    const eps = 0.008;
    let settled = phaseFlash === 0 && !confettiActive;
    if (settled) {
      const colorDist =
        Math.abs(primaryColor.r - targetPrimary.r) +
        Math.abs(primaryColor.g - targetPrimary.g) +
        Math.abs(primaryColor.b - targetPrimary.b) +
        Math.abs(accentColor.r - targetAccent.r) +
        Math.abs(accentColor.g - targetAccent.g) +
        Math.abs(accentColor.b - targetAccent.b);
      const camDist = camCurrentPos.distanceTo(camTargetPos);
      if (colorDist > eps || camDist > eps || Math.abs(currentMood.hemiIntensity - hemiLight.intensity) > eps || Math.abs(currentMood.exposure - renderer.toneMappingExposure) > eps) {
        settled = false;
      }
    }
    if (settled) {
      for (let i = 0; i < MAX_PEDESTALS; i += 1) {
        const slot = pedestals[i];
        if (!slot.active) continue;
        if (
          Math.abs(slot.targetX - slot.currentX) > eps ||
          Math.abs(slot.targetZ - slot.currentZ) > eps ||
          Math.abs(slot.targetH - slot.currentH) > eps ||
          Math.abs(slot.targetR - slot.currentR) > eps
        ) {
          settled = false;
          break;
        }
      }
    }
    if (settled) {
      settledFrames += 1;
      if (settledFrames > 20) {
        return;
      }
    } else {
      settledFrames = 0;
    }
    scheduleTick();
  }

  resize(initW, initH);

  function triggerConfetti() {
    if (destroyed || reducedMotion) return;
    triggerConfettiBurst();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stopTick();
    canvasEl.removeEventListener("webglcontextlost", onContextLost, false);
    canvasEl.removeEventListener("webglcontextrestored", onContextRestored, false);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange, false);
    }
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

  return { update, setState: update, resize, triggerConfetti, wake, destroy };
}
