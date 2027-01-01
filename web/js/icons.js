/* Party Pack Bend — Zero-Emoji Comic-Ink Inline SVG Icon Registry (DOM APIs only) */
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

const ICONS = {
  // Audio, Music, Voice & System Chrome
  sound_on: [
    p('M11 5L6 9H3v6h3l5 4V5z', { fill: 'currentColor', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    p('M15.5 8.5a5 5 0 0 1 0 7', STROKE_BASE),
    p('M18.8 5.5a9.2 9.2 0 0 1 0 13', STROKE_BASE)
  ],
  sound_off: [
    p('M11 5L6 9H3v6h3l5 4V5z', { fill: 'currentColor', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linejoin': 'round', opacity: '0.65' }),
    ln(16, 9, 21, 15, STROKE_BASE),
    ln(21, 9, 16, 15, STROKE_BASE)
  ],
  music_on: [
    p('M9 17.5V6l11-2.5v11.5', STROKE_BASE),
    c(6.5, 17.5, 2.7, { fill: 'currentColor', stroke: 'currentColor', 'stroke-width': '1.5' }),
    c(17.5, 15, 2.7, { fill: 'currentColor', stroke: 'currentColor', 'stroke-width': '1.5' }),
    ln(9, 9.5, 20, 7, STROKE_BASE)
  ],
  music_off: [
    p('M9 17.5V6l11-2.5v11.5', { ...STROKE_BASE, opacity: '0.55' }),
    c(6.5, 17.5, 2.7, { fill: 'currentColor', stroke: 'currentColor', 'stroke-width': '1.5', opacity: '0.55' }),
    c(17.5, 15, 2.7, { fill: 'currentColor', stroke: 'currentColor', 'stroke-width': '1.5', opacity: '0.55' }),
    ln(3.5, 3.5, 20.5, 20.5, { ...STROKE_BASE, 'stroke-width': '2.4' })
  ],
  mic_on: [
    r(9, 2.8, 6, 11, 3, { fill: 'currentColor', stroke: 'currentColor', 'stroke-width': '1.6' }),
    p('M5.5 10.5a6.5 6.5 0 0 0 13 0', STROKE_BASE),
    ln(12, 17, 12, 21, STROKE_BASE),
    ln(8.5, 21, 15.5, 21, STROKE_BASE)
  ],
  mic_off: [
    r(9, 2.8, 6, 11, 3, { fill: 'currentColor', stroke: 'currentColor', 'stroke-width': '1.6', opacity: '0.45' }),
    p('M5.5 10.5a6.5 6.5 0 0 0 11.1 4.6', { ...STROKE_BASE, opacity: '0.6' }),
    ln(12, 17, 12, 21, { ...STROKE_BASE, opacity: '0.6' }),
    ln(8.5, 21, 15.5, 21, { ...STROKE_BASE, opacity: '0.6' }),
    ln(3.5, 3.5, 20.5, 20.5, { ...STROKE_BASE, 'stroke-width': '2.4' })
  ],
  close: [
    ln(6, 6, 18, 18, { ...STROKE_BASE, 'stroke-width': '2.6' }),
    ln(18, 6, 6, 18, { ...STROKE_BASE, 'stroke-width': '2.6' })
  ],
  check: [
    p('M4.5 12.5l5 5 10-10.5', { ...STROKE_BASE, 'stroke-width': '2.8' })
  ],
  cross: [
    c(12, 12, 9.2, { fill: '#f43f5e', stroke: INK, 'stroke-width': '2' }),
    ln(8.6, 8.6, 15.4, 15.4, { stroke: '#fff7ed', 'stroke-width': '2.3', 'stroke-linecap': 'round' }),
    ln(15.4, 8.6, 8.6, 15.4, { stroke: '#fff7ed', 'stroke-width': '2.3', 'stroke-linecap': 'round' })
  ],
  warn: [
    poly('12,3 22,20 2,20', { fill: '#fbbf24', stroke: INK, 'stroke-width': '2', 'stroke-linejoin': 'round' }),
    ln(12, 9, 12, 13.8, { stroke: INK, 'stroke-width': '2.3', 'stroke-linecap': 'round' }),
    c(12, 16.9, 1.25, { fill: INK })
  ],
  eye: [
    p('M2.2 12S6 5.5 12 5.5 21.8 12 21.8 12 18 18.5 12 18.5 2.2 12 2.2 12z', { fill: '#fef3c7', stroke: INK, 'stroke-width': '2', 'stroke-linejoin': 'round' }),
    c(12, 12, 3.6, { fill: '#0ea5e9', stroke: INK, 'stroke-width': '1.8' }),
    c(12, 12, 1.5, { fill: INK }),
    c(13.2, 10.6, 0.85, { fill: '#ffffff' })
  ],
  clock: [
    c(12, 12.6, 8.4, { fill: '#e0f2fe', stroke: INK, 'stroke-width': '2' }),
    ln(9.5, 2.5, 14.5, 2.5, { stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round' }),
    ln(12, 2.5, 12, 4.3, { stroke: 'currentColor', 'stroke-width': '2.2' }),
    p('M12 8v4.8l3.3 2', { stroke: INK, 'stroke-width': '2.1', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' })
  ],
  turtle: [
    p('M4.5 14.5c0-4.2 3.3-7 7.5-7s7.5 2.8 7.5 7H4.5z', { fill: '#4ade80', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    p('M8.5 14.5l1.5-3.2h4l1.5 3.2', { stroke: INK, 'stroke-width': '1.4', fill: '#22c55e', 'stroke-linejoin': 'round' }),
    c(19.6, 12.8, 2.2, { fill: '#86efac', stroke: INK, 'stroke-width': '1.7' }),
    c(20.4, 12.2, 0.55, { fill: INK }),
    r(5.8, 14.5, 2.8, 3.2, 1.2, { fill: '#86efac', stroke: INK, 'stroke-width': '1.6' }),
    r(14.8, 14.5, 2.8, 3.2, 1.2, { fill: '#86efac', stroke: INK, 'stroke-width': '1.6' }),
    ln(2.5, 14.5, 4.5, 14.5, { stroke: INK, 'stroke-width': '1.8', 'stroke-linecap': 'round' })
  ],
  camera: [
    p('M4 7.5h3.2L8.8 5h6.4l1.6 2.5H20a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9.5a2 2 0 0 1 2-2z', { fill: '#e2e8f0', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    c(12, 13.5, 3.8, { fill: '#38bdf8', stroke: INK, 'stroke-width': '1.8' }),
    c(12, 13.5, 1.5, { fill: '#0c4a6e' }),
    c(18, 10.3, 0.9, { fill: '#f43f5e' })
  ],
  book: [
    p('M3 5.5c2.8-1.2 6.2-1 9 1 2.8-2 6.2-2.2 9-1v13c-2.8-1.1-6.2-.9-9 1.1-2.8-2-6.2-2.2-9-1.1v-13z', { fill: '#fde68a', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    ln(12, 6.5, 12, 19.6, { stroke: INK, 'stroke-width': '1.9' }),
    ln(5.5, 10, 9.5, 10.8, { stroke: INK, 'stroke-width': '1.4', 'stroke-linecap': 'round' }),
    ln(14.5, 10.8, 18.5, 10, { stroke: INK, 'stroke-width': '1.4', 'stroke-linecap': 'round' }),
    ln(5.5, 13.4, 9.2, 14.1, { stroke: INK, 'stroke-width': '1.4', 'stroke-linecap': 'round' })
  ],
  save: [
    p('M4.5 3.5h12.2L20.5 7.3V19a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5z', { fill: '#38bdf8', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    r(7, 3.5, 8.5, 5.2, 0.6, { fill: '#f8fafc', stroke: INK, 'stroke-width': '1.6' }),
    r(6.5, 12.2, 11, 8.3, 0.8, { fill: '#fef3c7', stroke: INK, 'stroke-width': '1.6' }),
    ln(13.2, 5, 13.2, 7.2, { stroke: INK, 'stroke-width': '1.6', 'stroke-linecap': 'round' })
  ],
  plus: [
    ln(12, 5, 12, 19, { ...STROKE_BASE, 'stroke-width': '2.6' }),
    ln(5, 12, 19, 12, { ...STROKE_BASE, 'stroke-width': '2.6' })
  ],
  edit: [
    p('M4 20l4.2-.9L19.4 7.9a2.1 2.1 0 0 0 0-3l-.3-.3a2.1 2.1 0 0 0-3 0L4.9 15.8 4 20z', { fill: '#fbbf24', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    p('M14.2 6.5l3.3 3.3', { stroke: INK, 'stroke-width': '1.8' }),
    p('M4 20l2.1-2.1', { stroke: INK, 'stroke-width': '1.8', 'stroke-linecap': 'round' })
  ],
  upload: [
    p('M12 15.5V4.5', STROKE_BASE),
    p('M7.5 9L12 4.5 16.5 9', STROKE_BASE),
    p('M4 15.5v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3', STROKE_BASE)
  ],
  download: [
    p('M12 4.5v11', STROKE_BASE),
    p('M7.5 11L12 15.5 16.5 11', STROKE_BASE),
    p('M4 16v2.5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V16', STROKE_BASE)
  ],
  box: [
    poly('12,2.8 20.5,7.2 12,11.6 3.5,7.2', { fill: '#fcd34d', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    poly('3.5,7.2 12,11.6 12,21 3.5,16.5', { fill: '#f59e0b', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    poly('20.5,7.2 12,11.6 12,21 20.5,16.5', { fill: '#d97706', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' })
  ],
  refresh: [
    p('M20 11a8 8 0 0 0-14.3-4.8L3.5 8.5', STROKE_BASE),
    p('M3.5 3.8v4.7h4.7', STROKE_BASE),
    p('M4 13a8 8 0 0 0 14.3 4.8l2.2-2.3', STROKE_BASE),
    p('M20.5 20.2v-4.7h-4.7', STROKE_BASE)
  ],
  next: [
    ln(4.5, 12, 18.5, 12, { ...STROKE_BASE, 'stroke-width': '2.5' }),
    p('M13 6.5l6 5.5-6 5.5', { ...STROKE_BASE, 'stroke-width': '2.5' })
  ],
  back: [
    ln(19.5, 12, 5.5, 12, { ...STROKE_BASE, 'stroke-width': '2.5' }),
    p('M11 6.5L5 12l6 5.5', { ...STROKE_BASE, 'stroke-width': '2.5' })
  ],
  undo: [
    p('M8.5 5.5L4 10l4.5 4.5', { ...STROKE_BASE, 'stroke-width': '2.4' }),
    p('M4 10h9.5a6 6 0 1 1 0 12H10', { ...STROKE_BASE, 'stroke-width': '2.3' })
  ],
  trash: [
    ln(4, 6.8, 20, 6.8, { ...STROKE_BASE, 'stroke-width': '2.2' }),
    p('M9 6.8V4.6a1.4 1.4 0 0 1 1.4-1.4h3.2A1.4 1.4 0 0 1 15 4.6v2.2', STROKE_BASE),
    p('M6.5 6.8l1 12.2a1.8 1.8 0 0 0 1.8 1.7h5.4a1.8 1.8 0 0 0 1.8-1.7l1-12.2', { fill: '#f87171', stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    ln(10.2, 11, 10.2, 16.5, { stroke: INK, 'stroke-width': '1.8', 'stroke-linecap': 'round' }),
    ln(13.8, 11, 13.8, 16.5, { stroke: INK, 'stroke-width': '1.8', 'stroke-linecap': 'round' })
  ],
  flip: [
    ln(12, 3.5, 12, 20.5, { ...STROKE_BASE, 'stroke-dasharray': '2.6 2.8', 'stroke-width': '2' }),
    poly('3.2,17.5 9.5,12 3.2,6.5', { fill: '#38bdf8', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    poly('20.8,17.5 14.5,12 20.8,6.5', { fill: '#f472b6', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' })
  ],
  brush_fill: [
    p('M15.2 4.2l4.6 4.6-8.4 8.4c-1.5 1.5-3.6 2.2-6.4 2.3.1-2.8.8-4.9 2.3-6.4l7.9-8.9z', { fill: '#38bdf8', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    p('M12.5 7l4.5 4.5', { stroke: INK, 'stroke-width': '1.7' }),
    p('M4.8 19.2c1.6-.2 3-.8 4-1.8a2.6 2.6 0 0 0-3.7-3.7c-1 1-1.6 2.4-1.8 4z', { fill: '#facc15', stroke: INK, 'stroke-width': '1.5' })
  ],
  pen_contour: [
    p('M12 3.2l6.2 8.2-3 8.8H8.8l-3-8.8L12 3.2z', { fill: '#facc15', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    ln(12, 3.2, 12, 12.6, { stroke: INK, 'stroke-width': '1.8' }),
    c(12, 13.4, 1.8, { fill: '#11100f' }),
    ln(8.2, 20.5, 15.8, 20.5, { stroke: INK, 'stroke-width': '2', 'stroke-linecap': 'round' })
  ],
  layers: [
    poly('12,3.5 21,8.2 12,12.8 3,8.2', { fill: '#facc15', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    p('M3.2 12.5L12 17l8.8-4.5', { stroke: '#38bdf8', 'stroke-width': '2.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }),
    p('M3.2 16.5L12 21l8.8-4.5', { stroke: '#f472b6', 'stroke-width': '2.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' })
  ],

  // Awards, Ratings & Stage Icons
  crown: [
    poly('3,18.2 4.8,6.8 9.2,11.6 12,4.8 14.8,11.6 19.2,6.8 21,18.2', { fill: '#facc15', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    r(3.5, 17.6, 17, 3, 1.2, { fill: '#f59e0b', stroke: INK, 'stroke-width': '1.7' }),
    c(12, 14.2, 1.3, { fill: '#ef4444' })
  ],
  trophy: [
    p('M7 4h10v5.5a5 5 0 0 1-10 0V4z', { fill: '#facc15', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    p('M7 5.5H4a2 2 0 0 0 0 4.2h3', { stroke: '#f59e0b', 'stroke-width': '2.2', fill: 'none', 'stroke-linejoin': 'round' }),
    p('M17 5.5h3a2 2 0 0 1 0 4.2h-3', { stroke: '#f59e0b', 'stroke-width': '2.2', fill: 'none', 'stroke-linejoin': 'round' }),
    ln(12, 14.5, 12, 18.2, { stroke: INK, 'stroke-width': '2.4' }),
    r(7.5, 18, 9, 3, 1.2, { fill: '#d97706', stroke: INK, 'stroke-width': '1.7' })
  ],
  medal_gold: [
    poly('7.5,3 11,9.5 8.2,10 5,3', { fill: '#ef4444', stroke: INK, 'stroke-width': '1.5', 'stroke-linejoin': 'round' }),
    poly('16.5,3 13,9.5 15.8,10 19,3', { fill: '#2563eb', stroke: INK, 'stroke-width': '1.5', 'stroke-linejoin': 'round' }),
    c(12, 14.5, 6.2, { fill: '#facc15', stroke: INK, 'stroke-width': '1.9' }),
    c(12, 14.5, 3.8, { fill: '#fef08a', stroke: '#ca8a04', 'stroke-width': '1.3' }),
    ln(12, 12.2, 12, 16.8, { stroke: INK, 'stroke-width': '1.9', 'stroke-linecap': 'round' })
  ],
  medal_silver: [
    poly('7.5,3 11,9.5 8.2,10 5,3', { fill: '#0ea5e9', stroke: INK, 'stroke-width': '1.5', 'stroke-linejoin': 'round' }),
    poly('16.5,3 13,9.5 15.8,10 19,3', { fill: '#334155', stroke: INK, 'stroke-width': '1.5', 'stroke-linejoin': 'round' }),
    c(12, 14.5, 6.2, { fill: '#cbd5e1', stroke: INK, 'stroke-width': '1.9' }),
    c(12, 14.5, 3.8, { fill: '#f8fafc', stroke: '#64748b', 'stroke-width': '1.3' }),
    p('M10.7 13.1c.4-.8 2.2-.9 2.6.1.3.8-.8 1.5-2.6 3.3h2.8', { stroke: INK, 'stroke-width': '1.5', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
  ],
  medal_bronze: [
    poly('7.5,3 11,9.5 8.2,10 5,3', { fill: '#f97316', stroke: INK, 'stroke-width': '1.5', 'stroke-linejoin': 'round' }),
    poly('16.5,3 13,9.5 15.8,10 19,3', { fill: '#7c2d12', stroke: INK, 'stroke-width': '1.5', 'stroke-linejoin': 'round' }),
    c(12, 14.5, 6.2, { fill: '#ea8c4a', stroke: INK, 'stroke-width': '1.9' }),
    c(12, 14.5, 3.8, { fill: '#fed7aa', stroke: '#9a3412', 'stroke-width': '1.3' }),
    p('M10.6 12.7h2.4l-1.4 1.6a1.4 1.4 0 1 1-.9 2.4', { stroke: INK, 'stroke-width': '1.5', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
  ],
  star: [
    poly('12,2.8 14.9,8.7 21.4,9.6 16.7,14.2 17.8,20.7 12,17.6 6.2,20.7 7.3,14.2 2.6,9.6 9.1,8.7', { fill: '#facc15', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' })
  ],
  star_empty: [
    poly('12,2.8 14.9,8.7 21.4,9.6 16.7,14.2 17.8,20.7 12,17.6 6.2,20.7 7.3,14.2 2.6,9.6 9.1,8.7', { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linejoin': 'round', opacity: '0.5' })
  ],
  heart: [
    p('M12 20.5S4.2 15.2 3.3 9.7A4.9 4.9 0 0 1 12 6.8a4.9 4.9 0 0 1 8.7 2.9c-.9 5.5-8.7 10.8-8.7 10.8z', { fill: '#f43f5e', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' })
  ],
  heart_empty: [
    p('M12 20.5S4.2 15.2 3.3 9.7A4.9 4.9 0 0 1 12 6.8a4.9 4.9 0 0 1 8.7 2.9c-.9 5.5-8.7 10.8-8.7 10.8z', { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linejoin': 'round', opacity: '0.55' })
  ],
  fire: [
    p('M12.6 2.6c1.5 3.4 4.8 5.2 5.4 9.5a6.4 6.4 0 1 1-12.5 1.8c0-2.6 1.4-4.7 3.1-6.2-.1 1.7.8 2.8 2 2.9.2-3.2.5-5.6 2-8z', { fill: '#f97316', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    p('M12.4 11.8c1.1 1.6 2.4 2.6 2.4 4.6a2.8 2.8 0 1 1-5.6 0c0-1.4.8-2.4 1.6-3.1 0 .8.4 1.3 1 1.4.1-1.2.1-2.1.6-2.9z', { fill: '#fde047' })
  ],
  bolt: [
    poly('13.5,2.5 4.8,13.4 11.2,13.4 9.8,21.5 19.2,10.2 12.6,10.2', { fill: '#facc15', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' })
  ],
  sparkle: [
    p('M12 2.6l2.3 6.3 6.3 2.3-6.3 2.3L12 19.8l-2.3-6.3-6.3-2.3 6.3-2.3L12 2.6z', { fill: '#fde047', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    p('M19.2 16l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z', { fill: '#38bdf8' }),
    p('M5.2 3.5l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5L3.1 5.6l1.5-.6.6-1.5z', { fill: '#f472b6' })
  ],
  dice: [
    r(3.5, 3.5, 17, 17, 3.2, { fill: '#f8fafc', stroke: INK, 'stroke-width': '2' }),
    c(8.2, 8.2, 1.55, { fill: '#ef4444' }),
    c(15.8, 8.2, 1.55, { fill: INK }),
    c(12, 12, 1.55, { fill: INK }),
    c(8.2, 15.8, 1.55, { fill: INK }),
    c(15.8, 15.8, 1.55, { fill: '#ef4444' })
  ],
  tag: [
    p('M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.5 1.5 0 0 1 0 2.1l-6.6 6.6a1.5 1.5 0 0 1-2.1 0L3.5 12.2z', { fill: '#fb923c', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    c(8, 8, 1.6, { fill: '#fef3c7', stroke: INK, 'stroke-width': '1.5' })
  ],
  sword: [
    p('M14.5 4.2L20 3.5l-.7 5.5-8.9 8.9-4.1-4.1 8.2-9.6z', { fill: '#e2e8f0', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    ln(5, 12.4, 11.6, 19, { stroke: '#f59e0b', 'stroke-width': '2.8', 'stroke-linecap': 'round' }),
    ln(7.6, 16.4, 4.2, 19.8, { stroke: INK, 'stroke-width': '2.6', 'stroke-linecap': 'round' }),
    c(3.6, 20.4, 1.4, { fill: '#facc15', stroke: INK, 'stroke-width': '1.3' })
  ],
  ghost: [
    p('M5.5 20.2V11a6.5 6.5 0 0 1 13 0v9.2l-2.6-2-2.2 2-1.7-1.6-1.7 1.6-2.2-2-2.6 2z', { fill: '#f1f5f9', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    c(9.6, 10.8, 1.25, { fill: INK }),
    c(14.4, 10.8, 1.25, { fill: INK }),
    elps(12, 14.3, 1.5, 1.1, { fill: '#a78bfa' })
  ],
  skull: [
    p('M6 15.2a6.6 6.6 0 1 1 12 0v2.6a1.4 1.4 0 0 1-1.4 1.4H15v1.6h-6v-1.6H7.4A1.4 1.4 0 0 1 6 17.8v-2.6z', { fill: '#f8fafc', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    c(9.3, 12.2, 1.85, { fill: INK }),
    c(14.7, 12.2, 1.85, { fill: INK }),
    poly('12,13.9 10.8,16 13.2,16', { fill: INK }),
    ln(10.5, 18.8, 10.5, 20.8, { stroke: INK, 'stroke-width': '1.4' }),
    ln(13.5, 18.8, 13.5, 20.8, { stroke: INK, 'stroke-width': '1.4' })
  ],
  rocket: [
    p('M13.5 3.2c4.4-.1 7.3 0 7.3 0s.1 2.9 0 7.3c-1.8 3.2-4.6 5.9-7.9 7.8l-7.2-7.2c1.9-3.3 4.6-6.1 7.8-7.9z', { fill: '#f8fafc', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    c(15, 9, 2, { fill: '#38bdf8', stroke: INK, 'stroke-width': '1.6' }),
    poly('6.2,11.2 3,12.5 5.4,15', { fill: '#f43f5e', stroke: INK, 'stroke-width': '1.6', 'stroke-linejoin': 'round' }),
    poly('12.8,17.8 11.5,21 9,18.6', { fill: '#f43f5e', stroke: INK, 'stroke-width': '1.6', 'stroke-linejoin': 'round' }),
    p('M5.5 18.5c-1.2 1.2-2.2 2.4-2.2 2.4s1.2-1 2.4-2.2', { stroke: '#facc15', 'stroke-width': '2.4', 'stroke-linecap': 'round' })
  ],
  bot: [
    ln(12, 3.2, 12, 6.8, { stroke: 'currentColor', 'stroke-width': '2' }),
    c(12, 3, 1.5, { fill: '#f43f5e', stroke: INK, 'stroke-width': '1.4' }),
    r(4.5, 6.8, 15, 11.5, 3, { fill: '#a5b4fc', stroke: INK, 'stroke-width': '1.9' }),
    c(9.2, 12, 1.7, { fill: '#fef08a', stroke: INK, 'stroke-width': '1.4' }),
    c(14.8, 12, 1.7, { fill: '#fef08a', stroke: INK, 'stroke-width': '1.4' }),
    ln(9.2, 15.6, 14.8, 15.6, { stroke: INK, 'stroke-width': '1.8', 'stroke-linecap': 'round' }),
    r(2.3, 10.6, 2.2, 4, 1, { fill: '#facc15', stroke: INK, 'stroke-width': '1.4' }),
    r(19.5, 10.6, 2.2, 4, 1, { fill: '#facc15', stroke: INK, 'stroke-width': '1.4' })
  ],
  handshake: [
    p('M2.5 11l4.2-4.2 4.3 1.4 3.5-2.1 7 5.2-3 4.2-2.2-1.8', { fill: '#fde68a', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    p('M7.5 14.2l4.8 4.2a2.2 2.2 0 0 0 3.1-.3l4-4.2', { fill: '#fbbf24', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    ln(9.5, 12.2, 14, 16.2, { stroke: INK, 'stroke-width': '1.5', 'stroke-linecap': 'round' }),
    ln(12, 10.5, 16, 14.1, { stroke: INK, 'stroke-width': '1.5', 'stroke-linecap': 'round' })
  ],
  cheer: [
    poly('4.2,20.2 10.2,6.5 17.8,14.1', { fill: '#facc15', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    ln(14, 4, 14.6, 7, { stroke: '#38bdf8', 'stroke-width': '2', 'stroke-linecap': 'round' }),
    ln(19.2, 5, 16.8, 7.6, { stroke: '#f43f5e', 'stroke-width': '2', 'stroke-linecap': 'round' }),
    ln(20.6, 10.5, 17.8, 10.6, { stroke: '#4ade80', 'stroke-width': '2', 'stroke-linecap': 'round' }),
    ln(7.8, 12, 12.1, 16.3, { stroke: '#f43f5e', 'stroke-width': '1.9' })
  ],
  groan: [
    c(12, 12, 8.8, { fill: '#fbbf24', stroke: INK, 'stroke-width': '1.9' }),
    ln(8, 9.2, 10.3, 10.6, { stroke: INK, 'stroke-width': '1.9', 'stroke-linecap': 'round' }),
    ln(16, 9.2, 13.7, 10.6, { stroke: INK, 'stroke-width': '1.9', 'stroke-linecap': 'round' }),
    p('M8.2 16.5c1-1.9 6.6-1.9 7.6 0', { stroke: INK, 'stroke-width': '2', 'stroke-linecap': 'round', fill: 'none' })
  ],
  shop: [
    p('M3.5 9.2l1.6-4.7h13.8l1.6 4.7a2.8 2.8 0 0 1-5.5.4 2.8 2.8 0 0 1-5.5 0 2.8 2.8 0 0 1-6-.4z', { fill: '#f43f5e', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    r(5, 11.4, 14, 8.6, 1, { fill: '#fef3c7', stroke: INK, 'stroke-width': '1.9' }),
    r(9.6, 14, 4.8, 6, 0.8, { fill: '#38bdf8', stroke: INK, 'stroke-width': '1.7' })
  ],
  duet: [
    c(8.6, 8.5, 3, { fill: '#38bdf8', stroke: INK, 'stroke-width': '1.8' }),
    p('M3.5 19a5.2 5.2 0 0 1 10.2 0H3.5z', { fill: '#38bdf8', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    c(15.6, 8.5, 3, { fill: '#f472b6', stroke: INK, 'stroke-width': '1.8' }),
    p('M10.4 19a5.2 5.2 0 0 1 10.2 0H10.4z', { fill: '#f472b6', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' })
  ],
  trio: [
    c(6, 9.6, 2.3, { fill: '#4ade80', stroke: INK, 'stroke-width': '1.6' }),
    p('M2.5 18.8a3.8 3.8 0 0 1 7 0', { fill: '#4ade80', stroke: INK, 'stroke-width': '1.6', 'stroke-linejoin': 'round' }),
    c(18, 9.6, 2.3, { fill: '#f472b6', stroke: INK, 'stroke-width': '1.6' }),
    p('M14.5 18.8a3.8 3.8 0 0 1 7 0', { fill: '#f472b6', stroke: INK, 'stroke-width': '1.6', 'stroke-linejoin': 'round' }),
    c(12, 8.2, 2.8, { fill: '#facc15', stroke: INK, 'stroke-width': '1.8' }),
    p('M7.2 19.2a4.8 4.8 0 0 1 9.6 0H7.2z', { fill: '#facc15', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' })
  ],
  moon: [
    p('M17.2 14.9A7.8 7.8 0 0 1 9.1 6.8c0-.9.2-1.8.5-2.6A8.4 8.4 0 1 0 19.8 14.4c-.8.3-1.7.5-2.6.5z', { fill: '#fde047', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    p('M17.2 4.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z', { fill: '#38bdf8' })
  ],
  cloud: [
    p('M6.8 18.5h11a4.2 4.2 0 0 0 .5-8.4A5.8 5.8 0 0 0 7.1 8.5a4.8 4.8 0 0 0-.3 10z', { fill: '#e0f2fe', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' })
  ],
  flag_en: [
    r(2.5, 5, 19, 14, 2, { fill: '#1e3a8a', stroke: INK, 'stroke-width': '1.8' }),
    ln(2.5, 5, 21.5, 19, { stroke: '#ffffff', 'stroke-width': '3.1' }),
    ln(21.5, 5, 2.5, 19, { stroke: '#ffffff', 'stroke-width': '3.1' }),
    ln(12, 5, 12, 19, { stroke: '#ffffff', 'stroke-width': '4.4' }),
    ln(2.5, 12, 21.5, 12, { stroke: '#ffffff', 'stroke-width': '4.4' }),
    ln(12, 5, 12, 19, { stroke: '#dc2626', 'stroke-width': '2.4' }),
    ln(2.5, 12, 21.5, 12, { stroke: '#dc2626', 'stroke-width': '2.4' })
  ],
  flag_es: [
    r(2.5, 5, 19, 14, 2, { fill: '#ffffff', stroke: INK, 'stroke-width': '1.8' }),
    r(2.5, 5, 6.4, 14, 1.4, { fill: '#16a34a' }),
    r(15.1, 5, 6.4, 14, 1.4, { fill: '#dc2626' }),
    c(12, 12, 1.9, { fill: '#d97706', stroke: INK, 'stroke-width': '1.1' }),
    r(2.5, 5, 19, 14, 2, { fill: 'none', stroke: INK, 'stroke-width': '1.8' })
  ],

  // Game & Mode Signature Icons
  slide_deck: [
    r(3, 4.5, 18, 12.2, 1.8, { fill: '#fef3c7', stroke: INK, 'stroke-width': '1.9' }),
    poly('6.2,13.6 9.8,9.8 13,12.2 17.5,7.8', { fill: 'none', stroke: '#f43f5e', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    ln(12, 16.7, 12, 20.2, { stroke: INK, 'stroke-width': '2' }),
    ln(8.5, 20.2, 15.5, 20.2, { stroke: INK, 'stroke-width': '2', 'stroke-linecap': 'round' })
  ],
  curio: [
    r(7.5, 5.5, 9, 10.5, 4.2, { fill: '#a78bfa', stroke: INK, 'stroke-width': '1.9' }),
    r(9.5, 3, 5, 2.5, 1, { fill: '#fbbf24', stroke: INK, 'stroke-width': '1.6' }),
    p('M7.5 14.5h9l-1 5.5H8.5l-1-5.5z', { fill: '#f59e0b', stroke: INK, 'stroke-width': '1.7', 'stroke-linejoin': 'round' }),
    c(10.6, 9.6, 1.1, { fill: '#fef08a' })
  ],
  runner: [
    c(15.2, 5.4, 2.1, { fill: '#fbbf24', stroke: INK, 'stroke-width': '1.8' }),
    p('M8.5 10.5l4-2.2 3.2 2.4-2.8 3.6 3.8 2.2 1.8 4', { ...STROKE_BASE, stroke: 'currentColor', 'stroke-width': '2.3' }),
    p('M12.9 14.3L8.8 17l-4.2-.8', { ...STROKE_BASE, stroke: 'currentColor', 'stroke-width': '2.3' }),
    p('M15.7 10.7l3.2 1', { ...STROKE_BASE, stroke: 'currentColor', 'stroke-width': '2.2' })
  ],
  mask: [
    p('M3.5 6.5c2.8-1.4 5.8-1.4 8.5 0 2.7-1.4 5.7-1.4 8.5 0v5.8c0 4.5-3.8 8.2-8.5 8.2s-8.5-3.7-8.5-8.2V6.5z', { fill: '#c084fc', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    p('M7.2 10.8c1-.9 2.6-.9 3.6 0', { stroke: INK, 'stroke-width': '2', 'stroke-linecap': 'round', fill: 'none' }),
    p('M13.2 10.8c1-.9 2.6-.9 3.6 0', { stroke: INK, 'stroke-width': '2', 'stroke-linecap': 'round', fill: 'none' }),
    p('M8.8 15c1.6 1.8 4.8 1.8 6.4 0', { stroke: '#fef08a', 'stroke-width': '2', 'stroke-linecap': 'round', fill: 'none' })
  ],
  quiet: [
    c(12, 12, 8.6, { fill: '#fde68a', stroke: INK, 'stroke-width': '1.9' }),
    c(9.2, 10, 1.15, { fill: INK }),
    c(14.8, 10, 1.15, { fill: INK }),
    ln(12, 11.4, 12, 18.2, { stroke: '#f97316', 'stroke-width': '2.8', 'stroke-linecap': 'round' }),
    ln(9.2, 14.8, 14.8, 14.8, { stroke: INK, 'stroke-width': '1.7', 'stroke-linecap': 'round' })
  ],
  info: [
    c(12, 12, 8.8, { fill: '#38bdf8', stroke: INK, 'stroke-width': '1.9' }),
    c(12, 7.6, 1.3, { fill: '#ffffff' }),
    ln(12, 11, 12, 16.8, { stroke: '#ffffff', 'stroke-width': '2.5', 'stroke-linecap': 'round' })
  ],
  palette: [
    p('M12 3.2c5.1 0 9 3.4 9 7.8 0 3-2.2 4.8-4.7 4.8h-1.8a1.4 1.4 0 0 0-1.1 2.3c.6.8.3 2.5-1.4 2.7C6.8 20.8 3 16.9 3 12c0-4.9 4-8.8 9-8.8z', { fill: '#fde68a', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    c(7.8, 11.4, 1.5, { fill: '#ef4444' }),
    c(10.6, 7.6, 1.5, { fill: '#0ea5e9' }),
    c(15, 7.9, 1.5, { fill: '#10b981' }),
    c(16.6, 11.8, 1.5, { fill: '#a855f7' })
  ],
  megaphone: [
    poly('4,10 15.8,5.2 15.8,18.8 4,14', { fill: '#fb7185', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    r(15.8, 4.4, 2.8, 15.2, 1.2, { fill: '#facc15', stroke: INK, 'stroke-width': '1.8' }),
    p('M6.8 14.8l1.6 4.8h3l-1.4-4.2', { fill: '#f59e0b', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    p('M20.4 9.5a4 4 0 0 1 0 5', { stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', fill: 'none' })
  ],

  // Team Mascot Emblems (Large-Group Scaling: 2 / 4 / 6 Balanced Teams)
  team_axolotl: [
    p('M6.2 9.4l-3.4-1.8M5.4 12.2H2.2M6.2 15l-3.4 1.6', { stroke: '#ec4899', 'stroke-width': '2.3', 'stroke-linecap': 'round', fill: 'none' }),
    p('M17.8 9.4l3.4-1.8M18.6 12.2h3.2M17.8 15l3.4 1.6', { stroke: '#ec4899', 'stroke-width': '2.3', 'stroke-linecap': 'round', fill: 'none' }),
    elps(12, 12.4, 6.9, 5.8, { fill: '#fbcfe8', stroke: INK, 'stroke-width': '1.9' }),
    elps(12, 9.8, 4.2, 2.1, { fill: '#fdf2f8', opacity: '0.65' }),
    c(9.3, 11.9, 1.15, { fill: INK }),
    c(14.7, 11.9, 1.15, { fill: INK }),
    c(8.8, 11.5, 0.4, { fill: '#ffffff' }),
    c(14.2, 11.5, 0.4, { fill: '#ffffff' }),
    c(7.4, 13.7, 1.0, { fill: '#f472b6', opacity: '0.8' }),
    c(16.6, 13.7, 1.0, { fill: '#f472b6', opacity: '0.8' }),
    p('M9.6 14.5c1.3 1.4 3.5 1.4 4.8 0', { fill: 'none', stroke: INK, 'stroke-width': '1.7', 'stroke-linecap': 'round' })
  ],
  team_capybara: [
    c(6.6, 7.2, 2.1, { fill: '#92400e', stroke: INK, 'stroke-width': '1.7' }),
    c(17.4, 7.2, 2.1, { fill: '#92400e', stroke: INK, 'stroke-width': '1.7' }),
    r(4.5, 7, 15, 11.8, 5.2, { fill: '#b45309', stroke: INK, 'stroke-width': '1.9' }),
    elps(12, 15.2, 4.6, 3.3, { fill: '#fde68a', stroke: INK, 'stroke-width': '1.6' }),
    p('M8.2 10.7h2.4M13.4 10.7h2.4', { stroke: INK, 'stroke-width': '1.8', 'stroke-linecap': 'round' }),
    ln(10.8, 14.4, 11.4, 15.1, { stroke: INK, 'stroke-width': '1.5', 'stroke-linecap': 'round' }),
    ln(13.2, 14.4, 12.6, 15.1, { stroke: INK, 'stroke-width': '1.5', 'stroke-linecap': 'round' }),
    p('M10.4 16.6c1 .7 2.2.7 3.2 0', { fill: 'none', stroke: INK, 'stroke-width': '1.5', 'stroke-linecap': 'round' }),
    c(12, 5.2, 2.3, { fill: '#f97316', stroke: INK, 'stroke-width': '1.6' }),
    p('M12 3.1l1.6-1.2', { stroke: '#16a34a', 'stroke-width': '1.8', 'stroke-linecap': 'round' })
  ],
  team_jaguar: [
    poly('5.2,10.5 6.4,4.2 10.4,7.6', { fill: '#f59e0b', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    poly('18.8,10.5 17.6,4.2 13.6,7.6', { fill: '#f59e0b', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    poly('5,11 7.6,7 16.4,7 19,11 17.5,17.8 12,20.5 6.5,17.8', { fill: '#fbbf24', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    elps(12, 16.2, 3.6, 2.6, { fill: '#fef3c7', stroke: INK, 'stroke-width': '1.5' }),
    c(9.2, 12.1, 1.35, { fill: '#10b981', stroke: INK, 'stroke-width': '1.2' }),
    c(14.8, 12.1, 1.35, { fill: '#10b981', stroke: INK, 'stroke-width': '1.2' }),
    poly('10.6,14.8 13.4,14.8 12,16.5', { fill: INK }),
    c(12, 9.2, 1.0, { fill: INK }),
    c(8.2, 9.4, 0.85, { fill: INK }),
    c(15.8, 9.4, 0.85, { fill: INK })
  ],
  team_quetzal: [
    p('M8.5 7.5c0-3.2 2.2-5 4.8-4.5-1.2 1.2-1.2 2.4-.2 3.2 1.2-1.6 3.2-1.6 4.4-.2-1.4.8-1.9 1.9-1.7 3.2', { fill: '#10b981', stroke: INK, 'stroke-width': '1.7', 'stroke-linejoin': 'round' }),
    p('M15.8 17.2c2.2 1.4 4.2 3.2 5.4 4.5-2.6-.2-5.2-.9-7-2.6', { fill: '#059669', stroke: INK, 'stroke-width': '1.6', 'stroke-linejoin': 'round' }),
    c(11.6, 11.4, 5.2, { fill: '#10b981', stroke: INK, 'stroke-width': '1.9' }),
    p('M7.8 14.2a4.6 4.6 0 0 0 7.6 0v3.2a4.6 4.6 0 0 1-7.6 0z', { fill: '#ef4444', stroke: INK, 'stroke-width': '1.7', 'stroke-linejoin': 'round' }),
    poly('7.2,10.5 3.3,12.1 7.2,13.6', { fill: '#facc15', stroke: INK, 'stroke-width': '1.7', 'stroke-linejoin': 'round' }),
    c(10, 10.6, 1.2, { fill: INK }),
    c(9.7, 10.3, 0.4, { fill: '#ffffff' })
  ],
  team_toucan: [
    p('M4.5 18.5c0-7.5 3-13.2 8.2-13.2 3.5 0 5.4 2.4 5.4 6.2v7H4.5z', { fill: '#1e293b', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' }),
    p('M10.8 11.2c2.5-1.1 5.6-1 8.8 1.2 1.2.8 1.7 2.2 1.4 3.4l-9.8-1.1z', { fill: '#facc15', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    p('M11.1 14.4l9.9 1.1c-.4 1-1.3 1.7-2.6 1.7l-7.6-.8z', { fill: '#f97316', stroke: INK, 'stroke-width': '1.7', 'stroke-linejoin': 'round' }),
    p('M18.4 11.8c1 .6 2 1.7 2.6 3.7l-2.6-.3z', { fill: '#0ea5e9', stroke: INK, 'stroke-width': '1.3', 'stroke-linejoin': 'round' }),
    c(10, 10.4, 2.3, { fill: '#38bdf8', stroke: INK, 'stroke-width': '1.5' }),
    c(10.3, 10.4, 1.0, { fill: INK }),
    p('M6.5 14.8a3.2 3.2 0 0 0 3.8 3.6H6.2z', { fill: '#fde68a' })
  ],
  team_ocelot: [
    poly('5.6,10 6.8,4.3 10.4,7.6', { fill: '#d97706', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    poly('18.4,10 17.2,4.3 13.6,7.6', { fill: '#d97706', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    elps(12, 13.2, 7.2, 6.2, { fill: '#fcd34d', stroke: INK, 'stroke-width': '1.9' }),
    elps(12, 15.6, 3.6, 2.4, { fill: '#fffbeb', stroke: INK, 'stroke-width': '1.4' }),
    ln(10, 8.6, 10.8, 10.6, { stroke: INK, 'stroke-width': '1.7', 'stroke-linecap': 'round' }),
    ln(14, 8.6, 13.2, 10.6, { stroke: INK, 'stroke-width': '1.7', 'stroke-linecap': 'round' }),
    p('M6.4 12.2l1.8.8M17.6 12.2l-1.8.8', { stroke: '#78350f', 'stroke-width': '1.9', 'stroke-linecap': 'round' }),
    c(9.2, 12.4, 1.25, { fill: '#0284c7', stroke: INK, 'stroke-width': '1.1' }),
    c(14.8, 12.4, 1.25, { fill: '#0284c7', stroke: INK, 'stroke-width': '1.1' }),
    poly('10.9,14.8 13.1,14.8 12,16.1', { fill: '#fb7185', stroke: INK, 'stroke-width': '1.2', 'stroke-linejoin': 'round' })
  ],

  // v6.0.0 UI & Gameplay Motif Icons
  column_pillar: [
    r(5, 3.2, 14, 2.8, 0.9, { fill: '#f8fafc', stroke: INK, 'stroke-width': '1.8' }),
    c(5.8, 6.6, 1.7, { fill: '#e2e8f0', stroke: INK, 'stroke-width': '1.6' }),
    c(18.2, 6.6, 1.7, { fill: '#e2e8f0', stroke: INK, 'stroke-width': '1.6' }),
    r(7.2, 6, 9.6, 12.2, 0.4, { fill: '#f1f5f9', stroke: INK, 'stroke-width': '1.8' }),
    ln(10, 6.4, 10, 17.8, { stroke: '#94a3b8', 'stroke-width': '1.5', 'stroke-linecap': 'round' }),
    ln(12, 6.4, 12, 17.8, { stroke: '#cbd5e1', 'stroke-width': '1.5', 'stroke-linecap': 'round' }),
    ln(14, 6.4, 14, 17.8, { stroke: '#94a3b8', 'stroke-width': '1.5', 'stroke-linecap': 'round' }),
    r(5.2, 18, 13.6, 2.2, 0.6, { fill: '#e2e8f0', stroke: INK, 'stroke-width': '1.8' }),
    r(3.6, 20.1, 16.8, 2.1, 0.6, { fill: '#cbd5e1', stroke: INK, 'stroke-width': '1.8' })
  ],
  laurel_wreath: [
    p('M9.4 18.8C5.4 16.6 4 11.4 6.4 6.4', { fill: 'none', stroke: '#15803d', 'stroke-width': '2', 'stroke-linecap': 'round' }),
    p('M14.6 18.8c4-2.2 5.4-7.4 3-12.4', { fill: 'none', stroke: '#15803d', 'stroke-width': '2', 'stroke-linecap': 'round' }),
    elps(5.8, 14.8, 2.2, 1.1, { fill: '#4ade80', stroke: INK, 'stroke-width': '1.3', transform: 'rotate(-36 5.8 14.8)' }),
    elps(5.0, 10.6, 2.2, 1.1, { fill: '#86efac', stroke: INK, 'stroke-width': '1.3', transform: 'rotate(-16 5.0 10.6)' }),
    elps(7.2, 6.8, 2.1, 1.1, { fill: '#4ade80', stroke: INK, 'stroke-width': '1.3', transform: 'rotate(24 7.2 6.8)' }),
    elps(18.2, 14.8, 2.2, 1.1, { fill: '#4ade80', stroke: INK, 'stroke-width': '1.3', transform: 'rotate(36 18.2 14.8)' }),
    elps(19.0, 10.6, 2.2, 1.1, { fill: '#86efac', stroke: INK, 'stroke-width': '1.3', transform: 'rotate(16 19.0 10.6)' }),
    elps(16.8, 6.8, 2.1, 1.1, { fill: '#4ade80', stroke: INK, 'stroke-width': '1.3', transform: 'rotate(-24 16.8 6.8)' }),
    r(9.2, 18.2, 5.6, 2.6, 1, { fill: '#facc15', stroke: INK, 'stroke-width': '1.6' })
  ],
  audience_crowd: [
    c(6.6, 9.8, 2.5, { fill: '#bae6fd', stroke: INK, 'stroke-width': '1.7' }),
    p('M2.5 18.5c0-2.6 1.8-4.4 4.1-4.4s4.1 1.8 4.1 4.4', { fill: '#38bdf8', stroke: INK, 'stroke-width': '1.7', 'stroke-linejoin': 'round' }),
    c(17.4, 9.8, 2.5, { fill: '#fbcfe8', stroke: INK, 'stroke-width': '1.7' }),
    p('M13.3 18.5c0-2.6 1.8-4.4 4.1-4.4s4.1 1.8 4.1 4.4', { fill: '#f472b6', stroke: INK, 'stroke-width': '1.7', 'stroke-linejoin': 'round' }),
    c(12, 7.6, 3.1, { fill: '#fde68a', stroke: INK, 'stroke-width': '1.9' }),
    p('M6.8 20c0-3.4 2.2-5.6 5.2-5.6s5.2 2.2 5.2 5.6z', { fill: '#f59e0b', stroke: INK, 'stroke-width': '1.9', 'stroke-linejoin': 'round' })
  ],
  teams_banner: [
    p('M4.5 3.5h7.5v17.2l-3.75-2.6-3.75 2.6z', { fill: '#38bdf8', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    p('M12 3.5h7.5v17.2l-3.75-2.6L12 20.7z', { fill: '#fb7185', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    ln(12, 3.5, 12, 20.7, { stroke: INK, 'stroke-width': '1.9' }),
    poly('12,7.2 13.3,10 16.4,10.3 14.1,12.3 14.8,15.2 12,13.6 9.2,15.2 9.9,12.3 7.6,10.3 10.7,10', { fill: '#facc15', stroke: INK, 'stroke-width': '1.4', 'stroke-linejoin': 'round' })
  ],
  spotlight_beam: [
    poly('10.2,8.4 13.8,8.4 20.8,21.2 3.2,21.2', { fill: '#fef08a', opacity: '0.88', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    elps(12, 21, 8.8, 1.5, { fill: '#facc15', stroke: INK, 'stroke-width': '1.4' }),
    r(8.4, 3.4, 7.2, 5.2, 1.8, { fill: '#334155', stroke: INK, 'stroke-width': '1.9' }),
    ln(12, 1.8, 12, 3.4, { stroke: INK, 'stroke-width': '2.2', 'stroke-linecap': 'round' })
  ],
  curtain_stage: [
    r(3, 3.5, 18, 17, 1.2, { fill: '#fef3c7', stroke: INK, 'stroke-width': '1.8' }),
    p('M3 3.5h7.2c-.3 5.5-2.6 10.4-7.2 12.6V3.5z', { fill: '#be123c', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    p('M21 3.5h-7.2c.3 5.5 2.6 10.4 7.2 12.6V3.5z', { fill: '#be123c', stroke: INK, 'stroke-width': '1.8', 'stroke-linejoin': 'round' }),
    p('M3 16.1l3.6 4.4H3zM21 16.1l-3.6 4.4H21z', { fill: '#9f1239', stroke: INK, 'stroke-width': '1.5', 'stroke-linejoin': 'round' }),
    r(2.4, 2.8, 19.2, 2.8, 1, { fill: '#facc15', stroke: INK, 'stroke-width': '1.7' })
  ],
  chart_curve: [
    r(3, 3.5, 18, 17, 2, { fill: '#f8fafc', stroke: INK, 'stroke-width': '1.8' }),
    p('M5.5 17.5V6.5M5.5 17.5h13', { fill: 'none', stroke: '#64748b', 'stroke-width': '1.6', 'stroke-linecap': 'round' }),
    p('M6.5 15.8c2-1 3.2-7.8 5.8-7.4 2.2.3 2.8 5.4 5.5 3.6', { fill: 'none', stroke: '#0ea5e9', 'stroke-width': '2.4', 'stroke-linecap': 'round' }),
    c(12.3, 8.4, 2.1, { fill: '#facc15', stroke: INK, 'stroke-width': '1.5' }),
    c(17.8, 12.0, 1.5, { fill: '#f43f5e', stroke: INK, 'stroke-width': '1.3' })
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
          'font-family': 'sans-serif',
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
