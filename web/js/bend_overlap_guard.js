/* TV Slop — Live Browser Bridge for the Formally Proven Bend 2 Runtime Anti-Overlap Solver */
/* Zero transform mutations: applies adjustments strictly via CSS `translate` so animations/tilts remain intact. */

const DEFAULT_GAP = 6;
const MAX_GROUP_BOXES = 28;
const SHIFT_ATTR = 'data-bend-shifted';

let pendingRaf = null;
let resizeTimer = null;
let lastGetBendUI = null;
let lastRole = 'tv';
let listenersInstalled = false;

function isNodeVisible(el) {
  if (!el || !el.isConnected) return false;
  const cs = window.getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
  const r = el.getBoundingClientRect();
  return r.width > 1 && r.height > 1;
}

function resetPreviousShifts() {
  const nodes = document.querySelectorAll(`[${SHIFT_ATTR}="1"]`);
  nodes.forEach((el) => {
    el.style.translate = '';
    el.removeAttribute(SHIFT_ATTR);
  });
}

function collectVisible(selectors, root) {
  const scope = root || document;
  const out = [];
  const seen = new Set();
  for (const sel of selectors) {
    let list;
    try { list = scope.querySelectorAll(sel); } catch { continue; }
    for (const el of list) {
      if (seen.has(el) || !isNodeVisible(el)) continue;
      seen.add(el);
      out.push(el);
    }
  }
  return out;
}

function toRectPayload(el, id, pinned, vw, vh) {
  const r = el.getBoundingClientRect();
  const x = Math.max(0, Math.min(vw, Math.round(r.left)));
  const y = Math.max(0, Math.min(vh, Math.round(r.top)));
  const w = Math.max(0, Math.min(vw, Math.round(r.width)));
  const h = Math.max(0, Math.min(vh, Math.round(r.height)));
  return { id, x, y, w, h, pinned: Boolean(pinned) };
}

function runGroup(bend, name, pinnedEls, movableEls, vw, vh, gap, mode, stats) {
  const total = pinnedEls.length + movableEls.length;
  if (movableEls.length === 0 || total < 2 || total > MAX_GROUP_BOXES) return;

  const byId = new Map();
  const rects = [];
  let nextId = 1;

  for (const el of pinnedEls) {
    const id = nextId++;
    byId.set(id, el);
    rects.push(toRectPayload(el, id, true, vw, vh));
  }
  for (const el of movableEls) {
    if (pinnedEls.includes(el)) continue;
    const id = nextId++;
    byId.set(id, el);
    rects.push(toRectPayload(el, id, false, vw, vh));
  }
  if (rects.length < 2) return;

  let res;
  try {
    const raw = bend.resolve_overlaps(JSON.stringify({ vw, vh, gap, mode, rects }));
    res = JSON.parse(raw);
  } catch {
    return;
  }
  if (!res || typeof res !== 'object') return;

  const shifts = Array.isArray(res.shifts) ? res.shifts : [];
  let applied = 0;
  for (const sh of shifts) {
    const el = byId.get(sh.id);
    const dx = Number(sh.dx) || 0;
    const dy = Number(sh.dy) || 0;
    if (!el || (dx === 0 && dy === 0)) continue;
    el.style.translate = `${dx}px ${dy}px`;
    el.setAttribute(SHIFT_ATTR, '1');
    applied++;
  }

  const rem = Number(res.remaining) || 0;
  stats.checked += rects.length;
  stats.moved += applied;
  stats.remaining += rem;
  stats.groups.push({ name, count: rects.length, moved: applied, remaining: rem });
}

function runTvGroups(bend, vw, vh, stats) {
  // Group A: TV floating banners/ribbons vs pinned cards, artwork, header, and cast bar (vertical separation)
  const pinnedA = collectVisible([
    '#tv-topbar',
    '#tv-cast-bar',
    '.dream-table-slot',
    '.dd-fighter-art',
    '.dd-fighter-stage',
    '.draw-preview',
    '.qc-prompt-box',
    '.qc-placard',
    '.bf-tile',
    '.fm-lot-card',
    '.hc-confessional',
    '.maraton-reveal-body',
    '.maraton-track-wrap',
    '.shelf-hero-copy .shelf-cta-chip'
  ]);
  const movableA = collectVisible([
    '.dream-outcome-banner',
    '.dd-corner-tag',
    '.dd-underdog-stamp',
    '.dd-belt-badge',
    '.qc-sweep-stamp',
    '.hc-ep-pill',
    '.maraton-outcome-banner',
    '.maraton-resume-banner',
    '.stage-caption'
  ]);
  runGroup(bend, 'tv_banners_vs_cards', pinnedA, movableA, vw, vh, DEFAULT_GAP, 2, stats);

  // Group B: Vibe Scale horizontal reveal pins/chips (horizontal separation)
  const vsChips = collectVisible(['.vs-guess-pin', '.vibe-pin', '.vibe-score-chip']);
  if (vsChips.length >= 2) {
    runGroup(bend, 'tv_vibe_pins_h', [], vsChips, vw, vh, DEFAULT_GAP, 1, stats);
  }

  // Group C: Clue Babble spiral chips vs center hub & siblings (2D separation)
  const cbHub = collectVisible(['.cb-center-hub', '.cb-hub-core']);
  const cbItems = collectVisible(['.cb-spiral-node', '.cb-spiral-item', '.cb-guess-chip']);
  if (cbItems.length >= 1 && cbHub.length >= 1) {
    runGroup(bend, 'tv_clue_spiral_2d', cbHub, cbItems, vw, vh, DEFAULT_GAP, 0, stats);
  }

  // Group D: Active stage captions/axis labels vs bottom cast bar (vertical separation)
  const castBar = collectVisible(['#tv-cast-bar']);
  const captions = collectVisible(['.stage-caption', '.so-axis-label', '.vibe-ends']);
  if (castBar.length >= 1 && captions.length >= 1) {
    runGroup(bend, 'tv_captions_vs_castbar', castBar, captions, vw, vh, 4, 2, stats);
  }
}

function runPhoneGroups(bend, vw, vh, stats) {
  // Group B (Phone): Doodle Duel fullscreen top-left pills (horizontal separation)
  const ddTopLeft = collectVisible(['.draw-fs-top-left > *']);
  if (ddTopLeft.length >= 2) {
    runGroup(bend, 'phone_dd_top_left_h', [], ddTopLeft, vw, vh, DEFAULT_GAP, 1, stats);
  }
}

export function runBendOverlapGuardNow(getBendUI, opts = {}) {
  const bend = typeof getBendUI === 'function' ? getBendUI() : null;
  if (!bend || typeof bend.resolve_overlaps !== 'function') return null;
  const role = opts.role || lastRole || (document.body.classList.contains('role-tv') ? 'tv' : 'player');
  const vw = Math.max(1, Math.round(window.innerWidth || 1280));
  const vh = Math.max(1, Math.round(window.innerHeight || 720));

  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  resetPreviousShifts();

  const stats = {
    ran: true,
    role,
    checked: 0,
    moved: 0,
    remaining: 0,
    ms: 0,
    groups: []
  };

  if (role === 'tv') {
    runTvGroups(bend, vw, vh, stats);
  } else {
    runPhoneGroups(bend, vw, vh, stats);
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  stats.ms = Number((t1 - t0).toFixed(2));
  window.__bendOverlapStats = stats;
  return stats;
}

function ensureGlobalListeners() {
  if (listenersInstalled || typeof window === 'undefined') return;
  listenersInstalled = true;
  window.addEventListener('resize', () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      resizeTimer = null;
      if (lastGetBendUI) scheduleBendOverlapGuard(lastGetBendUI, { role: lastRole });
    }, 120);
  }, { passive: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (lastGetBendUI) scheduleBendOverlapGuard(lastGetBendUI, { role: lastRole });
    }).catch(() => {});
  }
}

export function scheduleBendOverlapGuard(getBendUI, opts = {}) {
  lastGetBendUI = getBendUI;
  if (opts.role) lastRole = opts.role;
  ensureGlobalListeners();
  if (pendingRaf !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(pendingRaf);
    pendingRaf = null;
  }
  const run = () => {
    pendingRaf = null;
    runBendOverlapGuardNow(lastGetBendUI, { role: lastRole });
  };
  if (typeof requestAnimationFrame === 'function') {
    pendingRaf = requestAnimationFrame(() => {
      pendingRaf = requestAnimationFrame(run);
    });
  } else {
    run();
  }
}
