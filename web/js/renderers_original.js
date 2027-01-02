/* Party Pack Bend — Renderers for Original Games (6–12) */
import { el, svgEl, asStr, asNum, asArr, bindImeEnter, replaceChildrenSafe } from './dom.js';
import { MARATON_CATS } from './i18n.js';
import { iconSvg, iconLabel, buildDifficultyStars } from './icons.js';
import { buildClueSpiralWheel } from './clue_wheel.js';
import {
  buildDreamMoonSvg,
  buildDreamSparkSvg,
  buildDreamCrownMiniSvg,
  buildDreamCrownSvg
} from './svg_art.js';

function buildDirectionTriSvg(dir = 'up') {
  const pts = dir === 'down' ? '6,10 1,2 11,2' : '6,2 11,10 1,10';
  return svgEl('svg', {
    viewBox: '0 0 12 12',
    width: 11,
    height: 11,
    class: 'sp-dir-tri-svg',
    'aria-hidden': 'true'
  }, svgEl('polygon', { points: pts, fill: 'currentColor' }));
}

function buildBoomerangCrestSvg(lang = 'en') {
  const label = lang === 'es' ? '¡BUMERÁN!' : 'BOOMERANG!';
  return svgEl('svg', {
    viewBox: '0 0 148 44',
    width: 148,
    height: 44,
    class: 'hc-boomerang-crest-svg',
    role: 'img',
    'aria-label': label
  },
    svgEl('path', { d: 'M12,30 Q30,4 74,10 Q118,16 136,6 Q116,28 74,26 Q34,24 12,30 Z', fill: '#fbbf24', stroke: '#1e1b4b', 'stroke-width': 3 }),
    svgEl('path', { d: 'M24,26 Q66,12 118,14', fill: 'none', stroke: '#fef9c3', 'stroke-width': 2.2, opacity: 0.9 }),
    svgEl('text', {
      x: 74, y: 40, 'text-anchor': 'middle',
      'font-family': "'Righteous', sans-serif", 'font-size': 13, 'letter-spacing': 1.2,
      fill: '#fde047', stroke: '#1e1b4b', 'stroke-width': 3, 'paint-order': 'stroke'
    }, label)
  );
}

function buildSirenImpSvg(active = false) {
  return svgEl('svg', {
    viewBox: '0 0 28 28',
    class: `ch-siren-imp-svg ${active ? 'is-active' : ''}`.trim(),
    'aria-hidden': 'true'
  },
    svgEl('path', { d: 'M6,10 L3,3 L10,7 Z M22,10 L25,3 L18,7 Z', fill: active ? '#ef4444' : '#f97316', stroke: '#1c0605', 'stroke-width': 1.6 }),
    svgEl('path', { d: 'M6,22 A8,8 0 0 1 22,22 Z', fill: active ? '#dc2626' : '#f59e0b', stroke: '#1c0605', 'stroke-width': 1.8 }),
    svgEl('rect', { x: 4, y: 21, width: 20, height: 4, rx: 1.5, fill: '#290d0a' }),
    svgEl('circle', { cx: 11, cy: 16, r: 1.5, fill: '#fef08a' }),
    svgEl('circle', { cx: 17, cy: 16, r: 1.5, fill: '#fef08a' }),
    active ? svgEl('path', { d: 'M14,2 L14,6 M2,14 L5,14 M23,14 L26,14', stroke: '#fde047', 'stroke-width': 2, 'stroke-linecap': 'round' }) : null
  );
}

function tf(t, lang, key, fallbackEn, fallbackEs, vars) {
  const res = typeof t === 'function' ? t(key, vars) : key;
  if (res && res !== key) return res;
  let out = lang === 'es' ? (fallbackEs || fallbackEn) : fallbackEn;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.replaceAll(`{${k}}`, String(v));
    }
  }
  return out;
}

const TWIST_META = {
  cursed:  { icon: 'skull', en: 'CURSED FIND', es: 'MALDITO' },
  royal:   { icon: 'crown', en: 'ROYAL PROVENANCE', es: 'REALEZA' },
  viral:   { icon: 'rocket', en: 'VIRAL HYPE', es: 'VIRAL' },
  vintage: { icon: 'clock', en: 'VINTAGE GEM', es: 'VINTAGE' }
};

function maratonCatMeta(catId) {
  return MARATON_CATS.find((c) => c.id === catId) || MARATON_CATS[0];
}

function maratonCatLabel(catId, lang) {
  const c = maratonCatMeta(catId);
  return lang === 'es' ? c.es : c.en;
}

function maratonText(enVal, esVal, lang) {
  return lang === 'es' ? asStr(esVal || enVal) : asStr(enVal || esVal);
}

function maratonDifficultyStars(level) {
  return buildDifficultyStars(Math.max(1, Math.min(3, asNum(level, 1))));
}

function buildMaratonTrackSvg(players, ignorancia, goal, activePid, lang) {
  const safeGoal = Math.max(1, asNum(goal, 42));
  const W = 920;
  const H = 108;
  const xStart = 54;
  const xEnd = 842;
  const span = xEnd - xStart;
  const ink = '#181330';
  const fiesta = ['#f97316', '#f59e0b', '#0ea5e9', '#10b981', '#ec4899', '#a855f7'];
  const trackPoint = (ratio) => {
    const r = Math.max(0, Math.min(1, ratio));
    const x = xStart + r * span;
    const y = 39 - Math.sin(r * Math.PI * 2.5) * 10;
    return [x, y];
  };
  const pathPts = [];
  const igPts = [];
  for (let i = 0; i <= 48; i++) {
    const u = i / 48;
    const [px, py] = trackPoint(u);
    pathPts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`);
    igPts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${(py + 31).toFixed(1)}`);
  }

  // Alternating comic stepping-stone dots along the serpentine path
  const stoneCount = Math.min(24, Math.max(10, Math.round(safeGoal <= 12 ? safeGoal : 18)));
  const stones = [];
  for (let i = 0; i <= stoneCount; i++) {
    const u = i / stoneCount;
    const [dx, dy] = trackPoint(u);
    const isEnd = i === 0 || i === stoneCount;
    stones.push(svgEl('circle', {
      cx: dx.toFixed(1),
      cy: dy.toFixed(1),
      r: isEnd ? 8.5 : 5.6,
      fill: i === stoneCount ? '#fde047' : i === 0 ? '#fef08a' : fiesta[i % fiesta.length],
      stroke: ink,
      'stroke-width': isEnd ? 2.6 : 2
    }));
  }

  // Floating checkered META pennant shifted right so goal km text never overlaps it
  const [sx, sy] = trackPoint(0);
  const [mx, my] = trackPoint(0.5);
  const [fx, fy] = trackPoint(1);
  const poleX = fx + 8;
  const pennantChecks = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      pennantChecks.push(svgEl('rect', {
        x: (poleX + 2 + col * 6.5).toFixed(1),
        y: (fy - 27 + row * 6.5).toFixed(1),
        width: 6.5,
        height: 6.5,
        fill: (row + col) % 2 === 0 ? '#ffffff' : ink
      }));
    }
  }
  const metaPennant = svgEl('g', { class: 'maraton-meta-pennant' },
    svgEl('line', { x1: poleX.toFixed(1), y1: (fy + 10).toFixed(1), x2: poleX.toFixed(1), y2: (fy - 28).toFixed(1), stroke: ink, 'stroke-width': 4.5, 'stroke-linecap': 'round' }),
    svgEl('line', { x1: poleX.toFixed(1), y1: (fy + 10).toFixed(1), x2: poleX.toFixed(1), y2: (fy - 28).toFixed(1), stroke: '#fde047', 'stroke-width': 2.2, 'stroke-linecap': 'round' }),
    svgEl('rect', { x: (poleX + 1).toFixed(1), y: (fy - 28).toFixed(1), width: 28, height: 15, rx: 2, fill: ink, stroke: ink, 'stroke-width': 1.8 }),
    ...pennantChecks,
    svgEl('text', {
      x: (fx + 22).toFixed(1),
      y: (fy + 10).toFixed(1),
      fill: '#fde047',
      stroke: ink,
      'stroke-width': 3.2,
      'paint-order': 'stroke',
      'font-size': 11,
      'font-weight': 900,
      'text-anchor': 'middle',
      'font-family': 'Space Mono, monospace'
    }, 'META')
  );

  const children = [
    // Bold dark ink floating ribbon backing (no enclosing web-app rectangle box)
    svgEl('path', { d: pathPts.join(' '), fill: 'none', stroke: ink, 'stroke-width': 16, 'stroke-linecap': 'round' }),
    svgEl('path', { d: pathPts.join(' '), fill: 'none', stroke: '#fff8d6', 'stroke-width': 2.6, 'stroke-dasharray': '9 9', 'stroke-linecap': 'round', opacity: 0.92 }),
    // Lower dashed purple cutting line for La Ignorancia
    svgEl('path', { d: igPts.join(' '), fill: 'none', stroke: ink, 'stroke-width': 9, 'stroke-linecap': 'round', opacity: 0.85 }),
    svgEl('path', { d: igPts.join(' '), fill: 'none', stroke: '#a855f7', 'stroke-width': 3, 'stroke-dasharray': '7 7', 'stroke-linecap': 'round', opacity: 0.9 }),
    ...stones,
    metaPennant,
    svgEl('text', { x: sx, y: Math.max(12, sy - 24), fill: '#fef3c7', stroke: ink, 'stroke-width': 3, 'paint-order': 'stroke', 'font-size': 11.5, 'font-weight': 800, 'text-anchor': 'middle', 'font-family': 'Space Mono, monospace' }, '0'),
    svgEl('text', { x: mx, y: Math.max(14, my - 16), fill: '#fef3c7', stroke: ink, 'stroke-width': 3, 'paint-order': 'stroke', 'font-size': 11, 'font-weight': 800, 'text-anchor': 'middle', 'font-family': 'Space Mono, monospace' }, `${Math.round(safeGoal / 2)} km`),
    svgEl('text', { x: (fx - 6).toFixed(1), y: Math.max(14, fy - 24).toFixed(1), fill: '#fde047', stroke: ink, 'stroke-width': 3.2, 'paint-order': 'stroke', 'font-size': 12, 'font-weight': 900, 'text-anchor': 'end', 'font-family': 'Space Mono, monospace' }, `${safeGoal} km`)
  ];

  const initialInkForHex = (hexRaw) => {
    const clean = asStr(hexRaw, '#22d3ee').replace('#', '');
    if (clean.length !== 6) return { fill: '#11100f', stroke: 'rgba(255,255,255,0.45)' };
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.58
      ? { fill: '#11100f', stroke: 'rgba(255,255,255,0.45)' }
      : { fill: '#ffffff', stroke: 'rgba(17,16,15,0.72)' };
  };

  const pList = asArr(players);
  const isCrowd = pList.length > 8;
  const buckets = new Map();
  const leaderScore = pList.reduce((acc, p) => Math.max(acc, asNum(p.score)), -1);
  pList.forEach((p, idx) => {
    const km = Math.max(0, Math.min(safeGoal, Math.round(asNum(p.score))));
    if (!buckets.has(km)) buckets.set(km, []);
    buckets.get(km).push({ p, idx });
  });

  const highlightPins = [];
  buckets.forEach((entries, km) => {
    const [bx, by] = trackPoint(km / safeGoal);
    if (isCrowd && entries.length >= 3) {
      const hasActive = entries.some(({ p }) => activePid && asStr(p.id) === activePid);
      const clusterX = hasActive ? bx + 26 : bx;
      children.push(svgEl('g', { transform: `translate(${clusterX.toFixed(1)} ${by.toFixed(1)})` },
        svgEl('circle', { cx: 0, cy: 0, r: 12.5, fill: hasActive ? '#f59e0b' : '#06b6d4', stroke: ink, 'stroke-width': 2.5 }),
        svgEl('circle', { cx: 0, cy: 0, r: 10.2, fill: hasActive ? '#f59e0b' : '#06b6d4', stroke: '#ffffff', 'stroke-width': 1.5 }),
        svgEl('text', { x: 0, y: 4, fill: '#11100f', 'font-size': 11, 'font-weight': 800, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif' }, String(entries.length))
      ));
      entries.forEach(({ p }) => {
        if (activePid && asStr(p.id) === activePid) {
          highlightPins.push({ x: bx, y: by - 2, p });
        }
      });
    } else {
      entries.forEach(({ p }, k) => {
        const offset = (k - (entries.length - 1) / 2) * 19;
        const yStagger = entries.length > 1 ? (k % 2 === 0 ? -3 : 3) : 0;
        const isAct = Boolean(activePid && asStr(p.id) === activePid);
        const isLeader = asNum(p.score) === leaderScore && leaderScore > 0;
        if (isAct) {
          highlightPins.push({ x: bx + offset, y: by - 4 + yStagger, p });
        } else {
          const col = asStr(p.color, '#22d3ee');
          const tInk = initialInkForHex(col);
          const initial = asStr(p.name, '?').trim().charAt(0).toUpperCase();
          children.push(svgEl('g', { transform: `translate(${(bx + offset).toFixed(1)} ${(by + yStagger).toFixed(1)})` },
            svgEl('circle', { cx: 0, cy: 0, r: isLeader ? 10 : 8.5, fill: col, stroke: ink, 'stroke-width': 2.4 }),
            svgEl('circle', { cx: 0, cy: 0, r: isLeader ? 8 : 6.7, fill: col, stroke: isLeader ? '#fde047' : '#ffffff', 'stroke-width': 1.4 }),
            svgEl('text', { x: 0, y: 3.3, fill: tInk.fill, stroke: tInk.stroke, 'stroke-width': 1.2, 'paint-order': 'stroke', 'font-size': 9, 'font-weight': 800, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif' }, initial)
          ));
        }
      });
    }
  });

  highlightPins.forEach(({ x, y, p }) => {
    const col = asStr(p.color, '#f59e0b');
    const tInk = initialInkForHex(col);
    const initial = asStr(p.name, '?').trim().charAt(0).toUpperCase();
    children.push(svgEl('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`, class: 'maraton-active-pin' },
      svgEl('circle', { cx: 0, cy: 0, r: 14, fill: 'none', stroke: '#fde047', 'stroke-width': 2.4, opacity: 0.9 }),
      svgEl('circle', { cx: 0, cy: 0, r: 10.5, fill: col, stroke: ink, 'stroke-width': 2.5 }),
      svgEl('text', { x: 0, y: 3.6, fill: tInk.fill, stroke: tInk.stroke, 'stroke-width': 1.3, 'paint-order': 'stroke', 'font-size': 10, 'font-weight': 900, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif' }, initial),
      svgEl('polygon', { points: '-5,-15 5,-15 0,-22', fill: '#fde047', stroke: ink, 'stroke-width': 1.4 })
    ));
  });

  const igKm = Math.max(0, Math.min(safeGoal, asNum(ignorancia)));
  const [ix, iyBase] = trackPoint(igKm / safeGoal);
  const iy = iyBase + 31;
  children.push(svgEl('g', { transform: `translate(${ix.toFixed(1)} ${iy.toFixed(1)})`, class: 'maraton-ignorancia-pin' },
    svgEl('circle', { cx: 0, cy: 0, r: 15, fill: 'none', stroke: '#fbbf24', 'stroke-width': 2, opacity: 0.78, class: 'maraton-ignorancia-ring' }),
    svgEl('circle', { cx: 0, cy: 0, r: 11.8, fill: '#581c87', stroke: ink, 'stroke-width': 2.4 }),
    svgEl('circle', { cx: 0, cy: 0, r: 10, fill: '#581c87', stroke: '#fbbf24', 'stroke-width': 1.6 }),
    svgEl('path', { d: 'M-5.5,-3.5 L-1.5,-1.2 L-5.5,0.2 Z M5.5,-3.5 L1.5,-1.2 L5.5,0.2 Z', fill: '#fbbf24' }),
    svgEl('path', { d: 'M-3.5,3.8 Q0,6.8 3.5,3.8', fill: 'none', stroke: '#fbbf24', 'stroke-width': 1.7, 'stroke-linecap': 'round' })
  ));
  children.push(svgEl('text', {
    x: 54,
    y: 100,
    fill: '#e9d5ff',
    stroke: ink,
    'stroke-width': 3.2,
    'paint-order': 'stroke',
    'font-size': 12.5,
    'font-weight': 800,
    'font-family': 'Space Mono, monospace'
  }, `La Ignorancia: ${igKm} / ${safeGoal} km`));

  return svgEl('svg', {
    viewBox: `0 0 ${W} ${H}`,
    class: 'maraton-track-svg',
    role: 'img',
    'aria-label': lang === 'es'
      ? `Pista de Maratón ${safeGoal} km, La Ignorancia en ${igKm} km`
      : `Maratón ${safeGoal} km race track, La Ignorancia at ${igKm} km`
  }, ...children);
}

function findPlayerMatch(players, id, name) {
  const list = asArr(players);
  const pid = asStr(id).trim();
  const pname = asStr(name).trim().toLowerCase();
  if (pid) {
    const byId = list.find((p) => asStr(p.id) === pid);
    if (byId) return byId;
  }
  if (pname && pname !== '?' && pname !== 'house') {
    const byName = list.find((p) => asStr(p.name).trim().toLowerCase() === pname);
    if (byName) return byName;
  }
  return null;
}

function makeChompRow(opts, ctx) {
  const { buildRevealChompWidget, buildAvatarDot } = ctx;
  if (typeof buildRevealChompWidget !== 'function') return null;
  const player = opts.player || null;
  const avatarEl = player && typeof buildAvatarDot === 'function' ? buildAvatarDot(player, 'chomp-avatar') : null;
  const row = buildRevealChompWidget({
    player,
    name: opts.name,
    points: opts.points,
    votes: opts.votes,
    isWinner: opts.isWinner,
    isJinx: opts.isJinx,
    lang: opts.lang,
    avatarEl,
    theme: opts.theme || 'default'
  });
  if (row && opts.delaySec > 0 && row.style) {
    row.style.setProperty('--chomp-delay', `${opts.delaySec.toFixed(2)}s`);
  }
  return row;
}

export function renderOriginalGame(ctx) {
  const {
    st, isTv, gid, ph, v, me, app, t, gameTitle, assetUrl, sendAction,
    capCrowdGrid, buildAvatarDot, buildWaitingProgress, buildHostQuipBubble,
    buildPhoneSubmittedCard, buildPlayerChips, buildSplashBanner, animateScoreTick,
    buildFleaItemArt, getHousemateMeta, buildHousematePortrait, buildChoreArt,
    buildDreamCardImg, buildDreamZoomBtn,
    buildRevealChompWidget, playRevealChompOnce, playSfx
  } = ctx;
  void buildRevealChompWidget;
  const origSfx = (name) => {
    if (typeof playSfx === 'function') {
      try { playSfx(name); } catch {}
    }
  };
  const lang = app.lang;
  const tr = (key, en, es, vars) => tf(t, lang, key, en, es, vars);

  const maratonDiffLabel = (lv) => {
    const n = Math.max(1, Math.min(3, asNum(lv, 1)));
    return n === 1 ? t('maratonDiff1') : (n === 2 ? t('maratonDiff2') : t('maratonDiff3'));
  };

  const formatMaratonCitation = (raw) => {
    const s = asStr(raw).trim();
    if (!s) return null;
    return iconLabel('book', `${t('maratonSourcePrefix')}: ${s.replace(/^(Source|Fuente)\s*:\s*/i, '')}`);
  };

  const buildMaratonArt = (artKey, catId, customImage, cls = 'maraton-art-img', alt = '') => {
    const customUrl = asStr(customImage).trim() ? assetUrl(customImage) : '';
    const fallbackUrl = assetUrl(maratonCatMeta(catId).art);
    let srcUrl = customUrl;
    if (!srcUrl) {
      const raw = asStr(artKey).trim();
      if (raw) {
        srcUrl = raw.startsWith('/')
          ? assetUrl(raw.endsWith('.svg') || raw.includes('/custom_media/') ? raw : `${raw}.svg`)
          : assetUrl(`/maraton_art/${raw.replace(/\.svg$/i, '').replace(/^maraton_art\//, '')}.svg`);
      } else {
        srcUrl = fallbackUrl;
      }
    }
    const img = el('img', { class: cls, src: srcUrl, alt, decoding: 'sync', loading: 'eager' });
    img.addEventListener('error', () => {
      if (!img.dataset.fellBackCat) {
        img.dataset.fellBackCat = '1';
        img.setAttribute('src', fallbackUrl);
      }
    }, { once: true });
    return img;
  };

  const renderFleaArtWithCustom = (item, sizeClass = '', slotIdx = null) => {
    const customUrl = asStr(item && item.image).trim() ? assetUrl(item.image) : '';
    if (customUrl) {
      return el('div', { class: `market-art-frame ${sizeClass}`.trim() },
        el('img', { class: 'market-art-img is-custom-photo', src: customUrl, alt: asStr(item.name || item.desc, 'Curiosity'), decoding: 'async' }),
        el('span', { class: 'market-art-badge', 'aria-hidden': 'true' }, iconSvg('curio', { size: 16 }))
      );
    }
    return buildFleaItemArt(item, sizeClass, slotIdx);
  };

  /* ---- 6. CLUE BABBLE ---- */
  if (gid === 'clue_babble') {
    if (ph === 'describe') {
      const cluesList = el('ul', { class: 'clue-feed', id: 'cb-clues-list' },
        asArr(v.clues).length
          ? asArr(v.clues).map((c) => el('li', { class: 'feed-item cb-magnet-clue', text: asStr(c) }))
          : el('li', { class: 'muted', text: t('cbNoCluesYet') })
      );
      const guessesList = el('ul', { class: 'guess-feed', id: 'cb-guesses-list' },
        asArr(v.guesses).length
          ? asArr(v.guesses).map((g) => el('li', { class: 'feed-item feed-item-guess cb-sticky-guess', text: `${asStr(g.player_name)}: ${asStr(g.text)}` }))
          : el('li', { class: 'muted', text: t('cbNoGuessesYet') })
      );
      if (isTv) {
        const cbQuip = buildHostQuipBubble(gid, ph, st.round);
        if (cbQuip && cbQuip.classList) cbQuip.classList.add('as-enter-quip');
        return el('section', { class: 'card card-accent cb-board cb-board-spiral' },
          el('div', { class: 'as-enter-dial' }, buildClueSpiralWheel(v, st, ctx)),
          cbQuip
        );
      }
      if (v.is_presenter) {
        const preview = el('div', { class: 'secret-code-box', style: { fontSize: '1.1rem', letterSpacing: '0.02em' }, text: app.cbDraft || '…' });
        const updateDraft = (val) => { app.cbDraft = val.trim(); preview.textContent = app.cbDraft || '…'; };
        const insertPiece = (piece, isTpl) => {
          origSfx('ui_tick');
          if (isTpl) updateDraft(app.cbDraft ? `${app.cbDraft} ${piece}` : piece);
          else if (/_{2,}/.test(app.cbDraft)) updateDraft(app.cbDraft.replace(/_{2,}/, piece));
          else updateDraft(app.cbDraft ? `${app.cbDraft} ${piece}` : piece);
        };
        const refreshesLeft = v.refreshes_left !== undefined ? asNum(v.refreshes_left, 0) : 2;
        const refreshBtn = el('button', {
          type: 'button',
          id: 'cb-refresh-bank-btn',
          class: 'btn btn-amber btn-chip',
          disabled: refreshesLeft <= 0,
          onClick: (e) => { origSfx('ui_tap'); sendAction('refresh_bank', {}, { btn: e.currentTarget }); }
        }, iconLabel('refresh', tr('cbRefreshBank', 'New Words ({n})', 'Nuevas palabras ({n})', { n: refreshesLeft })));
        const tempBar = el('div', { class: 'btn-row cb-temp-controls' },
          el('button', { type: 'button', class: `btn btn-coral btn-chip${v.temp_cue === 'hot' ? ' is-active' : ''}`, text: t('cbHot'), onClick: (e) => { origSfx('clue_chime'); sendAction('temp_cue', { temp: 'hot' }, { btn: e.currentTarget }); } }),
          el('button', { type: 'button', class: `btn btn-amber btn-chip${v.temp_cue === 'close' ? ' is-active' : ''}`, text: t('cbClose'), onClick: (e) => { origSfx('clue_chime'); sendAction('temp_cue', { temp: 'close' }, { btn: e.currentTarget }); } }),
          el('button', { type: 'button', class: `btn btn-teal btn-chip${v.temp_cue === 'cold' ? ' is-active' : ''}`, text: t('cbCold'), onClick: (e) => { origSfx('bluff_boing'); sendAction('temp_cue', { temp: 'cold' }, { btn: e.currentTarget }); } })
        );
        const activeTab = app.cbPhoneTab || 'words';
        const tabPanels = {};
        const tabBtns = {};
        const switchTab = (key) => {
          app.cbPhoneTab = key;
          Object.keys(tabPanels).forEach((k) => { tabPanels[k].hidden = k !== key; });
          Object.keys(tabBtns).forEach((k) => {
            tabBtns[k].classList.toggle('is-active', k === key);
            tabBtns[k].setAttribute('aria-selected', k === key ? 'true' : 'false');
          });
        };
        tabPanels.clue = el('div', { class: 'card cb-tab-panel', hidden: activeTab !== 'clue' },
          el('span', { class: 'field-label', text: t('cbTemplates') }),
          el('div', { class: 'pill-picker' }, asArr(v.templates).map((tp) => el('button', { type: 'button', class: 'word-pill is-template', text: asStr(tp), onClick: () => { insertPiece(asStr(tp), true); } })))
        );
        tabPanels.words = el('div', { class: 'card cb-tab-panel', hidden: activeTab !== 'words' },
          el('div', { class: 'cb-words-head' },
            el('span', { class: 'field-label', text: t('cbWordBank') }),
            refreshBtn
          ),
          el('div', { class: 'pill-picker cb-phone-magnets', id: 'cb-word-bank' }, asArr(v.word_bank).map((wb) => el('button', { type: 'button', class: 'word-pill', text: asStr(wb), onClick: () => insertPiece(asStr(wb), false) })))
        );
        tabPanels.live = el('div', { class: 'card cb-tab-panel', hidden: activeTab !== 'live' },
          el('h2', { class: 'section-title', text: t('cbCluesTitle') }), cluesList,
          el('h2', { class: 'section-title', text: t('cbGuessesTitle') }), guessesList
        );
        const mkTab = (k, label) => {
          const b = el('button', {
            type: 'button', role: 'tab',
            class: `cb-tab-btn${activeTab === k ? ' is-active' : ''}`,
            'aria-selected': activeTab === k ? 'true' : 'false',
            text: label,
            onClick: () => { origSfx('ui_tick'); switchTab(k); }
          });
          tabBtns[k] = b;
          return b;
        };
        return el('section', { class: 'form-stack cb-board cb-phone-compact' },
          el('div', { class: 'card card-amber center-stage cb-secret-card' },
            el('div', { class: 'cb-secret-top' },
              el('span', { class: 'pill pill-amber', text: t('cbSecretWord') }),
              el('strong', { class: 'cb-secret-word', text: asStr(v.secret_word) })
            ),
            tempBar
          ),
          el('div', { class: 'card cb-draft-card' },
            preview,
            el('div', { class: 'btn-row cb-draft-actions' },
              el('button', {
                type: 'button',
                class: 'btn btn-teal',
                text: t('cbSendClue'),
                onClick: (e) => {
                  if (!app.cbDraft) return;
                  origSfx('clue_chime');
                  sendAction('add_clue', { text: app.cbDraft }, { btn: e.currentTarget, onSuccess: () => updateDraft('') });
                }
              }),
              el('button', { type: 'button', class: 'btn btn-ghost', text: t('cbClearDraft'), onClick: () => { origSfx('ui_tick'); updateDraft(''); } })
            )
          ),
          el('div', { class: 'cb-tab-bar', role: 'tablist' },
            mkTab('clue', t('cbTabClue')),
            mkTab('words', t('cbTabWords')),
            mkTab('live', t('cbTabLive'))
          ),
          tabPanels.clue,
          tabPanels.words,
          tabPanels.live
        );
      }
      const dk = `cbg_${st.round}`;
      const guessIn = el('input', {
        type: 'text',
        id: 'cb-guess-in',
        maxlength: 80,
        autocomplete: 'off',
        value: app.drafts[dk] || '',
        placeholder: t('cbGuessLabel'),
        onInput: (e) => { app.drafts[dk] = e.target.value; }
      });
      const btn = el('button', { type: 'submit', class: 'btn btn-coral btn-xl btn-block', text: t('cbGuessBtn') });
      const submit = () => {
        const val = guessIn.value.trim();
        if (!val) return;
        origSfx('vote_pop');
        sendAction('guess', { text: val }, { btn, onSuccess: () => { app.drafts[dk] = ''; guessIn.value = ''; } });
      };
      bindImeEnter(guessIn, submit);
      return el('section', { class: 'form-stack cb-board' },
        el('div', { class: 'card card-teal' },
          el('span', { class: 'pill pill-teal', text: t('cbCategory', { cat: asStr(v.category) }) }),
          el('h2', { class: 'section-title', text: t('cbCluesTitle') }),
          cluesList
        ),
        el('form', { class: 'card form-stack', onSubmit: (e) => { e.preventDefault(); submit(); } },
          el('label', { for: 'cb-guess-in', class: 'field-label', text: t('cbGuessLabel') }),
          guessIn,
          btn
        ),
        el('div', { class: 'card' }, el('h2', { class: 'section-title', text: t('cbGuessesTitle') }), guessesList)
      );
    }

    if (ph === 'reveal') {
      const cbRevQuip = isTv ? buildHostQuipBubble(gid, ph, st.round) : null;
      if (cbRevQuip && cbRevQuip.classList) cbRevQuip.classList.add('as-enter-quip');
      const spdBonus = asNum(v.speed_bonus, 0);
      return el('section', { class: 'card card-amber center-stage cb-board' },
        el('span', { class: 'pill pill-amber as-enter-banner', text: t('cbSecretWord') }),
        el('h1', { class: 'brand-display as-enter-stamp', text: asStr(v.secret_word) }),
        el('p', { class: 'prompt-headline as-enter-banner', text: v.winner_name ? t('cbWinnerIs', { name: asStr(v.winner_name) }) : t('cbNoWinner') }),
        (v.assist_name || spdBonus > 0) ? el('div', { class: 'badge-row cb-assist-callout as-enter-stamp', style: { justifyContent: 'center' } },
          spdBonus > 0 ? el('span', { class: 'pill pill-amber' },
            iconLabel('bolt', t('cbSpeedBonus', { n: spdBonus }))
          ) : null,
          v.assist_name ? el('span', { class: 'pill pill-lime' },
            iconLabel('handshake', tr('cbAssistBonus', 'Assist Bonus: {name}', 'Bono de asistencia: {name}', { name: asStr(v.assist_name) }))
          ) : null
        ) : null,
        el('ul', { class: 'clue-feed', style: { inlineSize: '100%', maxInlineSize: '540px' } }, asArr(v.clues).map((c, idx) => el('li', { class: 'feed-item cb-magnet-clue as-enter-placard', style: { '--sibling-index': String(idx) }, text: asStr(c) }))),
        cbRevQuip
      );
    }
  }

  /* ---- 7. FLEA MARKET ---- */
  if (gid === 'flea_market') {
    const lotLabel = (idx) => `${lang === 'es' ? 'LOTE' : 'LOT'} #${idx + 1}`;
    const isDuet = Boolean(v.is_duet);
    if (ph === 'shop') {
      if (isTv) {
        return el('div', { class: 'fm-auction' },
          isDuet ? el('div', { class: 'badge-row', style: { justifyContent: 'center' } },
            el('span', { class: 'pill pill-peri party-mode-badge is-duet' },
              iconLabel('shop', tr('fmDuetHouseNote', 'Duet vs House Appraiser', 'Dúo vs Valuador de la Casa'))
            )
          ) : null,
          buildWaitingProgress(asNum(v.done_count), asNum(v.total_count, asArr(st.players).length), t('fmShopStage'), st.players, { gid, ph, round: st.round })
        );
      }
      if (me && me.submitted) return buildPhoneSubmittedCard();
      return el('section', { class: 'form-stack fm-auction fm-shop-phone' },
        el('div', { class: 'badge-row' },
          el('span', { class: 'pill pill-amber', text: t('fmCash', { n: asNum(v.cash) }) }),
          v.haggled ? el('span', { class: 'pill pill-lime', text: t('fmHaggled') }) : null,
          isDuet ? el('span', { class: 'pill pill-peri party-mode-badge is-duet' },
            iconLabel('shop', tr('fmDuetHouseNote', 'Duet vs House', 'Dúo vs Casa'))
          ) : null
        ),
        el('div', { class: 'market-grid fm-shop-grid' },
          asArr(v.items).map((it, i) => el('div', { class: 'market-card fm-lot-card fm-shop-item' },
            el('div', { class: 'fm-shop-art' },
              el('span', { class: 'fm-lot-badge', text: lotLabel(i) }),
              renderFleaArtWithCustom(it, 'market-art-sm', i)
            ),
            el('div', { class: 'fm-shop-body' },
              el('p', { class: 'phone-prompt', text: asStr(it.desc) }),
              el('span', { class: `price-tag fm-tag ${v.haggled ? 'is-haggled' : ''}`, text: `$${asNum(it.price)}` }),
              el('div', { class: 'btn-row fm-shop-btns' },
                !v.haggled ? el('button', { type: 'button', class: 'btn btn-amber', text: t('fmHaggle'), onClick: (e) => { origSfx('ui_tap'); sendAction('haggle', { idx: it.idx }, { btn: e.currentTarget }); } }) : null,
                el('button', { type: 'button', class: 'btn btn-teal', text: t('fmBuy'), onClick: (e) => { origSfx('ui_tap'); sendAction('buy', { idx: it.idx }, { btn: e.currentTarget }); } })
              )
            )
          ))
        )
      );
    }

    if (ph === 'pitch') {
      if (isTv) {
        return el('div', { class: 'fm-auction' },
          buildWaitingProgress(asNum(v.done_count), asNum(v.total_count, asArr(st.players).length), t('fmPitchStage'), st.players, { gid, ph, round: st.round })
        );
      }
      if (me && me.submitted) return buildPhoneSubmittedCard();
      const mi = v.my_item || {};
      const dkN = 'fm_n'; const dk1 = 'fm_1'; const dk2 = 'fm_2';
      const inN = el('input', { type: 'text', id: 'fm-name', maxlength: 50, value: app.drafts[dkN] || '', onInput: (e) => { app.drafts[dkN] = e.target.value; } });
      const in1 = el('input', { type: 'text', id: 'fm-f1', maxlength: 90, value: app.drafts[dk1] || '', onInput: (e) => { app.drafts[dk1] = e.target.value; } });
      const in2 = el('input', { type: 'text', id: 'fm-f2', maxlength: 90, value: app.drafts[dk2] || '', onInput: (e) => { app.drafts[dk2] = e.target.value; } });
      const btn = el('button', { type: 'submit', class: 'btn btn-primary btn-xl btn-block', text: t('submit') });
      return el('form', {
        class: 'card form-stack fm-auction',
        onSubmit: (e) => {
          e.preventDefault();
          origSfx('ui_tap');
          sendAction('submit', { name: inN.value.trim(), fact1: in1.value.trim(), fact2: in2.value.trim() }, {
            btn, onSuccess: () => { delete app.drafts[dkN]; delete app.drafts[dk1]; delete app.drafts[dk2]; }
          });
        }
      },
        el('div', { class: 'market-card market-card-inline fm-lot-card' },
          el('span', { class: 'fm-lot-badge', text: lotLabel(0) }),
          renderFleaArtWithCustom(mi, 'market-art-sm', 0),
          el('div', { class: 'market-card-meta' },
            el('p', { class: 'phone-prompt', text: asStr(mi.desc) }),
            el('span', { class: `price-tag fm-tag ${v.haggled ? 'is-haggled' : ''}`, text: `$${asNum(mi.price)}` })
          )
        ),
        el('h1', { class: 'section-title', text: t('fmPitchTitle') }),
        el('div', { class: 'field' }, el('label', { for: 'fm-name', text: t('fmItemName') }), inN),
        el('div', { class: 'field' }, el('label', { for: 'fm-f1', text: asStr(mi.q1, t('fmFact1')) }), in1),
        el('div', { class: 'field' }, el('label', { for: 'fm-f2', text: asStr(mi.q2, t('fmFact2')) }), in2),
        btn
      );
    }

    if (ph === 'vote') {
      if (!isTv && me && me.submitted) return buildPhoneSubmittedCard();
      const fmVoteCap = capCrowdGrid(asArr(v.items), isTv, 12);
      const fmVoteQuip = isTv ? buildHostQuipBubble(gid, ph, st.round) : null;
      if (fmVoteQuip && fmVoteQuip.classList) fmVoteQuip.classList.add('as-enter-quip');
      return el('section', { class: 'card card-accent fm-auction' },
        el('div', { class: 'badge-row as-enter-banner', style: { justifyContent: 'center' } },
          el('span', { class: 'pill pill-amber fm-awning-ribbon fm-gavel-tag' }, iconLabel('tag', t('fmAwningUpTo'))),
          isDuet ? el('span', { class: 'pill pill-peri party-mode-badge is-duet' },
            iconLabel('shop', tr('fmDuetHouseNote', 'Duet vs House', 'Dúo vs Casa'))
          ) : null
        ),
        el('h1', { class: 'prompt-headline as-enter-banner', text: t('fmVotePrompt') }),
        el('div', { class: `market-grid ${fmVoteCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: fmVoteCap.isCrowd ? 'true' : undefined } },
          fmVoteCap.visible.map((it, i) => {
            const isMine = v.my_entry_id && it.id === v.my_entry_id;
            return el('div', { class: 'market-card fm-lot-card as-enter-placard', style: { '--sibling-index': String(i) } },
              el('span', { class: 'fm-lot-badge', text: lotLabel(i) }),
              renderFleaArtWithCustom(it, '', i),
              el('h2', { class: 'section-title', text: asStr(it.name) }),
              el('p', { class: 'small-note', text: asStr(it.desc) }),
              it.fact1 ? el('p', { class: 'feed-item', text: asStr(it.fact1) }) : null,
              it.fact2 ? el('p', { class: 'feed-item', text: asStr(it.fact2) }) : null,
              el('span', { class: `price-tag fm-tag ${it.haggled ? 'is-haggled' : ''}`, text: `$${asNum(it.price)}` }),
              !isTv ? el('button', {
                type: 'button',
                class: 'btn btn-teal btn-block',
                disabled: Boolean(isMine || v.can_vote === false),
                text: t('voteBtn'),
                onClick: (e) => { origSfx('vote_pop'); sendAction('vote', { choice: it.id }, { btn: e.currentTarget }); }
              }) : null
            );
          }),
          fmVoteCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${fmVoteCap.overflow}` }) : null
        ),
        fmVoteQuip
      );
    }

    if (ph === 'reveal') {
      const fmRevCap = capCrowdGrid(asArr(v.items), isTv, 12);
      const fmRevQuip = isTv ? buildHostQuipBubble(gid, ph, st.round) : null;
      if (fmRevQuip && fmRevQuip.classList) fmRevQuip.classList.add('as-enter-quip');
      const fmAnyHappy = fmRevCap.visible.some((it) => asNum(it.profit) > 0);
      const fmGavelKey = `${app.room}|fm|${st.round}|${fmRevCap.visible.length}`;
      if (isTv && app.fmGavelKey !== fmGavelKey) {
        app.fmGavelKey = fmGavelKey;
        setTimeout(() => origSfx('gavel_bang'), 180);
      }
      if (isTv && typeof playRevealChompOnce === 'function') {
        playRevealChompOnce(`fm:${st.round}:${fmRevCap.visible.length}`, fmAnyHappy ? 'happy' : 'sad', 240);
      }
      return el('section', { class: 'card card-amber fm-auction' },
        el('div', { class: 'badge-row as-enter-banner', style: { justifyContent: 'center' } },
          el('span', { class: 'pill pill-amber fm-gavel-tag as-enter-stamp' },
            iconLabel('tag', tr('fmAppraisedBadge', 'APPRAISED!', '¡VALUADO!'))
          ),
          isDuet ? el('span', { class: 'pill pill-peri party-mode-badge is-duet' },
            iconLabel('shop', tr('fmDuetHouseNote', 'Duet vs House', 'Dúo vs Casa'))
          ) : null
        ),
        el('h1', { class: 'prompt-headline as-enter-banner', text: t('fmRevealTitle') }),
        el('div', { class: `market-grid ${fmRevCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: fmRevCap.isCrowd ? 'true' : undefined } },
          fmRevCap.visible.map((it, i) => {
            const votes = asNum(it.votes);
            const basePrice = asNum(it.base_price);
            const bidBonus = asNum(it.bid_bonus, votes * 350);
            const twistBonus = asNum(it.twist_bonus, 0);
            const cashLeft = asNum(it.cash_left, 0);
            const twistKey = asStr(it.twist_tag).toLowerCase();
            const twist = TWIST_META[twistKey] || null;
            const formulaText = t('fmFormulaBreakdown', {
              base: basePrice,
              bids: bidBonus,
              twist: twistBonus,
              cash: cashLeft
            });
            const fmChomp = isTv
              ? makeChompRow({
                player: findPlayerMatch(st.players, it.owner_id, it.owner_name),
                name: asStr(it.owner_name, '?'),
                points: asNum(it.profit),
                votes,
                isWinner: asNum(it.profit) > 0,
                isJinx: false,
                lang,
                delaySec: i * 0.22
              }, ctx)
              : null;
            return el('div', {
              class: 'market-card fm-lot-card is-sold fm-spotlight-lot as-enter-placard',
              style: { '--sibling-index': String(i), '--spotlight-delay': `${(i * 0.35).toFixed(2)}s` }
            },
              el('span', { class: 'fm-lot-badge', text: lotLabel(i) }),
              el('span', { class: `fm-multiplier-badge fm-mult-ribbon ${votes > 0 ? 'is-x2' : 'is-x1'}`, text: votes > 0 ? t('fmBidsTag', { n: votes }) : t('fmBaseTag') }),
              el('span', { class: 'fm-sold-stamp as-enter-stamp', text: lang === 'es' ? '¡VENDIDO!' : 'SOLD!' }),
              twist ? el('span', { class: `fm-twist-ribbon is-${twistKey}` }, iconLabel(twist.icon, lang === 'es' ? twist.es : twist.en)) : null,
              renderFleaArtWithCustom(it, '', i),
              el('h2', { class: 'section-title', text: asStr(it.name) }),
              el('p', { class: 'small-note fm-formula-note', text: formulaText }),
              fmChomp || el('span', { class: 'pill pill-teal', text: asStr(it.owner_name, '?') }),
              fmChomp ? null : el('span', { class: `price-tag fm-tag ${it.haggled ? 'is-haggled' : ''}`, text: t('fmProfit', { n: `${asNum(it.profit) >= 0 ? '+' : ''}${asNum(it.profit)}` }) }),
              fmChomp ? null : el('span', { class: 'pill pill-ghost', text: votes === 1 ? t('voteSingle') : t('votesCount', { n: votes }) })
            );
          }),
          fmRevCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${fmRevCap.overflow}` }) : null
        ),
        fmRevQuip
      );
    }
  }

  /* ---- 8. HOUSEMATE CHAOS ---- */
  if (gid === 'housemate_chaos') {
    const isDuet = Boolean(v.is_duet);
    const buildHcRecBar = (ep) => el('div', { class: 'hc-rec-bar', 'aria-hidden': 'true' },
      el('span', { class: 'hc-rec-live' }, el('span', { class: 'hc-rec-dot' }), ' REC'),
      el('span', { class: 'hc-rec-ep', text: `${lang === 'es' ? 'EPISODIO' : 'EPISODE'} ${asNum(ep, 1)}` })
    );

    if (ph === 'write') {
      if (isTv) {
        return el('section', { class: 'card card-coral center-stage hc-cam' },
          buildHcRecBar(v.episode),
          el('div', { class: 'badge-row as-enter-banner', style: { justifyContent: 'center' } },
            el('span', { class: 'pill pill-coral', text: t('hcEpisode', { e: asNum(v.episode, 1) }) }),
            isDuet ? el('span', { class: 'pill pill-peri party-mode-badge is-duet' },
              iconLabel('mask', tr('hcDuetNpcNote', 'Duet + Producer NPC', 'Dúo + NPC Productor'))
            ) : null
          ),
          el('h1', { class: 'prompt-headline as-enter-banner', text: asStr(v.prompt) }),
          buildWaitingProgress(asNum(v.done_count), asNum(v.total_count, asArr(st.players).length), t('hcEpisode', { e: asNum(v.episode, 1) }), st.players, { gid, ph, round: v.episode ?? st.round })
        );
      }
      if (me && me.submitted) return buildPhoneSubmittedCard();
      const dk = `hc_${v.episode ?? st.round}`;
      const ta = el('textarea', { id: 'hc-text', maxlength: 220, value: app.drafts[dk] || '', onInput: (e) => { app.drafts[dk] = e.target.value; } });
      const btn = el('button', { type: 'submit', class: 'btn btn-coral btn-xl btn-block', text: t('submit') });
      const submit = () => {
        const val = ta.value.trim();
        if (!val) return;
        origSfx('ui_tap');
        sendAction('submit', { text: val }, { btn, onSuccess: () => { delete app.drafts[dk]; } });
      };
      bindImeEnter(ta, submit);
      const hmIdentity = me || (app.session && app.session.player_id);
      const hmPortrait = buildHousematePortrait(hmIdentity);
      const hmMeta = getHousemateMeta(hmIdentity);
      return el('form', { class: 'card form-stack hc-cam hc-confessional', onSubmit: (e) => { e.preventDefault(); submit(); } },
        buildHcRecBar(v.episode),
        el('div', { class: 'housemate-trait-card' },
          hmPortrait,
          el('div', { class: 'housemate-trait-info' },
            el('div', { class: 'badge-row' },
              el('span', { class: 'pill pill-coral', text: t('hcEpisode', { e: asNum(v.episode, 1) }) }),
              hmMeta ? el('span', { class: 'pill pill-ghost pill-wrap', text: lang === 'es' ? asStr(hmMeta.role_es) : asStr(hmMeta.role_en) }) : null
            ),
            el('span', { class: 'pill pill-amber pill-wrap', text: `${t('hcYourTrait')}: ${asStr(v.my_trait)}` }),
            v.my_trait_rule ? el('p', { class: 'feed-item feed-item-warn', text: asStr(v.my_trait_rule) }) : null,
            v.my_comeback ? el('p', { class: 'small-note', text: `${t('hcComeback')}: ${asStr(v.my_comeback)}` }) : null
          )
        ),
        isDuet ? el('span', { class: 'pill pill-peri party-mode-badge is-duet' },
          iconLabel('mask', tr('hcDuetNpcNote', 'Duet + Producer NPC', 'Dúo + NPC Productor'))
        ) : null,
        el('h1', { class: 'phone-prompt', text: asStr(v.prompt) }),
        el('label', { for: 'hc-text', text: t('hcWriteLabel') }),
        ta,
        btn
      );
    }

    if (ph === 'vote') {
      if (!isTv && me && me.submitted) return buildPhoneSubmittedCard();
      const hcCap = capCrowdGrid(asArr(v.entries), isTv, 12);
      const hcVoteQuip = isTv ? buildHostQuipBubble(gid, ph, v.episode ?? st.round) : null;
      if (hcVoteQuip && hcVoteQuip.classList) hcVoteQuip.classList.add('as-enter-quip');
      const bravoUsed = Boolean(v.my_bravo_used);
      const bravoChoice = asStr(v.my_bravo_choice);
      return el('section', { class: 'card card-coral hc-cam' },
        buildHcRecBar(v.episode),
        el('div', { class: 'badge-row as-enter-banner', style: { justifyContent: 'center' } },
          el('span', { class: 'pill pill-coral', text: t('hcEpisode', { e: asNum(v.episode, 1) }) }),
          isDuet ? el('span', { class: 'pill pill-peri party-mode-badge is-duet' },
            iconLabel('mask', tr('hcDuetNpcNote', 'Duet + NPC', 'Dúo + NPC'))
          ) : null
        ),
        el('h1', { class: 'prompt-headline as-enter-banner', text: asStr(v.prompt) }),
        el('div', { class: `options-grid ${hcCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: hcCap.isCrowd ? 'true' : undefined } },
          hcCap.visible.map((e, idx) => {
            const isSelf = app.session && e.player_id === app.session.player_id;
            const isBravoPicked = bravoUsed && bravoChoice === e.player_id;
            const entryPortrait = buildHousematePortrait(e.player_id || e.player_name, 'housemate-art-sm');
            return el('div', { class: 'option-card hc-confessional as-enter-placard', style: { '--sibling-index': String(idx) } },
              el('div', { class: 'housemate-entry-head' },
                entryPortrait,
                el('span', { class: 'pill pill-peri', text: asStr(e.player_name) })
              ),
              el('p', { class: 'option-text', text: asStr(e.text) }),
              e.comeback ? el('p', { class: 'small-note', text: `“${asStr(e.comeback)}”` }) : null,
              !isTv && !isSelf ? el('div', { class: 'btn-row' },
                el('button', { type: 'button', class: 'btn btn-coral hc-voteout-btn', disabled: v.can_vote === false, text: t('hcVoteOut'), onClick: (ev) => { origSfx('vote_pop'); sendAction('vote', { choice: e.player_id }, { btn: ev.currentTarget }); } }),
                el('button', {
                  type: 'button',
                  class: `btn btn-amber hc-bravo-btn${isBravoPicked ? ' is-bravo-picked' : ''}`,
                  disabled: bravoUsed,
                  text: isBravoPicked ? t('hcBravoUsed') : t('hcBravo'),
                  onClick: (ev) => { origSfx('clue_chime'); sendAction('bravo', { choice: e.player_id }, { btn: ev.currentTarget }); }
                })
              ) : null
            );
          }),
          hcCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${hcCap.overflow}` }) : null
        ),
        hcVoteQuip
      );
    }

    if (ph === 'boomerang') {
      const elimName = asStr(v.eliminated_name, '?');
      const elimPlayer = findPlayerMatch(st.players, v.eliminated_id, elimName);
      const elimPortrait = elimName && elimName !== '—' && elimName !== '?'
        ? buildHousematePortrait(elimPlayer || elimName, 'housemate-art-lg')
        : null;
      const allianceLabel = Array.isArray(v.alliance_names)
        ? v.alliance_names.map(asStr).filter(Boolean).join(' & ')
        : asStr(v.alliance_names).trim();
      const hcRevCap = capCrowdGrid(asArr(v.entries), isTv, 12);
      const hcRevQuip = isTv ? buildHostQuipBubble(gid, ph, v.episode ?? st.round) : null;
      if (hcRevQuip && hcRevQuip.classList) hcRevQuip.classList.add('as-enter-quip');
      const revTraits = asArr(v.revealed_traits);
      const subParts = [];
      if (asStr(v.eliminated_trait).trim()) subParts.push(asStr(v.eliminated_trait));
      if (asStr(v.comeback_title).trim()) subParts.push(`${t('hcReturnsAs')}: ${asStr(v.comeback_title)}`);
      return el('section', { class: 'card card-coral center-stage hc-cam hc-boomerang-card as-boomerang' },
        buildHcRecBar(v.episode),
        isTv ? buildSplashBanner('splash_03_plot_twist') : null,
        el('div', { class: 'badge-row as-enter-banner', style: { justifyContent: 'center' } },
          el('span', { class: 'hc-rang-badge as-enter-stamp' }, buildBoomerangCrestSvg(lang)),
          el('span', { class: 'pill pill-amber', text: t('hcEpisode', { e: asNum(v.episode, 1) }) }),
          v.was_tie ? el('span', { class: 'pill pill-peri', text: t('hcTieBreak') }) : null
        ),
        elimPortrait ? el('div', { class: 'housemate-spotlight as-stamp as-enter-stamp' }, elimPortrait) : null,
        el('h1', { class: 'prompt-headline as-enter-banner', text: t('hcEliminated', { name: elimName }) }),
        el('p', { class: 'subtitle as-enter-banner', text: subParts.join(' · ') }),
        allianceLabel ? el('div', { class: 'hc-alliance-banner as-enter-stamp' },
          el('span', { class: 'pill pill-teal' },
            iconLabel('handshake', tr('hcAllianceBonus', 'Mutual Alliance Bonus: {names}', 'Bono de Alianza Mutua: {names}', { names: allianceLabel }))
          )
        ) : null,
        v.bravo_winner ? el('span', { class: 'pill pill-lime as-enter-stamp' },
          iconLabel('star', t('hcBravoWinner', { name: asStr(v.bravo_winner) }))
        ) : null,
        el('ol', { class: `${isTv ? 'standings-strip' : 'standings-list'} ${hcRevCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: hcRevCap.isCrowd ? 'true' : undefined } },
          hcRevCap.visible.map((e, idx) => el('li', { class: 'standing-row as-enter-placard', style: { '--sibling-index': String(idx) } },
            el('span', { class: 'standing-name', text: asStr(e.player_name) }),
            el('span', { class: 'pill pill-coral', text: asNum(e.votes) === 1 ? t('hcVotesOutSingle') : t('hcVotesOut', { n: asNum(e.votes) }) }),
            el('span', { class: 'pill pill-amber' }, iconLabel('star', String(asNum(e.bravos))))
          )),
          hcRevCap.overflow > 0 ? el('li', { class: 'crowd-more-pill', text: `+${hcRevCap.overflow}` }) : null
        ),
        revTraits.length > 0 ? el('div', { class: 'hc-unmask-panel as-enter-placard' },
          el('h2', { class: 'section-title', text: t('hcFinaleUnmask') }),
          el('div', { class: 'hc-unmask-grid' },
            revTraits.map((rt) => el('span', { class: 'hc-unmask-chip' },
              el('strong', { text: asStr(rt.player_name) }),
              el('span', { text: ` — ${asStr(rt.trait)}` })
            ))
          )
        ) : null,
        hcRevQuip
      );
    }
  }

  /* ---- 9. SORT SPRINT ---- */
  if (gid === 'sort_sprint') {
    const buildHazardBar = () => el('div', { class: 'sp-hazard-bar', 'aria-hidden': 'true' });
    const liveStreak = asNum(v.streak, asNum(v.longest_streak, 0));
    if (ph === 'place') {
      const placed = asArr(v.placed);
      const canPlace = !isTv && Boolean(v.is_my_turn);
      const teamANames = asArr(v.team_a_names);
      const teamBNames = asArr(v.team_b_names);
      const renderRosterChip = (label, names, isActive) => {
        if (!names.length) return null;
        const shown = names.slice(0, 6).map(asStr).join(', ');
        const more = names.length > 6 ? ` +${names.length - 6}` : '';
        return el('span', { class: `sp-roster-chip${isActive ? ' is-active' : ''}`, text: `${label}: ${shown}${more}` });
      };
      const teamRosters = isTv && (teamANames.length || teamBNames.length)
        ? el('div', { class: 'sp-team-rosters' },
          renderRosterChip(lang === 'es' ? 'Equipo A' : 'Team A', teamANames, asStr(v.active_team) === '0'),
          renderRosterChip(lang === 'es' ? 'Equipo B' : 'Team B', teamBNames, asStr(v.active_team) === '1')
        )
        : null;
      const trackChildren = [];
      for (let i = 0; i <= placed.length; i++) {
        if (canPlace) {
          trackChildren.push(el('button', {
            type: 'button',
            class: 'sort-insert-btn sp-drop-btn',
            text: t('ssPlaceHere'),
            onClick: (e) => { origSfx('sort_streak'); sendAction('place', { pos: i }, { btn: e.currentTarget }); }
          }));
        }
        if (i < placed.length) {
          trackChildren.push(el('div', {
            class: 'sort-item sp-crate so-conveyor-rail as-enter-placard',
            dataset: { text: asStr(placed[i].text) },
            style: { '--sibling-index': String(i) }
          }, el('span', { text: `${i + 1}. ${asStr(placed[i].text)}` })));
        }
      }
      const soPlaceQuip = isTv ? buildHostQuipBubble(gid, ph, st.round) : null;
      if (soPlaceQuip && soPlaceQuip.classList) soPlaceQuip.classList.add('as-enter-quip');
      return el('section', { class: 'card card-teal sp-factory' },
        buildHazardBar(),
        el('div', { class: 'badge-row as-enter-banner' },
          el('span', { id: isTv ? 'sp-active-team' : undefined, class: 'pill pill-teal', text: t('ssActiveTeam', { team: asStr(v.active_team_name, '?') }) }),
          el('span', { id: isTv ? 'sp-remaining-pill' : undefined, class: 'pill pill-ghost', text: t('ssRemaining', { n: asNum(v.remaining_count) }) }),
          liveStreak >= 3 ? el('span', { id: isTv ? 'sp-streak-slot' : undefined, class: 'pill pill-coral sp-streak-badge sp-streak-fire as-enter-stamp' }, iconLabel('fire', t('ssStreakFire', { n: liveStreak }))) : null
        ),
        teamRosters,
        el('h1', { class: 'prompt-headline as-enter-banner', text: asStr(v.category) }),
        el('div', { class: 'card card-amber center-stage sp-crane-card as-enter-stamp', style: { paddingBlock: '0.9rem' } },
          el('span', { class: 'pill pill-amber', text: t('ssCurrentItem') }),
          el('p', { id: isTv ? 'sp-crane-item' : undefined, class: 'phone-prompt', text: asStr(v.current_item) })
        ),
        !isTv ? el('p', { class: 'subtitle', style: { textAlign: 'center' }, text: canPlace ? t('ssYourTurn') : t('ssWatchTeam', { team: asStr(v.active_team_name, '?') }) }) : null,
        el('div', { class: 'muted sp-dir-label' }, buildDirectionTriSvg('up'), ' ', asStr(v.low_label)),
        el('div', { id: isTv ? 'sp-belt-list' : undefined, class: 'sort-track sp-belt so-conveyor-rail' }, trackChildren),
        el('div', { class: 'muted sp-dir-label' }, buildDirectionTriSvg('down'), ' ', asStr(v.high_label)),
        soPlaceQuip
      );
    }
    if (ph === 'reveal') {
      const revStreak = asNum(v.longest_streak, 0);
      const soRevQuip = isTv ? buildHostQuipBubble(gid, ph, st.round) : null;
      if (soRevQuip && soRevQuip.classList) soRevQuip.classList.add('as-enter-quip');
      return el('section', { class: 'card card-amber sp-factory' },
        buildHazardBar(),
        el('div', { class: 'badge-row as-enter-banner' },
          el('span', { class: 'pill pill-teal', text: asStr(v.active_team_name) }),
          el('span', { class: 'pill pill-lime', text: t('ssStreak', { n: revStreak }) }),
          revStreak >= 3 ? el('span', { class: 'pill pill-coral sp-streak-badge sp-streak-fire as-enter-stamp' }, iconLabel('fire', t('ssStreakFire', { n: revStreak }))) : null,
          el('span', { class: 'pill pill-amber', text: t('ssTeamPoints', { n: asNum(v.team_points) }) })
        ),
        el('h1', { class: 'prompt-headline as-enter-banner', text: asStr(v.category) }),
        el('div', { class: 'sort-track sp-belt so-conveyor-rail' },
          asArr(v.placed).map((it, idx) => el('div', {
            class: `sort-item sp-crate so-conveyor-rail as-enter-placard ${it.in_order ? 'is-good' : 'is-bad'}`,
            style: { '--sibling-index': String(idx) }
          },
            el('span', null, iconLabel(it.in_order ? 'check' : 'cross', asStr(it.text))),
            el('span', { class: 'pill pill-ghost', text: `#${asNum(it.true_rank)}` })
          ))
        ),
        soRevQuip
      );
    }
  }

  /* ---- 10. CHORES FROM HELL ---- */
  if (gid === 'chores_from_hell') {
    const fScore = asNum(v.family_score);
    const fGoal = Math.max(1, asNum(v.family_goal, 100));
    const pct = Math.max(0, Math.min(100, (fScore / fGoal) * 100));
    const alarmActive = ph === 'day' && Boolean(v.selfish_alert);
    const buildCheckerBar = () => el('div', { class: 'ch-checker-bar', 'aria-hidden': 'true' });
    const meterBlock = el('div', { id: 'ch-thermo-wrap', class: `chore-meter-wrap ch-thermo-wrap cfh-alarm-pulse ${alarmActive ? 'ch-alarm-active' : ''}` },
      el('div', { class: 'badge-row', style: { justifyContent: 'space-between' } },
        el('span', { class: 'pill pill-lime', text: t('cfFamilyMeter') }),
        el('strong', { id: 'ch-family-text', class: 'progress-stat', style: { fontSize: '1.2rem' }, text: `${fScore} / ${fGoal}` }),
        el('span', { class: 'ch-siren-badge-wrap' },
          buildSirenImpSvg(alarmActive),
          el('span', { id: 'ch-selfish-count', class: 'pill pill-coral', text: t('cfSelfishCount', { n: asNum(v.selfish_count) }) })
        )
      ),
      el('progress', { id: 'ch-family-meter', class: 'native-meter visually-hidden', value: fScore, max: fGoal }),
      el('div', { class: 'progress-bar-lg', style: { maxInlineSize: '100%' } },
        el('div', { id: 'ch-family-fill', class: `progress-bar-fill ${pct >= 100 ? 'is-success' : 'is-warn'}`, style: { inlineSize: `${pct}%` } })
      ),
      el('div', { id: 'ch-selfish-warn', class: 'ch-selfish-warn', role: 'status', hidden: asNum(v.selfish_count) !== 1, text: t('cfSelfishWarnOne') }),
      el('div', { id: 'ch-selfish-banner', class: 'selfish-banner', role: 'alert', hidden: !alarmActive },
        buildSirenImpSvg(true),
        ` ${t('cfSelfishAlert')}`
      )
    );

    if (ph === 'day') {
      if (isTv) {
        const feedItems = asArr(v.recent_feed);
        const choreTvArt = buildChoreArt(String(asNum(v.day_num, 1)), 'chore-art-tv');
        const chQuip = buildHostQuipBubble(gid, ph, v.day_num ?? st.round);
        if (chQuip && chQuip.classList) chQuip.classList.add('as-enter-quip');
        const stationStrip = el('div', { class: 'ch-station-strip' },
          el('div', { class: 'ch-station-tile is-oven' }, iconSvg('fire', { size: 18 }), el('span', { text: t('cfStationOven') }), el('strong', { text: alarmActive ? '!' : t('cfStationHot') })),
          el('div', { class: 'ch-station-tile is-sink' }, iconSvg('sparkle', { size: 18 }), el('span', { text: t('cfStationSink') }), el('strong', { text: `${Math.round(pct)}%` })),
          el('div', { class: 'ch-station-tile is-counter' }, iconSvg('bolt', { size: 18 }), el('span', { text: t('cfStationCounter') }), el('strong', { text: `${feedItems.length}` }))
        );
        return el('section', { class: 'card card-accent ch-fridge' },
          buildCheckerBar(),
          el('div', { class: 'chore-day-header as-enter-banner' },
            el('div', { class: 'chore-day-meta' },
              el('div', { class: 'badge-row' }, el('span', { class: 'pill pill-amber', text: t('cfDay', { d: asNum(v.day_num, 1) }) })),
              el('h1', { class: 'stage-title', text: gameTitle(gid) })
            ),
            choreTvArt
          ),
          meterBlock,
          el('h2', { class: 'section-title as-enter-banner', text: t('cfRecentFeed') }),
          el('ul', { id: 'ch-recent-feed', class: 'clue-feed' },
            feedItems.length
              ? feedItems.map((it, idx) => el('li', { class: 'feed-item feed-item-warn as-enter-placard', style: { '--sibling-index': String(idx) }, text: typeof it === 'string' ? it : asStr(it && (it.text || `${asStr(it.name)} ${asStr(it.kind)}`)) }))
              : el('li', { class: 'muted', text: t('cfNoFeed') })
          ),
          stationStrip,
          chQuip
        );
      }
      const task = v.my_task || {};
      const stask = v.selfish_task || null;
      const pclue = v.partner_clue || null;
      let taskWidget = el('p', { class: 'muted', text: t('waitingOthers') });
      if (task.id) {
        if (task.kind === 'tap_seq') {
          const rawSeq = Array.isArray(task.seq) ? task.seq : asStr(task.seq).split(/[,|]+/).map((s) => s.trim()).filter(Boolean);
          const expected = rawSeq.map(String);
          if (!app.choreSeqProgress[task.id]) {
            const display = [...expected];
            if (display.length > 1) {
              let h = 0;
              const tid = asStr(task.id);
              for (let i = 0; i < tid.length; i++) h = (h * 31 + tid.charCodeAt(i)) >>> 0;
              for (let i = display.length - 1; i > 0; i--) {
                h = (h * 1664525 + 1013904223) >>> 0;
                const j = h % (i + 1);
                const tmp = display[i]; display[i] = display[j]; display[j] = tmp;
              }
              if (display.every((x, i) => x === expected[i])) display.push(display.shift());
            }
            app.choreSeqProgress[task.id] = { step: 0, display };
          }
          const prog = app.choreSeqProgress[task.id];
          const statusLine = el('p', { class: 'small-note', text: t('cfSeqHint', { done: prog.step, total: expected.length }) });
          const btns = [];
          const seqWrap = el('div', { class: 'seq-grid' });
          prog.display.forEach((lbl) => {
            const b = el('button', {
              type: 'button',
              class: `btn btn-peri seq-btn ${expected.slice(0, prog.step).includes(lbl) ? 'is-hit' : ''}`,
              text: lbl,
              onClick: () => {
                if (lbl === expected[prog.step]) {
                  prog.step++;
                  b.classList.add('is-hit');
                  statusLine.textContent = t('cfSeqHint', { done: prog.step, total: expected.length });
                  origSfx('ui_tick');
                  if (prog.step >= expected.length) {
                    origSfx('chore_ding');
                    sendAction('complete_task', { task_id: task.id, code: expected.join(',') }, { onSuccess: () => delete app.choreSeqProgress[task.id] });
                  }
                } else {
                  origSfx('bluff_boing');
                  prog.step = 0;
                  btns.forEach((x) => x.classList.remove('is-hit'));
                  statusLine.textContent = t('cfWrongStep');
                  seqWrap.classList.remove('is-shaking');
                  void seqWrap.offsetWidth;
                  seqWrap.classList.add('is-shaking');
                }
              }
            });
            btns.push(b);
            seqWrap.appendChild(b);
          });
          taskWidget = el('div', { class: 'form-stack' }, statusLine, seqWrap);
        } else {
          const dk = `ch_${task.id}`;
          const codeIn = el('input', {
            type: 'text',
            id: 'ch-code-in',
            maxlength: 30,
            autocomplete: 'off',
            value: app.drafts[dk] || '',
            placeholder: t('cfCodeInput'),
            onInput: (e) => { app.drafts[dk] = e.target.value; }
          });
          const btn = el('button', { type: 'submit', class: 'btn btn-teal btn-xl btn-block', text: t('cfComplete') });
          const submit = () => { origSfx('chore_ding'); sendAction('complete_task', { task_id: task.id, code: codeIn.value.trim() }, { btn, onSuccess: () => { delete app.drafts[dk]; } }); };
          bindImeEnter(codeIn, submit);
          taskWidget = el('form', { class: 'form-stack', onSubmit: (e) => { e.preventDefault(); submit(); } },
            task.kind === 'partner_handoff' && task.target_name ? el('div', { class: 'feed-item feed-item-warn' }, el('strong', { text: t('cfRelayHint', { name: asStr(task.target_name) }) })) : null,
            task.kind === 'word_code' && task.code ? el('div', { class: 'secret-code-box', text: asStr(task.code) }) : null,
            task.hint ? el('p', { class: 'small-note', text: asStr(task.hint) }) : null,
            el('label', { for: 'ch-code-in', text: t('cfCodeInput') }),
            codeIn,
            btn
          );
        }
      }
      const clueBox = el('div', { id: 'ch-partner-clue-box', class: 'feed-item', hidden: !(pclue && pclue.code) },
        el('strong', { id: 'ch-partner-clue-text', text: pclue && pclue.code ? `${t('cfPartnerClue', { name: asStr(pclue.from_name, '?') })} ${asStr(pclue.code)}` : '' })
      );
      return el('section', { class: 'form-stack ch-fridge ch-phone-compact' },
        el('div', { class: 'card ch-meter-slim' }, buildCheckerBar(), el('span', { class: 'pill pill-amber', text: t('cfDay', { d: asNum(v.day_num, 1) }) }), meterBlock),
        el('div', { class: 'card card-teal ch-sticky-chore' },
          el('div', { class: 'ch-chore-head' },
            buildChoreArt(asStr(task.id || task.title || asNum(v.day_num, 1)), 'chore-art-phone'),
            el('div', { class: 'ch-chore-head-meta' },
              el('span', { class: 'pill pill-teal', text: t('cfYourChore') }),
              el('h1', { class: 'phone-prompt', text: asStr(task.title, t('waitingOthers')) })
            )
          ),
          clueBox,
          taskWidget
        ),
        stask && stask.id ? el('div', { class: 'card card-coral ch-devil-slip' },
          el('div', { class: 'ch-devil-row' },
            el('span', { class: 'pill pill-coral ch-siren-badge-wrap' }, buildSirenImpSvg(true), ` ${t('cfSelfishOffer')}`),
            el('button', { type: 'button', class: 'btn btn-coral btn-block', text: t('cfDoSelfish', { n: asNum(stask.reward, 300) }), onClick: (e) => { origSfx('selfish_siren'); sendAction('do_selfish', { task_id: stask.id }, { btn: e.currentTarget }); } })
          ),
          el('p', { class: 'small-note', text: asStr(stask.title) })
        ) : null
      );
    }

    if (ph === 'day_summary') {
      const chSumQuip = isTv ? buildHostQuipBubble(gid, ph, v.day_num ?? st.round) : null;
      if (chSumQuip && chSumQuip.classList) chSumQuip.classList.add('as-enter-quip');
      return el('section', { class: `card ${v.survived ? 'card-teal' : 'card-coral'} center-stage ch-fridge` },
        buildCheckerBar(),
        el('div', { class: 'big-emoji as-enter-stamp' }, iconSvg(v.survived ? 'cheer' : 'fire', { size: 52, className: 'big-svg-icon' })),
        el('span', { class: 'pill pill-amber as-enter-banner', text: t('cfDay', { d: asNum(v.day_num, 1) }) }),
        el('h1', { class: 'stage-title as-enter-banner', text: v.survived ? t('cfSurvived') : t('cfFailed') }),
        meterBlock,
        el('div', { class: 'badge-row as-enter-placard' },
          v.mvp_name ? el('span', { class: 'pill pill-lime as-enter-stamp', text: t('cfMvp', { name: asStr(v.mvp_name) }) }) : null,
          v.selfish_name ? el('span', { class: 'pill pill-coral as-enter-stamp', text: t('cfMostSelfish', { name: asStr(v.selfish_name) }) }) : null
        ),
        chSumQuip
      );
    }
  }

  /* ---- 11. DREAM DECK ---- */
  if (gid === 'dream_deck') {
    const roundNum = asNum(st.round, 1);
    const buildClueBanner = (clueText, storytellerName, rightMeta = null) =>
      el('div', { class: 'dream-clue-banner' },
        el('div', { class: 'dream-clue-meta' },
          el('span', { class: 'pill pill-amber' }, buildDreamMoonSvg(), ` ${t('drmStoryteller')}: ${asStr(storytellerName, '?')}`),
          rightMeta
        ),
        el('p', { class: 'dream-clue-text', text: `“${asStr(clueText)}”` })
      );

    const buildProgressInline = (done, total, i18nKey, compact = false) => {
      const safeTotal = Math.max(1, asNum(total, 1));
      const pct = Math.max(0, Math.min(100, (asNum(done) / safeTotal) * 100));
      return el('div', { class: `dream-progress-wrap ${compact ? 'is-compact' : ''}` },
        el('div', { id: 'dd-progress-bar', class: `progress-bar-lg ${compact ? 'dream-progress-bar-sm' : ''}`, role: 'progressbar', 'aria-valuenow': asNum(done), 'aria-valuemin': 0, 'aria-valuemax': asNum(total) },
          el('div', { id: 'dd-progress-fill', class: `progress-bar-fill ${asNum(done) >= asNum(total) && asNum(total) > 0 ? 'is-success' : ''}`, style: { inlineSize: `${pct}%` } })
        ),
        el('span', { id: 'dd-progress-text', class: compact ? 'pill pill-teal dream-progress-pill' : 'progress-stat', 'aria-live': 'polite', text: t(i18nKey, { done: asNum(done), total: asNum(total) }) })
      );
    };

    const buildHandGrid = (hand, interactive, selectedIdx, onPick) =>
      el('div', { class: 'dream-hand-grid gs-stagger', role: interactive ? 'group' : undefined },
        asArr(hand).map((card) => {
          const idx = asNum(card.idx);
          const isPicked = interactive && selectedIdx !== null && Number(selectedIdx) === idx;
          const whisper = asStr(card.whisper);
          const cardInfo = { image: asStr(card.image), whisper, num: null };
          const inner = [
            el('div', { class: 'dream-card-art-wrap' },
              buildDreamCardImg(card.image, whisper || t('drmCardNum', { n: idx + 1 }), 'dream-card-img'),
              isPicked ? el('span', { class: 'dream-picked-badge', 'aria-hidden': 'true' }, iconSvg('check', { size: 14 })) : null
            ),
            whisper ? el('span', { class: 'dream-card-whisper', text: whisper }) : null
          ];
          return el('div', { class: `dream-hand-slot ${isPicked ? 'is-picked' : ''}`, dataset: { cardIdx: String(idx) } },
            interactive
              ? el('button', { type: 'button', class: 'dream-hand-card', 'aria-pressed': isPicked ? 'true' : 'false', onClick: () => onPick(idx, card) }, inner)
              : el('div', { class: 'dream-hand-card is-readonly' }, inner),
            buildDreamZoomBtn(cardInfo)
          );
        })
      );

    const syncHandSelection = (gridEl, pickedIdx, previewEl, pickedCard) => {
      gridEl.querySelectorAll('.dream-hand-slot').forEach((slot) => {
        const match = Number(slot.dataset.cardIdx) === Number(pickedIdx);
        slot.classList.toggle('is-picked', match);
        const btn = slot.querySelector('.dream-hand-card');
        if (btn) btn.setAttribute('aria-pressed', match ? 'true' : 'false');
        const wrap = slot.querySelector('.dream-card-art-wrap');
        const oldBadge = wrap ? wrap.querySelector('.dream-picked-badge') : null;
        if (match && wrap && !oldBadge) {
          wrap.appendChild(el('span', { class: 'dream-picked-badge', 'aria-hidden': 'true' }, iconSvg('check', { size: 14 })));
        } else if (!match && oldBadge) oldBadge.remove();
      });
      if (previewEl) {
        const w = pickedCard ? asStr(pickedCard.whisper) : '';
        previewEl.textContent = w ? `“${w}”` : '';
        previewEl.hidden = !w;
      }
    };

    const buildDecorativeFan = () =>
      el('div', { class: 'dream-fan-stage', 'aria-hidden': 'true' },
        el('div', { class: 'dream-fan-card is-left' },
          svgEl('svg', { viewBox: '0 0 120 166', class: 'dream-back-svg' },
            svgEl('rect', { x: 4, y: 4, width: 112, height: 158, rx: 6, fill: '#1b1917', stroke: '#f7b731', 'stroke-width': 3 }),
            svgEl('rect', { x: 12, y: 12, width: 96, height: 142, rx: 3, fill: 'none', stroke: 'rgba(246,241,231,0.35)', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }),
            svgEl('circle', { cx: 60, cy: 83, r: 22, fill: 'none', stroke: '#d4ff3f', 'stroke-width': 2 }),
            svgEl('path', { d: 'M60 51l6 20 20 6-20 6-6 20-6-20-20-6 20-6z', fill: '#f7b731' })
          )
        ),
        el('div', { class: 'dream-fan-card is-center' },
          svgEl('svg', { viewBox: '0 0 120 166', class: 'dream-back-svg' },
            svgEl('rect', { x: 4, y: 4, width: 112, height: 158, rx: 6, fill: '#221f1c', stroke: '#d4ff3f', 'stroke-width': 3.5 }),
            svgEl('rect', { x: 12, y: 12, width: 96, height: 142, rx: 3, fill: 'none', stroke: '#f7b731', 'stroke-width': 1.8 }),
            svgEl('path', { d: 'M72 56a28 28 0 1 0 0 54 22 22 0 1 1 0-54z', fill: '#f7b731', stroke: '#070606', 'stroke-width': 2 }),
            svgEl('circle', { cx: 78, cy: 52, r: 4, fill: '#d4ff3f' }),
            svgEl('circle', { cx: 88, cy: 70, r: 2.6, fill: '#f6f1e7' }),
            svgEl('circle', { cx: 38, cy: 118, r: 3, fill: '#f04e23' })
          )
        ),
        el('div', { class: 'dream-fan-card is-right' },
          svgEl('svg', { viewBox: '0 0 120 166', class: 'dream-back-svg' },
            svgEl('rect', { x: 4, y: 4, width: 112, height: 158, rx: 6, fill: '#1b1917', stroke: '#f04e23', 'stroke-width': 3 }),
            svgEl('rect', { x: 12, y: 12, width: 96, height: 142, rx: 3, fill: 'none', stroke: 'rgba(246,241,231,0.35)', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }),
            svgEl('polygon', { points: '60,44 82,83 60,122 38,83', fill: 'none', stroke: '#f04e23', 'stroke-width': 2.5 }),
            svgEl('circle', { cx: 60, cy: 83, r: 10, fill: '#f6f1e7' })
          )
        )
      );

    if (ph === 'clue') {
      const deckPill = el('span', { class: 'pill pill-ghost', text: t('drmDeckCount', { n: asNum(v.deck_count) }) });
      if (isTv) {
        const drmClueQuip = buildHostQuipBubble(gid, ph, roundNum);
        if (drmClueQuip && drmClueQuip.classList) drmClueQuip.classList.add('as-enter-quip');
        return el('section', { class: 'card card-amber dream-stage-card drm-velvet-stage ddk-constellation center-stage' },
          el('div', { class: 'badge-row as-enter-banner', style: { justifyContent: 'center' } }, el('span', { class: 'pill pill-amber' }, buildDreamMoonSvg(), ` ${t('drmStoryteller')}`), deckPill),
          el('div', { class: 'as-enter-dial' }, buildDecorativeFan()),
          el('h1', { class: 'prompt-headline as-enter-banner', text: t('drmWaitClue', { name: asStr(v.storyteller_name, '?') }) }),
          drmClueQuip,
          buildPlayerChips(st.players, false, true)
        );
      }
      const hand = asArr(v.hand);
      if (!v.is_storyteller) {
        return el('section', { class: 'form-stack dream-phone-shell drm-velvet-stage' },
          el('div', { class: 'card card-accent center-stage dream-compact-card' },
            el('div', { class: 'badge-row', style: { justifyContent: 'center' } }, el('span', { class: 'pill pill-amber' }, buildDreamMoonSvg(), ` ${asStr(v.storyteller_name, '?')}`), deckPill),
            el('h1', { class: 'phone-prompt', text: t('drmWaitClue', { name: asStr(v.storyteller_name, '?') }) }),
            el('p', { class: 'small-note', text: t('drmWaitClueSub') })
          ),
          hand.length ? buildHandGrid(hand, false, null, null) : null
        );
      }
      const cardDraftKey = `dd_card_${roundNum}`;
      const clueDraftKey = `dd_clue_${roundNum}`;
      let selectedIdx = app.drafts[cardDraftKey] !== undefined ? Number(app.drafts[cardDraftKey]) : null;
      if (selectedIdx !== null && !hand.some((c) => asNum(c.idx) === selectedIdx)) selectedIdx = null;
      const pickedInit = selectedIdx !== null ? hand.find((c) => asNum(c.idx) === selectedIdx) : null;
      const previewEl = el('p', { class: 'dream-picked-whisper', hidden: !(pickedInit && pickedInit.whisper), text: pickedInit && pickedInit.whisper ? `“${asStr(pickedInit.whisper)}”` : '' });
      const errBox = el('div', { class: 'field-error', role: 'alert', hidden: true });
      const clueIn = el('input', {
        type: 'text', id: 'dd-clue-input', maxlength: 100, autocomplete: 'off',
        value: asStr(app.drafts[clueDraftKey]), placeholder: t('drmCluePlaceholder'),
        onInput: (e) => { app.drafts[clueDraftKey] = e.target.value; clueIn.removeAttribute('aria-invalid'); errBox.hidden = true; }
      });
      const submitBtn = el('button', { type: 'submit', class: 'btn btn-primary btn-xl btn-block', text: t('drmSendClue') });
      const handGrid = buildHandGrid(hand, true, selectedIdx, (idx, card) => { selectedIdx = idx; app.drafts[cardDraftKey] = idx; errBox.hidden = true; syncHandSelection(handGrid, idx, previewEl, card); });
      const doSubmit = () => {
        const clue = clueIn.value.trim();
        if (selectedIdx === null) { errBox.hidden = false; errBox.textContent = t('drmNeedCard'); return; }
        if (!clue) { errBox.hidden = false; errBox.textContent = t('drmNeedClue'); clueIn.setAttribute('aria-invalid', 'true'); clueIn.focus(); return; }
        errBox.hidden = true;
        clueIn.removeAttribute('aria-invalid');
        sendAction('submit_clue', { card_idx: Number(selectedIdx), clue }, { btn: submitBtn, onSuccess: () => { delete app.drafts[cardDraftKey]; delete app.drafts[clueDraftKey]; } });
      };
      bindImeEnter(clueIn, doSubmit);
      return el('section', { class: 'form-stack dream-phone-shell drm-velvet-stage' },
        el('div', { class: 'badge-row', style: { justifyContent: 'space-between' } }, el('span', { class: 'pill pill-amber' }, buildDreamMoonSvg(), ` ${t('drmStorytellerYou')}`), deckPill),
        el('h1', { class: 'phone-prompt', text: t('drmPickCardClue') }),
        handGrid,
        el('form', { class: 'card form-stack dream-clue-form', onSubmit: (e) => { e.preventDefault(); doSubmit(); } },
          previewEl,
          el('div', { class: 'field' }, el('label', { for: 'dd-clue-input', text: t('drmClueLabel') }), clueIn),
          errBox,
          submitBtn
        )
      );
    }

    if (ph === 'decoy') {
      const subCount = asNum(v.submitted_count);
      const needCount = asNum(v.needed_count);
      const queueNote = asStr(v.storyteller_queue_note).trim();
      const queuePill = queueNote ? el('span', { class: 'pill pill-peri drm-queue-note', text: queueNote }) : null;
      if (isTv) {
        const drmDecoyQuip = buildHostQuipBubble(gid, ph, roundNum);
        if (drmDecoyQuip && drmDecoyQuip.classList) drmDecoyQuip.classList.add('as-enter-quip');
        return el('section', { class: 'card card-accent dream-stage-card drm-velvet-stage ddk-constellation center-stage' },
          el('div', { class: 'as-enter-banner' }, buildClueBanner(v.clue, v.storyteller_name)),
          queuePill,
          el('h1', { class: 'section-title as-enter-banner', text: t('drmWaitDecoys') }),
          buildProgressInline(subCount, needCount, 'drmProgressSubmitted', false),
          drmDecoyQuip,
          buildPlayerChips(st.players, true, true)
        );
      }
      if (v.is_storyteller || v.has_submitted) return buildPhoneSubmittedCard(t('drmDecoySent'));
      if (v.is_decoy_submitter === false) {
        return el('section', { class: 'card card-accent center-stage form-stack drm-velvet-stage' },
          el('div', { class: 'big-emoji' }, iconSvg('moon', { size: 52, className: 'big-svg-icon' })),
          buildClueBanner(v.clue, v.storyteller_name),
          queuePill,
          el('h1', { class: 'phone-prompt', text: t('drmCircleWait') }),
          buildProgressInline(subCount, needCount, 'drmProgressSubmitted', false)
        );
      }
      const hand = asArr(v.hand);
      const decoyDraftKey = `dd_decoy_${roundNum}`;
      let selectedIdx = app.drafts[decoyDraftKey] !== undefined ? Number(app.drafts[decoyDraftKey]) : null;
      if (selectedIdx !== null && !hand.some((c) => asNum(c.idx) === selectedIdx)) selectedIdx = null;
      const pickedInit = selectedIdx !== null ? hand.find((c) => asNum(c.idx) === selectedIdx) : null;
      const previewEl = el('p', { class: 'dream-picked-whisper', hidden: !(pickedInit && pickedInit.whisper), text: pickedInit && pickedInit.whisper ? `“${asStr(pickedInit.whisper)}”` : '' });
      const errBox = el('div', { class: 'field-error', role: 'alert', hidden: true });
      const playBtn = el('button', {
        type: 'button', class: 'btn btn-primary btn-xl btn-block', text: t('drmPlayDecoy'),
        onClick: () => {
          if (selectedIdx === null) { errBox.hidden = false; errBox.textContent = t('drmNeedCard'); return; }
          errBox.hidden = true;
          origSfx('ui_tap');
          sendAction('submit_decoy', { card_idx: Number(selectedIdx) }, { btn: playBtn, onSuccess: () => { delete app.drafts[decoyDraftKey]; } });
        }
      });
      const handGrid = buildHandGrid(hand, true, selectedIdx, (idx, card) => { origSfx('ui_tick'); selectedIdx = idx; app.drafts[decoyDraftKey] = idx; errBox.hidden = true; syncHandSelection(handGrid, idx, previewEl, card); });
      return el('section', { class: 'form-stack dream-phone-shell drm-velvet-stage' },
        buildClueBanner(v.clue, v.storyteller_name, buildProgressInline(subCount, needCount, 'drmProgressSubmitted', true)),
        el('h1', { class: 'phone-prompt', text: t('drmPickDecoy') }),
        handGrid,
        el('div', { class: 'card form-stack dream-action-bar' }, previewEl, errBox, playBtn)
      );
    }

    if (ph === 'vote') {
      const tableCards = asArr(v.table_cards);
      const voteCap = capCrowdGrid(tableCards, isTv, 12);
      const shownVoteCards = voteCap.visible;
      const voteCount = asNum(v.votes_count);
      const needCount = asNum(v.needed_count);
      const canVote = !isTv && !v.is_storyteller && !v.has_voted;
      const gallery = el('div', {
        class: `dream-gallery gs-stagger ${isTv ? 'dream-gallery-tv' : 'dream-gallery-phone'} ${voteCap.isCrowd ? 'crowd-grid' : ''}`.trim(),
        dataset: { count: String(shownVoteCards.length), crowd: voteCap.isCrowd ? 'true' : undefined }
      },
        shownVoteCards.map((card, idx) => {
          const num = idx + 1;
          const isMine = !isTv && Boolean(card.is_mine);
          const cardInfo = { image: asStr(card.image), num, whisper: '', ownerLabel: isMine ? t('drmYourCard') : '' };
          return el('div', { class: 'dream-table-slot as-enter-placard', style: { '--sibling-index': String(idx) } },
            el('div', { class: `dream-card-frame ${isMine ? 'is-mine' : ''}`.trim() },
              buildDreamCardImg(card.image, t('drmCardNum', { n: num }), 'dream-card-img'),
              el('span', { class: 'dream-num-stamp', text: `#${num}` }),
              isMine ? el('span', { class: 'dream-mine-stamp', text: t('drmYourCard') }) : null,
              !isTv ? buildDreamZoomBtn(cardInfo) : null
            ),
            canVote ? el('button', {
              type: 'button',
              class: isMine ? 'btn btn-ghost btn-block dream-vote-btn' : 'btn btn-peri btn-block dream-vote-btn',
              disabled: isMine,
              text: isMine ? t('drmYourCard') : t('drmVoteBtn', { n: num }),
              onClick: (e) => { origSfx('vote_pop'); sendAction('vote', { choice: card.id }, { btn: e.currentTarget }); }
            }) : null
          );
        }),
        voteCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${voteCap.overflow}` }) : null
      );
      if (isTv) {
        return el('section', { class: 'card card-accent dream-stage-card dream-tv-board drm-velvet-stage ddk-constellation' },
          el('div', { class: 'as-enter-banner' }, buildClueBanner(v.clue, v.storyteller_name, buildProgressInline(voteCount, needCount, 'drmProgressVotes', true))),
          gallery
        );
      }
      return el('section', { class: 'form-stack dream-phone-shell drm-velvet-stage' },
        buildClueBanner(v.clue, v.storyteller_name, buildProgressInline(voteCount, needCount, 'drmProgressVotes', true)),
        v.is_storyteller
          ? el('p', { class: 'pill pill-amber pill-wrap dream-status-pill' }, buildDreamMoonSvg(), ` ${t('drmStorytellerWaitVote')}`)
          : v.has_voted
            ? el('p', { class: 'pill pill-lime pill-wrap dream-status-pill' }, iconLabel('check', t('drmVoted')))
            : el('h1', { class: 'phone-prompt', text: t('drmVotePrompt') }),
        gallery
      );
    }

    if (ph === 'reveal') {
      const tableCards = asArr(v.table_cards);
      const revCap = capCrowdGrid(tableCards, isTv, 12, (c) => Boolean(c.is_storyteller));
      const shownRevCards = revCap.visible;
      const deltas = asArr(v.round_deltas);
      const outcomeMap = {
        sweet: { cls: 'is-sweet', svgIcon: buildDreamSparkSvg, label: t('drmOutcomeSweet') },
        all: { cls: 'is-miss', svgIcon: () => iconSvg('groan', { size: 22 }), label: t('drmOutcomeAll') },
        none: { cls: 'is-miss', svgIcon: () => iconSvg('cloud', { size: 22 }), label: t('drmOutcomeNone') },
        duo_hit: { cls: 'is-sweet', svgIcon: buildDreamSparkSvg, label: t('drmOutcomeDuoHit') },
        duo_miss: { cls: 'is-miss', svgIcon: () => iconSvg('moon', { size: 22 }), label: t('drmOutcomeDuoMiss') }
      };
      const out = outcomeMap[asStr(v.outcome)] || outcomeMap.sweet;
      const gallery = el('div', {
        class: `dream-gallery dream-gallery-reveal gs-stagger ${isTv ? 'dream-gallery-tv' : 'dream-gallery-phone'} ${revCap.isCrowd ? 'crowd-grid' : ''}`.trim(),
        dataset: { count: String(shownRevCards.length), crowd: revCap.isCrowd ? 'true' : undefined }
      },
        shownRevCards.map((card, idx) => {
          const num = idx + 1;
          const isSt = Boolean(card.is_storyteller);
          const isPh = Boolean(card.is_phantom);
          const votes = asArr(card.votes);
          const vc = asNum(card.vote_count, votes.length);
          const ownerText = isPh ? t('drmPhantom') : asStr(card.owner_name, '?');
          const voteText = vc === 0 ? t('drmNoVotes') : (vc === 1 ? t('voteSingle') : t('votesCount', { n: vc }));
          const frameCls = ['dream-card-frame'];
          if (isSt) frameCls.push('is-storyteller-win', 'as-stamp', 'as-enter-stamp');
          if (isPh) frameCls.push('is-phantom');
          return el('div', { class: 'dream-table-slot dream-reveal-slot as-enter-placard', style: { '--sibling-index': String(idx) } },
            el('div', { class: frameCls.join(' ') },
              buildDreamCardImg(card.image, t('drmCardNum', { n: num }), 'dream-card-img'),
              el('span', { class: 'dream-num-stamp', text: `#${num}` }),
              isSt ? el('span', { class: 'dream-crown-badge', title: t('drmStoryteller') }, buildDreamCrownSvg()) : null,
              isPh ? el('span', { class: 'dream-phantom-stamp' }, iconLabel('ghost', t('drmPhantom'))) : null,
              !isTv ? buildDreamZoomBtn({ image: asStr(card.image), num, whisper: '', ownerLabel: ownerText, isStoryteller: isSt, isPhantom: isPh, voteSummary: voteText }) : null
            ),
            el('div', { class: 'dream-reveal-meta' },
              isSt
                ? el('span', { class: 'pill pill-amber dream-owner-pill' }, buildDreamCrownMiniSvg(), ` ${ownerText}`)
                : el('span', { class: `pill ${isPh ? 'pill-ghost' : 'pill-teal'} dream-owner-pill`, text: ownerText }),
              el('div', { class: 'dream-voters-strip' },
                votes.length
                  ? votes.slice(0, isTv && revCap.isCrowd ? 4 : votes.length).map((vp) => el('span', { class: 'dream-voter-pill', title: asStr(vp.name) },
                    buildAvatarDot(vp, 'dream-voter-avatar'),
                    el('span', { class: 'dream-voter-name', text: asStr(vp.name) })
                  ))
                  : el('span', { class: 'dream-no-votes', text: t('drmNoVotes') }),
                isTv && revCap.isCrowd && votes.length > 4 ? el('span', { class: 'crowd-more-pill is-mini', text: `+${votes.length - 4}` }) : null
              )
            )
          );
        }),
        revCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${revCap.overflow}` }) : null
      );
      const deltasCap = capCrowdGrid(deltas, isTv, 12);
      const useDreamChomp = isTv && deltasCap.visible.length > 0 && deltasCap.visible.length <= 6 && typeof buildRevealChompWidget === 'function';
      const ddRevKey = `ddk:${st.round}:${asStr(v.clue).slice(0, 20)}`;
      if (isTv && app.ddRevealSfxKey !== ddRevKey) {
        app.ddRevealSfxKey = ddRevKey;
        setTimeout(() => origSfx('clue_chime'), 220);
      }
      const deltasRow = deltas.length
        ? el('div', { class: `dream-deltas-row ${useDreamChomp ? 'dream-chomp-grid' : ''} ${deltasCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: deltasCap.isCrowd ? 'true' : undefined }, 'aria-label': t('drmRoundPts') },
          deltasCap.visible.map((d, idx) => {
            const dv = asNum(d.delta);
            if (useDreamChomp) {
              return makeChompRow({
                player: findPlayerMatch(st.players, d.id, d.name) || d,
                name: asStr(d.name),
                points: dv,
                isWinner: dv >= 3,
                isJinx: false,
                lang,
                delaySec: idx * 0.14,
                theme: 'dream'
              }, ctx);
            }
            const valNode = el('strong', { class: 'dream-delta-val', text: dv > 0 ? `+${dv}` : String(dv) });
            if (isTv && dv > 0) animateScoreTick(valNode, dv, '+');
            return el('div', { class: `dream-delta-pill as-enter-placard ${dv > 0 ? 'is-plus' : ''}`, style: { '--sibling-index': String(idx) } },
              buildAvatarDot(d, 'dream-delta-avatar'),
              el('span', { class: 'dream-delta-name', text: asStr(d.name) }),
              valNode
            );
          }),
          deltasCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${deltasCap.overflow}` }) : null
        )
        : null;
      return el('section', { class: `card ${out.cls === 'is-sweet' ? 'card-amber' : 'card-coral'} dream-stage-card dream-tv-board drm-velvet-stage ddk-constellation` },
        el('div', { class: 'dream-reveal-head as-enter-banner' },
          buildClueBanner(v.clue, v.storyteller_name),
          el('div', { class: `dream-outcome-banner as-enter-stamp ${out.cls}` },
            out.svgIcon(),
            el('span', { text: out.label })
          )
        ),
        gallery,
        deltasRow
      );
    }
  }

  /* ---- 12. MARATÓN ---- */
  if (gid === 'maraton') {
    const goal = asNum(v.goal, 42);
    const igno = asNum(v.ignorancia, 0);
    const activePid = asStr(v.active_pid);
    const activeName = asStr(v.active_name, '?');
    const turn = asNum(v.turn, 0);
    const catId = asStr(v.cat, 'history');
    const catMeta = maratonCatMeta(catId);
    const level = asNum(v.level, 1);
    const qText = maratonText(v.question_en, v.question_es, lang);
    const opts = lang === 'es'
      ? (asArr(v.options_es).length ? asArr(v.options_es) : asArr(v.options_en))
      : (asArr(v.options_en).length ? asArr(v.options_en) : asArr(v.options_es));
    const elimIdx = v.elim_idx !== undefined && v.elim_idx !== null ? asNum(v.elim_idx, -1) : -1;

    const resolveMaratonOutcome = (outcome, winnerName, pts) => {
      if (outcome === 'solo_hit') {
        return {
          cls: 'is-solo',
          isIgno: false,
          iconName: 'check',
          title: t('maratonOutSolo', { name: winnerName || activeName, pts: pts || 2 })
        };
      }
      if (outcome === 'fuzzy_approved') {
        return {
          cls: 'is-solo is-fuzzy-approved',
          isIgno: false,
          iconName: 'check',
          title: tr('mrFuzzyApproved', 'Jury Approved! {name} advances +{pts} km!', '¡El jurado aprobó! ¡{name} avanza +{pts} km!', { name: winnerName || activeName, pts: pts || 2 })
        };
      }
      if (outcome === 'fuzzy_rejected') {
        return {
          cls: 'is-ignorancia is-fuzzy-rejected',
          isIgno: false,
          iconName: 'cross',
          title: tr('mrFuzzyRejected', 'Jury Rejected! Close, but no km awarded.', '¡El jurado rechazó! Casi, sin km esta vez.', { name: activeName })
        };
      }
      if (outcome === 'choice_hit') {
        return {
          cls: 'is-choice',
          isIgno: false,
          iconName: 'check',
          title: t('maratonOutChoice', { name: winnerName || activeName, pts: pts || 1 })
        };
      }
      if (outcome === 'stolen') {
        return {
          cls: 'is-steal',
          isIgno: false,
          iconName: 'bolt',
          title: t('maratonOutSteal', { name: winnerName, pts: pts || 1 })
        };
      }
      return {
        cls: 'is-ignorancia',
        isIgno: true,
        iconName: '',
        title: t('maratonOutIgnorancia')
      };
    };

    const buildFuzzyCompare = (fuzzyText, officialAns) => el('div', { class: 'mr-fuzzy-compare' },
      el('div', { class: 'mr-fuzzy-plaque is-typed' },
        el('span', { class: 'mr-fuzzy-plaque-label', text: tr('mrFuzzyTyped', '{name} typed', '{name} escribió', { name: activeName }) }),
        el('strong', { class: 'mr-fuzzy-plaque-value', text: fuzzyText || '—' })
      ),
      el('span', { class: 'mr-fuzzy-vs', 'aria-hidden': 'true' }, iconSvg('eye', { size: 22 })),
      el('div', { class: 'mr-fuzzy-plaque is-official' },
        el('span', { class: 'mr-fuzzy-plaque-label', text: tr('mrFuzzyOfficial', 'Official Answer', 'Respuesta oficial') }),
        el('strong', { class: 'mr-fuzzy-plaque-value', text: officialAns || '—' })
      )
    );

    const buildFuzzyTally = (approveCount, rejectCount, votesNeeded) => el('div', { class: 'mr-fuzzy-tally', 'aria-live': 'polite' },
      el('span', { class: 'pill pill-lime mr-fuzzy-count is-approve' },
        iconLabel('check', `${tr('mrFuzzyApprove', 'Count It!', '¡Válida!')} · ${approveCount} / ${votesNeeded}`)
      ),
      el('span', { class: 'pill pill-coral mr-fuzzy-count is-reject' },
        iconLabel('cross', `${tr('mrFuzzyReject', 'No Way!', '¡No cuenta!')} · ${rejectCount} / ${votesNeeded}`)
      )
    );

    const fuzzyText = asStr(v.fuzzy_text);
    const officialAns = asStr(v.official_answer) || maratonText(v.answer_en, v.answer_es, lang) || (opts[asNum(v.correct_idx, -1)] ? asStr(opts[asNum(v.correct_idx)]) : '');
    const approveCount = asNum(v.approve_count, 0);
    const rejectCount = asNum(v.reject_count, 0);
    const votesNeeded = Math.max(1, asNum(v.votes_needed, 1));

    if (isTv) {
      const track = el('div', {
        class: 'maraton-track-wrap as-enter-dial',
        style: {
          background: 'transparent',
          border: 'none',
          boxShadow: 'none',
          padding: '0.05rem 0'
        }
      }, buildMaratonTrackSvg(st.players, igno, goal, activePid, lang));
      const goalPill = el('span', { id: 'maraton-goal-pill', class: 'pill pill-amber', text: `${goal} km` });
      const ignoPill = el('span', { class: 'pill pill-coral maraton-igno-pill' },
        iconLabel('skull', `${t('maratonIgnorancia')}: ${igno} km`)
      );
      const isAutosaved = asNum(v.turn, 0) > 0 || asArr(st.players).some((p) => asNum(p.score) > 0);
      const autosavePill = isAutosaved
        ? el('span', { id: 'maraton-autosave-pill', class: 'pill pill-lime maraton-autosave-pill' },
          iconLabel('check', tr('maratonAutosaved', 'Saved', 'Guardado'))
        )
        : null;
      const mapBtn = el('button', {
        type: 'button',
        id: 'maraton-open-map-btn',
        class: 'btn btn-chip btn-secondary maraton-map-btn',
        onClick: () => {
          if (typeof ctx.openMaratonMap === 'function') ctx.openMaratonMap(st);
        }
      }, iconLabel('chart_curve', tr('maratonOpenMap', 'Map', 'Mapa')));
      const thievesTried = asArr(v.thieves_tried);

      if (ph === 'pick_cat') {
        return el('section', { class: 'card maraton-stage maraton-pick-stage mr-garland-strip' },
          el('div', { class: 'maraton-head-bar as-enter-banner' },
            el('div', { class: 'badge-row' }, el('span', { class: 'pill pill-teal', text: t('maratonTurn', { n: turn + 1 }) }), goalPill, ignoPill, autosavePill),
            el('div', { class: 'badge-row maraton-active-chip' },
              el('span', { class: 'pill pill-amber' }, iconLabel('runner', t('maratonPickingCat', { name: activeName }))),
              mapBtn
            )
          ),
          el('div', { class: 'maraton-cat-grid' },
            MARATON_CATS.map((c, idx) => el('div', { class: 'maraton-cat-card as-enter-placard', style: { '--cat-accent': c.color, '--sibling-index': String(idx) } },
              el('img', { class: 'maraton-cat-icon maraton-cat-img', src: assetUrl(c.art), alt: '', decoding: 'sync', loading: 'eager' }),
              el('span', { class: 'maraton-cat-label maraton-cat-title', text: lang === 'es' ? c.es : c.en })
            ))
          ),
          el('div', { class: 'maraton-lvl-row maraton-diff-row as-enter-banner' },
            [1, 2, 3].map((lv) => el('span', { class: `pill pill-ghost maraton-lvl-btn is-lvl-${lv} maraton-diff-pill`, dataset: { level: String(lv) } },
              maratonDifficultyStars(lv), ' ', maratonDiffLabel(lv)
            ))
          ),
          track
        );
      }

      if (ph === 'answer') {
        const optsShown = Boolean(v.options_shown);
        return el('section', { class: 'card maraton-stage maraton-qa-stage mr-garland-strip' },
          el('div', { class: 'maraton-qa-split has-art' },
            el('div', { class: 'maraton-art-col as-enter-placard' },
              el('div', { class: 'maraton-art-card maraton-art-frame', style: { '--cat-accent': catMeta.color } },
                buildMaratonArt(v.art, catId, v.custom_image, 'maraton-art-img', maratonCatLabel(catId, lang)),
                el('span', { class: 'maraton-cat-medallion', text: maratonCatLabel(catId, lang) })
              ),
              el('div', { class: 'badge-row' },
                el('span', { class: 'pill pill-ghost' }, maratonDifficultyStars(level), ' ', maratonDiffLabel(level)),
                el('span', { class: `pill maraton-pts-pill ${optsShown ? 'is-opts' : 'is-solo'}`, text: optsShown ? t('maratonPtsOptions') : t('maratonPtsSolo') })
              )
            ),
            el('div', { class: 'maraton-question-card maraton-q-col as-enter-banner' },
              el('div', { class: 'maraton-head-bar' },
                el('div', { class: 'badge-row' },
                  el('span', { class: 'pill pill-amber' }, iconLabel('runner', activeName)),
                  goalPill,
                  ignoPill,
                  autosavePill
                ),
                mapBtn
              ),
              el('h1', { class: 'maraton-question-text maraton-q-text', text: qText }),
              optsShown && opts.length
                ? el('div', { class: 'maraton-opts-grid' },
                  opts.map((opt, idx) => el('div', { class: 'maraton-opt-tile maraton-opt-btn is-readonly as-enter-placard', style: { '--sibling-index': String(idx) } },
                    el('span', { class: 'opt-letter maraton-opt-letter', text: String.fromCharCode(65 + idx) }),
                    el('span', { class: 'maraton-opt-label', text: asStr(opt) })
                  ))
                )
                : el('div', { class: 'maraton-status-pill' }, el('span', { class: 'as-live-dot', 'aria-hidden': 'true' }), t('maratonAnsweringSolo', { name: activeName }))
            )
          ),
          track
        );
      }

      if (ph === 'fuzzy_vote') {
        return el('section', { class: 'card maraton-stage mr-garland-strip' },
          el('div', { class: 'mr-fuzzy-jury as-enter-banner' },
            el('div', { class: 'maraton-head-bar' },
              el('div', { class: 'badge-row', style: { justifyContent: 'center' } },
                el('span', { class: 'pill pill-amber' }, iconLabel('info', tr('mrFuzzyTitle', 'Close Call! Jury Votes!', '¡Casi! ¡Vota el Jurado!'))),
                el('span', { class: 'pill pill-teal', text: maratonCatLabel(catId, lang) }),
                goalPill,
                ignoPill,
                autosavePill
              ),
              mapBtn
            ),
            el('h1', { class: 'maraton-question-text mr-fuzzy-title', text: tr('mrFuzzyTitle', 'Close Call! You Decide!', '¡Casi! ¡Ustedes deciden!') }),
            el('p', { class: 'mr-fuzzy-question', text: qText }),
            buildFuzzyCompare(fuzzyText, officialAns),
            buildFuzzyTally(approveCount, rejectCount, votesNeeded)
          ),
          track
        );
      }

      if (ph === 'steal') {
        return el('section', { class: 'card maraton-stage maraton-steal-stage mr-garland-strip' },
          el('div', { class: 'maraton-steal-banner mr-steal-flash as-enter-stamp' },
            el('span', { class: 'maraton-steal-text', text: t('maratonStealOpen') }),
            el('div', { class: 'badge-row' },
              el('span', { id: 'maraton-thieves-count', class: 'pill pill-amber', text: t('mrStealAttempts', { n: thievesTried.length, max: Math.max(1, asArr(st.players).length - 1) }) }),
              el('span', { id: 'maraton-thieves-avatars', class: 'mr-thieves-avatars', hidden: thievesTried.length === 0 },
                thievesTried.slice(0, 6).map((tid) => {
                  const tp = findPlayerMatch(st.players, asStr(tid), '');
                  return buildAvatarDot(tp || { id: asStr(tid), name: '?' }, 'mr-thief-dot');
                }),
                thievesTried.length > 6 ? el('span', { class: 'crowd-more-pill is-mini', text: `+${thievesTried.length - 6}` }) : null
              ),
              autosavePill,
              mapBtn
            )
          ),
          el('div', { class: 'maraton-qa-split has-art' },
            el('div', { class: 'maraton-art-col as-enter-placard' },
              el('div', { class: 'maraton-art-card maraton-art-frame is-compact', style: { '--cat-accent': catMeta.color } },
                buildMaratonArt(v.art, catId, v.custom_image, 'maraton-art-img', maratonCatLabel(catId, lang)),
                el('span', { class: 'maraton-cat-medallion', text: maratonCatLabel(catId, lang) })
              )
            ),
            el('div', { class: 'maraton-question-card maraton-q-col as-enter-banner' },
              el('h1', { class: 'maraton-question-text maraton-q-text', text: qText }),
              el('div', { class: 'maraton-opts-grid' },
                opts.map((opt, idx) => el('div', { class: `maraton-opt-tile maraton-opt-btn is-readonly as-enter-placard ${idx === elimIdx ? 'is-elim' : ''}`.trim(), style: { '--sibling-index': String(idx) } },
                  el('span', { class: 'opt-letter maraton-opt-letter', text: String.fromCharCode(65 + idx) }),
                  el('span', { class: 'maraton-opt-label', text: asStr(opt) })
                ))
              )
            )
          ),
          track
        );
      }

      if (ph === 'reveal') {
        const outcome = asStr(v.outcome, 'ignorancia');
        const winnerName = asStr(v.winner_name);
        const pts = asNum(v.points_awarded, 0);
        const outMeta = resolveMaratonOutcome(outcome, winnerName, pts);
        const ansText = maratonText(v.answer_en, v.answer_es, lang) || (opts[asNum(v.correct_idx, -1)] ? asStr(opts[asNum(v.correct_idx)]) : '');
        const citRaw = maratonText(v.citation_en, v.citation_es, lang);
        const mrHappy = !outMeta.isIgno && Boolean(winnerName) && pts > 0;
        if (typeof playRevealChompOnce === 'function') {
          playRevealChompOnce(`mr:${asNum(v.turn)}:${outcome}`, mrHappy ? 'happy' : 'sad', 240);
        }
        const mrChompPlayer = mrHappy
          ? findPlayerMatch(st.players, '', winnerName)
          : findPlayerMatch(st.players, activePid, '');
        const mrChompName = mrHappy
          ? winnerName
          : (outMeta.isIgno ? (lang === 'es' ? 'Ignorancia' : 'Ignorance') : (mrChompPlayer ? asStr(mrChompPlayer.name, '?') : '?'));
        const mrChomp = makeChompRow({
          player: mrChompPlayer,
          name: mrChompName,
          points: mrHappy ? pts : 0,
          isWinner: mrHappy,
          isJinx: false,
          lang,
          delaySec: 0.16
        }, ctx);
        return el('section', { class: 'card maraton-stage maraton-reveal-stage mr-garland-strip' },
          el('div', { class: 'maraton-head-bar as-enter-banner' },
            el('div', { class: 'badge-row' }, goalPill, ignoPill, autosavePill),
            mapBtn
          ),
          el('div', { class: `maraton-outcome-banner as-enter-stamp ${outMeta.cls}` },
            outMeta.isIgno ? el('img', { class: 'maraton-igno-mini', src: assetUrl('/maraton_art/ignorancia.svg'), alt: '', decoding: 'sync' }) : null,
            !outMeta.isIgno && outMeta.iconName ? iconSvg(outMeta.iconName, { size: 22 }) : null,
            el('span', { class: 'maraton-outcome-text', text: outMeta.title })
          ),
          mrChomp ? el('div', { class: 'maraton-chomp-wrap' }, mrChomp) : null,
          el('div', { class: 'maraton-reveal-body as-enter-placard' },
            el('p', { class: 'maraton-reveal-q', text: qText }),
            el('div', { class: 'maraton-answer-card as-enter-stamp' }, el('span', { class: 'pill pill-lime', text: t('maratonCorrectAnswer') }), el('strong', { class: 'maraton-answer-text', text: ansText })),
            citRaw ? el('div', { class: 'maraton-citation-plaque as-enter-banner' }, formatMaratonCitation(citRaw)) : null
          ),
          track
        );
      }

      return el('section', { class: 'card maraton-stage center-stage' }, el('h1', { class: 'stage-title', text: gameTitle('maraton') }), track);
    }

    // Phone Maratón
    const myPid = app.session ? asStr(app.session.player_id) : '';
    const isActive = Boolean(v.is_active || (myPid && activePid === myPid));
    const myKm = me ? asNum(me.score) : 0;
    const raceMini = el('div', { class: 'maraton-phone-race-mini' },
      el('span', { class: 'pill pill-teal', text: `${t('maratonYourKm')}: ${myKm} / ${goal} km` }),
      el('span', { class: 'pill pill-coral' }, iconLabel('skull', `${igno} km`))
    );

    if (ph === 'pick_cat') {
      if (!isActive) {
        return el('section', { class: 'card center-stage form-stack maraton-phone-shell' },
          el('div', { class: 'big-emoji' }, iconSvg('runner', { size: 52, className: 'big-svg-icon' })),
          el('h1', { class: 'phone-prompt', text: t('maratonPickingCat', { name: activeName }) }),
          raceMini,
          el('p', { class: 'small-note', text: t('maratonWatchTurn') })
        );
      }
      let selLevel = asNum(app.drafts.maratonLevel, 1);
      if (selLevel < 1 || selLevel > 3) selLevel = 1;
      const diffBtns = [];
      const diffRow = el('div', { class: 'maraton-lvl-row maraton-diff-picker', role: 'group', 'aria-label': t('maratonDifficulty') },
        [1, 2, 3].map((lv) => {
          const b = el('button', {
            type: 'button',
            class: `maraton-lvl-btn is-lvl-${lv} btn btn-chip maraton-diff-btn ${selLevel === lv ? 'is-selected btn-amber' : 'btn-secondary'}`,
            dataset: { level: String(lv) }, 'aria-pressed': selLevel === lv ? 'true' : 'false',
            onClick: () => {
              selLevel = lv; app.drafts.maratonLevel = lv;
              diffBtns.forEach((btnNode, idx) => {
                const on = idx + 1 === lv;
                btnNode.classList.toggle('is-selected', on);
                btnNode.classList.toggle('btn-amber', on);
                btnNode.classList.toggle('btn-secondary', !on);
                btnNode.setAttribute('aria-pressed', on ? 'true' : 'false');
              });
            }
          }, maratonDifficultyStars(lv), ' ', maratonDiffLabel(lv));
          diffBtns.push(b);
          return b;
        })
      );
      const goalRow = (turn === 0 && me && me.is_vip)
        ? el('div', { class: 'maraton-goal-picker', role: 'group', 'aria-label': t('maratonGoalLabel') },
          el('span', { class: 'field-label', text: t('maratonGoalLabel') }),
          el('div', { class: 'maraton-goal-row btn-row' },
            [10, 21, 42].map((gVal) => el('button', {
              type: 'button',
              class: `btn btn-chip maraton-goal-btn ${goal === gVal ? 'is-selected btn-teal' : 'btn-secondary'}`,
              dataset: { goal: String(gVal) }, 'aria-pressed': goal === gVal ? 'true' : 'false',
              text: `${gVal} km`,
              onClick: (e) => sendAction('set_goal', { goal: gVal }, { btn: e.currentTarget })
            }))
          )
        )
        : null;
      return el('section', { class: 'card form-stack maraton-phone-shell' },
        el('div', { class: 'badge-row', style: { justifyContent: 'space-between' } }, el('span', { class: 'pill pill-amber', text: t('maratonYourTurn') }), el('span', { id: 'maraton-goal-pill', class: 'pill pill-teal', text: `${goal} km` })),
        goalRow,
        el('span', { class: 'field-label', text: t('maratonDifficulty') }),
        diffRow,
        el('h1', { class: 'phone-prompt', text: t('maratonPickCategory') }),
        el('div', { class: 'maraton-cat-grid is-phone' },
          MARATON_CATS.map((c) => el('button', {
            type: 'button', class: 'maraton-cat-card maraton-cat-btn as-press', style: { '--cat-accent': c.color },
            onClick: (e) => sendAction('pick_cat', { cat: c.id, level: selLevel }, { btn: e.currentTarget })
          },
            el('img', { class: 'maraton-cat-icon maraton-cat-img', src: assetUrl(c.art), alt: '', decoding: 'sync' }),
            el('span', { class: 'maraton-cat-label maraton-cat-title', text: lang === 'es' ? c.es : c.en })
          ))
        )
      );
    }

    const thievesTried = asArr(v.thieves_tried).map(String);

    if (ph === 'answer') {
      if (!isActive) {
        return el('section', { class: 'card center-stage form-stack maraton-phone-shell' },
          el('div', { class: 'big-emoji' }, iconSvg('bolt', { size: 52, className: 'big-svg-icon' })),
          el('h1', { class: 'phone-prompt', text: t('maratonReadySteal') }),
          el('p', { class: 'subtitle', text: t('maratonAnsweringSolo', { name: activeName }) }),
          raceMini
        );
      }
      const optsShown = Boolean(v.options_shown);
      const artThumb = el('div', { class: 'maraton-art-card maraton-art-frame is-phone', style: { '--cat-accent': catMeta.color } },
        buildMaratonArt(v.art, catId, v.custom_image, 'maraton-art-img', maratonCatLabel(catId, lang)),
        el('span', { class: 'maraton-cat-medallion', text: maratonCatLabel(catId, lang) })
      );
      if (!optsShown) {
        const dk = `m_solo_${turn}`;
        const errBox = el('p', { class: 'field-error', role: 'alert', hidden: true });
        const soloIn = el('input', {
          type: 'text', id: 'maraton-solo-in', class: 'maraton-solo-input', maxlength: 80, autocomplete: 'off',
          value: app.drafts[dk] || '', placeholder: t('maratonSoloPlaceholder'),
          onInput: (e) => { app.drafts[dk] = e.target.value; soloIn.removeAttribute('aria-invalid'); errBox.hidden = true; }
        });
        const submitBtn = el('button', { type: 'submit', class: 'btn btn-primary btn-xl btn-block', text: t('maratonSubmitSolo') });
        const doSolo = () => {
          const txt = soloIn.value.trim();
          if (!txt) { errBox.hidden = false; errBox.textContent = t('maratonSoloPlaceholder'); soloIn.setAttribute('aria-invalid', 'true'); soloIn.focus(); return; }
          sendAction('submit_solo', { text: txt }, { btn: submitBtn, onSuccess: () => { delete app.drafts[dk]; } });
        };
        bindImeEnter(soloIn, doSolo);
        return el('section', { class: 'card form-stack maraton-phone-shell' },
          el('div', { class: 'badge-row', style: { justifyContent: 'space-between' } },
            el('span', { class: 'pill pill-teal' }, maratonCatLabel(catId, lang), ' · ', maratonDifficultyStars(level)),
            el('span', { class: 'pill maraton-pts-pill is-solo', text: t('maratonPtsSolo') })
          ),
          artThumb,
          el('h1', { class: 'phone-prompt', text: qText }),
          el('form', { class: 'maraton-solo-form form-stack', onSubmit: (e) => { e.preventDefault(); doSolo(); } },
            el('label', { for: 'maraton-solo-in', class: 'visually-hidden', text: t('maratonSoloPlaceholder') }),
            soloIn, errBox, submitBtn
          ),
          el('div', { class: 'maraton-action-row btn-row' },
            el('button', { type: 'button', class: 'btn btn-amber maraton-btn-options', text: t('maratonShowOptions'), onClick: (e) => sendAction('show_options', {}, { btn: e.currentTarget }) }),
            el('button', { type: 'button', class: 'btn btn-ghost maraton-btn-pass', text: t('maratonPass'), onClick: (e) => sendAction('pass', {}, { btn: e.currentTarget }) })
          )
        );
      }
      return el('section', { class: 'card form-stack maraton-phone-shell' },
        el('div', { class: 'badge-row', style: { justifyContent: 'space-between' } },
          el('span', { class: 'pill pill-teal' }, maratonCatLabel(catId, lang), ' · ', maratonDifficultyStars(level)),
          el('span', { class: 'pill maraton-pts-pill is-opts', text: t('maratonPtsOptions') })
        ),
        artThumb,
        el('h1', { class: 'phone-prompt', text: qText }),
        el('div', { class: 'maraton-opts-stack' },
          opts.map((opt, idx) => el('button', { type: 'button', class: 'maraton-opt-btn as-press', onClick: (e) => sendAction('submit_choice', { idx }, { btn: e.currentTarget }) },
            el('span', { class: 'opt-letter maraton-opt-letter', text: String.fromCharCode(65 + idx) }),
            el('span', { class: 'maraton-opt-label', text: asStr(opt) })
          ))
        ),
        el('button', { type: 'button', class: 'btn btn-ghost maraton-btn-pass', text: t('maratonPass'), onClick: (e) => sendAction('pass', {}, { btn: e.currentTarget }) })
      );
    }

    if (ph === 'fuzzy_vote') {
      const canVote = Boolean(v.can_vote);
      if (!canVote) {
        if (!isActive && me && me.submitted) return buildPhoneSubmittedCard();
        return el('section', { class: 'card center-stage form-stack maraton-phone-shell mr-fuzzy-jury is-phone is-waiting' },
          el('div', { class: 'big-emoji' }, iconSvg('clock', { size: 52, className: 'big-svg-icon' })),
          el('h1', { class: 'phone-prompt', text: tr('mrFuzzyWaiting', 'The jury is reviewing your answer…', 'El jurado está revisando tu respuesta…') }),
          buildFuzzyCompare(fuzzyText, officialAns),
          buildFuzzyTally(approveCount, rejectCount, votesNeeded),
          raceMini
        );
      }
      return el('section', { class: 'card form-stack maraton-phone-shell mr-fuzzy-jury is-phone' },
        el('div', { class: 'badge-row', style: { justifyContent: 'space-between' } },
          el('span', { class: 'pill pill-amber' }, iconLabel('info', tr('mrFuzzyTitle', 'Close Call! Jury!', '¡Casi! ¡Jurado!'))),
          el('span', { class: 'pill pill-teal', text: maratonCatLabel(catId, lang) })
        ),
        el('h1', { class: 'phone-prompt mr-fuzzy-title', text: tr('mrFuzzyTitle', 'Close Call! You Decide!', '¡Casi! ¡Ustedes deciden!') }),
        el('p', { class: 'mr-fuzzy-question', text: qText }),
        buildFuzzyCompare(fuzzyText, officialAns),
        buildFuzzyTally(approveCount, rejectCount, votesNeeded),
        el('div', { class: 'mr-fuzzy-vote-btns btn-row' },
          el('button', {
            type: 'button',
            class: 'btn btn-lime btn-xl btn-block mr-fuzzy-approve-btn as-press',
            onClick: (e) => sendAction('fuzzy_vote', { approve: true }, { btn: e.currentTarget })
          }, iconLabel('check', tr('mrFuzzyApprove', 'Count It!', '¡Válida!'))),
          el('button', {
            type: 'button',
            class: 'btn btn-coral btn-xl btn-block mr-fuzzy-reject-btn as-press',
            onClick: (e) => sendAction('fuzzy_vote', { approve: false }, { btn: e.currentTarget })
          }, iconLabel('cross', tr('mrFuzzyReject', 'No Way!', '¡No cuenta!')))
        ),
        raceMini
      );
    }

    if (ph === 'steal') {
      if (isActive) {
        return el('section', { class: 'card center-stage form-stack maraton-phone-shell' },
          el('div', { class: 'big-emoji' }, iconSvg('groan', { size: 52, className: 'big-svg-icon' })),
          el('h1', { class: 'phone-prompt', text: t('maratonOopsSteal') }),
          raceMini
        );
      }
      if (myPid && thievesTried.includes(myPid)) {
        return el('section', { class: 'card center-stage form-stack maraton-phone-shell' },
          el('div', { class: 'big-emoji' }, iconSvg('clock', { size: 52, className: 'big-svg-icon' })),
          el('h1', { class: 'phone-prompt', text: t('maratonMissedWait') }),
          raceMini
        );
      }
      if (!v.can_steal) {
        return el('section', { class: 'card center-stage form-stack maraton-phone-shell' },
          el('div', { class: 'big-emoji' }, iconSvg('eye', { size: 52, className: 'big-svg-icon' })),
          el('h1', { class: 'phone-prompt', text: t('maratonStealOpen') }),
          raceMini
        );
      }
      return el('section', { class: 'card form-stack maraton-phone-shell maraton-steal-stage' },
        el('div', { class: 'maraton-steal-banner is-phone' }, el('span', { class: 'maraton-steal-text', text: t('maratonStealCta') })),
        el('h1', { class: 'phone-prompt', text: qText }),
        el('div', { class: 'maraton-opts-stack' },
          opts.map((opt, idx) => {
            const isElim = idx === elimIdx;
            return el('button', { type: 'button', class: `maraton-opt-btn as-press ${isElim ? 'is-elim' : ''}`.trim(), disabled: isElim, onClick: (e) => sendAction('steal', { idx }, { btn: e.currentTarget }) },
              el('span', { class: 'opt-letter maraton-opt-letter', text: String.fromCharCode(65 + idx) }),
              el('span', { class: 'maraton-opt-label', text: asStr(opt) })
            );
          })
        )
      );
    }

    if (ph === 'reveal') {
      const outcome = asStr(v.outcome, 'ignorancia');
      const winnerName = asStr(v.winner_name);
      const pts = asNum(v.points_awarded, 0);
      const outMeta = resolveMaratonOutcome(outcome, winnerName, pts);
      const ansText = maratonText(v.answer_en, v.answer_es, lang) || (opts[asNum(v.correct_idx, -1)] ? asStr(opts[asNum(v.correct_idx)]) : '');
      const citRaw = maratonText(v.citation_en, v.citation_es, lang);
      return el('section', { class: 'card form-stack maraton-phone-shell maraton-reveal-stage' },
        el('div', { class: `maraton-outcome-banner is-phone ${outMeta.cls}` },
          outMeta.isIgno ? el('img', { class: 'maraton-igno-mini', src: assetUrl('/maraton_art/ignorancia.svg'), alt: '', decoding: 'sync' }) : null,
          !outMeta.isIgno && outMeta.iconName ? iconSvg(outMeta.iconName, { size: 20 }) : null,
          el('span', { class: 'maraton-outcome-text', text: outMeta.title })
        ),
        el('div', { class: 'maraton-answer-card' }, el('span', { class: 'pill pill-lime', text: t('maratonCorrectAnswer') }), el('strong', { class: 'maraton-answer-text', text: ansText })),
        citRaw ? el('div', { class: 'maraton-citation-plaque' }, formatMaratonCitation(citRaw)) : null,
        raceMini
      );
    }

    return el('section', { class: 'card center-stage maraton-phone-shell' }, el('h1', { class: 'phone-prompt', text: gameTitle('maraton') }), raceMini);
  }

  return null;
}
