/* Party Pack Bend — 2-Layer Fill + Contour Drawing Studio (Champ'd Up style) */
import { asArr, el } from './dom.js';
import { iconSvg } from './icons.js';

export const MAX_DRAWING_BYTES = 9800;
export const DRAW_LOGICAL_SIZE = 320;
export const ERASER_COLOR_IDX = 99;
export const INK_COLORS = [
  '#181330',
  '#ff3e6c',
  '#00a896',
  '#f59e0b',
  '#5c4dff',
  '#16a34a',
  '#22d3ee',
  '#fb923c',
  '#f472b6',
  '#ffffff'
];

const FALLBACK_FILL_WIDTHS = [16, 26, 40];
const FALLBACK_CONTOUR_WIDTHS = [3, 7, 13];
const SHARED_ENCODER = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

function resolveBendUI(getBendUI) {
  if (typeof getBendUI === 'function') {
    try { return getBendUI() || null; } catch { return null; }
  }
  return null;
}

function getBrushWidth(isContour, widthIdx, getBendUI) {
  const idx = Math.max(0, Math.min(2, widthIdx | 0));
  const bend = resolveBendUI(getBendUI);
  if (bend && typeof bend.canvas_brush_width === 'function') {
    try {
      const w = Number(bend.canvas_brush_width(Boolean(isContour), idx));
      if (Number.isFinite(w) && w > 0) return w;
    } catch {}
  }
  return isContour ? FALLBACK_CONTOUR_WIDTHS[idx] : FALLBACK_FILL_WIDTHS[idx];
}

function checkBendWithinLimit(jsonStr, getBendUI) {
  const bend = resolveBendUI(getBendUI);
  if (bend && typeof bend.canvas_v2_within_limit === 'function') {
    try { return Boolean(bend.canvas_v2_within_limit(jsonStr)); } catch {}
  }
  return true;
}

function utf8ByteLen(str) {
  if (SHARED_ENCODER) return SHARED_ENCODER.encode(str).length;
  return str.length;
}

export function parseDrawingJson(jsonStr) {
  if (!jsonStr || typeof jsonStr !== 'string') return null;
  try {
    const obj = JSON.parse(jsonStr);
    if (!obj || typeof obj !== 'object') return null;
    const bg = Array.isArray(obj.bg) ? obj.bg : [];
    const s = Array.isArray(obj.s) ? obj.s : [];
    if (!Array.isArray(obj.bg) && !Array.isArray(obj.s)) return null;
    const w = Number(obj.w) > 0 ? Number(obj.w) : DRAW_LOGICAL_SIZE;
    const h = Number(obj.h) > 0 ? Number(obj.h) : DRAW_LOGICAL_SIZE;
    return { w, h, bg, s };
  } catch {
    return null;
  }
}

function paintLayer(ctx, strokes, isContour, sx, sy, sw, getBendUI, transparent = false) {
  if (!Array.isArray(strokes) || !strokes.length) return;
  for (let k = 0; k < strokes.length; k++) {
    const stroke = strokes[k];
    if (!Array.isArray(stroke) || stroke.length < 4) continue;
    const rawIdx = stroke[0] | 0;
    const isEraser = rawIdx === ERASER_COLOR_IDX || rawIdx === -1;
    const colorIdx = isEraser ? 0 : Math.max(0, Math.min(INK_COLORS.length - 1, rawIdx));
    const widthIdx = Math.max(0, Math.min(2, stroke[1] | 0));
    const color = isEraser ? '#ffffff' : INK_COLORS[colorIdx];
    const lw = getBrushWidth(isContour, widthIdx, getBendUI) * sw * (isEraser ? 1.35 : 1);
    ctx.save();
    if (isEraser && transparent) ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    if (stroke.length === 4) {
      ctx.beginPath();
      ctx.arc(stroke[2] * sx, stroke[3] * sy, lw * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(stroke[2] * sx, stroke[3] * sy);
      for (let i = 4; i + 1 < stroke.length; i += 2) {
        ctx.lineTo(stroke[i] * sx, stroke[i + 1] * sy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function paintDrawing(canvas, parsed, getBendUI, opts = {}) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const transparent = Boolean(opts && opts.transparent);
  const flipX = Boolean(opts && opts.flipX);
  if (transparent) {
    ctx.clearRect(0, 0, w, h);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }
  if (!parsed) return;
  const bg = asArr(parsed.bg);
  const fg = asArr(parsed.s);
  if (!bg.length && !fg.length) return;
  const pw = Number(parsed.w) > 0 ? Number(parsed.w) : DRAW_LOGICAL_SIZE;
  const ph = Number(parsed.h) > 0 ? Number(parsed.h) : DRAW_LOGICAL_SIZE;
  const s = Math.min(w / pw, h / ph);
  const ox = (w - pw * s) * 0.5;
  const oy = (h - ph * s) * 0.5;
  ctx.save();
  if (flipX) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.translate(ox, oy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Always paint Fill (bg under-layer) first, then Contour (s top-layer)
  paintLayer(ctx, bg, false, s, s, s, getBendUI, transparent);
  paintLayer(ctx, fg, true, s, s, s, getBendUI, transparent);
  ctx.restore();
}

export function renderDrawingCanvas(drawingJson, label, t, getBendUI, opts = {}) {
  const parsed = parseDrawingJson(drawingJson);
  const translate = typeof t === 'function' ? t : (k) => k;
  const transparent = Boolean(opts && opts.transparent);
  const frame = el('div', { class: `draw-view-frame${transparent ? ' is-transparent' : ''}` });
  const hasAny = parsed && (parsed.s.length > 0 || parsed.bg.length > 0);
  if (!hasAny) {
    frame.appendChild(el('div', { class: 'draw-view-empty', text: translate('blankSketch') || 'Blank sketch' }));
    return frame;
  }
  const c = el('canvas', {
    class: `draw-view${transparent ? ' is-transparent' : ''}`,
    width: 640,
    height: 640,
    role: 'img',
    'aria-label': label || 'Player drawing'
  });
  paintDrawing(c, parsed, getBendUI, opts);
  frame.appendChild(c);
  return frame;
}

export function createDrawingWidget({ draftKey, draftsMap, t, getBendUI, onSfx, transparent = false, fullscreen = false } = {}) {
  const translate = typeof t === 'function' ? t : (k, vars) => {
    if (k === 'canvasBudget' && vars) return `${vars.used} / ${vars.max} KB`;
    return k;
  };
  const playSfx = (name) => {
    if (typeof onSfx === 'function') {
      try { onSfx(name); } catch {}
    }
  };
  const shortWord = (str) => {
    const parts = String(str || '').trim().split(/\s+/);
    return parts.length > 1 ? parts[parts.length - 1] : parts[0];
  };
  const buildIconBtnChildren = (iconName, labelText, iconSize = 16, hideLabelInFs = false) => [
    iconSvg(iconName, { size: iconSize, className: 'draw-btn-ico' }),
    hideLabelInFs
      ? el('span', { class: 'draw-btn-label draw-btn-label-fs', text: labelText })
      : el('span', { class: 'draw-btn-label', text: labelText })
  ];

  const store = draftsMap && typeof draftsMap === 'object' ? draftsMap : null;
  const existing = store && draftKey ? store[draftKey] : null;
  const bgStrokes = existing && Array.isArray(existing.bgStrokes)
    ? existing.bgStrokes.map((st) => st.slice())
    : [];
  const fgStrokes = existing && Array.isArray(existing.fgStrokes)
    ? existing.fgStrokes.map((st) => st.slice())
    : (existing && Array.isArray(existing.strokes) ? existing.strokes.map((st) => st.slice()) : []);
  const history = existing && Array.isArray(existing.history)
    ? existing.history.filter((h) => h === 'bg' || h === 's')
    : [
      ...bgStrokes.map(() => 'bg'),
      ...fgStrokes.map(() => 's')
    ];

  const nowMs = () => (typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now());

  const initialLogicalH = (() => {
    if (existing && Number.isFinite(existing.logicalH) && existing.logicalH >= DRAW_LOGICAL_SIZE) {
      return Math.min(720, Math.round(existing.logicalH));
    }
    if (fullscreen && typeof window !== 'undefined' && window.innerWidth > 0 && window.innerHeight > 0) {
      return Math.max(DRAW_LOGICAL_SIZE, Math.min(720, Math.round(DRAW_LOGICAL_SIZE * (window.innerHeight / window.innerWidth))));
    }
    return DRAW_LOGICAL_SIZE;
  })();

  const logicalW = DRAW_LOGICAL_SIZE;
  let logicalH = initialLogicalH;

  let activeLayer = existing && (existing.activeLayer === 'bg' || existing.activeLayer === 's')
    ? existing.activeLayer
    : 's';
  let colorIdx = existing && Number.isFinite(existing.colorIdx)
    ? Math.max(0, Math.min(INK_COLORS.length - 1, existing.colorIdx | 0))
    : 0;
  let widthIdx = existing && Number.isFinite(existing.widthIdx)
    ? Math.max(0, Math.min(2, existing.widthIdx | 0))
    : 1;
  let eraserMode = false;
  let activeStroke = null;
  let lastX = 0;
  let lastY = 0;
  let lastSfxX = 0;
  let lastSfxY = 0;
  let lastSfxAt = 0;
  let inkFull = false;

  const serialize = () => {
    const payload = { w: logicalW, h: logicalH, s: fgStrokes };
    if (bgStrokes.length > 0) payload.bg = bgStrokes;
    return JSON.stringify(payload);
  };

  const paintPreview = (targetCanvas) => {
    if (!targetCanvas) return;
    paintDrawing(
      targetCanvas,
      { w: logicalW, h: logicalH, bg: bgStrokes, s: fgStrokes },
      getBendUI,
      { transparent: true }
    );
  };

  const isEmpty = () => bgStrokes.length === 0 && fgStrokes.length === 0;

  const saveDraft = () => {
    if (store && draftKey) {
      store[draftKey] = { bgStrokes, fgStrokes, history, activeLayer, colorIdx, widthIdx, logicalW, logicalH };
    }
  };

  const canvas = el('canvas', {
    class: 'draw-canvas',
    width: logicalW * 2,
    height: logicalH * 2,
    'aria-label': translate('ddDrawTitle')
  });

  const budgetFill = el('span', { class: 'draw-budget-fill' });
  const budgetBar = el('div', { class: `draw-budget-bar${fullscreen ? ' is-slim' : ''}`, 'aria-hidden': 'true' }, budgetFill);
  const budgetText = el('span', { class: 'small-note draw-budget-text', text: '' });
  const hintMsg = transparent
    ? `${translate('canvasLayerHint')} ${translate('canvasTransparentHint')}`
    : translate('canvasLayerHint');
  const layerHint = el('div', { class: 'draw-layer-hint small-note', text: hintMsg });

  const canvasWrap = el('div', {
    class: `draw-canvas-wrap is-layer-s${transparent ? ' is-transparent-studio' : ''}${fullscreen ? ' is-fullscreen' : ''}`
  }, canvas);

  const previewDotFor = (isContour, idx) => {
    const logical = getBrushWidth(isContour, idx, getBendUI);
    return isContour
      ? Math.max(6, Math.min(18, Math.round(logical * 1.15 + 3)))
      : Math.max(12, Math.min(26, Math.round(logical * 0.45 + 6)));
  };

  const widthDots = [0, 1, 2].map(() => el('span', { class: 'width-dot' }));

  const colorsDot = el('span', { class: 'draw-colors-dot', 'aria-hidden': 'true' });

  const updateWidthDots = () => {
    const isContour = activeLayer === 's';
    for (let i = 0; i < 3; i++) {
      const sz = previewDotFor(isContour, i);
      widthDots[i].style.inlineSize = `${sz}px`;
      widthDots[i].style.blockSize = `${sz}px`;
      widthDots[i].style.backgroundColor = eraserMode ? '#cbd5e1' : INK_COLORS[colorIdx];
      widthDots[i].style.border = eraserMode ? '1.5px dashed #334155' : '0';
      widthDots[i].style.boxShadow = !eraserMode && colorIdx === INK_COLORS.length - 1 ? '0 0 0 1.5px rgba(24, 19, 48, 0.4)' : 'none';
    }
    colorsDot.style.backgroundColor = INK_COLORS[colorIdx];
    colorsDot.style.border = '0';
    colorsDot.style.boxShadow = colorIdx === INK_COLORS.length - 1 ? '0 0 0 1.5px rgba(24, 19, 48, 0.4)' : '0 0 0 1px rgba(255, 255, 255, 0.45)';
  };

  const updateLayerUi = () => {
    fillBtn.setAttribute('aria-pressed', activeLayer === 'bg' ? 'true' : 'false');
    contourBtn.setAttribute('aria-pressed', activeLayer === 's' ? 'true' : 'false');
    fillBtn.classList.toggle('is-active', activeLayer === 'bg');
    contourBtn.classList.toggle('is-active', activeLayer === 's');
    canvasWrap.classList.toggle('is-layer-bg', activeLayer === 'bg');
    canvasWrap.classList.toggle('is-layer-s', activeLayer === 's');
    canvasWrap.dataset.activeLayer = activeLayer;
    updateWidthDots();
  };

  const refresh = () => {
    paintDrawing(canvas, { w: logicalW, h: logicalH, bg: bgStrokes, s: fgStrokes }, getBendUI, { transparent });
    const json = serialize();
    const bytes = utf8ByteLen(json);
    const withinBend = checkBendWithinLimit(json, getBendUI);
    inkFull = bytes >= MAX_DRAWING_BYTES || !withinBend;
    const usedKb = (bytes / 1024).toFixed(1);
    const maxKb = (MAX_DRAWING_BYTES / 1024).toFixed(1);
    const pct = Math.min(100, Math.round((bytes / MAX_DRAWING_BYTES) * 100));
    budgetFill.style.inlineSize = `${pct}%`;
    budgetFill.dataset.warn = pct >= 85 ? '1' : '0';
    budgetText.textContent = inkFull
      ? translate('inkFull')
      : translate('canvasBudget', { used: usedKb, max: maxKb });
    budgetText.className = inkFull ? 'field-error draw-budget-text' : 'small-note draw-budget-text';
    if (fullscreen) {
      budgetText.hidden = !inkFull && pct < 70;
      budgetBar.hidden = !inkFull && pct < 70;
    }
    flipBtn.disabled = isEmpty();
    undoBtn.disabled = history.length === 0;
    clearLayerBtn.disabled = (activeLayer === 'bg' ? bgStrokes.length : fgStrokes.length) === 0;
    clearAllBtn.disabled = isEmpty();
    saveDraft();
  };

  const computeFullscreenLogicalH = () => {
    const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
    let rw = rect && rect.width > 16 ? rect.width : 0;
    let rh = rect && rect.height > 16 ? rect.height : 0;
    if (!rw || !rh) {
      rw = typeof window !== 'undefined' && window.innerWidth > 0 ? window.innerWidth : 360;
      rh = typeof window !== 'undefined' && window.innerHeight > 0 ? window.innerHeight : 640;
    }
    return Math.max(DRAW_LOGICAL_SIZE, Math.min(720, Math.round(logicalW * (rh / rw))));
  };

  const syncFullscreenSize = () => {
    if (!fullscreen) return;
    const measuredH = computeFullscreenLogicalH();
    let nextH = measuredH;
    // Never clip existing strokes if viewport shrinks (e.g. keyboard or rotation)
    if (nextH < logicalH && !isEmpty()) {
      let maxY = 0;
      for (let l = 0; l < 2; l++) {
        const arr = l === 0 ? bgStrokes : fgStrokes;
        for (let k = 0; k < arr.length; k++) {
          const st = arr[k];
          for (let i = 3; i < st.length; i += 2) {
            if (st[i] > maxY) maxY = st[i];
          }
        }
      }
      if (maxY > nextH) {
        nextH = Math.max(nextH, Math.min(720, Math.ceil(maxY + 4)));
      }
    }
    const targetW = logicalW * 2;
    const targetH = nextH * 2;
    const changed = Math.abs(nextH - logicalH) >= 2 || canvas.width !== targetW || canvas.height !== targetH;
    if (!changed) return;
    logicalH = nextH;
    canvas.width = targetW;
    canvas.height = targetH;
    refresh();
  };

  const switchLayer = (layer) => {
    if (layer !== 'bg' && layer !== 's') return;
    if (activeLayer === layer) return;
    activeLayer = layer;
    updateLayerUi();
    refresh();
    playSfx('layer_flip');
  };

  const fillBtn = el('button', {
    type: 'button',
    class: `btn btn-chip draw-layer-btn is-fill${fullscreen ? ' is-fs-btn' : ''}`,
    dataset: { layer: 'bg' },
    'aria-pressed': activeLayer === 'bg' ? 'true' : 'false',
    'aria-label': translate('canvasLayerFill'),
    onClick: () => switchLayer('bg')
  }, buildIconBtnChildren('brush_fill', translate('canvasLayerFill'), fullscreen ? 16 : 16));

  const contourBtn = el('button', {
    type: 'button',
    class: `btn btn-chip draw-layer-btn is-contour${fullscreen ? ' is-fs-btn' : ''}`,
    dataset: { layer: 's' },
    'aria-pressed': activeLayer === 's' ? 'true' : 'false',
    'aria-label': translate('canvasLayerContour'),
    onClick: () => switchLayer('s')
  }, buildIconBtnChildren('pen_contour', translate('canvasLayerContour'), fullscreen ? 16 : 16));

  const layerRow = el('div', {
    class: 'draw-layer-row',
    role: 'group',
    'aria-label': translate('canvasLayerHint')
  }, fillBtn, contourBtn);

  const getLogicalPt = (ev) => {
    const rect = canvas.getBoundingClientRect();
    const rw = rect.width || 1;
    const rh = rect.height || 1;
    const x = Math.round(Math.max(0, Math.min(logicalW, ((ev.clientX - rect.left) / rw) * logicalW)));
    const y = Math.round(Math.max(0, Math.min(logicalH, ((ev.clientY - rect.top) / rh) * logicalH)));
    return [x, y];
  };

  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    ev.preventDefault();
    const curJson = serialize();
    if (utf8ByteLen(curJson) >= MAX_DRAWING_BYTES - 18 || !checkBendWithinLimit(curJson, getBendUI)) {
      inkFull = true;
      refresh();
      return;
    }
    try { canvas.setPointerCapture(ev.pointerId); } catch {}
    const [x, y] = getLogicalPt(ev);
    activeStroke = [eraserMode ? ERASER_COLOR_IDX : colorIdx, widthIdx, x, y];
    const targetArr = activeLayer === 'bg' ? bgStrokes : fgStrokes;
    targetArr.push(activeStroke);
    history.push(activeLayer);
    lastX = x;
    lastY = y;
    lastSfxX = x;
    lastSfxY = y;
    lastSfxAt = nowMs();
    playSfx('draw_stroke');
    refresh();
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (!activeStroke) return;
    ev.preventDefault();
    const [x, y] = getLogicalPt(ev);
    const dx = x - lastX;
    const dy = y - lastY;
    if (dx * dx + dy * dy < 16) return; // >= 4px distance thinning
    const curJson = serialize();
    if (utf8ByteLen(curJson) + 10 >= MAX_DRAWING_BYTES || !checkBendWithinLimit(curJson, getBendUI)) {
      activeStroke = null;
      inkFull = true;
      refresh();
      return;
    }
    activeStroke.push(x, y);
    lastX = x;
    lastY = y;
    const sdx = x - lastSfxX;
    const sdy = y - lastSfxY;
    const tNow = nowMs();
    if (sdx * sdx + sdy * sdy >= 36 && tNow - lastSfxAt >= 135) {
      lastSfxX = x;
      lastSfxY = y;
      lastSfxAt = tNow;
      playSfx('draw_stroke');
    }
    paintDrawing(canvas, { w: logicalW, h: logicalH, bg: bgStrokes, s: fgStrokes }, getBendUI, { transparent });
  });

  const endStroke = () => {
    if (!activeStroke) return;
    activeStroke = null;
    refresh();
  };
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);

  const eraserBtn = el('button', {
    type: 'button',
    class: `btn btn-secondary btn-chip draw-eraser-btn${fullscreen ? ' is-fs-btn' : ''}`,
    'aria-label': translate('canvasEraser') || 'Eraser',
    'aria-pressed': 'false',
    onClick: () => {
      eraserMode = !eraserMode;
      eraserBtn.setAttribute('aria-pressed', eraserMode ? 'true' : 'false');
      eraserBtn.classList.toggle('is-active', eraserMode);
      swatchBtns.forEach((sb, bi) => sb.setAttribute('aria-pressed', !eraserMode && bi === colorIdx ? 'true' : 'false'));
      updateWidthDots();
      playSfx('brush_pop');
    }
  }, buildIconBtnChildren('eraser', translate('canvasEraser') || 'Erase', 15, fullscreen));

  const swatchBtns = INK_COLORS.map((hex, i) => {
    const isWhite = hex.toLowerCase() === '#ffffff';
    return el('button', {
      type: 'button',
      class: `swatch-btn${isWhite ? ' is-white' : ''}`,
      'aria-label': translate('colorLabel', { i: i + 1 }),
      'aria-pressed': i === colorIdx ? 'true' : 'false',
      style: {
        backgroundColor: hex,
        boxShadow: isWhite ? 'inset 0 0 0 1px rgba(71, 85, 105, 0.5)' : undefined
      },
      onClick: () => {
        colorIdx = i;
        eraserMode = false;
        eraserBtn.setAttribute('aria-pressed', 'false');
        eraserBtn.classList.remove('is-active');
        swatchBtns.forEach((sb, bi) => sb.setAttribute('aria-pressed', bi === colorIdx ? 'true' : 'false'));
        updateWidthDots();
        saveDraft();
        playSfx('brush_pop');
      }
    });
  });

  const widthBtns = [0, 1, 2].map((i) => el('button', {
    type: 'button',
    class: 'width-btn',
    'aria-label': translate('widthLabel', { i: i + 1 }),
    'aria-pressed': i === widthIdx ? 'true' : 'false',
    onClick: () => {
      widthIdx = i;
      widthBtns.forEach((wb, bi) => wb.setAttribute('aria-pressed', bi === widthIdx ? 'true' : 'false'));
      saveDraft();
      playSfx('brush_pop');
    }
  }, widthDots[i]));

  const mirrorLayer = (arr) => {
    for (let k = 0; k < arr.length; k++) {
      const st = arr[k];
      for (let i = 2; i < st.length; i += 2) {
        st[i] = Math.round(Math.max(0, Math.min(logicalW, logicalW - st[i])));
      }
    }
  };

  const flipBtn = el('button', {
    type: 'button',
    class: `btn btn-secondary btn-chip draw-flip-btn${fullscreen ? ' is-fs-btn' : ''}`,
    'aria-label': translate('canvasFlip'),
    onClick: () => {
      if (isEmpty()) return;
      mirrorLayer(bgStrokes);
      mirrorLayer(fgStrokes);
      refresh();
      playSfx('layer_flip');
    }
  }, buildIconBtnChildren('flip', translate('canvasFlip'), 16, fullscreen));

  const undoBtn = el('button', {
    type: 'button',
    class: `btn btn-secondary btn-chip draw-undo-btn${fullscreen ? ' is-fs-btn' : ''}`,
    'aria-label': translate('canvasUndo'),
    onClick: () => {
      if (!history.length) return;
      const layer = history.pop();
      if (layer === 'bg' && bgStrokes.length) bgStrokes.pop();
      else if (layer === 's' && fgStrokes.length) fgStrokes.pop();
      else if (fgStrokes.length) fgStrokes.pop();
      else if (bgStrokes.length) bgStrokes.pop();
      refresh();
      playSfx('undo_blip');
    }
  }, buildIconBtnChildren('undo', translate('canvasUndo'), 16, fullscreen));

  const clearLayerLabel = fullscreen ? shortWord(translate('canvasClearLayer')) : translate('canvasClearLayer');
  const clearLayerBtn = el('button', {
    type: 'button',
    class: `btn btn-ghost btn-chip draw-clear-layer-btn${fullscreen ? ' is-fs-btn is-destructive' : ''}`,
    'aria-label': translate('canvasClearLayer'),
    onClick: () => {
      const targetLayer = activeLayer;
      if (targetLayer === 'bg') bgStrokes.length = 0;
      else fgStrokes.length = 0;
      for (let i = history.length - 1; i >= 0; i--) {
        if (history[i] === targetLayer) history.splice(i, 1);
      }
      refresh();
      playSfx('undo_blip');
    }
  }, buildIconBtnChildren('layers', clearLayerLabel, 15, fullscreen));

  const clearAllLabel = fullscreen ? shortWord(translate('canvasClearAll')) : translate('canvasClearAll');
  const clearAllBtn = el('button', {
    type: 'button',
    class: `btn btn-ghost btn-chip draw-clear-all-btn${fullscreen ? ' is-fs-btn is-destructive' : ''}`,
    'aria-label': translate('canvasClearAll'),
    onClick: () => {
      bgStrokes.length = 0;
      fgStrokes.length = 0;
      history.length = 0;
      refresh();
      playSfx('undo_blip');
    }
  }, buildIconBtnChildren('trash', clearAllLabel, 15, fullscreen));

  const swatchRow = el('div', { class: 'swatch-row', role: 'group', 'aria-label': translate('canvasColors') }, swatchBtns);
  const paletteRow = el('div', { class: 'draw-palette-row' }, swatchRow);
  const colorsBtn = el('button', {
    type: 'button',
    class: `btn btn-secondary btn-chip draw-colors-btn${fullscreen ? ' is-fs-btn' : ''}`,
    'aria-label': translate('canvasColors'),
    'aria-expanded': 'true',
    onClick: () => {
      const isHidden = paletteRow.hidden;
      paletteRow.hidden = !isHidden;
      swatchRow.classList.toggle('is-palette-collapsed', !isHidden);
      colorsBtn.setAttribute('aria-expanded', isHidden ? 'true' : 'false');
      playSfx('ui_tap');
    }
  }, colorsDot, iconSvg('palette', { size: 15, className: 'draw-btn-ico' }));

  const widthRow = el('div', { class: 'width-row', role: 'group', 'aria-label': translate('canvasBrushSize') },
    widthBtns,
    fullscreen ? null : eraserBtn,
    fullscreen ? null : flipBtn,
    fullscreen ? null : undoBtn,
    fullscreen ? null : clearLayerBtn,
    fullscreen ? null : clearAllBtn
  );

  const widget = fullscreen
    ? el('div', { class: 'draw-widget draw-studio-v2 is-fullscreen' },
      canvasWrap,
      budgetBar,
      budgetText
    )
    : el('div', { class: 'draw-widget draw-studio-v2' },
      layerRow,
      layerHint,
      canvasWrap,
      el('div', { class: 'draw-toolbar' },
        swatchRow,
        widthRow,
        el('div', { class: 'draw-budget-wrap' }, budgetBar, budgetText)
      )
    );

  if (fullscreen) {
    let ro = null;
    const onWinResize = () => {
      if (canvas.isConnected === false && ro) {
        ro.disconnect();
        ro = null;
        if (typeof window !== 'undefined') window.removeEventListener('resize', onWinResize);
        return;
      }
      syncFullscreenSize();
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        syncFullscreenSize();
        if (typeof ResizeObserver !== 'undefined') {
          try {
            ro = new ResizeObserver(() => {
              if (canvas.isConnected === false) {
                ro.disconnect();
                ro = null;
                return;
              }
              syncFullscreenSize();
            });
            ro.observe(canvas);
          } catch {}
        }
      });
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', onWinResize);
    }
  }

  updateLayerUi();
  refresh();

  return {
    root: widget,
    canvasWrap,
    canvas,
    controls: {
      layerRow,
      fillBtn,
      contourBtn,
      eraserBtn,
      swatchRow,
      paletteRow,
      colorsBtn,
      widthBtns,
      flipBtn,
      undoBtn,
      clearLayerBtn,
      clearAllBtn,
      budgetBar,
      budgetFill,
      budgetText,
      widthRow
    },
    getValue: () => serialize(),
    getLogicalSize: () => ({ w: logicalW, h: logicalH }),
    isEmpty,
    isFull: () => inkFull,
    clear: () => {
      bgStrokes.length = 0;
      fgStrokes.length = 0;
      history.length = 0;
      refresh();
    },
    paintPreview
  };
}
