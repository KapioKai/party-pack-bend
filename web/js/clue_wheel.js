/* Party Pack Bend — Clue Babble Archimedean Spiral Wheel (TV Stage) */
import { el, svgEl, asArr, asStr, asNum, replaceChildrenSafe } from './dom.js';
import { iconSvg, buildAvatarFallbackSvg } from './icons.js';

const SVG_W = 1160;
const SVG_H = 500;
const HUB_CX = 580; // 50%
const HUB_CY = 236; // centered cleanly inside 0..500

const FALLBACK_SPIRAL_SLOTS = [
  { slot: 0, x_pm: 500, y_pm: 120, rot: 0, scale: 100, ring: 0 },
  { slot: 1, x_pm: 760, y_pm: 230, rot: 4, scale: 98, ring: 1 },
  { slot: 2, x_pm: 825, y_pm: 385, rot: 6, scale: 96, ring: 1 },
  { slot: 3, x_pm: 735, y_pm: 565, rot: -4, scale: 95, ring: 1 },
  { slot: 4, x_pm: 500, y_pm: 625, rot: 2, scale: 95, ring: 1 },
  { slot: 5, x_pm: 265, y_pm: 565, rot: 4, scale: 95, ring: 1 },
  { slot: 6, x_pm: 175, y_pm: 385, rot: -6, scale: 96, ring: 1 },
  { slot: 7, x_pm: 240, y_pm: 230, rot: -4, scale: 96, ring: 2 },
  { slot: 8, x_pm: 865, y_pm: 245, rot: 5, scale: 90, ring: 2 },
  { slot: 9, x_pm: 880, y_pm: 525, rot: -5, scale: 90, ring: 2 },
  { slot: 10, x_pm: 665, y_pm: 725, rot: 3, scale: 88, ring: 2 },
  { slot: 11, x_pm: 335, y_pm: 725, rot: -3, scale: 88, ring: 2 },
  { slot: 12, x_pm: 120, y_pm: 525, rot: 5, scale: 88, ring: 3 },
  { slot: 13, x_pm: 135, y_pm: 250, rot: -5, scale: 88, ring: 3 },
  { slot: 14, x_pm: 835, y_pm: 740, rot: -4, scale: 84, ring: 3 },
  { slot: 15, x_pm: 500, y_pm: 815, rot: 0, scale: 85, ring: 3 },
  { slot: 16, x_pm: 165, y_pm: 740, rot: 4, scale: 84, ring: 3 },
  { slot: 17, x_pm: 680, y_pm: 875, rot: -2, scale: 82, ring: 3 }
];

const PLAYER_FALLBACK_COLORS = [
  '#22d3ee', '#fb7185', '#fbbf24', '#34d399', '#a78bfa', '#f472b6', '#38bdf8', '#fb923c'
];

function getSpiralLayout(clueCount, guessCount, ctx) {
  const getBendUI = ctx && ctx.getBendUI;
  if (typeof getBendUI === 'function') {
    try {
      const bend = getBendUI();
      if (bend && typeof bend.clue_spiral_layout === 'function') {
        const raw = bend.clue_spiral_layout(clueCount | 0, guessCount | 0);
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0].x_pm === 'number') {
          return parsed;
        }
      }
    } catch {}
  }
  return FALLBACK_SPIRAL_SLOTS;
}

function getLang(ctx) {
  return ctx && ctx.app && ctx.app.lang === 'es' ? 'es' : 'en';
}

function translate(ctx, key, fallbackEn, fallbackEs, vars) {
  const lang = getLang(ctx);
  if (ctx && typeof ctx.t === 'function') {
    const out = ctx.t(key, vars);
    if (out && out !== key) return out;
  }
  let res = lang === 'es' ? fallbackEs : fallbackEn;
  if (vars) {
    for (const [k, val] of Object.entries(vars)) {
      res = res.replaceAll(`{${k}}`, String(val));
    }
  }
  return res;
}

function findPlayerByName(st, name, pid) {
  const players = asArr(st && st.players);
  if (pid) {
    const byId = players.find((p) => asStr(p.id) === asStr(pid));
    if (byId) return byId;
  }
  const needle = asStr(name).trim().toLowerCase();
  if (!needle) return null;
  return players.find((p) => asStr(p.name).trim().toLowerCase() === needle) || null;
}

function hashColor(name) {
  const s = asStr(name, '?');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return PLAYER_FALLBACK_COLORS[h % PLAYER_FALLBACK_COLORS.length];
}

function buildSpiralBackdropSvg() {
  const wedgeGroup = svgEl('g', { class: 'cb-wheel-wedges', opacity: '0.28' });
  const wedgeCount = 16;
  const rxOuter = 540;
  const ryOuter = 218;
  for (let i = 0; i < wedgeCount; i++) {
    if (i % 2 !== 0) continue;
    const a0 = (i / wedgeCount) * Math.PI * 2 - Math.PI / 2;
    const a1 = ((i + 1) / wedgeCount) * Math.PI * 2 - Math.PI / 2;
    const x0 = HUB_CX + Math.cos(a0) * rxOuter;
    const y0 = Math.max(20, Math.min(480, HUB_CY + Math.sin(a0) * ryOuter));
    const x1 = HUB_CX + Math.cos(a1) * rxOuter;
    const y1 = Math.max(20, Math.min(480, HUB_CY + Math.sin(a1) * ryOuter));
    wedgeGroup.appendChild(svgEl('path', {
      d: `M${HUB_CX},${HUB_CY} L${x0.toFixed(1)},${y0.toFixed(1)} A${rxOuter},${ryOuter} 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)} Z`,
      fill: i % 4 === 0 ? 'url(#cb-wedge-teal)' : 'url(#cb-wedge-gold)'
    }));
  }

  const ringGroup = svgEl('g', { class: 'cb-wheel-rings', fill: 'none' },
    svgEl('ellipse', {
      cx: HUB_CX, cy: HUB_CY, rx: 160, ry: 76,
      stroke: 'rgba(251, 191, 36, 0.38)', 'stroke-width': 2.2, 'stroke-dasharray': '8 7'
    }),
    svgEl('ellipse', {
      cx: HUB_CX, cy: HUB_CY, rx: 320, ry: 132,
      stroke: 'rgba(45, 212, 191, 0.34)', 'stroke-width': 2.2, 'stroke-dasharray': '12 9'
    }),
    svgEl('ellipse', {
      cx: HUB_CX, cy: HUB_CY, rx: 472, ry: 184,
      stroke: 'rgba(253, 224, 71, 0.25)', 'stroke-width': 2, 'stroke-dasharray': '16 12'
    }),
    svgEl('ellipse', {
      cx: HUB_CX, cy: HUB_CY, rx: 536, ry: 212,
      stroke: 'rgba(251, 191, 36, 0.22)', 'stroke-width': 3
    })
  );

  // Outer turntable radial tick marks (strictly inside viewBox)
  const tickGroup = svgEl('g', { class: 'cb-wheel-ticks' });
  const tickCount = 60;
  for (let i = 0; i < tickCount; i++) {
    const a = (i / tickCount) * Math.PI * 2;
    const isMajor = i % 5 === 0;
    const rxIn = isMajor ? 506 : 518;
    const ryIn = isMajor ? 196 : 202;
    const rxOut = 532;
    const ryOut = 210;
    tickGroup.appendChild(svgEl('line', {
      x1: (HUB_CX + Math.cos(a) * rxIn).toFixed(1),
      y1: (HUB_CY + Math.sin(a) * ryIn).toFixed(1),
      x2: (HUB_CX + Math.cos(a) * rxOut).toFixed(1),
      y2: (HUB_CY + Math.sin(a) * ryOut).toFixed(1),
      stroke: isMajor ? 'rgba(253, 224, 71, 0.65)' : 'rgba(94, 234, 212, 0.32)',
      'stroke-width': isMajor ? 2.6 : 1.4,
      'stroke-linecap': 'round'
    }));
  }

  // Continuous golden-teal descending Archimedean spiral ribbon (clamped to [28, 472])
  const spiralPts = [];
  const totalSteps = 128;
  const startAngle = -Math.PI / 2;
  const totalTurns = 2.08;
  for (let i = 0; i <= totalSteps; i++) {
    const u = i / totalSteps;
    const ang = startAngle + u * Math.PI * 2 * totalTurns;
    const rx = 148 + u * 380;
    const ry = 85 + u * 112;
    const cyDrift = u * 26;
    const px = HUB_CX + Math.cos(ang) * rx;
    const py = Math.max(28, Math.min(472, HUB_CY + cyDrift + Math.sin(ang) * ry));
    spiralPts.push({ x: px, y: py, u });
  }
  const spiralD = spiralPts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  // Decorative directional chevrons along the spiral ribbon
  const chevronGroup = svgEl('g', { class: 'cb-spiral-chevrons' });
  const chevronFracs = [0.09, 0.24, 0.4, 0.56, 0.72, 0.88];
  for (const frac of chevronFracs) {
    const idx = Math.max(1, Math.min(totalSteps - 1, Math.round(frac * totalSteps)));
    const pPrev = spiralPts[idx - 1];
    const pCur = spiralPts[idx];
    const pNext = spiralPts[idx + 1];
    const deg = Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x) * (180 / Math.PI);
    chevronGroup.appendChild(svgEl('g', {
      transform: `translate(${pCur.x.toFixed(1)} ${pCur.y.toFixed(1)}) rotate(${deg.toFixed(1)})`
    },
      svgEl('path', {
        d: 'M-8,-7 L2,0 L-8,7',
        fill: 'none',
        stroke: '#121024',
        'stroke-width': 6,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        opacity: '0.65'
      }),
      svgEl('path', {
        d: 'M-8,-7 L2,0 L-8,7',
        fill: 'none',
        stroke: frac < 0.45 ? '#fde047' : '#5eead4',
        'stroke-width': 2.8,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      })
    ));
  }

  return svgEl('svg', {
    viewBox: `0 0 ${SVG_W} ${SVG_H}`,
    preserveAspectRatio: 'xMidYMid meet',
    class: 'cb-wheel-svg',
    'aria-hidden': 'true'
  },
    svgEl('defs', null,
      svgEl('linearGradient', { id: 'cb-spiral-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#fde047' }),
        svgEl('stop', { offset: '42%', 'stop-color': '#f59e0b' }),
        svgEl('stop', { offset: '75%', 'stop-color': '#14b8a6' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#22d3ee' })
      ),
      svgEl('radialGradient', { id: 'cb-hub-glow', cx: '50%', cy: '39%', r: '46%' },
        svgEl('stop', { offset: '0%', 'stop-color': 'rgba(251, 191, 36, 0.24)' }),
        svgEl('stop', { offset: '50%', 'stop-color': 'rgba(20, 184, 166, 0.14)' }),
        svgEl('stop', { offset: '100%', 'stop-color': 'rgba(15, 23, 42, 0)' })
      ),
      svgEl('linearGradient', { id: 'cb-wedge-teal', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': 'rgba(45, 212, 191, 0.36)' }),
        svgEl('stop', { offset: '100%', 'stop-color': 'rgba(15, 23, 42, 0.04)' })
      ),
      svgEl('linearGradient', { id: 'cb-wedge-gold', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': 'rgba(251, 191, 36, 0.32)' }),
        svgEl('stop', { offset: '100%', 'stop-color': 'rgba(15, 23, 42, 0.04)' })
      )
    ),
    svgEl('rect', { x: 0, y: 0, width: SVG_W, height: SVG_H, rx: 28, fill: 'url(#cb-hub-glow)' }),
    wedgeGroup,
    ringGroup,
    tickGroup,
    svgEl('path', {
      d: spiralD, fill: 'none', stroke: '#0f172a', 'stroke-width': 18,
      'stroke-linecap': 'round', opacity: '0.52'
    }),
    svgEl('path', {
      d: spiralD, fill: 'none', stroke: 'url(#cb-spiral-grad)', 'stroke-width': 10,
      'stroke-linecap': 'round', opacity: '0.82'
    }),
    svgEl('path', {
      d: spiralD, fill: 'none', stroke: '#fef9c3', 'stroke-width': 2.2,
      'stroke-dasharray': '10 14', 'stroke-linecap': 'round', opacity: '0.78',
      class: 'cb-spiral-dash'
    }),
    chevronGroup
  );
}

function buildHubAvatar(presenterPlayer, presenterName, ctx) {
  if (presenterPlayer && ctx && typeof ctx.buildAvatarDot === 'function') {
    try {
      const av = ctx.buildAvatarDot(presenterPlayer, 'cb-hub-avatar');
      if (av) return av;
    } catch {}
  }
  const color = (presenterPlayer && asStr(presenterPlayer.color)) || hashColor(presenterName);
  const svg = buildAvatarFallbackSvg(presenterName || '?', color);
  svg.classList.add('cb-hub-avatar-svg');
  svg.setAttribute('width', '44');
  svg.setAttribute('height', '44');
  return el('span', { class: 'cb-hub-avatar is-fallback' }, svg);
}

function buildHubEl(v, st, ctx) {
  const presenterName = asStr(v && v.presenter_name, '?');
  const presenterPlayer = findPlayerByName(st, presenterName, v && v.presenter_id);
  const catText = asStr(v && v.category, '—');
  const cluesCount = asArr(v && v.clues).length;
  const guessesCount = asArr(v && v.guesses).length;

  const avatarSlot = el('div', { class: 'cb-hub-avatar-slot', dataset: { pname: presenterName } },
    buildHubAvatar(presenterPlayer, presenterName, ctx)
  );
  const nameEl = el('div', { class: 'cb-hub-name', text: presenterName });
  const catEl = el('span', { class: 'pill pill-teal cb-hub-cat', text: catText });
  const clueVal = el('span', { class: 'cb-count-val', text: String(cluesCount) });
  const guessVal = el('span', { class: 'cb-count-val', text: String(guessesCount) });

  const tempCue = asStr(v && v.temp_cue).toLowerCase();
  const tempSeq = asNum(v && v.temp_seq, 0);
  const tempLabel = tempCue === 'hot'
    ? translate(ctx, 'cbHot', 'Hot', 'Caliente')
    : tempCue === 'close'
      ? translate(ctx, 'cbClose', 'Close', 'Tibio')
      : tempCue === 'cold'
        ? translate(ctx, 'cbCold', 'Cold', 'Frío')
        : '';
  const tempEl = el('span', {
    class: `cb-temp-pill${tempCue ? ` is-${tempCue}` : ''}`,
    hidden: !tempLabel,
    text: tempLabel
  });

  return el('div', { class: 'cb-wheel-hub', dataset: { pname: presenterName, tempSeq: String(tempSeq) } },
    avatarSlot,
    nameEl,
    catEl,
    tempEl,
    el('div', { class: 'cb-hub-counts', role: 'status', 'aria-live': 'polite' },
      el('span', {
        class: 'cb-hub-count is-clues',
        title: translate(ctx, 'cbCluesTitle', 'Clues', 'Pistas')
      }, iconSvg('megaphone', { size: 14, className: 'cb-hub-ico' }), clueVal),
      el('span', {
        class: 'cb-hub-count is-guesses',
        title: translate(ctx, 'cbGuessesTitle', 'Guesses', 'Intentos')
      }, iconSvg('bolt', { size: 14, className: 'cb-hub-ico' }), guessVal)
    )
  );
}

function composeSpiralEntries(v, st, ctx) {
  const rawClues = asArr(v && v.clues);
  const rawGuesses = asArr(v && v.guesses);
  const entries = [];

  if (rawClues.length === 0) {
    const waiting = translate(ctx, 'cbNoCluesYet', 'Waiting for the first clue...', 'Esperando la primera pista...');
    entries.push({
      slot: 0,
      kind: 'empty',
      isHero: true,
      clueNum: 0,
      text: waiting,
      name: '',
      color: ''
    });
  } else {
    // Slot 0 = newest clue (Hero spotlight)
    entries.push({
      slot: 0,
      kind: 'clue',
      isHero: true,
      clueNum: rawClues.length,
      text: asStr(rawClues[rawClues.length - 1]),
      name: asStr(v && v.presenter_name),
      color: '#fbbf24'
    });
  }

  // Up to 5 remaining recent clues (newest first) + up to 12 newest guesses
  const remClues = rawClues
    .slice(0, Math.max(0, rawClues.length - 1))
    .map((txt, idx) => ({ txt, num: idx + 1 }))
    .reverse()
    .slice(0, 5);
  const recentGuesses = rawGuesses.slice().reverse().slice(0, 12);

  const mixed = [];
  let ci = 0;
  let gi = 0;
  // Interleave guesses & remaining clues so inner spiral always feels lively & current
  while ((ci < remClues.length || gi < recentGuesses.length) && mixed.length < 17) {
    if (ci < remClues.length) {
      mixed.push({
        kind: 'clue',
        isHero: false,
        clueNum: remClues[ci].num,
        text: asStr(remClues[ci].txt),
        name: asStr(v && v.presenter_name),
        color: '#fbbf24'
      });
      ci++;
    }
    for (let k = 0; k < 2 && gi < recentGuesses.length && mixed.length < 17; k++) {
      const g = recentGuesses[gi];
      const pName = asStr(g && g.player_name, '?');
      const matched = findPlayerByName(st, pName, g && g.player_id);
      const pColor = (matched && asStr(matched.color)) || asStr(g && g.color) || hashColor(pName);
      mixed.push({
        kind: 'guess',
        isHero: false,
        clueNum: 0,
        text: asStr(g && g.text),
        name: pName,
        color: pColor
      });
      gi++;
    }
  }

  const layoutClueCount = Math.max(1, Math.min(6, rawClues.length));
  const layout = getSpiralLayout(layoutClueCount, recentGuesses.length, ctx);
  for (let i = 0; i < mixed.length; i++) {
    const slotIdx = i + 1;
    if (slotIdx >= 18) break;
    const item = mixed[i];
    entries.push({ ...item, slot: slotIdx });
  }

  return entries.map((entry) => {
    const pos = layout[entry.slot] || FALLBACK_SPIRAL_SLOTS[entry.slot] || FALLBACK_SPIRAL_SLOTS[FALLBACK_SPIRAL_SLOTS.length - 1];
    const xPm = asNum(pos.x_pm, 500);
    const yPm = asNum(pos.y_pm, 500);
    const rot = asNum(pos.rot, 0);
    const scale = asNum(pos.scale, 100);
    const ring = asNum(pos.ring, 1);
    const sig = [
      entry.slot, entry.kind, entry.isHero ? 'H' : 'n', entry.clueNum || 0,
      entry.name, entry.color, entry.text,
      xPm, yPm, rot, scale
    ].join('\u001f');
    return { ...entry, xPm, yPm, rot, scale, ring, sig };
  });
}

function buildSpiralNode(item) {
  const clsParts = ['cb-spiral-node', item.kind === 'guess' ? 'is-guess' : 'is-clue'];
  if (item.isHero) clsParts.push('is-hero');
  if (item.kind === 'empty') clsParts.push('is-empty');

  const attrs = {
    class: clsParts.join(' '),
    role: 'listitem',
    dataset: {
      slot: String(item.slot),
      kind: item.kind,
      ring: String(item.ring),
      sig: item.sig
    },
    style: {
      '--sx': `${(item.xPm / 10).toFixed(2)}%`,
      '--sy': `${(item.yPm / 10).toFixed(2)}%`,
      '--srot': `${item.rot}deg`,
      '--sscale': String(item.scale / 100)
    }
  };

  if (item.kind === 'guess') {
    return el('div', attrs,
      el('span', { class: 'cb-guess-head' },
        el('span', {
          class: 'cb-guess-dot',
          'aria-hidden': 'true',
          style: { backgroundColor: item.color }
        }),
        el('span', { class: 'cb-guess-player', text: item.name })
      ),
      el('span', { class: 'cb-guess-text', text: item.text })
    );
  }

  return el('div', attrs,
    item.clueNum > 0 ? el('span', { class: 'cb-clue-num', text: `#${item.clueNum}` }) : null,
    el('span', { class: 'cb-clue-ico', 'aria-hidden': 'true' },
      iconSvg('megaphone', { size: item.isHero ? 20 : 14 })
    ),
    el('span', { class: 'cb-clue-text', text: item.text })
  );
}

function resolveWheelEl(rootEl) {
  if (!rootEl) return null;
  if (rootEl.id === 'cb-spiral-wheel' || rootEl.classList.contains('cb-spiral-wheel')) return rootEl;
  return rootEl.querySelector('#cb-spiral-wheel, .cb-spiral-wheel');
}

export function buildClueSpiralWheel(v, st, ctx) {
  const backdrop = buildSpiralBackdropSvg();
  const hub = buildHubEl(v, st, ctx);
  const itemsLayer = el('div', { class: 'cb-spiral-items', role: 'list' });
  const entries = composeSpiralEntries(v, st, ctx);
  for (const item of entries) {
    itemsLayer.appendChild(buildSpiralNode(item));
  }

  const wheel = el('div', { id: 'cb-spiral-wheel', class: 'cb-spiral-wheel' },
    backdrop,
    hub,
    itemsLayer
  );

  return el('div', { class: 'cb-wheel-stage' }, wheel);
}

export function updateClueSpiralWheel(rootEl, v, st, ctx) {
  const wheel = resolveWheelEl(rootEl);
  if (!wheel) return;

  // 1. Patch central hub in-place (never touches .cb-wheel-svg!)
  const hub = wheel.querySelector('.cb-wheel-hub');
  if (hub) {
    const presenterName = asStr(v && v.presenter_name, '?');
    const prevName = hub.dataset.pname || '';
    if (prevName !== presenterName) {
      hub.dataset.pname = presenterName;
      const nameEl = hub.querySelector('.cb-hub-name');
      if (nameEl) nameEl.textContent = presenterName;
      const avSlot = hub.querySelector('.cb-hub-avatar-slot');
      if (avSlot) {
        avSlot.dataset.pname = presenterName;
        const pObj = findPlayerByName(st, presenterName, v && v.presenter_id);
        replaceChildrenSafe(avSlot, buildHubAvatar(pObj, presenterName, ctx));
      }
    }
    const catEl = hub.querySelector('.cb-hub-cat');
    const catText = asStr(v && v.category, '—');
    if (catEl && catEl.textContent !== catText) catEl.textContent = catText;

    const prevTempSeq = asNum(hub.dataset.tempSeq, 0);
    const nextTempSeq = asNum(v && v.temp_seq, 0);
    const tempCue = asStr(v && v.temp_cue).toLowerCase();
    const tempEl = hub.querySelector('.cb-temp-pill');
    if (tempEl) {
      const tempLabel = tempCue === 'hot'
        ? translate(ctx, 'cbHot', 'Hot', 'Caliente')
        : tempCue === 'close'
          ? translate(ctx, 'cbClose', 'Close', 'Tibio')
          : tempCue === 'cold'
            ? translate(ctx, 'cbCold', 'Cold', 'Frío')
            : '';
      tempEl.className = `cb-temp-pill${tempCue ? ` is-${tempCue}` : ''}`;
      tempEl.textContent = tempLabel;
      tempEl.hidden = !tempLabel;
    }
    if (nextTempSeq > prevTempSeq) {
      hub.dataset.tempSeq = String(nextTempSeq);
      if (ctx && typeof ctx.playSfx === 'function') {
        try { ctx.playSfx(tempCue === 'cold' ? 'bluff_boing' : 'clue_chime'); } catch {}
      }
    }

    const clueVal = hub.querySelector('.cb-hub-count.is-clues .cb-count-val');
    const cCount = String(asArr(v && v.clues).length);
    if (clueVal && clueVal.textContent !== cCount) clueVal.textContent = cCount;

    const guessVal = hub.querySelector('.cb-hub-count.is-guesses .cb-count-val');
    const gCount = String(asArr(v && v.guesses).length);
    if (guessVal && guessVal.textContent !== gCount) guessVal.textContent = gCount;
  }

  // 2. Signature-diff orbital nodes inside .cb-spiral-items
  const itemsLayer = wheel.querySelector('.cb-spiral-items');
  if (!itemsLayer) return;

  const existingBySlot = new Map();
  Array.from(itemsLayer.children).forEach((child) => {
    const sl = child.dataset && child.dataset.slot;
    if (sl !== undefined) existingBySlot.set(Number(sl), child);
  });

  const nextEntries = composeSpiralEntries(v, st, ctx);
  const activeSlots = new Set();

  for (const item of nextEntries) {
    activeSlots.add(item.slot);
    const prevNode = existingBySlot.get(item.slot);
    if (prevNode && prevNode.dataset.sig === item.sig) {
      continue; // Unchanged — keep DOM node untouched (zero flicker!)
    }
    const nextNode = buildSpiralNode(item);
    if (prevNode) {
      itemsLayer.replaceChild(nextNode, prevNode);
    } else {
      itemsLayer.appendChild(nextNode);
    }
  }

  existingBySlot.forEach((node, slotNum) => {
    if (!activeSlots.has(slotNum) && node.parentNode === itemsLayer) {
      itemsLayer.removeChild(node);
    }
  });
}
