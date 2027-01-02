/* Party Pack Bend — Maratón Winding Perspective Board Map & Advance Overlay (DOM/SVG APIs only) */
import { el, svgEl, asArr, asNum, asStr, replaceChildrenSafe } from './dom.js';
import { iconLabel, iconSvg } from './icons.js';

const MAP_W = 960;
const MAP_H = 540;
const VANISH_X = 480;
const INK = '#181330';
const CREAM = '#fff8d6';
const GOLD = '#fde047';
const FIESTA_PALETTE = ['#f97316', '#f59e0b', '#0ea5e9', '#10b981', '#ec4899', '#a855f7'];
const OVERLAY_ID = 'maraton-map-overlay';

let activeCleanup = null;

function mapTr(t, lang, key, en, es, vars) {
  const res = typeof t === 'function' ? t(key, vars) : key;
  if (res && res !== key) return res;
  let out = lang === 'es' ? (es || en) : en;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.replaceAll(`{${k}}`, String(v));
    }
  }
  return out;
}

function persp(u) {
  const c = Math.max(0, Math.min(1, u));
  return 1.0 - 0.56 * Math.pow(c, 0.85);
}

function rawCurvePoint(u) {
  const c = Math.max(0, Math.min(1, u));
  const scale = persp(c);
  const yBottom = 472;
  const yTop = 104;
  const y = yBottom - (yBottom - yTop) * Math.pow(c, 0.72);
  // 4.5 half-waves: starts bottom-left (-cos(0) = -1), ends top-center (-cos(4.5*pi) = 0)
  const amp = 382 * scale;
  const x = VANISH_X + (-Math.cos(c * Math.PI * 4.5)) * amp;
  return { x, y, scale, u: c };
}

const CURVE_LUT_N = 512;
const CURVE_CUM_W = new Array(CURVE_LUT_N + 1);
CURVE_CUM_W[0] = 0;
for (let i = 1; i <= CURVE_LUT_N; i++) {
  const a = rawCurvePoint((i - 1) / CURVE_LUT_N);
  const b = rawCurvePoint(i / CURVE_LUT_N);
  const ds = Math.hypot(b.x - a.x, b.y - a.y);
  // Weight by inverse local scale so foreground tiles space wider and horizon tiles tighten proportionally
  CURVE_CUM_W[i] = CURVE_CUM_W[i - 1] + ds / ((a.scale + b.scale) * 0.5);
}
const CURVE_TOTAL_W = CURVE_CUM_W[CURVE_LUT_N];

function sampleCurveU(frac) {
  const f = Math.max(0, Math.min(1, frac));
  if (f === 0) return 0;
  if (f === 1) return 1;
  const target = f * CURVE_TOTAL_W;
  let lo = 0;
  let hi = CURVE_LUT_N;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (CURVE_CUM_W[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  const idx = Math.max(1, lo);
  const w0 = CURVE_CUM_W[idx - 1];
  const w1 = CURVE_CUM_W[idx];
  const t = w1 > w0 ? (target - w0) / (w1 - w0) : 0;
  return ((idx - 1) + t) / CURVE_LUT_N;
}

function computeCurvePoint(frac, safeGoal) {
  const u = sampleCurveU(frac);
  const pt = rawCurvePoint(u);
  // Smooth tapering circle radii with zero hairpin overlap even at full 42 km
  const densityFactor = safeGoal > 30 ? 0.68 : safeGoal > 16 ? 0.84 : 1.04;
  const r = Math.max(6.8, 22 * pt.scale * densityFactor);
  return { x: pt.x, y: pt.y, scale: pt.scale, r, u };
}

function computeFanOffset(index, total, scale) {
  if (total <= 1) return { dx: 0, dy: 0 };
  const spacing = Math.max(13, 23 * scale);
  const dx = (index - (total - 1) / 2) * spacing;
  const dy = (index % 2 === 0 ? -1 : 1) * Math.max(2, 4 * scale);
  return { dx, dy };
}

function makeStar4(cx, cy, r, fill, opacity = 0.85) {
  const ir = r * 0.28;
  const pts = [
    [cx, cy - r], [cx + ir, cy - ir], [cx + r, cy], [cx + ir, cy + ir],
    [cx, cy + r], [cx - ir, cy + ir], [cx - r, cy], [cx - ir, cy - ir]
  ].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return svgEl('polygon', { points: pts, fill, opacity });
}

function makeSaguaro(x, y, s, fill = '#0b3d30', hi = '#1f7a5c') {
  return svgEl('g', { transform: `translate(${x} ${y}) scale(${s.toFixed(2)})` },
    svgEl('ellipse', { cx: 0, cy: 2, rx: 14, ry: 4.5, fill: 'rgba(6, 20, 16, 0.42)' }),
    svgEl('path', { d: 'M-18,-22 V-10 Q-18,-4 -12,-4 H-6 V-11 H-11 Q-12,-11 -12,-13 V-22 Q-12,-26 -15,-26 Q-18,-26 -18,-22 Z', fill, stroke: INK, 'stroke-width': 1.4 }),
    svgEl('path', { d: 'M18,-28 V-14 Q18,-8 12,-8 H6 V-15 H11 Q12,-15 12,-17 V-28 Q12,-32 15,-32 Q18,-32 18,-28 Z', fill, stroke: INK, 'stroke-width': 1.4 }),
    svgEl('rect', { x: -6.5, y: -48, width: 13, height: 50, rx: 6.5, fill, stroke: INK, 'stroke-width': 1.6 }),
    svgEl('line', { x1: -2.5, y1: -42, x2: -2.5, y2: -3, stroke: hi, 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.75 }),
    svgEl('line', { x1: 2.2, y1: -40, x2: 2.2, y2: -6, stroke: '#06261d', 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: 0.5 }),
    svgEl('circle', { cx: 0, cy: -47, r: 2.4, fill: '#f97316' })
  );
}

function makeAgave(x, y, s, fill = '#135e4f', hi = '#34d399') {
  const blades = [-62, -40, -19, 0, 20, 41, 63];
  return svgEl('g', { transform: `translate(${x} ${y}) scale(${s.toFixed(2)})` },
    svgEl('ellipse', { cx: 0, cy: 1.5, rx: 16, ry: 4.5, fill: 'rgba(6, 20, 16, 0.38)' }),
    ...blades.map((ang, i) => {
      const len = i === 3 ? 28 : (Math.abs(ang) < 25 ? 24 : 19);
      return svgEl('path', {
        d: `M-4,0 Q-2,${(-len * 0.55).toFixed(1)} 0,${-len} Q3,${(-len * 0.5).toFixed(1)} 4,0 Z`,
        transform: `rotate(${ang})`,
        fill: i % 2 === 0 ? fill : '#0d473c',
        stroke: INK,
        'stroke-width': 1.1
      });
    }),
    svgEl('path', { d: 'M-1,-1 L0,-25 L1.5,-1 Z', fill: hi, opacity: 0.45 })
  );
}

function makeMarigoldCluster(x, y, s) {
  const blooms = [[-9, -2, 4.6, '#f97316'], [-1, -5, 5.4, '#f59e0b'], [8, -1, 4.2, '#fb923c'], [3, 3, 3.8, '#fde047']];
  return svgEl('g', { transform: `translate(${x} ${y}) scale(${s.toFixed(2)})` },
    svgEl('ellipse', { cx: 0, cy: 4, rx: 14, ry: 4.5, fill: '#0b4a36' }),
    ...blooms.map(([bx, by, br, col]) => svgEl('circle', { cx: bx, cy: by, r: br, fill: col, stroke: '#7c2d12', 'stroke-width': 0.9 })),
    ...blooms.map(([bx, by, br]) => svgEl('circle', { cx: bx - br * 0.25, cy: by - br * 0.25, r: br * 0.35, fill: '#fef08a', opacity: 0.75 }))
  );
}

function buildBackdropNodes(uid, safeGoal, lang) {
  void safeGoal;
  void lang;
  const defs = svgEl('defs', {},
    svgEl('linearGradient', { id: `${uid}-sky`, x1: '0', y1: '0', x2: '0', y2: '1' },
      svgEl('stop', { offset: '0%', 'stop-color': '#12082b' }),
      svgEl('stop', { offset: '22%', 'stop-color': '#2b1354' }),
      svgEl('stop', { offset: '36%', 'stop-color': '#6e244c' }),
      svgEl('stop', { offset: '46%', 'stop-color': '#c95d32' }),
      svgEl('stop', { offset: '55%', 'stop-color': '#f59e0b' }),
      svgEl('stop', { offset: '62%', 'stop-color': '#0b4f3f' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#05241c' })
    ),
    svgEl('radialGradient', { id: `${uid}-glow`, cx: '50%', cy: '23%', r: '46%' },
      svgEl('stop', { offset: '0%', 'stop-color': '#fef08a', 'stop-opacity': '0.58' }),
      svgEl('stop', { offset: '34%', 'stop-color': '#f97316', 'stop-opacity': '0.28' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#12082b', 'stop-opacity': '0' })
    ),
    svgEl('linearGradient', { id: `${uid}-hill-far`, x1: '0', y1: '0', x2: '0', y2: '1' },
      svgEl('stop', { offset: '0%', 'stop-color': '#185e53' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#0b3c34' })
    ),
    svgEl('linearGradient', { id: `${uid}-hill-mid`, x1: '0', y1: '0', x2: '0', y2: '1' },
      svgEl('stop', { offset: '0%', 'stop-color': '#0f513f' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#072e24' })
    ),
    svgEl('linearGradient', { id: `${uid}-hill-near`, x1: '0', y1: '0', x2: '0', y2: '1' },
      svgEl('stop', { offset: '0%', 'stop-color': '#0a4635' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#041f18' })
    ),
    svgEl('linearGradient', { id: `${uid}-gold`, x1: '0', y1: '0', x2: '0', y2: '1' },
      svgEl('stop', { offset: '0%', 'stop-color': '#fef08a' }),
      svgEl('stop', { offset: '55%', 'stop-color': '#f59e0b' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#b45309' })
    ),
    svgEl('linearGradient', { id: `${uid}-pyramid`, x1: '0', y1: '0', x2: '1', y2: '0' },
      svgEl('stop', { offset: '0%', 'stop-color': '#2b204d' }),
      svgEl('stop', { offset: '58%', 'stop-color': '#42275a' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#6e374e' })
    ),
    svgEl('linearGradient', { id: `${uid}-pueblo`, x1: '0', y1: '0', x2: '0', y2: '1' },
      svgEl('stop', { offset: '0%', 'stop-color': '#4a264a' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#221536' })
    )
  );

  // Perspective sunbeams radiating gently from vanishing horizon
  const rays = [];
  for (let i = 0; i < 12; i++) {
    const angle = (-Math.PI * 0.94) + (i / 11) * (Math.PI * 0.88);
    const x1 = VANISH_X + Math.cos(angle - 0.045) * 680;
    const y1 = 112 + Math.sin(angle - 0.045) * 440;
    const x2 = VANISH_X + Math.cos(angle + 0.045) * 680;
    const y2 = 112 + Math.sin(angle + 0.045) * 440;
    rays.push(svgEl('polygon', {
      points: `${VANISH_X},112 ${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`,
      fill: '#fde047',
      opacity: i % 2 === 0 ? '0.075' : '0.035'
    }));
  }

  // Crescent moon, twilight stars & warm cloud ribbons
  const skyDetails = svgEl('g', { class: 'maraton-map-sky-details' },
    // Crescent moon upper-left
    svgEl('circle', { cx: 146, cy: 62, r: 21, fill: 'rgba(253, 224, 71, 0.16)' }),
    svgEl('path', { d: 'M152,44 A19,19 0 1,0 162,74 A15,15 0 1,1 152,44 Z', fill: '#fef08a', stroke: '#fde047', 'stroke-width': 0.6 }),
    // Stars
    makeStar4(64, 48, 4.5, '#fef9c3', 0.82),
    makeStar4(236, 36, 5.2, '#fde047', 0.78),
    makeStar4(334, 58, 3.8, '#fff8d6', 0.72),
    makeStar4(408, 28, 4.2, '#fef08a', 0.75),
    makeStar4(564, 30, 4.6, '#fff8d6', 0.78),
    makeStar4(640, 56, 3.6, '#fde047', 0.68),
    makeStar4(734, 38, 5.0, '#fef9c3', 0.82),
    makeStar4(860, 50, 4.0, '#fde047', 0.72),
    svgEl('circle', { cx: 194, cy: 84, r: 1.6, fill: '#fff8d6', opacity: 0.75 }),
    svgEl('circle', { cx: 296, cy: 32, r: 1.4, fill: '#fef08a', opacity: 0.68 }),
    svgEl('circle', { cx: 688, cy: 76, r: 1.7, fill: '#fff8d6', opacity: 0.72 }),
    svgEl('circle', { cx: 794, cy: 66, r: 1.4, fill: '#fef08a', opacity: 0.72 }),
    // Warm sunset-lit cloud ribbons
    svgEl('path', { d: 'M186,106 Q230,90 282,99 Q314,88 352,104 Z', fill: '#a23b55', opacity: 0.48 }),
    svgEl('path', { d: 'M598,98 Q640,82 694,94 Q728,84 762,101 Z', fill: '#a23b55', opacity: 0.46 }),
    svgEl('path', { d: 'M336,120 Q382,109 428,120 Z', fill: '#f97316', opacity: 0.25 }),
    svgEl('path', { d: 'M532,120 Q578,108 628,120 Z', fill: '#f97316', opacity: 0.25 })
  );

  // Far volcanic peaks & sierra ridge (Popocatépetl / Iztaccíhuatl inspired)
  const sierraPeaks = svgEl('g', { opacity: '0.94' },
    // Left volcano cone
    svgEl('polygon', { points: '170,170 284,84 398,170', fill: '#2a194a' }),
    svgEl('polygon', { points: '284,84 398,170 318,170', fill: '#4f2854', opacity: 0.72 }),
    svgEl('polygon', { points: '264,100 284,84 307,101 294,109 286,101 275,110', fill: '#ffe8d6', opacity: 0.72 }),
    // Right sleeping sierra ridge
    svgEl('polygon', { points: '542,172 628,112 686,98 748,126 822,172', fill: '#261745' }),
    svgEl('polygon', { points: '686,98 748,126 704,132 678,118', fill: '#f59e0b', opacity: 0.22 }),
    svgEl('polygon', { points: '668,106 686,98 706,108 692,116', fill: '#ffe8d6', opacity: 0.52 })
  );

  // Left mid-ground: authentic 4-tier stepped Mesoamerican pyramid with grand staircase
  const pyramidLeft = svgEl('g', { transform: 'translate(22 104)' },
    // Base tier 1 to top tier 4
    svgEl('polygon', { points: '0,68 14,50 166,50 180,68', fill: `url(#${uid}-pyramid)`, stroke: INK, 'stroke-width': 1.8 }),
    svgEl('polygon', { points: '18,50 31,34 149,34 162,50', fill: `url(#${uid}-pyramid)`, stroke: INK, 'stroke-width': 1.7 }),
    svgEl('polygon', { points: '36,34 48,20 132,20 144,34', fill: `url(#${uid}-pyramid)`, stroke: INK, 'stroke-width': 1.6 }),
    svgEl('polygon', { points: '54,20 63,9 117,9 126,20', fill: `url(#${uid}-pyramid)`, stroke: INK, 'stroke-width': 1.5 }),
    // Sunlit bevel caps on each tier
    svgEl('line', { x1: 14, y1: 50, x2: 166, y2: 50, stroke: '#f59e0b', 'stroke-width': 1.4, opacity: 0.6 }),
    svgEl('line', { x1: 31, y1: 34, x2: 149, y2: 34, stroke: '#f59e0b', 'stroke-width': 1.3, opacity: 0.6 }),
    svgEl('line', { x1: 48, y1: 20, x2: 132, y2: 20, stroke: '#f59e0b', 'stroke-width': 1.2, opacity: 0.6 }),
    // Grand central staircase + balustrades
    svgEl('polygon', { points: '68,68 80,10 100,10 112,68', fill: '#5b3656', stroke: INK, 'stroke-width': 1.6 }),
    svgEl('line', { x1: 73, y1: 68, x2: 83, y2: 10, stroke: '#fde68a', 'stroke-width': 1.6, opacity: 0.5 }),
    svgEl('line', { x1: 107, y1: 68, x2: 97, y2: 10, stroke: '#fde68a', 'stroke-width': 1.6, opacity: 0.5 }),
    ...[20, 30, 40, 50, 59].map((sy, idx) => svgEl('line', {
      x1: (80 - idx * 2.1).toFixed(1), y1: sy, x2: (100 + idx * 2.1).toFixed(1), y2: sy,
      stroke: INK, 'stroke-width': 1.2, opacity: 0.7
    })),
    // Crown temple & warm doorway glow
    svgEl('rect', { x: 74, y: -3, width: 32, height: 13, rx: 1.5, fill: '#352252', stroke: INK, 'stroke-width': 1.6 }),
    svgEl('rect', { x: 71, y: -6, width: 38, height: 4, rx: 1, fill: '#6e374e', stroke: INK, 'stroke-width': 1.4 }),
    svgEl('rect', { x: 86, y: 2, width: 8, height: 8, fill: '#fbbf24', opacity: 0.9 })
  );

  // Right mid-ground: Mexican hilltop pueblo with domed church & glowing windows
  const puebloRight = svgEl('g', { transform: 'translate(736 96)' },
    // Bell tower + arched belfry
    svgEl('rect', { x: 64, y: 2, width: 22, height: 68, fill: `url(#${uid}-pueblo)`, stroke: INK, 'stroke-width': 1.6 }),
    svgEl('path', { d: 'M62,2 L75,-12 L88,2 Z', fill: '#9a3412', stroke: INK, 'stroke-width': 1.5 }),
    svgEl('line', { x1: 75, y1: -20, x2: 75, y2: -10, stroke: GOLD, 'stroke-width': 2 }),
    svgEl('line', { x1: 71, y1: -16, x2: 79, y2: -16, stroke: GOLD, 'stroke-width': 2 }),
    svgEl('rect', { x: 71, y: 12, width: 8, height: 12, rx: 4, fill: '#fde047', opacity: 0.8 }),
    // Colonial church dome
    svgEl('path', { d: 'M86,44 Q112,6 138,44 Z', fill: '#7c2d12', stroke: INK, 'stroke-width': 1.6 }),
    svgEl('circle', { cx: 112, cy: 19, r: 4.5, fill: '#f59e0b', stroke: INK, 'stroke-width': 1.2 }),
    svgEl('rect', { x: 84, y: 42, width: 56, height: 30, fill: `url(#${uid}-pueblo)`, stroke: INK, 'stroke-width': 1.6 }),
    // Flanking pueblo houses & terracotta roofs
    svgEl('rect', { x: 22, y: 48, width: 42, height: 24, fill: '#3f2144', stroke: INK, 'stroke-width': 1.4 }),
    svgEl('polygon', { points: '18,48 43,38 68,48', fill: '#9a3412', stroke: INK, 'stroke-width': 1.3 }),
    svgEl('rect', { x: 140, y: 46, width: 44, height: 26, fill: '#3f2144', stroke: INK, 'stroke-width': 1.4 }),
    svgEl('polygon', { points: '136,46 162,36 188,46', fill: '#b45309', stroke: INK, 'stroke-width': 1.3 }),
    svgEl('rect', { x: 184, y: 52, width: 26, height: 22, fill: '#311a38', stroke: INK, 'stroke-width': 1.3 }),
    // Warm golden lit windows
    ...[[31, 55], [48, 55], [96, 52], [111, 52], [126, 52], [150, 54], [168, 54], [193, 59]].map(([wx, wy]) =>
      svgEl('rect', { x: wx, y: wy, width: 5.5, height: 7.5, rx: 1, fill: '#fde047', opacity: 0.85 })
    )
  );

  // Layered rolling valley hills (3 depth planes + warm rim lights + contour lines)
  const hillsLayer = svgEl('g', { opacity: '0.96' },
    svgEl('path', { d: 'M0,174 Q165,134 345,164 T645,158 Q815,128 960,170 L960,540 L0,540 Z', fill: `url(#${uid}-hill-far)` }),
    svgEl('path', { d: 'M0,174 Q165,134 345,164 T645,158 Q815,128 960,170', fill: 'none', stroke: 'rgba(253, 224, 71, 0.34)', 'stroke-width': 2.2 }),
    svgEl('path', { d: 'M0,268 Q220,218 480,256 T960,242 L960,540 L0,540 Z', fill: `url(#${uid}-hill-mid)` }),
    svgEl('path', { d: 'M0,268 Q220,218 480,256 T960,242', fill: 'none', stroke: 'rgba(167, 243, 208, 0.14)', 'stroke-width': 1.8 }),
    svgEl('path', { d: 'M0,396 Q240,350 490,388 T960,364 L960,540 L0,540 Z', fill: `url(#${uid}-hill-near)` }),
    // Subtle topographic contour sweeps
    svgEl('path', { d: 'M14,322 Q180,296 320,318', fill: 'none', stroke: 'rgba(52, 211, 153, 0.1)', 'stroke-width': 1.6 }),
    svgEl('path', { d: 'M660,308 Q800,286 946,312', fill: 'none', stroke: 'rgba(52, 211, 153, 0.1)', 'stroke-width': 1.6 }),
    svgEl('path', { d: 'M620,456 Q780,432 952,452', fill: 'none', stroke: 'rgba(253, 224, 71, 0.1)', 'stroke-width': 1.8 })
  );

  // Roadside flora positioned cleanly outside the winding curve pockets
  const floraLayer = svgEl('g', { class: 'maraton-map-flora' },
    // Far small horizon silhouettes
    makeSaguaro(236, 178, 0.42, '#0b362b', '#1a6b54'),
    makeSaguaro(716, 182, 0.44, '#0b362b', '#1a6b54'),
    makeAgave(304, 198, 0.48),
    makeAgave(666, 202, 0.5),
    // Midground side pockets
    makeSaguaro(52, 252, 0.68),
    makeAgave(104, 266, 0.62),
    makeMarigoldCluster(78, 286, 0.72),
    makeSaguaro(908, 254, 0.72),
    makeAgave(862, 272, 0.66),
    makeMarigoldCluster(892, 294, 0.74),
    // Lower pocket accents flanking foreground bends
    makeSaguaro(44, 384, 0.88),
    makeAgave(82, 412, 0.78),
    makeSaguaro(918, 416, 0.94),
    makeAgave(874, 444, 0.86),
    makeMarigoldCluster(822, 466, 0.95),
    makeMarigoldCluster(902, 492, 1.08),
    makeMarigoldCluster(224, 514, 0.96),
    makeMarigoldCluster(620, 510, 0.88),
    makeAgave(310, 520, 0.9),
    makeAgave(720, 518, 0.95)
  );

  // Authentic perforated scalloped papel-picado bunting with corner festival poles
  const garlands = [];
  const makeGarland = (x0, y0, x1, y1, sag, count) => {
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2 + sag;
    garlands.push(svgEl('path', { d: `M${x0},${y0} Q${cx.toFixed(1)},${cy.toFixed(1)} ${x1},${y1}`, fill: 'none', stroke: '#fef3c7', 'stroke-width': 2.2, opacity: 0.86 }));
    for (let i = 0; i < count; i++) {
      const t0 = (i + 0.14) / count;
      const t1 = (i + 0.88) / count;
      const ptAt = (t) => [
        (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1,
        (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1
      ];
      const [lx, ly] = ptAt(t0);
      const [rx, ry] = ptAt(t1);
      const h = 25;
      const mx = (lx + rx) / 2;
      const my = (ly + ry) / 2;
      const col = FIESTA_PALETTE[i % FIESTA_PALETTE.length];
      garlands.push(svgEl('path', {
        d: `M${lx.toFixed(1)},${ly.toFixed(1)} L${rx.toFixed(1)},${ry.toFixed(1)} L${rx.toFixed(1)},${(ry + h - 4).toFixed(1)} Q${((mx + rx) / 2).toFixed(1)},${(my + h + 4).toFixed(1)} ${mx.toFixed(1)},${(my + h - 3).toFixed(1)} Q${((lx + mx) / 2).toFixed(1)},${(my + h + 4).toFixed(1)} ${lx.toFixed(1)},${(ly + h - 4).toFixed(1)} Z`,
        fill: col, stroke: INK, 'stroke-width': 1.3, 'stroke-linejoin': 'round'
      }));
      // Paper cut-out diamond inside each banner
      garlands.push(svgEl('polygon', {
        points: `${mx.toFixed(1)},${(my + 5).toFixed(1)} ${(mx + 4.5).toFixed(1)},${(my + 11).toFixed(1)} ${mx.toFixed(1)},${(my + 17).toFixed(1)} ${(mx - 4.5).toFixed(1)},${(my + 11).toFixed(1)}`,
        fill: 'rgba(20, 8, 43, 0.42)'
      }));
    }
  };
  makeGarland(14, 24, 318, 12, 34, 7);
  makeGarland(642, 12, 946, 24, 34, 7);
  const poles = svgEl('g', {},
    svgEl('rect', { x: 8, y: 12, width: 7, height: 180, rx: 2, fill: '#7c2d12', stroke: INK, 'stroke-width': 1.5 }),
    svgEl('circle', { cx: 11.5, cy: 11, r: 5, fill: GOLD, stroke: INK, 'stroke-width': 1.4 }),
    svgEl('rect', { x: 945, y: 12, width: 7, height: 180, rx: 2, fill: '#7c2d12', stroke: INK, 'stroke-width': 1.5 }),
    svgEl('circle', { cx: 948.5, cy: 11, r: 5, fill: GOLD, stroke: INK, 'stroke-width': 1.4 })
  );

  const sceneryGroup = svgEl('g', { class: 'maraton-map-scenery' },
    ...rays,
    skyDetails,
    sierraPeaks,
    pyramidLeft,
    puebloRight,
    hillsLayer,
    floraLayer,
    poles,
    ...garlands
  );

  return [
    defs,
    svgEl('rect', { x: 0, y: 0, width: MAP_W, height: MAP_H, rx: 20, fill: `url(#${uid}-sky)` }),
    svgEl('rect', { x: 0, y: 0, width: MAP_W, height: MAP_H, rx: 20, fill: `url(#${uid}-glow)` }),
    sceneryGroup
  ];
}

function buildFinishArchAndTrophy(goalPt, uid, safeGoal) {
  const { x, y } = goalPt;
  const checkers = [];
  const cols = 12;
  const cellW = 112 / cols;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < cols; col++) {
      checkers.push(svgEl('rect', {
        x: (x - 56 + col * cellW).toFixed(1),
        y: (y - 54 + row * 8.5).toFixed(1),
        width: (cellW + 0.35).toFixed(1),
        height: 8.5,
        fill: (row + col) % 2 === 0 ? '#fffaf0' : INK
      }));
    }
  }
  return svgEl('g', { class: 'maraton-map-finish-arch' },
    // Fluttering side pennants
    svgEl('polygon', { points: `${x - 62},${y - 56} ${x - 86},${y - 49} ${x - 62},${y - 42}`, fill: '#ec4899', stroke: INK, 'stroke-width': 1.5 }),
    svgEl('polygon', { points: `${x + 62},${y - 56} ${x + 86},${y - 49} ${x + 62},${y - 42}`, fill: '#0ea5e9', stroke: INK, 'stroke-width': 1.5 }),
    // Fluted terracotta-gold columns with bases & capitals
    svgEl('rect', { x: x - 64, y: y - 4, width: 18, height: 9, rx: 2, fill: '#b45309', stroke: INK, 'stroke-width': 1.8 }),
    svgEl('rect', { x: x - 61, y: y - 58, width: 12, height: 55, rx: 3, fill: '#f59e0b', stroke: INK, 'stroke-width': 2 }),
    svgEl('line', { x1: x - 57, y1: y - 54, x2: x - 57, y2: y - 6, stroke: '#fef08a', 'stroke-width': 1.5, opacity: 0.7 }),
    svgEl('rect', { x: x + 46, y: y - 4, width: 18, height: 9, rx: 2, fill: '#b45309', stroke: INK, 'stroke-width': 1.8 }),
    svgEl('rect', { x: x + 49, y: y - 58, width: 12, height: 55, rx: 3, fill: '#f59e0b', stroke: INK, 'stroke-width': 2 }),
    svgEl('line', { x1: x + 53, y1: y - 54, x2: x + 53, y2: y - 6, stroke: '#fef08a', 'stroke-width': 1.5, opacity: 0.7 }),
    // Talavera diamond accents on pillars
    svgEl('polygon', { points: `${x - 55},${y - 34} ${x - 51},${y - 29} ${x - 55},${y - 24} ${x - 59},${y - 29}`, fill: '#0284c7', stroke: '#fffaf0', 'stroke-width': 0.9 }),
    svgEl('polygon', { points: `${x + 55},${y - 34} ${x + 59},${y - 29} ${x + 55},${y - 24} ${x + 51},${y - 29}`, fill: '#0284c7', stroke: '#fffaf0', 'stroke-width': 0.9 }),
    // Top checkered banner
    svgEl('rect', { x: x - 62, y: y - 60, width: 124, height: 27, rx: 6, fill: '#1e133b', stroke: GOLD, 'stroke-width': 2 }),
    ...checkers,
    // Sculpted golden trophy cup centered above arch
    svgEl('g', { transform: `translate(${x} ${y - 77})` },
      svgEl('circle', { cx: 0, cy: 0, r: 24, fill: 'rgba(253, 224, 71, 0.28)' }),
      svgEl('path', { d: 'M-12,-12 H12 V-3 C12,5 6.5,10 0,10 C-6.5,10 -12,5 -12,-3 Z', fill: `url(#${uid}-gold)`, stroke: INK, 'stroke-width': 2.1, 'stroke-linejoin': 'round' }),
      svgEl('path', { d: 'M-12,-9 H-18 C-18,-2 -15,3 -10.5,4 M12,-9 H18 C18,-2 15,3 10.5,4', fill: 'none', stroke: '#facc15', 'stroke-width': 2.5, 'stroke-linecap': 'round' }),
      svgEl('rect', { x: -3.5, y: 9, width: 7, height: 6.5, fill: '#d97706', stroke: INK, 'stroke-width': 1.7 }),
      svgEl('rect', { x: -10, y: 15, width: 20, height: 5, rx: 2.2, fill: '#f59e0b', stroke: INK, 'stroke-width': 1.7 }),
      svgEl('path', { d: 'M-6.5,-7.5 Q-5.5,-1 -2,2.5', fill: 'none', stroke: '#fffbeb', 'stroke-width': 1.9, 'stroke-linecap': 'round', opacity: 0.92 })
    ),
    // Goal medallion label
    svgEl('rect', { x: x - 36, y: y - 36, width: 72, height: 18, rx: 9, fill: INK }),
    svgEl('text', {
      x,
      y: y - 23.5,
      fill: GOLD,
      'font-size': 10.5,
      'font-weight': 900,
      'text-anchor': 'middle',
      'font-family': 'Space Mono, monospace'
    }, `${safeGoal} km`)
  );
}

function buildPlayerTokenGroup(p, isActive, scale) {
  const col = asStr(p.color, '#22d3ee');
  const initial = asStr(p.name, '?').trim().charAt(0).toUpperCase() || '?';
  const r = Math.max(8.5, 16.5 * Math.max(0.54, scale));
  const items = [
    svgEl('ellipse', { cx: 0, cy: (r * 0.85).toFixed(1), rx: (r * 0.88).toFixed(1), ry: (r * 0.34).toFixed(1), fill: 'rgba(10, 6, 24, 0.45)' })
  ];
  if (isActive) {
    items.push(
      svgEl('circle', { cx: 0, cy: 0, r: (r + 5).toFixed(1), fill: 'none', stroke: GOLD, 'stroke-width': 3, opacity: 0.95 }),
      svgEl('polygon', {
        points: `${(-r * 0.42).toFixed(1)},${(-r - 11).toFixed(1)} 0,${(-r - 4).toFixed(1)} ${(r * 0.42).toFixed(1)},${(-r - 11).toFixed(1)} ${(r * 0.56).toFixed(1)},${(-r - 5).toFixed(1)} ${(-r * 0.56).toFixed(1)},${(-r - 5).toFixed(1)}`,
        fill: GOLD,
        stroke: INK,
        'stroke-width': 1.6,
        'stroke-linejoin': 'round'
      })
    );
  }
  const hex = col.replace('#', '');
  const rVal = hex.length === 6 ? parseInt(hex.slice(0, 2), 16) : 34;
  const gVal = hex.length === 6 ? parseInt(hex.slice(2, 4), 16) : 211;
  const bVal = hex.length === 6 ? parseInt(hex.slice(4, 6), 16) : 238;
  const lum = (0.299 * rVal + 0.587 * gVal + 0.114 * bVal) / 255;
  const inkCol = lum > 0.58 ? '#11100f' : '#ffffff';
  const strokeCol = lum > 0.58 ? 'rgba(255,255,255,0.45)' : 'rgba(17,16,15,0.72)';
  items.push(
    svgEl('circle', { cx: 0, cy: 0, r: r.toFixed(1), fill: col, stroke: INK, 'stroke-width': 3.2 }),
    ...(isActive ? [] : [svgEl('circle', { cx: 0, cy: 0, r: Math.max(5.5, r - 2.3).toFixed(1), fill: col, stroke: '#ffffff', 'stroke-width': 1.8 })]),
    svgEl('text', {
      x: 0,
      y: (r * 0.34).toFixed(1),
      fill: inkCol,
      stroke: strokeCol,
      'stroke-width': '1.6',
      'paint-order': 'stroke',
      'font-size': Math.max(8, r * 0.88).toFixed(1),
      'font-weight': 900,
      'text-anchor': 'middle',
      'font-family': 'Fredoka, sans-serif'
    }, initial)
  );
  return svgEl('g', {
    class: `maraton-map-token ${isActive ? 'is-active' : ''}`.trim(),
    'data-mover-id': asStr(p.id)
  }, ...items);
}

function buildIgnoranciaTokenGroup(scale) {
  const s = Math.max(0.56, scale);
  const r = 18 * s;
  return svgEl('g', {
    class: 'maraton-map-token maraton-map-igno-token',
    'data-mover-id': 'ignorancia'
  },
    svgEl('ellipse', { cx: 0, cy: (r * 0.92).toFixed(1), rx: (r * 0.98).toFixed(1), ry: (r * 0.38).toFixed(1), fill: 'rgba(15, 4, 30, 0.55)' }),
    svgEl('circle', { cx: 0, cy: 0, r: (r + 4.5).toFixed(1), fill: 'none', stroke: '#c084fc', 'stroke-width': 2.2, opacity: 0.72, 'stroke-dasharray': '4 3' }),
    // Purple hooded cloak silhouette
    svgEl('path', {
      d: `M${(-r * 0.95).toFixed(1)},${(r * 0.75).toFixed(1)} Q${(-r * 1.1).toFixed(1)},${(-r * 0.45).toFixed(1)} 0,${(-r * 1.18).toFixed(1)} Q${(r * 1.1).toFixed(1)},${(-r * 0.45).toFixed(1)} ${(r * 0.95).toFixed(1)},${(r * 0.75).toFixed(1)} Z`,
      fill: '#581c87',
      stroke: INK,
      'stroke-width': 2.8,
      'stroke-linejoin': 'round'
    }),
    // Inner dark shadow hood face
    svgEl('ellipse', { cx: 0, cy: (-r * 0.08).toFixed(1), rx: (r * 0.62).toFixed(1), ry: (r * 0.58).toFixed(1), fill: '#1e0836', stroke: '#a855f7', 'stroke-width': 1.4 }),
    // Glowing golden mischievous eyes + grin
    svgEl('path', {
      d: `M${(-r * 0.4).toFixed(1)},${(-r * 0.25).toFixed(1)} L${(-r * 0.1).toFixed(1)},${(-r * 0.08).toFixed(1)} L${(-r * 0.38).toFixed(1)},${(r * 0.02).toFixed(1)} Z M${(r * 0.4).toFixed(1)},${(-r * 0.25).toFixed(1)} L${(r * 0.1).toFixed(1)},${(-r * 0.08).toFixed(1)} L${(r * 0.38).toFixed(1)},${(r * 0.02).toFixed(1)} Z`,
      fill: GOLD
    }),
    svgEl('path', {
      d: `M${(-r * 0.3).toFixed(1)},${(r * 0.22).toFixed(1)} Q0,${(r * 0.44).toFixed(1)} ${(r * 0.3).toFixed(1)},${(r * 0.22).toFixed(1)}`,
      fill: 'none',
      stroke: GOLD,
      'stroke-width': Math.max(1.5, 2.2 * s).toFixed(1),
      'stroke-linecap': 'round'
    })
  );
}

export function buildMaratonPerspectiveMapSvg(players, ignorancia, goal, opts = {}) {
  const safeGoal = Math.max(1, Math.round(asNum(goal, 42)));
  const activePid = asStr(opts.activePid);
  const lang = asStr(opts.lang, 'en');
  const uid = `mrmap-${Math.floor(Math.random() * 1e6)}`;

  const getPoint = (km) => {
    const clamped = Math.max(0, Math.min(safeGoal, asNum(km, 0)));
    return computeCurvePoint(clamped / safeGoal, safeGoal);
  };

  // Sample smooth path points from bottom-left (0) to top-center (safeGoal)
  const samples = 96;
  const segCount = 48;
  const trackShoulderSegs = [];
  const trackOutlineSegs = [];
  const trackFillSegs = [];
  const trackSheenSegs = [];
  const dashPts = [];
  for (let i = 0; i <= samples; i++) {
    const pt = rawCurvePoint(i / samples);
    dashPts.push(`${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`);
  }
  for (let i = 0; i < segCount; i++) {
    const u0 = i / segCount;
    const u1 = (i + 1) / segCount;
    const um = (u0 + u1) / 2;
    const p0 = rawCurvePoint(u0);
    const p1 = rawCurvePoint(u1);
    const pm = rawCurvePoint(um);
    const wShoulder = Math.max(15, 50 * pm.scale);
    const wOut = Math.max(12, 42 * pm.scale);
    const wFill = Math.max(8, 30 * pm.scale);
    const wSheen = Math.max(3, 10 * pm.scale);
    const dSeg = `M${p0.x.toFixed(1)},${p0.y.toFixed(1)} L${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
    trackShoulderSegs.push(svgEl('path', {
      d: dSeg, fill: 'none', stroke: '#9a5520', 'stroke-width': wShoulder.toFixed(1), 'stroke-linecap': 'round', opacity: 0.72
    }));
    trackOutlineSegs.push(svgEl('path', {
      d: dSeg, fill: 'none', stroke: INK, 'stroke-width': wOut.toFixed(1), 'stroke-linecap': 'round'
    }));
    trackFillSegs.push(svgEl('path', {
      d: dSeg, fill: 'none', stroke: '#251b42', 'stroke-width': wFill.toFixed(1), 'stroke-linecap': 'round'
    }));
    trackSheenSegs.push(svgEl('path', {
      d: dSeg, fill: 'none', stroke: '#37295e', 'stroke-width': wSheen.toFixed(1), 'stroke-linecap': 'round', opacity: 0.85
    }));
  }

  // Dashed cream/gold cutting line connecting every circular space
  const cuttingLine = svgEl('path', {
    d: dashPts.join(' '),
    fill: 'none',
    stroke: CREAM,
    'stroke-width': 2.4,
    'stroke-dasharray': '9 8',
    'stroke-linecap': 'round',
    opacity: 0.9
  });

  // Circular 3D extruded medallion spaces drawn horizon -> foreground
  const milestoneStep = safeGoal <= 12 ? 2 : 5;
  const spaces = [];
  for (let km = safeGoal; km >= 0; km--) {
    const pt = getPoint(km);
    const fillCol = FIESTA_PALETTE[km % FIESTA_PALETTE.length];
    const isStart = km === 0;
    const isGoal = km === safeGoal;
    const isMilestone = isStart || isGoal || (km % milestoneStep === 0);
    const strokeW = Math.max(1.5, 2.6 * pt.scale);

    const nodeChildren = [
      svgEl('ellipse', {
        cx: pt.x.toFixed(1),
        cy: (pt.y + 5.6 * pt.scale).toFixed(1),
        rx: (pt.r * 1.06).toFixed(1),
        ry: (pt.r * 0.72).toFixed(1),
        fill: 'rgba(8, 4, 20, 0.56)'
      }),
      // 3D extruded coin base rim
      svgEl('circle', {
        cx: pt.x.toFixed(1),
        cy: (pt.y + 3.6 * pt.scale).toFixed(1),
        r: pt.r.toFixed(1),
        fill: INK
      }),
      svgEl('circle', {
        cx: pt.x.toFixed(1),
        cy: pt.y.toFixed(1),
        r: pt.r.toFixed(1),
        fill: isGoal ? GOLD : isStart ? '#fef08a' : fillCol,
        stroke: isMilestone ? '#fffaf0' : INK,
        'stroke-width': (isMilestone ? strokeW * 1.08 : strokeW * 0.92).toFixed(1)
      }),
      svgEl('circle', {
        cx: pt.x.toFixed(1),
        cy: pt.y.toFixed(1),
        r: Math.max(3.8, pt.r - strokeW * 1.0).toFixed(1),
        fill: 'none',
        stroke: '#fffaf0',
        'stroke-width': Math.max(0.9, 1.4 * pt.scale).toFixed(1),
        opacity: isMilestone ? 0.58 : 0.25
      }),
      svgEl('ellipse', {
        cx: (pt.x - pt.r * 0.22).toFixed(1),
        cy: (pt.y - pt.r * 0.34).toFixed(1),
        rx: (pt.r * 0.38).toFixed(1),
        ry: (pt.r * 0.16).toFixed(1),
        fill: '#ffffff',
        opacity: 0.38
      })
    ];

    if (isMilestone) {
      nodeChildren.push(svgEl('text', {
        x: pt.x.toFixed(1),
        y: (pt.y + Math.max(2.3, pt.r * 0.30)).toFixed(1),
        fill: INK,
        'font-size': Math.max(6.8, pt.r * 0.86).toFixed(1),
        'font-weight': 900,
        'text-anchor': 'middle',
        'font-family': 'Space Mono, monospace'
      }, String(km)));
    }
    spaces.push(svgEl('g', { class: `maraton-map-space ${isMilestone ? 'is-milestone' : ''}`.trim(), 'data-km': String(km) }, ...nodeChildren));
  }

  // Start checkered mat & borderless ribbon anchored below fanned start tokens
  const startPt = getPoint(0);
  const startRibbon = svgEl('g', { transform: `translate(${(startPt.x - 4).toFixed(1)} ${Math.min(MAP_H - 18, startPt.y + 45).toFixed(1)})` },
    svgEl('rect', { x: -46, y: -11, width: 92, height: 22, rx: 11, fill: '#fef08a' }),
    svgEl('text', {
      x: 0,
      y: 3.5,
      fill: INK,
      'font-size': 10.5,
      'font-weight': 900,
      'text-anchor': 'middle',
      'font-family': 'Space Mono, monospace'
    }, lang === 'es' ? '0 KM SALIDA' : '0 KM START')
  );

  // Build tokens with lateral fan-out per km circle
  const tokenMap = new Map(); // moverId -> { el, km }
  const tokenKm = new Map();
  const buckets = new Map();

  const pList = asArr(players);
  pList.forEach((p) => {
    const pid = asStr(p.id);
    const km = Math.max(0, Math.min(safeGoal, Math.round(asNum(p.score, 0))));
    tokenKm.set(pid, km);
    if (!buckets.has(km)) buckets.set(km, []);
    buckets.get(km).push({ id: pid, kind: 'player', player: p });
  });

  const igKm = Math.max(0, Math.min(safeGoal, Math.round(asNum(ignorancia, 0))));
  tokenKm.set('ignorancia', igKm);
  if (!buckets.has(igKm)) buckets.set(igKm, []);
  buckets.get(igKm).push({ id: 'ignorancia', kind: 'ignorancia' });

  const tokenLayer = svgEl('g', { class: 'maraton-map-tokens' });
  const fxLayer = svgEl('g', { class: 'maraton-map-fx' });

  const placeTokenNode = (node, km, fanIdx, fanTotal, lift = 0, scaleX = 1, scaleY = 1) => {
    const pt = getPoint(km);
    const { dx, dy } = computeFanOffset(fanIdx, fanTotal, pt.scale);
    const x = Math.max(46, Math.min(MAP_W - 46, pt.x + dx));
    const y = pt.y - 8 * pt.scale + dy - lift;
    node.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scaleX.toFixed(3)} ${scaleY.toFixed(3)})`);
  };

  // Draw tokens ordered from horizon to foreground so closer tokens layer cleanly above distant ones
  const sortedKms = Array.from(buckets.keys()).sort((a, b) => b - a);
  sortedKms.forEach((km) => {
    const entries = buckets.get(km);
    const pt = getPoint(km);
    let shown = entries;
    let extra = 0;
    if (entries.length > 6) {
      const priority = entries.filter((e) => e.kind === 'ignorancia' || (activePid && e.id === activePid));
      const rest = entries.filter((e) => !(e.kind === 'ignorancia' || (activePid && e.id === activePid)));
      shown = [...priority, ...rest].slice(0, 6);
      extra = entries.length - shown.length;
    }
    shown.forEach((entry, idx) => {
      const node = entry.kind === 'ignorancia'
        ? buildIgnoranciaTokenGroup(pt.scale)
        : buildPlayerTokenGroup(entry.player, Boolean(activePid && entry.id === activePid), pt.scale);
      placeTokenNode(node, km, idx, shown.length);
      tokenLayer.appendChild(node);
      tokenMap.set(entry.id, { node, km });
    });
    entries.forEach((entry) => {
      if (!tokenMap.has(entry.id)) {
        const hiddenNode = buildPlayerTokenGroup(entry.player, Boolean(activePid && entry.id === activePid), pt.scale);
        hiddenNode.setAttribute('opacity', '0');
        placeTokenNode(hiddenNode, km, 0, 1);
        tokenMap.set(entry.id, { node: hiddenNode, km });
      }
    });
    if (extra > 0) {
      const bx = Math.max(46, Math.min(MAP_W - 46, pt.x + 88 * Math.max(0.65, pt.scale)));
      const by = Math.max(40, pt.y - 16 * pt.scale);
      tokenLayer.appendChild(svgEl('g', { class: 'maraton-map-crowd-pill', transform: `translate(${bx.toFixed(1)} ${by.toFixed(1)})` },
        svgEl('rect', { x: -20, y: -11, width: 40, height: 22, rx: 11, fill: '#0f172a', stroke: GOLD, 'stroke-width': 2 }),
        svgEl('text', { x: 0, y: 4.5, fill: '#fef08a', 'font-size': 11.5, 'font-weight': 900, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif' }, `+${extra}`)
      ));
    }
  });

  const moveToken = (moverId, km, moveOpts = {}) => {
    const id = asStr(moverId);
    const rec = tokenMap.get(id);
    if (!rec) return;
    const clampedKm = Math.max(0, Math.min(safeGoal, asNum(km, 0)));
    const lift = asNum(moveOpts.lift, 0);
    const sx = asNum(moveOpts.scaleX, 1);
    const sy = asNum(moveOpts.scaleY, 1);
    const pt = getPoint(clampedKm);
    const x = Math.max(46, Math.min(MAP_W - 46, pt.x + asNum(moveOpts.dx, 0)));
    const y = pt.y - 8 * pt.scale + asNum(moveOpts.dy, 0) - lift;
    rec.node.removeAttribute('opacity');
    rec.node.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})`);
    rec.km = clampedKm;
    // Attach hidden crowded tokens and bring moving token to top layer so it hops cleanly
    if (rec.node.parentNode !== tokenLayer || moveOpts.bringToFront !== false) {
      tokenLayer.appendChild(rec.node);
    }
  };

  const spawnDust = (km, color = '#fde68a') => {
    const pt = getPoint(km);
    const g = svgEl('g', { transform: `translate(${pt.x.toFixed(1)} ${(pt.y + 2 * pt.scale).toFixed(1)})` });
    const puffs = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.25;
      const dist = (14 + (i % 2) * 6) * pt.scale;
      const pr = (4.5 + (i % 2) * 2) * pt.scale;
      const c = svgEl('circle', {
        cx: (Math.cos(ang) * 4 * pt.scale).toFixed(1),
        cy: (Math.sin(ang) * 2.5 * pt.scale).toFixed(1),
        r: pr.toFixed(1),
        fill: i % 2 === 0 ? color : '#ffffff',
        stroke: INK,
        'stroke-width': '1.2',
        opacity: '0.92'
      });
      g.appendChild(c);
      puffs.push({ c, tx: Math.cos(ang) * dist, ty: Math.sin(ang) * dist * 0.55 - 4 * pt.scale, pr });
    }
    fxLayer.appendChild(g);

    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const dur = 420;
    const tick = (now) => {
      const elapsed = now - start;
      const u = Math.max(0, Math.min(1, elapsed / dur));
      const ease = 1 - Math.pow(1 - u, 3);
      puffs.forEach(({ c, tx, ty, pr }) => {
        c.setAttribute('cx', (tx * ease).toFixed(1));
        c.setAttribute('cy', (ty * ease).toFixed(1));
        c.setAttribute('r', (pr * (1 - u * 0.65)).toFixed(1));
        c.setAttribute('opacity', (0.92 * (1 - u)).toFixed(2));
      });
      if (u < 1 && g.parentNode) {
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
      } else if (g.parentNode) {
        g.parentNode.removeChild(g);
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(tick);
    } else if (g.parentNode) {
      g.parentNode.removeChild(g);
    }
  };

  const spawnBurstBadge = (km, text, accentColor = GOLD) => {
    const pt = getPoint(km);
    const bx = Math.max(120, Math.min(MAP_W - 120, pt.x));
    const by = Math.max(58, pt.y - 62 * Math.max(0.8, pt.scale));
    const width = Math.max(96, text.length * 10.5 + 32);
    const badgeInner = svgEl('g', { class: 'maraton-map-burst' },
      svgEl('rect', {
        x: (-width / 2).toFixed(1),
        y: -16,
        width: width.toFixed(1),
        height: 32,
        rx: 16,
        fill: accentColor
      }),
      svgEl('text', {
        x: 0,
        y: 5.5,
        fill: accentColor === '#7e22ce' ? '#ffffff' : INK,
        'font-size': 15,
        'font-weight': 900,
        'text-anchor': 'middle',
        'font-family': 'Righteous, Fredoka, sans-serif',
        'letter-spacing': '0.5'
      }, text)
    );
    const badge = svgEl('g', {
      class: 'maraton-map-burst-wrap',
      transform: `translate(${bx.toFixed(1)} ${by.toFixed(1)})`
    }, badgeInner);
    fxLayer.appendChild(badge);
    return badge;
  };

  const svg = svgEl('svg', {
    viewBox: `0 0 ${MAP_W} ${MAP_H}`,
    class: 'maraton-perspective-map-svg',
    role: 'img',
    'aria-label': lang === 'es'
      ? `Mapa de perspectiva de Maratón de ${safeGoal} km, La Ignorancia en ${igKm} km`
      : `Maratón ${safeGoal} km perspective board map, La Ignorancia at ${igKm} km`
  },
    ...buildBackdropNodes(uid, safeGoal, lang),
    ...trackShoulderSegs,
    ...trackOutlineSegs,
    ...trackFillSegs,
    ...trackSheenSegs,
    cuttingLine,
    ...spaces,
    startRibbon,
    buildFinishArchAndTrophy(getPoint(safeGoal), uid, safeGoal),
    tokenLayer,
    fxLayer
  );

  return { svg, getPoint, moveToken, spawnDust, spawnBurstBadge };
}

function buildMiniStandingsStrip(players, ignorancia, safeGoal, moverId, lang) {
  const sorted = asArr(players)
    .map((p) => ({
      id: asStr(p.id),
      name: asStr(p.name, '?'),
      color: asStr(p.color, '#22d3ee'),
      km: Math.max(0, Math.min(safeGoal, Math.round(asNum(p.score, 0))))
    }))
    .sort((a, b) => b.km - a.km);

  const items = sorted.slice(0, 8).map((p) => el('span', {
    class: `maraton-map-standing-pill ${moverId && p.id === moverId ? 'is-mover' : ''}`.trim(),
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '0.35rem',
      padding: '0.26rem 0.62rem',
      borderRadius: '999px',
      background: moverId && p.id === moverId ? '#fef08a' : 'rgba(255,255,255,0.1)',
      color: moverId && p.id === moverId ? INK : CREAM,
      border: '0',
      boxShadow: moverId && p.id === moverId ? '0 3px 12px rgba(253, 224, 71, 0.45)' : '0 2px 8px rgba(0,0,0,0.3)',
      fontSize: '0.82rem',
      fontWeight: 800,
      whiteSpace: 'nowrap'
    }
  },
    el('span', {
      'aria-hidden': 'true',
      style: {
        inlineSize: '10px',
        blockSize: '10px',
        borderRadius: '999px',
        background: p.color,
        border: '0'
      }
    }),
    el('span', { text: `${p.name} ${p.km} km` })
  ));

  const igKm = Math.max(0, Math.min(safeGoal, Math.round(asNum(ignorancia, 0))));
  if (sorted.length > 8) {
    items.push(el('span', {
      class: 'maraton-map-standing-pill is-more',
      style: {
        display: 'inline-flex',
        alignItems: 'center',
        padding: '0.26rem 0.62rem',
        borderRadius: '999px',
        background: 'rgba(255,255,255,0.16)',
        color: '#fef08a',
        fontSize: '0.82rem',
        fontWeight: 900,
        whiteSpace: 'nowrap'
      },
      text: `+${sorted.length - 8}`
    }));
  }
  items.push(el('span', {
    class: `maraton-map-standing-pill is-igno ${moverId === 'ignorancia' ? 'is-mover' : ''}`.trim(),
    style: {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '0.35rem',
      padding: '0.26rem 0.68rem',
      borderRadius: '999px',
      background: '#581c87',
      color: '#fef08a',
      border: '0',
      boxShadow: moverId === 'ignorancia' ? '0 0 14px rgba(192, 132, 252, 0.6)' : '0 2px 8px rgba(0,0,0,0.35)',
      fontSize: '0.82rem',
      fontWeight: 800,
      whiteSpace: 'nowrap'
    }
  }, iconLabel('skull', `${lang === 'es' ? 'La Ignorancia' : 'La Ignorancia'}: ${igKm} km`)));

  return el('div', {
    class: 'maraton-map-standings',
    style: {
      display: 'flex',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: '0.4rem',
      inlineSize: '100%',
      padding: '0.2rem 0.4rem'
    }
  }, items);
}

function dismissExistingOverlay() {
  if (typeof activeCleanup === 'function') {
    const fn = activeCleanup;
    activeCleanup = null;
    fn();
  }
  if (typeof document !== 'undefined') {
    const existing = document.getElementById(OVERLAY_ID);
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  }
}

function playOverlaySfx(ctx, name) {
  if (ctx && ctx.audio && typeof ctx.audio.playSfx === 'function') {
    try { ctx.audio.playSfx(name); } catch {}
  }
}

export function showMaratonAdvanceOverlay(st, ctx = {}, opts = {}) {
  if (typeof document === 'undefined' || !document.body) return null;
  dismissExistingOverlay();

  const state = st || {};
  const v = state.view || {};
  const lang = asStr((ctx.app && ctx.app.lang) || ctx.lang, 'en');
  const t = ctx.t;
  const safeGoal = Math.max(1, Math.round(asNum(v.goal, 42)));
  const finalIgno = Math.max(0, Math.min(safeGoal, Math.round(asNum(v.ignorancia, 0))));
  const stepsMoved = Math.max(0, Math.round(asNum(v.steps_moved, 0)));
  const moverId = asStr(v.mover_id);
  const isIgno = moverId === 'ignorancia';
  const activePid = asStr(v.active_pid);
  const autoClose = opts.autoClose !== false;
  const isManual = Boolean(opts.manual || !autoClose);

  // Determine exact start & end km when animating forward
  const shouldAnimateMove = !isManual && stepsMoved > 0 && Boolean(moverId);
  let targetKm = 0;
  let startKm = 0;
  const realPlayers = asArr(state.players);
  const displayPlayers = realPlayers.map((p) => ({ ...p }));
  let displayIgno = finalIgno;

  if (shouldAnimateMove) {
    if (isIgno) {
      targetKm = Number.isFinite(Number(v.new_km)) ? Math.max(0, Math.min(safeGoal, Math.round(Number(v.new_km)))) : finalIgno;
      startKm = Number.isFinite(Number(v.prev_km))
        ? Math.max(0, Math.min(safeGoal, Math.round(Number(v.prev_km))))
        : Math.max(0, targetKm - stepsMoved);
      displayIgno = startKm;
    } else {
      const moverRec = displayPlayers.find((p) => asStr(p.id) === moverId);
      const moverScore = moverRec ? Math.round(asNum(moverRec.score, 0)) : 0;
      targetKm = Number.isFinite(Number(v.new_km)) ? Math.max(0, Math.min(safeGoal, Math.round(Number(v.new_km)))) : Math.max(0, Math.min(safeGoal, moverScore));
      startKm = Number.isFinite(Number(v.prev_km))
        ? Math.max(0, Math.min(safeGoal, Math.round(Number(v.prev_km))))
        : Math.max(0, targetKm - stepsMoved);
      if (moverRec) moverRec.score = startKm;
    }
  }

  const moverPlayer = !isIgno ? realPlayers.find((p) => asStr(p.id) === moverId) : null;
  const dustColor = isIgno ? '#c084fc' : asStr(moverPlayer && moverPlayer.color, GOLD);
  const badgeLabel = isIgno
    ? (lang === 'es' ? `LA IGNORANCIA +${stepsMoved} KM!` : `LA IGNORANCIA +${stepsMoved} KM!`)
    : `+${stepsMoved} KM!`;

  const mapApi = buildMaratonPerspectiveMapSvg(displayPlayers, displayIgno, safeGoal, { activePid, lang });

  let closed = false;
  const timers = [];
  let rafId = null;

  const schedule = (fn, ms) => {
    const id = setTimeout(() => {
      if (!closed) fn();
    }, ms);
    timers.push(id);
    return id;
  };

  const cleanup = () => {
    closed = true;
    timers.forEach((id) => clearTimeout(id));
    timers.length = 0;
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    document.removeEventListener('keydown', onKeyDown);
  };

  const closeOverlay = () => {
    if (closed) return;
    cleanup();
    if (activeCleanup === cleanup) activeCleanup = null;
    overlay.style.opacity = '0';
    overlay.style.transform = 'scale(0.98)';
    setTimeout(() => {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }, 180);
  };

  const fadeAndRemove = () => {
    if (closed) return;
    cleanup();
    if (activeCleanup === cleanup) activeCleanup = null;
    overlay.style.opacity = '0';
    overlay.style.transform = 'scale(0.97)';
    setTimeout(() => {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }, 280);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeOverlay();
    }
  };

  const closeBtn = el('button', {
    type: 'button',
    id: 'maraton-map-close-btn',
    class: 'btn btn-chip btn-secondary maraton-map-close-btn',
    onClick: () => closeOverlay(),
    style: {
      cursor: 'pointer',
      display: 'inline-flex',
      alignItems: 'center',
      gap: '0.35rem',
      padding: '0.45rem 0.9rem',
      borderRadius: '999px',
      border: '0',
      background: 'rgba(255, 250, 240, 0.14)',
      color: CREAM,
      boxShadow: 'none',
      fontWeight: 800
    }
  }, iconLabel('close', mapTr(t, lang, 'maratonCloseMap', 'Close Map', 'Cerrar mapa')));

  const header = el('div', {
    class: 'maraton-map-header',
    style: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: '0.6rem',
      inlineSize: '100%',
      padding: '0.2rem 0.35rem'
    }
  },
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' } },
      el('span', {
        class: 'pill pill-amber',
        style: { fontWeight: 900 }
      }, iconLabel('trophy', mapTr(t, lang, 'maratonMapTitle', 'Maratón Board', 'Tablero Maratón'))),
      el('span', {
        class: 'pill pill-teal',
        text: `${safeGoal} km`
      }),
      el('span', {
        class: 'pill pill-coral maraton-igno-pill'
      }, iconLabel('skull', `${mapTr(t, lang, 'maratonIgnorancia', 'La Ignorancia', 'La Ignorancia')}: ${finalIgno} km`))
    ),
    closeBtn
  );

  const stageWrap = el('div', {
    class: 'maraton-map-canvas-wrap',
    style: {
      inlineSize: '100%',
      maxInlineSize: '960px',
      borderRadius: '20px',
      overflow: 'hidden',
      border: '0',
      boxShadow: '0 18px 46px rgba(0,0,0,0.62)'
    }
  }, mapApi.svg);

  const standingsContainer = el('div', { style: { inlineSize: '100%' } },
    buildMiniStandingsStrip(realPlayers, finalIgno, safeGoal, shouldAnimateMove ? moverId : '', lang)
  );

  const ansText = lang === 'es' ? asStr(v.answer_es || v.answer_en).trim() : asStr(v.answer_en || v.answer_es).trim();
  const citText = lang === 'es' ? asStr(v.citation_es || v.citation_en).trim() : asStr(v.citation_en || v.citation_es).trim();
  const ansFooter = (ansText || citText)
    ? el('div', { class: 'maraton-map-answer-footer' },
      ansText ? el('strong', { class: 'maraton-map-ans', text: ansText }) : null,
      citText ? el('span', { class: 'maraton-map-cit', text: citText }) : null
    )
    : null;

  const card = el('div', {
    class: 'maraton-map-card',
    onClick: (e) => e.stopPropagation(),
    style: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '0.65rem',
      inlineSize: 'min(96vw, 1020px)',
      maxBlockSize: '94vh',
      padding: '0.85rem 1rem',
      borderRadius: '24px',
      background: 'linear-gradient(180deg, rgba(18, 8, 43, 0.97) 0%, rgba(5, 36, 28, 0.98) 100%)',
      border: '0',
      boxShadow: '0 24px 64px rgba(0,0,0,0.78)',
      overflowY: 'auto'
    }
  }, header, stageWrap, standingsContainer, ansFooter);

  const overlay = el('div', {
    id: OVERLAY_ID,
    class: 'maraton-map-overlay',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': mapTr(t, lang, 'maratonMapTitle', 'Maratón Board', 'Tablero Maratón'),
    onClick: () => closeOverlay(),
    style: {
      position: 'fixed',
      inset: '0',
      zIndex: '1200',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '1rem',
      background: 'radial-gradient(circle at 50% 25%, rgba(88, 28, 135, 0.72) 0%, rgba(9, 6, 22, 0.92) 100%)',
      opacity: '0',
      transform: 'scale(1.015)',
      transition: 'opacity 240ms ease, transform 240ms ease'
    }
  }, card);

  // Subtle decorative comic icon pre-warming
  void iconSvg;

  activeCleanup = cleanup;
  document.addEventListener('keydown', onKeyDown);
  document.body.appendChild(overlay);
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      if (!closed) {
        overlay.style.opacity = '1';
        overlay.style.transform = 'scale(1)';
      }
    });
  } else {
    overlay.style.opacity = '1';
    overlay.style.transform = 'scale(1)';
  }

  // Trigger move animation if requested
  if (shouldAnimateMove && targetKm > startKm) {
    const prefersReduced = typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const finishLanding = () => {
      mapApi.moveToken(moverId, targetKm, { lift: 0, scaleX: 1, scaleY: 1, bringToFront: true });
      mapApi.spawnDust(targetKm, dustColor);
      mapApi.spawnBurstBadge(targetKm, badgeLabel, isIgno ? '#7e22ce' : GOLD);
      playOverlaySfx(ctx, isIgno ? 'crowd_groan' : (stepsMoved >= 2 ? 'maraton_trumpet' : 'clue_chime'));
      replaceChildrenSafe(standingsContainer, buildMiniStandingsStrip(realPlayers, finalIgno, safeGoal, moverId, lang));
      if (autoClose) {
        schedule(fadeAndRemove, prefersReduced ? 1100 : 1700);
      }
    };

    if (prefersReduced || typeof requestAnimationFrame !== 'function') {
      finishLanding();
    } else {
      const hopDuration = 360;
      let currentStepKm = startKm;

      const runNextHop = () => {
        if (closed) return;
        if (currentStepKm >= targetKm) {
          finishLanding();
          return;
        }
        const fromKm = currentStepKm;
        const toKm = currentStepKm + 1;
        const hopStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
        playOverlaySfx(ctx, isIgno ? 'maraton_igno_step' : 'maraton_hop');

        const stepFrame = (now) => {
          if (closed) return;
          const u = Math.max(0, Math.min(1, (now - hopStart) / hopDuration));
          // Smooth horizontal progress with energetic comic hop arc
          const interpKm = fromKm + (toKm - fromKm) * u;
          const midScale = mapApi.getPoint(interpKm).scale;
          const arcHeight = 36 * midScale + 12;
          const lift = Math.sin(u * Math.PI) * arcHeight;

          // Squash on takeoff/landing, stretch at apex
          let sx = 1;
          let sy = 1;
          if (u < 0.16) {
            const q = 1 - u / 0.16;
            sx = 1 + 0.18 * q;
            sy = 1 - 0.16 * q;
          } else if (u > 0.84) {
            const q = (u - 0.84) / 0.16;
            sx = 1 + 0.18 * Math.sin(q * Math.PI);
            sy = 1 - 0.16 * Math.sin(q * Math.PI);
          } else {
            const apex = Math.sin(((u - 0.16) / 0.68) * Math.PI);
            sx = 1 - 0.1 * apex;
            sy = 1 + 0.14 * apex;
          }

          mapApi.moveToken(moverId, interpKm, { lift, scaleX: sx, scaleY: sy, bringToFront: true });

          if (u < 1) {
            rafId = requestAnimationFrame(stepFrame);
          } else {
            rafId = null;
            mapApi.moveToken(moverId, toKm, { lift: 0, scaleX: 1, scaleY: 1, bringToFront: true });
            mapApi.spawnDust(toKm, dustColor);
            currentStepKm = toKm;
            if (currentStepKm < targetKm) {
              schedule(runNextHop, 55);
            } else {
              finishLanding();
            }
          }
        };

        rafId = requestAnimationFrame(stepFrame);
      };

      schedule(runNextHop, 260);
    }
  } else if (autoClose && !isManual) {
    schedule(fadeAndRemove, 1700);
  }

  return overlay;
}

export function openMaratonMapManual(st, ctx = {}) {
  return showMaratonAdvanceOverlay(st, ctx, { autoClose: false, manual: true });
}
