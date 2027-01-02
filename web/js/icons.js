/* TV Slop - Zero-Emoji Broadcast-Ink Inline SVG Icon Registry (DOM APIs only)
 *
 * Design language: retro game-show / editorial broadcast graphics.
 * Every glyph is single-ink `currentColor` geometry on a 24x24 grid, mixing
 * bold rounded outlines (1.9-2.5) with punchy solid fills, knock-out cutouts
 * (fill-rule evenodd) and translucent same-ink tints, so CSS themes and hover
 * states recolor everything exactly like a free icon font. No emoji, ever.
 */
import { el, svgEl, replaceChildrenSafe, asStr } from './dom.js';

const INK = '#11100f';
const STROKE_BASE = {
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': '2.1',
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round'
};

function p(d, attrs = {}) {
  return ['path', { d, ...attrs }];
}

function c(cx, cy, r, attrs = {}) {
  return ['circle', { cx: String(cx), cy: String(cy), r: String(r), ...attrs }];
}

function r(x, y, width, height, rx = 0, attrs = {}) {
  const out = { x: String(x), y: String(y), width: String(width), height: String(height), ...attrs };
  if (rx) out.rx = String(rx);
  return ['rect', out];
}

function poly(points, attrs = {}) {
  return ['polygon', { points, ...attrs }];
}

function ln(x1, y1, x2, y2, attrs = {}) {
  return ['line', { x1: String(x1), y1: String(y1), x2: String(x2), y2: String(y2), ...attrs }];
}

function elps(cx, cy, rx, ry, attrs = {}) {
  return ['ellipse', { cx: String(cx), cy: String(cy), rx: String(rx), ry: String(ry), ...attrs }];
}

/* Rotated ellipse (leaves, tilted pips, note heads). */
function leaf(cx, cy, rx, ry, deg, attrs = {}) {
  return elps(cx, cy, rx, ry, { ...attrs, transform: `rotate(${deg} ${cx} ${cy})` });
}

/* Give a whole glyph a charismatic lean around the grid center. */
function tilt(deg, nodes, cx = 12, cy = 12) {
  const rot = `rotate(${deg} ${cx} ${cy})`;
  return nodes.map(([tag, attrs]) => [tag, { ...attrs, transform: attrs.transform ? `${rot} ${attrs.transform}` : rot }]);
}

/* Ink palette (all single-ink currentColor). */
const S = STROKE_BASE;                                   // 2.1 standard outline
const S2 = { ...STROKE_BASE, 'stroke-width': '2' };      // 2.0 outline
const SB = { ...STROKE_BASE, 'stroke-width': '2.4' };    // 2.4 bold outline
const SX = { ...STROKE_BASE, 'stroke-width': '2.5' };    // 2.5 heaviest accent stroke
const SD = { ...STROKE_BASE, 'stroke-width': '1.9' };    // 1.9 interior detail
const SF = { fill: 'currentColor', stroke: 'none' };     // solid ink
const SFE = { fill: 'currentColor', stroke: 'none', 'fill-rule': 'evenodd', 'clip-rule': 'evenodd' }; // solid with knock-outs
const SFS = { ...STROKE_BASE, fill: 'currentColor', 'stroke-width': '1.6' }; // solid with rounded corners
const TO = { ...S2, fill: 'currentColor', 'fill-opacity': '0.2' };           // outline + same-ink tint
const TOB = { ...SB, fill: 'currentColor', 'fill-opacity': '0.2' };          // bold outline + tint
const TINT = { fill: 'currentColor', stroke: 'none', opacity: '0.28' };      // tint only
const DIM = { ...S2, opacity: '0.45' };                                      // muted / disabled ink

/* Shared silhouettes */
const SPEAKER_SOLID = p('M3.6 9h3.1l4.6-4c.7-.6 1.7-.1 1.7.8v12.4c0 .9-1 1.4-1.7.8L6.7 15H3.6a1.1 1.1 0 0 1-1.1-1.1v-3.8C2.5 9.5 3 9 3.6 9z', SFS);
const STAR_PTS = '12,2.6 14.9,8.5 21.4,9.4 16.7,14 17.8,20.5 12,17.4 6.2,20.5 7.3,14 2.6,9.4 9.1,8.5';
const HEART_D = 'M12 20.6S2.9 15.1 2.9 9.1A4.8 4.8 0 0 1 12 7a4.8 4.8 0 0 1 9.1 2.1c0 6-9.1 11.5-9.1 11.5z';
const MEDAL_STRAPS = ['6,2.5 9.6,2.5 13,9.7 9.8,10.4', '18,2.5 14.4,2.5 11,9.7 14.2,10.4'];
const THUMB_UP = 'M6.5 11.5l3.6-6.8c.4-.8 1.2-1.2 2-1.1 1.2.2 1.9 1.3 1.7 2.5L13.2 10h5.3a2 2 0 0 1 1.9 2.5l-1.6 6.3a2.3 2.3 0 0 1-2.2 1.7H6.5z';
const THUMB_DOWN = 'M6.5 12.5l3.6 6.8c.4.8 1.2 1.2 2 1.1 1.2-.2 1.9-1.3 1.7-2.5L13.2 14h5.3a2 2 0 0 0 1.9-2.5l-1.6-6.3a2.3 2.3 0 0 0-2.2-1.7H6.5z';

/* Tilted broadcast globe: chords stay on the rim under rotation. */
const GLOBE_PATHS = [
  c(12, 12, 9, TOB),
  ...tilt(-22, [
    elps(12, 12, 3.9, 9, S2),
    p('M3.7 8.6Q12 10.6 20.3 8.6', SD),
    p('M3.7 15.4Q12 13.4 20.3 15.4', SD)
  ]),
  c(18.6, 4.6, 1.15, SF)
];

/* Laurel wreath leaves generated along two mirrored arcs. */
function laurelWreath() {
  const cx = 12;
  const cy = 11.4;
  const R = 7.6;
  const rad = (d) => (d * Math.PI) / 180;
  const f = (n) => Math.round(n * 100) / 100;
  const pt = (deg, rr) => [f(cx + rr * Math.cos(rad(deg))), f(cy + rr * Math.sin(rad(deg)))];
  const out = [];
  const [bx0, by0] = pt(112, R);
  const [bx1, by1] = pt(242, R);
  out.push(p(`M${bx0} ${by0}A${R} ${R} 0 0 1 ${bx1} ${by1}`, S2));
  out.push(p(`M${f(24 - bx0)} ${by0}A${R} ${R} 0 0 0 ${f(24 - bx1)} ${by1}`, S2));
  const outer = [128, 156, 184, 212, 240];
  const inner = [142, 172, 202];
  for (const deg of outer) {
    const [x, y] = pt(deg, R + 1.15);
    const rot = f(deg - 120);
    out.push(leaf(x, y, 2.05, 0.98, rot, SF));
    out.push(leaf(f(24 - x), y, 2.05, 0.98, f(180 - rot), SF));
  }
  for (const deg of inner) {
    const [x, y] = pt(deg, R - 1.1);
    const rot = f(deg - 60);
    out.push(leaf(x, y, 1.7, 0.82, rot, SF));
    out.push(leaf(f(24 - x), y, 1.7, 0.82, f(180 - rot), SF));
  }
  out.push(p('M9.4 18.6L12 20.4l2.6-1.8', S2));
  out.push(c(12, 20.3, 1.2, SF));
  return out;
}

const AUDIENCE_PATHS = [
  c(3.8, 12.4, 1.7, S2),
  p('M1.2 20.6a2.6 2.6 0 0 1 5.2 0', S2),
  c(20.2, 12.4, 1.7, S2),
  p('M17.6 20.6a2.6 2.6 0 0 1 5.2 0', S2),
  c(12, 11, 2.4, SF),
  p('M7.6 21c0-2.9 2-5.1 4.4-5.1s4.4 2.2 4.4 5.1z', SFS),
  p('M8.6 17.4L7.4 11M15.4 17.4l1.2-6.4', SB),
  c(7.2, 9.9, 1.15, SF),
  c(16.8, 9.9, 1.15, SF)
];

const ICONS = {
  // Audio, Music, Voice & System Chrome
  sound_on: [
    SPEAKER_SOLID,
    p('M16 9.2a4 4 0 0 1 0 5.6', SB),
    p('M18.9 6.3a8.1 8.1 0 0 1 0 11.4', SB)
  ],
  sound_off: [
    SPEAKER_SOLID,
    ln(16.4, 9.4, 21.4, 14.6, SB),
    ln(21.4, 9.4, 16.4, 14.6, SB)
  ],
  music_on: [
    poly('9,6.4 20,3.6 20,7.2 9,10', SFS),
    ln(9, 8, 9, 17, SB),
    ln(20, 5.5, 20, 14.4, SB),
    leaf(6.5, 17.3, 2.9, 2.15, -22, SF),
    leaf(17.5, 14.7, 2.9, 2.15, -22, SF)
  ],
  music_off: [
    poly('9,6.4 20,3.6 20,7.2 9,10', { ...TO, opacity: '0.55' }),
    ln(9, 8, 9, 17, DIM),
    ln(20, 5.5, 20, 14.4, DIM),
    leaf(6.5, 17.3, 2.9, 2.15, -22, { ...TINT, opacity: '0.45' }),
    leaf(17.5, 14.7, 2.9, 2.15, -22, { ...TINT, opacity: '0.45' }),
    ln(3.4, 3.4, 20.6, 20.6, SX)
  ],
  mic_on: [
    r(8.6, 2.5, 6.8, 11.6, 3.4, SFS),
    p('M5.4 10.8a6.6 6.6 0 0 0 13.2 0', SB),
    ln(12, 17.4, 12, 21, SB),
    ln(8.4, 21.2, 15.6, 21.2, SB),
    ln(3, 4.6, 4.6, 5.8, SD),
    ln(21, 4.6, 19.4, 5.8, SD)
  ],
  mic_off: [
    r(8.6, 2.5, 6.8, 11.6, 3.4, { ...TO, opacity: '0.55' }),
    p('M5.4 10.8a6.6 6.6 0 0 0 11.4 4.5', DIM),
    ln(12, 17.4, 12, 21, DIM),
    ln(8.4, 21.2, 15.6, 21.2, DIM),
    ln(3.4, 3.4, 20.6, 20.6, SX)
  ],
  globe: GLOBE_PATHS,
  tv_play: [
    ln(8, 2.6, 11.4, 6.4, SB),
    ln(16.6, 3.2, 12.6, 6.4, SB),
    c(8, 2.6, 1.2, SF),
    r(2.5, 6.4, 19, 13.2, 3, TOB),
    r(5, 9, 11, 8, 1.8, S2),
    poly('9,10.9 13.4,13 9,15.1', SFS),
    c(18.7, 10.6, 1.15, SF),
    c(18.7, 14.6, 1.15, SF),
    ln(6.2, 19.8, 5.2, 21.6, SB),
    ln(17.8, 19.8, 18.8, 21.6, SB)
  ],
  sliders: [
    ln(6, 3.5, 6, 20.5, S2),
    ln(12, 3.5, 12, 20.5, S2),
    ln(18, 3.5, 18, 20.5, S2),
    r(3.4, 12.2, 5.2, 3.6, 1.2, SFS),
    r(9.4, 5.4, 5.2, 3.6, 1.2, SFS),
    r(15.4, 9.8, 5.2, 3.6, 1.2, SFS)
  ],
  close: [
    ln(5.8, 5.8, 18.2, 18.2, SX),
    ln(18.2, 5.8, 5.8, 18.2, SX)
  ],
  check: [
    p('M3.8 12.9l5 4.8L20.4 5.8', SX)
  ],
  cross: [
    c(12, 12, 9, TOB),
    ln(8.8, 8.8, 15.2, 15.2, SB),
    ln(15.2, 8.8, 8.8, 15.2, SB)
  ],
  warn: [
    p('M10.3 3.9a2 2 0 0 1 3.4 0l8.1 14A2 2 0 0 1 20.1 21H3.9a2 2 0 0 1-1.7-3l8.1-14.1zM10.9 8.9h2.2l-.4 6h-1.4zM12 16.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 1 0 0-2.6z', SFE)
  ],
  eye: [
    p('M2.4 12.5C4.9 8.1 8.2 6 12 6s7.1 2.1 9.6 6.5C19.1 16.9 15.8 19 12 19s-7.1-2.1-9.6-6.5z', TO),
    p('M12 8.9a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 1 0 0-7.2zM13.2 10.2a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 1 0 0-2.3z', SFE),
    ln(12, 2.4, 12, 3.9, SD),
    ln(6.6, 3.8, 7.5, 5.2, SD),
    ln(17.4, 3.8, 16.5, 5.2, SD)
  ],
  clock: [
    ln(10, 2.2, 14, 2.2, SB),
    ln(12, 2.4, 12, 5.2, S2),
    ln(18.4, 5.6, 19.8, 4.2, SB),
    c(12, 13.5, 8.1, TOB),
    p('M12 13.5V7.5a6 6 0 0 1 5.2 3z', { ...SF, opacity: '0.45' }),
    ln(12, 13.5, 15.4, 9.6, SB),
    c(12, 13.5, 1.6, SF)
  ],
  turtle: [
    p('M3.6 15.6C3.6 10.6 7.4 7 12 7s8.4 3.6 8.4 8.6z', TOB),
    poly('10.2,10.4 13.8,10.4 15.2,13 13.8,15.6 10.2,15.6 8.8,13', SD),
    c(21, 12.8, 1.9, S2),
    c(21.5, 12.4, 0.55, SF),
    p('M6.2 15.6v3h2.4v-3M15.4 15.6v3h2.4v-3', S2),
    ln(1.8, 15.6, 3.6, 15.6, SB)
  ],
  camera: [
    p('M4 8h3l1.8-2.6h6.4L17 8h3a2 2 0 0 1 2 2v8.2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2z', TO),
    c(12, 13.9, 4, SB),
    c(12, 13.9, 1.8, SF),
    r(17.2, 9.6, 2.2, 1.5, 0.6, SF)
  ],
  book: [
    p('M2.8 5.4c2.9-1.2 6.3-1 9.2 1 2.9-2 6.3-2.2 9.2-1v13.2c-2.9-1.1-6.3-.9-9.2 1.1-2.9-2-6.3-2.2-9.2-1.1z', TO),
    ln(12, 6.4, 12, 19.6, S2),
    poly('15.2,5.7 18,5.3 18,11 16.6,9.9 15.2,11', SFS),
    ln(5.2, 9.4, 9.4, 9.9, SD),
    ln(5.2, 12.8, 9.4, 13.3, SD)
  ],
  save: [
    p('M5 3.5h11.5l4 4V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5z', TOB),
    p('M7.4 3.5h8v4.6a.8.8 0 0 1-.8.8H8.2a.8.8 0 0 1-.8-.8zM12.4 4.8v2.9h1.8V4.8z', SFE),
    r(6.6, 12.6, 10.8, 7.9, 0.8, S2),
    ln(8.8, 15.4, 15.2, 15.4, SD)
  ],
  plus: [
    ln(12, 4.6, 12, 19.4, SX),
    ln(4.6, 12, 19.4, 12, SX)
  ],
  edit: [
    p('M14.8 5.6l3.6 3.6-9.9 9.9-4.6 1 1-4.6z', TO),
    p('M15.2 5.2l1.5-1.5a1.8 1.8 0 0 1 2.5 0l1.1 1.1a1.8 1.8 0 0 1 0 2.5l-1.5 1.5z', SFS),
    ln(13.2, 7.2, 16.8, 10.8, SD),
    p('M3.9 20.1l.6-2.9 2.3 2.3z', SFS)
  ],
  upload: [
    p('M3.6 14.6v3.9a2 2 0 0 0 2 2h12.8a2 2 0 0 0 2-2v-3.9', SB),
    ln(12, 16, 12, 8, SB),
    poly('12,2.8 17,8.6 7,8.6', SFS)
  ],
  download: [
    p('M3.6 14.6v3.9a2 2 0 0 0 2 2h12.8a2 2 0 0 0 2-2v-3.9', SB),
    ln(12, 3.4, 12, 11, SB),
    poly('12,16.4 17,10.6 7,10.6', SFS)
  ],
  box: [
    poly('12,3 20.6,7.3 12,11.6 3.4,7.3', TO),
    p('M3.4 7.3v9.3L12 21l8.6-4.4V7.3', SB),
    ln(12, 11.6, 12, 21, S2),
    p('M7.7 5.2l8.6 4.3v3.2', SB)
  ],
  refresh: [
    p('M20 12a8 8 0 0 0-13.9-5.4', SB),
    poly('4.3,8.5 8.7,7.6 4.9,4.1', SFS),
    p('M4 12a8 8 0 0 0 13.9 5.4', SB),
    poly('19.7,15.5 15.3,16.4 19.1,19.9', SFS)
  ],
  next: [
    ln(3.8, 12, 14, 12, SX),
    poly('12.4,5.6 20.6,12 12.4,18.4', SFS)
  ],
  back: [
    ln(20.2, 12, 10, 12, SX),
    poly('11.6,5.6 3.4,12 11.6,18.4', SFS)
  ],
  undo: [
    p('M8.4 9.5h6.1a5.5 5.5 0 0 1 0 11H9.2', SB),
    poly('2.8,9.5 9,4.6 9,14.4', SFS)
  ],
  trash: [
    ln(3.6, 7.6, 19.6, 4.8, SB),
    p('M9.2 6.5l-.3-1.5a1.3 1.3 0 0 1 1-1.5l3-.5a1.3 1.3 0 0 1 1.5 1l.3 1.5', S2),
    p('M5.8 9.6h12.4l-1.1 10.2a1.6 1.6 0 0 1-1.6 1.4H8.5a1.6 1.6 0 0 1-1.6-1.4z', TOB),
    ln(10, 12.6, 10.3, 18.2, SD),
    ln(14, 12.6, 13.7, 18.2, SD)
  ],
  flip: [
    ln(12, 2.8, 12, 21.2, { ...S2, 'stroke-dasharray': '2.4 2.6' }),
    poly('9.4,6.4 9.4,17.6 3,17.6', SFS),
    poly('14.6,6.4 14.6,17.6 21,17.6', TO)
  ],
  brush_fill: [
    p('M20.1 3.4a1.5 1.5 0 0 1 .4 2.1l-6.9 7.4-2.4-2.4 7.4-6.9a1.5 1.5 0 0 1 1.5-.2z', SFS),
    p('M10.4 11.3l2.3 2.3c.4 3-1.5 6-5.2 6.8-1.3.3-2.9.1-4.2-.4 1.6-.9 2-2.3 2.1-3.7.2-2.6 2.3-4.8 5-5z', SFS),
    p('M19.4 15.2s-1.7 2.2-1.7 3.3a1.7 1.7 0 0 0 3.4 0c0-1.1-1.7-3.3-1.7-3.3z', SFS)
  ],
  pen_contour: [
    p('M12 3l6 8.2-2.8 7.2H8.8L6 11.2z', TOB),
    ln(12, 3.6, 12, 11.2, S2),
    c(12, 12.7, 1.6, SF),
    r(8.2, 18.6, 7.6, 2.8, 0.9, SFS)
  ],
  layers: [
    p('M3.2 16.4L12 21l8.8-4.6', SB),
    p('M3.2 12.3L12 16.9l8.8-4.6', { ...SB, opacity: '0.6' }),
    poly('12,3.2 21,7.9 12,12.6 3,7.9', SFS)
  ],
  eraser: [
    p('M4.5 14.8l8.9-8.9a2.1 2.1 0 0 1 3 0l3.7 3.7a2.1 2.1 0 0 1 0 3L12.7 20H7.9l-3.4-3.4a1.3 1.3 0 0 1 0-1.8z', TOB),
    ln(9.2, 10.1, 15.8, 16.7, S2),
    ln(12.2, 20, 20.4, 20, SB)
  ],

  // Awards, Ratings & Stage
  crown: tilt(-7, [
    p('M3.4 7.8l4.4 4 4.2-7.2 4.2 7.2 4.4-4-1.7 9.6H5.1zM12 10.8l1.7 2.5-1.7 2.5-1.7-2.5z', SFE),
    c(3.4, 6.8, 1.5, SF),
    c(12, 3.6, 1.5, SF),
    c(20.6, 6.8, 1.5, SF),
    r(5, 18.6, 14, 2.6, 1, SFS)
  ]),
  trophy: [
    p('M6.4 3.4h11.2v5.9a5.6 5.6 0 0 1-11.2 0zM12 5.7l.62 1.75 1.85.05-1.47 1.12.53 1.78L12 9.35l-1.53 1.05.53-1.78-1.47-1.12 1.85-.05z', SFE),
    p('M6.4 5.5H4.2a1.8 1.8 0 0 0-1.7 2.3c.5 2 2 3.4 4.4 3.7', S2),
    p('M17.6 5.5h2.2a1.8 1.8 0 0 1 1.7 2.3c-.5 2-2 3.4-4.4 3.7', S2),
    r(10.8, 14.6, 2.4, 3.6, 0, SF),
    r(6.8, 18, 10.4, 3.2, 1.1, SFS)
  ],
  medal_gold: [
    poly(MEDAL_STRAPS[0], SFS),
    poly(MEDAL_STRAPS[1], SFS),
    c(12, 15.2, 5.9, TOB),
    p('M10.5 13.5L12.6 12v6.4', SB),
    ln(19.4, 11.2, 21.2, 10.2, SD),
    ln(19.9, 15.2, 21.8, 15.5, SD),
    ln(4.6, 11.2, 2.8, 10.2, SD)
  ],
  medal_silver: [
    poly(MEDAL_STRAPS[0], TO),
    poly(MEDAL_STRAPS[1], TO),
    c(12, 15.2, 5.9, TOB),
    p('M10.1 13.5c.3-1 1.1-1.6 2-1.6 1.1 0 1.9.7 1.9 1.7 0 .8-.5 1.4-1.3 2.1l-2.6 2.5h4', S)
  ],
  medal_bronze: [
    poly(MEDAL_STRAPS[0], S2),
    poly(MEDAL_STRAPS[1], S2),
    c(12, 15.2, 5.9, TOB),
    p('M10.2 12.2h3.6l-2 2.3c1.3 0 2.3.7 2.3 1.9s-1 2-2.2 2c-.9 0-1.6-.4-2-1', S)
  ],
  star: tilt(-6, [
    poly(STAR_PTS, SFS)
  ]),
  star_empty: tilt(-6, [
    poly(STAR_PTS, { ...S2, opacity: '0.55' })
  ]),
  heart: tilt(-8, [
    p(`${HEART_D}M6.1 9.7c0-1.7 1.1-3 2.7-3.1.5 0 .6.6.1.8-1 .4-1.7 1.3-1.9 2.4-.1.6-.9.6-.9-.1z`, SFE)
  ]),
  heart_empty: tilt(-8, [
    p(HEART_D, { ...S2, opacity: '0.55' })
  ]),
  fire: [
    p('M12.6 2.5c.6 3.2 3 4.9 4.6 7.2 1.2 1.7 1.8 3.4 1.8 5.1A7 7 0 0 1 5 14.9c0-2.8 1.3-5 3.3-6.7-.2 1.8.5 3.2 1.8 3.6-.4-3.6.5-6.6 2.5-9.3zM12.2 12.4c-.7 1.1-1 2.3-.8 3.6-.6-.1-1.1-.7-1.2-1.6-.8.7-1.4 1.6-1.4 2.8a3.2 3.2 0 0 0 6.4 0c0-2-1.5-3.2-3-4.8z', SFE)
  ],
  bolt: [
    poly('14,2.2 5.4,13.2 11.2,13.2 9.6,21.8 18.6,10 12.6,10', SFS),
    ln(18.8, 3.6, 20.4, 2.4, SD),
    ln(19.8, 6.6, 21.8, 6.4, SD)
  ],
  sparkle: [
    p('M12 2.4c.7 4.7 2.6 7.3 9.6 9.6-7 2.3-8.9 4.9-9.6 9.6-.7-4.7-2.6-7.3-9.6-9.6 7-2.3 8.9-4.9 9.6-9.6z', SF)
  ],
  dice: tilt(-11, [
    r(3.8, 3.8, 16.4, 16.4, 3.6, TOB),
    c(8.2, 8.2, 1.45, SF),
    c(15.8, 8.2, 1.45, SF),
    c(12, 12, 1.45, SF),
    c(8.2, 15.8, 1.45, SF),
    c(15.8, 15.8, 1.45, SF)
  ]),
  tag: [
    p('M2.9 4.6v6.3c0 .5.2 1 .6 1.4l8.3 8.3a1.9 1.9 0 0 0 2.7 0l6.1-6.1a1.9 1.9 0 0 0 0-2.7l-8.3-8.3c-.4-.4-.9-.6-1.4-.6H4.6c-.9 0-1.7.8-1.7 1.7zM7.6 5.8a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 1 0 0-3.4z', SFE)
  ],
  sword: [
    p('M20.6 3.4l-.6 3.9-9.9 9.9-3.3-3.3 9.9-9.9z', TO),
    ln(18.8, 5.2, 11.4, 12.6, SD),
    ln(4.8, 12.2, 11.8, 19.2, SX),
    ln(6.6, 17.4, 4.2, 19.8, SX),
    c(3.3, 20.7, 1.6, SF)
  ],
  ghost: tilt(-6, [
    p('M5 20.6V10a7 7 0 0 1 14 0v10.6l-2.4-1.9-2.3 1.9-2.3-1.9-2.3 1.9-2.3-1.9zM9.5 8.3a1.25 1.65 0 1 0 0 3.3 1.25 1.65 0 1 0 0-3.3zM14.5 8.3a1.25 1.65 0 1 0 0 3.3 1.25 1.65 0 1 0 0-3.3zM12 13.3a1.3 1.6 0 1 0 0 3.2 1.3 1.6 0 1 0 0-3.2z', SFE)
  ]),
  skull: [
    p('M12 2.8c-4.6 0-8 3.3-8 7.6 0 2.5 1.1 4.4 2.8 5.6v2.8c0 .8.6 1.4 1.4 1.4h7.6c.8 0 1.4-.6 1.4-1.4V16c1.7-1.2 2.8-3.1 2.8-5.6 0-4.3-3.4-7.6-8-7.6zM8.9 8.7a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 1 0 0-4.2zM15.1 8.7a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 1 0 0-4.2zM12 13.4l1.15 2.1h-2.3zM10.2 17.4h1v2.8h-1zM12.8 17.4h1v2.8h-1z', SFE)
  ],
  rocket: [
    p('M13.5 3.2c4.4-.1 7.3 0 7.3 0s.1 2.9 0 7.3c-1.8 3.2-4.6 5.9-7.9 7.8l-7.2-7.2c1.9-3.3 4.6-6.1 7.8-7.9z', TOB),
    c(15.2, 8.8, 1.9, SB),
    poly('6.2,11.2 2.9,12.4 5.4,15', SFS),
    poly('12.8,17.8 11.6,21.1 9,18.6', SFS),
    p('M7.6 14.4c-1.9.5-3.6 2.4-4.1 6.1 3.7-.5 5.6-2.2 6.1-4.1z', SFS)
  ],
  bot: [
    ln(12, 4.2, 12, 7, S2),
    c(12, 3, 1.55, SF),
    r(2, 11, 2.2, 4.4, 0.9, SF),
    r(19.8, 11, 2.2, 4.4, 0.9, SF),
    r(4.2, 7, 15.6, 12, 3.6, TOB),
    r(7.6, 10.2, 2.9, 3.6, 1.2, SF),
    r(13.5, 10.2, 2.9, 3.6, 1.2, SF),
    p('M9.2 16.1c1.7 1 3.9 1 5.6 0', S2)
  ],
  handshake: [
    poly('1.6,3.2 4.2,3.2 3.4,14.2 1,14.2', SFS),
    poly('19.8,3.2 22.4,3.2 23,14.2 20.6,14.2', SFS),
    p('M4 4.4h6.6', S2),
    p('M20 4.2l-1.9.5a2 2 0 0 1-1.4-.2l-.5-.3a5.8 5.8 0 0 0-7 .9L6.4 7.9a1 1 0 0 0 1.5 1.5l.9-.9a3 3 0 0 1 4.2 0l3.9 3.9a1 1 0 0 1-3 3L11.5 13', S2),
    p('M3.6 14l5.9 5.9a1 1 0 0 0 1.5-1.5M11 17.2l1.8 1.8a1 1 0 0 0 1.5-1.5M13.9 15.5l1.5 1.5a1 1 0 0 0 1.5-1.5M20.4 14l-1.6 1.6', S2)
  ],
  cheer: [
    r(2.5, 10.6, 4, 9.9, 1, SFS),
    p(THUMB_UP, TOB),
    ln(14.2, 14, 19.5, 14, SD),
    ln(16.2, 2.2, 15.8, 4, SD),
    ln(19.4, 3.4, 18.3, 4.9, SD),
    ln(21.8, 6.4, 20.2, 7.1, SD)
  ],
  groan: [
    r(2.5, 3.5, 4, 9.9, 1, SFS),
    p(THUMB_DOWN, TOB),
    ln(14.2, 10, 19.5, 10, SD),
    ln(16.2, 21.8, 15.8, 20, SD),
    ln(19.4, 20.6, 18.3, 19.1, SD),
    ln(21.8, 17.6, 20.2, 16.9, SD)
  ],
  shop: [
    p('M4.6 4H8.3L7.5 9.5a2.25 2.25 0 0 1-4.5 0z', SFS),
    p('M8.3 4H12v5.5a2.25 2.25 0 0 1-4.5 0z', TO),
    p('M12 4h3.7l.8 5.5a2.25 2.25 0 0 1-4.5 0z', SFS),
    p('M15.7 4h3.7L21 9.5a2.25 2.25 0 0 1-4.5 0z', TO),
    p('M4.8 13v7.4h14.4V13', SB),
    r(9.9, 14.6, 4.2, 5.8, 0.6, SF),
    r(15.4, 14.4, 2.2, 2.2, 0.4, SD)
  ],
  popcorn: [
    p('M5.5 11.4l1.6 9.4h9.8l1.6-9.4z', SB),
    ln(9.2, 11.6, 9.8, 20.6, SD),
    ln(14.8, 11.6, 14.2, 20.6, SD),
    c(7.4, 9.2, 2.4, SFS),
    c(12, 7.6, 2.9, SFS),
    c(16.6, 9.2, 2.4, SFS),
    c(10, 10.2, 2.1, SF),
    c(14.2, 10.2, 2.1, SF)
  ],
  duet: [
    c(15.9, 8, 3, S2),
    p('M13.4 14.9a5.4 5.4 0 0 1 8.1 4.6', S2),
    c(8.4, 8.6, 3.2, SF),
    p('M2.4 20.4a6 6 0 0 1 12 0z', SFS)
  ],
  trio: [
    c(5.4, 9.6, 2.2, S2),
    p('M1.8 19.2a3.8 3.8 0 0 1 5.6-3.4', S2),
    c(18.6, 9.6, 2.2, S2),
    p('M16.6 15.8a3.8 3.8 0 0 1 5.6 3.4', S2),
    c(12, 8.2, 2.9, SF),
    p('M6.8 20.2a5.2 5.2 0 0 1 10.4 0z', SFS)
  ],
  users: [
    c(16.8, 8.6, 2.5, S2),
    p('M15.6 14.2a4.6 4.6 0 0 1 5.9 4.6', S2),
    c(9, 8.2, 3.1, SF),
    p('M3.2 19.6a5.8 5.8 0 0 1 11.6 0z', SFS)
  ],
  audience: AUDIENCE_PATHS,
  moon: [
    p('M17 15.1A7.8 7.8 0 0 1 8.9 7c0-1 .2-1.9.5-2.7A8.4 8.4 0 1 0 19.7 14.6c-.8.3-1.8.5-2.7.5z', SFS),
    p('M17.6 3.2l.6 1.8 1.8.6-1.8.6-.6 1.8-.6-1.8-1.8-.6 1.8-.6z', SF),
    c(21, 9.6, 0.9, SF)
  ],
  cloud: [
    p('M6.8 18.6h11a4.2 4.2 0 0 0 .5-8.4A5.8 5.8 0 0 0 7.1 8.6a4.8 4.8 0 0 0-.3 10z', TOB),
    p('M9.4 9.8a3.3 3.3 0 0 1 3.5-1.6', SD)
  ],
  flag_en: GLOBE_PATHS,
  flag_es: GLOBE_PATHS,

  // Game & Mode Signature Icons
  slide_deck: [
    ln(2, 3.4, 22, 3.4, SX),
    r(3.2, 3.4, 17.6, 12.6, 1.4, TO),
    r(6.6, 10.6, 2.4, 3.6, 0.5, SF),
    r(10.8, 8.2, 2.4, 6, 0.5, SF),
    r(15, 6, 2.4, 8.2, 0.5, SF),
    ln(12, 16, 12, 18.8, SB),
    p('M8.6 21.4L12 18.8l3.4 2.6', SB)
  ],
  curio: [
    p('M9.4 2.8h5.2', SB),
    p('M10.4 2.8v5.4L5.2 17.5A2.3 2.3 0 0 0 7.2 21h9.6a2.3 2.3 0 0 0 2-3.5l-5.2-9.3V2.8', TOB),
    p('M7.4 13.8h9.2l2.1 3.8A1.3 1.3 0 0 1 17.6 19.6H6.4a1.3 1.3 0 0 1-1.1-2z', SF),
    c(11, 11.2, 0.95, SF),
    c(13.4, 9.4, 0.65, SF),
    c(15.8, 5.6, 0.75, SF)
  ],
  runner: [
    c(15.6, 4.4, 2.2, SF),
    p('M7.8 9.3l4.4-2 3.6 2.6-2.6 4 3.4 2.4-.9 4.7', SX),
    p('M13.2 13.9L10 17.6H5.4', SX),
    p('M15.8 9.9l2.6 2.4 2.9-.7', SX),
    ln(1.8, 8.4, 4.6, 8.4, SD),
    ln(1.2, 12.2, 3.8, 12.2, SD)
  ],
  mask: tilt(-8, [
    p('M3.6 4.4c2.7 1 5.5 1.4 8.4 1.4s5.7-.4 8.4-1.4v7.4c0 5.1-3.7 9.2-8.4 9.2s-8.4-4.1-8.4-9.2zM6.9 10.7c.6-1.6 3.1-1.9 3.9-.2-.9 1.1-3 1.2-3.9.2zM13.2 10.5c.8-1.7 3.3-1.4 3.9.2-.9 1-3 .9-3.9-.2zM8 14.1c2.4 1.1 5.6 1.1 8 0-.4 2.3-2.1 3.7-4 3.7s-3.6-1.4-4-3.7z', SFE)
  ]),
  quiet: [
    p('M3.6 9h3.1l4.6-4c.7-.6 1.7-.1 1.7.8v12.4c0 .9-1 1.4-1.7.8L6.7 15H3.6a1.1 1.1 0 0 1-1.1-1.1v-3.8C2.5 9.5 3 9 3.6 9z', TO),
    p('M16 9.2a4 4 0 0 1 0 5.6', DIM),
    p('M18.9 6.3a8.1 8.1 0 0 1 0 11.4', DIM),
    ln(3.2, 3.2, 20.8, 20.8, SX)
  ],
  info: [
    p('M12 2.8a9.2 9.2 0 1 0 0 18.4 9.2 9.2 0 1 0 0-18.4zM12 6.2a1.45 1.45 0 1 0 0 2.9 1.45 1.45 0 1 0 0-2.9zM9.9 10.3h3.2v5.5h1.2v1.9H9.8v-1.9h1.1v-3.6h-1z', SFE)
  ],
  palette: [
    p('M12 3c5.1 0 9.1 3.4 9.1 7.8 0 3-2.2 4.9-4.8 4.9h-1.8a1.4 1.4 0 0 0-1.1 2.3c.6.8.3 2.5-1.4 2.8C6.8 20.9 2.9 17 2.9 12 2.9 7 7 3 12 3zM7.8 9.9a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3zM10.6 5.9a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3zM15.2 6.1a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3zM17.2 10a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 1 0 0-2.8z', SFE)
  ],
  megaphone: tilt(-10, [
    r(2.4, 9.4, 3.2, 5.2, 1, SFS),
    p('M5.6 9.4L16 4.6v14.8L5.6 14.6z', TOB),
    ln(16, 4, 16, 20, SX),
    p('M7.6 15.2l1.4 4.4h2.6l-1.2-3.8', S2),
    ln(19, 8.4, 21.4, 7, SD),
    ln(19.4, 12, 22, 12, SD),
    ln(19, 15.6, 21.4, 17, SD)
  ]),

  // Team Mascot Emblems
  team_axolotl: [
    p('M6 9.6L3 7.6M5.4 12.4H2.2M6 15.2l-2.9 1.8', SB),
    p('M18 9.6l3-2M18.6 12.4h3.2M18 15.2l2.9 1.8', SB),
    elps(12, 12.6, 6.8, 5.6, TOB),
    c(9.3, 11.9, 1.2, SF),
    c(14.7, 11.9, 1.2, SF),
    p('M9.6 14.8c1.4 1.2 3.4 1.2 4.8 0', S2),
    c(7.4, 14.4, 0.9, TINT),
    c(16.6, 14.4, 0.9, TINT)
  ],
  team_capybara: [
    ln(6.4, 17.6, 6.4, 20.6, SB),
    ln(13.4, 17.6, 13.4, 20.6, SB),
    p('M2.4 14.6c0-3.4 2.9-5.6 6.6-5.6h4.6l2.6-3c.4-.4.9-.6 1.4-.6h1.8c1.6 0 2.9 1.3 2.9 2.9v3.2c0 1-.8 1.8-1.8 1.8h-2.2v.9c0 2.4-2 4.2-4.5 4.2H6.6c-2.3 0-4.2-1.7-4.2-3.8z', TOB),
    leaf(16.6, 4.6, 1.2, 0.9, -30, SFS),
    ln(17.3, 8.4, 18.9, 8.4, SB),
    elps(21.2, 9.2, 0.7, 0.9, SF)
  ],
  team_jaguar: [
    poly('5.2,10.4 6.2,4.2 10.4,7.4', SFS),
    poly('18.8,10.4 17.8,4.2 13.6,7.4', SFS),
    poly('4.9,11 7.6,7 16.4,7 19.1,11 17.6,17.8 12,20.6 6.4,17.8', TOB),
    c(12, 9.1, 0.9, SF),
    c(9.6, 8.8, 0.65, SF),
    c(14.4, 8.8, 0.65, SF),
    p('M7.9 12.5c.8-1 2.3-1 3.1 0-.8.8-2.3.8-3.1 0z', SFS),
    p('M13 12.5c.8-1 2.3-1 3.1 0-.8.8-2.3.8-3.1 0z', SFS),
    poly('10.7,14.6 13.3,14.6 12,16.2', SFS),
    p('M12 16.3v1.3M10.3 18.2l1.7-.6 1.7.6', SD)
  ],
  team_quetzal: [
    p('M8.3 7.6c-.2-3 2-4.9 4.6-4.6 1.9.2 3.1 1.5 3.4 3.2-1.6-.9-3.4-.9-5 .2-1 .6-2.1 1-3 1.2z', SFS),
    c(11.6, 11.4, 5, TOB),
    poly('7.2,10.4 3.2,12 7.2,13.6', SFS),
    c(10.2, 10.4, 1.05, SF),
    p('M15 15.2c2.2 1.6 4.2 3.8 5.7 6.3M13.1 16.2c1.4 2 2.5 4 3 5.8', SB)
  ],
  team_toucan: [
    p('M4.5 18.6c0-7.6 3-13.3 8.2-13.3 3.5 0 5.4 2.4 5.4 6.2v7.1z', TOB),
    p('M11 11.1c2.6-1.1 5.7-.9 8.9 1.1 1.1.7 1.7 2 1.5 3.3L11 14.2z', SFS),
    c(9.8, 10, 1.75, SD),
    c(9.8, 10, 0.7, SF),
    ln(6.2, 18.6, 6.2, 21, SB),
    ln(10, 18.6, 10, 21, SB)
  ],
  team_ocelot: [
    poly('5.6,10 6.6,4.2 10.4,7.5', SFS),
    poly('18.4,10 17.4,4.2 13.6,7.5', SFS),
    elps(12, 13.2, 7.3, 6.1, TOB),
    ln(12, 8, 12, 10, SB),
    ln(9.7, 8.6, 10.2, 10.2, SD),
    ln(14.3, 8.6, 13.8, 10.2, SD),
    c(9.4, 12.5, 1.1, SF),
    c(14.6, 12.5, 1.1, SF),
    poly('10.9,14.6 13.1,14.6 12,15.9', SF),
    p('M9.8 16.6l2.2 1.1 2.2-1.1', S2)
  ],

  // UI & Gameplay Motif Icons
  column_pillar: [
    r(3.8, 2.8, 16.4, 2.8, 0.9, SFS),
    c(6.3, 7.3, 1.6, S2),
    c(17.7, 7.3, 1.6, S2),
    r(7.6, 6.2, 8.8, 11.8, 0.4, TO),
    ln(10.5, 8.4, 10.5, 16.2, SD),
    ln(13.5, 8.4, 13.5, 16.2, SD),
    r(5.6, 18, 12.8, 1.8, 0.4, SFS),
    r(3.8, 19.9, 16.4, 1.8, 0.5, SFS)
  ],
  laurel_wreath: laurelWreath(),
  audience_crowd: [
    c(7.6, 7.4, 2.3, TINT),
    c(16.4, 7.4, 2.3, TINT),
    c(4.8, 12, 2.2, SF),
    c(12, 10.8, 2.6, SF),
    c(19.2, 12, 2.2, SF),
    p('M1.5 21v-1.2c0-2 1.5-3.6 3.3-3.6 1 0 1.9.4 2.5 1.2.9-1.8 2.6-3 4.7-3s3.8 1.2 4.7 3c.6-.8 1.5-1.2 2.5-1.2 1.8 0 3.3 1.6 3.3 3.6V21z', SF)
  ],
  teams_banner: [
    ln(2.4, 2.8, 21.6, 2.8, SX),
    p('M4 2.8h8v17.6l-4-2.8-4 2.8zM8 6.8l.56 1.43 1.53.09-1.19.97.39 1.49L8 9.95l-1.29.83.39-1.49-1.19-.97 1.53-.09z', SFE),
    p('M13.6 2.8h6.8v15.2l-3.4-2.4-3.4 2.4z', TO),
    ln(13.6, 7.4, 20.4, 7.4, SD)
  ],
  spotlight_beam: [
    poly('9.6,8.6 14.4,8.6 20.6,20.4 3.4,20.4', TINT),
    ln(9.6, 8.6, 3.4, 20.4, SD),
    ln(14.4, 8.6, 20.6, 20.4, SD),
    elps(12, 20.4, 8.6, 1.5, SB),
    ln(12, 1.4, 12, 3.6, SB),
    r(8.2, 3.6, 7.6, 5, 1.6, SFS)
  ],
  curtain_stage: [
    ln(2.2, 3.4, 21.8, 3.4, SX),
    p('M2.5 3.4v2a2.375 2.375 0 0 0 4.75 0 2.375 2.375 0 0 0 4.75 0 2.375 2.375 0 0 0 4.75 0 2.375 2.375 0 0 0 4.75 0v-2z', SFS),
    p('M2.5 5.4h6c-.4 4.5-1.6 9-4.2 11.5 1 1.2 1.5 2.4 1.5 3.6H2.5z', SFS),
    p('M21.5 5.4h-6c.4 4.5 1.6 9 4.2 11.5-1 1.2-1.5 2.4-1.5 3.6h3.3z', SFS),
    elps(12, 18.6, 3.6, 1.2, TINT),
    ln(2, 20.6, 22, 20.6, SB)
  ],
  chart_curve: [
    p('M4 16.8l4.5-4.5 3.5 2.6 7-8.5V20H4z', TINT),
    p('M4.4 16.4l4.1-4.1 3.5 2.6 7-8.5', SB),
    p('M4 3.4V20h16.6', SB),
    c(19, 6.4, 1.8, SF)
  ]
};

export const ICON_NAMES = Object.freeze(Object.keys(ICONS));

export function iconSvg(name, opts = {}) {
  const { className = '', size = null, label = '' } = opts || {};
  const requested = asStr(name).trim();
  const resolved = Object.prototype.hasOwnProperty.call(ICONS, requested) ? requested : 'star';
  const cls = ['ui-icon', `ui-icon-${resolved}`, className].filter(Boolean).join(' ');
  const attrs = {
    class: cls,
    viewBox: '0 0 24 24',
    focusable: 'false'
  };
  if (size !== null && size !== undefined && size !== '') {
    const dim = String(size);
    attrs.width = dim;
    attrs.height = dim;
  }
  if (label) {
    attrs.role = 'img';
    attrs['aria-label'] = String(label);
  } else {
    attrs['aria-hidden'] = 'true';
  }
  const nodes = ICONS[resolved].map(([tag, nodeAttrs]) => svgEl(tag, nodeAttrs));
  return svgEl('svg', attrs, nodes);
}

export function iconLabel(name, text, opts = {}) {
  const { wrapClass = '', textClass = '', ...svgOpts } = opts || {};
  const cls = wrapClass ? `ui-icon-label ${wrapClass}` : 'ui-icon-label';
  const hasText = text !== null && text !== undefined && String(text) !== '';
  return el('span', { class: cls },
    iconSvg(name, svgOpts),
    hasText ? el('span', { class: textClass || null, text: String(text) }) : null
  );
}

export function setButtonIconLabel(btn, name, text, opts = {}) {
  if (!btn) return btn;
  const { ariaLabel = '', textClass = '', ...svgOpts } = opts || {};
  const hasText = text !== null && text !== undefined && String(text) !== '';
  replaceChildrenSafe(
    btn,
    iconSvg(name, svgOpts),
    hasText ? el('span', { class: textClass || null, text: String(text) }) : null
  );
  if (ariaLabel) btn.setAttribute('aria-label', String(ariaLabel));
  return btn;
}

// Map backend Unicode avatar codepoints (hex, zero literal emojis in source) to geometric slugs
const AVATAR_CP_TO_SLUG = {
  0x1f98a: 'fox',
  0x1f438: 'frog',
  0x1f419: 'octopus',
  0x1f41d: 'bee',
  0x1f42f: 'tiger',
  0x1f984: 'unicorn',
  0x1f427: 'penguin',
  0x1f996: 'trex',
  0x1f43c: 'panda',
  0x1f981: 'lion',
  0x1f428: 'koala',
  0x1f42c: 'dolphin',
  0x1f989: 'owl',
  0x1f98b: 'butterfly',
  0x1f422: 'turtle',
  0x1f9a9: 'flamingo',
  0x1f43a: 'wolf',
  0x1f99d: 'raccoon',
  0x1f988: 'shark',
  0x1f99c: 'parrot',
  0x1f980: 'crab',
  0x1f994: 'hedgehog',
  0x1f999: 'llama',
  0x1f9a5: 'sloth',
  0x1f99a: 'peacock',
  0x1f9a2: 'swan',
  0x1f433: 'whale',
  0x1f41e: 'ladybug',
  0x1f991: 'squid',
  0x1f98e: 'lizard',
  0x1f409: 'dragon',
  0x1f9a6: 'otter'
};

// Geometric vector emblem shapes inside a 40x40 rounded-diamond badge
const AVATAR_EMBLEMS = {
  fox: [
    poly('11,17 13,9 18,14 22,14 27,9 29,17 20,29', { fill: '#fef3c7', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    poly('16,23 20,29 24,23', { fill: '#ea580c' }),
    c(16.8, 19.2, 1.3, { fill: INK }), c(23.2, 19.2, 1.3, { fill: INK }), c(20, 26.8, 1.4, { fill: INK })
  ],
  frog: [
    c(14.5, 14, 3.3, { fill: '#ecfccb', stroke: INK, 'stroke-width': '1.8' }),
    c(25.5, 14, 3.3, { fill: '#ecfccb', stroke: INK, 'stroke-width': '1.8' }),
    elps(20, 22, 9.2, 6.8, { fill: '#d9f99d', stroke: INK, 'stroke-width': '1.8' }),
    c(14.5, 14, 1.2, { fill: INK }), c(25.5, 14, 1.2, { fill: INK }),
    p('M14.5 23.2c2.5 2.4 8.5 2.4 11 0', { fill: 'none', stroke: INK, 'stroke-width': '1.8', 'stroke-linecap': 'round' })
  ],
  octopus: [
    c(20, 17, 7.2, { fill: '#fbcfe8', stroke: INK, 'stroke-width': '1.8' }),
    p('M13.5 22c-1 3.5-2 5.2-1 6.5M17.5 23.5l-.6 5.5M22.5 23.5l.6 5.5M26.5 22c1 3.5 2 5.2 1 6.5', { fill: 'none', stroke: INK, 'stroke-width': '2', 'stroke-linecap': 'round' }),
    c(17.4, 17.5, 1.3, { fill: INK }), c(22.6, 17.5, 1.3, { fill: INK })
  ],
  bee: [
    elps(14, 14, 4.6, 3, { fill: '#e0f2fe', stroke: INK, 'stroke-width': '1.6' }),
    elps(26, 14, 4.6, 3, { fill: '#e0f2fe', stroke: INK, 'stroke-width': '1.6' }),
    elps(20, 21.5, 8.2, 6.4, { fill: '#fde047', stroke: INK, 'stroke-width': '1.8' }),
    ln(16.5, 16, 16.5, 27, { stroke: INK, 'stroke-width': '2.4' }),
    ln(23.5, 16, 23.5, 27, { stroke: INK, 'stroke-width': '2.4' })
  ],
  tiger: [
    c(13, 13, 3.2, { fill: '#fed7aa', stroke: INK, 'stroke-width': '1.7' }),
    c(27, 13, 3.2, { fill: '#fed7aa', stroke: INK, 'stroke-width': '1.7' }),
    c(20, 21, 8.4, { fill: '#fed7aa', stroke: INK, 'stroke-width': '1.8' }),
    ln(16, 14.5, 18.5, 16.5, { stroke: INK, 'stroke-width': '1.8', 'stroke-linecap': 'round' }),
    ln(24, 14.5, 21.5, 16.5, { stroke: INK, 'stroke-width': '1.8', 'stroke-linecap': 'round' }),
    c(17, 20.5, 1.25, { fill: INK }), c(23, 20.5, 1.25, { fill: INK }),
    poly('18.5,23.5 21.5,23.5 20,25.5', { fill: INK })
  ],
  unicorn: [
    poly('20,7 17,15 23,15', { fill: '#fde047', stroke: INK, 'stroke-width': '1.7', 'stroke-linejoin': 'round' }),
    c(20, 21.5, 7.8, { fill: '#faf5ff', stroke: INK, 'stroke-width': '1.8' }),
    p('M15 16c1.5-2.5 5-2.5 7 0', { fill: 'none', stroke: '#ec4899', 'stroke-width': '2.4', 'stroke-linecap': 'round' }),
    c(17.5, 21.2, 1.2, { fill: INK }), c(22.5, 21.2, 1.2, { fill: INK })
  ],
  penguin: [
    elps(20, 21, 8.2, 9.2, { fill: '#1e293b', stroke: INK, 'stroke-width': '1.8' }),
    elps(20, 22.8, 5.2, 6.2, { fill: '#f8fafc' }),
    c(17.5, 18.2, 1.25, { fill: '#f8fafc' }), c(22.5, 18.2, 1.25, { fill: '#f8fafc' }),
    poly('18,20.5 22,20.5 20,24', { fill: '#f97316', stroke: INK, 'stroke-width': '1.2', 'stroke-linejoin': 'round' })
  ],
  trex: [
    p('M13 13h11l4 4v5H19l-2 6h-5V16l1-3z', { fill: '#bbf7d0', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    c(22, 16.5, 1.25, { fill: INK }),
    ln(20, 20.5, 27.5, 20.5, { stroke: INK, 'stroke-width': '1.6' })
  ],
  panda: [
    c(13.2, 13.2, 3.3, { fill: '#18181b', stroke: INK, 'stroke-width': '1.6' }),
    c(26.8, 13.2, 3.3, { fill: '#18181b', stroke: INK, 'stroke-width': '1.6' }),
    c(20, 21, 8.4, { fill: '#ffffff', stroke: INK, 'stroke-width': '1.8' }),
    elps(16.6, 20.4, 2.2, 2.6, { fill: '#18181b' }), elps(23.4, 20.4, 2.2, 2.6, { fill: '#18181b' }),
    c(16.8, 20, 0.85, { fill: '#ffffff' }), c(23.2, 20, 0.85, { fill: '#ffffff' }),
    elps(20, 24.4, 1.6, 1.1, { fill: '#18181b' })
  ],
  lion: [
    c(20, 20.5, 10.6, { fill: '#f59e0b', stroke: INK, 'stroke-width': '1.8' }),
    c(20, 20.8, 6.8, { fill: '#fef3c7', stroke: INK, 'stroke-width': '1.7' }),
    c(17.5, 20, 1.2, { fill: INK }), c(22.5, 20, 1.2, { fill: INK }),
    poly('18.5,22.6 21.5,22.6 20,24.6', { fill: '#92400e' })
  ],
  koala: [
    c(11.6, 16.5, 4.2, { fill: '#cbd5e1', stroke: INK, 'stroke-width': '1.7' }),
    c(28.4, 16.5, 4.2, { fill: '#cbd5e1', stroke: INK, 'stroke-width': '1.7' }),
    c(20, 21.2, 7.6, { fill: '#e2e8f0', stroke: INK, 'stroke-width': '1.8' }),
    elps(20, 22.8, 2.4, 3.2, { fill: INK }),
    c(16.2, 19.6, 1.1, { fill: INK }), c(23.8, 19.6, 1.1, { fill: INK })
  ],
  dolphin: [
    p('M10 24c2-8 10-12 16-9 2 1 3 3 4 4-4 1-6 4-10 7-4 2-7 1-10-2z', { fill: '#e0f2fe', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    c(24, 17.5, 1.2, { fill: INK })
  ],
  owl: [
    poly('12,13 15,10 18,14 22,14 25,10 28,13 28,25 20,29 12,25', { fill: '#fef3c7', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    c(16.2, 19, 3.1, { fill: '#ffffff', stroke: INK, 'stroke-width': '1.6' }),
    c(23.8, 19, 3.1, { fill: '#ffffff', stroke: INK, 'stroke-width': '1.6' }),
    c(16.2, 19, 1.3, { fill: INK }), c(23.8, 19, 1.3, { fill: INK }),
    poly('18.6,22.2 21.4,22.2 20,25.5', { fill: '#f59e0b', stroke: INK, 'stroke-width': '1.1' })
  ],
  butterfly: [
    elps(14, 16, 5.5, 4.4, { fill: '#f472b6', stroke: INK, 'stroke-width': '1.7' }),
    elps(26, 16, 5.5, 4.4, { fill: '#f472b6', stroke: INK, 'stroke-width': '1.7' }),
    elps(15, 24.5, 4, 3.6, { fill: '#38bdf8', stroke: INK, 'stroke-width': '1.7' }),
    elps(25, 24.5, 4, 3.6, { fill: '#38bdf8', stroke: INK, 'stroke-width': '1.7' }),
    r(18.6, 12, 2.8, 16, 1.4, { fill: INK })
  ],
  turtle: [
    p('M11 23c0-5.8 4-9.5 9-9.5s9 3.7 9 9.5H11z', { fill: '#86efac', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    c(20, 20, 3.2, { fill: '#22c55e', stroke: INK, 'stroke-width': '1.4' }),
    c(29.8, 21.4, 2.3, { fill: '#bef264', stroke: INK, 'stroke-width': '1.5' })
  ],
  flamingo: [
    p('M15 29c0-8 1-14 7-16 4-1 6 1 6 3h-4c-2 0-3 2-3 4v9', { fill: '#fce7f3', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    poly('28,15.5 31.5,18 27,18', { fill: INK }),
    c(24.5, 15, 1.1, { fill: INK })
  ],
  wolf: [
    poly('11,18 12.5,9.5 18,14 22,14 27.5,9.5 29,18 24,27 16,27', { fill: '#e2e8f0', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    c(16.8, 19.4, 1.25, { fill: INK }), c(23.2, 19.4, 1.25, { fill: INK }),
    poly('18.5,23.2 21.5,23.2 20,25.6', { fill: INK })
  ],
  raccoon: [
    c(12.5, 13, 3, { fill: '#cbd5e1', stroke: INK, 'stroke-width': '1.7' }),
    c(27.5, 13, 3, { fill: '#cbd5e1', stroke: INK, 'stroke-width': '1.7' }),
    elps(20, 21, 9, 7.2, { fill: '#f1f5f9', stroke: INK, 'stroke-width': '1.8' }),
    r(12.5, 18.2, 15, 4.2, 2.1, { fill: '#334155' }),
    c(16.5, 20.3, 1.2, { fill: '#ffffff' }), c(23.5, 20.3, 1.2, { fill: '#ffffff' }),
    c(20, 25, 1.4, { fill: INK })
  ],
  shark: [
    poly('11,26 16,12 21,15 26,11 28,22 20,27', { fill: '#e2e8f0', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    c(22.5, 18, 1.2, { fill: INK }),
    p('M15 23h9', { stroke: INK, 'stroke-width': '1.7', 'stroke-linecap': 'round' })
  ],
  parrot: [
    c(20, 19, 7.4, { fill: '#bef264', stroke: INK, 'stroke-width': '1.8' }),
    p('M24.5 16c4 0 5.5 2.5 4.2 5.4l-4.2-1.4z', { fill: '#facc15', stroke: INK, 'stroke-width': '1.6', 'stroke-linejoin': 'round' }),
    c(18.5, 17.5, 1.3, { fill: INK }),
    poly('15,12 20,8 22,12', { fill: '#ef4444', stroke: INK, 'stroke-width': '1.4', 'stroke-linejoin': 'round' })
  ],
  crab: [
    elps(20, 22, 8.2, 5.6, { fill: '#fecaca', stroke: INK, 'stroke-width': '1.8' }),
    c(11.5, 13.5, 3.2, { fill: '#f87171', stroke: INK, 'stroke-width': '1.6' }),
    c(28.5, 13.5, 3.2, { fill: '#f87171', stroke: INK, 'stroke-width': '1.6' }),
    c(17, 16, 1.25, { fill: INK }), c(23, 16, 1.25, { fill: INK })
  ],
  hedgehog: [
    poly('11,22 12,15 16,11 20,10 24,11 28,15 29,22 25,27 15,27', { fill: '#fed7aa', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    c(17, 20.5, 1.2, { fill: INK }), c(23, 20.5, 1.2, { fill: INK }), c(20, 24.4, 1.4, { fill: INK })
  ],
  llama: [
    r(15, 15, 10, 14, 4, { fill: '#fef9c3', stroke: INK, 'stroke-width': '1.8' }),
    r(14.5, 8.8, 3, 7, 1.5, { fill: '#fef9c3', stroke: INK, 'stroke-width': '1.7' }),
    r(22.5, 8.8, 3, 7, 1.5, { fill: '#fef9c3', stroke: INK, 'stroke-width': '1.7' }),
    c(17.8, 19.8, 1.15, { fill: INK }), c(22.2, 19.8, 1.15, { fill: INK }),
    elps(20, 24, 2.8, 2, { fill: '#fde68a' })
  ],
  sloth: [
    c(20, 21, 8.6, { fill: '#e7e5e4', stroke: INK, 'stroke-width': '1.8' }),
    elps(16.2, 20, 2.8, 2.2, { fill: '#78716c' }), elps(23.8, 20, 2.8, 2.2, { fill: '#78716c' }),
    c(16.5, 20, 1, { fill: INK }), c(23.5, 20, 1, { fill: INK }),
    p('M17 24.5c2 1.2 4 1.2 6 0', { fill: 'none', stroke: INK, 'stroke-width': '1.6', 'stroke-linecap': 'round' })
  ],
  peacock: [
    c(20, 18, 9.8, { fill: '#67e8f9', stroke: INK, 'stroke-width': '1.6' }),
    c(14.5, 14.5, 1.5, { fill: '#facc15' }), c(20, 11.8, 1.5, { fill: '#facc15' }), c(25.5, 14.5, 1.5, { fill: '#facc15' }),
    r(17.2, 17, 5.6, 12, 2.8, { fill: '#1d4ed8', stroke: INK, 'stroke-width': '1.7' }),
    c(20, 19.8, 1.1, { fill: '#ffffff' })
  ],
  swan: [
    p('M13 24c0-3 3-4 6-4 3 0 2-6-1-7-2-.5-2-3 1-3 5 0 6 5 5 9 4 0 5 3 5 5-3 3-13 3-16 0z', { fill: '#ffffff', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    poly('16.5,11 13,12.5 16.5,13.6', { fill: '#f97316' })
  ],
  whale: [
    p('M9 22c1-6 6-10 13-9 5 1 8 5 7 10-4 3-16 4-20-1z', { fill: '#bae6fd', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    p('M19 13V9M19 9l-2-1.8M19 9l2-1.8', { fill: 'none', stroke: '#e0f2fe', 'stroke-width': '1.8', 'stroke-linecap': 'round' }),
    c(24, 19.5, 1.2, { fill: INK })
  ],
  ladybug: [
    c(20, 21.5, 8.2, { fill: '#fca5a5', stroke: INK, 'stroke-width': '1.8' }),
    p('M13.5 16.5a6.5 6.5 0 0 1 13 0z', { fill: INK }),
    ln(20, 16.5, 20, 29.5, { stroke: INK, 'stroke-width': '1.8' }),
    c(16.2, 22, 1.4, { fill: INK }), c(23.8, 22, 1.4, { fill: INK }), c(17.5, 26, 1.2, { fill: INK })
  ],
  squid: [
    poly('20,8 27,20 13,20', { fill: '#fed7aa', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    ln(15.5, 20, 14, 29, { stroke: INK, 'stroke-width': '2', 'stroke-linecap': 'round' }),
    ln(20, 20, 20, 29.5, { stroke: INK, 'stroke-width': '2', 'stroke-linecap': 'round' }),
    ln(24.5, 20, 26, 29, { stroke: INK, 'stroke-width': '2', 'stroke-linecap': 'round' }),
    c(17.8, 17.5, 1.2, { fill: INK }), c(22.2, 17.5, 1.2, { fill: INK })
  ],
  lizard: [
    p('M11 26c1-8 7-13 13-13 4 0 5 3 3 6-4 3-7 3-9 8-3 2-6 1-7-1z', { fill: '#d9f99d', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    c(23.5, 16, 1.2, { fill: INK })
  ],
  dragon: [
    poly('13,12 16,8 19,12 22,8 26,12 28,21 21,28 13,25', { fill: '#fef08a', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    c(17.5, 18.2, 1.3, { fill: INK }), c(23.2, 18.2, 1.3, { fill: INK }),
    p('M17 23h6', { stroke: '#ef4444', 'stroke-width': '2.2', 'stroke-linecap': 'round' })
  ],
  otter: [
    c(13, 15, 2.7, { fill: '#fed7aa', stroke: INK, 'stroke-width': '1.6' }),
    c(27, 15, 2.7, { fill: '#fed7aa', stroke: INK, 'stroke-width': '1.6' }),
    elps(20, 21.2, 8.6, 7.2, { fill: '#fde68a', stroke: INK, 'stroke-width': '1.8' }),
    elps(20, 23.4, 4.8, 3.6, { fill: '#fef9c3' }),
    c(16.6, 19.6, 1.2, { fill: INK }), c(23.4, 19.6, 1.2, { fill: INK }),
    c(20, 22.8, 1.45, { fill: INK })
  ]
};

function sanitizeColor(hex) {
  const s = asStr(hex, '#f59e0b').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : '#f59e0b';
}

function resolveAvatarSlug(token) {
  const raw = asStr(token).trim();
  if (!raw) return '';
  const cp = raw.codePointAt(0);
  if (cp && AVATAR_CP_TO_SLUG[cp]) return AVATAR_CP_TO_SLUG[cp];
  const lower = raw.toLowerCase();
  if (AVATAR_EMBLEMS[lower]) return lower;
  for (const slug of Object.keys(AVATAR_EMBLEMS)) {
    if (lower.includes(slug)) return slug;
  }
  return '';
}

export function buildAvatarFallbackSvg(avatarToken, colorHex = '#f59e0b') {
  const fill = sanitizeColor(colorHex);
  const slug = resolveAvatarSlug(avatarToken);
  const children = [
    svgEl('path', {
      d: 'M20 2.5L36.5 11.5v17L20 37.5 3.5 28.5v-17L20 2.5z',
      fill,
      stroke: '#070606',
      'stroke-width': '2.6',
      'stroke-linejoin': 'round'
    }),
    svgEl('path', {
      d: 'M20 5.8L33 13v4L7 17v-4L20 5.8z',
      fill: '#ffffff',
      opacity: '0.22'
    }),
    svgEl('path', {
      d: 'M20 6.2L33.2 13.4v13.2L20 33.8 6.8 26.6V13.4L20 6.2z',
      fill: 'none',
      stroke: '#ffffff',
      'stroke-width': '1.1',
      'stroke-linejoin': 'round',
      opacity: '0.35'
    })
  ];

  if (slug && AVATAR_EMBLEMS[slug]) {
    for (const [tag, attrs] of AVATAR_EMBLEMS[slug]) {
      children.push(svgEl(tag, attrs));
    }
  } else {
    const raw = asStr(avatarToken).trim();
    const ascii = raw.match(/[A-Za-z0-9]/);
    if (ascii) {
      children.push(
        svgEl('text', {
          x: '20',
          y: '25.5',
          'text-anchor': 'middle',
          fill: '#11100f',
          'font-family': 'system-ui, "Segoe UI", Roboto, sans-serif',
          'font-size': '16',
          'font-weight': '900'
        }, ascii[0].toUpperCase())
      );
    } else {
      children.push(svgEl('polygon', {
        points: '20,10 23,16.5 30,17.3 24.8,22 26.2,29 20,25.5 13.8,29 15.2,22 10,17.3 17,16.5',
        fill: '#fef3c7',
        stroke: INK,
        'stroke-width': '1.8',
        'stroke-linejoin': 'round'
      }));
    }
  }

  return svgEl('svg', {
    class: `ui-avatar-fallback${slug ? ` is-${slug}` : ''}`,
    viewBox: '0 0 40 40',
    'aria-hidden': 'true',
    focusable: 'false'
  }, children);
}

export function buildDifficultyStars(level) {
  const n = Math.max(0, Math.min(3, Math.round(Number(level) || 0)));
  const stars = [];
  for (let i = 0; i < 3; i++) {
    stars.push(iconSvg(i < n ? 'star' : 'star_empty', { size: 15, className: i < n ? 'is-filled' : 'is-empty' }));
  }
  return el('span', {
    class: 'maraton-stars',
    role: 'img',
    'aria-label': `Difficulty ${n} of 3`
  }, stars);
}
