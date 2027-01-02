/* Party Pack Bend — Slide Sabotage Comedy Column (0..140, Tiers 0..5), Off-The-Charts Graph & Voter Awards (DOM/SVG only, zero emojis) */
import { el, svgEl, asStr, asNum, asArr, replaceChildrenSafe } from './dom.js';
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
  ['Cracked',        'Agrietada'],
  ['Steady',         'Firme'],
  ['Laurel',         'Laurel'],
  ['Golden',         'Dorada'],
  ['Olympian',       'Olímpica'],
  ['Off the Charts', 'Fuera de escala']
];

const MAX_SCALE = 140;

function tf(t, key, en, es, vars) {
  if (typeof t === 'function') {
    const res = t(key, vars);
    if (res && res !== key) return res;
  }
  let out = detectLang() === 'es' ? es : en;
  if (vars) {
    for (const [k, val] of Object.entries(vars)) {
      out = out.replaceAll(`{${k}}`, String(val));
    }
  }
  return out;
}

export function deriveColumnHeight(v) {
  if (v && v.column_height !== undefined && v.column_height !== null && Number.isFinite(Number(v.column_height))) {
    return Math.max(0, Math.min(MAX_SCALE, Math.round(Number(v.column_height))));
  }
  const cheers = asNum(v && v.cheers, 0);
  const groans = asNum(v && v.groans, 0);
  const raw = 35 + cheers * 9 - groans * 11;
  return Math.max(5, Math.min(MAX_SCALE, Math.round(raw)));
}

export function deriveColumnTier(height, explicitTier) {
  if (explicitTier !== undefined && explicitTier !== null && Number.isFinite(Number(explicitTier))) {
    return Math.max(0, Math.min(5, Math.round(Number(explicitTier))));
  }
  const h = Math.max(0, Math.min(MAX_SCALE, asNum(height, 0)));
  if (h < 20) return 0;
  if (h < 45) return 1;
  if (h < 70) return 2;
  if (h < 90) return 3;
  if (h <= 100) return 4;
  return 5;
}

function getTierLabel(tier, t) {
  const safe = Math.max(0, Math.min(5, tier));
  const fb = TIER_FALLBACKS[safe] || TIER_FALLBACKS[1];
  return tf(t, `ssTier${safe}`, fb[0], fb[1]);
}

function computeLiftY(height) {
  // 0 -> lowered into base (+148px), 100 -> ceiling (0px), 140 -> shoots 48px through ceiling (-48px)
  const clamped = Math.max(0, Math.min(MAX_SCALE, asNum(height, 35)));
  if (clamped <= 100) {
    return Math.round(((100 - clamped) / 100) * 148 * 10) / 10;
  }
  return Math.round(-((clamped - 100) / 40) * 48 * 10) / 10;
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
    const x1 = 90 + Math.cos(a) * 42;
    const y1 = 76 + Math.sin(a) * 42;
    const x2 = 90 + Math.cos(a) * (i % 2 === 0 ? 86 : 68);
    const y2 = 76 + Math.sin(a) * (i % 2 === 0 ? 86 : 68);
    lines.push(svgEl('line', {
      x1: x1.toFixed(1), y1: y1.toFixed(1),
      x2: x2.toFixed(1), y2: y2.toFixed(1),
      stroke: i % 2 === 0 ? '#fde047' : '#f59e0b',
      'stroke-width': i % 2 === 0 ? 4.5 : 2.8,
      'stroke-linecap': 'round'
    }));
  }
  return svgEl('g', { class: 'ss-col-rays', 'aria-hidden': 'true' },
    svgEl('circle', { cx: 90, cy: 76, r: 58, fill: 'rgba(253,224,71,0.18)' }),
    ...lines
  );
}

/* Stylized toga/laurel presenter bust sitting right atop the capital (expression reacts to tier 0..5) */
function buildPresenterBustSvg(presenterName) {
  const label = asStr(presenterName).trim();
  const initial = label ? label.charAt(0).toUpperCase() : '';
  return svgEl('g', { class: 'ss-col-bust', transform: 'translate(90 52)', 'aria-hidden': 'true' },
    // Mini shoulders / marble toga drape
    svgEl('path', {
      d: 'M -24 8 C -24 -6, -12 -12, 0 -12 C 12 -12, 24 -6, 24 8 Z',
      fill: '#f8fafc', stroke: '#1e293b', 'stroke-width': 2.2, 'stroke-linejoin': 'round'
    }),
    // Crimson/gold toga sash
    svgEl('path', {
      d: 'M -15 8 L 8 -10 L 14 -6 L -6 8 Z',
      fill: '#fbbf24', stroke: '#92400e', 'stroke-width': 1.2
    }),
    // Tiny initial medallion on chest
    initial ? svgEl('circle', { cx: 0, cy: 2, r: 6.5, fill: '#0f172a', stroke: '#fde047', 'stroke-width': 1.3 }) : null,
    initial ? svgEl('text', {
      x: 0, y: 5, 'text-anchor': 'middle', fill: '#fde047',
      'font-size': 8.2, 'font-weight': 900, 'font-family': 'Fredoka, sans-serif'
    }, initial) : null,
    // Head
    svgEl('circle', { cx: 0, cy: -24, r: 15, fill: '#fde68a', stroke: '#1e293b', 'stroke-width': 2.3 }),
    // Tiny laurel headband for tier 2+
    svgEl('g', { class: 'ss-bust-laurel' },
      svgEl('path', { d: 'M -15 -29 Q 0 -41 15 -29', fill: 'none', stroke: '#10b981', 'stroke-width': 3.5, 'stroke-linecap': 'round' }),
      svgEl('circle', { cx: -11, cy: -34, r: 2.2, fill: '#fde047' }),
      svgEl('circle', { cx: 0, cy: -37, r: 2.5, fill: '#fde047' }),
      svgEl('circle', { cx: 11, cy: -34, r: 2.2, fill: '#fde047' })
    ),
    // Tier 0: panicked sweat drops, wide eyes, wavy frown
    svgEl('g', { class: 'ss-bust-expr ss-bust-expr-0' },
      svgEl('path', { d: 'M -10 -31 L -4 -33 M 4 -33 L 10 -31', stroke: '#1e293b', 'stroke-width': 1.9, 'stroke-linecap': 'round' }),
      svgEl('circle', { cx: -5.5, cy: -26, r: 2.8, fill: '#ffffff', stroke: '#1e293b', 'stroke-width': 1.4 }),
      svgEl('circle', { cx: 5.5, cy: -26, r: 2.8, fill: '#ffffff', stroke: '#1e293b', 'stroke-width': 1.4 }),
      svgEl('circle', { cx: -5.5, cy: -26, r: 1.1, fill: '#0f172a' }),
      svgEl('circle', { cx: 5.5, cy: -26, r: 1.1, fill: '#0f172a' }),
      svgEl('path', { d: 'M -7 -16 Q -3.5 -20 0 -16 Q 3.5 -20 7 -16', fill: 'none', stroke: '#7f1d1d', 'stroke-width': 2.2, 'stroke-linecap': 'round' }),
      // Sweat drops
      svgEl('path', { d: 'M 18 -30 Q 22 -24 18 -22 Q 14 -24 18 -30 Z', fill: '#38bdf8', stroke: '#0c4a6e', 'stroke-width': 1.1 }),
      svgEl('path', { d: 'M -19 -24 Q -22 -19 -19 -17 Q -16 -19 -19 -24 Z', fill: '#38bdf8', stroke: '#0c4a6e', 'stroke-width': 1.1 })
    ),
    // Tier 1: stoic marble bust
    svgEl('g', { class: 'ss-bust-expr ss-bust-expr-1' },
      svgEl('line', { x1: -9, y1: -30, x2: -3, y2: -30, stroke: '#1e293b', 'stroke-width': 1.8, 'stroke-linecap': 'round' }),
      svgEl('line', { x1: 3, y1: -30, x2: 9, y2: -30, stroke: '#1e293b', 'stroke-width': 1.8, 'stroke-linecap': 'round' }),
      svgEl('circle', { cx: -5.5, cy: -25, r: 1.9, fill: '#0f172a' }),
      svgEl('circle', { cx: 5.5, cy: -25, r: 1.9, fill: '#0f172a' }),
      svgEl('line', { x1: -5, y1: -17, x2: 5, y2: -17, stroke: '#1e293b', 'stroke-width': 2, 'stroke-linecap': 'round' })
    ),
    // Tier 2: confident smirk
    svgEl('g', { class: 'ss-bust-expr ss-bust-expr-2' },
      svgEl('path', { d: 'M -9 -30 Q -6 -32 -3 -30 M 3 -31 Q 6 -33 9 -29', fill: 'none', stroke: '#1e293b', 'stroke-width': 1.8, 'stroke-linecap': 'round' }),
      svgEl('circle', { cx: -5.5, cy: -25, r: 2, fill: '#0f172a' }),
      svgEl('circle', { cx: 5.5, cy: -25, r: 2, fill: '#0f172a' }),
      svgEl('path', { d: 'M -5 -17 Q 2 -14 8 -20', fill: 'none', stroke: '#1e293b', 'stroke-width': 2.2, 'stroke-linecap': 'round' })
    ),
    // Tier 3: cool shades + big grin
    svgEl('g', { class: 'ss-bust-expr ss-bust-expr-3' },
      svgEl('rect', { x: -12, y: -30, width: 10, height: 6.5, rx: 1.8, fill: '#0f172a' }),
      svgEl('rect', { x: 2, y: -30, width: 10, height: 6.5, rx: 1.8, fill: '#0f172a' }),
      svgEl('line', { x1: -2, y1: -27, x2: 2, y2: -27, stroke: '#0f172a', 'stroke-width': 2.2 }),
      svgEl('line', { x1: -10, y1: -28.5, x2: -6, y2: -25, stroke: '#fef08a', 'stroke-width': 1.3 }),
      svgEl('line', { x1: 4, y1: -28.5, x2: 8, y2: -25, stroke: '#fef08a', 'stroke-width': 1.3 }),
      svgEl('path', { d: 'M -7 -17 Q 0 -10 7 -17 Z', fill: '#ffffff', stroke: '#1e293b', 'stroke-width': 1.6, 'stroke-linejoin': 'round' })
    ),
    // Tier 4: starry-eyed triumph
    svgEl('g', { class: 'ss-bust-expr ss-bust-expr-4' },
      svgEl('polygon', { points: '-6,-29 -4.7,-26.4 -1.8,-26 -3.9,-24 -3.4,-21.2 -6,-22.6 -8.6,-21.2 -8.1,-24 -10.2,-26 -7.3,-26.4', fill: '#f59e0b', stroke: '#78350f', 'stroke-width': 0.9 }),
      svgEl('polygon', { points: '6,-29 7.3,-26.4 10.2,-26 8.1,-24 8.6,-21.2 6,-22.6 3.4,-21.2 3.9,-24 1.8,-26 4.7,-26.4', fill: '#f59e0b', stroke: '#78350f', 'stroke-width': 0.9 }),
      svgEl('path', { d: 'M -8 -16 Q 0 -8 8 -16 Z', fill: '#ffffff', stroke: '#1e293b', 'stroke-width': 1.8, 'stroke-linejoin': 'round' })
    ),
    // Tier 5: blasting rocket-grin!
    svgEl('g', { class: 'ss-bust-expr ss-bust-expr-5' },
      svgEl('path', { d: 'M -9 -26 L -5 -30 L -1 -26 M 1 -26 L 5 -30 L 9 -26', fill: 'none', stroke: '#dc2626', 'stroke-width': 2.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
      svgEl('path', { d: 'M -9 -16 Q 0 -6 9 -16 Z', fill: '#fef08a', stroke: '#0f172a', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
      // Side flame sparks
      svgEl('path', { d: 'M -20 -36 L -26 -42 M 20 -36 L 26 -42 M 0 -42 L 0 -50', stroke: '#fde047', 'stroke-width': 2.8, 'stroke-linecap': 'round' })
    )
  );
}

function buildConfettiFlecks() {
  const specks = [
    [32, 68, '#f43f5e', 18], [148, 72, '#38bdf8', -24],
    [24, 108, '#fde047', 40], [156, 102, '#4ade80', -36],
    [40, 42, '#a78bfa', -15], [140, 40, '#fb923c', 22]
  ];
  return svgEl('g', { class: 'ss-col-confetti', 'aria-hidden': 'true' },
    specks.map(([x, y, fill, rot]) => svgEl('rect', {
      x, y, width: 7, height: 4, rx: 1, fill,
      transform: `rotate(${rot} ${x + 3} ${y + 2})`
    }))
  );
}

function buildRubbleAndTumbleweed() {
  return svgEl('g', { class: 'ss-col-rubble', 'aria-hidden': 'true' },
    // Cartoon dust puff
    svgEl('circle', { cx: 30, cy: 274, r: 10, fill: 'rgba(226,232,240,0.58)' }),
    svgEl('circle', { cx: 42, cy: 276, r: 7, fill: 'rgba(226,232,240,0.45)' }),
    // Chipped marble chunks
    svgEl('polygon', { points: '18,282 32,272 40,283', fill: '#cbd5e1', stroke: '#1e293b', 'stroke-width': 1.8, 'stroke-linejoin': 'round' }),
    svgEl('polygon', { points: '138,282 148,269 162,282', fill: '#94a3b8', stroke: '#1e293b', 'stroke-width': 1.8, 'stroke-linejoin': 'round' }),
    // Tiny comic tumbleweed rolling past
    svgEl('g', { class: 'ss-col-tumbleweed', transform: 'translate(148 266)' },
      svgEl('circle', { cx: 0, cy: 0, r: 9, fill: 'none', stroke: '#b45309', 'stroke-width': 2 }),
      svgEl('path', { d: 'M -8 -2 Q 0 6 8 -2 M -3 -8 Q 4 0 -4 8 M -6 5 L 6 -5', fill: 'none', stroke: '#92400e', 'stroke-width': 1.4, 'stroke-linecap': 'round' })
    )
  );
}

function buildCeilingShatter() {
  return svgEl('g', { class: 'ss-col-ceiling-shatter', 'aria-hidden': 'true' },
    // Broken ceiling bar fragments flying outward at y=98 (100% mark)
    svgEl('line', { x1: 8, y1: 98, x2: 42, y2: 92, stroke: '#fde047', 'stroke-width': 3.5, 'stroke-linecap': 'round' }),
    svgEl('line', { x1: 138, y1: 92, x2: 172, y2: 98, stroke: '#fde047', 'stroke-width': 3.5, 'stroke-linecap': 'round' }),
    svgEl('polygon', { points: '44,86 54,76 50,92', fill: '#fde047', stroke: '#0f172a', 'stroke-width': 1.4 }),
    svgEl('polygon', { points: '136,86 126,76 130,92', fill: '#fde047', stroke: '#0f172a', 'stroke-width': 1.4 }),
    svgEl('polygon', { points: '66,54 74,40 78,58', fill: '#fb7185', stroke: '#0f172a', 'stroke-width': 1.2 }),
    svgEl('polygon', { points: '114,54 106,40 102,58', fill: '#38bdf8', stroke: '#0f172a', 'stroke-width': 1.2 })
  );
}

function buildRocketTrails() {
  return svgEl('g', { class: 'ss-col-rocket-trails', 'aria-hidden': 'true' },
    svgEl('path', { d: 'M 42 250 L 42 120', stroke: '#fde047', 'stroke-width': 2.8, 'stroke-dasharray': '10 8', 'stroke-linecap': 'round' }),
    svgEl('path', { d: 'M 138 250 L 138 110', stroke: '#fb7185', 'stroke-width': 2.8, 'stroke-dasharray': '12 8', 'stroke-linecap': 'round' }),
    svgEl('circle', { cx: 34, cy: 134, r: 3.5, fill: '#fde047' }),
    svgEl('circle', { cx: 146, cy: 126, r: 4, fill: '#38bdf8' }),
    svgEl('circle', { cx: 90, cy: -8, r: 5, fill: '#fde047' })
  );
}

function setNodeVis(rootEl, sel, show, opacityOn = '1') {
  const n = rootEl.querySelector(sel);
  if (n) n.style.opacity = show ? opacityOn : '0';
}

function syncTierVisuals(rootEl, tier) {
  setNodeVis(rootEl, '.ss-col-rubble', tier === 0);
  setNodeVis(rootEl, '.ss-col-cracks', tier === 0);
  setNodeVis(rootEl, '.ss-col-laurel', tier >= 2);
  setNodeVis(rootEl, '.ss-bust-laurel', tier >= 2);
  setNodeVis(rootEl, '.ss-col-confetti', tier >= 2 && tier < 5);
  setNodeVis(rootEl, '.ss-col-gold-tint', tier >= 3, tier >= 4 ? '0.62' : '0.45');
  setNodeVis(rootEl, '.ss-col-rays', tier >= 3);
  setNodeVis(rootEl, '.ss-col-olympian', tier >= 4);
  setNodeVis(rootEl, '.ss-col-ceiling-shatter', tier >= 5);
  setNodeVis(rootEl, '.ss-col-rocket-trails', tier >= 5);

  for (let i = 0; i <= 5; i++) {
    setNodeVis(rootEl, `.ss-bust-expr-${i}`, tier === i);
  }

  const lift = rootEl.querySelector('.ss-col-lift');
  if (lift) {
    lift.style.transformOrigin = '90px 280px';
    lift.style.transition = 'transform 420ms cubic-bezier(0.22, 1.25, 0.36, 1)';
  }

  const stamp = rootEl.querySelector('.ss-off-charts-stamp');
  if (stamp) stamp.hidden = tier < 5;
}

function spawnBurst(rootEl, kind, count) {
  const burstHost = rootEl.querySelector('.ss-col-bursts');
  if (!burstHost) return;
  const maxPop = Math.min(3, Math.max(1, count));
  for (let i = 0; i < maxPop; i++) {
    if (burstHost.childNodes.length > 12) burstHost.removeChild(burstHost.firstChild);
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

function spawnVoterBubble(rootEl, lastReact) {
  const burstHost = rootEl.querySelector('.ss-col-bursts');
  if (!burstHost || !lastReact) return;
  if (burstHost.childNodes.length > 12) burstHost.removeChild(burstHost.firstChild);
  const rawKind = asStr(lastReact.kind).toLowerCase();
  const isCheer = rawKind === 'cheer' || (!rawKind && asNum(lastReact.delta, 1) >= 0);
  const name = asStr(lastReact.name || lastReact.player_name, '').trim().slice(0, 14);
  const jitter = ((Math.random() - 0.5) * 52).toFixed(0);
  const node = el('span', {
    class: `ss-col-burst ss-voter-bubble ${isCheer ? 'is-cheer' : 'is-groan'}`,
    style: { '--burst-x': `${jitter}px` },
    'aria-hidden': 'true'
  },
    iconSvg(isCheer ? 'cheer' : 'groan', { size: 13 }),
    name ? el('span', { class: 'ss-voter-bubble-name', text: name }) : null,
    el('span', { class: 'ss-voter-bubble-delta', text: isCheer ? '+1' : '-1' })
  );
  burstHost.appendChild(node);
  setTimeout(() => {
    if (node.parentNode) node.parentNode.removeChild(node);
  }, 1550);
}

export function buildRomanColumnWidget(v, t, opts = {}) {
  const height = deriveColumnHeight(v);
  const tier = deriveColumnTier(height, v && v.column_tier);
  const cheers = asNum(v && v.cheers, 0);
  const groans = asNum(v && v.groans, 0);
  const peak = Math.max(height, Math.round(asNum(v && v.peak_height, height)));
  const tierLabel = getTierLabel(tier, t);
  const presenterName = asStr(opts.presenterName || (v && v.presenter_name), '').trim();
  const presenterAvatarNode = opts && opts.presenterAvatarNode ? opts.presenterAvatarNode : null;
  const initLr = parseLastReact(v && v.last_react);
  const lastReactSeq = initLr ? asNum(initLr.seq, 0) : 0;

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
    // Tier 2..4 confetti flecks
    buildConfettiFlecks(),
    // Tier 4+ Olympian crown star & twin lightning accents
    svgEl('g', { class: 'ss-col-olympian', 'aria-hidden': 'true' },
      svgEl('polygon', {
        points: '90,-12 96,4 112,4 99,14 104,29 90,20 76,29 81,14 68,4 84,4',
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
    // Tier 3+ golden gilding tint overlay on shaft
    svgEl('rect', {
      class: 'ss-col-gold-tint',
      x: 56, y: 98, width: 68, height: 192,
      fill: `url(#${goldGradId})`,
      opacity: '0',
      'pointer-events': 'none'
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
      svgEl('rect', { x: 38, y: 60, width: 104, height: 14, rx: 4, fill: `url(#${shaftGradId})`, stroke: '#1e293b', 'stroke-width': 2.8 }),
      svgEl('path', {
        d: 'M 46,74 L 134,74 L 126,95 L 54,95 Z',
        fill: `url(#${goldGradId})`, stroke: '#1e293b', 'stroke-width': 2.4, 'stroke-linejoin': 'round'
      }),
      svgEl('circle', { cx: 46, cy: 84, r: 14, fill: `url(#${shaftGradId})`, stroke: '#1e293b', 'stroke-width': 2.6 }),
      svgEl('path', {
        d: 'M 46,75 A 9,9 0 1,1 38,85 A 5.5,5.5 0 1,1 48,86 A 2.5,2.5 0 1,1 44,83',
        fill: 'none', stroke: '#475569', 'stroke-width': 2.1, 'stroke-linecap': 'round'
      }),
      svgEl('circle', { cx: 134, cy: 84, r: 14, fill: `url(#${shaftGradId})`, stroke: '#1e293b', 'stroke-width': 2.6 }),
      svgEl('path', {
        d: 'M 134,75 A 9,9 0 1,0 142,85 A 5.5,5.5 0 1,0 132,86 A 2.5,2.5 0 1,0 136,83',
        fill: 'none', stroke: '#475569', 'stroke-width': 2.1, 'stroke-linecap': 'round'
      }),
      svgEl('ellipse', { cx: 74, cy: 84, rx: 5, ry: 6.5, fill: '#fef3c7', stroke: '#92400e', 'stroke-width': 1.4 }),
      svgEl('ellipse', { cx: 90, cy: 84, rx: 5.5, ry: 7, fill: '#fef3c7', stroke: '#92400e', 'stroke-width': 1.4 }),
      svgEl('ellipse', { cx: 106, cy: 84, rx: 5, ry: 6.5, fill: '#fef3c7', stroke: '#92400e', 'stroke-width': 1.4 })
    ),
    // Tier 2+ Laurel wreath (inner group absorbs CSS scale without wiping translate(90 80))
    svgEl('g', { class: 'ss-col-laurel', transform: 'translate(90 80)', 'aria-hidden': 'true' },
      svgEl('g', { class: 'ss-col-laurel-inner' },
        buildLaurelBranch(false),
        buildLaurelBranch(true)
      )
    ),
    // Funny Presenter Avatar Bust atop the capital
    buildPresenterBustSvg(presenterName)
  );
  liftGroup.style.transform = `translateY(${computeLiftY(height)}px)`;

  const colSvg = svgEl('svg', {
    viewBox: '0 -20 180 360',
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
        svgEl('rect', { x: -16, y: -70, width: 212, height: 358 })
      )
    ),
    // Subtle height ruler ticks behind column (100% emphasized as ceiling!)
    svgEl('g', { class: 'ss-col-ruler', 'aria-hidden': 'true' },
      [20, 45, 70, 90, 100].map((mark) => {
        const y = 98 + ((100 - mark) / 100) * 148;
        const isCeiling = mark === 100;
        return svgEl('g', null,
          svgEl('line', {
            x1: 8, y1: y.toFixed(1), x2: 172, y2: y.toFixed(1),
            stroke: isCeiling ? 'rgba(251,191,36,0.85)' : (mark === 90 ? 'rgba(253,224,71,0.45)' : 'rgba(255,255,255,0.2)'),
            'stroke-width': isCeiling ? 2.4 : 1.5,
            'stroke-dasharray': isCeiling ? '7 5' : '4 6'
          }),
          isCeiling ? svgEl('text', {
            x: 170, y: (y - 4).toFixed(1), 'text-anchor': 'end',
            fill: '#fde047', 'font-size': 10, 'font-weight': 900,
            'font-family': 'Space Mono, monospace'
          }, '100%') : null
        );
      })
    ),
    // Tier 5 upward rocket trails & shattered ceiling
    buildRocketTrails(),
    buildCeilingShatter(),
    // Clipped rising column + bust
    svgEl('g', { 'clip-path': `url(#${clipId})` }, liftGroup),
    // Tier 0 cracked rubble & tumbleweed at plinth base
    buildRubbleAndTumbleweed(),
    // Stepped marble plinth & torus moldings anchored at bottom
    svgEl('g', { class: 'ss-col-base' },
      svgEl('rect', { x: 46, y: 280, width: 88, height: 10, rx: 5, fill: `url(#${goldGradId})`, stroke: '#1e293b', 'stroke-width': 2.2 }),
      svgEl('rect', { x: 38, y: 289, width: 104, height: 13, rx: 5, fill: `url(#${plinthGradId})`, stroke: '#1e293b', 'stroke-width': 2.5 }),
      svgEl('rect', { x: 26, y: 301, width: 128, height: 16, rx: 4, fill: `url(#${plinthGradId})`, stroke: '#1e293b', 'stroke-width': 2.8 }),
      svgEl('rect', { x: 16, y: 316, width: 148, height: 18, rx: 4, fill: '#334155', stroke: '#0f172a', 'stroke-width': 3 })
    )
  );

  const offChartsStamp = el('span', {
    class: 'ss-off-charts-stamp',
    hidden: tier < 5,
    text: tf(t, 'ssOffCharts', 'OFF THE CHARTS!', '¡FUERA DE ESCALA!')
  });

  const presenterChip = (presenterAvatarNode || presenterName)
    ? el('div', { class: 'ss-col-presenter-chip' },
      presenterAvatarNode ? el('span', { class: 'ss-col-presenter-avatar' }, presenterAvatarNode) : null,
      presenterName ? el('span', { class: 'ss-col-presenter-name', text: presenterName }) : null
    )
    : null;

  const root = el('div', {
    id: 'ss-live-column-host',
    class: 'ss-roman-col',
    dataset: {
      tier: String(tier),
      cheers: String(cheers),
      groans: String(groans),
      height: String(height),
      peak: String(peak),
      lastReactSeq: String(lastReactSeq)
    }
  },
    el('div', { class: 'ss-col-stage' },
      offChartsStamp,
      colSvg,
      el('div', { class: 'ss-col-bursts', 'aria-hidden': 'true' })
    ),
    presenterChip,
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

  syncTierVisuals(root, tier);
  return root;
}

function parseLastReact(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') {
    return {
      pid: asStr(raw.pid || raw.player_id, ''),
      name: asStr(raw.name || raw.player_name, '').trim(),
      kind: asStr(raw.kind, '').toLowerCase(),
      delta: raw.delta !== undefined ? asNum(raw.delta, 0) : undefined,
      seq: asNum(raw.seq, 0)
    };
  }
  if (typeof raw === 'string' && raw.includes('|')) {
    const [pid = '', name = '', kind = '', seqStr = '0'] = raw.split('|');
    return {
      pid: pid.trim(),
      name: name.trim(),
      kind: kind.trim().toLowerCase(),
      delta: undefined,
      seq: asNum(seqStr, 0)
    };
  }
  return null;
}

export function updateRomanColumnWidget(rootEl, v, t, opts = {}) {
  if (!rootEl) return;
  const prevCheers = asNum(rootEl.dataset.cheers, 0);
  const prevGroans = asNum(rootEl.dataset.groans, 0);
  const prevSeq = asNum(rootEl.dataset.lastReactSeq, 0);
  const prevTier = asNum(rootEl.dataset.tier, 0);

  const height = deriveColumnHeight(v);
  const tier = deriveColumnTier(height, v && v.column_tier);
  const cheers = asNum(v && v.cheers, 0);
  const groans = asNum(v && v.groans, 0);
  const peak = Math.max(height, Math.round(asNum(v && v.peak_height, height)));
  const tierLabel = getTierLabel(tier, t);
  const lr = parseLastReact(v && v.last_react);
  const nextSeq = lr ? asNum(lr.seq, 0) : prevSeq;

  rootEl.dataset.tier = String(tier);
  rootEl.dataset.cheers = String(cheers);
  rootEl.dataset.groans = String(groans);
  rootEl.dataset.height = String(height);
  rootEl.dataset.peak = String(peak);
  rootEl.dataset.lastReactSeq = String(nextSeq);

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

  if (opts && opts.presenterName) {
    const pName = rootEl.querySelector('.ss-col-presenter-name');
    if (pName) pName.textContent = asStr(opts.presenterName);
  }

  syncTierVisuals(rootEl, tier);
  if (tier === 5 && prevTier < 5 && opts && typeof opts.onTier5 === 'function') {
    try { opts.onTier5(); } catch {}
  }

  // Named voter bubble when last_react.seq increments
  if (lr && nextSeq > prevSeq) {
    spawnVoterBubble(rootEl, lr);
  } else {
    if (cheers > prevCheers) spawnBurst(rootEl, 'cheer', cheers - prevCheers);
    if (groans > prevGroans) spawnBurst(rootEl, 'groan', groans - prevGroans);
  }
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

function trimCaption(raw, maxLen = 20) {
  const s = asStr(raw && typeof raw === 'object' ? (raw.caption || raw.text) : raw, '').trim();
  if (!s) return '';
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
}

export function buildReactionGraphCard(v, t, opts = {}) {
  const finalH = deriveColumnHeight(v);
  const rawTimeline = asArr(v && v.timeline)
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n))
    .map((n) => Math.max(0, Math.min(MAX_SCALE, n)));

  const timeline = rawTimeline.length >= 2
    ? rawTimeline
    : rawTimeline.length === 1
      ? [35, Math.round((35 + rawTimeline[0]) / 2), rawTimeline[0]]
      : [35, Math.round((35 + finalH) / 2), finalH];

  const peakVal = Math.max(
    ...timeline,
    Math.min(MAX_SCALE, Math.max(0, asNum(v && v.peak_height, finalH)))
  );
  const isOffCharts = peakVal > 100;
  const peakTier = deriveColumnTier(peakVal, v && v.peak_tier);
  const peakTierLabel = getTierLabel(peakTier, t);
  const cheers = asNum(v && v.cheers, 0);
  const groans = asNum(v && v.groans, 0);

  const W = 580;
  const H = 240;
  const padL = 48;
  const padR = 22;
  const padT = 28;
  const padB = 50;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toX = (idx) => padL + (timeline.length <= 1 ? plotW / 2 : (idx / (timeline.length - 1)) * plotW);
  const toY = (val) => padT + ((MAX_SCALE - Math.max(0, Math.min(MAX_SCALE, val))) / MAX_SCALE) * plotH;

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
  const hatchId = nextId('hatch');
  const ceilingY = toY(100);

  const thresholds = [20, 45, 70, 90, 100, 120, 140].map((lvl) => {
    const y = toY(lvl);
    const isCeil = lvl === 100;
    const isOver = lvl > 100;
    return svgEl('g', null,
      svgEl('line', {
        x1: padL, y1: y.toFixed(1), x2: W - padR, y2: y.toFixed(1),
        stroke: isCeil
          ? '#fde047'
          : (isOver ? 'rgba(251,146,60,0.28)' : (lvl === 90 ? 'rgba(253,224,71,0.35)' : 'rgba(255,255,255,0.14)')),
        'stroke-width': isCeil ? 2.4 : 1.1,
        'stroke-dasharray': isCeil ? '8 5' : '5 5'
      }),
      svgEl('text', {
        x: padL - 7, y: (y + 4).toFixed(1),
        'text-anchor': 'end',
        fill: isCeil ? '#fde047' : (isOver ? '#fdba74' : 'rgba(226,232,240,0.78)'),
        'font-size': isCeil ? 13 : 12,
        'font-weight': isCeil ? 900 : 700,
        'font-family': 'Space Mono, monospace'
      }, `${lvl}`)
    );
  });

  // Slide dividers + moment callouts (S1, S2, S3 + trimmed actual caption from v.slide_captions)
  const slideCaps = asArr(v && v.slide_captions);
  const rawMarks = asArr(v && v.slide_marks)
    .map((m) => Number(m))
    .filter((m) => Number.isFinite(m) && m >= 0 && m < timeline.length);

  let slideMarks = rawMarks;
  if (!slideMarks.length && slideCaps.length) {
    slideMarks = slideCaps.map((_, i) => Math.round((i / Math.max(1, slideCaps.length)) * (timeline.length - 1)));
  }

  const markNodes = slideMarks.map((idx, mNum) => {
    const mx = toX(idx);
    const shortTag = `S${mNum + 1}`;
    const cap = trimCaption(slideCaps[mNum], 16);
    const anchor = mx > W - 115 ? 'end' : (mx < padL + 65 ? 'start' : 'middle');
    return svgEl('g', { class: 'ss-slide-callout' },
      svgEl('line', {
        x1: mx.toFixed(1), y1: padT, x2: mx.toFixed(1), y2: (padT + plotH).toFixed(1),
        stroke: 'rgba(56,189,248,0.52)',
        'stroke-width': 1.5,
        'stroke-dasharray': '4 4'
      }),
      svgEl('rect', {
        x: (mx - 15).toFixed(1), y: (padT + plotH + 4).toFixed(1),
        width: 30, height: 18, rx: 4,
        fill: '#0284c7', stroke: '#0f172a', 'stroke-width': 1.4
      }),
      svgEl('text', {
        x: mx.toFixed(1), y: (padT + plotH + 17).toFixed(1),
        'text-anchor': 'middle',
        fill: '#f8fafc',
        'font-size': 12,
        'font-weight': 900,
        'font-family': 'Space Mono, monospace'
      }, shortTag),
      cap ? svgEl('text', {
        x: mx.toFixed(1), y: (H - 8).toFixed(1),
        'text-anchor': anchor,
        fill: '#bae6fd',
        'font-size': 12.5,
        'font-weight': 700,
        'font-family': 'Fredoka, sans-serif'
      }, cap) : null
    );
  });

  const peakLabel = isOffCharts
    ? `${tf(t, 'ssOffChartsShort', 'OVER 100!', '¡+100!')} ${Math.round(peakVal)}%`
    : tf(t, 'ssPeakBadge', `PEAK ${Math.round(peakVal)}%`, `PICO ${Math.round(peakVal)}%`, { n: Math.round(peakVal) });
  const badgeAnchor = pkX > W - 155 ? 'end' : (pkX < padL + 95 ? 'start' : 'middle');
  const badgeX = pkX > W - 155 ? pkX + 8 : (pkX < padL + 95 ? pkX - 8 : pkX);
  const badgeY = Math.max(17, pkY - 14);

  // Golden star burst when curve breaks above the 100% ceiling
  const starBurst = isOffCharts
    ? svgEl('g', { transform: `translate(${pkX.toFixed(1)} ${pkY.toFixed(1)})`, 'aria-hidden': 'true' },
      svgEl('polygon', {
        points: '0,-15 4,-5 14,-5 6,2 9,12 0,6 -9,12 -6,2 -14,-5 -4,-5',
        fill: '#fde047', stroke: '#92400e', 'stroke-width': 1.8, 'stroke-linejoin': 'round'
      })
    )
    : svgEl('circle', { cx: pkX.toFixed(1), cy: pkY.toFixed(1), r: 10, fill: 'rgba(250,204,21,0.28)' });

  const overZoneLabel = tf(t, 'ssOffChartsZone', 'OFF THE CHARTS!', '¡FUERA DE ESCALA!');

  const graphSvg = svgEl('svg', {
    class: 'ss-graph-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': `${peakLabel} · ${peakTierLabel}`
  },
    svgEl('defs', null,
      svgEl('linearGradient', { id: areaGradId, x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#fb7185', 'stop-opacity': '0.45' }),
        svgEl('stop', { offset: '30%', 'stop-color': '#facc15', 'stop-opacity': '0.42' }),
        svgEl('stop', { offset: '65%', 'stop-color': '#10b981', 'stop-opacity': '0.24' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#0f172a', 'stop-opacity': '0.02' })
      ),
      svgEl('linearGradient', { id: lineGradId, x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#38bdf8' }),
        svgEl('stop', { offset: '55%', 'stop-color': '#34d399' }),
        svgEl('stop', { offset: '82%', 'stop-color': '#facc15' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#fb7185' })
      ),
      svgEl('pattern', { id: hatchId, width: 10, height: 10, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(35)' },
        svgEl('rect', { width: 10, height: 10, fill: 'rgba(245,158,11,0.12)' }),
        svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 10, stroke: 'rgba(253,224,71,0.22)', 'stroke-width': 3 })
      )
    ),
    // Base chart area
    svgEl('rect', { x: padL, y: padT, width: plotW, height: plotH, rx: 8, fill: 'rgba(15,23,42,0.56)', stroke: 'rgba(255,255,255,0.14)', 'stroke-width': 1.2 }),
    // Shaded OFF THE CHARTS zone (100..140)
    svgEl('rect', { x: padL, y: padT, width: plotW, height: Math.max(0, ceilingY - padT).toFixed(1), rx: 6, fill: `url(#${hatchId})` }),
    svgEl('text', {
      x: (W - padR - 8).toFixed(1), y: (padT + 16).toFixed(1),
      'text-anchor': 'end',
      fill: 'rgba(253,224,71,0.92)',
      'font-size': 12,
      'font-weight': 900,
      'letter-spacing': '0.07em',
      'font-family': 'Space Mono, monospace'
    }, overZoneLabel),
    ...thresholds,
    ...markNodes,
    svgEl('path', { d: areaPath, fill: `url(#${areaGradId})` }),
    svgEl('path', { d: linePath, fill: 'none', stroke: `url(#${lineGradId})`, 'stroke-width': 3.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    starBurst,
    svgEl('circle', { cx: pkX.toFixed(1), cy: pkY.toFixed(1), r: 5.5, fill: '#facc15', stroke: '#0f172a', 'stroke-width': 2.2 }),
    svgEl('text', {
      x: badgeX.toFixed(1), y: badgeY.toFixed(1),
      'text-anchor': badgeAnchor,
      fill: '#fef08a',
      stroke: '#0f172a',
      'stroke-width': 3,
      'paint-order': 'stroke',
      'font-size': 14,
      'font-weight': 900,
      'font-family': 'Space Mono, monospace'
    }, peakLabel)
  );

  // Who Voted Breakdown Strip (.ss-voter-strip)
  const voterStats = asArr(v && v.voter_stats);
  const topFan = asStr(v && v.top_fan_name, '').trim();
  const topCritic = asStr(v && v.top_critic_name, '').trim();

  const voterStrip = (voterStats.length || topFan || topCritic)
    ? el('div', { class: 'ss-voter-strip' },
      (topFan || topCritic) ? el('div', { class: 'ss-voter-superlatives' },
        topFan ? el('span', { class: 'ss-super-badge is-fan' },
          iconLabel('star', `${tf(t, 'ssBiggestFan', 'Biggest Fan', 'Mayor fan')}: ${topFan}`)
        ) : null,
        topCritic ? el('span', { class: 'ss-super-badge is-critic' },
          iconLabel('groan', `${tf(t, 'ssToughestCritic', 'Toughest Critic', 'Crítico más duro')}: ${topCritic}`)
        ) : null
      ) : null,
      voterStats.length ? el('div', { class: 'ss-voter-pills' },
        voterStats.map((vs) => {
          const vName = asStr(vs && (vs.name || vs.player_name), '?');
          const vPlus = asNum(vs && (vs.cheers !== undefined ? vs.cheers : vs.plus), 0);
          const vMinus = asNum(vs && (vs.groans !== undefined ? vs.groans : vs.minus), 0);
          return el('span', { class: 'ss-voter-pill' },
            el('span', { class: 'ss-voter-pill-name', text: vName }),
            el('span', { class: 'ss-voter-pill-plus', text: `+${vPlus}` }),
            el('span', { class: 'ss-voter-pill-minus', text: `-${vMinus}` })
          );
        })
      ) : null
    )
    : null;

  // Animated Point-Award Ceremony Row (.ss-awards-ceremony)
  const hasAwards = v && (
    (v.presenter_pts !== undefined && v.presenter_pts !== null) ||
    (v.assistant_pts !== undefined && v.assistant_pts !== null)
  );
  const presenterName = asStr(opts.presenterName || (v && v.presenter_name), tf(t, 'ssPresenterRole', 'Presenter', 'Presentador'));
  const assistantName = asStr(opts.assistantName || (v && v.assistant_name), tf(t, 'ssAssistantRole', 'Assistant', 'Asistente'));
  const pPts = asNum(v && v.presenter_pts, 0);
  const aPts = asNum(v && v.assistant_pts, 0);

  const awardsCeremony = hasAwards
    ? el('div', { class: 'ss-awards-ceremony' },
      el('div', { class: 'ss-award-badge is-presenter as-enter-stamp' },
        iconSvg('mic_on', { size: 16 }),
        el('span', { class: 'ss-award-role', text: presenterName }),
        el('strong', { class: 'ss-award-pts', text: `+${pPts}` })
      ),
      el('div', { class: 'ss-award-badge is-assistant as-enter-stamp' },
        iconSvg('mask', { size: 16 }),
        el('span', { class: 'ss-award-role', text: assistantName }),
        el('strong', { class: 'ss-award-pts', text: `+${aPts}` })
      )
    )
    : null;

  return el('div', { class: `ss-reaction-graph as-enter-placard${isOffCharts ? ' is-off-charts' : ''}` },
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
    ),
    voterStrip,
    awardsCeremony
  );
}
