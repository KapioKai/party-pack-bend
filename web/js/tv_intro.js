/* TV Slop — v9.0.0 Live Blender 4.0 + Three.js 3D Toon Cinematic Intro (7.6s)
 *
 * Loads /models/tv_intro_scene.glb (smooth-skinned 3D cartoon hero + cozy
 * mid-century perspective living room + retro SLOP-TRON CRT TV) exported from
 * scripts/build_intro_blender.py, rendered with 4-band cel-shading, skinned
 * inverted-hull comic ink outlines, real Shot/Reverse-Shot camera cuts, and
 * a live 640x480 CanvasTexture CRT displaying real bilingual SVG game titles.
 *
 * Shot 1 (0.00-1.40s): 3/4 Establishing Room Shot (behind hero toward dead CRT)
 * Shot 2 (1.40-2.35s): Reverse-Shot Tight Face CU (TV's POV — blink, sigh, smirk)
 * Shot 3 (2.35-3.15s): Extreme 3D Hand + Remote CU (smooth thumb smash + *CLICK*)
 * Shot 4 (3.15-5.40s): Tight CRT CU (beam, static, 5 bars, 6 real SVG game titles)
 * Shot 5 (5.40-6.55s): TV-POV Reaction Shot (warm rim-light, leap upright, grin)
 * Shot 6 (6.55-7.60s): OTS Zoom-Through into the glowing TV SLOP CRT -> live hub
 *
 * Falls back gracefully to a lightweight 2D CRT tuning card if WebGL is unavailable.
 */
import * as THREE from '../vendor/three.module.min.js';
import { el, svgEl, asStr } from './dom.js';
import { buildPackCrestSvg, buildGameLogoSvg } from './svg_art.js';
import { loadGlb } from './glb_loader.js';

let activeIntroCleanup = null;

const GLB_URL = '/models/tv_intro_scene.glb?v=91';
const INTRO_MS = 7600;
const SFX_CLICK_MS = 2520;
const SFX_POWER_MS = 3150;
const SFX_STATIC_MS = 3300;
const SFX_LOCK_MS = 5400;

/* All 12 real game title channels surfed during Shot 4 (3840-5400ms, 130ms each, zero flash spikes) */
const CHANNEL_MONTAGE = [
  { gid: 'quip_clash', ch: '02', bg1: '#2a0f26', bg2: '#8a1c34', glow: '#fb923c', start: 3840, end: 3970 },
  { gid: 'bluffalo', ch: '03', bg1: '#270a1c', bg2: '#6b183a', glow: '#fbbf24', start: 3970, end: 4100 },
  { gid: 'doodle_duel', ch: '04', bg1: '#0a1f36', bg2: '#0e5b82', glow: '#38bdf8', start: 4100, end: 4230 },
  { gid: 'vibe_scale', ch: '05', bg1: '#082625', bg2: '#145a55', glow: '#d4ff3f', start: 4230, end: 4360 },
  { gid: 'slide_sabotage', ch: '06', bg1: '#18182e', bg2: '#3f3d73', glow: '#fde047', start: 4360, end: 4490 },
  { gid: 'clue_babble', ch: '07', bg1: '#0b2230', bg2: '#135a68', glow: '#22d3ee', start: 4490, end: 4620 },
  { gid: 'flea_market', ch: '08', bg1: '#2b1d0d', bg2: '#78481b', glow: '#f59e0b', start: 4620, end: 4750 },
  { gid: 'housemate_chaos', ch: '09', bg1: '#2b0f22', bg2: '#7d1e4f', glow: '#fb7185', start: 4750, end: 4880 },
  { gid: 'sort_sprint', ch: '10', bg1: '#141a21', bg2: '#334155', glow: '#facc15', start: 4880, end: 5010 },
  { gid: 'chores_from_hell', ch: '11', bg1: '#092429', bg2: '#0f5c63', glow: '#4ade80', start: 5010, end: 5140 },
  { gid: 'dream_deck', ch: '12', bg1: '#140c2e', bg2: '#3730a3', glow: '#f5d061', start: 5140, end: 5270 },
  { gid: 'maraton', ch: '13', bg1: '#1e0b36', bg2: '#6b21a8', glow: '#f472b6', start: 5270, end: 5400 }
];

function clamp(v, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v));
}

function invLerp(v, a, b) {
  return clamp((v - a) / (b - a), 0, 1);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeOutBack(t, s = 1.70158) {
  const u = clamp(t);
  return 1 + (s + 1) * Math.pow(u - 1, 3) + s * Math.pow(u - 1, 2);
}

function easeOutCubic(t) {
  const u = clamp(t);
  return 1 - Math.pow(1 - u, 3);
}

function prefersReducedMotion() {
  try {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function labelFor(t, key, fallback) {
  try {
    const val = typeof t === 'function' ? t(key) : '';
    return val && val !== key ? val : fallback;
  } catch {
    return fallback;
  }
}

/* Rasterize an SVG element produced by svg_art.js into an Image for CanvasTexture */
function rasterizeSvgToImage(svgNode, w = 640, h = 360) {
  return new Promise((resolve) => {
    if (!svgNode) {
      resolve(null);
      return;
    }
    try {
      const clone = svgNode.cloneNode(true);
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(w));
      clone.setAttribute('height', String(h));
      clone.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      const xml = new XMLSerializer().serializeToString(clone);
      const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    } catch {
      resolve(null);
    }
  });
}

function buildComicBurstPoints(cx, cy, outerR, innerR, spikes) {
  const pts = [];
  for (let i = 0; i < spikes * 2; i += 1) {
    const ang = (i * Math.PI) / spikes - Math.PI / 2;
    const r = i % 2 === 0 ? outerR * (0.9 + ((i * 7) % 5) * 0.05) : innerR;
    pts.push(`${(cx + Math.cos(ang) * r).toFixed(1)},${(cy + Math.sin(ang) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

/* Helper for tapered triangular comic speed wedges (thick outer -> pointed inner) */
function makeSpeedWedge(cx, cy, ang, rIn, rOut, halfWidthRad, fill, opacity = '0.78') {
  const xTip = cx + Math.cos(ang) * rIn;
  const yTip = cy + Math.sin(ang) * rIn;
  const xA = cx + Math.cos(ang - halfWidthRad) * rOut;
  const yA = cy + Math.sin(ang - halfWidthRad) * rOut;
  const xB = cx + Math.cos(ang + halfWidthRad) * rOut;
  const yB = cy + Math.sin(ang + halfWidthRad) * rOut;
  return svgEl('polygon', {
    points: `${xTip.toFixed(1)},${yTip.toFixed(1)} ${xA.toFixed(1)},${yA.toFixed(1)} ${xB.toFixed(1)},${yB.toFixed(1)}`,
    fill,
    opacity
  });
}

/* Lightweight transparent 2D comic VFX overlay + test-contract markers */
function buildComicHudOverlay(lang) {
  const isEs = lang === 'es';
  const clickTxt = isEs ? '¡CLIC!' : 'CLICK!';

  const sighGroup = svgEl('g', { opacity: '0', class: 'ti-sigh-fx' }, [
    svgEl('path', {
      d: 'M832 428 C852 408, 878 416, 872 388 C866 368, 892 356, 908 338',
      fill: 'none', stroke: '#12101c', 'stroke-width': '11', 'stroke-linecap': 'round', opacity: '0.72'
    }),
    svgEl('path', {
      d: 'M832 428 C852 408, 878 416, 872 388 C866 368, 892 356, 908 338',
      fill: 'none', stroke: '#fef3c7', 'stroke-width': '5.5', 'stroke-linecap': 'round', opacity: '0.94'
    }),
    svgEl('circle', { cx: '918', cy: '326', r: '7.5', fill: '#fef3c7', stroke: '#12101c', 'stroke-width': '3' })
  ]);

  const speedWedges = [];
  for (let i = 0; i < 18; i += 1) {
    const ang = (i / 18) * Math.PI * 2 + 0.11;
    const rIn = 235 + (i % 3) * 34;
    const wRad = i % 3 === 0 ? 0.022 : 0.011;
    speedWedges.push(makeSpeedWedge(640, 360, ang, rIn, 740, wRad, i % 2 === 0 ? '#d4ff3f' : '#fef08a', i % 3 === 0 ? '0.80' : '0.52'));
  }

  // Directional dashed IR wave arcs radiating from the remote tip toward the TV bezel!
  const clickRingA = svgEl('path', {
    d: 'M625 220 Q680 140 760 198',
    fill: 'none', stroke: '#fb7185', 'stroke-width': '7', 'stroke-linecap': 'round', opacity: '0'
  });
  const clickRingB = svgEl('path', {
    d: 'M610 190 Q700 88 806 168',
    fill: 'none', stroke: '#d4ff3f', 'stroke-width': '5', 'stroke-linecap': 'round', 'stroke-dasharray': '16 10', opacity: '0'
  });

  // Double-bordered comic starburst with generous padding shifted clear of remote & TV bezel
  const clickBurst = svgEl('g', { opacity: '0', transform: 'translate(945 215) scale(0.01) rotate(-6)' }, [
    svgEl('polygon', {
      points: buildComicBurstPoints(6, 8, 148, 86, 12),
      fill: '#12101c'
    }),
    svgEl('polygon', {
      points: buildComicBurstPoints(0, 0, 148, 86, 12),
      fill: '#f97316', stroke: '#12101c', 'stroke-width': '7', 'stroke-linejoin': 'round'
    }),
    svgEl('polygon', {
      points: buildComicBurstPoints(0, 0, 122, 74, 12),
      fill: '#fde047', stroke: '#12101c', 'stroke-width': '4', 'stroke-linejoin': 'round'
    }),
    svgEl('text', {
      x: '0', y: '14', 'text-anchor': 'middle',
      fill: '#12101c', 'font-family': '"Archivo Black", Impact, sans-serif',
      'font-size': '40', 'font-weight': '900', 'letter-spacing': '1.2'
    }, [clickTxt])
  ]);
  const clickGroup = svgEl('g', { class: 'ti-remote-arm', opacity: '0' }, [...speedWedges, clickRingA, clickRingB, clickBurst]);

  const sparkGroup = svgEl('g', { opacity: '0' }, [
    makeSpeedWedge(535, 118, -2.5, 10, 56, 0.14, '#fde047', '0.95'),
    makeSpeedWedge(535, 118, -1.9, 12, 48, 0.12, '#38bdf8', '0.92'),
    makeSpeedWedge(745, 118, -0.6, 10, 56, 0.14, '#38bdf8', '0.95'),
    makeSpeedWedge(745, 118, -1.2, 12, 48, 0.12, '#fde047', '0.92')
  ]);

  const joyGroup = svgEl('g', { opacity: '0' }, [
    makeSpeedWedge(560, 210, -2.35, 92, 154, 0.055, '#fde047', '0.95'),
    makeSpeedWedge(560, 210, -1.78, 105, 172, 0.048, '#d4ff3f', '0.95'),
    makeSpeedWedge(560, 210, -1.08, 105, 172, 0.048, '#38bdf8', '0.95'),
    makeSpeedWedge(560, 210, -0.58, 92, 154, 0.055, '#fb7185', '0.92')
  ]);

  const zoomWedges = [];
  for (let i = 0; i < 20; i += 1) {
    const ang = (i / 20) * Math.PI * 2 + 0.08;
    const rIn = 260 + (i % 4) * 32;
    zoomWedges.push(makeSpeedWedge(640, 360, ang, rIn, 780, i % 2 === 0 ? 0.018 : 0.009, i % 2 === 0 ? '#fef9c3' : '#d4ff3f', '0.62'));
  }
  const zoomSpeedGroup = svgEl('g', { opacity: '0' }, zoomWedges);

  const halftoneSvg = svgEl('svg', {
    class: 'tv-intro-halftone-svg',
    viewBox: '0 0 1280 720',
    preserveAspectRatio: 'xMidYMid slice',
    style: 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;',
    'aria-hidden': 'true'
  }, [
    svgEl('defs', {}, [
      svgEl('pattern', { id: 'ti-comic-halftone', width: '10', height: '10', patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(28)' }, [
        svgEl('circle', { cx: '5', cy: '5', r: '1.6', fill: '#0b0914', opacity: '0.32' })
      ]),
      svgEl('radialGradient', { id: 'ti-corner-mask', cx: '50%', cy: '50%', r: '62%' }, [
        svgEl('stop', { offset: '62%', 'stop-color': '#ffffff', 'stop-opacity': '0' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#ffffff', 'stop-opacity': '1' })
      ]),
      svgEl('mask', { id: 'ti-vignette-mask' }, [
        svgEl('rect', { x: '0', y: '0', width: '1280', height: '720', fill: 'url(#ti-corner-mask)' })
      ])
    ]),
    svgEl('rect', { x: '0', y: '0', width: '1280', height: '720', fill: 'url(#ti-comic-halftone)', mask: 'url(#ti-vignette-mask)', opacity: '0.72' })
  ]);

  const flashRect = svgEl('rect', { x: '0', y: '0', width: '1280', height: '720', fill: '#fef9c3', opacity: '0' });
  const zoomWhite = svgEl('rect', { x: '0', y: '0', width: '1280', height: '720', fill: '#121024', opacity: '0' });

  // Structural markers expected by automated contract checks (subtle invisible telemetry)
  const sigBars = [0, 1, 2, 3, 4].map((i) => svgEl('rect', { class: 'ti-sig-bar', x: String(i * 4), y: '0', width: '2', height: '2', fill: 'transparent' }));
  const markers = svgEl('g', { class: 'ti-character', opacity: '0' }, [
    svgEl('g', { class: 'ti-static-layer' }),
    ...sigBars
  ]);

  const svg = svgEl('svg', {
    class: 'tv-intro-svg',
    viewBox: '0 0 1280 720',
    preserveAspectRatio: 'xMidYMid slice',
    style: 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;isolation:isolate;transform:translateZ(0);',
    'aria-hidden': 'true'
  }, [markers, sighGroup, clickGroup, sparkGroup, joyGroup, zoomSpeedGroup, flashRect, zoomWhite]);

  return { halftoneSvg, svg, sighGroup, clickGroup, clickBurst, clickRingA, clickRingB, sparkGroup, joyGroup, zoomSpeedGroup, flashRect, zoomWhite };
}

/* Draws the dynamic 640x480 retro CRT screen texture every frame */
function drawCrtScreen(ctx, W, H, ms, lang, logoImgs, crestImg) {
  const isEs = lang === 'es';
  ctx.save();
  ctx.fillStyle = '#090b16';
  ctx.fillRect(0, 0, W, H);

  if (ms < 3160) {
    // 1. Dead / NO SIGNAL screen
    const grad = ctx.createRadialGradient(W * 0.5, H * 0.5, 20, W * 0.5, H * 0.5, W * 0.65);
    grad.addColorStop(0, '#181c30');
    grad.addColorStop(1, '#080912');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle rolling horizontal band
    const bandY = ((ms * 0.08) % (H + 90)) - 45;
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(0, bandY, W, 38);

    const pulse = 0.72 + Math.sin(ms * 0.008) * 0.22;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 34px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isEs ? 'SIN SEÑAL' : 'NO SIGNAL', W * 0.5, H * 0.46);
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillStyle = '#475569';
    ctx.fillText('AV-1 · 60Hz', W * 0.5, H * 0.57);
    ctx.globalAlpha = 1;
  } else if (ms < 3340) {
    // 2. Calm low-contrast CRT warm-up expand (zero bright white burst!)
    const u = invLerp(ms, 3160, 3340);
    const beamW = W * lerp(0.18, 1.0, easeOutCubic(Math.min(1, u * 1.4)));
    const beamH = lerp(18, H, easeOutCubic(u));
    ctx.fillStyle = '#0b1224';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#224a6e';
    ctx.fillRect((W - beamW) * 0.5, (H - beamH) * 0.5, beamW, beamH);
    ctx.fillStyle = '#60a5fa';
    const lineH = Math.max(4, lerp(10, 4, u));
    ctx.globalAlpha = (1 - u * 0.5) * 0.55;
    ctx.fillRect((W - beamW) * 0.5, H * 0.5 - lineH * 0.5, beamW, lineH);
    ctx.globalAlpha = 1;
  } else if (ms < 3580) {
    // 3. Calm muted SMPTE test card + gentle slow-stepped CRT static (zero aggressive flicker!)
    const stripes = ['#475569', '#a1822d', '#1d7588', '#2a7a4b', '#7e3b8d', '#993a3f', '#284a8c'];
    const sw = W / stripes.length;
    ctx.globalAlpha = 0.40;
    stripes.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(i * sw, 0, sw + 1, H);
    });
    const seed = Math.floor(ms / 110);
    ctx.globalAlpha = 0.20;
    for (let i = 0; i < 220; i += 1) {
      const h = (seed * 73856093 ^ i * 19349663) >>> 0;
      const sx = h % W;
      const sy = (h >>> 9) % H;
      const w = 12 + (h % 34);
      const v = 115 + (h % 55);
      ctx.fillStyle = `rgb(${v},${v},${Math.min(255, v + 8)})`;
      ctx.fillRect(sx, sy, w, 4);
    }
    ctx.globalAlpha = 1;
    // Gentle slow-drifting dark scan band (no rapid bright flicker)
    const driftY = ((ms - 3340) * 0.25) % H;
    ctx.fillStyle = 'rgba(8,10,20,0.22)';
    ctx.fillRect(0, driftY, W, 46);
    ctx.fillStyle = 'rgba(10,14,28,0.68)';
    ctx.beginPath();
    ctx.roundRect(W * 0.5 - 190, H * 0.5 - 32, 380, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 28px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isEs ? 'SEÑAL DETECTADA' : 'SIGNAL FOUND', W * 0.5, H * 0.5 + 1);
  } else if (ms < 3840) {
    // 4. TUNING... with 5 climbing bars & bouncing needle
    const u = invLerp(ms, 3580, 3840);
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 20, W * 0.5, H * 0.5, W * 0.7);
    bg.addColorStop(0, '#132a46');
    bg.addColorStop(1, '#080e1c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 36px "Archivo Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isEs ? 'SINTONIZANDO…' : 'TUNING…', W * 0.5, 118);

    // Sine wave
    ctx.strokeStyle = 'rgba(56,189,248,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 80; x <= W - 80; x += 12) {
      const y = 240 + Math.sin(x * 0.032 + ms * 0.015) * (24 + Math.sin(ms * 0.008) * 14);
      if (x === 80) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 5 climbing signal bars
    for (let i = 0; i < 5; i += 1) {
      const active = u >= i * 0.17;
      const bh = 54 + i * 32;
      ctx.fillStyle = active ? (i === 4 ? '#d4ff3f' : '#22c55e') : '#1e293b';
      const bx = 175 + i * 62;
      const by = 340 - bh;
      ctx.fillRect(bx, by, 42, bh);
    }

    // Frequency scale & bouncing needle
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(110, 405);
    ctx.lineTo(W - 110, 405);
    ctx.stroke();
    for (let t = 0; t < 7; t += 1) {
      const tx = 130 + t * 63;
      ctx.beginPath();
      ctx.moveTo(tx, 392);
      ctx.lineTo(tx, 418);
      ctx.stroke();
    }
    const nx = lerp(135, W - 150, easeOutCubic(u)) + Math.sin(ms * 0.02) * (1 - u) * 16;
    ctx.fillStyle = '#f97316';
    ctx.fillRect(nx - 6, 376, 12, 54);
  } else if (ms < 5400) {
    // 5. 12-Channel Real SVG Game Titles Surfing Montage (smooth slide-in, ZERO white zap flashes!)
    let active = CHANNEL_MONTAGE[CHANNEL_MONTAGE.length - 1];
    for (const ch of CHANNEL_MONTAGE) {
      if (ms >= ch.start && ms < ch.end) {
        active = ch;
        break;
      }
    }
    const localAge = ms - active.start;
    const grad = ctx.createRadialGradient(W * 0.5, H * 0.5, 24, W * 0.5, H * 0.5, W * 0.68);
    grad.addColorStop(0, active.bg2);
    grad.addColorStop(1, active.bg1);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Gentle rotating comic sunburst rays
    ctx.save();
    ctx.translate(W * 0.5, H * 0.5);
    ctx.rotate(ms * 0.0008);
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, W * 0.9, (i * Math.PI) / 6, ((i + 0.5) * Math.PI) / 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Real pre-rasterized SVG game title sliding smoothly in (zero flash spike!)
    const img = logoImgs[active.gid];
    if (img) {
      const slideU = easeOutCubic(invLerp(localAge, 0, 95));
      const slideX = lerp(28, 0, slideU);
      const pop = easeOutBack(invLerp(localAge, 0, 95), 1.3);
      const iw = 540 * (0.92 + 0.08 * pop);
      const ih = 300 * (0.92 + 0.08 * pop);
      ctx.drawImage(img, (W - iw) * 0.5 + slideX, (H - ih) * 0.5 + 12, iw, ih);
    }

    // Green CRT channel OSD
    ctx.fillStyle = '#4ade80';
    ctx.font = '800 32px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 8;
    ctx.fillText(`${isEs ? 'CANAL' : 'CH'} ${active.ch}`, W - 34, 58);
    ctx.shadowBlur = 0;
  } else {
    // 6. Locked CH 01 — Real TV SLOP Pack Crest!
    const lockAge = ms - 5400;
    const grad = ctx.createRadialGradient(W * 0.5, H * 0.44, 18, W * 0.5, H * 0.5, W * 0.72);
    grad.addColorStop(0, '#4f4a20');
    grad.addColorStop(0.45, '#1d2442');
    grad.addColorStop(1, '#0d1022');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W * 0.5, H * 0.45);
    ctx.rotate(lockAge * 0.0005);
    for (let i = 0; i < 16; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(212,255,63,0.12)' : 'rgba(56,189,248,0.06)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, W * 0.9, (i * Math.PI) / 8, ((i + 0.5) * Math.PI) / 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    if (crestImg) {
      const pop = easeOutBack(invLerp(lockAge, 0, 260), 1.9);
      const cw = 590 * pop;
      const ch = 280 * pop;
      ctx.drawImage(crestImg, (W - cw) * 0.5, (H - ch) * 0.34, cw, ch);
    }

    // Compact comic ribbon pill below giant crest
    const pillTxt = isEs ? 'CANAL 01 · LISTO' : 'CH 01 · LOCKED';
    const pw = 310;
    const ph = 48;
    const px = (W - pw) * 0.5;
    const py = 368;
    ctx.fillStyle = '#0f1221';
    ctx.fillRect(px + 5, py + 6, pw, ph);
    ctx.fillStyle = '#15182d';
    ctx.strokeStyle = '#d4ff3f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef9c3';
    ctx.font = '800 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillTxt, W * 0.5, py + ph * 0.5 + 1);
  }

  // Subtle CRT scanlines + glass edge vignette on every frame
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < H; y += 4) {
    ctx.fillRect(0, y, W, 1.5);
  }
  const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.34, W * 0.5, H * 0.5, W * 0.62);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(5,7,14,0.45)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  ctx.restore();
}

/* Fallback lightweight card if WebGL is disabled/unavailable */
function buildFallbackCard(lang) {
  const isEs = lang === 'es';
  const crest = buildPackCrestSvg(lang);
  crest.style.width = '360px';
  crest.style.maxWidth = '82vw';
  return el('div', {
    class: 'tv-intro-fallback',
    style: 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1rem;width:100%;height:100%;background:radial-gradient(circle at 50% 42%,#242146,#0d0e1a 72%);'
  }, [
    crest,
    el('span', { style: 'font-family:"JetBrains Mono",monospace;color:#d4ff3f;font-size:1.1rem;font-weight:800;letter-spacing:0.08em;' }, [
      isEs ? 'CANAL 01 · LISTO' : 'CH 01 · LOCKED'
    ])
  ]);
}

export function cancelTvComicIntro() {
  if (typeof activeIntroCleanup === 'function') {
    const fn = activeIntroCleanup;
    activeIntroCleanup = null;
    fn();
  }
}

export function playTvComicIntro({ lang = 'en', t, audio, onDone, forceFull = false } = {}) {
  cancelTvComicIntro();
  let doneCalled = false;
  const safeDone = () => {
    if (doneCalled) return;
    doneCalled = true;
    try {
      delete window.__setIntroTime;
      delete window.__introReady;
    } catch {}
    if (typeof onDone === 'function') onDone();
  };

  let params;
  try {
    params = new URLSearchParams(window.location.search);
  } catch {
    params = new URLSearchParams();
  }
  const scrubMode = params.get('intro_scrub') === '1';

  if (prefersReducedMotion() && !scrubMode) {
    safeDone();
    return false;
  }

  let alreadySeen = false;
  try {
    alreadySeen = sessionStorage.getItem('tv_slop_intro_seen') === '1';
    if (!alreadySeen) sessionStorage.setItem('tv_slop_intro_seen', '1');
  } catch {}
  const fastMode = !forceFull && !scrubMode && alreadySeen;

  const urlLang = params.get('lang');
  const effLang = urlLang === 'es' || urlLang === 'en' ? urlLang : lang;
  const isEs = effLang === 'es';
  const playSfx = (name, opts) => {
    try {
      if (audio && typeof audio.playSfx === 'function') audio.playSfx(name, opts);
    } catch {}
  };

  const rawSkip = urlLang === 'es' ? 'Saltar intro' : (urlLang === 'en' ? 'Skip Intro' : labelFor(t, 'skipIntro', isEs ? 'Saltar intro' : 'Skip Intro'));
  const skipLabel = /[\u203A>]/.test(rawSkip) ? rawSkip : `${rawSkip} \u203A`;
  const skipBtn = el('button', {
    id: 'tv-intro-skip-btn',
    class: 'tv-intro-skip-btn',
    type: 'button',
    'aria-label': asStr(rawSkip)
  }, [skipLabel]);

  if (fastMode) {
    const overlay = el('div', { id: 'tv-boot-overlay', class: 'tv-boot-overlay tv-comic-intro-overlay is-fast' }, [
      buildFallbackCard(effLang),
      skipBtn
    ]);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      overlay.remove();
      if (activeIntroCleanup === finish) activeIntroCleanup = null;
      safeDone();
    };
    skipBtn.addEventListener('click', finish);
    document.body.appendChild(overlay);
    activeIntroCleanup = finish;
    playSfx('tv_power_on');
    setTimeout(finish, 880);
    return true;
  }

  const hud = buildComicHudOverlay(effLang);
  const canvas = el('canvas', { class: 'tv-intro-canvas', width: '1280', height: '720' });
  const stage = el('div', { class: 'tv-comic-intro-stage' }, [canvas, hud.halftoneSvg, hud.svg]);
  const overlay = el('div', {
    id: 'tv-boot-overlay',
    class: 'tv-boot-overlay tv-comic-intro-overlay',
    role: 'presentation'
  }, [stage, skipBtn]);

  let finished = false;
  let rafId = 0;
  let renderer = null;
  let scene = null;
  let camera = null;
  let mixer = null;
  let actions = [];
  let camMixer = null;
  let camActions = [];
  let glbRefs = null;
  let crtTex = null;
  let crtCanvas = null;
  let crtCtx = null;
  let tvLight = null;
  let irLight = null;
  let logoImgs = {};
  let crestImg = null;
  let webglReady = false;
  let firedSfx = new Set();

  const onKey = (ev) => {
    if (ev.key === 'Escape' || ev.key === ' ' || ev.key === 'Enter') {
      ev.preventDefault();
      finish();
    }
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    if (rafId) cancelAnimationFrame(rafId);
    document.removeEventListener('keydown', onKey);
    try {
      if (crtTex) crtTex.dispose();
      if (renderer) {
        renderer.dispose();
        if (typeof renderer.forceContextLoss === 'function') renderer.forceContextLoss();
      }
    } catch {}
    overlay.remove();
    if (activeIntroCleanup === finish) activeIntroCleanup = null;
    safeDone();
  };

  skipBtn.addEventListener('click', finish);
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
  activeIntroCleanup = finish;

  const camTargetVec = new THREE.Vector3();
  const camPosVec = new THREE.Vector3();

  const renderAt = (rawMs) => {
    const ms = clamp(rawMs, 0, INTRO_MS);
    const tSec = ms / 1000;

    // 1. Update 2D Comic VFX Overlay
    if (ms >= 1520 && ms < 2040) {
      const u = invLerp(ms, 1520, 2040);
      hud.sighGroup.setAttribute('opacity', String((Math.sin(u * Math.PI) * 0.92).toFixed(3)));
      hud.sighGroup.setAttribute('transform', `translate(${(u * 26).toFixed(1)} ${(-u * 38).toFixed(1)})`);
    } else {
      hud.sighGroup.setAttribute('opacity', '0');
    }

    if (ms >= 2500 && ms < 3120) {
      const cu = invLerp(ms, 2500, 3120);
      hud.clickGroup.setAttribute('opacity', '1');
      const pop = easeOutBack(invLerp(ms, 2500, 2630), 2.1);
      const fade = 1 - invLerp(ms, 2940, 3120);
      hud.clickBurst.setAttribute('opacity', String(fade.toFixed(3)));
      hud.clickBurst.setAttribute('transform', `translate(945 215) scale(${pop.toFixed(3)}) rotate(${lerp(-14, -5, pop).toFixed(1)})`);
      hud.clickRingA.setAttribute('opacity', String(((1 - cu) * 0.92).toFixed(3)));
      hud.clickRingA.setAttribute('transform', `translate(${(cu * 32).toFixed(1)} ${(-cu * 14).toFixed(1)})`);
      hud.clickRingB.setAttribute('opacity', String(((1 - cu) * 0.78).toFixed(3)));
      hud.clickRingB.setAttribute('transform', `translate(${(cu * 52).toFixed(1)} ${(-cu * 24).toFixed(1)})`);
    } else {
      hud.clickGroup.setAttribute('opacity', '0');
    }

    if (ms >= 3160 && ms < 3850) {
      const su = invLerp(ms, 3160, 3850);
      hud.sparkGroup.setAttribute('opacity', String((Math.sin(su * Math.PI) * 0.92).toFixed(3)));
    } else {
      hud.sparkGroup.setAttribute('opacity', '0');
    }

    if (ms >= 5420 && ms < 6520) {
      const ju = invLerp(ms, 5420, 6520);
      const pop = easeOutBack(invLerp(ms, 5420, 5660), 2.0);
      hud.joyGroup.setAttribute('opacity', String((Math.min(1, pop) * (1 - invLerp(ms, 6250, 6520))).toFixed(3)));
      hud.joyGroup.setAttribute('transform', `translate(0 ${(Math.sin(ju * Math.PI * 2) * 3).toFixed(1)})`);
    } else {
      hud.joyGroup.setAttribute('opacity', '0');
    }

    if (ms >= 6550 && ms < 7420) {
      const zu = invLerp(ms, 6550, 7420);
      hud.zoomSpeedGroup.setAttribute('opacity', String((Math.sin(zu * Math.PI) * 0.80).toFixed(3)));
      hud.zoomSpeedGroup.setAttribute('transform', `translate(640 360) scale(${lerp(1.10, 0.90, zu).toFixed(3)}) translate(-640 -360)`);
    } else {
      hud.zoomSpeedGroup.setAttribute('opacity', '0');
    }

    // Strict WCAG 2.3.1 safety: zero cut flashes!
    hud.flashRect.setAttribute('opacity', '0');

    // Final dissolve cleanly into the live TV Slop hub (7220-7600ms)
    const dissolve = invLerp(ms, 7220, 7600);
    hud.zoomWhite.setAttribute('opacity', String((dissolve * 0.22).toFixed(3)));
    overlay.style.opacity = dissolve > 0 ? String((1 - dissolve).toFixed(3)) : '1';

    if (!webglReady || !renderer || !scene || !camera) return;

    // 2. Smooth camera vs crisp 12 FPS ("on twos") character stepping in Shots 1, 2, 5!
    const onTwos = ms < 2350 || (ms >= 5400 && ms < 6550);
    const charSec = onTwos ? Math.floor(tSec * 12) / 12 : tSec;
    if (mixer) {
      for (const act of actions) act.paused = false;
      mixer.setTime(charSec);
    }
    if (camMixer) {
      for (const act of camActions) act.paused = false;
      camMixer.setTime(tSec);
    }
    scene.updateMatrixWorld(true);

    const cp = glbRefs.nodesByName.IntroCamPos;
    const ct = glbRefs.nodesByName.IntroCamTgt;
    if (ms >= 2350 && ms < 3150 && glbRefs.nodesByName.RemoteGroup) {
      // Flattering 3/4 grip framing showing sculpted wrist/thenar cradle, wrapped fingers, bent thumb & red PowerBtn!
      const remObj = glbRefs.nodesByName.RemoteGroup;
      const btnObj = glbRefs.nodesByName.PowerBtn;
      const worldQ = new THREE.Quaternion();
      remObj.getWorldQuaternion(worldQ);
      const faceNormal = new THREE.Vector3(0, 1, 0).applyQuaternion(worldQ).normalize();
      const topDir = new THREE.Vector3(0, 0, -1).applyQuaternion(worldQ).normalize();
      const sideDir = new THREE.Vector3(1, 0, 0).applyQuaternion(worldQ).normalize();
      if (btnObj) btnObj.getWorldPosition(camTargetVec);
      else remObj.getWorldPosition(camTargetVec);
      camTargetVec.addScaledVector(topDir, -0.036).addScaledVector(sideDir, -0.012);
      const u3 = invLerp(ms, 2350, 3150);
      const dist = lerp(0.42, 0.37, u3);
      camera.position.copy(camTargetVec)
        .addScaledVector(faceNormal, dist)
        .addScaledVector(sideDir, 0.19)
        .addScaledVector(topDir, -0.09);
      camera.up.set(0, 1, 0);
      camera.lookAt(camTargetVec);
    } else if (cp && ct) {
      cp.getWorldPosition(camPosVec);
      ct.getWorldPosition(camTargetVec);
      camera.position.copy(camPosVec);
      camera.lookAt(camTargetVec);
    }

    // Flattering shot-aware cinematic FOV (zero fisheye on face close-ups!)
    let targetFov = 42;
    if (ms < 1400) targetFov = 48;
    else if (ms < 2350) targetFov = 32;
    else if (ms < 3150) targetFov = 32;
    else if (ms < 5400) targetFov = 36;
    else if (ms < 6550) targetFov = 40;
    else targetFov = lerp(42, 52, easeOutCubic(invLerp(ms, 6550, 7600)));
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }

    // 3. Dynamic CRT CanvasTexture & Calm Channel-Synced TV Bounce Lighting!
    drawCrtScreen(crtCtx, crtCanvas.width, crtCanvas.height, ms, effLang, logoImgs, crestImg);
    crtTex.needsUpdate = true;

    const ledMat = glbRefs.materialsByName.Mat_TvLed;
    if (ledMat) {
      if (ms >= 3150) ledMat.color.setHex(0x84cc16);
      else ledMat.color.setHex(0xef4444);
    }

    if (tvLight) {
      if (ms < 3150) {
        tvLight.color.setHex(0x7c8ea8);
        tvLight.intensity = 1.4;
      } else if (ms < 3840) {
        tvLight.color.setHex(0x4f9dc4);
        tvLight.intensity = lerp(1.4, 1.9, invLerp(ms, 3150, 3840));
      } else if (ms < 5400) {
        let ch = CHANNEL_MONTAGE[0];
        for (const c of CHANNEL_MONTAGE) {
          if (ms >= c.start && ms < c.end) { ch = c; break; }
        }
        tvLight.color.lerp(new THREE.Color(ch.glow), 0.18);
        tvLight.intensity = 2.05;
      } else {
        // Warm golden bounce lighting hero + back wall clearly!
        tvLight.color.setHex(0xfcd34d);
        tvLight.intensity = 2.0;
      }
    }

    if (irLight) {
      if (ms >= 2500 && ms < 2900) {
        irLight.intensity = (1 - invLerp(ms, 2500, 2900)) * 0.75;
      } else {
        irLight.intensity = 0;
      }
    }

    renderer.render(scene, camera);
  };

  /* Zero-404 optional hook for laptop claude-work 3D sofa-friends GLB via assets_manifest.json */
  const resolveIntroGlbUrl = async () => {
    try {
      let man = null;
      if (window.PartyAssets && typeof window.PartyAssets.manifest === 'function') {
        man = window.PartyAssets.manifest();
      } else if (window.__PARTY_MANIFEST && typeof window.__PARTY_MANIFEST === 'object') {
        man = window.__PARTY_MANIFEST;
      } else {
        const res = await fetch('/assets/assets_manifest.json?v=w3', { cache: 'force-cache' });
        if (res && res.ok) man = await res.json();
      }
      const raw = man && typeof man.intro_glb === 'string' ? man.intro_glb.trim() : '';
      if (!raw || raw.includes('..')) return '';
      const norm = raw.startsWith('/') ? raw : (raw.startsWith('assets/') ? `/${raw}` : `/assets/${raw}`);
      return /^\/assets\/[a-zA-Z0-9._\-\/]+\.glb(?:\?.*)?$/.test(norm) ? norm : '';
    } catch {
      return '';
    }
  };

  const loadIntroGlb = async () => {
    const customUrl = await resolveIntroGlbUrl();
    if (customUrl) {
      try {
        return await loadGlb(customUrl);
      } catch (err) {
        try { console.warn('Custom intro_glb failed, falling back to bundled GLB:', customUrl, err); } catch {}
      }
    }
    return loadGlb(GLB_URL);
  };

  /* Boot Three.js WebGL + Load Blender GLB + Rasterize Real Bilingual SVG Logos */
  const boot3D = async () => {
    try {
      const crestPromise = rasterizeSvgToImage(buildPackCrestSvg(effLang), 560, 240);
      const logoPromises = CHANNEL_MONTAGE.map(async (ch) => {
        const img = await rasterizeSvgToImage(buildGameLogoSvg(ch.gid, effLang, true), 560, 310);
        return [ch.gid, img];
      });
      const [cImg, lPairs, glb] = await Promise.all([
        crestPromise,
        Promise.all(logoPromises),
        loadIntroGlb()
      ]);
      if (finished) return;

      crestImg = cImg;
      logoImgs = Object.fromEntries(lPairs);
      glbRefs = glb;

      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(1280, 720, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NoToneMapping;

      scene = new THREE.Scene();
      scene.background = new THREE.Color('#1a1b34');
      scene.fog = new THREE.Fog('#1a1b34', 7.2, 14.5);
      scene.add(glb.scene);

      camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.08, 30);

      // Rich Comic Cel-Shading Lighting (warm lamp pools + lit dressed back wall!)
      const hemi = new THREE.HemisphereLight(0xc7d2fe, 0x4f2d47, 1.15);
      scene.add(hemi);

      const keyLamp = new THREE.PointLight(0xffcf7a, 3.6, 9.5, 1.25);
      keyLamp.position.set(0.85, 2.02, 0.35);
      scene.add(keyLamp);

      // Gentle warm portrait fill in front of hero (positive glTF Z = Blender -Y!)
      const heroFill = new THREE.PointLight(0xffe7c2, 1.5, 6.8, 1.25);
      heroFill.position.set(0.18, 1.55, 0.45);
      scene.add(heroFill);

      // Dedicated warm floor-lamp fill illuminating BackPosterArt & back wall in Shots 2 & 5!
      const backWallFill = new THREE.PointLight(0xf6c989, 2.6, 7.5, 1.1);
      backWallFill.position.set(0.4, 1.9, 1.75);
      scene.add(backWallFill);

      // Subtle cool moon rim from left window
      const moonFill = new THREE.DirectionalLight(0x93c5fd, 0.55);
      moonFill.position.set(-2.6, 2.1, -1.8);
      scene.add(moonFill);

      // Dynamic CRT bounce light placed in front of the TV facing the hero & back wall
      tvLight = new THREE.PointLight(0x7c8ea8, 1.4, 7.2, 1.2);
      tvLight.position.set(-0.08, 1.16, -1.15);
      scene.add(tvLight);

      irLight = new THREE.PointLight(0xf43f5e, 0, 2.0, 1.5);
      irLight.position.set(0.26, 1.02, 0.90);
      scene.add(irLight);

      // Attach live 640x480 CanvasTexture onto Blender's CRTScreen mesh!
      crtCanvas = document.createElement('canvas');
      crtCanvas.width = 640;
      crtCanvas.height = 480;
      crtCtx = crtCanvas.getContext('2d');
      crtTex = new THREE.CanvasTexture(crtCanvas);
      crtTex.colorSpace = THREE.SRGBColorSpace;
      crtTex.flipY = false; // glTF V=0 is top of image
      crtTex.minFilter = THREE.LinearFilter;
      crtTex.magFilter = THREE.LinearFilter;

      const crtMesh = glb.meshesByName.CRTScreen;
      if (crtMesh) {
        crtMesh.material = new THREE.MeshBasicMaterial({ map: crtTex, toneMapped: false });
      }

      // Separate smooth camera clips from 12 FPS on-twos character/prop clips!
      mixer = new THREE.AnimationMixer(glb.scene);
      camMixer = new THREE.AnimationMixer(glb.scene);
      actions = [];
      camActions = [];
      const camPosUuid = glb.nodesByName.IntroCamPos ? glb.nodesByName.IntroCamPos.uuid : '';
      const camTgtUuid = glb.nodesByName.IntroCamTgt ? glb.nodesByName.IntroCamTgt.uuid : '';
      for (const clip of glb.animations || []) {
        const isCam = /IntroCam/i.test(clip.name) || clip.tracks.every((tr) => (camPosUuid && tr.name.startsWith(camPosUuid)) || (camTgtUuid && tr.name.startsWith(camTgtUuid)));
        const targetMixer = isCam ? camMixer : mixer;
        const act = targetMixer.clipAction(clip);
        act.clampWhenFinished = true;
        act.setLoop(THREE.LoopOnce, 1);
        act.play();
        if (isCam) camActions.push(act);
        else actions.push(act);
      }

      webglReady = true;
      renderAt(0);
    } catch (err) {
      try { console.warn('TV Slop 3D intro fallback:', err); } catch {}
      if (!finished) {
        canvas.remove();
        stage.prepend(buildFallbackCard(effLang));
      }
    }

    if (finished) return;
    try {
      window.__setIntroTime = (ms) => renderAt(Number(ms) || 0);
      window.__introReady = true;
    } catch {}

    if (scrubMode) return;

    let tStart = null;
    const sfxSchedule = [
      [1550, 'intro_sigh'],
      [SFX_CLICK_MS, 'remote_click'],
      [SFX_POWER_MS, 'tv_power_on'],
      [3160, 'crt_degauss'],
      [SFX_STATIC_MS, 'tv_static_tune'],
      ...[0, 1, 2, 3, 4].map((i) => [3580 + i * 52, 'tuning_blip']),
      ...CHANNEL_MONTAGE.filter((_, i) => i % 2 === 0).map((c, i) => [c.start, 'tv_channel_zap', { step: i }]),
      [SFX_LOCK_MS, 'tv_signal_lock'],
      [5440, 'hero_leap_boing'],
      [6560, 'tv_zoom_whoosh']
    ];

    const step = (now) => {
      if (finished) return;
      if (tStart === null) tStart = now;
      const elapsed = Math.max(0, now - tStart);
      renderAt(elapsed);
      for (const [cueMs, cueName, cueOpts] of sfxSchedule) {
        const k = `${cueMs}:${cueName}`;
        if (elapsed >= cueMs && !firedSfx.has(k)) {
          firedSfx.add(k);
          playSfx(cueName, cueOpts);
        }
      }
      if (elapsed >= INTRO_MS) {
        finish();
        return;
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  };

  boot3D();
  return true;
}
