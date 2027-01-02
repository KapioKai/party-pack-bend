/* Party Pack Bend — 12 Bespoke Thematic Stage Transitions Engine (DOM/SVG only, zero emojis) */
import { el, svgEl, clearEl, asStr } from './dom.js';
import { createTranslator, GAME_META } from './i18n.js';
import { iconSvg } from './icons.js';

const SWAP_DELAY_MS = 320;
const END_DELAY_MS = 920;

let activeGen = 0;
let swapTimer = null;
let endTimer = null;
let svgUid = 0;

function nextId(prefix) {
  svgUid += 1;
  return `tr-${prefix}-${svgUid}`;
}

function detectLang(st) {
  const fromSt = asStr(st && st.lang).trim().toLowerCase();
  if (fromSt === 'es' || fromSt === 'en') return fromSt;
  if (typeof document !== 'undefined') {
    const docLang = asStr(document.documentElement && document.documentElement.lang).trim().toLowerCase();
    if (docLang.startsWith('es')) return 'es';
  }
  return 'en';
}

function tr(lang, en, es) {
  return lang === 'es' ? es : en;
}

const PHASE_LABELS = {
  lobby:           ['SHOWTIME', '¡A JUGAR!'],
  write:           ['WRITE', 'ESCRIBE'],
  create:          ['CLUE TIME', 'PISTA'],
  draw_champ:      ['CHAMPION', 'CAMPEÓN'],
  draw_challenger: ['CHALLENGER', 'RETADOR'],
  guess:           ['DIAL IN', 'AJUSTA'],
  vote:            ['VOTE', 'VOTA'],
  reveal:          ['REVEAL', 'REVELACIÓN'],
  pick_title:      ['KEYNOTE', 'PONENCIA'],
  present:         ['PRESENT', 'PRESENTA'],
  awards:          ['AWARDS', 'PREMIOS'],
  describe:        ['CLUES', 'PISTAS'],
  shop:            ['MARKET', 'TIANGUIS'],
  pitch:           ['PITCH', 'VENDE'],
  boomerang:       ['BOOMERANG', 'BUMERÁN'],
  place:           ['SORT!', '¡ORDENA!'],
  day:             ['DAY SHIFT', 'TURNO'],
  day_summary:     ['SUMMARY', 'RESUMEN'],
  clue:            ['STORY', 'CUENTO'],
  decoy:           ['DECOYS', 'SEÑUELOS'],
  pick_cat:        ['CATEGORY', 'CATEGORÍA'],
  answer:          ['SPRINT', 'CARRERA'],
  steal:           ['STEAL!', '¡ROBO!'],
  scores:          ['SCORES', 'MARCADOR'],
  finale:          ['FINALE', 'FINAL']
};

function getPhaseLabel(nextPhase, lang, t) {
  const key = asStr(nextPhase).trim().toLowerCase();
  const mapped = PHASE_LABELS[key];
  if (mapped) return tr(lang, mapped[0], mapped[1]);
  const i18nKey = `phase_${key}`;
  const translated = typeof t === 'function' ? t(i18nKey) : i18nKey;
  if (translated && translated !== i18nKey) return translated.toUpperCase();
  return tr(lang, 'NEXT', 'SIGUIENTE');
}

function getGameLabel(gid, lang) {
  const meta = GAME_META && GAME_META[gid];
  if (meta) return lang === 'es' ? asStr(meta.es || meta.en) : asStr(meta.en || meta.es);
  return 'TV SLOP';
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

function clearHost(host) {
  if (!host) return;
  clearEl(host);
  host.className = 'tv-stage-transition';
  host.removeAttribute('data-transition');
  host.setAttribute('aria-hidden', 'true');
}

export function cancelActiveTransition() {
  activeGen += 1;
  if (swapTimer !== null) {
    clearTimeout(swapTimer);
    swapTimer = null;
  }
  if (endTimer !== null) {
    clearTimeout(endTimer);
    endTimer = null;
  }
  if (typeof document !== 'undefined') {
    const host = document.getElementById('tv-stage-transition');
    if (host) clearHost(host);
  }
}

function buildCrestBadge(topLabel, subLabel, iconName = null, extraClass = '') {
  return el('div', { class: `tr-crest${extraClass ? ` ${extraClass}` : ''}` },
    iconName ? el('span', { class: 'tr-crest-ico', 'aria-hidden': 'true' }, iconSvg(iconName, { size: 22 })) : null,
    el('span', { class: 'tr-crest-kicker', text: subLabel }),
    el('strong', { class: 'tr-crest-title', text: topLabel })
  );
}

/* 1. Quip Clash — Velvet Theater Curtains */
function buildCurtainScene(gid, phaseLabel, gameLabel, isFallback = false) {
  const gradL = nextId('qc-l');
  const gradR = nextId('qc-r');
  const gradVal = nextId('qc-v');
  const c1 = isFallback ? '#1c1824' : '#7f1d1d';
  const c2 = isFallback ? '#2e253d' : '#b91c1c';
  const c3 = isFallback ? '#110e17' : '#450a0a';
  const gold = '#f59e0b';
  const goldHi = '#fde68a';

  const buildCurtainSvg = (gradId, flip = false) => {
    const folds = [];
    for (let i = 0; i < 6; i++) {
      const x = i * 90;
      folds.push(
        svgEl('rect', {
          x, y: 0, width: 90, height: 760,
          fill: i % 2 === 0 ? `url(#${gradId})` : c3,
          opacity: i % 2 === 0 ? '0.96' : '0.45'
        }),
        svgEl('path', {
          d: `M ${x + 18},0 Q ${x + 42},220 ${x + 14},440 Q ${x + 38},600 ${x + 22},740`,
          fill: 'none',
          stroke: 'rgba(0,0,0,0.28)',
          'stroke-width': 12
        }),
        svgEl('path', {
          d: `M ${x + 56},0 Q ${x + 70},240 ${x + 52},480 Q ${x + 68},630 ${x + 56},740`,
          fill: 'none',
          stroke: 'rgba(255,235,190,0.16)',
          'stroke-width': 6
        })
      );
    }
    const fringe = [];
    for (let fx = 0; fx < 540; fx += 18) {
      fringe.push(svgEl('rect', { x: fx, y: 718, width: 12, height: 34, rx: 4, fill: fx % 36 === 0 ? goldHi : gold }));
    }
    const edgeX = flip ? 0 : 526;
    return svgEl('svg', {
      viewBox: '0 0 540 760',
      preserveAspectRatio: 'none',
      class: 'tr-curtain-svg',
      'aria-hidden': 'true'
    },
      svgEl('defs', null,
        svgEl('linearGradient', { id: gradId, x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
          svgEl('stop', { offset: '0%', 'stop-color': c3 }),
          svgEl('stop', { offset: '45%', 'stop-color': c2 }),
          svgEl('stop', { offset: '100%', 'stop-color': c1 })
        )
      ),
      ...folds,
      svgEl('rect', { x: edgeX, y: 0, width: 14, height: 760, fill: gold }),
      svgEl('rect', { x: 0, y: 706, width: 540, height: 14, fill: gold }),
      ...fringe
    );
  };

  const valanceScallops = [];
  for (let i = 0; i < 8; i++) {
    const sx = i * 160;
    valanceScallops.push(
      svgEl('path', {
        d: `M ${sx},0 L ${sx + 160},0 L ${sx + 160},76 Q ${sx + 80},142 ${sx},76 Z`,
        fill: `url(#${gradVal})`,
        stroke: gold,
        'stroke-width': 5
      }),
      svgEl('circle', { cx: sx + 80, cy: 109, r: 9, fill: goldHi, stroke: '#11100f', 'stroke-width': 2.5 })
    );
  }

  return [
    el('div', { class: 'tr-curtain-l' }, buildCurtainSvg(gradL, false)),
    el('div', { class: 'tr-curtain-r' }, buildCurtainSvg(gradR, true)),
    el('div', { class: 'tr-curtain-valance' },
      svgEl('svg', { viewBox: '0 0 1280 140', preserveAspectRatio: 'none', class: 'tr-valance-svg', 'aria-hidden': 'true' },
        svgEl('defs', null,
          svgEl('linearGradient', { id: gradVal, x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
            svgEl('stop', { offset: '0%', 'stop-color': c3 }),
            svgEl('stop', { offset: '100%', 'stop-color': c2 })
          )
        ),
        ...valanceScallops
      )
    ),
    buildCrestBadge(phaseLabel, gameLabel, isFallback ? 'sparkle' : 'megaphone', isFallback ? 'tr-crest-marquee' : 'tr-crest-velvet')
  ];
}

/* 2. Bluffalo — 1970s CRT TV Shutter */
function buildBluffaloScene(phaseLabel, gameLabel) {
  const scanId = nextId('crt-scan');
  const makeScanSvg = () => svgEl('svg', { viewBox: '0 0 1280 380', preserveAspectRatio: 'none', class: 'tr-crt-svg', 'aria-hidden': 'true' },
    svgEl('defs', null,
      svgEl('pattern', { id: scanId, width: 8, height: 8, patternUnits: 'userSpaceOnUse' },
        svgEl('rect', { width: 8, height: 4, fill: 'rgba(251,191,36,0.06)' })
      )
    ),
    svgEl('rect', { width: 1280, height: 380, fill: '#120d0a' }),
    svgEl('rect', { width: 1280, height: 380, fill: `url(#${scanId})` })
  );

  return [
    el('div', { class: 'tr-crt-top' },
      makeScanSvg(),
      el('div', { class: 'tr-crt-ch' },
        el('span', { class: 'tr-crt-ch-dot', 'aria-hidden': 'true' }),
        el('span', { class: 'tr-crt-ch-text', text: 'CH-07' })
      )
    ),
    el('div', { class: 'tr-crt-bot' }, makeScanSvg()),
    el('div', { class: 'tr-crt-beam', 'aria-hidden': 'true' }),
    buildCrestBadge(phaseLabel, `${gameLabel} · CH-07`, 'star', 'tr-crest-crt')
  ];
}

/* 3. Doodle Duel — Arena Spotlights & Comic Halftone Slash */
function buildDoodleDuelScene(phaseLabel, gameLabel, lang) {
  const dotId = nextId('dd-ht');
  const shout = tr(lang, 'DING!', '¡DING!');
  return [
    el('div', { class: 'tr-dd-spot-l', 'aria-hidden': 'true' },
      svgEl('svg', { viewBox: '0 0 760 720', preserveAspectRatio: 'none', class: 'tr-spot-svg' },
        svgEl('polygon', { points: '-40,0 240,0 740,720 120,720', fill: 'rgba(56,189,248,0.42)' }),
        svgEl('polygon', { points: '40,0 160,0 560,720 300,720', fill: 'rgba(224,242,254,0.34)' })
      )
    ),
    el('div', { class: 'tr-dd-spot-r', 'aria-hidden': 'true' },
      svgEl('svg', { viewBox: '0 0 760 720', preserveAspectRatio: 'none', class: 'tr-spot-svg' },
        svgEl('polygon', { points: '520,0 800,0 640,720 20,720', fill: 'rgba(244,63,94,0.44)' }),
        svgEl('polygon', { points: '600,0 720,0 460,720 200,720', fill: 'rgba(255,228,230,0.32)' })
      )
    ),
    el('div', { class: 'tr-dd-slash', 'aria-hidden': 'true' },
      svgEl('svg', { viewBox: '0 0 1280 720', preserveAspectRatio: 'none', class: 'tr-slash-svg' },
        svgEl('defs', null,
          svgEl('pattern', { id: dotId, width: 16, height: 16, patternUnits: 'userSpaceOnUse' },
            svgEl('circle', { cx: 8, cy: 8, r: 3.4, fill: 'rgba(17,16,15,0.22)' })
          )
        ),
        svgEl('polygon', { points: '0,0 1280,0 1280,720 0,720', fill: '#181026', opacity: '0.86' }),
        svgEl('polygon', { points: '-80,580 1360,40 1360,260 -80,780', fill: '#facc15', stroke: '#11100f', 'stroke-width': 10 }),
        svgEl('polygon', { points: '-80,580 1360,40 1360,260 -80,780', fill: `url(#${dotId})` }),
        svgEl('polygon', { points: '-80,460 1360,-80 1360,30 -80,570', fill: '#ec4899', stroke: '#11100f', 'stroke-width': 8 })
      )
    ),
    buildCrestBadge(shout, `${gameLabel} · ${phaseLabel}`, 'sword', 'tr-crest-ring')
  ];
}

/* 4. Vibe Scale — Chalkboard Felt Eraser & Dust Puffs */
function buildVibeScaleScene(phaseLabel, gameLabel) {
  const puffs = [
    [180, 180, 88], [320, 310, 118], [520, 220, 96], [640, 400, 134],
    [820, 260, 110], [960, 430, 128], [1080, 190, 92], [410, 510, 108], [760, 540, 98]
  ];
  return [
    el('div', { class: 'tr-vs-veil', 'aria-hidden': 'true' }),
    el('div', { class: 'tr-vs-dust', 'aria-hidden': 'true' },
      svgEl('svg', { viewBox: '0 0 1280 720', preserveAspectRatio: 'xMidYMid slice', class: 'tr-dust-svg' },
        ...puffs.map(([cx, cy, r], i) => svgEl('circle', {
          cx, cy, r,
          fill: i % 2 === 0 ? 'rgba(248,250,252,0.72)' : 'rgba(226,232,240,0.52)',
          stroke: 'rgba(255,255,255,0.45)',
          'stroke-width': 3
        }))
      )
    ),
    el('div', { class: 'tr-vs-eraser', 'aria-hidden': 'true' },
      svgEl('svg', { viewBox: '0 0 280 120', class: 'tr-eraser-svg' },
        svgEl('rect', { x: 10, y: 12, width: 260, height: 62, rx: 12, fill: '#b45309', stroke: '#1c1917', 'stroke-width': 6 }),
        svgEl('rect', { x: 22, y: 22, width: 236, height: 18, rx: 6, fill: '#d97706', opacity: '0.75' }),
        svgEl('rect', { x: 10, y: 70, width: 260, height: 38, rx: 8, fill: '#334155', stroke: '#1c1917', 'stroke-width': 6 }),
        svgEl('line', { x1: 24, y1: 88, x2: 256, y2: 88, stroke: '#94a3b8', 'stroke-width': 4, 'stroke-dasharray': '14 10' })
      )
    ),
    buildCrestBadge(phaseLabel, gameLabel, 'palette', 'tr-crest-chalk')
  ];
}

/* 5. Slide Sabotage — 35mm Projector Iris / Shutter Blades */
function buildSlideSabotageScene(phaseLabel, gameLabel) {
  const brassId = nextId('ss-brass');
  const blades = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * 45) * (Math.PI / 180);
    const x1 = 160 + Math.cos(a) * 144;
    const y1 = 160 + Math.sin(a) * 144;
    const x2 = 160 + Math.cos(a + 0.95) * 46;
    const y2 = 160 + Math.sin(a + 0.95) * 46;
    blades.push(svgEl('line', { x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1), stroke: '#d97706', 'stroke-width': 4, opacity: '0.72' }));
  }
  return [
    el('div', { class: 'tr-ss-blade-l', 'aria-hidden': 'true' }),
    el('div', { class: 'tr-ss-blade-r', 'aria-hidden': 'true' }),
    el('div', { class: 'tr-ss-lens', 'aria-hidden': 'true' },
      svgEl('svg', { viewBox: '0 0 320 320', class: 'tr-lens-svg' },
        svgEl('defs', null,
          svgEl('linearGradient', { id: brassId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
            svgEl('stop', { offset: '0%', 'stop-color': '#fef08a' }),
            svgEl('stop', { offset: '50%', 'stop-color': '#d97706' }),
            svgEl('stop', { offset: '100%', 'stop-color': '#78350f' })
          )
        ),
        svgEl('circle', { cx: 160, cy: 160, r: 146, fill: 'rgba(15,23,42,0.88)', stroke: `url(#${brassId})`, 'stroke-width': 18 }),
        svgEl('circle', { cx: 160, cy: 160, r: 122, fill: 'none', stroke: '#fef3c7', 'stroke-width': 3, 'stroke-dasharray': '10 8', opacity: '0.55' }),
        ...blades,
        svgEl('circle', { cx: 160, cy: 160, r: 48, fill: '#0b1120', stroke: `url(#${brassId})`, 'stroke-width': 8 })
      )
    ),
    buildCrestBadge(phaseLabel, gameLabel, 'slide_deck', 'tr-crest-projector')
  ];
}

/* 6. Clue Babble — Spinning Spiral Vinyl Turntable Vortex */
function buildClueBabbleScene(phaseLabel, gameLabel) {
  const arcs = [];
  for (let r = 100; r <= 420; r += 36) {
    arcs.push(svgEl('circle', {
      cx: 450, cy: 450, r,
      fill: 'none',
      stroke: r % 72 === 0 ? 'rgba(16,185,129,0.52)' : 'rgba(255,255,255,0.14)',
      'stroke-width': r % 72 === 0 ? 5 : 2.5,
      'stroke-dasharray': r % 72 === 0 ? '140 60' : '220 90'
    }));
  }
  return [
    el('div', { class: 'tr-cb-disc', 'aria-hidden': 'true' },
      svgEl('svg', { viewBox: '0 0 900 900', class: 'tr-vinyl-svg' },
        svgEl('circle', { cx: 450, cy: 450, r: 440, fill: '#0f172a', stroke: '#10b981', 'stroke-width': 10 }),
        ...arcs,
        svgEl('path', {
          d: 'M450,450 m0,-28 a28,28 0 1,1 -0.1,0',
          fill: 'none', stroke: '#fde047', 'stroke-width': 4
        }),
        svgEl('circle', { cx: 450, cy: 450, r: 122, fill: '#059669', stroke: '#fef3c7', 'stroke-width': 6 }),
        svgEl('circle', { cx: 450, cy: 450, r: 96, fill: 'none', stroke: '#064e3b', 'stroke-width': 3, 'stroke-dasharray': '12 8' }),
        svgEl('circle', { cx: 450, cy: 450, r: 18, fill: '#0f172a', stroke: '#fde047', 'stroke-width': 4 })
      )
    ),
    buildCrestBadge(phaseLabel, gameLabel, 'refresh', 'tr-crest-vinyl')
  ];
}

/* 7. Flea Market — Circus Big-Top Awning & Auction Gavel */
function buildFleaMarketScene(phaseLabel, gameLabel, lang) {
  const stripes = [];
  const count = 12;
  const w = 1280 / count;
  for (let i = 0; i < count; i++) {
    const x = i * w;
    stripes.push(
      svgEl('rect', { x, y: 0, width: w + 1, height: 610, fill: i % 2 === 0 ? '#dc2626' : '#fef3c7' }),
      svgEl('circle', { cx: x + w / 2, cy: 610, r: w / 2, fill: i % 2 === 0 ? '#dc2626' : '#fef3c7', stroke: '#7f1d1d', 'stroke-width': 4 })
    );
  }
  return [
    el('div', { class: 'tr-fm-awning', 'aria-hidden': 'true' },
      svgEl('svg', { viewBox: '0 0 1280 720', preserveAspectRatio: 'none', class: 'tr-awning-svg' },
        ...stripes,
        svgEl('rect', { x: 0, y: 0, width: 1280, height: 22, fill: '#f59e0b' })
      )
    ),
    el('div', { class: 'tr-fm-gavel', 'aria-hidden': 'true' },
      svgEl('svg', { viewBox: '0 0 220 180', class: 'tr-gavel-svg' },
        svgEl('rect', { x: 30, y: 140, width: 160, height: 22, rx: 6, fill: '#78350f', stroke: '#11100f', 'stroke-width': 5 }),
        svgEl('g', { transform: 'rotate(-24 110 88)' },
          svgEl('rect', { x: 96, y: 60, width: 22, height: 96, rx: 6, fill: '#b45309', stroke: '#11100f', 'stroke-width': 5 }),
          svgEl('rect', { x: 54, y: 34, width: 106, height: 42, rx: 8, fill: '#92400e', stroke: '#11100f', 'stroke-width': 5 }),
          svgEl('rect', { x: 66, y: 34, width: 12, height: 42, fill: '#f59e0b' }),
          svgEl('rect', { x: 136, y: 34, width: 12, height: 42, fill: '#f59e0b' })
        )
      )
    ),
    buildCrestBadge(tr(lang, 'SOLD!', '¡VENDIDO!'), `${gameLabel} · ${phaseLabel}`, 'tag', 'tr-crest-market')
  ];
}

/* 8. Housemate Chaos — Reality-TV Viewfinder, VHS Band & Boomerang */
function buildHousemateChaosScene(phaseLabel, gameLabel) {
  return [
    el('div', { class: 'tr-hc-frame', 'aria-hidden': 'true' },
      el('span', { class: 'tr-hc-corner is-tl' }),
      el('span', { class: 'tr-hc-corner is-tr' }),
      el('span', { class: 'tr-hc-corner is-bl' }),
      el('span', { class: 'tr-hc-corner is-br' }),
      el('div', { class: 'tr-hc-rec' },
        el('span', { class: 'hc-rec-dot' }),
        el('span', { text: 'REC' })
      )
    ),
    el('div', { class: 'tr-hc-band', 'aria-hidden': 'true' }),
    el('div', { class: 'tr-hc-rang', 'aria-hidden': 'true' },
      svgEl('svg', { viewBox: '0 0 220 120', class: 'tr-rang-svg' },
        svgEl('path', {
          d: 'M18,92 Q62,8 198,28 Q166,78 96,68 Q56,64 18,92 Z',
          fill: '#fbbf24', stroke: '#1e1b4b', 'stroke-width': 6, 'stroke-linejoin': 'round'
        }),
        svgEl('path', {
          d: 'M48,74 Q88,36 168,38',
          fill: 'none', stroke: '#fef9c3', 'stroke-width': 5, 'stroke-linecap': 'round'
        })
      )
    ),
    buildCrestBadge(phaseLabel, gameLabel, 'camera', 'tr-crest-vhs')
  ];
}

/* 9. Sort Sprint — Hydraulic Steel Blast Doors with Hazard Stripes */
function buildSortSprintScene(phaseLabel, gameLabel) {
  const hazT = nextId('so-haz-t');
  const hazB = nextId('so-haz-b');
  const makeDoor = (patId, topDoor) => svgEl('svg', {
    viewBox: '0 0 1280 380', preserveAspectRatio: 'none', class: 'tr-door-svg', 'aria-hidden': 'true'
  },
    svgEl('defs', null,
      svgEl('pattern', { id: patId, width: 48, height: 48, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
        svgEl('rect', { width: 48, height: 48, fill: '#facc15' }),
        svgEl('rect', { width: 24, height: 48, fill: '#18181b' })
      )
    ),
    svgEl('rect', { width: 1280, height: 380, fill: '#334155' }),
    svgEl('rect', { x: 0, y: topDoor ? 0 : 120, width: 1280, height: 260, fill: '#1e293b', opacity: '0.62' }),
    svgEl('g', { stroke: '#0f172a', 'stroke-width': 3, opacity: '0.55' },
      svgEl('line', { x1: 220, y1: topDoor ? 20 : 64, x2: 220, y2: topDoor ? 316 : 360 }),
      svgEl('line', { x1: 640, y1: topDoor ? 20 : 64, x2: 640, y2: topDoor ? 316 : 360 }),
      svgEl('line', { x1: 1060, y1: topDoor ? 20 : 64, x2: 1060, y2: topDoor ? 316 : 360 }),
      svgEl('rect', { x: 250, y: topDoor ? 80 : 118, width: 150, height: 96, rx: 8, fill: '#0f172a', opacity: '0.26' }),
      svgEl('rect', { x: 880, y: topDoor ? 140 : 118, width: 150, height: 96, rx: 8, fill: '#0f172a', opacity: '0.26' })
    ),
    topDoor ? svgEl('g', { transform: 'translate(1100 130)' },
      svgEl('circle', { cx: 0, cy: 0, r: 34, fill: '#0f172a', stroke: '#94a3b8', 'stroke-width': 4 }),
      svgEl('path', { d: 'M-22,8 A24,24 0 0,1 22,8', fill: 'none', stroke: '#facc15', 'stroke-width': 5 }),
      svgEl('line', { x1: 0, y1: 6, x2: 15, y2: -14, stroke: '#f87171', 'stroke-width': 3.5, 'stroke-linecap': 'round' })
    ) : null,
    svgEl('rect', { x: 0, y: topDoor ? 326 : 0, width: 1280, height: 54, fill: `url(#${patId})` }),
    svgEl('line', { x1: 0, y1: topDoor ? 326 : 54, x2: 1280, y2: topDoor ? 326 : 54, stroke: '#09090b', 'stroke-width': 6 }),
    ...[64, 340, 640, 940, 1216].map((rx) => svgEl('circle', { cx: rx, cy: topDoor ? 36 : 344, r: 7, fill: '#94a3b8', stroke: '#0f172a', 'stroke-width': 2.5 })),
    svgEl('circle', { cx: 64, cy: topDoor ? 64 : 316, r: 10, fill: '#64748b', stroke: '#0f172a', 'stroke-width': 3 }),
    svgEl('circle', { cx: 1216, cy: topDoor ? 64 : 316, r: 10, fill: '#64748b', stroke: '#0f172a', 'stroke-width': 3 })
  );
  return [
    el('div', { class: 'tr-so-door-t' }, makeDoor(hazT, true)),
    el('div', { class: 'tr-so-door-b' }, makeDoor(hazB, false)),
    buildCrestBadge(phaseLabel, gameLabel, 'bolt', 'tr-crest-hazard')
  ];
}

/* 10. Chores From Hell — 1950s Atomic 8-Point Starburst Iris */
function buildChoresScene(phaseLabel, gameLabel) {
  const starPts = (outerR, innerR, spikes = 8) => {
    const pts = [];
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      pts.push(`${(200 + Math.cos(a) * r).toFixed(1)},${(200 + Math.sin(a) * r).toFixed(1)}`);
    }
    return pts.join(' ');
  };
  return [
    el('div', { class: 'tr-cfh-star', 'aria-hidden': 'true' },
      svgEl('svg', { viewBox: '0 0 400 400', class: 'tr-star-svg' },
        svgEl('polygon', { points: starPts(196, 86, 8), fill: '#0d9488', stroke: '#11100f', 'stroke-width': 6, 'stroke-linejoin': 'round' }),
        svgEl('g', { transform: 'rotate(22.5 200 200)' },
          svgEl('polygon', { points: starPts(152, 62, 8), fill: '#f97316', stroke: '#fef3c7', 'stroke-width': 5, 'stroke-linejoin': 'round' })
        ),
        svgEl('circle', { cx: 200, cy: 200, r: 44, fill: '#fef08a', stroke: '#11100f', 'stroke-width': 5 })
      )
    ),
    buildCrestBadge(phaseLabel, gameLabel, 'fire', 'tr-crest-atomic')
  ];
}

/* 11. Dream Deck — Starlit Midnight-Indigo Storybook Veil */
function buildDreamDeckScene(phaseLabel, gameLabel) {
  const skyId = nextId('ddk-sky');
  const stars = [
    [160, 140, 4], [290, 96, 3], [420, 180, 5], [560, 110, 3], [740, 150, 4],
    [910, 92, 5], [1080, 165, 3], [210, 520, 4], [380, 590, 3], [860, 540, 5], [1090, 490, 4]
  ];
  return [
    el('div', { class: 'tr-ddk-veil', 'aria-hidden': 'true' },
      svgEl('svg', { viewBox: '0 0 1280 720', preserveAspectRatio: 'xMidYMid slice', class: 'tr-dream-svg' },
        svgEl('defs', null,
          svgEl('radialGradient', { id: skyId, cx: '50%', cy: '45%', r: '70%' },
            svgEl('stop', { offset: '0%', 'stop-color': '#312e81' }),
            svgEl('stop', { offset: '65%', 'stop-color': '#1e1b4b' }),
            svgEl('stop', { offset: '100%', 'stop-color': '#09071a' })
          )
        ),
        svgEl('rect', { width: 1280, height: 720, fill: `url(#${skyId})` }),
        svgEl('polyline', {
          points: '160,140 290,96 420,180 560,110',
          fill: 'none', stroke: 'rgba(253,224,71,0.45)', 'stroke-width': 2, 'stroke-dasharray': '6 6'
        }),
        svgEl('polyline', {
          points: '740,150 910,92 1080,165',
          fill: 'none', stroke: 'rgba(253,224,71,0.45)', 'stroke-width': 2, 'stroke-dasharray': '6 6'
        }),
        ...stars.map(([cx, cy, r]) => svgEl('circle', { cx, cy, r, fill: '#fef08a', opacity: '0.88' })),
        svgEl('path', {
          d: 'M1050,240 A76,76 0 1,0 990,368 A58,58 0 1,1 1050,240 Z',
          fill: '#fde047', stroke: '#fef9c3', 'stroke-width': 3
        }),
        svgEl('rect', { x: 28, y: 28, width: 1224, height: 664, rx: 18, fill: 'none', stroke: '#f59e0b', 'stroke-width': 4, opacity: '0.55' })
      )
    ),
    buildCrestBadge(phaseLabel, gameLabel, 'moon', 'tr-crest-dream')
  ];
}

/* 12. Maratón — Papel Picado Garlands & Checkered Racing Flag */
function buildMaratonScene(phaseLabel, gameLabel) {
  const colors = ['#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#f97316', '#8b5cf6', '#ef4444'];
  const buildGarlandRow = (yOff, count) => {
    const out = [svgEl('path', { d: `M0,${yOff} Q640,${yOff + 58} 1280,${yOff}`, fill: 'none', stroke: '#fef3c7', 'stroke-width': 3 })];
    const step = 1280 / count;
    for (let i = 0; i < count; i++) {
      const x = i * step + 10;
      const w = step - 20;
      const sag = Math.sin(((i + 0.5) / count) * Math.PI) * 28;
      const y = yOff + sag;
      const col = colors[i % colors.length];
      out.push(
        svgEl('path', {
          d: `M${x},${y} L${x + w},${y} L${x + w},${y + 78} L${x + w * 0.75},${y + 64} L${x + w * 0.5},${y + 82} L${x + w * 0.25},${y + 64} L${x},${y + 78} Z`,
          fill: col, stroke: '#11100f', 'stroke-width': 2.5
        }),
        svgEl('polygon', {
          points: `${x + w * 0.5},${y + 18} ${x + w * 0.5 + 11},${y + 32} ${x + w * 0.5},${y + 46} ${x + w * 0.5 - 11},${y + 32}`,
          fill: '#fef3c7', opacity: '0.9'
        })
      );
    }
    return out;
  };

  const checks = [];
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 20; c++) {
      checks.push(svgEl('rect', {
        x: c * 64, y: r * 36, width: 64, height: 36,
        fill: (r + c) % 2 === 0 ? '#f8fafc' : '#11100f'
      }));
    }
  }

  return [
    el('div', { class: 'tr-mr-garlands', 'aria-hidden': 'true' },
      svgEl('svg', { viewBox: '0 0 1280 280', preserveAspectRatio: 'xMidYMin slice', class: 'tr-garlands-svg' },
        svgEl('rect', { x: 26, y: 0, width: 18, height: 280, fill: '#f59e0b', stroke: '#11100f', 'stroke-width': 3 }),
        svgEl('rect', { x: 1236, y: 0, width: 18, height: 280, fill: '#f59e0b', stroke: '#11100f', 'stroke-width': 3 }),
        ...buildGarlandRow(20, 12),
        ...buildGarlandRow(132, 10)
      )
    ),
    el('div', { class: 'tr-mr-flag', 'aria-hidden': 'true' },
      svgEl('svg', { viewBox: '0 0 1280 216', preserveAspectRatio: 'none', class: 'tr-flag-svg' },
        ...checks,
        svgEl('line', { x1: 0, y1: 0, x2: 1280, y2: 0, stroke: '#facc15', 'stroke-width': 8 })
      )
    ),
    buildCrestBadge(phaseLabel, gameLabel, 'runner', 'tr-crest-maraton')
  ];
}

function buildSceneNodes(gid, phaseLabel, gameLabel, lang) {
  switch (gid) {
    case 'quip_clash':       return buildCurtainScene(gid, phaseLabel, gameLabel, false);
    case 'bluffalo':         return buildBluffaloScene(phaseLabel, gameLabel);
    case 'doodle_duel':      return buildDoodleDuelScene(phaseLabel, gameLabel, lang);
    case 'vibe_scale':       return buildVibeScaleScene(phaseLabel, gameLabel);
    case 'slide_sabotage':   return buildSlideSabotageScene(phaseLabel, gameLabel);
    case 'clue_babble':      return buildClueBabbleScene(phaseLabel, gameLabel);
    case 'flea_market':      return buildFleaMarketScene(phaseLabel, gameLabel, lang);
    case 'housemate_chaos':  return buildHousemateChaosScene(phaseLabel, gameLabel);
    case 'sort_sprint':      return buildSortSprintScene(phaseLabel, gameLabel);
    case 'chores_from_hell': return buildChoresScene(phaseLabel, gameLabel);
    case 'dream_deck':       return buildDreamDeckScene(phaseLabel, gameLabel);
    case 'maraton':          return buildMaratonScene(phaseLabel, gameLabel);
    default:                 return buildCurtainScene(gid, phaseLabel, gameLabel, true);
  }
}

export function playStageTransition(gid, prevPhase, nextPhase, st, onMidpointSwap) {
  const safeSwap = typeof onMidpointSwap === 'function' ? onMidpointSwap : () => {};
  const host = typeof document !== 'undefined' ? document.getElementById('tv-stage-transition') : null;

  if (!host || prefersReducedMotion()) {
    cancelActiveTransition();
    safeSwap();
    return false;
  }

  // Cancel any prior overlapping transition timers cleanly
  if (swapTimer !== null) {
    clearTimeout(swapTimer);
    swapTimer = null;
  }
  if (endTimer !== null) {
    clearTimeout(endTimer);
    endTimer = null;
  }

  const gen = ++activeGen;
  const safeGid = asStr(gid, 'lobby').trim().toLowerCase().replace(/[^a-z0-9_]/g, '') || 'lobby';
  const lang = detectLang(st);
  const t = createTranslator(() => lang);
  const phaseLabel = getPhaseLabel(nextPhase, lang, t);
  const gameLabel = getGameLabel(safeGid, lang);

  clearEl(host);
  host.className = `tv-stage-transition is-active tr-game-${safeGid}`;
  host.setAttribute('data-transition', safeGid);
  host.setAttribute('aria-hidden', 'true');

  const sceneNodes = buildSceneNodes(safeGid, phaseLabel, gameLabel, lang);
  sceneNodes.forEach((node) => {
    if (node) host.appendChild(node);
  });

  // Trigger a fresh layout tick so CSS transitions/keyframes always restart cleanly
  void host.offsetWidth;

  let swapped = false;
  swapTimer = setTimeout(() => {
    swapTimer = null;
    if (gen !== activeGen) return;
    swapped = true;
    try {
      safeSwap();
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[transitions] midpoint swap error', err);
      }
    }
  }, SWAP_DELAY_MS);

  endTimer = setTimeout(() => {
    endTimer = null;
    if (gen !== activeGen) return;
    if (!swapped) {
      swapped = true;
      safeSwap();
    }
    clearHost(host);
  }, END_DELAY_MS);

  return true;
}
