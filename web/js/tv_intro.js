/* TV Slop — v8.8.0 Opus Intro: 4-Beat Perspective Comic-Doodle Short (5.8s)
 * Beat 1 0.00-1.55s  bored on the couch (deep 1-point room, blink, sigh, fidget, crouch)
 * Beat 2 1.55-2.35s  snap click (button squash, CLICK burst, IR arcs, LED, antenna sparks)
 * Beat 3 2.35-3.85s  CRT snap-on beam, static snow, tuning needle, 5 climbing signal bars
 * Beat 4 3.85-5.80s  signal lock, bolt-upright overshoot, 2-layer parallax push into CRT
 * All timing lives in game-themes.css (one 5800ms master clock); JS SFX timers mirror it.
 */
import { el, svgEl, asStr } from './dom.js';
import { buildPackCrestSvg } from './svg_art.js';

let activeIntroCleanup = null;

const INTRO_MS = 5800;
const SFX_CLICK_MS = 1620;
const SFX_POWER_MS = 2350;
const SFX_TUNE_MS = 2450;
const SFX_LOCK_MS = 3850;

const INK = '#14121d';
const SKIN = '#f4c7a1';

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

/* Ink stroke attribute bundle */
function ink(w, extra) {
  return { stroke: INK, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...(extra || {}) };
}

function path(d, fill, w, cls, extra) {
  return svgEl('path', { class: cls, d, fill: fill || 'none', ...(w ? ink(w) : {}), ...(extra || {}) });
}

function g(cls, ...kids) {
  return svgEl('g', cls ? { class: cls } : null, ...kids);
}

function makeRng(seed0) {
  let seed = seed0;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function makeStaticSpecks(seed, count, tones) {
  const next = makeRng(seed);
  const specks = [];
  for (let i = 0; i < count; i += 1) {
    specks.push(svgEl('rect', {
      x: 500 + Math.round(next() * 312),
      y: 206 + Math.round(next() * 212),
      width: next() > 0.7 ? 14 : 5,
      height: next() > 0.8 ? 4 : 2,
      fill: tones[Math.floor(next() * tones.length)],
      opacity: (0.3 + next() * 0.65).toFixed(2)
    }));
  }
  return specks;
}

/* Elliptical starburst with generous inner padding so the word never clips */
function burstPoints(spikes, orx, ory, irx, iry) {
  const pts = [];
  for (let i = 0; i < spikes * 2; i += 1) {
    const a = (Math.PI * i) / spikes - Math.PI / 2;
    const outer = i % 2 === 0;
    const jitter = outer ? (i % 4 === 0 ? 1 : 0.86) : 1;
    const rx = (outer ? orx : irx) * jitter;
    const ry = (outer ? ory : iry) * jitter;
    pts.push(`${(Math.cos(a) * rx).toFixed(1)},${(Math.sin(a) * ry).toFixed(1)}`);
  }
  return pts.join(' ');
}

/* Floorboards converging on the vanishing point (660, 292) */
function floorboards() {
  const vpX = 660;
  const vpY = 292;
  const lines = [];
  for (let x0 = 330; x0 <= 990; x0 += 66) {
    const xb = vpX + ((x0 - vpX) * (720 - vpY)) / (452 - vpY);
    lines.push(svgEl('line', { x1: x0, y1: 452, x2: Math.round(xb), y2: 720, stroke: '#140f11', 'stroke-width': 2.5, opacity: '0.7' }));
  }
  /* Cross seams getting denser toward the horizon */
  [470, 496, 532, 584, 656].forEach((y) => {
    lines.push(svgEl('line', { x1: 0, y1: y, x2: 1280, y2: y, stroke: '#140f11', 'stroke-width': 1.5, opacity: '0.35', 'stroke-dasharray': '90 140' }));
  });
  return lines;
}

function buildDefs() {
  const stop = (offset, color, op) => svgEl('stop', { offset, 'stop-color': color, 'stop-opacity': op });
  return svgEl('defs', null,
    svgEl('linearGradient', { id: 'ti-wall-grad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
      stop('0%', '#15172a', 1), stop('62%', '#22253d', 1), stop('100%', '#1b1a2a', 1)),
    svgEl('linearGradient', { id: 'ti-floor-grad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
      stop('0%', '#2e2321', 1), stop('100%', '#161113', 1)),
    svgEl('radialGradient', { id: 'ti-lamp-glow', cx: '50%', cy: '50%', r: '50%' },
      stop('0%', '#fde68a', 0.5), stop('55%', '#f59e0b', 0.16), stop('100%', '#f59e0b', 0)),
    svgEl('linearGradient', { id: 'ti-cone-grad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
      stop('0%', '#fde68a', 0.42), stop('100%', '#fde68a', 0)),
    svgEl('radialGradient', { id: 'ti-screen-glow', cx: '50%', cy: '50%', r: '50%' },
      stop('0%', '#d4ff3f', 0.5), stop('40%', '#38bdf8', 0.26), stop('100%', '#38bdf8', 0)),
    svgEl('radialGradient', { id: 'ti-flood-glow', cx: '50%', cy: '45%', r: '50%' },
      stop('0%', '#bef264', 0.42), stop('45%', '#38bdf8', 0.2), stop('100%', '#0ea5e9', 0)),
    svgEl('linearGradient', { id: 'ti-shimmer-grad', x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
      stop('0%', '#ffffff', 0), stop('50%', '#ffffff', 0.22), stop('100%', '#ffffff', 0)),
    svgEl('radialGradient', { id: 'ti-vignette', cx: '50%', cy: '50%', r: '72%' },
      stop('60%', '#05060c', 0), stop('100%', '#05060c', 0.72)),
    svgEl('clipPath', { id: 'ti-crt-clip' },
      svgEl('path', { d: 'M514 218 Q656 206 800 220 Q814 312 800 404 Q656 418 514 402 Q502 310 514 218 Z' })),
    svgEl('clipPath', { id: 'ti-window-clip' },
      svgEl('polygon', { points: '90,132 226,178 226,308 90,290' }))
  );
}

/* --- Midground: the perspective living room (pushed by .ti-camera) --- */
function buildRoom() {
  const stars = [[112, 160], [196, 196], [142, 250], [210, 262], [120, 208]].map(([cx, cy], i) =>
    svgEl('circle', { class: `ti-star ti-star-${i + 1}`, cx, cy, r: i % 2 ? 1.8 : 2.4, fill: '#fef9c3' }));
  const motes = [[380, 250], [452, 330], [930, 210], [1000, 340], [260, 360], [880, 120]].map(([cx, cy], i) =>
    svgEl('circle', { class: `ti-mote ti-mote-${i + 1}`, cx, cy, r: i % 3 === 0 ? 2.6 : 1.8, fill: '#fef3c7' }));

  return g('ti-room',
    /* Back wall, ceiling, converging side walls */
    svgEl('rect', { x: 0, y: 0, width: 1280, height: 472, fill: 'url(#ti-wall-grad)' }),
    svgEl('polygon', { points: '0,0 1280,0 980,126 318,126', fill: '#10111e', stroke: '#0b0a12', 'stroke-width': 3 }),
    svgEl('polygon', { points: '0,0 318,126 318,452 0,610', fill: '#13152a', stroke: '#0b0a12', 'stroke-width': 3 }),
    svgEl('polygon', { points: '1280,0 980,126 980,452 1280,610', fill: '#141728', stroke: '#0b0a12', 'stroke-width': 3 }),
    /* Perspective baseboards + crown lines */
    svgEl('polygon', { points: '318,438 980,438 980,452 318,452', fill: '#2a2438' }),
    svgEl('polygon', { points: '0,588 318,438 318,452 0,610', fill: '#241f31' }),
    svgEl('polygon', { points: '1280,588 980,438 980,452 1280,610', fill: '#241f31' }),
    svgEl('line', { x1: 318, y1: 126, x2: 318, y2: 452, stroke: '#0b0a12', 'stroke-width': 4 }),
    svgEl('line', { x1: 980, y1: 126, x2: 980, y2: 452, stroke: '#0b0a12', 'stroke-width': 4 }),

    /* Angled night window on the left wall: stars + drifting moonlit cloud */
    svgEl('polygon', { points: '90,132 226,178 226,308 90,290', fill: '#0b1530' }),
    svgEl('g', { 'clip-path': 'url(#ti-window-clip)' },
      ...stars,
      svgEl('circle', { cx: 176, cy: 218, r: 15, fill: '#fef3c7' }),
      svgEl('circle', { cx: 183, cy: 212, r: 13, fill: '#0b1530' }),
      g('ti-cloud', path('M60 246 Q70 230 88 236 Q98 220 118 230 Q136 226 138 244 Q146 256 128 258 L70 258 Q54 256 60 246 Z', '#334155', 0, null, { opacity: '0.9' }))
    ),
    svgEl('polygon', { points: '90,132 226,178 226,308 90,290', fill: 'none', ...ink(6) }),
    svgEl('line', { x1: 158, y1: 155, x2: 158, y2: 299, ...ink(4) }),
    svgEl('line', { x1: 90, y1: 212, x2: 226, y2: 244, ...ink(3.5) }),
    svgEl('polygon', { points: '84,292 232,310 232,320 80,300', fill: '#3a3147', ...ink(3) }),
    /* Moonlight spill on the floor */
    svgEl('polygon', { class: 'ti-moon-spill', points: '230,470 330,470 250,560 120,560', fill: '#93c5fd', opacity: '0.07' }),

    /* Crooked taped poster (sways on TV power-on) */
    svgEl('g', { transform: 'translate(372 150)' },
      g('ti-poster',
        svgEl('rect', { x: 0, y: 0, width: 88, height: 112, rx: 4, fill: '#f6efe0', ...ink(3), transform: 'rotate(-4 44 0)' }),
        svgEl('g', { transform: 'rotate(-4 44 0)' },
          svgEl('circle', { cx: 44, cy: 42, r: 20, fill: '#f04e23', opacity: '0.9' }),
          path('M24 50 L44 26 L64 50', 'none', 3),
          path('M18 80 Q44 66 70 82', 'none', 3),
          svgEl('line', { x1: 22, y1: 94, x2: 62, y2: 94, ...ink(2.5) }),
          svgEl('rect', { x: 32, y: -7, width: 26, height: 12, fill: '#facc15', opacity: '0.82', ...ink(1.8) })
        )
      )
    ),

    /* Back-wall shelf with doodle books */
    svgEl('polygon', { points: '884,214 964,208 964,216 884,222', fill: '#6b4226', ...ink(3) }),
    svgEl('rect', { x: 892, y: 180, width: 12, height: 36, fill: '#f04e23', ...ink(2.5) }),
    svgEl('rect', { x: 906, y: 186, width: 10, height: 30, fill: '#38bdf8', ...ink(2.5) }),
    svgEl('rect', { x: 918, y: 176, width: 13, height: 38, fill: '#facc15', ...ink(2.5), transform: 'rotate(8 924 214)' }),

    /* Floor + converging floorboards + rug */
    svgEl('polygon', { points: '0,610 318,452 980,452 1280,610 1280,720 0,720', fill: 'url(#ti-floor-grad)' }),
    ...floorboards(),
    svgEl('polygon', { points: '350,514 946,514 1060,676 262,676', fill: '#3f2e3e', ...ink(3.5) }),
    svgEl('polygon', { points: '380,530 918,530 1010,656 312,656', fill: 'none', stroke: '#d97706', 'stroke-width': 2.5, 'stroke-dasharray': '12 8', opacity: '0.72' }),

    /* Side table, mug + curling steam */
    g('ti-side-table',
      svgEl('polygon', { points: '962,402 1094,402 1122,424 944,424', fill: '#6b4226', ...ink(3.5) }),
      svgEl('line', { x1: 966, y1: 424, x2: 950, y2: 534, ...ink(5) }),
      svgEl('line', { x1: 1096, y1: 424, x2: 1112, y2: 534, ...ink(5) }),
      svgEl('line', { x1: 1040, y1: 424, x2: 1042, y2: 520, ...ink(4), opacity: '0.6' }),
      svgEl('rect', { x: 1000, y: 370, width: 30, height: 32, rx: 6, fill: '#f6f1e7', ...ink(3) }),
      path('M1030 378 Q1042 378 1042 388 Q1042 396 1030 396', 'none', 2.8),
      path('M1008 362 Q1000 348 1010 336 Q1020 324 1010 310', 'none', 0, 'ti-steam ti-steam-a', { stroke: '#e2e8f0', 'stroke-width': 3, 'stroke-linecap': 'round' }),
      path('M1022 360 Q1030 346 1022 334 Q1014 320 1024 306', 'none', 0, 'ti-steam ti-steam-b', { stroke: '#e2e8f0', 'stroke-width': 2.5, 'stroke-linecap': 'round' })
    ),

    /* Swinging pendant lamp + warm shifting light cone */
    g('ti-pendant',
      svgEl('line', { x1: 1060, y1: 0, x2: 1060, y2: 150, stroke: '#0b0a12', 'stroke-width': 3 }),
      svgEl('polygon', { class: 'ti-lamp-cone', points: '1036,196 1084,196 1250,560 870,560', fill: 'url(#ti-cone-grad)' }),
      svgEl('ellipse', { class: 'ti-lamp-halo', cx: 1060, cy: 190, rx: 120, ry: 90, fill: 'url(#ti-lamp-glow)' }),
      svgEl('polygon', { points: '1040,150 1080,150 1104,196 1016,196', fill: '#f59e0b', ...ink(3.5) }),
      svgEl('ellipse', { cx: 1060, cy: 198, rx: 20, ry: 6, fill: '#fef3c7' })
    ),

    g('ti-motes', ...motes)
  );
}

/* --- Midground: CRT cabinet on credenza with rabbit ears + screen states --- */
function buildTv(t) {
  const txt = (attrs, s) => svgEl('text', { 'text-anchor': 'middle', 'font-family': 'Fredoka, system-ui, sans-serif', ...attrs }, s);
  const smpte = ['#e5e7eb', '#facc15', '#22d3ee', '#4ade80', '#e879f9', '#f87171', '#60a5fa'].map((fill, i) =>
    svgEl('rect', { x: 500 + i * 45, y: 206, width: 46, height: 150, fill }));
  const bars = [0, 1, 2, 3, 4].map((i) => svgEl('rect', {
    class: `ti-sig-bar ti-sb-${i + 1}`,
    x: 590 + i * 30, y: 340 - (24 + i * 15), width: 20, height: 24 + i * 15, rx: 4,
    fill: i === 4 ? '#38bdf8' : '#d4ff3f', stroke: INK, 'stroke-width': 2
  }));

  return g('ti-tv-unit',
    /* Contact shadow + credenza */
    svgEl('ellipse', { cx: 660, cy: 566, rx: 250, ry: 14, fill: '#05040a', opacity: '0.5' }),
    svgEl('polygon', { points: '442,438 874,438 898,464 422,464', fill: '#7c4a2d', ...ink(4) }),
    svgEl('rect', { x: 422, y: 464, width: 476, height: 74, rx: 6, fill: '#5b341e', ...ink(4) }),
    svgEl('line', { x1: 658, y1: 464, x2: 658, y2: 538, ...ink(3.5) }),
    svgEl('circle', { cx: 632, cy: 500, r: 5, fill: '#fbbf24' }),
    svgEl('circle', { cx: 684, cy: 500, r: 5, fill: '#fbbf24' }),
    svgEl('line', { x1: 446, y1: 538, x2: 434, y2: 568, ...ink(6) }),
    svgEl('line', { x1: 874, y1: 538, x2: 886, y2: 568, ...ink(6) }),

    g('ti-tv-body',
      /* Rabbit ears: each rod springs around its own base */
      svgEl('ellipse', { cx: 658, cy: 186, rx: 32, ry: 9, fill: '#334155', ...ink(3.5) }),
      g('ti-ear ti-ear-l',
        svgEl('line', { x1: 648, y1: 182, x2: 574, y2: 96, stroke: '#cbd5e1', 'stroke-width': 5, 'stroke-linecap': 'round' }),
        svgEl('circle', { cx: 572, cy: 94, r: 7, fill: '#facc15', ...ink(3) })),
      g('ti-ear ti-ear-r',
        svgEl('line', { x1: 668, y1: 182, x2: 742, y2: 98, stroke: '#cbd5e1', 'stroke-width': 5, 'stroke-linecap': 'round' }),
        svgEl('circle', { cx: 744, cy: 96, r: 7, fill: '#facc15', ...ink(3) })),
      path('M552 80 L562 70 L560 84 L574 72 M548 100 Q538 88 550 76', 'none', 0, 'ti-spark ti-spark-l', { stroke: '#d4ff3f', 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
      path('M764 82 L754 70 L758 86 L744 74 M768 102 Q780 90 768 78', 'none', 0, 'ti-spark ti-spark-r', { stroke: '#d4ff3f', 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),

      /* Cabinet shell + bezel + knobs */
      path('M482 192 Q658 176 842 192 L858 206 L858 430 L472 430 L472 206 Z', '#3f3d56', 5),
      svgEl('rect', { x: 486, y: 204, width: 356, height: 214, rx: 20, fill: '#232136', ...ink(4) }),
      svgEl('circle', { cx: 830, cy: 254, r: 16, fill: '#f59e0b', ...ink(3.5) }),
      svgEl('line', { x1: 830, y1: 254, x2: 838, y2: 243, ...ink(3.5) }),
      svgEl('circle', { cx: 830, cy: 300, r: 12, fill: '#94a3b8', ...ink(3) }),
      ...[334, 344, 354].map((y) => svgEl('line', { x1: 816, y1: y, x2: 844, y2: y, ...ink(3) })),
      /* IR sensor window (target of the remote pulse) + standby LED with flash ring */
      svgEl('rect', { class: 'ti-ir-sensor', x: 508, y: 419, width: 22, height: 8, rx: 3, fill: '#7f1d1d', ...ink(2) }),
      svgEl('circle', { class: 'ti-led-ring', cx: 830, cy: 394, r: 12, fill: 'none', stroke: '#d4ff3f', 'stroke-width': 3 }),
      svgEl('circle', { class: 'ti-standby-led', cx: 830, cy: 394, r: 6.5, fill: '#ef4444', ...ink(2) }),
      svgEl('circle', { class: 'ti-standby-led-on', cx: 830, cy: 394, r: 6.5, fill: '#d4ff3f', ...ink(2) }),

      /* --- CRT screen interior --- */
      svgEl('g', { 'clip-path': 'url(#ti-crt-clip)' },
        svgEl('rect', { x: 498, y: 204, width: 320, height: 222, fill: '#0b0e17' }),
        path('M528 228 Q610 218 670 232 Q590 250 530 302 Z', '#334155', 0, null, { opacity: '0.24' }),
        txt({ class: 'ti-no-signal', x: 657, y: 322, fill: '#64748b', 'font-size': 20, 'font-weight': 700, 'letter-spacing': '0.12em' }, t.noSig),

        /* Static snow: two jittering speck layers + rolling band + SMPTE ghosts */
        g('ti-static-layer',
          svgEl('rect', { x: 498, y: 204, width: 320, height: 222, fill: '#1e293b' }),
          g('ti-smpte-ghost', ...smpte),
          g('ti-static-specks-a', ...makeStaticSpecks(1337, 70, ['#f8fafc', '#94a3b8', '#e2e8f0'])),
          g('ti-static-specks-b', ...makeStaticSpecks(4242, 56, ['#38bdf8', '#cbd5e1', '#d4ff3f'])),
          svgEl('rect', { class: 'ti-scan-bar', x: 498, y: 204, width: 320, height: 34, fill: '#05060c', opacity: '0.5' })
        ),

        /* Gathering signal: tuning needle + 5 climbing bars */
        g('ti-signal-ui',
          svgEl('rect', { x: 498, y: 204, width: 320, height: 222, fill: '#111524' }),
          txt({ x: 657, y: 254, fill: '#facc15', 'font-size': 20, 'font-weight': 800, 'letter-spacing': '0.09em' }, t.tuning),
          ...bars,
          svgEl('rect', { x: 552, y: 362, width: 212, height: 8, rx: 4, fill: '#334155' }),
          ...[0, 1, 2, 3, 4, 5, 6].map((i) => svgEl('line', { x1: 560 + i * 32, y1: 376, x2: 560 + i * 32, y2: 384, stroke: '#64748b', 'stroke-width': 2 })),
          svgEl('rect', { class: 'ti-tune-needle', x: 556, y: 354, width: 8, height: 24, rx: 3, fill: '#f04e23', ...ink(2) })
        ),

        /* Locked TV SLOP card over feathered phosphor glow + glass shimmer */
        g('ti-locked-ui',
          svgEl('rect', { x: 498, y: 204, width: 320, height: 222, fill: '#15121d' }),
          svgEl('ellipse', { class: 'ti-lock-glow', cx: 657, cy: 306, rx: 170, ry: 110, fill: 'url(#ti-screen-glow)' }),
          txt({ x: 660, y: 300, fill: INK, 'font-size': 50, 'font-weight': 900, 'letter-spacing': '0.03em' }, 'TV SLOP'),
          txt({ class: 'ti-lock-title', x: 657, y: 296, fill: '#d4ff3f', 'font-size': 50, 'font-weight': 900, 'letter-spacing': '0.03em' }, 'TV SLOP'),
          txt({ x: 657, y: 334, fill: '#f6f1e7', 'font-size': 16, 'font-weight': 700, 'letter-spacing': '0.14em' }, t.locked),
          g('ti-shimmer', svgEl('rect', { x: 572, y: 200, width: 60, height: 230, fill: 'url(#ti-shimmer-grad)', transform: 'skewX(-18)' }))
        ),

        /* Phosphor snap-on beam (horizontal line that opens vertically) */
        svgEl('rect', { class: 'ti-crt-beam', x: 500, y: 309, width: 316, height: 8, rx: 4, fill: '#ecfccb' })
      ),
      /* Curved glass highlight */
      path('M520 226 Q600 214 660 222', 'none', 0, null, { stroke: '#ffffff', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: '0.18' })
    )
  );
}

/* --- Foreground: over-the-shoulder couch + bored doodle hero (parallax layer) --- */
function buildForeground(t) {
  const irArcs = [0.18, 0.42, 0.66, 0.9].map((f, i) => {
    const cx = Math.round(344 + 175 * f);
    const cy = Math.round(470 - 47 * f);
    const r = 10 + i * 4;
    return svgEl('g', { transform: `translate(${cx} ${cy}) rotate(-15)` },
      path(`M${-r * 0.4} ${-r} Q${r * 0.7} 0 ${-r * 0.4} ${r}`, 'none', 0, `ti-ir ti-ir-${i + 1}`,
        { stroke: ['#d4ff3f', '#38bdf8', '#facc15', '#d4ff3f'][i], 'stroke-width': 5, 'stroke-linecap': 'round' }));
  });

  return g('ti-fg',
    /* Couch back + seat + pillow (behind hero) */
    path('M-40 468 Q120 426 294 468 Q324 510 318 728 L-40 728 Z', '#5b3b49', 6),
    path('M-20 510 Q138 486 286 520 Q306 580 282 728 L-20 728 Z', '#7c4d60', 5),
    path('M40 486 Q120 470 200 480', 'none', 0, null, { stroke: '#8d5f73', 'stroke-width': 5, 'stroke-linecap': 'round' }),
    path('M20 534 Q76 516 110 560 Q92 612 34 604 Q8 572 20 534 Z', '#d97706', 4, 'ti-pillow'),

    g('ti-character',
      g('ti-breath',
        /* Hoodie torso */
        path('M84 584 Q158 518 242 568 Q272 628 248 726 L56 726 Q48 648 84 584 Z', '#38bdf8', 5.5),
        path('M140 562 Q178 588 214 560', 'none', 4, null, { stroke: '#0c4a6e' }),
        path('M150 600 L150 650 M176 604 L176 648', 'none', 3, null, { stroke: '#0c4a6e', opacity: '0.7' }),

        /* Left arm: shoulder -> elbow -> hand under chin (one connected sleeve) */
        g('ti-left-arm',
          path('M86 588 Q72 626 94 648 Q118 660 136 636 L148 584 Q122 566 86 588 Z', '#0ea5e9', 4.5),
          path('M124 578 Q140 544 160 534 Q174 542 168 558 Q156 576 144 590 Z', '#0ea5e9', 4.5),
          svgEl('circle', { cx: 168, cy: 532, r: 12.5, fill: SKIN, ...ink(4) }),
          g('ti-finger', svgEl('ellipse', { cx: 178, cy: 522, rx: 4.5, ry: 7, fill: SKIN, ...ink(2.6) }))
        ),

        /* Head */
        g('ti-head',
          svgEl('circle', { cx: 196, cy: 486, r: 58, fill: SKIN, ...ink(5.5) }),
          svgEl('circle', { class: 'ti-face-tint', cx: 196, cy: 486, r: 55, fill: '#bef264' }),
          path('M240 448 Q262 480 244 526', 'none', 0, 'ti-rim', { stroke: '#d4ff3f', 'stroke-width': 5, 'stroke-linecap': 'round' }),
          g('ti-hair',
            path('M142 478 Q136 424 188 414 Q216 402 236 426 Q258 416 260 456 Q238 446 218 446 Q188 438 164 466 Z', '#1e1b29', 4.5),
            path('M196 416 Q204 392 222 398 Q210 404 208 418', '#1e1b29', 3.5)
          ),
          svgEl('circle', { cx: 140, cy: 492, r: 12, fill: SKIN, ...ink(4) }),
          svgEl('ellipse', { cx: 214, cy: 508, rx: 10, ry: 5, fill: '#fb7185', opacity: '0.42' }),
          g('ti-blink',
            g('ti-eyes-bored',
              svgEl('circle', { cx: 188, cy: 484, r: 8, fill: '#f8fafc', ...ink(3) }),
              svgEl('circle', { cx: 191, cy: 486, r: 3.5, fill: INK }),
              svgEl('path', { d: 'M177 480 L199 480 L199 472 L177 472 Z', fill: SKIN }),
              svgEl('line', { x1: 178, y1: 480, x2: 198, y2: 480, ...ink(3.5) }),
              svgEl('circle', { cx: 228, cy: 482, r: 8, fill: '#f8fafc', ...ink(3) }),
              svgEl('circle', { cx: 231, cy: 484, r: 3.5, fill: INK }),
              svgEl('path', { d: 'M217 478 L239 478 L239 470 L217 470 Z', fill: SKIN }),
              svgEl('line', { x1: 218, y1: 478, x2: 238, y2: 478, ...ink(3.5) }),
              path('M198 520 Q210 514 224 518', 'none', 3.5)
            )
          ),
          g('ti-eyes-awake',
            svgEl('circle', { cx: 188, cy: 482, r: 10, fill: '#f8fafc', ...ink(3.5) }),
            svgEl('circle', { cx: 192, cy: 481, r: 4.8, fill: INK }),
            svgEl('circle', { cx: 194, cy: 479, r: 1.8, fill: '#ffffff' }),
            svgEl('circle', { cx: 228, cy: 480, r: 10, fill: '#f8fafc', ...ink(3.5) }),
            svgEl('circle', { cx: 232, cy: 479, r: 4.8, fill: INK }),
            svgEl('circle', { cx: 234, cy: 477, r: 1.8, fill: '#ffffff' }),
            path('M180 466 Q188 460 196 464 M220 462 Q228 456 238 461', 'none', 3),
            path('M194 510 Q212 534 234 508 Z', '#7f1d1d', 3.5),
            path('M199 513 Q212 518 229 512', 'none', 0, null, { stroke: '#fff7ed', 'stroke-width': 3.5, 'stroke-linecap': 'round' })
          ),
          path('M258 446 Q280 430 266 416 Q254 404 276 394 Q290 386 280 370', 'none', 0, 'ti-sigh',
            { stroke: '#fde68a', 'stroke-width': 3.5, 'stroke-linecap': 'round', pathLength: 1 })
        ),

        /* Right arm: shoulder -> wrist -> hand gripping the chunky retro remote */
        g('ti-remote-arm',
          path('M222 598 Q232 586 244 592 L318 528 L340 554 L246 636 Q226 630 222 598 Z', '#38bdf8', 4.5),
          path('M314 532 L338 556', 'none', 3, null, { stroke: '#0c4a6e' }),
          svgEl('g', { transform: 'translate(322 470) rotate(28)' },
            svgEl('rect', { x: 0, y: 0, width: 34, height: 70, rx: 9, fill: '#1f2937', ...ink(4) }),
            svgEl('rect', { x: 11, y: -4, width: 12, height: 6, rx: 2, fill: '#7f1d1d', ...ink(2) }),
            g('ti-power-btn', svgEl('circle', { cx: 17, cy: 15, r: 6.5, fill: '#ef4444', ...ink(2) })),
            svgEl('rect', { x: 9, y: 28, width: 6, height: 6, rx: 1.5, fill: '#cbd5e1' }),
            svgEl('rect', { x: 19, y: 28, width: 6, height: 6, rx: 1.5, fill: '#cbd5e1' }),
            svgEl('rect', { x: 9, y: 38, width: 6, height: 6, rx: 1.5, fill: '#facc15' }),
            svgEl('rect', { x: 19, y: 38, width: 6, height: 6, rx: 1.5, fill: '#38bdf8' })
          ),
          svgEl('circle', { cx: 324, cy: 534, r: 16, fill: SKIN, ...ink(4) }),
          g('ti-thumb', svgEl('ellipse', { cx: 334, cy: 506, rx: 6, ry: 11, fill: SKIN, ...ink(3), transform: 'rotate(28 334 506)' }))
        )
      )
    ),

    /* Couch front arm overlaps the hero for depth */
    path('M-40 646 Q50 612 116 648 Q132 690 126 728 L-40 728 Z', '#4a2f3c', 5),
    svgEl('ellipse', { class: 'ti-fg-flood', cx: 200, cy: 560, rx: 260, ry: 200, fill: 'url(#ti-flood-glow)' }),

    /* Excitement pop lines (Beat 4) */
    path('M124 432 L102 416 M148 404 L138 380 M188 394 L190 368', 'none', 0, 'ti-excite', { stroke: '#facc15', 'stroke-width': 5, 'stroke-linecap': 'round' }),

    /* IR pulse: dashed beam + arcs racing to the sensor */
    g('ti-ir-waves',
      path('M344 470 L519 423', 'none', 0, 'ti-ir-beam', { stroke: '#fca5a5', 'stroke-width': 2.5, 'stroke-dasharray': '0.04 0.03', pathLength: 1 }),
      ...irArcs
    ),

    /* Comic CLICK starburst (padded for EN + ES) */
    svgEl('g', { transform: 'translate(404 398)' },
      g('ti-click-burst',
        svgEl('polygon', { points: burstPoints(12, 66, 48, 50, 34), fill: '#facc15', ...ink(3.5) }),
        svgEl('text', {
          x: 0, y: 5.5, 'text-anchor': 'middle', fill: INK,
          'font-family': 'system-ui, -apple-system, sans-serif', 'font-size': 15, 'font-weight': 900, 'letter-spacing': '0.02em'
        }, t.click)
      )
    )
  );
}

function buildPerspectiveIntroSvg(lang) {
  const isEs = lang === 'es';
  const t = {
    click: isEs ? '*CLIC*' : '*CLICK*',
    noSig: isEs ? 'SIN SEÑAL' : 'NO SIGNAL',
    tuning: isEs ? 'SINTONIZANDO…' : 'TUNING…',
    locked: isEs ? 'CH 01 · SEÑAL LISTA' : 'CH 01 · LOCKED'
  };
  return svgEl('svg', {
    viewBox: '0 0 1280 720',
    preserveAspectRatio: 'xMidYMid slice',
    class: 'tv-intro-svg',
    role: 'img',
    'aria-label': isEs ? 'Introducción animada de TV Slop' : 'TV Slop animated intro'
  },
    buildDefs(),
    /* Midground layer: camera pushes straight into the CRT (657, 312) */
    g('ti-camera',
      buildRoom(),
      svgEl('rect', { class: 'ti-room-cool', x: 0, y: 0, width: 1280, height: 720, fill: '#0b1a2e' }),
      svgEl('ellipse', { class: 'ti-room-screen-flood', cx: 656, cy: 330, rx: 560, ry: 360, fill: 'url(#ti-flood-glow)' }),
      buildTv(t)
    ),
    /* Foreground layer: slides outward/down faster for parallax */
    buildForeground(t),
    svgEl('rect', { x: 0, y: 0, width: 1280, height: 720, fill: 'url(#ti-vignette)', 'pointer-events': 'none' }),
    svgEl('rect', { class: 'ti-lock-flash', x: 0, y: 0, width: 1280, height: 720, fill: '#ecfccb', 'pointer-events': 'none' })
  );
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

  const hasRoomParam = (() => {
    try {
      return new URLSearchParams(window.location.search).has('room');
    } catch { return false; }
  })();
  let seen = false;
  try {
    seen = sessionStorage.getItem('tvSlop.introSeen') === '1';
  } catch {}
  const playFull = Boolean(forceFull || (!hasRoomParam && !seen));

  try {
    sessionStorage.setItem('tvSlop.introSeen', '1');
  } catch {}

  const existing = document.getElementById('tv-boot-overlay');
  if (existing) existing.remove();

  if (!playFull) {
    // Fast 880ms signal-lock wipe for repeat loads / direct ?room= links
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

  // Full 5.8s skippable 4-beat perspective comic-doodle intro
  const skipBtn = el('button', {
    type: 'button',
    id: 'tv-intro-skip-btn',
    class: 'tv-intro-skip-btn',
    text: tr('skipIntro', 'Skip Intro ›', 'Saltar intro ›')
  });

  const overlay = el('div', {
    id: 'tv-boot-overlay',
    class: 'tv-boot-overlay tv-comic-intro-overlay',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': tr('appTitle', 'TV Slop', 'TV Slop')
  },
    el('div', { class: 'tv-comic-intro-stage' },
      buildPerspectiveIntroSvg(asStr(lang, 'en'))
    ),
    skipBtn
  );

  const timers = [];
  let finished = false;
  const onKey = (ev) => {
    if (ev.key === 'Escape' || ev.key === ' ' || ev.key === 'Enter') {
      ev.preventDefault();
      finish();
    }
  };
  const finish = () => {
    if (finished) return;
    finished = true;
    timers.forEach((id) => clearTimeout(id));
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    if (activeIntroCleanup === finish) activeIntroCleanup = null;
    safeDone();
  };

  skipBtn.addEventListener('click', finish);
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
  activeIntroCleanup = finish;

  /* Mirrors the CSS master clock (see game-themes.css v8.8.0 intro section) */
  timers.push(window.setTimeout(() => playSfx('remote_click'), SFX_CLICK_MS));
  timers.push(window.setTimeout(() => playSfx('tv_power_on'), SFX_POWER_MS));
  timers.push(window.setTimeout(() => playSfx('tv_static_tune'), SFX_TUNE_MS));
  timers.push(window.setTimeout(() => playSfx('tv_signal_lock'), SFX_LOCK_MS));
  timers.push(window.setTimeout(finish, INTRO_MS));
  return true;
}
