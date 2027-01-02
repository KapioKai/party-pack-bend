/* TV Slop v9.1.0 — Procedural Comic-Book Texture Library & Halftone Cel-Shader
 *
 * Generates 16 offline CanvasTexture maps (woodgrain, corduroy, knit fleece, denim
 * twill, wallpaper, woven rug, comic posters, popcorn stripes, TV decals, hair
 * sheen, remote markings, book spines, risograph paper) and patches Three.js r170
 * MeshToonMaterial via onBeforeCompile (preserving SkinnedMesh vertex skinning!)
 * with:
 *   - 30° screen-space Ben-Day halftone dot screen in mid-shadows
 *   - Diagonal comic ink cross-hatching (///) in deep shadow crevices
 *   - Cool indigo-purple shadow tint shift (zero muddy grey shadows)
 *   - Crisp cel-stepped Fresnel rim-light pop
 *   - Subtle newsprint risograph paper grain across all shaded surfaces
 */
import * as THREE from '../vendor/three.module.min.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTex(canvas, repeatX = 1, repeatY = 1, flipY = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeatX > 1 || repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatX > 1 || repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.flipY = flipY;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/* Deterministic PRNG so comic textures look identical across sessions & machines */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sprinkleGrain(ctx, w, h, seed, alpha = 0.055, count = 1800) {
  const rng = mulberry32(seed);
  for (let i = 0; i < count; i += 1) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 0.7 + rng() * 1.4;
    ctx.fillStyle = rng() > 0.5 ? `rgba(255,248,232,${alpha})` : `rgba(18,14,28,${alpha * 1.3})`;
    ctx.fillRect(x, y, r, r);
  }
}

function drawHalftoneDots(ctx, w, h, step, radius, color, angleRad = 0.45) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.translate(w / 2, h / 2);
  ctx.rotate(angleRad);
  const span = Math.hypot(w, h);
  for (let y = -span / 2; y < span / 2; y += step) {
    const offset = Math.round(y / step) % 2 === 0 ? 0 : step * 0.5;
    for (let x = -span / 2; x < span / 2; x += step) {
      ctx.beginPath();
      ctx.arc(x + offset, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function buildWallTex() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3c3968';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical retro wallpaper stripes
  for (let x = 0; x < 512; x += 64) {
    ctx.fillStyle = 'rgba(22, 19, 44, 0.24)';
    ctx.fillRect(x, 0, 26, 512);
    ctx.fillStyle = 'rgba(130, 126, 200, 0.08)';
    ctx.fillRect(x + 26, 0, 4, 512);
  }

  // Hand-inked mid-century diamond lattice
  ctx.strokeStyle = 'rgba(17, 14, 34, 0.24)';
  ctx.lineWidth = 2;
  for (let y = -512; y < 1024; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y + 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(512, y);
    ctx.lineTo(0, y + 512);
    ctx.stroke();
  }

  // Subtle atomic starburst accents
  ctx.strokeStyle = 'rgba(245, 208, 120, 0.16)';
  ctx.lineWidth = 2;
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const cx = col * 128 + (row % 2 ? 64 : 0) + 32;
      const cy = row * 128 + 64;
      for (let k = 0; k < 4; k += 1) {
        const a = (k * Math.PI) / 4;
        const r = k % 2 === 0 ? 12 : 7;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r);
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        ctx.stroke();
      }
    }
  }
  sprinkleGrain(ctx, 512, 512, 101, 0.024, 1000);
  return finalizeTex(c, 3, 2);
}

function buildFloorTex() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const rng = mulberry32(202);
  const planks = 8;
  const ph = 512 / planks;
  const shades = ['#623f2c', '#573625', '#6b4530', '#5b3928', '#67412d'];

  for (let p = 0; p < planks; p += 1) {
    const y0 = p * ph;
    ctx.fillStyle = shades[p % shades.length];
    ctx.fillRect(0, y0, 512, ph);

    // Wavy comic woodgrain lines
    ctx.strokeStyle = 'rgba(28, 14, 10, 0.36)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 5; g += 1) {
      const gy = y0 + 10 + g * 11 + rng() * 4;
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 32) {
        const wy = gy + Math.sin(x * 0.025 + p * 1.9 + g) * 2.8;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    // Highlight streak
    ctx.strokeStyle = 'rgba(244, 189, 130, 0.14)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y0 + 6);
    ctx.lineTo(512, y0 + 6);
    ctx.stroke();

    // Ink plank border & staggered butt joint
    ctx.fillStyle = '#180f12';
    ctx.fillRect(0, y0, 512, 3.5);
    const jx = Math.floor(((p * 173 + 90) % 440) + 36);
    ctx.fillRect(jx, y0, 3.5, ph);
    // Tiny comic nail dots
    ctx.beginPath();
    ctx.arc(jx - 10, y0 + 14, 2.5, 0, Math.PI * 2);
    ctx.arc(jx - 10, y0 + ph - 14, 2.5, 0, Math.PI * 2);
    ctx.arc(jx + 13, y0 + 14, 2.5, 0, Math.PI * 2);
    ctx.arc(jx + 13, y0 + ph - 14, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  sprinkleGrain(ctx, 512, 512, 203, 0.04, 1600);
  return finalizeTex(c, 3, 3);
}

function buildRugTex() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5c3470';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle woven weft
  for (let y = 0; y < 512; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(12,8,20,0.08)';
    ctx.fillRect(0, y, 512, 2);
  }

  // Retro comic chevrons / diamonds in center
  ctx.strokeStyle = 'rgba(245, 190, 65, 0.40)';
  ctx.lineWidth = 8;
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const cx = col * 110 + 91;
      const cy = row * 110 + 91;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 30);
      ctx.lineTo(cx + 30, cy);
      ctx.lineTo(cx, cy + 30);
      ctx.lineTo(cx - 30, cy);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = (row + col) % 2 === 0 ? 'rgba(47, 159, 157, 0.45)' : 'rgba(230, 159, 40, 0.30)';
      ctx.fill();
    }
  }

  // Bold inked border & gold trim
  ctx.strokeStyle = '#140e1f';
  ctx.lineWidth = 20;
  ctx.strokeRect(10, 10, 492, 492);
  ctx.strokeStyle = '#f2b949';
  ctx.lineWidth = 14;
  ctx.strokeRect(28, 28, 456, 456);
  ctx.strokeStyle = '#140e1f';
  ctx.lineWidth = 4;
  ctx.strokeRect(38, 38, 436, 436);

  sprinkleGrain(ctx, 512, 512, 304, 0.06, 2000);
  return finalizeTex(c, 1, 1);
}

function buildCouchTex() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#924268';
  ctx.fillRect(0, 0, 256, 256);

  // Ribbed corduroy wales
  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = 'rgba(255, 224, 232, 0.09)';
    ctx.fillRect(x, 0, 2, 256);
    ctx.fillStyle = 'rgba(24, 8, 22, 0.20)';
    ctx.fillRect(x + 4, 0, 3, 256);
  }
  // Comic cross-stitch ticks
  ctx.strokeStyle = 'rgba(20, 10, 24, 0.16)';
  ctx.lineWidth = 1.5;
  for (let y = 16; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x + 4, y);
      ctx.lineTo(x + 12, y);
      ctx.stroke();
    }
  }
  sprinkleGrain(ctx, 256, 256, 405, 0.05, 1100);
  return finalizeTex(c, 2, 2);
}

function buildPillowTex(baseHex, accentHex, mode) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  if (mode === 'zigzag') {
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 14;
    ctx.lineJoin = 'round';
    for (let y = 32; y < 256; y += 64) {
      ctx.beginPath();
      for (let x = -16; x <= 272; x += 32) {
        const py = y + ((x / 32) % 2 === 0 ? -16 : 16);
        if (x === -16) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
      ctx.stroke();
    }
  } else {
    drawHalftoneDots(ctx, 256, 256, 36, 9, accentHex, 0.0);
    ctx.strokeStyle = '#151020';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 128, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(128, 128, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Stitched pillow piping edge
  ctx.strokeStyle = '#151020';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 244);
  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = 'rgba(255,250,235,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 220, 220);
  ctx.setLineDash([]);
  sprinkleGrain(ctx, 256, 256, mode === 'zigzag' ? 501 : 502, 0.045, 900);
  return finalizeTex(c, 1, 1);
}

function buildCredenzaTex() {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  const rng = mulberry32(601);
  ctx.fillStyle = '#8b5231';
  ctx.fillRect(0, 0, 512, 256);

  // Hand-inked walnut woodgrain swirls & knot rings
  ctx.strokeStyle = 'rgba(34, 15, 8, 0.42)';
  ctx.lineWidth = 2.6;
  for (let y = 10; y < 256; y += 14) {
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 24) {
      const dist = Math.hypot((x - 190) / 110, (y - 120) / 55);
      const bulge = Math.exp(-dist * dist) * 18 * (y < 120 ? -1 : 1);
      const wy = y + Math.sin(x * 0.02 + y * 0.05) * 3.5 + bulge;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(250, 198, 128, 0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i += 1) {
    const yy = rng() * 256;
    ctx.beginPath();
    ctx.moveTo(0, yy);
    ctx.lineTo(512, yy + (rng() - 0.5) * 8);
    ctx.stroke();
  }
  sprinkleGrain(ctx, 512, 256, 602, 0.045, 1100);
  return finalizeTex(c, 2, 1);
}

function buildHoodieTex(isDark = false) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = isDark ? '#0e7db8' : '#2db8f0';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle knit fleece chevrons
  ctx.strokeStyle = isDark ? 'rgba(6, 36, 64, 0.25)' : 'rgba(9, 70, 112, 0.15)';
  ctx.lineWidth = 1.6;
  for (let y = 0; y < 256; y += 12) {
    for (let x = 0; x < 256; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, y + 4);
      ctx.lineTo(x + 4, y);
      ctx.lineTo(x + 8, y + 4);
      ctx.stroke();
    }
  }
  if (isDark) {
    // Ribbed knit for cuffs / collar / pocket
    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x, 0, 2, 256);
      ctx.fillStyle = 'rgba(8,28,48,0.22)';
      ctx.fillRect(x + 4, 0, 3, 256);
    }
  } else {
    // Comic shoulder/hem double-stitch marks
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = 'rgba(245, 250, 255, 0.34)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 18);
    ctx.lineTo(256, 18);
    ctx.moveTo(0, 238);
    ctx.lineTo(256, 238);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  sprinkleGrain(ctx, 256, 256, isDark ? 702 : 701, 0.04, 900);
  return finalizeTex(c, 2, 2);
}

function buildJeansTex() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d3f75';
  ctx.fillRect(0, 0, 256, 256);

  // Diagonal indigo denim twill weave
  ctx.strokeStyle = 'rgba(155, 185, 255, 0.14)';
  ctx.lineWidth = 2;
  for (let i = -256; i < 512; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(12, 16, 36, 0.25)';
  ctx.lineWidth = 1.5;
  for (let i = -256; i < 512; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i + 3, 0);
    ctx.lineTo(i + 259, 256);
    ctx.stroke();
  }
  sprinkleGrain(ctx, 256, 256, 801, 0.05, 1000);
  return finalizeTex(c, 2, 2);
}

function buildHairTex() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1f1c38';
  ctx.fillRect(0, 0, 256, 256);

  // Sweeping comic ink hair strands
  ctx.strokeStyle = '#0e0c1b';
  ctx.lineWidth = 4;
  for (let x = 8; x < 256; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x - 10, 90, x + 12, 170, x - 4, 256);
    ctx.stroke();
  }
  // Subtle vertical strand sheen following hair locks (no horizontal zebra rings!)
  ctx.strokeStyle = 'rgba(120, 138, 240, 0.14)';
  ctx.lineWidth = 2.5;
  for (let x = 16; x < 256; x += 26) {
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.bezierCurveTo(x - 9, 92, x + 10, 168, x - 3, 244);
    ctx.stroke();
  }
  return finalizeTex(c, 1, 1);
}

function buildSkinTex() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f5c39c';
  ctx.fillRect(0, 0, 128, 128);
  // Barely-there warm risograph paper speck
  sprinkleGrain(ctx, 128, 128, 901, 0.025, 350);
  return finalizeTex(c, 1, 1);
}

function buildTvCabTex() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#383254';
  ctx.fillRect(0, 0, 256, 256);
  // Brushed bakelite horizontal lines
  for (let y = 0; y < 256; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(10,8,20,0.07)';
    ctx.fillRect(0, y, 256, 2);
  }
  drawHalftoneDots(ctx, 256, 256, 22, 1.8, 'rgba(14,10,24,0.12)', 0.5);
  sprinkleGrain(ctx, 256, 256, 1001, 0.022, 500);
  return finalizeTex(c, 1, 1);
}

function buildTvPanelTex() {
  const c = makeCanvas(256, 768);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#534978';
  ctx.fillRect(0, 0, 256, 768);
  sprinkleGrain(ctx, 256, 768, 1002, 0.025, 700);

  // Subtle brushed aluminum sheen border
  ctx.strokeStyle = '#140f24';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 752);
  ctx.strokeStyle = '#9aa3cc';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 220, 732);

  // Top retro badge
  ctx.fillStyle = '#151226';
  ctx.fillRect(28, 32, 200, 44);
  ctx.fillStyle = '#facc15';
  ctx.font = '900 24px "Archivo Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SLOP-TRON', 128, 55);

  // VHF dial ticks & label
  const drawTickRing = (cy, r, label) => {
    ctx.save();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i += 1) {
      const a = (i * Math.PI * 2) / 12;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.lineTo(128 + Math.cos(a) * (r + 12), cy + Math.sin(a) * (r + 12));
      ctx.stroke();
    }
    ctx.fillStyle = '#fde68a';
    ctx.font = '800 18px "JetBrains Mono", monospace';
    ctx.fillText(label, 128, cy + r + 32);
    ctx.restore();
  };
  drawTickRing(182, 74, 'VHF');
  drawTickRing(356, 60, 'UHF');

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillText('PWR', 128, 696);
  return finalizeTex(c, 1, 1, false);
}

function buildPosterMainTex() {
  const c = makeCanvas(512, 640);
  const ctx = c.getContext('2d');
  // Warm cream comic paper base
  ctx.fillStyle = '#fcf2d8';
  ctx.fillRect(0, 0, 512, 640);

  // Sunburst rays
  ctx.save();
  ctx.translate(256, 300);
  for (let i = 0; i < 14; i += 1) {
    const a0 = (i * Math.PI * 2) / 14;
    const a1 = a0 + Math.PI / 14;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 420, a0, a1);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#f59e0b' : '#ef4444';
    ctx.fill();
  }
  ctx.restore();

  drawHalftoneDots(ctx, 512, 640, 20, 4.2, 'rgba(120, 24, 30, 0.24)', 0.45);

  // Cream comic panel margin
  ctx.strokeStyle = '#fcf2d8';
  ctx.lineWidth = 36;
  ctx.strokeRect(18, 18, 476, 604);
  ctx.strokeStyle = '#120f1c';
  ctx.lineWidth = 10;
  ctx.strokeRect(36, 36, 440, 568);

  // Retro TV-head mascot silhouette
  ctx.save();
  ctx.translate(256, 315);
  ctx.strokeStyle = '#120f1c';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  // Antennas
  ctx.beginPath();
  ctx.moveTo(-25, -80); ctx.lineTo(-92, -165);
  ctx.moveTo(25, -80); ctx.lineTo(92, -165);
  ctx.stroke();
  ctx.fillStyle = '#fde047';
  ctx.beginPath(); ctx.arc(-92, -165, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(92, -165, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // TV Head box
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.roundRect(-122, -88, 244, 176, 26);
  ctx.fill();
  ctx.stroke();
  // Screen
  ctx.fillStyle = '#14122b';
  ctx.beginPath();
  ctx.roundRect(-96, -64, 152, 128, 14);
  ctx.fill();
  ctx.stroke();
  // Heroic mascot eyes & grin
  ctx.fillStyle = '#fde047';
  ctx.beginPath(); ctx.arc(-50, -14, 16, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(10, -14, 16, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#d4ff3f';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(-20, 14, 34, 0.15, Math.PI - 0.15);
  ctx.stroke();
  // Side dials
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#120f1c';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(88, -28, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(88, 24, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();

  // Bold comic header banner
  ctx.fillStyle = '#120f1c';
  ctx.fillRect(58, 56, 396, 86);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(50, 48, 396, 86);
  ctx.strokeStyle = '#120f1c';
  ctx.lineWidth = 7;
  ctx.strokeRect(50, 48, 396, 86);
  ctx.fillStyle = '#120f1c';
  ctx.font = '900 44px "Archivo Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CAPTAIN SLOP!', 248, 92);

  // Bottom strip
  ctx.fillStyle = '#120f1c';
  ctx.fillRect(58, 504, 396, 68);
  ctx.fillStyle = '#d4ff3f';
  ctx.font = '900 28px "Archivo Black", Impact, sans-serif';
  ctx.fillText('CH 01 · TONIGHT!', 256, 540);
  sprinkleGrain(ctx, 512, 640, 1101, 0.032, 1100);
  return finalizeTex(c, 1, 1, false);
}

function buildPosterBackTex() {
  const c = makeCanvas(512, 384);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 384);
  g.addColorStop(0, '#1e1b4b');
  g.addColorStop(1, '#7c2d6e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 384);

  // Graphic moon + halftone sky
  drawHalftoneDots(ctx, 512, 384, 18, 3.2, 'rgba(255, 224, 130, 0.20)', 0.35);
  ctx.fillStyle = '#fde68a';
  ctx.strokeStyle = '#120f1c';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(386, 116, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Skyline silhouette
  ctx.fillStyle = '#120f1c';
  ctx.fillRect(0, 270, 512, 120);
  ctx.fillRect(36, 200, 68, 80);
  ctx.fillRect(128, 170, 54, 110);
  ctx.fillRect(210, 210, 82, 70);
  ctx.fillRect(320, 182, 62, 98);
  ctx.fillRect(408, 220, 74, 60);

  // Lit windows
  ctx.fillStyle = '#fbbf24';
  [[52, 218], [76, 218], [146, 190], [146, 218], [234, 228], [338, 204]].forEach(([x, y]) => {
    ctx.fillRect(x, y, 14, 18);
  });

  // Comic banner
  ctx.fillStyle = '#fcf2d8';
  ctx.strokeStyle = '#120f1c';
  ctx.lineWidth = 8;
  ctx.fillRect(28, 28, 290, 92);
  ctx.strokeRect(28, 28, 290, 92);
  ctx.fillStyle = '#e11d48';
  ctx.font = '900 32px "Archivo Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LATE NIGHT', 173, 56);
  ctx.fillStyle = '#120f1c';
  ctx.fillText('LAUGHS!', 173, 94);

  // Outer comic border
  ctx.strokeStyle = '#fcf2d8';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 494, 366);
  ctx.strokeStyle = '#120f1c';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 476, 348);
  sprinkleGrain(ctx, 512, 384, 1102, 0.025, 800);
  return finalizeTex(c, 1, 1, false);
}

function buildPopcornTex() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fcf2d8';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 48) {
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(x, 0, 24, 256);
    ctx.fillStyle = '#140f1e';
    ctx.fillRect(x - 1, 0, 3, 256);
    ctx.fillRect(x + 23, 0, 3, 256);
  }
  ctx.fillStyle = '#fde047';
  ctx.strokeStyle = '#140f1e';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 128, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  return finalizeTex(c, 1, 1);
}

function buildBookTex(baseHex = '#e11d48') {
  const c = makeCanvas(128, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = 'rgba(255,248,225,0.85)';
  ctx.fillRect(0, 36, 128, 16);
  ctx.fillRect(0, 206, 128, 16);
  ctx.fillStyle = 'rgba(18,14,28,0.8)';
  ctx.fillRect(0, 34, 128, 4);
  ctx.fillRect(0, 52, 128, 4);
  ctx.fillRect(0, 204, 128, 4);
  ctx.fillRect(0, 222, 128, 4);
  sprinkleGrain(ctx, 128, 256, 1201, 0.05, 400);
  return finalizeTex(c, 1, 1);
}

function buildRemoteTex() {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d3247';
  ctx.fillRect(0, 0, 256, 512);
  drawHalftoneDots(ctx, 256, 512, 16, 1.8, 'rgba(14,12,26,0.28)', 0.5);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 228, 484);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('TV-SLOP', 128, 456);
  sprinkleGrain(ctx, 256, 512, 1301, 0.022, 400);
  return finalizeTex(c, 1, 1, false);
}

let _cachedComicPack = null;

export function createComicTexturePack() {
  if (_cachedComicPack) return _cachedComicPack;
  _cachedComicPack = {
    wall: buildWallTex(),
    floor: buildFloorTex(),
    rug: buildRugTex(),
    couch: buildCouchTex(),
    pillowMustard: buildPillowTex('#efb030', '#c26b14', 'zigzag'),
    pillowTeal: buildPillowTex('#2da8a4', '#165f66', 'dots'),
    credenza: buildCredenzaTex(),
    hoodie: buildHoodieTex(false),
    hoodieDark: buildHoodieTex(true),
    jeans: buildJeansTex(),
    hair: buildHairTex(),
    skin: buildSkinTex(),
    tvCab: buildTvCabTex(),
    tvPanel: buildTvPanelTex(),
    posterMain: buildPosterMainTex(),
    posterBack: buildPosterBackTex(),
    popcorn: buildPopcornTex(),
    bookRed: buildBookTex('#e11d48'),
    bookGold: buildBookTex('#d97706'),
    bookTeal: buildBookTex('#0d9488'),
    bookViolet: buildBookTex('#7c3aed'),
    remote: buildRemoteTex()
  };
  return _cachedComicPack;
}

export function pickComicTexture(meshName, matName, pack) {
  if (!pack) return null;
  const s = `${meshName || ''}`;
  if (/PosterArt/i.test(s) && !/BackPoster/i.test(s)) return { map: pack.posterMain, tintWhite: true };
  if (/BackPosterArt/i.test(s)) return { map: pack.posterBack, tintWhite: true };
  if (/TvSidePanel/i.test(s)) return { map: pack.tvPanel, tintWhite: true };
  if (/PopcornBucket/i.test(s)) return { map: pack.popcorn, tintWhite: true };
  if (/RugMain/i.test(s)) return { map: pack.rug, tintWhite: true };
  if (/RoomWall/i.test(s)) return { map: pack.wall, tintWhite: true };
  if (/FloorBase/i.test(s)) return { map: pack.floor, tintWhite: true };
  if (/Couch(Seat|Back|Arm|Base)/i.test(s)) return { map: pack.couch, tintWhite: true };
  if (/PillowMustard/i.test(s)) return { map: pack.pillowMustard, tintWhite: true };
  if (/PillowTeal/i.test(s)) return { map: pack.pillowTeal, tintWhite: true };
  if (/Credenza|CredDoor|TableTop|CoffeeTableTop|ShelfBoard/i.test(s)) return { map: pack.credenza, tintWhite: true };
  if (/HeroBody/i.test(s)) return { map: pack.hoodie, tintWhite: true };
  if (/HoodiePocket|HoodieHood|HoodieCollar|HeroCuff/i.test(s)) return { map: pack.hoodieDark, tintWhite: true };
  if (/HeroPants/i.test(s)) return { map: pack.jeans, tintWhite: true };
  if (/Hair|HeroHair/i.test(s)) return { map: pack.hair, tintWhite: true };
  if (/HeroHead|HeroNeck|HeroEar|HeroHand/i.test(s)) return { map: pack.skin, tintWhite: false };
  if (/TvCabMain/i.test(s)) return { map: pack.tvCab, tintWhite: true };
  if (/RemoteBody/i.test(s)) return { map: pack.remote, tintWhite: true };
  if (/Book_0/i.test(s)) return { map: pack.bookRed, tintWhite: true };
  if (/Book_1/i.test(s)) return { map: pack.bookGold, tintWhite: true };
  if (/Book_2/i.test(s)) return { map: pack.bookTeal, tintWhite: true };
  if (/Book_3/i.test(s)) return { map: pack.bookViolet, tintWhite: true };
  if (/Mat_HoodieDark/i.test(matName || '')) return { map: pack.hoodieDark, tintWhite: true };
  return null;
}

/* SkinnedMesh-safe Three.js r170 MeshToonMaterial shader patch:
 *   - Keeps ALL skinning includes untouched
 *   - Shares exactly 2 compiled WebGL programs (skinned vs static) via uComicParams uniform
 *   - Adds 30° Ben-Day halftone dots in mid-shadow luminance
 *   - Adds diagonal comic ink cross-hatching (///) in deep crevices
 *   - Shifts deep shadows slightly cool purple-indigo
 *   - Adds crisp cel-stepped Fresnel rim highlight
 *   - Adds subtle newsprint risograph paper grain
 */
export function upgradeToComicToonMaterial(mat, meshName, texPack, isSkinned = false) {
  if (!mat || !mat.isMeshToonMaterial) return mat;

  const picked = pickComicTexture(meshName, mat.name, texPack);
  if (picked && picked.map) {
    mat.map = picked.map;
    if (picked.tintWhite) mat.color.setHex(0xffffff);
  }

  const isSkin = /HeroHead|HeroNeck|HeroEar|HeroNose|HeroHand|LidTop/i.test(meshName || '');
  const isPoster = /PosterArt|BackPosterArt|TvSidePanel/i.test(meshName || '');
  const dotStrength = isPoster ? 0.04 : (isSkin ? 0.065 : 0.145);
  const hatchStrength = isPoster ? 0.0 : (isSkin ? 0.03 : 0.11);
  const rimStrength = isSkin ? 0.22 : (/RoomWall|Floor|Ceiling|Rug/i.test(meshName || '') ? 0.0 : 0.26);
  const uComicParams = { value: new THREE.Vector3(dotStrength, hatchStrength, rimStrength) };

  mat.customProgramCacheKey = () => `tvslop-comic-toon-v91-${isSkinned ? 'sk' : 'st'}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uComicParams = uComicParams;
    // Only touch fragment shader — vertex shader skinning chain stays 100% verbatim!
    shader.fragmentShader = 'uniform vec3 uComicParams;\n' + shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      {
        vec3 cDiff = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
        float cLum = dot(cDiff, vec3(0.299, 0.587, 0.114));

        // 30-degree rotated screen-space Ben-Day halftone grid
        vec2 hRot = mat2(0.866, -0.5, 0.5, 0.866) * gl_FragCoord.xy;
        vec2 hCell = fract(hRot / 6.5) - 0.5;
        float hDot = 1.0 - smoothstep(0.18, 0.27, length(hCell));
        float midMask = smoothstep(0.14, 0.24, cLum) * (1.0 - smoothstep(0.46, 0.58, cLum));
        float halftone = hDot * midMask * uComicParams.x;

        // Diagonal comic ink cross-hatching (///) inside deep shadow crevices
        float diagA = step(0.80, fract((gl_FragCoord.x + gl_FragCoord.y) / 7.0));
        float deepMask = 1.0 - smoothstep(0.11, 0.21, cLum);
        float hatch = diagA * deepMask * uComicParams.y;

        // Cool purple-indigo shadow shift (zero muddy grey shadows)
        vec3 coolTint = vec3(0.84, 0.78, 1.12);
        reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse * coolTint, reflectedLight.directDiffuse, smoothstep(0.18, 0.30, cLum));

        // Subtle risograph newsprint grain
        float grain = (fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.014;

        // Crisp cel-stepped Fresnel rim pop
        vec3 cN = normalize(normal);
        vec3 cV = normalize(vViewPosition);
        float rimRaw = pow(1.0 - clamp(dot(cN, cV), 0.0, 1.0), 3.1);
        float rimStep = smoothstep(0.46, 0.52, rimRaw) * uComicParams.z;
        vec3 rimCol = vec3(0.99, 0.89, 0.68);

        reflectedLight.directDiffuse *= (1.0 - halftone - hatch);
        reflectedLight.directDiffuse += rimCol * rimStep + vec3(grain);
      }`
    );
  };
  mat.needsUpdate = true;
  return mat;
}
