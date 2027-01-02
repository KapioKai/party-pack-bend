/* TV Slop — v8.9.0 Cinematic Multi-Shot Articulated-Skeleton Intro (7.6s)
 *
 * Shot 1 (0.00-1.35s): Wide 1-point perspective living room — bored slump, blink, finger tap, sigh
 * Shot 2 (1.35-2.25s): Hard cut to tight Face Close-Up — blink, sigh puff, eyes dart, brow cock & smirk
 * Shot 3 (2.25-3.05s): Hard cut to Extreme Remote + Hand Close-Up — thumb smash, *CLICK*, IR flash
 * Shot 4 (3.05-5.35s): Hard cut to Tight CRT Close-Up — beam, static, 5 bars, 6 real SVG game titles
 * Shot 5 (5.35-6.50s): Over-the-shoulder Reaction Shot — real TV SLOP crest, skeleton leaps upright
 * Shot 6 (6.50-7.60s): 2-layer parallax push-in straight through the CRT into the live hub
 *
 * Driven deterministically by requestAnimationFrame -> renderAt(ms).
 * Supports ?intro=1&intro_scrub=1 + window.__setIntroTime(ms) for exact storyboard inspection.
 * Zero innerHTML, zero emojis, strict safe DOM helpers.
 */
import { el, svgEl, asStr } from './dom.js';
import { buildPackCrestSvg, buildGameLogoSvg } from './svg_art.js';

let activeIntroCleanup = null;

const INTRO_MS = 7600;
const SFX_CLICK_MS = 2520;
const SFX_POWER_MS = 3060;
const SFX_STATIC_MS = 3200;
const SFX_LOCK_MS = 5360;

/* 6 real game title channels surfed during Shot 4 (4050-5350ms) */
const CHANNEL_MONTAGE = [
  { gid: 'quip_clash', ch: '02', bg1: '#2a0f26', bg2: '#7c1d30', glow: '#f97316', tint: '#fb923c', start: 4050, end: 4270 },
  { gid: 'bluffalo', ch: '03', bg1: '#270a1c', bg2: '#5c1430', glow: '#fbbf24', tint: '#fbbf24', start: 4270, end: 4490 },
  { gid: 'doodle_duel', ch: '04', bg1: '#0a1f36', bg2: '#0c4a6e', glow: '#22d3ee', tint: '#38bdf8', start: 4490, end: 4710 },
  { gid: 'vibe_scale', ch: '05', bg1: '#082625', bg2: '#134e4a', glow: '#d4ff3f', tint: '#2dd4bf', start: 4710, end: 4930 },
  { gid: 'dream_deck', ch: '11', bg1: '#140c2e', bg2: '#312e81', glow: '#f5d061', tint: '#c084fc', start: 4930, end: 5140 },
  { gid: 'maraton', ch: '12', bg1: '#1e0b36', bg2: '#581c87', glow: '#ec4899', tint: '#f472b6', start: 5140, end: 5350 }
];

const INK = '#12101c';
const SKIN = '#f4c69e';
const SKIN_SHADE = '#de9f74';
const SKIN_HI = '#ffe1c6';
const HOODIE = '#38bdf8';
const HOODIE_SHADE = '#0284c7';
const HOODIE_DARK = '#075985';
const HAIR = '#1f1c2e';
const HAIR_HI = '#3f3b5c';

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function invLerp(t, a, b) {
  return clamp((t - a) / (b - a), 0, 1);
}

function lerp(a, b, u) {
  return a + (b - a) * u;
}

function easeOutCubic(u) {
  return 1 - Math.pow(1 - u, 3);
}

function easeInCubic(u) {
  return u * u * u;
}

function easeInOutQuad(u) {
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
}

function easeOutBack(u, s = 1.75) {
  const c3 = s + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + s * Math.pow(u - 1, 2);
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

function ink(w, extra) {
  return {
    stroke: INK,
    'stroke-width': w,
    'stroke-linejoin': 'round',
    'stroke-linecap': 'round',
    ...(extra || {})
  };
}

function path(d, fill, w, cls, extra) {
  return svgEl('path', {
    class: cls || undefined,
    d,
    fill: fill || 'none',
    ...(w ? ink(w) : {}),
    ...(extra || {})
  });
}

function g(attrs, ...kids) {
  if (typeof attrs === 'string') return svgEl('g', { class: attrs }, ...kids);
  return svgEl('g', attrs || null, ...kids);
}

function setT(node, x, y, rot = 0, sx = 1, sy = sx) {
  if (!node) return;
  const parts = [];
  if (x || y) parts.push(`translate(${x.toFixed(2)} ${y.toFixed(2)})`);
  if (rot) parts.push(`rotate(${rot.toFixed(2)})`);
  if (sx !== 1 || sy !== 1) parts.push(`scale(${sx.toFixed(3)} ${sy.toFixed(3)})`);
  node.setAttribute('transform', parts.length ? parts.join(' ') : '');
}

function setOp(node, o) {
  if (!node) return;
  node.setAttribute('opacity', clamp(o, 0, 1).toFixed(3));
}

function makeRng(seed0) {
  let seed = seed0;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function burstPoints(spikes, orx, ory, irx, iry, jitterAmt = 0.14) {
  const pts = [];
  for (let i = 0; i < spikes * 2; i += 1) {
    const a = (Math.PI * i) / spikes - Math.PI / 2;
    const outer = i % 2 === 0;
    const j = outer ? (i % 4 === 0 ? 1 + jitterAmt * 0.45 : 1 - jitterAmt) : (i % 4 === 1 ? 1 : 0.94);
    const rx = (outer ? orx : irx) * j;
    const ry = (outer ? ory : iry) * j;
    pts.push(`${(Math.cos(a) * rx).toFixed(1)},${(Math.sin(a) * ry).toFixed(1)}`);
  }
  return pts.join(' ');
}

function makeStaticSpecks(seed, count, tones, x0 = 502, y0 = 210, w = 310, h = 204) {
  const next = makeRng(seed);
  const specks = [];
  for (let i = 0; i < count; i += 1) {
    specks.push(svgEl('rect', {
      x: x0 + Math.round(next() * w),
      y: y0 + Math.round(next() * h),
      width: next() > 0.68 ? 16 : (next() > 0.35 ? 7 : 3),
      height: next() > 0.78 ? 5 : 2.5,
      fill: tones[Math.floor(next() * tones.length)],
      opacity: (0.28 + next() * 0.68).toFixed(2)
    }));
  }
  return specks;
}

function makeSunburstRays(cx, cy, r, count, colorA, colorB) {
  const rays = [];
  const step = (Math.PI * 2) / count;
  for (let i = 0; i < count; i += 1) {
    const a0 = i * step;
    const a1 = a0 + step * 0.5;
    const x1 = cx + Math.cos(a0) * r;
    const y1 = cy + Math.sin(a0) * r;
    const x2 = cx + Math.cos(a1) * r;
    const y2 = cy + Math.sin(a1) * r;
    rays.push(svgEl('polygon', {
      points: `${cx},${cy} ${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`,
      fill: i % 2 === 0 ? colorA : colorB,
      opacity: '0.26'
    }));
  }
  return rays;
}

function floorboards() {
  const vpX = 660;
  const vpY = 290;
  const out = [];
  for (let x0 = 320; x0 <= 1000; x0 += 68) {
    const xb = vpX + ((x0 - vpX) * (720 - vpY)) / (452 - vpY);
    out.push(svgEl('line', {
      x1: x0, y1: 452, x2: Math.round(xb), y2: 720,
      stroke: '#160f11', 'stroke-width': 2.4, opacity: '0.66'
    }));
  }
  [468, 492, 524, 568, 628, 692].forEach((y, idx) => {
    out.push(svgEl('line', {
      x1: 0, y1: y, x2: 1280, y2: y,
      stroke: '#160f11', 'stroke-width': 1.5, opacity: '0.3',
      'stroke-dasharray': idx % 2 === 0 ? '86 152' : '112 138'
    }));
  });
  return out;
}

function buildDefs() {
  const stop = (offset, color, op) => svgEl('stop', { offset, 'stop-color': color, 'stop-opacity': op });
  return svgEl('defs', null,
    svgEl('linearGradient', { id: 'ti-wall-grad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
      stop('0%', '#111427', 1), stop('58%', '#212540', 1), stop('100%', '#18182b', 1)),
    svgEl('linearGradient', { id: 'ti-wall-l', x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
      stop('0%', '#0f1224', 1), stop('100%', '#1b1f38', 1)),
    svgEl('linearGradient', { id: 'ti-wall-r', x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
      stop('0%', '#1c2038', 1), stop('100%', '#111424', 1)),
    svgEl('linearGradient', { id: 'ti-floor-grad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
      stop('0%', '#352623', 1), stop('55%', '#261b19', 1), stop('100%', '#140e11', 1)),
    svgEl('linearGradient', { id: 'ti-wood-cab', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
      stop('0%', '#7c4c2f', 1), stop('52%', '#5c341e', 1), stop('100%', '#3d2112', 1)),
    svgEl('linearGradient', { id: 'ti-tv-bezel', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
      stop('0%', '#4a4766', 1), stop('55%', '#323047', 1), stop('100%', '#222033', 1)),
    svgEl('radialGradient', { id: 'ti-lamp-glow', cx: '50%', cy: '50%', r: '50%' },
      stop('0%', '#fef08a', 0.56), stop('50%', '#f59e0b', 0.18), stop('100%', '#f59e0b', 0)),
    svgEl('linearGradient', { id: 'ti-cone-grad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
      stop('0%', '#fde68a', 0.36), stop('70%', '#f59e0b', 0.11), stop('100%', '#fde68a', 0)),
    svgEl('radialGradient', { id: 'ti-screen-glow', cx: '50%', cy: '50%', r: '52%' },
      stop('0%', '#d4ff3f', 0.56), stop('42%', '#38bdf8', 0.25), stop('100%', '#0ea5e9', 0)),
    svgEl('radialGradient', { id: 'ti-flood-glow', cx: '50%', cy: '45%', r: '54%' },
      stop('0%', '#bef264', 0.45), stop('46%', '#38bdf8', 0.22), stop('100%', '#0ea5e9', 0)),
    svgEl('radialGradient', { id: 'ti-ir-flare', cx: '50%', cy: '50%', r: '50%' },
      stop('0%', '#fff1f2', 0.96), stop('28%', '#fb7185', 0.72), stop('68%', '#ef4444', 0.26), stop('100%', '#ef4444', 0)),
    svgEl('linearGradient', { id: 'ti-shimmer-grad', x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
      stop('0%', '#ffffff', 0), stop('50%', '#ffffff', 0.24), stop('100%', '#ffffff', 0)),
    svgEl('linearGradient', { id: 'ti-remote-body', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
      stop('0%', '#334155', 1), stop('45%', '#1f2937', 1), stop('100%', '#0f172a', 1)),
    svgEl('linearGradient', { id: 'ti-cu-bg', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
      stop('0%', '#0e1326', 1), stop('55%', '#1f1635', 1), stop('100%', '#0a1020', 1)),
    svgEl('radialGradient', { id: 'ti-vignette', cx: '50%', cy: '50%', r: '72%' },
      stop('58%', '#05060c', 0), stop('100%', '#05060c', 0.72)),
    svgEl('pattern', { id: 'ti-scanlines', width: 4, height: 4, patternUnits: 'userSpaceOnUse' },
      svgEl('rect', { x: 0, y: 0, width: 4, height: 1.5, fill: '#000000', opacity: '0.2' })),
    svgEl('clipPath', { id: 'ti-crt-clip' },
      svgEl('path', { d: 'M512 222 Q657 208 802 222 Q816 312 802 402 Q657 416 512 402 Q498 312 512 222 Z' })),
    svgEl('clipPath', { id: 'ti-window-clip' },
      svgEl('polygon', { points: '86,126 232,174 232,312 86,292' })),
    ...CHANNEL_MONTAGE.map((ch) =>
      svgEl('linearGradient', { id: `ti-chbg-${ch.gid}`, x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
        stop('0%', ch.bg1, 1), stop('100%', ch.bg2, 1))
    )
  );
}

/* --- Midground: richly detailed 1-point perspective living room --- */
function buildRoom() {
  const starPts = [[104, 154], [148, 166], [202, 192], [126, 206], [190, 232], [116, 246]];
  const stars = starPts.map(([cx, cy], i) =>
    svgEl('circle', { class: `ti-star ti-star-${i + 1}`, cx, cy, r: i % 2 ? 1.8 : 2.5, fill: '#fef9c3' }));

  const motesPts = [[376, 244], [448, 336], [928, 210], [1004, 344], [274, 356], [892, 124], [1062, 260], [1110, 318]];
  const motes = motesPts.map(([cx, cy], i) =>
    svgEl('circle', { class: `ti-mote ti-mote-${i + 1}`, cx, cy, r: i % 3 === 0 ? 2.8 : 1.9, fill: '#fef3c7' }));

  /* Distant skyline silhouettes inside the angled night window */
  const skyline = [
    [88, 242, 22, 60], [110, 224, 24, 80], [136, 248, 20, 62],
    [158, 214, 26, 98], [186, 236, 24, 78], [210, 250, 26, 68]
  ].map(([x, y, w, h], i) => g(null,
    svgEl('rect', { x, y, width: w, height: h, fill: '#080e20' }),
    svgEl('rect', { x: x + 4, y: y + 10, width: 4, height: 5, fill: i % 2 === 0 ? '#fde68a' : '#38bdf8', opacity: '0.68' }),
    svgEl('rect', { x: x + 11, y: y + 22, width: 4, height: 5, fill: '#fde68a', opacity: i % 3 === 0 ? '0.8' : '0.32' })
  ));

  const roomCloud = g('ti-cloud',
    path('M64 240 Q74 224 92 230 Q104 214 124 224 Q142 222 144 240 Q150 250 132 252 L74 252 Q58 250 64 240 Z', '#334155', 0, null, { opacity: '0.84' })
  );

  const steamA = path('M1006 360 Q998 346 1008 332 Q1018 318 1008 302', 'none', 0, 'ti-steam-a', { stroke: '#e2e8f0', 'stroke-width': 3, 'stroke-linecap': 'round' });
  const steamB = path('M1022 358 Q1030 344 1022 330 Q1014 316 1024 300', 'none', 0, 'ti-steam-b', { stroke: '#e2e8f0', 'stroke-width': 2.5, 'stroke-linecap': 'round' });

  const poster = g('ti-poster',
    svgEl('rect', { x: 0, y: 0, width: 92, height: 118, rx: 4, fill: '#f6efe0', ...ink(3.2) }),
    svgEl('circle', { cx: 46, cy: 44, r: 22, fill: '#f04e23', opacity: '0.92' }),
    path('M24 54 L46 26 L68 54', 'none', 3.2),
    path('M18 82 Q46 68 74 84', 'none', 3),
    svgEl('line', { x1: 22, y1: 98, x2: 68, y2: 98, ...ink(2.5) }),
    svgEl('rect', { x: 32, y: -8, width: 28, height: 13, fill: '#facc15', opacity: '0.88', ...ink(1.8) })
  );

  const pendant = g('ti-pendant',
    svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 148, stroke: '#090810', 'stroke-width': 3.5 }),
    svgEl('polygon', { class: 'ti-lamp-cone', points: '-24,194 24,194 196,558 -196,558', fill: 'url(#ti-cone-grad)' }),
    svgEl('ellipse', { cx: 0, cy: 190, rx: 126, ry: 94, fill: 'url(#ti-lamp-glow)' }),
    svgEl('polygon', { points: '-22,148 22,148 48,196 -48,196', fill: '#f59e0b', ...ink(3.5) }),
    svgEl('polygon', { points: '-14,152 0,152 -10,192 -34,192', fill: '#fbbf24', opacity: '0.45' }),
    svgEl('ellipse', { cx: 0, cy: 196, rx: 22, ry: 6.5, fill: '#fef9c3' })
  );
  setT(pendant, 1064, 0, 0);

  const root = g('ti-room',
    /* Back wall, ceiling with recessed beams, converging side walls */
    svgEl('rect', { x: 0, y: 0, width: 1280, height: 472, fill: 'url(#ti-wall-grad)' }),
    svgEl('polygon', { points: '0,0 1280,0 980,124 318,124', fill: '#0e1020', stroke: '#090812', 'stroke-width': 3 }),
    svgEl('line', { x1: 318, y1: 124, x2: 140, y2: 0, stroke: '#191c30', 'stroke-width': 6 }),
    svgEl('line', { x1: 980, y1: 124, x2: 1140, y2: 0, stroke: '#191c30', 'stroke-width': 6 }),
    svgEl('polygon', { points: '0,0 318,124 318,452 0,612', fill: 'url(#ti-wall-l)', stroke: '#090812', 'stroke-width': 3 }),
    svgEl('polygon', { points: '1280,0 980,124 980,452 1280,612', fill: 'url(#ti-wall-r)', stroke: '#090812', 'stroke-width': 3 }),
    /* Perspective baseboards + vertical corner trim */
    svgEl('polygon', { points: '318,436 980,436 980,452 318,452', fill: '#2c253d' }),
    svgEl('polygon', { points: '0,588 318,436 318,452 0,612', fill: '#231d32' }),
    svgEl('polygon', { points: '1280,588 980,436 980,452 1280,612', fill: '#231d32' }),
    svgEl('line', { x1: 318, y1: 124, x2: 318, y2: 452, stroke: '#090812', 'stroke-width': 4 }),
    svgEl('line', { x1: 980, y1: 124, x2: 980, y2: 452, stroke: '#090812', 'stroke-width': 4 }),

    /* Angled night window w/ city skyline, moon, stars, cloud & parted curtains */
    svgEl('polygon', { points: '86,126 232,174 232,312 86,292', fill: '#0b142d' }),
    svgEl('g', { 'clip-path': 'url(#ti-window-clip)' },
      ...stars,
      svgEl('circle', { cx: 174, cy: 206, r: 16, fill: '#fef3c7' }),
      svgEl('circle', { cx: 182, cy: 200, r: 13.5, fill: '#0b142d' }),
      roomCloud,
      ...skyline
    ),
    svgEl('polygon', { points: '86,126 232,174 232,312 86,292', fill: 'none', ...ink(6) }),
    svgEl('line', { x1: 160, y1: 150, x2: 160, y2: 302, ...ink(4) }),
    svgEl('line', { x1: 86, y1: 212, x2: 232, y2: 244, ...ink(3.5) }),
    /* Parted curtain panels */
    path('M64 114 L96 126 Q104 202 82 320 L58 312 Q74 210 64 114 Z', '#4c1d3d', 3.5),
    path('M224 166 L252 178 Q242 254 256 346 L232 338 Q224 254 224 166 Z', '#4c1d3d', 3.5),
    svgEl('line', { x1: 58, y1: 108, x2: 258, y2: 174, stroke: '#94a3b8', 'stroke-width': 4, 'stroke-linecap': 'round' }),
    /* Window sill + potted succulent */
    svgEl('polygon', { points: '78,292 238,314 238,325 74,303', fill: '#3f354e', ...ink(3) }),
    svgEl('polygon', { points: '188,296 208,298 205,314 190,312', fill: '#c2410c', ...ink(2.2) }),
    path('M198 296 Q190 282 198 278 Q206 282 198 296 M195 296 Q182 288 186 282 M201 296 Q214 288 210 282', '#4ade80', 2),
    /* Floor moonlight spill */
    svgEl('polygon', { points: '220,472 340,472 252,570 108,570', fill: '#93c5fd', opacity: '0.075' }),

    /* Crooked taped comic poster + mini wall pennant */
    g({ transform: 'translate(362 146) rotate(-4 46 0)' }, poster),
    svgEl('polygon', { points: '468,142 528,158 468,176', fill: '#3b0764', ...ink(2.8) }),
    svgEl('polygon', { points: '478,152 508,160 478,166', fill: '#facc15', opacity: '0.85' }),

    /* Back-wall shelf with leaning books, retro cartridge & cascading plant */
    svgEl('polygon', { points: '872,216 972,208 972,218 872,226', fill: '#6b4226', ...ink(3) }),
    svgEl('rect', { x: 882, y: 180, width: 12, height: 39, fill: '#f04e23', ...ink(2.4) }),
    svgEl('rect', { x: 896, y: 186, width: 10, height: 33, fill: '#38bdf8', ...ink(2.4) }),
    svgEl('rect', { x: 910, y: 174, width: 13, height: 43, fill: '#facc15', ...ink(2.4), transform: 'rotate(9 916 216)' }),
    svgEl('rect', { x: 934, y: 198, width: 18, height: 15, rx: 2, fill: '#64748b', ...ink(2.2) }),
    /* Cascading potted vine on shelf right edge */
    svgEl('polygon', { points: '952,188 972,186 969,209 955,210', fill: '#b45309', ...ink(2.2) }),
    path('M960 186 Q950 170 962 168 Q974 172 968 186 M968 190 Q982 204 978 228 Q976 244 984 256 M974 214 Q968 224 974 228 M978 232 Q988 236 982 244', '#22c55e', 2.4),

    /* Floor + perspective planks + striped fringed rug */
    svgEl('polygon', { points: '0,612 318,452 980,452 1280,612 1280,720 0,720', fill: 'url(#ti-floor-grad)' }),
    ...floorboards(),
    svgEl('polygon', { points: '336,512 960,512 1084,684 242,684', fill: '#472d44', ...ink(3.5) }),
    svgEl('polygon', { points: '364,528 934,528 1034,664 290,664', fill: '#5b3956', stroke: '#f59e0b', 'stroke-width': 2.6, 'stroke-dasharray': '14 8', opacity: '0.88' }),
    svgEl('polygon', { points: '404,548 896,548 966,642 350,642', fill: 'none', stroke: '#38bdf8', 'stroke-width': 2, opacity: '0.45' }),

    /* Side table + coaster + steaming ceramic mug + popcorn bowl */
    g('ti-side-table',
      svgEl('ellipse', { cx: 1032, cy: 542, rx: 86, ry: 12, fill: '#05040a', opacity: '0.42' }),
      svgEl('polygon', { points: '954,400 1110,400 1138,424 934,424', fill: '#7a492a', ...ink(3.5) }),
      svgEl('line', { x1: 960, y1: 424, x2: 942, y2: 538, ...ink(5.5) }),
      svgEl('line', { x1: 1106, y1: 424, x2: 1126, y2: 538, ...ink(5.5) }),
      svgEl('line', { x1: 1038, y1: 424, x2: 1042, y2: 526, ...ink(4), opacity: '0.62' }),
      /* Ceramic mug + steam */
      svgEl('ellipse', { cx: 1014, cy: 404, rx: 19, ry: 5, fill: '#94a3b8', opacity: '0.45' }),
      svgEl('rect', { x: 998, y: 368, width: 32, height: 34, rx: 6, fill: '#f6f1e7', ...ink(3) }),
      svgEl('rect', { x: 998, y: 380, width: 32, height: 7, fill: '#f04e23', opacity: '0.88' }),
      path('M1030 376 Q1043 376 1043 387 Q1043 396 1030 396', 'none', 2.8),
      steamA, steamB,
      /* Popcorn bowl */
      path('M1056 388 L1098 388 L1092 408 L1062 408 Z', '#ef4444', 2.8),
      svgEl('line', { x1: 1066, y1: 388, x2: 1068, y2: 408, stroke: '#fef9c3', 'stroke-width': 3 }),
      svgEl('line', { x1: 1078, y1: 388, x2: 1078, y2: 408, stroke: '#fef9c3', 'stroke-width': 3 }),
      svgEl('line', { x1: 1090, y1: 388, x2: 1086, y2: 408, stroke: '#fef9c3', 'stroke-width': 3 }),
      svgEl('circle', { cx: 1066, cy: 383, r: 5.5, fill: '#fef08a', ...ink(1.8) }),
      svgEl('circle', { cx: 1077, cy: 380, r: 6.2, fill: '#fef9c3', ...ink(1.8) }),
      svgEl('circle', { cx: 1089, cy: 384, r: 5.4, fill: '#fde68a', ...ink(1.8) })
    ),

    pendant,
    g('ti-motes', ...motes)
  );

  return { root, stars, motes, roomCloud, steamA, steamB, poster, pendant };
}

/* --- Midground: hero vintage CRT TV w/ VCR, VHF dial & real SVG game titles --- */
function buildTv(t, lang) {
  const txt = (attrs, s) => svgEl('text', { 'text-anchor': 'middle', 'font-family': 'Fredoka, system-ui, sans-serif', ...attrs }, s);

  const smpte = ['#e5e7eb', '#facc15', '#22d3ee', '#4ade80', '#e879f9', '#f87171', '#60a5fa'].map((fill, i) =>
    svgEl('rect', { x: 498 + i * 46, y: 210, width: 47, height: 196, fill }));

  const bars = [0, 1, 2, 3, 4].map((i) => svgEl('rect', {
    class: `ti-sig-bar ti-sb-${i + 1}`,
    x: 586 + i * 31,
    y: 342 - (24 + i * 16),
    width: 21,
    height: 24 + i * 16,
    rx: 4,
    fill: i === 4 ? '#38bdf8' : '#d4ff3f',
    stroke: INK,
    'stroke-width': 2.2
  }));

  /* 6 real SVG game title channels */
  const channelNodes = CHANNEL_MONTAGE.map((ch) => {
    const logo = buildGameLogoSvg(ch.gid, lang, true);
    logo.setAttribute('x', '512');
    logo.setAttribute('y', '248');
    logo.setAttribute('width', '290');
    logo.setAttribute('height', '118');
    logo.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    const node = g({ class: `ti-ch-slide ti-ch-${ch.gid}`, opacity: '0' },
      svgEl('rect', { x: 496, y: 206, width: 324, height: 208, fill: `url(#ti-chbg-${ch.gid})` }),
      ...makeSunburstRays(657, 310, 220, 12, ch.glow, 'transparent'),
      logo,
      /* Green CRT corner OSD */
      svgEl('rect', { x: 726, y: 220, width: 66, height: 22, rx: 4, fill: '#05080f', opacity: '0.78' }),
      svgEl('text', {
        x: 759, y: 235, 'text-anchor': 'middle',
        'font-family': "'Space Mono', monospace", 'font-size': 12.5, 'font-weight': 700, fill: '#4ade80'
      }, `${t.chPrefix} ${ch.ch}`),
      svgEl('rect', { x: 496, y: 206, width: 324, height: 208, fill: 'url(#ti-scanlines)', opacity: '0.65' })
    );
    return { meta: ch, node };
  });

  /* Real TV SLOP crest locked on CH 01 */
  const crest = buildPackCrestSvg(lang);
  crest.setAttribute('x', '522');
  crest.setAttribute('y', '244');
  crest.setAttribute('width', '270');
  crest.setAttribute('height', '76');
  crest.setAttribute('preserveAspectRatio', 'xMidYMid meet');

  const lockRays = g({ transform: 'translate(657 310)' },
    ...makeSunburstRays(0, 0, 230, 16, '#d4ff3f', '#38bdf8')
  );
  const lockShimmer = svgEl('rect', { x: -40, y: 200, width: 64, height: 228, fill: 'url(#ti-shimmer-grad)' });
  const lockedUi = g({ class: 'ti-locked-ui', opacity: '0' },
    svgEl('rect', { x: 496, y: 206, width: 324, height: 208, fill: '#14111f' }),
    lockRays,
    svgEl('ellipse', { cx: 657, cy: 304, rx: 168, ry: 108, fill: 'url(#ti-screen-glow)' }),
    crest,
    svgEl('rect', { x: 562, y: 332, width: 190, height: 28, rx: 14, fill: '#0b0a12', stroke: '#d4ff3f', 'stroke-width': 2 }),
    txt({ x: 657, y: 351, fill: '#f8fafc', 'font-size': 13.5, 'font-weight': 800, 'letter-spacing': '0.13em' }, t.locked),
    svgEl('rect', { x: 496, y: 206, width: 324, height: 208, fill: 'url(#ti-scanlines)', opacity: '0.45' }),
    lockShimmer
  );

  const staticLayer = g({ class: 'ti-static-layer', opacity: '0' },
    svgEl('rect', { x: 496, y: 206, width: 324, height: 208, fill: '#1e293b' }),
    g({ opacity: '0.24' }, ...smpte),
    g({ class: 'ti-specks-a' }, ...makeStaticSpecks(1337, 84, ['#f8fafc', '#94a3b8', '#e2e8f0'])),
    g({ class: 'ti-specks-b' }, ...makeStaticSpecks(4242, 64, ['#38bdf8', '#cbd5e1', '#d4ff3f'])),
    svgEl('rect', { class: 'ti-scan-bar', x: 496, y: 206, width: 324, height: 34, fill: '#04050b', opacity: '0.52' })
  );

  const tuneNeedle = svgEl('rect', { x: 556, y: 356, width: 9, height: 24, rx: 3, fill: '#f04e23', ...ink(2) });
  const waveLine = path('M552 292 Q582 276 612 292 T672 292 T732 292 T766 292', 'none', 0, null, { stroke: '#38bdf8', 'stroke-width': 2.2, opacity: '0.45' });
  const signalUi = g({ class: 'ti-signal-ui', opacity: '0' },
    svgEl('rect', { x: 496, y: 206, width: 324, height: 208, fill: '#101425' }),
    waveLine,
    txt({ x: 657, y: 248, fill: '#facc15', 'font-size': 18, 'font-weight': 800, 'letter-spacing': '0.1em' }, t.tuning),
    ...bars,
    svgEl('rect', { x: 552, y: 364, width: 212, height: 8, rx: 4, fill: '#334155' }),
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => svgEl('line', { x1: 560 + i * 32, y1: 378, x2: 560 + i * 32, y2: 386, stroke: '#64748b', 'stroke-width': 2 })),
    tuneNeedle
  );

  const beam = svgEl('rect', { class: 'ti-crt-beam', x: 498, y: 309, width: 320, height: 8, rx: 4, fill: '#ecfccb', opacity: '0' });
  const noSig = txt({ class: 'ti-no-signal', x: 657, y: 320, fill: '#64748b', 'font-size': 19, 'font-weight': 700, 'letter-spacing': '0.14em' }, t.noSig);
  const zapFlash = svgEl('rect', { x: 496, y: 206, width: 324, height: 208, fill: '#ecfccb', opacity: '0' });

  const earL = g({ transform: 'translate(648 182)' },
    svgEl('line', { x1: 0, y1: 0, x2: -76, y2: -90, stroke: '#cbd5e1', 'stroke-width': 5.2, 'stroke-linecap': 'round' }),
    svgEl('circle', { cx: -78, cy: -92, r: 7.5, fill: '#facc15', ...ink(3) })
  );
  const earR = g({ transform: 'translate(668 182)' },
    svgEl('line', { x1: 0, y1: 0, x2: 76, y2: -88, stroke: '#cbd5e1', 'stroke-width': 5.2, 'stroke-linecap': 'round' }),
    svgEl('circle', { cx: 78, cy: -90, r: 7.5, fill: '#facc15', ...ink(3) })
  );
  const sparkL = path('M550 78 L560 66 L558 82 L572 70 M546 100 Q536 86 550 74', 'none', 0, null, { stroke: '#d4ff3f', 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: '0' });
  const sparkR = path('M764 80 L754 68 L758 84 L744 72 M768 102 Q780 88 766 76', 'none', 0, null, { stroke: '#d4ff3f', 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: '0' });

  const dialVhf = g({ transform: 'translate(831 254)' },
    svgEl('circle', { cx: 0, cy: 0, r: 16.5, fill: '#f59e0b', ...ink(3.5) }),
    svgEl('circle', { cx: 0, cy: 0, r: 11, fill: '#d97706', stroke: INK, 'stroke-width': 1.8 }),
    svgEl('line', { x1: 0, y1: -10, x2: 0, y2: 3, ...ink(3.6) })
  );
  const ledOff = svgEl('circle', { cx: 831, cy: 394, r: 6.5, fill: '#ef4444', ...ink(2) });
  const ledOn = svgEl('circle', { cx: 831, cy: 394, r: 6.5, fill: '#d4ff3f', ...ink(2), opacity: '0' });
  const ledRing = svgEl('circle', { cx: 831, cy: 394, r: 10, fill: 'none', stroke: '#d4ff3f', 'stroke-width': 3, opacity: '0' });
  const irSensorGlow = svgEl('ellipse', { cx: 519, cy: 423, rx: 14, ry: 7, fill: '#fb7185', opacity: '0' });
  const tvBody = g('ti-tv-body',
    /* Antenna base + spring-damped rabbit ears */
    svgEl('ellipse', { cx: 658, cy: 186, rx: 34, ry: 9, fill: '#334155', ...ink(3.5) }),
    earL, earR, sparkL, sparkR,

    /* Outer cabinet shell + subtle woodgrain top bevel */
    path('M482 190 Q658 172 842 190 L862 204 L862 434 L470 434 L470 204 Z', 'url(#ti-tv-bezel)', 5),
    svgEl('rect', { x: 484, y: 204, width: 356, height: 214, rx: 22, fill: '#201e31', ...ink(4) }),
    svgEl('rect', { x: 492, y: 208, width: 332, height: 206, rx: 18, fill: '#0b0e17', stroke: '#12101d', 'stroke-width': 3 }),
    /* Bezel control panel */
    dialVhf,
    svgEl('circle', { cx: 831, cy: 298, r: 11.5, fill: '#94a3b8', ...ink(3) }),
    svgEl('line', { x1: 831, y1: 298, x2: 839, y2: 294, ...ink(2.5) }),
    ...[328, 336, 344, 352, 360].map((y) => svgEl('line', { x1: 817, y1: y, x2: 845, y2: y, ...ink(2.8) })),
    svgEl('text', {
      x: 658, y: 427, 'text-anchor': 'middle',
      'font-family': "'Space Mono', monospace", 'font-size': 8.5, 'font-weight': 700, 'letter-spacing': '0.18em', fill: '#cbd5e1', opacity: '0.8'
    }, 'SLOP-TRON'),
    svgEl('rect', { x: 508, y: 419, width: 22, height: 8, rx: 3, fill: '#7f1d1d', ...ink(2) }),
    irSensorGlow,
    ledRing, ledOff, ledOn,

    /* Screen interior */
    svgEl('g', { 'clip-path': 'url(#ti-crt-clip)' },
      svgEl('rect', { x: 496, y: 206, width: 324, height: 208, fill: '#0a0d16' }),
      noSig,
      staticLayer,
      signalUi,
      ...channelNodes.map((c) => c.node),
      lockedUi,
      beam,
      zapFlash,
      path('M520 226 Q604 214 676 226 Q592 252 526 306 Z', '#cbd5e1', 0, null, { opacity: '0.12' })
    ),
    path('M522 224 Q600 212 664 220', 'none', 0, null, { stroke: '#ffffff', 'stroke-width': 3.5, 'stroke-linecap': 'round', opacity: '0.2' })
  );

  const root = g('ti-tv-unit',
    /* Contact shadow & mid-century credenza with VCR + VHS tapes */
    svgEl('ellipse', { cx: 660, cy: 568, rx: 256, ry: 15, fill: '#05040a', opacity: '0.52' }),
    svgEl('polygon', { points: '438,438 880,438 906,464 416,464', fill: '#7c4c2f', ...ink(4) }),
    svgEl('rect', { x: 416, y: 464, width: 490, height: 76, rx: 6, fill: 'url(#ti-wood-cab)', ...ink(4) }),
    svgEl('line', { x1: 660, y1: 464, x2: 660, y2: 540, ...ink(3.5) }),
    svgEl('circle', { cx: 634, cy: 500, r: 5, fill: '#fbbf24', ...ink(1.8) }),
    svgEl('circle', { cx: 686, cy: 500, r: 5, fill: '#fbbf24', ...ink(1.8) }),
    /* Open VCR deck bay & glowing 12:00 clock */
    svgEl('rect', { x: 448, y: 478, width: 146, height: 34, rx: 4, fill: '#171522', ...ink(2.5) }),
    svgEl('rect', { x: 458, y: 486, width: 72, height: 10, rx: 2, fill: '#08070d' }),
    svgEl('text', {
      x: 562, y: 499, 'text-anchor': 'middle',
      'font-family': "'Space Mono', monospace", 'font-size': 10.5, 'font-weight': 700, fill: '#4ade80'
    }, '12:00'),
    /* Stacked VHS tapes on right shelf */
    svgEl('rect', { x: 746, y: 486, width: 88, height: 14, rx: 2, fill: '#1e293b', ...ink(2) }),
    svgEl('rect', { x: 760, y: 489, width: 40, height: 7, fill: '#facc15', opacity: '0.88' }),
    svgEl('rect', { x: 752, y: 501, width: 88, height: 14, rx: 2, fill: '#3f3f46', ...ink(2) }),
    svgEl('rect', { x: 768, y: 504, width: 38, height: 7, fill: '#38bdf8', opacity: '0.85' }),
    /* Splayed legs */
    svgEl('line', { x1: 446, y1: 540, x2: 432, y2: 572, ...ink(6.5) }),
    svgEl('line', { x1: 876, y1: 540, x2: 890, y2: 572, ...ink(6.5) }),
    tvBody
  );

  return {
    root, tvBody, earL, earR, sparkL, sparkR, dialVhf,
    ledOff, ledOn, ledRing, irSensorGlow,
    noSig, beam, staticLayer,
    specksA: staticLayer.querySelector('.ti-specks-a'),
    specksB: staticLayer.querySelector('.ti-specks-b'),
    scanBar: staticLayer.querySelector('.ti-scan-bar'),
    signalUi, bars, tuneNeedle, waveLine,
    channelNodes, lockedUi, lockRays, lockShimmer, zapFlash
  };
}

/* --- Hierarchical Forward-Kinematics (FK) Character Skeleton ---
 * Every bone rotates around its own local origin (0,0) with overlapping
 * rounded capsule joints so no limb ever separates or shows gaps.
 */
function buildCharacterSkeleton() {
  const bStringL = g({ transform: 'translate(-12 -46)' },
    path('M0 0 Q-2 22 -1 42', 'none', 0, null, { stroke: '#e2e8f0', 'stroke-width': 3.2, 'stroke-linecap': 'round' }),
    svgEl('circle', { cx: -1, cy: 43, r: 3.2, fill: '#e2e8f0', ...ink(1.8) })
  );
  const bStringR = g({ transform: 'translate(14 -46)' },
    path('M0 0 Q2 24 1 44', 'none', 0, null, { stroke: '#e2e8f0', 'stroke-width': 3.2, 'stroke-linecap': 'round' }),
    svgEl('circle', { cx: 1, cy: 45, r: 3.2, fill: '#e2e8f0', ...ink(1.8) })
  );

  const bHairTuft = g({ transform: 'translate(6 -66)' },
    path('M-10 4 Q0 -26 24 -18 Q10 -10 10 4 Z', HAIR, 3.8)
  );
  const bBrowL = path('M-22 -16 Q-12 -20 -4 -15', 'none', 4);
  const bBrowR = path('M12 -18 Q22 -22 30 -16', 'none', 4);
  const bPupils = g(null,
    svgEl('circle', { cx: -11, cy: 2, r: 4.5, fill: INK }),
    svgEl('circle', { cx: -9.2, cy: 0, r: 1.8, fill: '#ffffff' }),
    svgEl('circle', { cx: 21, cy: 1, r: 4.5, fill: INK }),
    svgEl('circle', { cx: 22.8, cy: -1, r: 1.8, fill: '#ffffff' }),
    svgEl('circle', { cx: -12.5, cy: 4, r: 1.2, fill: '#bef264', opacity: '0.78' }),
    svgEl('circle', { cx: 19.5, cy: 3, r: 1.2, fill: '#bef264', opacity: '0.78' })
  );
  const lidL = svgEl('rect', { x: -24, y: -12, width: 26, height: 18, fill: SKIN, stroke: 'none' });
  const lidLline = svgEl('line', { x1: -23, y1: -3, x2: 1, y2: -3, ...ink(3.6) });
  const lidR = svgEl('rect', { x: 8, y: -13, width: 26, height: 18, fill: SKIN, stroke: 'none' });
  const lidRline = svgEl('line', { x1: 9, y1: -4, x2: 33, y2: -4, ...ink(3.6) });

  const mouthBored = path('M-2 29 Q12 22 25 27', 'none', 3.8);
  const mouthSigh = g({ opacity: '0' },
    svgEl('ellipse', { cx: 12, cy: 29, rx: 7.5, ry: 5.5, fill: '#7f1d1d', ...ink(3.2) })
  );
  const mouthSmirk = path('M-1 26 Q14 34 29 21', 'none', 0, null, { stroke: INK, 'stroke-width': 3.8, 'stroke-linecap': 'round', opacity: '0' });
  const mouthGrin = g({ opacity: '0' },
    path('M-4 21 Q14 48 34 19 Z', '#7f1d1d', 3.6),
    path('M1 24 Q14 30 29 23', 'none', 0, null, { stroke: '#fff7ed', 'stroke-width': 4, 'stroke-linecap': 'round' }),
    path('M6 34 Q14 30 22 35 Q14 41 6 34 Z', '#fb7185', 0)
  );
  const sighPuff = g({ opacity: '0' },
    path('M0 0 Q18 -10 12 -24 Q6 -38 28 -44 Q42 -48 34 -64', 'none', 0, null, { stroke: '#fde68a', 'stroke-width': 4, 'stroke-linecap': 'round' }),
    svgEl('circle', { cx: 36, cy: -34, r: 4, fill: '#fef3c7', opacity: '0.85' })
  );
  const faceTint = svgEl('path', {
    d: 'M-52 -4 Q-54 -56 2 -58 Q54 -56 54 -6 Q56 44 10 54 Q-40 50 -52 -4 Z',
    fill: '#bef264', opacity: '0'
  });
  const rimHead = path('M36 -46 Q62 -10 42 36', 'none', 0, null, { stroke: '#d4ff3f', 'stroke-width': 5.5, 'stroke-linecap': 'round', opacity: '0' });

  const bHead = g({ transform: 'translate(0 -14)' },
    /* Sculpted 3/4 jawline + cheek shading + dynamic CRT tint */
    path('M-52 -4 Q-54 -56 2 -58 Q54 -56 54 -6 Q56 44 10 54 Q-40 50 -52 -4 Z', SKIN, 5),
    path('M-46 10 Q-26 42 18 46 Q-12 52 -44 26 Z', SKIN_SHADE, 0, null, { opacity: '0.42' }),
    faceTint,
    rimHead,
    /* Ear with inner helix */
    svgEl('circle', { cx: -52, cy: 4, r: 12.5, fill: SKIN, ...ink(4.2) }),
    path('M-55 -2 Q-48 4 -55 10', 'none', 2.4),
    /* Warm cheek blushes + nose bridge */
    svgEl('ellipse', { cx: -18, cy: 17, rx: 9, ry: 5, fill: '#fb7185', opacity: '0.32' }),
    svgEl('ellipse', { cx: 30, cy: 16, rx: 8.5, ry: 4.8, fill: '#fb7185', opacity: '0.36' }),
    path('M10 4 Q18 11 10 15', 'none', 2.8),
    /* Layered eyes */
    svgEl('ellipse', { cx: -11, cy: 0, rx: 10.5, ry: 11, fill: '#f8fafc', ...ink(3.2) }),
    svgEl('ellipse', { cx: 21, cy: -1, rx: 10.5, ry: 11, fill: '#f8fafc', ...ink(3.2) }),
    bPupils,
    lidL, lidLline, lidR, lidRline,
    /* Brows & expressions */
    bBrowL, bBrowR,
    mouthBored, mouthSigh, mouthSmirk, mouthGrin,
    /* Hair mass + sheen + lagging tuft */
    path('M-58 -6 Q-62 -64 -4 -70 Q28 -78 48 -54 Q66 -60 60 -20 Q42 -34 22 -30 Q-14 -42 -42 -12 Z', HAIR, 4.8),
    path('M-24 -52 Q2 -62 28 -48', 'none', 0, null, { stroke: HAIR_HI, 'stroke-width': 4, 'stroke-linecap': 'round' }),
    bHairTuft,
    g({ transform: 'translate(38 22)' }, sighPuff)
  );

  const bNeck = g({ transform: 'translate(8 -68)' },
    svgEl('rect', { x: -15, y: -18, width: 30, height: 30, rx: 10, fill: SKIN, ...ink(4.2) }),
    svgEl('ellipse', { cx: 0, cy: -4, rx: 13, ry: 5, fill: SKIN_SHADE, opacity: '0.68' }),
    bHead
  );

  /* Left arm FK chain: shoulder -> elbow -> wrist -> finger */
  const bFingerL = g({ transform: 'translate(8 -8)' },
    svgEl('ellipse', { cx: 0, cy: -6, rx: 5, ry: 8.5, fill: SKIN, ...ink(2.6) })
  );
  const bWristL = g({ transform: 'translate(0 -52)' },
    svgEl('circle', { cx: 0, cy: 0, r: 14, fill: SKIN, ...ink(4) }),
    svgEl('path', { d: 'M-6 -4 Q0 -12 8 -6', fill: 'none', stroke: SKIN_HI, 'stroke-width': 2.5, 'stroke-linecap': 'round' }),
    bFingerL
  );
  const bElbowL = g({ transform: 'translate(-22 46)' },
    /* Forearm capsule extends UP along local -Y to wrist */
    svgEl('rect', { x: -15, y: -58, width: 30, height: 68, rx: 15, fill: HOODIE_SHADE, ...ink(4.4) }),
    svgEl('ellipse', { cx: 0, cy: 0, rx: 13.8, ry: 14.5, fill: HOODIE_SHADE }),
    svgEl('rect', { x: -15, y: -58, width: 30, height: 12, rx: 5, fill: HOODIE_DARK, ...ink(3) }),
    bWristL
  );
  const bShoulderL = g({ transform: 'translate(-54 -40)' },
    /* Upper arm capsule extends down-left */
    path('M-10 -8 Q-36 10 -34 50 Q-16 62 -4 48 L8 4 Q4 -12 -10 -8 Z', HOODIE_SHADE, 4.4),
    bElbowL
  );

  /* Right arm FK chain: shoulder -> elbow -> wrist -> retro remote + thumb */
  const bThumbR = g({ transform: 'translate(8 -18)' },
    svgEl('ellipse', { cx: 0, cy: -8, rx: 6.5, ry: 12, fill: SKIN, ...ink(3) })
  );
  const remoteBtnPower = svgEl('circle', { cx: 0, cy: -22, r: 6.5, fill: '#ef4444', ...ink(2.2) });
  const bRemoteInHand = g({ transform: 'translate(6 -26) rotate(22)' },
    svgEl('rect', { x: -16, y: -38, width: 32, height: 70, rx: 8, fill: 'url(#ti-remote-body)', ...ink(4) }),
    svgEl('rect', { x: -5, y: -43, width: 10, height: 6, rx: 2, fill: '#7f1d1d', ...ink(2) }),
    remoteBtnPower,
    svgEl('rect', { x: -8, y: -9, width: 6, height: 6, rx: 1.5, fill: '#cbd5e1' }),
    svgEl('rect', { x: 2, y: -9, width: 6, height: 6, rx: 1.5, fill: '#cbd5e1' }),
    svgEl('rect', { x: -8, y: 1, width: 6, height: 6, rx: 1.5, fill: '#facc15' }),
    svgEl('rect', { x: 2, y: 1, width: 6, height: 6, rx: 1.5, fill: '#38bdf8' }),
    svgEl('rect', { x: -6, y: 13, width: 12, height: 5, rx: 2, fill: '#64748b' })
  );
  const bWristR = g({ transform: 'translate(58 0)' },
    bRemoteInHand,
    svgEl('circle', { cx: 0, cy: 0, r: 15, fill: SKIN, ...ink(4) }),
    bThumbR
  );
  const bElbowR = g({ transform: 'translate(54 0)' },
    svgEl('rect', { x: -14, y: -15, width: 78, height: 30, rx: 15, fill: HOODIE, ...ink(4.4) }),
    svgEl('ellipse', { cx: 0, cy: 0, rx: 15.2, ry: 13.4, fill: HOODIE }),
    svgEl('rect', { x: 46, y: -15, width: 14, height: 30, rx: 5, fill: HOODIE_DARK, ...ink(3) }),
    bWristR
  );
  const bShoulderR = g({ class: 'ti-remote-arm', transform: 'translate(48 -32)' },
    svgEl('rect', { x: -16, y: -16, width: 76, height: 32, rx: 16, fill: HOODIE, ...ink(4.4) }),
    bElbowR
  );

  /* Chest & spine */
  const bChest = g({ transform: 'translate(0 -48)' },
    path('M-64 12 Q-58 -58 4 -62 Q64 -58 68 12 L58 50 L-58 50 Z', HOODIE, 5),
    /* Overlap waist bridge matching spine fill so torso reads as one garment */
    svgEl('rect', { x: -57, y: 36, width: 114, height: 22, fill: HOODIE }),
    /* Hood fold + collar + side cel shadow */
    path('M-40 -52 Q6 -78 46 -46 Q18 -34 -40 -52 Z', HOODIE_DARK, 3.8),
    path('M-28 -50 Q4 -26 36 -50', 'none', 0, null, { stroke: HOODIE_DARK, 'stroke-width': 4, 'stroke-linecap': 'round' }),
    path('M-60 -6 Q-44 -48 -14 -56 Q-34 -16 -38 42 L-54 42 Z', HOODIE_SHADE, 0, null, { opacity: '0.42' }),
    bStringL, bStringR,
    bNeck,
    bShoulderL,
    bShoulderR
  );

  const bSpine = g({ transform: 'translate(0 -12)' },
    path('M-64 -44 Q4 -56 66 -44 Q82 14 66 58 L-64 58 Q-80 14 -64 -44 Z', HOODIE, 5),
    path('M-32 10 Q4 4 38 10 L32 36 Q4 42 -26 36 Z', HOODIE_SHADE, 2.8),
    bChest
  );

  const bPelvis = g({ class: 'ti-character', transform: 'translate(178 654)' },
    /* Cushion contact shadow */
    svgEl('ellipse', { cx: 0, cy: 14, rx: 84, ry: 22, fill: '#2a1a24', opacity: '0.55' }),
    /* Seated jeans hint */
    path('M-62 -2 Q22 -14 82 4 Q98 44 74 82 L-64 82 Z', '#1e293b', 5),
    bSpine
  );

  const exciteLines = path('M112 404 L88 382 M148 378 L138 348 M204 374 L214 342', 'none', 0, null, { stroke: '#facc15', 'stroke-width': 5.5, 'stroke-linecap': 'round', opacity: '0' });

  return {
    root: bPelvis,
    bPelvis, bSpine, bChest, bNeck, bHead, bHairTuft,
    bShoulderL, bElbowL, bWristL, bFingerL,
    bShoulderR, bElbowR, bWristR, bThumbR, remoteBtnPower,
    bStringL, bStringR,
    bBrowL, bBrowR, bPupils, lidL, lidLline, lidR, lidRline,
    mouthBored, mouthSigh, mouthSmirk, mouthGrin, sighPuff,
    faceTint, rimHead, exciteLines
  };
}

/* --- Foreground: over-the-shoulder couch + FK skeleton + IR beam --- */
function buildForeground(t) {
  const skel = buildCharacterSkeleton();
  const irArcs = [0.16, 0.38, 0.62, 0.86].map((f, i) => {
    const cx = Math.round(350 + 168 * f);
    const cy = Math.round(480 - 58 * f);
    const r = 10 + i * 4.5;
    return g({ transform: `translate(${cx} ${cy}) rotate(-18)` },
      path(`M${-r * 0.4} ${-r} Q${r * 0.72} 0 ${-r * 0.4} ${r}`, 'none', 0, null,
        { stroke: ['#d4ff3f', '#38bdf8', '#facc15', '#d4ff3f'][i], 'stroke-width': 5, 'stroke-linecap': 'round', opacity: '0' })
    );
  });
  const irBeam = path('M348 480 L519 423', 'none', 0, null, { stroke: '#fca5a5', 'stroke-width': 3, 'stroke-dasharray': '14 10', opacity: '0' });
  const fgFlood = svgEl('ellipse', { cx: 204, cy: 556, rx: 280, ry: 210, fill: 'url(#ti-flood-glow)', opacity: '0' });

  const root = g('ti-fg',
    /* Couch back, seat cushion & throw pillow */
    path('M-44 466 Q128 418 308 468 Q340 518 332 732 L-44 732 Z', '#5b3b49', 6),
    path('M-22 508 Q144 482 296 520 Q316 584 292 732 L-22 732 Z', '#7a4d60', 5),
    path('M36 484 Q124 466 212 478', 'none', 0, null, { stroke: '#956478', 'stroke-width': 5, 'stroke-linecap': 'round' }),
    path('M18 532 Q76 512 114 558 Q96 614 34 606 Q6 572 18 532 Z', '#d97706', 4.2),
    skel.root,
    /* Front couch armrest overlaps pelvis for cozy depth */
    path('M-44 646 Q52 608 122 648 Q138 692 132 732 L-44 732 Z', '#4a2f3c', 5),
    fgFlood,
    skel.exciteLines,
    irBeam,
    ...irArcs
  );
  void t;
  return { root, skel, irBeam, irArcs, fgFlood };
}

/* --- Dedicated Shot 3 Extreme Close-Up: articulated hand + chunky retro remote --- */
function buildRemoteCloseUpLayer(t) {
  const speedLines = [
    'M40 90 L380 230', 'M1240 60 L920 200', 'M1250 380 L940 360',
    'M20 460 L330 410', 'M1180 650 L870 500', 'M120 690 L390 540'
  ].map((d, i) => path(d, 'none', 0, null, { stroke: i % 2 ? '#38bdf8' : '#d4ff3f', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: '0.32' }));

  const powerCap = g(null,
    svgEl('ellipse', { cx: 0, cy: 14, rx: 46, ry: 22, fill: '#991b1b', ...ink(4.5) }),
    svgEl('ellipse', { cx: 0, cy: 0, rx: 44, ry: 21, fill: '#ef4444', ...ink(4.5) }),
    /* Clean power glyph inside cap */
    path('M-11 -6 A14 9 0 1 0 11 -6', 'none', 0, null, { stroke: '#fff1f2', 'stroke-width': 4, 'stroke-linecap': 'round' }),
    svgEl('line', { x1: 0, y1: -11, x2: 0, y2: -1, stroke: '#fff1f2', 'stroke-width': 4, 'stroke-linecap': 'round' })
  );
  setT(powerCap, 0, -148);

  const irDiode = svgEl('circle', { cx: 0, cy: -222, r: 16, fill: '#fb7185', ...ink(3) });
  const irFlare = svgEl('circle', { cx: 0, cy: -222, r: 96, fill: 'url(#ti-ir-flare)', opacity: '0' });
  const irRing = svgEl('circle', { cx: 0, cy: -222, r: 42, fill: 'none', stroke: '#fde047', 'stroke-width': 6, opacity: '0' });
  const irWaves = [0, 1, 2].map((i) =>
    path(`M${-38 - i * 26} ${-248 - i * 22} Q0 ${-296 - i * 32} ${38 + i * 26} ${-248 - i * 22}`, 'none', 0, null,
      { stroke: ['#d4ff3f', '#38bdf8', '#facc15'][i], 'stroke-width': 7, 'stroke-linecap': 'round', opacity: '0' })
  );

  /* Articulated thumb bone rooted seamlessly inside palm (102, 10), pressing dead-center on power button */
  const thumbTip = g({ transform: 'translate(-60 -100)' },
    path('M20 14 Q2 2 -20 -26 Q-44 -54 -62 -66 Q-76 -48 -58 -22 Q-38 10 -12 36 Z', SKIN, 5),
    svgEl('ellipse', { cx: 0, cy: 0, rx: 24, ry: 22, fill: SKIN }),
    path('M-16 -6 Q-6 -14 4 -8', 'none', 0, null, { stroke: SKIN_SHADE, 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
    /* Fingernail highlight */
    path('M-54 -56 Q-38 -64 -28 -46 Q-36 -32 -50 -38 Z', SKIN_HI, 2.8)
  );
  const thumbRoot = g({ transform: 'translate(102 10)' },
    path('M-20 34 Q-12 -14 -34 -64 Q-50 -104 -74 -108 Q-86 -88 -64 -48 Q-44 -10 -16 32 Z', SKIN, 5),
    svgEl('ellipse', { cx: 4, cy: 18, rx: 38, ry: 46, fill: SKIN }),
    thumbTip
  );

  const burst = g({ opacity: '0' },
    svgEl('polygon', { points: burstPoints(12, 170, 96, 122, 68, 0.16), fill: '#facc15', ...ink(6) }),
    svgEl('text', {
      x: 0, y: 12, 'text-anchor': 'middle', fill: INK,
      'font-family': "'Bangers', 'Luckiest Guy', system-ui, sans-serif", 'font-size': 52, 'letter-spacing': '0.06em'
    }, t.click)
  );
  setT(burst, 888, 198, -8);

  const remoteAsm = g({ transform: 'translate(612 436) rotate(22)' },
    /* Fingers curled around left side of remote */
    ...[-106, -38, 30, 98].map((y, fi) =>
      svgEl('rect', { x: -124 + fi * 2, y, width: 72, height: 48, rx: 22, fill: SKIN_SHADE, ...ink(5) })
    ),
    /* Chunky remote shell */
    svgEl('rect', { x: -96, y: -216, width: 192, height: 420, rx: 34, fill: 'url(#ti-remote-body)', ...ink(6) }),
    svgEl('rect', { x: -82, y: -200, width: 164, height: 386, rx: 24, fill: 'none', stroke: '#475569', 'stroke-width': 3 }),
    /* IR emitter tip */
    svgEl('rect', { x: -32, y: -236, width: 64, height: 26, rx: 10, fill: '#450a0a', ...ink(4.5) }),
    irDiode, irFlare, irRing, ...irWaves,
    /* Power button */
    svgEl('ellipse', { cx: 0, cy: -134, rx: 52, ry: 26, fill: '#0b0e17', stroke: '#475569', 'stroke-width': 3 }),
    powerCap,
    /* Tactile rubber button grid */
    ...[-68, -16, 36].flatMap((y, r) => [
      svgEl('rect', { x: -64, y, width: 52, height: 34, rx: 8, fill: r === 1 ? '#facc15' : '#cbd5e1', ...ink(3.5) }),
      svgEl('rect', { x: 12, y, width: 52, height: 34, rx: 8, fill: r === 1 ? '#38bdf8' : '#cbd5e1', ...ink(3.5) })
    ]),
    /* Palm & blue hoodie cuff entering lower right */
    path('M68 -60 Q146 -12 162 120 L166 250 L-22 250 Q38 140 68 -60 Z', SKIN, 5.5),
    svgEl('rect', { x: -30, y: 204, width: 230, height: 150, rx: 26, fill: HOODIE, ...ink(6) }),
    svgEl('rect', { x: -30, y: 204, width: 230, height: 26, rx: 8, fill: HOODIE_DARK, ...ink(4) }),
    thumbRoot
  );

  const root = g({ class: 'ti-remote-closeup', opacity: '0' },
    svgEl('rect', { x: 0, y: 0, width: 1280, height: 720, fill: 'url(#ti-cu-bg)' }),
    g({ transform: 'translate(640 360)' }, ...makeSunburstRays(0, 0, 820, 18, '#38bdf8', '#f04e23')),
    ...speedLines,
    remoteAsm,
    burst
  );

  return { root, remoteAsm, powerCap, thumbRoot, thumbTip, irFlare, irRing, irWaves, burst, speedLines };
}

/* --- Master SVG Builder + Deterministic rAF Timeline Engine --- */
function buildCinematicIntro(lang) {
  const isEs = lang === 'es';
  const t = {
    click: isEs ? '¡CLIC!' : '*CLICK*',
    noSig: isEs ? 'SIN SEÑAL' : 'NO SIGNAL',
    tuning: isEs ? 'SINTONIZANDO…' : 'TUNING…',
    locked: isEs ? 'CANAL 01 · LISTO' : 'CH 01 · LOCKED',
    chPrefix: isEs ? 'CANAL' : 'CH'
  };

  const room = buildRoom();
  const tv = buildTv(t, lang);
  const fg = buildForeground(t);
  const cuRemote = buildRemoteCloseUpLayer(t);

  const roomCool = svgEl('rect', { x: 0, y: 0, width: 1280, height: 720, fill: '#0b1a2e', opacity: '0' });
  const roomFlood = svgEl('ellipse', { cx: 657, cy: 318, rx: 620, ry: 400, fill: 'url(#ti-flood-glow)', opacity: '0' });
  const lockFlash = svgEl('rect', { x: 0, y: 0, width: 1280, height: 720, fill: '#ecfccb', opacity: '0', 'pointer-events': 'none' });
  const cutFlash = svgEl('rect', { x: 0, y: 0, width: 1280, height: 720, fill: '#ffffff', opacity: '0', 'pointer-events': 'none' });

  const camera = g('ti-camera',
    room.root,
    roomCool,
    roomFlood,
    tv.root
  );

  const svg = svgEl('svg', {
    viewBox: '0 0 1280 720',
    preserveAspectRatio: 'xMidYMid slice',
    class: 'tv-intro-svg',
    role: 'img',
    'aria-label': isEs ? 'Introducción animada de TV Slop' : 'TV Slop animated intro'
  },
    buildDefs(),
    camera,
    fg.root,
    cuRemote.root,
    svgEl('rect', { x: 0, y: 0, width: 1280, height: 720, fill: 'url(#ti-vignette)', 'pointer-events': 'none' }),
    cutFlash,
    lockFlash
  );

  /* Helper to apply camera transform centered on a target world point (tx, ty) */
  function setCameraTo(targetX, targetY, scale, outX = 640, outY = 360) {
    const tx = outX - targetX * scale;
    const ty = outY - targetY * scale;
    camera.setAttribute('transform', `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(4)})`);
    fg.root.setAttribute('transform', `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(4)})`);
  }

  function applyMouth(mode) {
    setOp(fg.skel.mouthBored, mode === 'bored' ? 1 : 0);
    setOp(fg.skel.mouthSigh, mode === 'sigh' ? 1 : 0);
    setOp(fg.skel.mouthSmirk, mode === 'smirk' ? 1 : 0);
    setOp(fg.skel.mouthGrin, mode === 'grin' ? 1 : 0);
  }

  function applyEyelids(openAmt) {
    // openAmt: 0 = fully closed blink, 0.52 = bored half-lid, 1 = wide awake
    const h = lerp(24, 1, clamp(openAmt, 0, 1));
    const yL = -12 + h;
    const yR = -13 + h;
    fg.skel.lidL.setAttribute('height', h.toFixed(2));
    fg.skel.lidLline.setAttribute('y1', yL.toFixed(2));
    fg.skel.lidLline.setAttribute('y2', yL.toFixed(2));
    fg.skel.lidR.setAttribute('height', h.toFixed(2));
    fg.skel.lidRline.setAttribute('y1', yR.toFixed(2));
    fg.skel.lidRline.setAttribute('y2', yR.toFixed(2));
  }

  function renderAt(rawMs) {
    const ms = clamp(rawMs, 0, INTRO_MS);
    const sk = fg.skel;

    /* Ambient room motion runs continuously */
    setT(room.roomCloud, Math.sin(ms * 0.0005) * 26 - 10, 0);
    setT(room.pendant, 1064, 0, Math.sin(ms * 0.0018) * 1.4);
    setT(room.steamA, 0, -((ms * 0.015) % 24));
    setOp(room.steamA, Math.sin(((ms * 0.015) % 24) / 24 * Math.PI) * 0.72);
    setT(room.steamB, 0, -(((ms + 900) * 0.015) % 24));
    setOp(room.steamB, Math.sin((((ms + 900) * 0.015) % 24) / 24 * Math.PI) * 0.65);
    room.stars.forEach((s, i) => setOp(s, 0.45 + 0.55 * Math.abs(Math.sin(ms * 0.003 + i * 1.1))));
    room.motes.forEach((m, i) => {
      setT(m, Math.sin(ms * 0.0012 + i) * 8, Math.cos(ms * 0.0009 + i * 1.7) * 6);
      setOp(m, 0.25 + 0.45 * Math.sin(ms * 0.002 + i * 0.9));
    });
    /* Poster slight sway after TV power-on at 3060ms */
    const posterHit = ms > 3060 ? Math.sin((ms - 3060) * 0.018) * Math.exp(-(ms - 3060) * 0.004) * 5.2 : 0;
    setT(room.poster, 0, 0, posterHit);

    /* Subtle white cut flash on major hard cuts */
    let cFlash = 0;
    [1350, 2250, 3050, 5350].forEach((ct) => {
      const d = Math.abs(ms - ct);
      if (d < 55) cFlash = Math.max(cFlash, (1 - d / 55) * 0.26);
    });
    setOp(cutFlash, cFlash);

    /* Defaults for FX layers */
    setOp(cuRemote.root, 0);
    setOp(fg.root, 1);
    setOp(fg.irBeam, 0);
    fg.irArcs.forEach((a) => setOp(a.firstChild, 0));
    setOp(sk.exciteLines, 0);
    setOp(sk.sighPuff, 0);
    setOp(tv.sparkL, 0);
    setOp(tv.sparkR, 0);
    setOp(tv.ledRing, 0);
    setOp(tv.irSensorGlow, 0);
    setOp(tv.zapFlash, 0);
    setOp(lockFlash, 0);

    /* ================= SHOTS 1–2: BORED -> FACE CLOSE-UP ================= */
    if (ms < 2250) {
      /* Idle TV state */
      setOp(tv.noSig, 1);
      setOp(tv.beam, 0);
      setOp(tv.staticLayer, 0);
      setOp(tv.signalUi, 0);
      tv.channelNodes.forEach((c) => setOp(c.node, 0));
      setOp(tv.lockedUi, 0);
      setOp(tv.ledOff, 1);
      setOp(tv.ledOn, 0);
      setOp(roomCool, 0);
      setOp(roomFlood, 0);
      setOp(fg.fgFlood, 0);
      setOp(sk.faceTint, 0);
      setOp(sk.rimHead, 0);

      if (ms < 1350) {
        /* Shot 1: Wide establishing room, gentle drift push-in */
        const u = invLerp(ms, 0, 1350);
        setCameraTo(640, 360, lerp(1.06, 1.0, easeOutCubic(u)), 640, 360);
        /* Slumped posture + breathing */
        const breath = Math.sin(ms * 0.004) * 1.8;
        setT(sk.bPelvis, 178, 654, 0, 1, 1);
        setT(sk.bSpine, 0, -10 + breath * 0.5, -5);
        setT(sk.bChest, 0, -48 + breath * 0.5, -4);
        setT(sk.bHead, 4, -14, -7 + Math.sin(ms * 0.003) * 1.5);
        setT(sk.bHairTuft, 6, -66, 4);
        setT(sk.bStringL, -12, -46, 7);
        setT(sk.bStringR, 14, -46, 5);
        /* Left hand supporting chin + bored finger tap */
        setT(sk.bShoulderL, -54, -40, 16);
        setT(sk.bElbowL, -22, 46, 38);
        setT(sk.bWristL, 0, -52, 8);
        setT(sk.bFingerL, 8, -8, Math.sin(ms * 0.018) > 0.4 ? -18 : 0);
        /* Right arm aimed lazily forward toward the TV */
        setT(sk.bShoulderR, 48, -32, 20);
        setT(sk.bElbowR, 54, 0, -34);
        setT(sk.bWristR, 58, 0, -10);
        setT(sk.bThumbR, 8, -18, 12);
        /* Slow blink around 720ms */
        const blink = ms > 660 && ms < 820 ? Math.abs((ms - 740) / 80) : 1;
        applyEyelids(0.5 * blink);
        setT(sk.bPupils, -2, 2);
        setT(sk.bBrowL, 0, 2, 5);
        setT(sk.bBrowR, 0, 2, -5);
        applyMouth('bored');
      } else {
        /* Shot 2: Tight FACE CLOSE-UP (1350-2250ms) — sigh -> eyes dart -> smirk! */
        const u = invLerp(ms, 1350, 2250);
        setCameraTo(188, 502, lerp(2.85, 3.05, easeInOutQuad(u)), 620, 368);
        const breath = Math.sin(ms * 0.005) * 1.4;
        setT(sk.bPelvis, 178, 654, 0, 1, 1);
        setT(sk.bSpine, 0, -10 + breath * 0.4, -3);
        setT(sk.bChest, 0, -48, -2);
        const perk = easeOutCubic(invLerp(ms, 1780, 2120));
        setT(sk.bHead, lerp(4, 2, perk), -14, lerp(-8, 4, perk));
        setT(sk.bHairTuft, 6, -66, lerp(6, -6, perk));
        setT(sk.bStringL, -12, -46, lerp(6, -2, perk));
        setT(sk.bStringR, 14, -46, lerp(4, -3, perk));
        /* Left hand props chin then slips slightly on smirk */
        setT(sk.bShoulderL, -54, -40, 26);
        setT(sk.bElbowL, -22, 46, lerp(48, 56, perk));
        setT(sk.bWristL, 0, -52, 6);
        setT(sk.bFingerL, 8, -8, Math.sin(ms * 0.014) * 8);
        /* Right arm lifts forward toward TV off to lower-right, leaving Face CU 100% clear */
        setT(sk.bShoulderR, 48, -32, lerp(22, 6, perk));
        setT(sk.bElbowR, 54, 0, lerp(-28, -22, perk));
        setT(sk.bWristR, 58, 0, -12);

        if (ms < 1780) {
          /* Sighing */
          const su = invLerp(ms, 1440, 1760);
          applyEyelids(ms < 1520 ? 0.14 : lerp(0.14, 0.56, invLerp(ms, 1520, 1680)));
          setT(sk.bPupils, 0, 3);
          setT(sk.bBrowL, 0, 3, 7);
          setT(sk.bBrowR, 0, 3, -7);
          applyMouth('sigh');
          setOp(sk.sighPuff, Math.sin(su * Math.PI) * 0.96);
          setT(sk.sighPuff, su * 18, -su * 16, 0, 0.8 + su * 0.45);
        } else {
          /* Spark of an idea: pupils dart right, one brow cocks, smirk! */
          const iu = easeOutBack(invLerp(ms, 1780, 2060), 1.8);
          applyEyelids(lerp(0.56, 0.92, iu));
          setT(sk.bPupils, lerp(0, 5.2, iu), lerp(2, -1.2, iu));
          setT(sk.bBrowL, 0, lerp(2, -3, iu), -4);
          setT(sk.bBrowR, 0, lerp(2, -8, iu), -12);
          applyMouth('smirk');
        }
      }
      return;
    }

    /* ================= SHOT 3: EXTREME REMOTE + HAND CLOSE-UP ================= */
    if (ms < 3050) {
      setOp(fg.root, 0);
      setOp(cuRemote.root, 1);
      const u = invLerp(ms, 2250, 3050);
      const pressIn = ms < 2480 ? 0 : easeOutCubic(invLerp(ms, 2480, 2555));
      const pressOut = ms > 2660 ? easeOutCubic(invLerp(ms, 2660, 2860)) : 0;
      const press = clamp(pressIn - pressOut * 0.72, 0, 1);
      const antic = ms < 2480 ? easeInOutQuad(invLerp(ms, 2250, 2470)) : 0;
      const recoil = ms > 2520 ? Math.sin((ms - 2520) * 0.04) * Math.exp(-(ms - 2520) * 0.012) * 14 : 0;

      setT(cuRemote.remoteAsm, 612 - recoil * 0.6, 444 + recoil, 22 - press * 2.5, lerp(1.0, 1.06, u));
      setT(cuRemote.powerCap, 0, -148 + press * 12);
      setT(cuRemote.thumbRoot, 102, 10, lerp(22, 34, antic) - press * 34);
      setT(cuRemote.thumbTip, -60, -100, lerp(16, 24, antic) - press * 24);

      /* Burst + ruby IR diode flare + arcs on click @2520ms */
      const clickU = invLerp(ms, 2510, 2940);
      if (ms >= 2510) {
        const pop = easeOutBack(invLerp(ms, 2510, 2610), 2.4);
        const fade = 1 - easeInCubic(invLerp(ms, 2760, 3040));
        setOp(cuRemote.burst, pop * fade);
        setT(cuRemote.burst, 888, 198, -8, lerp(0.45, 1.08, pop));
        setOp(cuRemote.irFlare, Math.exp(-(ms - 2510) * 0.008) * 0.95);
        setOp(cuRemote.irRing, (1 - clickU) * 0.9);
        setT(cuRemote.irRing, 0, 0, 0, 0.7 + clickU * 2.2);
        cuRemote.irWaves.forEach((w, i) => {
          const wu = invLerp(ms, 2520 + i * 70, 2860 + i * 70);
          setOp(w, Math.sin(wu * Math.PI) * 0.95);
          setT(w, 0, -wu * 38);
        });
      } else {
        setOp(cuRemote.burst, 0);
        setOp(cuRemote.irFlare, 0);
        setOp(cuRemote.irRing, 0);
        cuRemote.irWaves.forEach((w) => setOp(w, 0));
      }
      cuRemote.speedLines.forEach((l, i) => setOp(l, 0.16 + 0.25 * press + 0.1 * Math.sin(ms * 0.02 + i)));
      return;
    }

    /* ================= SHOT 4: TIGHT CRT TV CLOSE-UP ================= */
    if (ms < 5350) {
      setOp(fg.root, 0);
      /* Zoom right into the CRT cabinet so SVG logos fill the frame crisply */
      const u = invLerp(ms, 3050, 5350);
      const kick = ms < 3320 ? Math.sin((ms - 3050) * 0.05) * Math.exp(-(ms - 3050) * 0.01) * 5 : 0;
      setCameraTo(657 + kick, 306, lerp(2.18, 2.30, u), 640, 356);
      setOp(tv.noSig, 0);
      setOp(tv.ledOff, 0);
      setOp(tv.ledOn, 1);
      setOp(roomCool, 0.28);

      /* Antenna spring + sparks right on power-on */
      const earT = ms - 3050;
      const earVib = Math.sin(earT * 0.038) * Math.exp(-earT * 0.004) * 16;
      setT(tv.earL, 648, 182, -earVib);
      setT(tv.earR, 668, 182, earVib * 0.9);
      if (earT < 420) {
        setOp(tv.ledRing, 1 - earT / 420);
        setT(tv.ledRing, 0, 0, 0, 1 + (earT / 420) * 1.4);
        setOp(tv.irSensorGlow, (1 - earT / 420) * 0.9);
        setOp(tv.sparkL, earT % 90 < 45 ? 0.95 : 0.25);
        setOp(tv.sparkR, (earT + 45) % 90 < 45 ? 0.95 : 0.25);
      }

      /* 4A: Phosphor snap-on beam + static snow (3050-3520ms) */
      if (ms < 3520) {
        const bu = invLerp(ms, 3050, 3260);
        setOp(tv.beam, ms < 3280 ? 1 : 1 - invLerp(ms, 3280, 3420));
        setT(tv.beam, 0, 313 * (1 - easeOutCubic(bu) * 18), 0, 1, 1 + easeOutCubic(bu) * 18);
        setOp(tv.staticLayer, invLerp(ms, 3150, 3300));
        setOp(tv.signalUi, 0);
        tv.channelNodes.forEach((c) => setOp(c.node, 0));
        setOp(tv.lockedUi, 0);
        setT(tv.specksA, ((ms * 0.13) % 14) - 7, ((ms * 0.09) % 10) - 5);
        setT(tv.specksB, -((ms * 0.11) % 12) + 6, ((ms * 0.12) % 8) - 4);
        setT(tv.scanBar, 0, ((ms - 3050) * 0.42) % 210);
        setOp(roomFlood, 0.3);
      }
      /* 4B: TUNING... 5 climbing signal bars + bouncing needle (3520-4050ms) */
      else if (ms < 4050) {
        setOp(tv.beam, 0);
        setOp(tv.staticLayer, 0.18);
        setOp(tv.signalUi, 1);
        tv.channelNodes.forEach((c) => setOp(c.node, 0));
        setOp(tv.lockedUi, 0);
        const tu = invLerp(ms, 3520, 4020);
        tv.bars.forEach((b, i) => {
          const lit = clamp((tu * 5.6 - i) * 2.2, 0.22, 1);
          setOp(b, lit);
        });
        setT(tv.tuneNeedle, Math.sin(tu * Math.PI * 3.1) * 90 + 96, 0);
        setOp(roomFlood, 0.42);
      }
      /* 4C: 6-Channel Real SVG Game Titles Surfing Montage (4050-5350ms)! */
      else {
        setOp(tv.beam, 0);
        setOp(tv.staticLayer, 0);
        setOp(tv.signalUi, 0);
        setOp(tv.lockedUi, 0);
        let activeIdx = 0;
        CHANNEL_MONTAGE.forEach((ch, idx) => {
          const active = ms >= ch.start && ms < ch.end;
          if (active) activeIdx = idx;
          setOp(tv.channelNodes[idx].node, active ? 1 : 0);
        });
        const activeCh = CHANNEL_MONTAGE[activeIdx];
        const chAge = ms - activeCh.start;
        /* Brief crisp static-zap flash on each channel switch */
        if (chAge < 48) {
          setOp(tv.zapFlash, (1 - chAge / 48) * 0.46);
          setOp(tv.staticLayer, (1 - chAge / 48) * 0.5);
        }
        /* Rotate VHF dial + quick antenna jiggle on each channel click */
        const jiggle = Math.sin(chAge * 0.06) * Math.exp(-chAge * 0.02) * 8;
        setT(tv.earL, 648, 182, -jiggle);
        setT(tv.earR, 668, 182, jiggle);
        setT(tv.dialVhf, 831, 254, (activeIdx + 1) * 32);
        roomCool.setAttribute('fill', activeCh.tint);
        setOp(roomCool, 0.16);
        setOp(roomFlood, 0.58);
      }
      return;
    }

    /* ================= SHOT 5 & 6: REACTION SHOT -> CRT ZOOM-THROUGH ================= */
    const lockAge = ms - 5350;
    const isZoom = ms >= 6500;
    setOp(tv.noSig, 0);
    setOp(tv.beam, 0);
    setOp(tv.staticLayer, 0);
    setOp(tv.signalUi, 0);
    tv.channelNodes.forEach((c) => setOp(c.node, 0));
    setOp(tv.lockedUi, 1);
    setOp(tv.ledOff, 0);
    setOp(tv.ledOn, 1);
    roomCool.setAttribute('fill', '#0b1a2e'); setOp(roomCool, 0.22);
    setOp(roomFlood, isZoom ? 0.92 : 0.72);
    setOp(fg.fgFlood, 0.42);
    setOp(sk.faceTint, 0.26);
    setOp(sk.rimHead, 0.95);
    setOp(lockFlash, lockAge < 220 ? (1 - lockAge / 220) * 0.52 : 0);

    /* Rotating sunburst rays & glass shimmer inside locked CH 01 screen */
    setT(tv.lockRays, 657, 310, lockAge * 0.014);
    setT(tv.lockShimmer, 440 + ((lockAge * 0.36) % 440), 0);
    const earSettle = Math.sin(lockAge * 0.022) * Math.exp(-lockAge * 0.004) * 9;
    setT(tv.earL, 648, 182, -earSettle);
    setT(tv.earR, 668, 182, earSettle);

    /* FK Skeleton leaps bolt-upright with overshoot, grin & arm pump! */
    const jump = easeOutBack(invLerp(ms, 5350, 5780), 2.1);
    const pump = Math.sin(lockAge * 0.014) * 6;
    const sx = lerp(1.06, 1.0, easeOutCubic(invLerp(ms, 5350, 5650)));
    const sy = lerp(0.92, 1.0, easeOutCubic(invLerp(ms, 5350, 5650)));
    setT(sk.bPelvis, 178, 654 - jump * 26, 0, sx, sy);
    setT(sk.bSpine, 0, -12, lerp(-5, 3, jump));
    setT(sk.bChest, 0, -48, lerp(-4, 4, jump));
    setT(sk.bHead, 2, -14, lerp(-6, 5, jump) + pump * 0.25);
    setT(sk.bHairTuft, 6, -66, -12 - Math.abs(pump));
    setT(sk.bStringL, -12, -46, -12 + pump * 0.7);
    setT(sk.bStringR, 14, -46, -14 + pump * 0.5);
    /* Left arm swings wide in joy */
    setT(sk.bShoulderL, -54, -40, lerp(16, 48, jump) + pump * 0.6);
    setT(sk.bElbowL, -22, 46, lerp(38, -22, jump));
    setT(sk.bWristL, 0, -52, -12);
    setT(sk.bFingerL, 8, -8, 0);
    /* Right arm pumps OUT toward the TV — face & hair tuft stay 100% unobstructed! */
    setT(sk.bShoulderR, 48, -32, lerp(20, -10, jump) - pump * 0.45);
    setT(sk.bElbowR, 54, 0, lerp(-34, -24, jump));
    setT(sk.bWristR, 58, 0, -8);
    setT(sk.bThumbR, 8, -18, 0);
    /* Excited face */
    applyEyelids(1.0);
    setT(sk.bPupils, 4.5, -1);
    setT(sk.bBrowL, 0, -8, -6);
    setT(sk.bBrowR, 0, -9, -10);
    applyMouth('grin');
    setOp(sk.exciteLines, lockAge < 900 ? 0.95 : clamp(1 - (lockAge - 900) / 300, 0, 1));

    if (!isZoom) {
      /* Shot 5: Over-the-shoulder reaction frame */
      const u = invLerp(ms, 5350, 6500);
      setCameraTo(640, 360, lerp(1.02, 1.1, easeInOutQuad(u)), 640, 360);
    } else {
      /* Shot 6: 2-layer parallax zoom straight through CRT into hub */
      const zu = easeInCubic(invLerp(ms, 6500, 7600));
      const scale = lerp(1.1, 4.5, zu);
      const tx = 640 - 657 * scale;
      const ty = 360 - 310 * scale;
      camera.setAttribute('transform', `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(4)})`);
      fg.root.setAttribute(
        'transform',
        `translate(${(-zu * 560).toFixed(2)} ${(zu * 480).toFixed(2)}) scale(${(1 + zu * 0.68).toFixed(4)})`
      );
      /* Gentle dissolve into hub over final 350ms */
      if (ms > 7250) {
        svg.style.opacity = String((1 - invLerp(ms, 7250, 7600)).toFixed(3));
      } else {
        svg.style.opacity = '1';
      }
      if (svg.parentElement && svg.parentElement.parentElement) {
        const ov = svg.parentElement.parentElement;
        ov.style.opacity = ms > 7250 ? String((1 - invLerp(ms, 7250, 7600)).toFixed(3)) : '1';
      }
    }
  }

  return { svg, renderAt };
}

export function cancelTvComicIntro() {
  if (typeof activeIntroCleanup === 'function') {
    const fn = activeIntroCleanup;
    activeIntroCleanup = null;
    fn();
  }
}

export function playTvComicIntro({ lang = 'en', t, audio, onDone, forceFull = false } = {}) {
  cancelTvComicIntro();
  const safeDone = typeof onDone === 'function' ? onDone : () => {};
  const tr = (key, fbEn, fbEs) => {
    if (typeof t === 'function') {
      const val = t(key);
      if (val && val !== key) return val;
    }
    return lang === 'es' ? fbEs : fbEn;
  };
  const playSfx = (name) => {
    try {
      if (audio && typeof audio.playSfx === 'function') audio.playSfx(name);
    } catch {}
  };

  if (prefersReducedMotion()) {
    safeDone();
    return false;
  }

  let hasRoomParam = false;
  let scrubMode = false;
  try {
    const q = new URLSearchParams(window.location.search);
    hasRoomParam = q.has('room');
    scrubMode = q.get('intro_scrub') === '1';
  } catch {}

  let seen = false;
  try {
    seen = sessionStorage.getItem('tvSlop.introSeen') === '1';
  } catch {}
  const playFull = Boolean(forceFull || scrubMode || (!hasRoomParam && !seen));

  try {
    sessionStorage.setItem('tvSlop.introSeen', '1');
  } catch {}

  const existing = document.getElementById('tv-boot-overlay');
  if (existing) existing.remove();

  if (!playFull) {
    /* Fast 880ms signal-lock wipe for repeat loads / direct ?room= links */
    const overlay = el('div', {
      id: 'tv-boot-overlay',
      class: 'tv-boot-overlay tv-boot-quick',
      'aria-hidden': 'true'
    },
      el('div', { class: 'tv-boot-scanlines' }),
      el('div', { class: 'tv-boot-beam' }),
      el('div', { class: 'tv-boot-brand' },
        buildPackCrestSvg(lang),
        el('div', { class: 'tv-boot-meta' },
          el('span', { class: 'tv-boot-ch', text: `${tr('channelPrefix', 'CH', 'CANAL')} 01` }),
          el('span', { class: 'tv-boot-live', text: tr('signalLocked', 'LOCKED', 'LISTO') })
        )
      )
    );
    document.body.appendChild(overlay);
    playSfx('tv_power_on');
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      overlay.remove();
      if (activeIntroCleanup === finish) activeIntroCleanup = null;
      safeDone();
    };
    activeIntroCleanup = finish;
    window.setTimeout(finish, 880);
    return true;
  }

  /* Full 7.6s skippable 6-shot articulated-skeleton cinematic intro */
  const skipBtn = el('button', {
    type: 'button',
    id: 'tv-intro-skip-btn',
    class: 'tv-intro-skip-btn',
    text: tr('skipIntro', 'Skip Intro ›', 'Saltar intro ›')
  });

  const { svg, renderAt } = buildCinematicIntro(asStr(lang, 'en'));
  const overlay = el('div', {
    id: 'tv-boot-overlay',
    class: 'tv-boot-overlay tv-comic-intro-overlay',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': tr('appTitle', 'TV Slop', 'TV Slop')
  },
    el('div', { class: 'tv-comic-intro-stage' }, svg),
    skipBtn
  );

  let rafId = 0;
  let finished = false;
  const firedSfx = new Set();

  const onKey = (ev) => {
    if (ev.key === 'Escape' || ev.key === ' ' || ev.key === 'Enter') {
      ev.preventDefault();
      finish();
    }
  };
  const finish = () => {
    if (finished) return;
    finished = true;
    if (rafId) cancelAnimationFrame(rafId);
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    if (activeIntroCleanup === finish) activeIntroCleanup = null;
    safeDone();
  };

  skipBtn.addEventListener('click', finish);
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
  activeIntroCleanup = finish;

  /* Expose deterministic scrub hook for visual storyboard passes */
  try {
    window.__setIntroTime = (ms) => renderAt(Number(ms) || 0);
  } catch {}

  renderAt(0);
  if (scrubMode) return true;

  const tStart = performance.now();
  const sfxSchedule = [
    [SFX_CLICK_MS, 'remote_click'],
    [SFX_POWER_MS, 'tv_power_on'],
    [SFX_STATIC_MS, 'tv_static_tune'],
    ...CHANNEL_MONTAGE.map((c) => [c.start, 'tv_channel_zap']),
    [SFX_LOCK_MS, 'tv_signal_lock']
  ];

  const step = (now) => {
    if (finished) return;
    const elapsed = now - tStart;
    renderAt(elapsed);
    sfxSchedule.forEach(([cueMs, cueName]) => {
      const k = `${cueMs}:${cueName}`;
      if (elapsed >= cueMs && !firedSfx.has(k)) {
        firedSfx.add(k);
        playSfx(cueName);
      }
    });
    if (elapsed >= INTRO_MS) {
      finish();
      return;
    }
    rafId = requestAnimationFrame(step);
  };
  rafId = requestAnimationFrame(step);
  return true;
}
