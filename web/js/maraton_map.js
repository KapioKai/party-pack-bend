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

function computeCurvePoint(u, safeGoal) {
  const c = Math.max(0, Math.min(1, u));
  const scale = persp(c);
  const yBottom = 482;
  const yTop = 104;
  const y = yBottom - (yBottom - yTop) * Math.pow(c, 0.72);
  // 4.5 half-waves: starts bottom-left (-cos(0) = -1), ends top-center (-cos(4.5*pi) = 0)
  const amp = 382 * scale;
  const x = VANISH_X + (-Math.cos(c * Math.PI * 4.5)) * amp;
  // Smooth tapering circle radii from ~23px at start to ~10px at horizon
  const densityFactor = safeGoal > 30 ? 0.94 : safeGoal > 16 ? 1.0 : 1.08;
  const r = Math.max(9.5, 23 * scale * densityFactor);
  return { x, y, scale, r, u: c };
}

function computeFanOffset(index, total, scale) {
  if (total <= 1) return { dx: 0, dy: 0 };
  const spacing = Math.max(10, 17 * scale);
  const dx = (index - (total - 1) / 2) * spacing;
  const dy = (index % 2 === 0 ? -1 : 1) * Math.max(2, 4 * scale);
  return { dx, dy };
}

function buildBackdropNodes(uid, safeGoal, lang) {
  const defs = svgEl('defs', {},
    svgEl('linearGradient', { id: `${uid}-sky`, x1: '0', y1: '0', x2: '0', y2: '1' },
      svgEl('stop', { offset: '0%', 'stop-color': '#140c36' }),
      svgEl('stop', { offset: '30%', 'stop-color': '#2b1354' }),
      svgEl('stop', { offset: '55%', 'stop-color': '#0b4f3f' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#05261e' })
    ),
    svgEl('radialGradient', { id: `${uid}-glow`, cx: '50%', cy: '20%', r: '48%' },
      svgEl('stop', { offset: '0%', 'stop-color': '#fde047', 'stop-opacity': '0.52' }),
      svgEl('stop', { offset: '42%', 'stop-color': '#f97316', 'stop-opacity': '0.24' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#140c36', 'stop-opacity': '0' })
    ),
    svgEl('linearGradient', { id: `${uid}-hill1`, x1: '0', y1: '0', x2: '0', y2: '1' },
      svgEl('stop', { offset: '0%', 'stop-color': '#115e4b' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#062c23' })
    ),
    svgEl('linearGradient', { id: `${uid}-gold`, x1: '0', y1: '0', x2: '0', y2: '1' },
      svgEl('stop', { offset: '0%', 'stop-color': '#fef08a' }),
      svgEl('stop', { offset: '55%', 'stop-color': '#f59e0b' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#b45309' })
    )
  );

  // Perspective sunbeams radiating from horizon vanishing point
  const rays = [];
  for (let i = 0; i < 10; i++) {
    const angle = (-Math.PI * 0.92) + (i / 9) * (Math.PI * 0.84);
    const x1 = VANISH_X + Math.cos(angle - 0.055) * 660;
    const y1 = 108 + Math.sin(angle - 0.055) * 420;
    const x2 = VANISH_X + Math.cos(angle + 0.055) * 660;
    const y2 = 108 + Math.sin(angle + 0.055) * 420;
    rays.push(svgEl('polygon', {
      points: `${VANISH_X},108 ${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}`,
      fill: '#fde047',
      opacity: i % 2 === 0 ? '0.075' : '0.04'
    }));
  }

  // Festive triangular papel-picado corner garlands
  const garlands = [];
  const makeGarland = (x0, y0, x1, y1, sag, count) => {
    const d = `M${x0},${y0} Q${((x0 + x1) / 2).toFixed(1)},${((y0 + y1) / 2 + sag).toFixed(1)} ${x1},${y1}`;
    garlands.push(svgEl('path', { d, fill: 'none', stroke: '#fef3c7', 'stroke-width': 2, opacity: 0.75 }));
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const mx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * ((x0 + x1) / 2) + t * t * x1;
      const my = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * ((y0 + y1) / 2 + sag) + t * t * y1;
      const nextT = (i + 0.82) / count;
      const nx = (1 - nextT) * (1 - nextT) * x0 + 2 * (1 - nextT) * nextT * ((x0 + x1) / 2) + nextT * nextT * x1;
      const ny = (1 - nextT) * (1 - nextT) * y0 + 2 * (1 - nextT) * nextT * ((y0 + y1) / 2 + sag) + nextT * nextT * y1;
      const bx = (mx + nx) / 2;
      const by = (my + ny) / 2 + 22;
      garlands.push(svgEl('polygon', {
        points: `${mx.toFixed(1)},${my.toFixed(1)} ${nx.toFixed(1)},${ny.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}`,
        fill: FIESTA_PALETTE[(i - 1) % FIESTA_PALETTE.length],
        stroke: INK,
        'stroke-width': 1.5,
        'stroke-linejoin': 'round'
      }));
    }
  };
  makeGarland(-8, 18, 305, 8, 38, 7);
  makeGarland(655, 8, 968, 18, 38, 7);

  // Stylized distant pyramid/mesa silhouettes along horizon
  const horizonDecor = svgEl('g', { opacity: '0.88' },
    svgEl('path', {
      d: 'M0,178 Q170,132 340,164 T640,158 Q810,126 960,174 L960,540 L0,540 Z',
      fill: `url(#${uid}-hill1)`
    }),
    // Left stepped silhouette
    svgEl('polygon', {
      points: '76,158 106,120 156,120 186,158',
      fill: '#1e1b4b',
      stroke: INK,
      'stroke-width': 2
    }),
    svgEl('rect', { x: 118, y: 108, width: 26, height: 12, fill: '#312e81', stroke: INK, 'stroke-width': 1.6 }),
    // Right stepped silhouette
    svgEl('polygon', {
      points: '788,154 816,118 864,118 892,154',
      fill: '#1e1b4b',
      stroke: INK,
      'stroke-width': 2
    }),
    svgEl('rect', { x: 827, y: 106, width: 26, height: 12, fill: '#312e81', stroke: INK, 'stroke-width': 1.6 }),
    // Subtle horizon line
    svgEl('path', {
      d: 'M0,178 Q240,146 480,154 Q720,146 960,178',
      fill: 'none',
      stroke: 'rgba(253, 230, 138, 0.25)',
      'stroke-width': 2
    })
  );

  // Checkered subtle banner corners text for context
  const cornerLabel = svgEl('text', {
    x: 942,
    y: 526,
    fill: 'rgba(254, 243, 199, 0.5)',
    'font-size': 11,
    'font-weight': 800,
    'text-anchor': 'end',
    'font-family': 'Space Mono, monospace'
  }, lang === 'es' ? `META ${safeGoal} KM` : `GOAL ${safeGoal} KM`);

  return [
    defs,
    svgEl('rect', { x: 0, y: 0, width: MAP_W, height: MAP_H, rx: 22, fill: `url(#${uid}-sky)` }),
    ...rays,
    svgEl('rect', { x: 0, y: 0, width: MAP_W, height: MAP_H, rx: 22, fill: `url(#${uid}-glow)` }),
    horizonDecor,
    ...garlands,
    cornerLabel
  ];
}

function buildFinishArchAndTrophy(goalPt, uid, safeGoal) {
  const { x, y } = goalPt;
  const checkers = [];
  const cols = 10;
  const cellW = 104 / cols;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < cols; col++) {
      checkers.push(svgEl('rect', {
        x: (x - 52 + col * cellW).toFixed(1),
        y: (y - 54 + row * 9).toFixed(1),
        width: (cellW + 0.4).toFixed(1),
        height: 9,
        fill: (row + col) % 2 === 0 ? '#ffffff' : INK
      }));
    }
  }
  return svgEl('g', { class: 'maraton-map-finish-arch' },
    // Arch pillars
    svgEl('rect', { x: x - 56, y: y - 56, width: 10, height: 60, rx: 3, fill: '#f59e0b', stroke: INK, 'stroke-width': 2.5 }),
    svgEl('rect', { x: x + 46, y: y - 56, width: 10, height: 60, rx: 3, fill: '#f59e0b', stroke: INK, 'stroke-width': 2.5 }),
    // Top checkered banner
    svgEl('rect', { x: x - 55, y: y - 57, width: 110, height: 24, rx: 5, fill: INK, stroke: GOLD, 'stroke-width': 2 }),
    ...checkers,
    // Crisp golden trophy SVG centered above arch
    svgEl('g', { transform: `translate(${x} ${y - 72})` },
      svgEl('circle', { cx: 0, cy: 0, r: 21, fill: 'rgba(253, 224, 71, 0.25)', stroke: GOLD, 'stroke-width': 2, 'stroke-dasharray': '4 3' }),
      svgEl('path', { d: 'M-11,-11 H11 V-3 C11,4 6,9 0,9 C-6,9 -11,4 -11,-3 Z', fill: `url(#${uid}-gold)`, stroke: INK, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }),
      svgEl('path', { d: 'M-11,-8 H-16 C-16,-2 -14,2 -10,3 M11,-8 H16 C16,-2 14,2 10,3', fill: 'none', stroke: '#facc15', 'stroke-width': 2.4, 'stroke-linecap': 'round' }),
      svgEl('rect', { x: -3.2, y: 8.5, width: 6.4, height: 6.5, fill: '#d97706', stroke: INK, 'stroke-width': 1.8 }),
      svgEl('rect', { x: -9, y: 14, width: 18, height: 4.5, rx: 2, fill: '#f59e0b', stroke: INK, 'stroke-width': 1.8 }),
      svgEl('path', { d: 'M-6,-7 Q-5,-1 -2,2', fill: 'none', stroke: '#fffbeb', 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.9 })
    ),
    // Goal badge label
    svgEl('rect', { x: x - 34, y: y - 34, width: 68, height: 17, rx: 8.5, fill: INK, stroke: GOLD, 'stroke-width': 1.8 }),
    svgEl('text', {
      x,
      y: y - 22,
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
  items.push(
    svgEl('circle', { cx: 0, cy: 0, r: r.toFixed(1), fill: col, stroke: INK, 'stroke-width': 3.2 }),
    svgEl('circle', { cx: 0, cy: 0, r: Math.max(5.5, r - 2.3).toFixed(1), fill: col, stroke: '#ffffff', 'stroke-width': 1.8 }),
    svgEl('text', {
      x: 0,
      y: (r * 0.34).toFixed(1),
      fill: '#11100f',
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
  const trackOutlineSegs = [];
  const trackFillSegs = [];
  const dashPts = [];
  for (let i = 0; i <= samples; i++) {
    const pt = computeCurvePoint(i / samples, safeGoal);
    dashPts.push(`${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`);
  }
  for (let i = 0; i < segCount; i++) {
    const u0 = i / segCount;
    const u1 = (i + 1) / segCount;
    const um = (u0 + u1) / 2;
    const p0 = computeCurvePoint(u0, safeGoal);
    const p1 = computeCurvePoint(u1, safeGoal);
    const pm = computeCurvePoint(um, safeGoal);
    const wOut = Math.max(14, 34 * pm.scale);
    const wFill = Math.max(9, 24 * pm.scale);
    const dSeg = `M${p0.x.toFixed(1)},${p0.y.toFixed(1)} L${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
    trackOutlineSegs.push(svgEl('path', {
      d: dSeg,
      fill: 'none',
      stroke: INK,
      'stroke-width': wOut.toFixed(1),
      'stroke-linecap': 'round'
    }));
    trackFillSegs.push(svgEl('path', {
      d: dSeg,
      fill: 'none',
      stroke: '#332458',
      'stroke-width': wFill.toFixed(1),
      'stroke-linecap': 'round'
    }));
  }

  // Dashed cream/gold cutting line connecting every circular space
  const cuttingLine = svgEl('path', {
    d: dashPts.join(' '),
    fill: 'none',
    stroke: CREAM,
    'stroke-width': 2.6,
    'stroke-dasharray': '9 8',
    'stroke-linecap': 'round',
    opacity: 0.88
  });

  // Circular board spaces drawn from horizon (safeGoal) down to foreground (0) for true z-order overlap
  const milestoneStep = safeGoal <= 12 ? 2 : 5;
  const spaces = [];
  for (let km = safeGoal; km >= 0; km--) {
    const pt = getPoint(km);
    const fillCol = FIESTA_PALETTE[km % FIESTA_PALETTE.length];
    const isStart = km === 0;
    const isGoal = km === safeGoal;
    const isMilestone = isStart || isGoal || (km % milestoneStep === 0);
    const strokeW = Math.max(1.8, 3.2 * pt.scale);

    const nodeChildren = [
      svgEl('ellipse', {
        cx: pt.x.toFixed(1),
        cy: (pt.y + 4 * pt.scale).toFixed(1),
        rx: (pt.r * 1.02).toFixed(1),
        ry: (pt.r * 0.72).toFixed(1),
        fill: 'rgba(12, 6, 26, 0.55)'
      }),
      svgEl('circle', {
        cx: pt.x.toFixed(1),
        cy: pt.y.toFixed(1),
        r: pt.r.toFixed(1),
        fill: isGoal ? GOLD : isStart ? '#fef08a' : fillCol,
        stroke: isMilestone ? '#ffffff' : INK,
        'stroke-width': (isMilestone ? strokeW * 1.05 : strokeW).toFixed(1)
      }),
      svgEl('circle', {
        cx: pt.x.toFixed(1),
        cy: pt.y.toFixed(1),
        r: Math.max(4, pt.r - strokeW * 0.9).toFixed(1),
        fill: 'none',
        stroke: INK,
        'stroke-width': Math.max(1.1, 1.8 * pt.scale).toFixed(1),
        opacity: isMilestone ? 0.8 : 0.35
      }),
      svgEl('ellipse', {
        cx: (pt.x - pt.r * 0.24).toFixed(1),
        cy: (pt.y - pt.r * 0.32).toFixed(1),
        rx: (pt.r * 0.36).toFixed(1),
        ry: (pt.r * 0.16).toFixed(1),
        fill: '#ffffff',
        opacity: 0.34
      })
    ];

    if (isMilestone) {
      nodeChildren.push(svgEl('text', {
        x: pt.x.toFixed(1),
        y: (pt.y + Math.max(3, pt.r * 0.32)).toFixed(1),
        fill: INK,
        'font-size': Math.max(8, pt.r * 0.76).toFixed(1),
        'font-weight': 900,
        'text-anchor': 'middle',
        'font-family': 'Space Mono, monospace'
      }, String(km)));
    }
    spaces.push(svgEl('g', { class: `maraton-map-space ${isMilestone ? 'is-milestone' : ''}`.trim(), 'data-km': String(km) }, ...nodeChildren));
  }

  // Start flag ribbon anchored at 0 km bottom-left
  const startPt = getPoint(0);
  const startRibbon = svgEl('g', { transform: `translate(${(startPt.x - 4).toFixed(1)} ${(startPt.y + 34).toFixed(1)})` },
    svgEl('rect', { x: -44, y: -12, width: 88, height: 22, rx: 11, fill: '#fef08a', stroke: INK, 'stroke-width': 2.6 }),
    svgEl('text', {
      x: 0,
      y: 3.5,
      fill: INK,
      'font-size': 11,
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
    const x = pt.x + dx;
    const y = pt.y - 8 * pt.scale + dy - lift;
    node.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scaleX.toFixed(3)} ${scaleY.toFixed(3)})`);
  };

  // Draw tokens ordered from horizon to foreground so closer tokens layer cleanly above distant ones
  const sortedKms = Array.from(buckets.keys()).sort((a, b) => b - a);
  sortedKms.forEach((km) => {
    const entries = buckets.get(km);
    const pt = getPoint(km);
    entries.forEach((entry, idx) => {
      const node = entry.kind === 'ignorancia'
        ? buildIgnoranciaTokenGroup(pt.scale)
        : buildPlayerTokenGroup(entry.player, Boolean(activePid && entry.id === activePid), pt.scale);
      placeTokenNode(node, km, idx, entries.length);
      tokenLayer.appendChild(node);
      tokenMap.set(entry.id, { node, km });
    });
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
    const x = pt.x + asNum(moveOpts.dx, 0);
    const y = pt.y - 8 * pt.scale + asNum(moveOpts.dy, 0) - lift;
    rec.node.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})`);
    rec.km = clampedKm;
    // Bring moving token to top layer so it hops cleanly over other tokens
    if (rec.node.parentNode === tokenLayer && moveOpts.bringToFront !== false) {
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
    const by = Math.max(66, pt.y - 46 * Math.max(0.75, pt.scale));
    const width = Math.max(96, text.length * 10.5 + 32);
    const badge = svgEl('g', {
      class: 'maraton-map-burst',
      transform: `translate(${bx.toFixed(1)} ${by.toFixed(1)})`
    },
      svgEl('rect', {
        x: (-width / 2).toFixed(1),
        y: -18,
        width: width.toFixed(1),
        height: 36,
        rx: 18,
        fill: accentColor,
        stroke: INK,
        'stroke-width': 3.5
      }),
      svgEl('text', {
        x: 0,
        y: 6,
        fill: accentColor === '#7e22ce' ? '#ffffff' : INK,
        'font-size': 15.5,
        'font-weight': 900,
        'text-anchor': 'middle',
        'font-family': 'Righteous, Fredoka, sans-serif',
        'letter-spacing': '0.5'
      }, text)
    );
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
    ...trackOutlineSegs,
    ...trackFillSegs,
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
      border: `2px solid ${moverId && p.id === moverId ? INK : 'rgba(253,230,138,0.28)'}`,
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
        border: `1.5px solid ${INK}`
      }
    }),
    el('span', { text: `${p.name} ${p.km} km` })
  ));

  const igKm = Math.max(0, Math.min(safeGoal, Math.round(asNum(ignorancia, 0))));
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
      border: `2px solid ${moverId === 'ignorancia' ? GOLD : '#c084fc'}`,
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
      border: `2.5px solid ${GOLD}`,
      background: '#1e133b',
      color: CREAM,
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
      borderRadius: '22px',
      overflow: 'hidden',
      border: `3.5px solid ${GOLD}`,
      boxShadow: `0 10px 0 ${INK}, 0 22px 48px rgba(0,0,0,0.58)`
    }
  }, mapApi.svg);

  const standingsContainer = el('div', { style: { inlineSize: '100%' } },
    buildMiniStandingsStrip(realPlayers, finalIgno, safeGoal, shouldAnimateMove ? moverId : '', lang)
  );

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
      borderRadius: '26px',
      background: 'linear-gradient(180deg, rgba(20, 12, 54, 0.96) 0%, rgba(7, 36, 28, 0.98) 100%)',
      border: `3px solid ${GOLD}`,
      boxShadow: `0 14px 50px rgba(0,0,0,0.72)`,
      overflowY: 'auto'
    }
  }, header, stageWrap, standingsContainer);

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
      background: 'radial-gradient(circle at 50% 25%, rgba(88, 28, 135, 0.72) 0%, rgba(9, 6, 22, 0.9) 100%)',
      backdropFilter: 'blur(6px)',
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
