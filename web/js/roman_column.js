/* Party Pack Bend — Slide Sabotage 3D Fluted Roman Column & Approval Timeline Graph (DOM/SVG only, zero emojis) */
import { el, svgEl, asNum, asArr, replaceChildrenSafe } from './dom.js';
import { iconSvg, iconLabel } from './icons.js';

let colUid = 0;

function nextId(prefix) {
  colUid += 1;
  return `ss-${prefix}-${colUid}`;
}

function detectLang() {
  if (typeof document !== 'undefined') {
    const dl = String((document.documentElement && document.documentElement.lang) || '').toLowerCase();
    if (dl.startsWith('es')) return 'es';
  }
  return 'en';
}

const TIER_FALLBACKS = [
  ['Cracked',  'Agrietada'],
  ['Steady',   'Firme'],
  ['Laurel',   'Laurel'],
  ['Golden',   'Dorada'],
  ['Olympian', 'Olímpica']
];

function tf(t, key, en, es, vars) {
  if (typeof t === 'function') {
    const res = t(key, vars);
    if (res && res !== key) return res;
  }
  let out = detectLang() === 'es' ? es : en;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.replaceAll(`{${k}}`, String(v));
    }
  }
  return out;
}

export function deriveColumnHeight(v) {
  if (v && v.column_height !== undefined && v.column_height !== null && Number.isFinite(Number(v.column_height))) {
    return Math.max(0, Math.min(100, Math.round(Number(v.column_height))));
  }
  const cheers = asNum(v && v.cheers, 0);
  const groans = asNum(v && v.groans, 0);
  const raw = 35 + cheers * 9 - groans * 11;
  return Math.max(5, Math.min(100, Math.round(raw)));
}

export function deriveColumnTier(height, explicitTier) {
  if (explicitTier !== undefined && explicitTier !== null && Number.isFinite(Number(explicitTier))) {
    return Math.max(0, Math.min(4, Math.round(Number(explicitTier))));
  }
  const h = Math.max(0, Math.min(100, asNum(height, 0)));
  if (h < 20) return 0;
  if (h < 45) return 1;
  if (h < 70) return 2;
  if (h < 90) return 3;
  return 4;
}

function getTierLabel(tier, t) {
  const safe = Math.max(0, Math.min(4, tier));
  const fb = TIER_FALLBACKS[safe] || TIER_FALLBACKS[1];
  return tf(t, `ssTier${safe}`, fb[0], fb[1]);
}

function computeLiftY(height) {
  // 0 -> lowered into base (+152px), 100 -> fully towering (0px)
  const clamped = Math.max(0, Math.min(100, asNum(height, 35)));
  return Math.round(((100 - clamped) / 100) * 148 * 10) / 10;
}

function buildLaurelBranch(flip = false) {
  const leaves = [
    [-22, 22, -40], [-30, 8, -56], [-32, -8, -72], [-26, -22, -88], [-15, -31, -108]
  ];
  const g = svgEl('g', { transform: flip ? 'scale(-1 1)' : null });
  g.appendChild(svgEl('path', {
    d: 'M -6,28 Q -38,14 -34,-18 Q -30,-30 -10,-36',
    fill: 'none', stroke: '#eab308', 'stroke-width': 2.6, 'stroke-linecap': 'round'
  }));
  leaves.forEach(([x, y, rot], idx) => {
    g.appendChild(svgEl('ellipse', {
      cx: x, cy: y, rx: 9.5, ry: 4.4,
      transform: `rotate(${rot} ${x} ${y})`,
      fill: idx % 2 === 0 ? '#10b981' : '#34d399',
      stroke: '#064e3b',
      'stroke-width': 1.4
    }));
  });
  return g;
}

function buildSunburstRays() {
  const lines = [];
  for (let i = 0; i < 12; i++) {
    const a = (i * 30 - 90) * (Math.PI / 180);
    const x1 = 90 + Math.cos(a) * 44;
    const y1 = 82 + Math.sin(a) * 44;
    const x2 = 90 + Math.cos(a) * (i % 2 === 0 ? 84 : 68);
    const y2 = 82 + Math.sin(a) * (i % 2 === 0 ? 84 : 68);
    lines.push(svgEl('line', {
      x1: x1.toFixed(1), y1: y1.toFixed(1),
      x2: x2.toFixed(1), y2: y2.toFixed(1),
      stroke: i % 2 === 0 ? '#fde047' : '#f59e0b',
      'stroke-width': i % 2 === 0 ? 4.5 : 2.8,
      'stroke-linecap': 'round'
    }));
  }
  return svgEl('g', { class: 'ss-col-rays', 'aria-hidden': 'true' },
    svgEl('circle', { cx: 90, cy: 82, r: 58, fill: 'rgba(253,224,71,0.18)' }),
    ...lines
  );
}

function spawnBurst(rootEl, kind, count) {
  const burstHost = rootEl.querySelector('.ss-col-bursts');
  if (!burstHost) return;
  const maxPop = Math.min(3, Math.max(1, count));
  for (let i = 0; i < maxPop; i++) {
    if (burstHost.childNodes.length > 10) burstHost.removeChild(burstHost.firstChild);
    const jitter = ((Math.random() - 0.5) * 44).toFixed(0);
    const isCheer = kind === 'cheer';
    const node = el('span', {
      class: `ss-col-burst ${isCheer ? 'is-cheer' : 'is-groan'}`,
      style: { '--burst-x': `${jitter}px`, animationDelay: `${i * 70}ms` },
      'aria-hidden': 'true'
    },
      iconSvg(isCheer ? 'sparkle' : 'groan', { size: 14 }),
      el('span', { text: isCheer ? '+1' : '-1' })
    );
    burstHost.appendChild(node);
    setTimeout(() => {
      if (node.parentNode) node.parentNode.removeChild(node);
    }, 980);
  }
}

export function buildRomanColumnWidget(v, t) {
  const height = deriveColumnHeight(v);
  const tier = deriveColumnTier(height, v && v.column_tier);
  const cheers = asNum(v && v.cheers, 0);
  const groans = asNum(v && v.groans, 0);
  const peak = Math.max(height, Math.round(asNum(v && v.peak_height, height)));
  const tierLabel = getTierLabel(tier, t);

  const shaftGradId = nextId('shaft');
  const goldGradId = nextId('gold');
  const plinthGradId = nextId('plinth');
  const clipId = nextId('clip');

  const flutes = [66, 78, 90, 102, 114].map((fx) =>
    svgEl('rect', {
      x: fx - 3.2, y: 100, width: 6.4, height: 184, rx: 3,
      fill: fx === 90 ? 'rgba(148,163,184,0.22)' : 'rgba(71,85,105,0.28)'
    })
  );

  const liftGroup = svgEl('g', { class: 'ss-col-lift' },
    // Tier 3+ golden sunburst halo behind capital
    buildSunburstRays(),
    // Tier 4 Olympian crown star & twin lightning accents
    svgEl('g', { class: 'ss-col-olympian', 'aria-hidden': 'true' },
      svgEl('polygon', {
        points: '90,14 96,30 112,30 99,40 104,55 90,46 76,55 81,40 68,30 84,30',
        fill: '#fde047', stroke: '#78350f', 'stroke-width': 2.2, 'stroke-linejoin': 'round'
      }),
      svgEl('polyline', {
        points: '34,40 20,66 32,66 22,94',
        fill: 'none', stroke: '#fde047', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
      }),
      svgEl('polyline', {
        points: '146,40 160,66 148,66 158,94',
        fill: 'none', stroke: '#fde047', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
      })
    ),
    // Fluted cylindrical shaft
    svgEl('rect', {
      x: 56, y: 98, width: 68, height: 192,
      fill: `url(#${shaftGradId})`,
      stroke: '#1e293b',
      'stroke-width': 2.8
    }),
    ...flutes,
    // Astragal / necking ring beneath capital
    svgEl('rect', { x: 50, y: 94, width: 80, height: 9, rx: 4, fill: `url(#${goldGradId})`, stroke: '#1e293b', 'stroke-width': 2.2 }),
    // Tier 0 hairline cracks across shaft
    svgEl('g', { class: 'ss-col-cracks', 'aria-hidden': 'true' },
      svgEl('path', {
        d: 'M 72,118 L 84,138 L 76,158 L 92,182 L 82,202',
        fill: 'none', stroke: '#0f172a', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
      }),
      svgEl('path', {
        d: 'M 112,134 L 98,154 L 106,174 L 94,190',
        fill: 'none', stroke: '#1e293b', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
      }),
      svgEl('path', {
        d: 'M 64,218 L 80,232 L 72,250',
        fill: 'none', stroke: '#0f172a', 'stroke-width': 2.2, 'stroke-linecap': 'round'
      })
    ),
    // Ornate Ionic Scroll Capital
    svgEl('g', { class: 'ss-col-capital' },
      // Abacus slab
      svgEl('rect', { x: 38, y: 60, width: 104, height: 14, rx: 4, fill: `url(#${shaftGradId})`, stroke: '#1e293b', 'stroke-width': 2.8 }),
      // Echinus cushion
      svgEl('path', {
        d: 'M 46,74 L 134,74 L 126,95 L 54,95 Z',
        fill: `url(#${goldGradId})`, stroke: '#1e293b', 'stroke-width': 2.4, 'stroke-linejoin': 'round'
      }),
      // Left volute scroll
      svgEl('circle', { cx: 46, cy: 84, r: 14, fill: `url(#${shaftGradId})`, stroke: '#1e293b', 'stroke-width': 2.6 }),
      svgEl('path', {
        d: 'M 46,75 A 9,9 0 1,1 38,85 A 5.5,5.5 0 1,1 48,86 A 2.5,2.5 0 1,1 44,83',
        fill: 'none', stroke: '#475569', 'stroke-width': 2.1, 'stroke-linecap': 'round'
      }),
      // Right volute scroll
      svgEl('circle', { cx: 134, cy: 84, r: 14, fill: `url(#${shaftGradId})`, stroke: '#1e293b', 'stroke-width': 2.6 }),
      svgEl('path', {
        d: 'M 134,75 A 9,9 0 1,0 142,85 A 5.5,5.5 0 1,0 132,86 A 2.5,2.5 0 1,0 136,83',
        fill: 'none', stroke: '#475569', 'stroke-width': 2.1, 'stroke-linecap': 'round'
      }),
      // Center egg-and-dart accent beads
      svgEl('ellipse', { cx: 74, cy: 84, rx: 5, ry: 6.5, fill: '#fef3c7', stroke: '#92400e', 'stroke-width': 1.4 }),
      svgEl('ellipse', { cx: 90, cy: 84, rx: 5.5, ry: 7, fill: '#fef3c7', stroke: '#92400e', 'stroke-width': 1.4 }),
      svgEl('ellipse', { cx: 106, cy: 84, rx: 5, ry: 6.5, fill: '#fef3c7', stroke: '#92400e', 'stroke-width': 1.4 })
    ),
    // Tier 2+ Laurel wreath
    svgEl('g', { class: 'ss-col-laurel', transform: 'translate(90 80)', 'aria-hidden': 'true' },
      buildLaurelBranch(false),
      buildLaurelBranch(true)
    )
  );
  liftGroup.style.transform = `translateY(${computeLiftY(height)}px)`;

  const colSvg = svgEl('svg', {
    viewBox: '0 0 180 340',
    class: 'ss-roman-svg',
    role: 'img',
    'aria-label': `${tierLabel} ${height}%`
  },
    svgEl('defs', null,
      svgEl('linearGradient', { id: shaftGradId, x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#94a3b8' }),
        svgEl('stop', { offset: '28%', 'stop-color': '#e2e8f0' }),
        svgEl('stop', { offset: '52%', 'stop-color': '#fffbeb' }),
        svgEl('stop', { offset: '78%', 'stop-color': '#cbd5e1' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#64748b' })
      ),
      svgEl('linearGradient', { id: goldGradId, x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#92400e' }),
        svgEl('stop', { offset: '35%', 'stop-color': '#fde68a' }),
        svgEl('stop', { offset: '65%', 'stop-color': '#f59e0b' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#78350f' })
      ),
      svgEl('linearGradient', { id: plinthGradId, x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#64748b' }),
        svgEl('stop', { offset: '45%', 'stop-color': '#f1f5f9' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#475569' })
      ),
      svgEl('clipPath', { id: clipId },
        svgEl('rect', { x: 0, y: 0, width: 180, height: 288 })
      )
    ),
    // Subtle height ruler ticks behind column
    svgEl('g', { class: 'ss-col-ruler', 'aria-hidden': 'true' },
      [20, 45, 70, 90].map((mark) => {
        const y = 100 + ((100 - mark) / 100) * 148;
        return svgEl('line', {
          x1: 12, y1: y.toFixed(1), x2: 168, y2: y.toFixed(1),
          stroke: mark === 90 ? 'rgba(253,224,71,0.55)' : 'rgba(255,255,255,0.2)',
          'stroke-width': 1.5,
          'stroke-dasharray': '4 6'
        });
      })
    ),
    svgEl('g', { 'clip-path': `url(#${clipId})` }, liftGroup),
    // Stepped marble plinth & torus moldings anchored at bottom
    svgEl('g', { class: 'ss-col-base' },
      svgEl('rect', { x: 46, y: 280, width: 88, height: 10, rx: 5, fill: `url(#${goldGradId})`, stroke: '#1e293b', 'stroke-width': 2.2 }),
      svgEl('rect', { x: 38, y: 289, width: 104, height: 13, rx: 5, fill: `url(#${plinthGradId})`, stroke: '#1e293b', 'stroke-width': 2.5 }),
      svgEl('rect', { x: 26, y: 301, width: 128, height: 16, rx: 4, fill: `url(#${plinthGradId})`, stroke: '#1e293b', 'stroke-width': 2.8 }),
      svgEl('rect', { x: 16, y: 316, width: 148, height: 18, rx: 4, fill: '#334155', stroke: '#0f172a', 'stroke-width': 3 })
    )
  );

  const root = el('div', {
    id: 'ss-live-column-host',
    class: 'ss-roman-col',
    dataset: {
      tier: String(tier),
      cheers: String(cheers),
      groans: String(groans),
      height: String(height),
      peak: String(peak)
    }
  },
    el('div', { class: 'ss-col-stage' },
      colSvg,
      el('div', { class: 'ss-col-bursts', 'aria-hidden': 'true' })
    ),
    el('div', { class: 'ss-col-footer' },
      el('div', { class: 'ss-col-tier-row' },
        el('span', { class: `ss-col-tier-badge is-tier-${tier}`, text: tierLabel }),
        el('span', { class: 'ss-col-height-num', text: `${height}%` })
      ),
      el('div', { class: 'ss-col-counts' },
        el('span', { class: 'ss-col-stat is-cheer' }, iconLabel('cheer', String(cheers))),
        el('span', { class: 'ss-col-stat is-groan' }, iconLabel('groan', String(groans)))
      )
    )
  );
  return root;
}

export function updateRomanColumnWidget(rootEl, v, t) {
  if (!rootEl) return;
  const prevCheers = asNum(rootEl.dataset.cheers, 0);
  const prevGroans = asNum(rootEl.dataset.groans, 0);

  const height = deriveColumnHeight(v);
  const tier = deriveColumnTier(height, v && v.column_tier);
  const cheers = asNum(v && v.cheers, 0);
  const groans = asNum(v && v.groans, 0);
  const peak = Math.max(height, Math.round(asNum(v && v.peak_height, height)));
  const tierLabel = getTierLabel(tier, t);

  rootEl.dataset.tier = String(tier);
  rootEl.dataset.cheers = String(cheers);
  rootEl.dataset.groans = String(groans);
  rootEl.dataset.height = String(height);
  rootEl.dataset.peak = String(peak);

  const lift = rootEl.querySelector('.ss-col-lift');
  if (lift) {
    lift.style.transform = `translateY(${computeLiftY(height)}px)`;
  }
  const svg = rootEl.querySelector('.ss-roman-svg');
  if (svg) svg.setAttribute('aria-label', `${tierLabel} ${height}%`);

  const badge = rootEl.querySelector('.ss-col-tier-badge');
  if (badge) {
    badge.className = `ss-col-tier-badge is-tier-${tier}`;
    badge.textContent = tierLabel;
  }
  const numEl = rootEl.querySelector('.ss-col-height-num');
  if (numEl) numEl.textContent = `${height}%`;

  const cheerStat = rootEl.querySelector('.ss-col-stat.is-cheer');
  if (cheerStat) replaceChildrenSafe(cheerStat, iconLabel('cheer', String(cheers)));

  const groanStat = rootEl.querySelector('.ss-col-stat.is-groan');
  if (groanStat) replaceChildrenSafe(groanStat, iconLabel('groan', String(groans)));

  if (cheers > prevCheers) spawnBurst(rootEl, 'cheer', cheers - prevCheers);
  if (groans > prevGroans) spawnBurst(rootEl, 'groan', groans - prevGroans);
}

function buildSmoothCurvePath(pts) {
  if (!pts.length) return '';
  if (pts.length === 1) return `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const cx = (x0 + x1) / 2;
    d += ` C ${cx.toFixed(1)} ${y0.toFixed(1)}, ${cx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  return d;
}

export function buildReactionGraphCard(v, t) {
  const finalH = deriveColumnHeight(v);
  const rawTimeline = asArr(v && v.timeline)
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n))
    .map((n) => Math.max(0, Math.min(100, n)));

  const timeline = rawTimeline.length >= 2
    ? rawTimeline
    : rawTimeline.length === 1
      ? [35, Math.round((35 + rawTimeline[0]) / 2), rawTimeline[0]]
      : [35, Math.round((35 + finalH) / 2), finalH];

  const peakVal = Math.max(
    ...timeline,
    Math.min(100, Math.max(0, asNum(v && v.peak_height, finalH)))
  );
  const peakTier = deriveColumnTier(peakVal, v && v.peak_tier);
  const peakTierLabel = getTierLabel(peakTier, t);
  const cheers = asNum(v && v.cheers, 0);
  const groans = asNum(v && v.groans, 0);

  const W = 560;
  const H = 180;
  const padL = 38;
  const padR = 20;
  const padT = 24;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toX = (idx) => padL + (timeline.length <= 1 ? plotW / 2 : (idx / (timeline.length - 1)) * plotW);
  const toY = (val) => padT + ((100 - Math.max(0, Math.min(100, val))) / 100) * plotH;

  const pts = timeline.map((val, idx) => [toX(idx), toY(val)]);
  let peakIdx = 0;
  for (let i = 1; i < timeline.length; i++) {
    if (timeline[i] >= timeline[peakIdx]) peakIdx = i;
  }
  const [pkX, pkY] = pts[peakIdx];

  const linePath = buildSmoothCurvePath(pts);
  const areaPath = `${linePath} L ${pts[pts.length - 1][0].toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0][0].toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const areaGradId = nextId('area');
  const lineGradId = nextId('line');

  const thresholds = [20, 45, 70, 90].map((lvl) => {
    const y = toY(lvl);
    return svgEl('g', null,
      svgEl('line', {
        x1: padL, y1: y.toFixed(1), x2: W - padR, y2: y.toFixed(1),
        stroke: lvl === 90 ? 'rgba(253,224,71,0.45)' : 'rgba(255,255,255,0.16)',
        'stroke-width': 1.2,
        'stroke-dasharray': '5 5'
      }),
      svgEl('text', {
        x: padL - 7, y: (y + 3.5).toFixed(1),
        'text-anchor': 'end',
        fill: lvl === 90 ? '#fde047' : 'rgba(226,232,240,0.68)',
        'font-size': 10,
        'font-weight': 700,
        'font-family': 'Space Mono, monospace'
      }, `${lvl}`)
    );
  });

  const rawMarks = asArr(v && v.slide_marks);
  const slideMarks = rawMarks.length
    ? rawMarks.map((m) => Number(m)).filter((m) => Number.isFinite(m) && m >= 0 && m < timeline.length)
    : [];

  const markNodes = slideMarks.map((idx, mNum) => {
    const mx = toX(idx);
    const label = tf(t, 'ssSlideShort', `Slide ${mNum + 1}`, `Diapo ${mNum + 1}`, { n: mNum + 1 });
    return svgEl('g', null,
      svgEl('line', {
        x1: mx.toFixed(1), y1: padT, x2: mx.toFixed(1), y2: (padT + plotH).toFixed(1),
        stroke: 'rgba(56,189,248,0.48)',
        'stroke-width': 1.5,
        'stroke-dasharray': '4 4'
      }),
      svgEl('text', {
        x: mx.toFixed(1), y: (H - 10).toFixed(1),
        'text-anchor': 'middle',
        fill: '#7dd3fc',
        'font-size': 10,
        'font-weight': 700,
        'font-family': 'Fredoka, sans-serif'
      }, label)
    );
  });

  const peakLabel = tf(t, 'ssPeakBadge', `PEAK ${Math.round(peakVal)}%`, `PICO ${Math.round(peakVal)}%`, { n: Math.round(peakVal) });
  const badgeAnchor = pkX > W - 120 ? 'end' : (pkX < padL + 70 ? 'start' : 'middle');
  const badgeX = pkX > W - 120 ? pkX + 6 : (pkX < padL + 70 ? pkX - 6 : pkX);
  const badgeY = Math.max(14, pkY - 14);

  const graphSvg = svgEl('svg', {
    class: 'ss-graph-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': `${peakLabel} · ${peakTierLabel}`
  },
    svgEl('defs', null,
      svgEl('linearGradient', { id: areaGradId, x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#facc15', 'stop-opacity': '0.45' }),
        svgEl('stop', { offset: '55%', 'stop-color': '#10b981', 'stop-opacity': '0.24' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#0f172a', 'stop-opacity': '0.02' })
      ),
      svgEl('linearGradient', { id: lineGradId, x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#38bdf8' }),
        svgEl('stop', { offset: '55%', 'stop-color': '#34d399' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#facc15' })
      )
    ),
    svgEl('rect', { x: padL, y: padT, width: plotW, height: plotH, rx: 8, fill: 'rgba(15,23,42,0.52)', stroke: 'rgba(255,255,255,0.12)', 'stroke-width': 1.2 }),
    ...thresholds,
    ...markNodes,
    svgEl('path', { d: areaPath, fill: `url(#${areaGradId})` }),
    svgEl('path', { d: linePath, fill: 'none', stroke: `url(#${lineGradId})`, 'stroke-width': 3.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    svgEl('circle', { cx: pkX.toFixed(1), cy: pkY.toFixed(1), r: 10, fill: 'rgba(250,204,21,0.28)' }),
    svgEl('circle', { cx: pkX.toFixed(1), cy: pkY.toFixed(1), r: 5.5, fill: '#facc15', stroke: '#0f172a', 'stroke-width': 2.2 }),
    svgEl('text', {
      x: badgeX.toFixed(1), y: badgeY.toFixed(1),
      'text-anchor': badgeAnchor,
      fill: '#fef08a',
      stroke: '#0f172a',
      'stroke-width': 3,
      'paint-order': 'stroke',
      'font-size': 11.5,
      'font-weight': 800,
      'font-family': 'Space Mono, monospace'
    }, peakLabel)
  );

  return el('div', { class: 'ss-reaction-graph as-enter-placard' },
    el('div', { class: 'ss-graph-head' },
      el('span', { class: 'ss-graph-title' },
        iconLabel('slide_deck', tf(t, 'ssApprovalGraph', 'Audience Approval Timeline', 'Curva de Aprobación'))
      ),
      el('span', { class: `ss-col-tier-badge is-tier-${peakTier}`, text: `${tf(t, 'ssPeakTier', 'Peak', 'Pico')}: ${peakTierLabel}` })
    ),
    graphSvg,
    el('div', { class: 'ss-graph-legend' },
      el('span', { class: 'ss-graph-leg-item is-cheer' }, iconLabel('cheer', String(cheers))),
      el('span', { class: 'ss-graph-leg-item is-groan' }, iconLabel('groan', String(groans))),
      el('span', { class: 'ss-graph-leg-item is-peak', text: `${tf(t, 'ssPeakHeight', 'Peak', 'Pico')}: ${Math.round(peakVal)}%` })
    )
  );
}
