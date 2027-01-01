/* Party Pack Bend — Pure JS QR Code Encoder (Byte mode, V1-V4, ECC L, GF(256)) */
import { el, svgEl } from './dom.js';

const QR_VERSIONS = [
  null,
  { ver: 1, size: 21, dataBytes: 19, ecBytes: 7,  maxBytes: 17, align: [] },
  { ver: 2, size: 25, dataBytes: 34, ecBytes: 10, maxBytes: 32, align: [6, 18] },
  { ver: 3, size: 29, dataBytes: 55, ecBytes: 15, maxBytes: 53, align: [6, 22] },
  { ver: 4, size: 33, dataBytes: 80, ecBytes: 20, maxBytes: 78, align: [6, 26] }
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < ecCount - 1; j++) rem[j] = rem[j + 1];
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function qrFormatBits(mask) {
  // ECC Level L = 0b01; BCH(15,5) generator = 0x537; XOR mask = 0x5412
  const data = (0b01 << 3) | (mask & 7);
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function qrMaskFn(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function qrPenalty(grid, size) {
  let score = 0;
  // Rule 1: runs of 5+
  for (let r = 0; r < size; r++) {
    let run = 1;
    for (let c = 1; c < size; c++) {
      if (grid[r][c] === grid[r][c - 1]) {
        run++;
      } else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let c = 0; c < size; c++) {
    let run = 1;
    for (let r = 1; r < size; r++) {
      if (grid[r][c] === grid[r - 1][c]) {
        run++;
      } else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = grid[r][c];
      if (grid[r][c + 1] === v && grid[r + 1][c] === v && grid[r + 1][c + 1] === v) {
        score += 3;
      }
    }
  }
  // Rule 3: finder-like patterns
  const patA = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const patB = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - 11; c++) {
      let mA = true;
      let mB = true;
      for (let k = 0; k < 11; k++) {
        const val = grid[r][c + k] ? 1 : 0;
        if (val !== patA[k]) mA = false;
        if (val !== patB[k]) mB = false;
      }
      if (mA || mB) score += 40;
    }
  }
  for (let c = 0; c < size; c++) {
    for (let r = 0; r <= size - 11; r++) {
      let mA = true;
      let mB = true;
      for (let k = 0; k < 11; k++) {
        const val = grid[r + k][c] ? 1 : 0;
        if (val !== patA[k]) mA = false;
        if (val !== patB[k]) mB = false;
      }
      if (mA || mB) score += 40;
    }
  }
  // Rule 4: dark ratio balance
  let dark = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) if (grid[r][c]) dark++;
  }
  const pct = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

function encodeQRMatrix(text) {
  const bytes = new TextEncoder().encode(text);
  let info = null;
  for (let v = 1; v <= 4; v++) {
    if (bytes.length <= QR_VERSIONS[v].maxBytes) {
      info = QR_VERSIONS[v];
      break;
    }
  }
  if (!info) return null;

  // Bit buffer: mode 0100 + 8-bit length + bytes + terminator + pad
  const bits = [];
  const pushBits = (val, count) => {
    for (let i = count - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
  const maxDataBits = info.dataBytes * 8;
  const term = Math.min(4, maxDataBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords = new Uint8Array(info.dataBytes);
  let idx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataCodewords[idx++] = b;
  }
  const pads = [0xec, 0x11];
  let pIdx = 0;
  while (idx < info.dataBytes) {
    dataCodewords[idx++] = pads[pIdx % 2];
    pIdx++;
  }

  const ecCodewords = rsEncode(dataCodewords, info.ecBytes);
  const allBits = [];
  for (let i = 0; i < dataCodewords.length; i++) {
    for (let b = 7; b >= 0; b--) allBits.push((dataCodewords[i] >>> b) & 1);
  }
  for (let i = 0; i < ecCodewords.length; i++) {
    for (let b = 7; b >= 0; b--) allBits.push((ecCodewords[i] >>> b) & 1);
  }

  const size = info.size;
  const base = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunc = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunc = (r, c, val) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      base[r][c] = !!val;
      isFunc[r][c] = true;
    }
  };

  const drawFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inOuter && (
          dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
        );
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  for (const ar of info.align) {
    for (const ac of info.align) {
      if ((ar < 9 && ac < 9) || (ar < 9 && ac > size - 10) || (ar > size - 10 && ac < 9)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFunc(ar + dr, ac + dc, dark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Reserve format info strips
  for (let i = 0; i <= 8; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    if (i < 7) setFunc(size - 1 - i, 8, false);
  }
  // Dark module
  setFunc(size - 8, 8, true);

  // Place data bits in zig-zag order
  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--; // Skip vertical timing column
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let offset = 0; offset < 2; offset++) {
        const c = col - offset;
        if (!isFunc[r][c]) {
          base[r][c] = bitIdx < allBits.length ? allBits[bitIdx++] === 1 : false;
        }
      }
    }
    upward = !upward;
  }

  const writeFormat = (grid, mask) => {
    const fmt = qrFormatBits(mask);
    for (let i = 0; i <= 5; i++) grid[i][8] = Boolean((fmt >>> i) & 1);
    grid[7][8] = Boolean((fmt >>> 6) & 1);
    grid[8][8] = Boolean((fmt >>> 7) & 1);
    grid[8][7] = Boolean((fmt >>> 8) & 1);
    for (let i = 9; i < 15; i++) grid[8][14 - i] = Boolean((fmt >>> i) & 1);

    for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = Boolean((fmt >>> i) & 1);
    for (let i = 8; i < 15; i++) grid[size - 15 + i][8] = Boolean((fmt >>> i) & 1);
  };

  let bestGrid = null;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    const candidate = base.map((row, r) =>
      row.map((val, c) => (isFunc[r][c] ? val : (qrMaskFn(m, r, c) ? !val : val)))
    );
    writeFormat(candidate, m);
    const sc = qrPenalty(candidate, size);
    if (sc < bestScore) {
      bestScore = sc;
      bestGrid = candidate;
    }
  }
  return bestGrid;
}

export function buildQrSvg(url, label) {
  const grid = encodeQRMatrix(url);
  if (!grid) {
    return el('div', { class: 'muted', text: url });
  }
  const quiet = 4;
  const size = grid.length;
  const total = size + quiet * 2;
  let d = '';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c]) {
        d += `M${c + quiet},${r + quiet}h1v1h-1z`;
      }
    }
  }
  return svgEl('svg', {
    viewBox: `0 0 ${total} ${total}`,
    role: 'img',
    'aria-label': label,
    'shape-rendering': 'crispEdges'
  },
    svgEl('rect', { width: total, height: total, fill: '#ffffff' }),
    svgEl('path', { d, fill: '#11100f' })
  );
}
