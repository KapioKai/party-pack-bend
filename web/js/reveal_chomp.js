/* Party Pack Bend — "Om Nom Nom" Reveal Chomp Widget (TV reveal cards)
 *
 * When an answer is revealed, the author's avatar eats its score morsel:
 *   - happy (points > 0 and not a jinx): eager zip-in, 3 energetic chomps,
 *     golden crumb stars + "NOM!" pop, tiny victory hop.
 *   - sad (zero points or jinx): sluggish wobble, deflated half-bite,
 *     head shake + slump, sweat drop, grey crumb puff + "meh..." tag.
 *
 * Layout: [avatar stage 48px] [morsel lane 44px] [tilted black nameplate]
 * Total row height is 56px (hard max 62px) so 1280x720 reveal cards never overflow.
 *
 * Motion is GPU-composited only (transform / opacity) and lives entirely inside
 * `@media (prefers-reduced-motion: no-preference)`; the static base state is a
 * fully readable "final frame". Callers can stagger rows by setting the
 * `--chomp-delay` custom property (e.g. style="--chomp-delay: 0.4s").
 *
 * Built with safe DOM helpers only (no raw HTML strings, no emoji glyphs).
 */
import { el, svgEl, asStr, asNum } from './dom.js';

const STYLE_ID = 'reveal-chomp-styles';
const INK = '#0d0c10';
const LIME = '#d4ff3f';
const GOLD = '#ffd23f';

export const REVEAL_CHOMP_CSS = `
.reveal-chomp-row {
  --chomp-ink: ${INK};
  --chomp-lime: ${LIME};
  --chomp-gold: ${GOLD};
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: 56px;
  max-height: 62px;
  padding: 4px 4px 4px 2px;
  overflow: visible;
  font-family: inherit;
  line-height: 1;
}
.reveal-chomp-row *,
.reveal-chomp-row *::before,
.reveal-chomp-row *::after {
  box-sizing: border-box;
}

/* ---------- Avatar stage ---------- */
.reveal-chomp-row .chomp-avatar-stage {
  position: relative;
  z-index: 3;
  flex: 0 0 48px;
  width: 48px;
  height: 48px;
}
.reveal-chomp-row .chomp-avatar-body {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  transform-origin: 50% 100%;
}
.reveal-chomp-row .chomp-avatar-body > svg,
.reveal-chomp-row .chomp-avatar-body > img,
.reveal-chomp-row .chomp-avatar-body > div,
.reveal-chomp-row .chomp-avatar-body > span {
  width: 100%;
  height: 100%;
  max-width: 48px;
  max-height: 48px;
  border-radius: 50%;
}
.reveal-chomp-row .chomp-avatar-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--chomp-ink);
  background: var(--chomp-avatar-color, #a78bfa);
  color: var(--chomp-ink);
  font-size: 20px;
  font-weight: 900;
  text-transform: uppercase;
}
.reveal-chomp-row[data-mood="sad"] .chomp-avatar-body {
  transform: translate(1px, 1px) rotate(5deg) scale(1, 0.96);
}

/* ---------- Comic ink SVG rig ---------- */
.reveal-chomp-row .chomp-fx-svg {
  position: absolute;
  left: 0;
  top: 0;
  width: 48px;
  height: 48px;
  overflow: visible;
  pointer-events: none;
}
.reveal-chomp-row .chomp-fx-svg * {
  transform-box: view-box;
}
.reveal-chomp-row .chomp-track {
  transform-origin: 24px 48px;
}
.reveal-chomp-row[data-mood="sad"] .chomp-track {
  transform: translate(1px, 1px) rotate(5deg) scale(1, 0.96);
}
.reveal-chomp-row .chomp-ink-under {
  fill: none;
  stroke: #ffffff;
  stroke-width: 4.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.reveal-chomp-row .chomp-ink-line {
  fill: none;
  stroke: var(--chomp-ink);
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.reveal-chomp-row .chomp-throat {
  fill: #3b0a14;
}
.reveal-chomp-row .chomp-jaw {
  fill: var(--chomp-gold);
  stroke: var(--chomp-ink);
  stroke-width: 1.6;
  stroke-linejoin: round;
  transform-origin: 41px 30px;
}
.reveal-chomp-row .chomp-jaw-top {
  transform: rotate(-18deg);
}
.reveal-chomp-row .chomp-jaw-bottom {
  transform: rotate(18deg);
}
.reveal-chomp-row .chomp-tooth {
  fill: #ffffff;
  stroke: var(--chomp-ink);
  stroke-width: 0.8;
  stroke-linejoin: round;
}
.reveal-chomp-row .chomp-star {
  fill: var(--chomp-gold);
  stroke: var(--chomp-ink);
  stroke-width: 0.9;
  stroke-linejoin: round;
  transform-box: fill-box;
  transform-origin: 50% 50%;
  transform: translate(var(--chomp-dx, 0px), var(--chomp-dy, 0px)) rotate(var(--chomp-rot, 0deg));
}
.reveal-chomp-row .chomp-pop {
  font-family: Impact, "Arial Black", "Helvetica Neue", sans-serif;
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.4px;
  paint-order: stroke;
  stroke: var(--chomp-ink);
  stroke-width: 2.6;
  stroke-linejoin: round;
  transform-box: fill-box;
  transform-origin: 50% 100%;
}
.reveal-chomp-row .chomp-pop-happy {
  fill: var(--chomp-lime);
  transform: rotate(-8deg);
}
.reveal-chomp-row .chomp-pop-sad {
  fill: #cbd5e1;
  font-size: 8.5px;
  transform: rotate(6deg);
}
.reveal-chomp-row .chomp-sweat {
  fill: #60a5fa;
  stroke: var(--chomp-ink);
  stroke-width: 1.1;
  stroke-linejoin: round;
  transform-box: fill-box;
  transform-origin: 50% 50%;
}
.reveal-chomp-row .chomp-sad-mouth {
  transform-box: fill-box;
  transform-origin: 50% 50%;
}
.reveal-chomp-row .chomp-puff {
  fill: #94a3b8;
  stroke: var(--chomp-ink);
  stroke-width: 0.8;
  opacity: 0.85;
  transform-box: fill-box;
  transform-origin: 50% 50%;
}

/* ---------- Flying score morsel ---------- */
.reveal-chomp-row .chomp-morsel-lane {
  position: relative;
  z-index: 2;
  flex: 0 0 44px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: visible;
}
.reveal-chomp-row .chomp-morsel {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 3px 6px;
  border: 2px solid var(--chomp-ink);
  border-radius: 999px;
  background: var(--chomp-lime);
  color: var(--chomp-ink);
  box-shadow: 2px 2px 0 var(--chomp-ink);
  font-size: 12px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  transform: rotate(-4deg);
}
.reveal-chomp-row[data-mood="sad"] .chomp-morsel {
  background: #e2e8f0;
  color: #475569;
  transform: rotate(8deg);
}

/* ---------- Tilted black nameplate ---------- */
.reveal-chomp-row .chomp-nameplate {
  position: relative;
  z-index: 1;
  flex: 1 1 auto;
  min-width: 0;
  height: 34px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 9px 0 10px;
  border: 0;
  border-radius: 3px;
  background: #0d0c10;
  box-shadow: 3px 3px 0 rgba(0, 0, 0, 0.45);
  transform: rotate(-1.8deg);
  transform-origin: 0% 50%;
}
.reveal-chomp-row[data-mood="sad"] .chomp-nameplate {
  transform: rotate(1.8deg);
}
.reveal-chomp-row.is-winner .chomp-nameplate {
  box-shadow: 3px 3px 0 var(--chomp-lime);
}
.reveal-chomp-row .chomp-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #f8fafc;
  font-size: 15px;
  font-weight: 800;
}
.reveal-chomp-row .chomp-votes {
  flex: 0 0 auto;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  color: #cbd5e1;
  font-size: 10px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.reveal-chomp-row .chomp-points {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: baseline;
  gap: 2px;
  color: #94a3b8;
  font-size: 17px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  transform-origin: 100% 50%;
}
.reveal-chomp-row[data-mood="happy"] .chomp-points,
.reveal-chomp-row.is-winner .chomp-points {
  color: var(--chomp-lime);
}
.reveal-chomp-row .chomp-points-unit {
  font-size: 9px;
  font-weight: 800;
  opacity: 0.7;
}

/* ---------- Motion (opt-in, composited only) ---------- */
@media (prefers-reduced-motion: no-preference) {
  /* happy */
  .reveal-chomp-row[data-mood="happy"] .chomp-morsel {
    animation: chomp-morsel-zip 0.62s cubic-bezier(0.34, 0.9, 0.5, 1) var(--chomp-delay, 0s) both;
  }
  .reveal-chomp-row[data-mood="happy"] .chomp-avatar-body,
  .reveal-chomp-row[data-mood="happy"] .chomp-track {
    animation: chomp-body-happy 1.15s ease-out calc(var(--chomp-delay, 0s) + 0.4s) both;
  }
  .reveal-chomp-row .chomp-jaw-top {
    animation: chomp-jaw-top 0.72s ease-in-out calc(var(--chomp-delay, 0s) + 0.4s) both;
  }
  .reveal-chomp-row .chomp-jaw-bottom {
    animation: chomp-jaw-bottom 0.72s ease-in-out calc(var(--chomp-delay, 0s) + 0.4s) both;
  }
  .reveal-chomp-row .chomp-star {
    animation: chomp-star-burst 0.6s cubic-bezier(0.2, 1.4, 0.4, 1) calc(var(--chomp-delay, 0s) + 1s) both;
  }
  .reveal-chomp-row .chomp-pop-happy {
    animation: chomp-pop-happy 0.45s cubic-bezier(0.2, 1.6, 0.4, 1) calc(var(--chomp-delay, 0s) + 1.02s) both;
  }
  .reveal-chomp-row[data-mood="happy"] .chomp-nameplate {
    animation: chomp-plate-happy 0.36s ease-out var(--chomp-delay, 0s) both;
  }
  .reveal-chomp-row[data-mood="happy"] .chomp-points {
    animation: chomp-points-gulp 0.42s cubic-bezier(0.2, 1.5, 0.4, 1) calc(var(--chomp-delay, 0s) + 0.6s) both;
  }

  /* sad */
  .reveal-chomp-row[data-mood="sad"] .chomp-morsel {
    animation: chomp-morsel-sulk 1.3s ease-in-out var(--chomp-delay, 0s) both;
  }
  .reveal-chomp-row[data-mood="sad"] .chomp-avatar-body,
  .reveal-chomp-row[data-mood="sad"] .chomp-track {
    animation: chomp-body-sad 1.6s ease-in-out calc(var(--chomp-delay, 0s) + 0.2s) both;
  }
  .reveal-chomp-row .chomp-sad-mouth {
    animation: chomp-nibble 0.5s ease-in-out calc(var(--chomp-delay, 0s) + 0.75s) 2 both;
  }
  .reveal-chomp-row .chomp-sweat {
    animation: chomp-sweat 1.2s ease-in calc(var(--chomp-delay, 0s) + 0.35s) 2 both;
  }
  .reveal-chomp-row .chomp-puff {
    animation: chomp-puff 0.8s ease-in calc(var(--chomp-delay, 0s) + 0.9s) both;
  }
  .reveal-chomp-row .chomp-pop-sad {
    animation: chomp-pop-sad 0.6s ease-out calc(var(--chomp-delay, 0s) + 1.05s) both;
  }
  .reveal-chomp-row[data-mood="sad"] .chomp-nameplate {
    animation: chomp-plate-sad 0.7s ease-out var(--chomp-delay, 0s) both;
  }

  @keyframes chomp-morsel-zip {
    0% { opacity: 0; transform: translate(22px, 4px) scale(0.55) rotate(12deg); }
    18% { opacity: 1; transform: translate(14px, -6px) scale(1.08) rotate(-6deg); }
    55% { opacity: 1; transform: translate(-10px, -12px) scale(1) rotate(-14deg); }
    85% { opacity: 1; transform: translate(-28px, -2px) scale(0.6) rotate(-24deg); }
    100% { opacity: 0; transform: translate(-33px, 2px) scale(0.1) rotate(-30deg); }
  }
  @keyframes chomp-jaw-top {
    0% { transform: rotate(-30deg); }
    16% { transform: rotate(0deg); }
    32% { transform: rotate(-32deg); }
    50% { transform: rotate(0deg); }
    66% { transform: rotate(-34deg); }
    84% { transform: rotate(0deg); }
    100% { transform: rotate(-18deg); }
  }
  @keyframes chomp-jaw-bottom {
    0% { transform: rotate(30deg); }
    16% { transform: rotate(0deg); }
    32% { transform: rotate(32deg); }
    50% { transform: rotate(0deg); }
    66% { transform: rotate(34deg); }
    84% { transform: rotate(0deg); }
    100% { transform: rotate(18deg); }
  }
  @keyframes chomp-body-happy {
    0% { transform: translateY(0) scale(1, 1); }
    10% { transform: translateY(1px) scale(1.1, 0.88); }
    20% { transform: translateY(-2px) scale(0.95, 1.06); }
    31% { transform: translateY(1px) scale(1.1, 0.88); }
    41% { transform: translateY(-2px) scale(0.95, 1.06); }
    52% { transform: translateY(1px) scale(1.12, 0.86); }
    62% { transform: translateY(1px) scale(1.08, 0.9); }
    75% { transform: translateY(-9px) scale(0.94, 1.08); }
    88% { transform: translateY(0) scale(1.06, 0.94); }
    100% { transform: translateY(0) scale(1, 1); }
  }
  @keyframes chomp-star-burst {
    0% { opacity: 0; transform: translate(0, 0) scale(0.2) rotate(0deg); }
    30% { opacity: 1; }
    100% { opacity: 1; transform: translate(var(--chomp-dx, 0px), var(--chomp-dy, 0px)) scale(1) rotate(var(--chomp-rot, 0deg)); }
  }
  @keyframes chomp-pop-happy {
    0% { opacity: 0; transform: translateY(4px) scale(0.2) rotate(6deg); }
    60% { opacity: 1; transform: translateY(-1px) scale(1.25) rotate(-12deg); }
    100% { opacity: 1; transform: translateY(0) scale(1) rotate(-8deg); }
  }
  @keyframes chomp-plate-happy {
    0% { opacity: 0; transform: translateX(12px) rotate(-1.8deg) scale(0.92); }
    70% { opacity: 1; transform: translateX(-2px) rotate(-2.6deg) scale(1.02); }
    100% { opacity: 1; transform: translateX(0) rotate(-1.8deg) scale(1); }
  }
  @keyframes chomp-points-gulp {
    0% { transform: scale(1); }
    45% { transform: scale(1.32) rotate(-4deg); }
    100% { transform: scale(1) rotate(0deg); }
  }

  @keyframes chomp-morsel-sulk {
    0% { opacity: 0; transform: translate(20px, 0) rotate(10deg); }
    15% { opacity: 1; transform: translate(14px, 0) rotate(-6deg); }
    35% { opacity: 1; transform: translate(4px, -3px) rotate(6deg); }
    55% { opacity: 1; transform: translate(-10px, 0) rotate(-5deg); }
    68% { opacity: 1; transform: translate(-20px, 1px) rotate(-10deg) scale(0.92, 0.86); }
    80% { opacity: 1; transform: translate(-6px, -6px) rotate(14deg) scale(0.96); }
    92% { opacity: 1; transform: translate(-2px, 1px) rotate(6deg) scale(1); }
    100% { opacity: 1; transform: translate(0, 0) rotate(8deg) scale(1); }
  }
  @keyframes chomp-body-sad {
    0% { transform: translate(0, 0) rotate(0deg) scale(1, 1); }
    12% { transform: translate(-1px, 0) rotate(-4deg) scale(1, 1); }
    22% { transform: translate(1px, 0) rotate(4deg) scale(1, 1); }
    32% { transform: translate(-1px, 0) rotate(-3deg) scale(1, 1); }
    42% { transform: translate(0, 0) rotate(2deg) scale(1, 1); }
    58% { transform: translate(0, 1px) rotate(0deg) scale(1.04, 0.95); }
    80% { transform: translate(2px, 2px) rotate(7deg) scale(1, 0.94); }
    100% { transform: translate(1px, 1px) rotate(5deg) scale(1, 0.96); }
  }
  @keyframes chomp-nibble {
    0% { transform: scale(1, 1); }
    40% { transform: scale(0.7, 1.6); }
    100% { transform: scale(1, 1); }
  }
  @keyframes chomp-sweat {
    0% { opacity: 0; transform: translateY(-3px) scale(0.6); }
    20% { opacity: 1; transform: translateY(0) scale(1); }
    80% { opacity: 1; transform: translateY(7px) scale(1, 1.1); }
    100% { opacity: 0; transform: translateY(10px) scale(0.8, 1.2); }
  }
  @keyframes chomp-puff {
    0% { opacity: 0; transform: translate(0, 0) scale(0.4); }
    25% { opacity: 0.9; transform: translate(1px, 1px) scale(1); }
    100% { opacity: 0; transform: translate(3px, 13px) scale(0.7); }
  }
  @keyframes chomp-pop-sad {
    0% { opacity: 0; transform: translateY(-4px) rotate(0deg); }
    60% { opacity: 1; transform: translateY(1px) rotate(9deg); }
    100% { opacity: 1; transform: translateY(0) rotate(6deg); }
  }
  @keyframes chomp-plate-sad {
    0% { opacity: 0; transform: translateY(-6px) rotate(-1deg); }
    55% { opacity: 1; transform: translateY(1px) rotate(2.8deg); }
    100% { opacity: 1; transform: translateY(0) rotate(1.8deg); }
  }
}
`;

/** Appends the widget stylesheet to <head> once. Safe no-op outside the DOM. */
export function ensureRevealChompStyles() {
  if (typeof document === 'undefined' || !document || !document.head) return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = REVEAL_CHOMP_CSS;
  document.head.appendChild(style);
}

/** Plays the "Om nom nom" cue matching the mood. Never throws. */
export function triggerRevealChompSfx(audio, mood = 'happy') {
  try {
    if (audio && typeof audio.playSfx === 'function') {
      audio.playSfx(mood === 'sad' ? 'om_nom_sad' : 'om_nom_happy');
    }
  } catch (_err) {
    /* audio is decorative; ignore failures */
  }
}

/* ---------------- SVG rig builders ---------------- */

const SPARKLE_PATH = 'M0 -3.4 L1 -1 L3.4 0 L1 1 L0 3.4 L-1 1 L-3.4 0 L-1 -1 Z';

function inkStroke(d, extraClass = '') {
  return [
    svgEl('path', { class: 'chomp-ink-under', d }),
    svgEl('path', { class: `chomp-ink-line ${extraClass}`.trim(), d })
  ];
}

function buildHappyRig(isEs) {
  const track = svgEl('g', { class: 'chomp-track' },
    // Squinting ^ ^ brows
    inkStroke('M12 18 Q15.5 13 19 18'),
    inkStroke('M27 18 Q30.5 13 34 18'),
    // Hinged pac-style mouth at the right edge
    svgEl('g', { class: 'chomp-mouth' },
      svgEl('circle', { class: 'chomp-throat', cx: 41, cy: 30, r: 6.2 }),
      svgEl('g', { class: 'chomp-jaw chomp-jaw-top' },
        svgEl('path', { d: 'M34 30 A7 7 0 0 1 48 30 Z' }),
        svgEl('path', { class: 'chomp-tooth', d: 'M42.6 30 L43.9 32.2 L45.2 30 Z' })
      ),
      svgEl('g', { class: 'chomp-jaw chomp-jaw-bottom' },
        svgEl('path', { d: 'M34 30 A7 7 0 0 0 48 30 Z' }),
        svgEl('path', { class: 'chomp-tooth', d: 'M40.4 30 L41.7 27.8 L43 30 Z' })
      )
    )
  );

  const stars = [
    { dx: 9, dy: -9, rot: 35, s: 1 },
    { dx: 12, dy: 2, rot: -20, s: 0.8 },
    { dx: 6, dy: 10, rot: 60, s: 0.9 }
  ];
  const burst = svgEl('g', { class: 'chomp-burst' },
    stars.map((st) => svgEl('g', { transform: `translate(44 30) scale(${st.s})` },
      svgEl('path', {
        class: 'chomp-star',
        d: SPARKLE_PATH,
        style: `--chomp-dx: ${st.dx}px; --chomp-dy: ${st.dy}px; --chomp-rot: ${st.rot}deg;`
      })
    ))
  );

  const pop = svgEl('text', {
    class: 'chomp-pop chomp-pop-happy',
    x: 40,
    y: 6,
    'text-anchor': 'middle'
  }, isEs ? '¡ÑAM!' : 'NOM!');

  return [track, burst, pop];
}

function buildSadRig(isEs) {
  const track = svgEl('g', { class: 'chomp-track' },
    // Drooping brows (inner ends raised)
    inkStroke('M12 18.5 L19 15'),
    inkStroke('M29 15 L36 18.5'),
    // Deflated wobbly nibble mouth
    svgEl('g', { class: 'chomp-sad-mouth' },
      inkStroke('M35 33 Q37.5 31 40 33 T45 33')
    ),
    // Sweat drop
    svgEl('g', { transform: 'translate(38 9)' },
      svgEl('path', {
        class: 'chomp-sweat',
        d: 'M0 -4 C2 -1 2.8 0.8 2.8 1.8 A2.8 2.8 0 0 1 -2.8 1.8 C-2.8 0.8 -2 -1 0 -4 Z'
      })
    )
  );

  const puff = svgEl('g', { transform: 'translate(44 36)' },
    svgEl('g', { class: 'chomp-puff' },
      svgEl('circle', { cx: 0, cy: 0, r: 1.8 }),
      svgEl('circle', { cx: 2.6, cy: 1.2, r: 1.3 }),
      svgEl('circle', { cx: -1.6, cy: 2.2, r: 1.1 })
    )
  );

  const pop = svgEl('text', {
    class: 'chomp-pop chomp-pop-sad',
    x: 40,
    y: 5,
    'text-anchor': 'middle'
  }, isEs ? 'uy...' : 'meh...');

  return [track, puff, pop];
}

function formatMorsel(points, mood, isJinx) {
  if (isJinx) return '0';
  if (points < 0) return String(points);
  if (mood === 'sad') return points === 0 ? '+0' : `+${points}`;
  return `+${points}`;
}

function buildFallbackAvatar(player, displayName) {
  const color = player && typeof player.color === 'string' && player.color ? player.color : null;
  const initial = asStr(displayName, '?').trim().charAt(0) || '?';
  return el('div', {
    class: 'chomp-avatar-fallback',
    style: color ? { '--chomp-avatar-color': color } : null,
    'aria-hidden': 'true'
  }, initial);
}

/**
 * Builds the compact reveal row. The row is fully readable without motion.
 * @returns {HTMLElement} `.reveal-chomp-row` with data-mood="happy"|"sad"
 */
export function buildRevealChompWidget({
  player = null,
  name = '?',
  points = 0,
  votes = null,
  isWinner = false,
  isJinx = false,
  lang = 'en',
  avatarEl = null,
  theme = 'default'
} = {}) {
  const pts = Math.round(asNum(points, 0));
  const jinx = Boolean(isJinx);
  const winner = Boolean(isWinner);
  const isDream = asStr(theme, 'default') === 'dream';
  const mood = pts > 0 && !jinx ? 'happy' : 'sad';
  const isEs = asStr(lang, 'en').toLowerCase().startsWith('es');

  let displayName = asStr(name, '').trim();
  if ((!displayName || displayName === '?') && player) {
    displayName = asStr(player.name || player.nickname || player.display_name, '').trim();
  }
  if (!displayName) displayName = '?';

  // Avatar body
  const hasAvatar = typeof Node !== 'undefined' && avatarEl instanceof Node;
  const body = el('div', { class: 'chomp-avatar-body' },
    hasAvatar ? avatarEl : buildFallbackAvatar(player, displayName)
  );

  const rig = isDream
    ? svgEl('svg', {
      class: 'chomp-fx-svg chomp-dream-stars',
      viewBox: '0 0 48 48',
      width: 48,
      height: 48,
      overflow: 'visible',
      'aria-hidden': 'true',
      focusable: 'false'
    }, pts > 0 ? svgEl('path', { class: 'chomp-dream-spark', d: SPARKLE_PATH, transform: 'translate(38 10) scale(1.4)' }) : null)
    : svgEl('svg', {
      class: 'chomp-fx-svg',
      viewBox: '0 0 48 48',
      width: 48,
      height: 48,
      overflow: 'visible',
      'aria-hidden': 'true',
      focusable: 'false'
    }, mood === 'happy' ? buildHappyRig(isEs) : buildSadRig(isEs));

  const stage = el('div', { class: 'chomp-avatar-stage' }, body, rig);

  // Flying score morsel (calm starlight pill for Dream Deck)
  const morsel = isDream
    ? el('div', { class: 'chomp-dream-delta', 'aria-hidden': 'true', text: pts > 0 ? `+${pts}` : '+0' })
    : el('div', { class: 'chomp-morsel-lane', 'aria-hidden': 'true' },
      el('span', { class: 'chomp-morsel', text: formatMorsel(pts, mood, jinx) })
    );

  // Nameplate
  const plateKids = [el('span', { class: 'chomp-name', text: displayName, title: displayName })];
  if (votes !== null && votes !== undefined && Number.isFinite(Number(votes))) {
    const v = Math.max(0, Math.round(asNum(votes, 0)));
    const label = isEs ? (v === 1 ? 'voto' : 'votos') : (v === 1 ? 'vote' : 'votes');
    plateKids.push(el('span', { class: 'chomp-votes', text: `${v} ${label}` }));
  }
  plateKids.push(el('span', { class: 'chomp-points' },
    el('span', { class: 'chomp-points-value', text: String(pts) }),
    el('span', { class: 'chomp-points-unit', text: 'pts' })
  ));
  const plate = el('div', { class: 'chomp-nameplate' }, plateKids);

  const ariaLabel = isEs
    ? `${displayName}: ${pts} puntos${jinx ? ' (jinx)' : ''}`
    : `${displayName}: ${pts} points${jinx ? ' (jinx)' : ''}`;

  return el('div', {
    class: `reveal-chomp-row${winner ? ' is-winner' : ''}${jinx ? ' is-jinx' : ''}${isDream ? ' is-dream' : ''}`,
    role: 'group',
    'aria-label': ariaLabel,
    dataset: { mood, theme: isDream ? 'dream' : 'default', winner: winner ? '1' : null, jinx: jinx ? '1' : null }
  }, stage, morsel, plate);
}
