/* Party Pack Bend — Custom SVG Wordmarks, Crests, Icons & Motifs */
import { asStr, svgEl } from './dom.js';

let logoSvgUid = 0;

export function buildPackCrestSvg(lang = 'en') {
  const uid = ++logoSvgUid;
  const label = 'TV SLOP';
  const gradId = `crest-grad-${uid}`;
  const tvScreenId = `crest-scr-${uid}`;
  void lang;
  return svgEl('svg', {
    viewBox: '0 0 210 52',
    width: 210,
    height: 52,
    class: 'pack-crest-svg',
    role: 'img',
    'aria-label': label
  },
    svgEl('defs', null,
      svgEl('linearGradient', { id: gradId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#fffaf0' }),
        svgEl('stop', { offset: '48%', 'stop-color': '#fde047' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#f04e23' })
      ),
      svgEl('linearGradient', { id: tvScreenId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#d4ff3f' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#65a30d' })
      )
    ),
    svgEl('g', { transform: 'translate(4 6)' },
      svgEl('line', { x1: 16, y1: 11, x2: 8, y2: 2, stroke: '#fde047', 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
      svgEl('line', { x1: 20, y1: 11, x2: 29, y2: 2, stroke: '#fde047', 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
      svgEl('circle', { cx: 8, cy: 2, r: 2.2, fill: '#d4ff3f' }),
      svgEl('circle', { cx: 29, cy: 2, r: 2.2, fill: '#f04e23' }),
      svgEl('rect', { x: 2, y: 11, width: 34, height: 26, rx: 6, fill: '#181614', stroke: '#070606', 'stroke-width': 2.4 }),
      svgEl('rect', { x: 6, y: 15, width: 20, height: 18, rx: 3, fill: `url(#${tvScreenId})`, stroke: '#070606', 'stroke-width': 1.4 }),
      svgEl('line', { x1: 8, y1: 19, x2: 24, y2: 19, stroke: 'rgba(255,255,255,0.45)', 'stroke-width': 1.6, 'stroke-linecap': 'round' }),
      svgEl('circle', { cx: 31, cy: 19.5, r: 2, fill: '#f04e23' }),
      svgEl('circle', { cx: 31, cy: 27, r: 2, fill: '#fde047' }),
      svgEl('line', { x1: 10, y1: 37, x2: 7, y2: 41, stroke: '#070606', 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
      svgEl('line', { x1: 28, y1: 37, x2: 31, y2: 41, stroke: '#070606', 'stroke-width': 2.6, 'stroke-linecap': 'round' })
    ),
    svgEl('text', {
      x: 50,
      y: 37,
      'font-family': "'Luckiest Guy', 'Fredoka', sans-serif",
      'font-size': 33,
      'letter-spacing': 1.4,
      fill: '#070606',
      transform: 'translate(2.4 2.4)'
    }, label),
    svgEl('text', {
      x: 50,
      y: 37,
      'font-family': "'Luckiest Guy', 'Fredoka', sans-serif",
      'font-size': 33,
      'letter-spacing': 1.4,
      fill: `url(#${gradId})`,
      stroke: '#070606',
      'stroke-width': 4.2,
      'paint-order': 'stroke',
      'stroke-linejoin': 'round'
    }, label)
  );
}

export function buildGameLogoSvg(gid, lang = 'en', compact = false) {
  const uid = ++logoSvgUid;
  const isEs = lang === 'es';
  const g = `gl-${gid}-${uid}`;
  const cls = `game-logo-svg game-logo-${gid}${compact ? ' is-compact' : ''}`;
  const SPECS = {
    quip_clash: {
      en: 'QUIP CLASH', es: 'DUELO DE INGENIO',
      font: "'Luckiest Guy', sans-serif", szEn: 52, szEs: 36, tilt: -2,
      c1: '#fff3a0', c2: '#fbbf24', c3: '#f97316', ink: '#181330', shadow: '#0d091b',
      bg: () => [
        svgEl('polygon', { points: '24,48 56,18 96,26 124,10 176,22 210,8 258,22 308,10 342,26 394,16 378,52 396,76 332,74 282,88 228,74 172,88 124,72 62,84 44,58', fill: '#ef4444', stroke: '#181330', 'stroke-width': 4, 'stroke-linejoin': 'round' }),
        svgEl('path', { d: 'M30,44 Q28,18 68,18 L112,18 L86,52 Z', fill: '#38bdf8', stroke: '#181330', 'stroke-width': 3, opacity: 0.9 }),
        svgEl('path', { d: 'M390,48 Q392,78 348,78 L312,78 L338,42 Z', fill: '#fde047', stroke: '#181330', 'stroke-width': 3, opacity: 0.9 })
      ]
    },
    bluffalo: {
      en: 'BLUFFALO', es: 'BÚFALO MENTIRAS',
      font: "'Shrikhand', serif", szEn: 54, szEs: 36, tilt: 0,
      c1: '#fef3c7', c2: '#fb923c', c3: '#e11d48', ink: '#2d0a1e', shadow: '#160410',
      bg: () => [
        svgEl('rect', { x: 26, y: 14, width: 368, height: 68, rx: 34, fill: '#4c0519', stroke: '#fbbf24', 'stroke-width': 4 }),
        svgEl('line', { x1: 48, y1: 24, x2: 372, y2: 24, stroke: '#fde68a', 'stroke-width': 2, 'stroke-dasharray': '8 8', opacity: 0.75 }),
        svgEl('line', { x1: 48, y1: 72, x2: 372, y2: 72, stroke: '#fde68a', 'stroke-width': 2, 'stroke-dasharray': '8 8', opacity: 0.75 }),
        svgEl('polygon', { points: '48,48 56,40 64,48 56,56', fill: '#fde047', stroke: '#2d0a1e', 'stroke-width': 2 }),
        svgEl('polygon', { points: '356,48 364,40 372,48 364,56', fill: '#fde047', stroke: '#2d0a1e', 'stroke-width': 2 })
      ]
    },
    doodle_duel: {
      en: 'DOODLE DUEL', es: 'DUELO GARABATOS',
      font: "'Bangers', sans-serif", szEn: 60, szEs: 46, tilt: -3,
      c1: '#fef08a', c2: '#facc15', c3: '#f97316', ink: '#0a0a0a', shadow: '#0284c7',
      bg: () => [
        svgEl('polygon', { points: '14,48 52,20 74,34 114,8 148,26 196,4 236,24 294,6 322,28 372,10 384,36 410,50 372,72 350,86 298,74 256,92 204,76 150,90 108,74 58,86 42,64', fill: '#22d3ee', stroke: '#0a0a0a', 'stroke-width': 4, 'stroke-linejoin': 'miter' }),
        svgEl('path', { d: 'M14,72 L46,34 M374,72 L406,34', stroke: '#f43f5e', 'stroke-width': 4.5, 'stroke-linecap': 'round', opacity: 0.78 })
      ]
    },
    vibe_scale: {
      en: 'VIBE SCALE', es: 'ESCALA DE VIBRA',
      font: "'Boogaloo', sans-serif", szEn: 56, szEs: 42, tilt: 0,
      c1: '#a7f3d0', c2: '#2dd4bf', c3: '#d4ff3f', ink: '#0f172a', shadow: '#042f2e',
      bg: () => [
        svgEl('path', { d: 'M46,78 A164,62 0 0 1 374,78', fill: '#134e4a', stroke: '#f4f7f2', 'stroke-width': 2.6 }),
        svgEl('path', { d: 'M72,72 A138,48 0 0 1 178,28', fill: 'none', stroke: '#f04e23', 'stroke-width': 9 }),
        svgEl('path', { d: 'M182,27 A138,48 0 0 1 242,27', fill: 'none', stroke: '#facc15', 'stroke-width': 9 }),
        svgEl('path', { d: 'M246,28 A138,48 0 0 1 348,72', fill: 'none', stroke: '#22c55e', 'stroke-width': 9 })
      ]
    },
    slide_sabotage: {
      en: 'SLIDE SABOTAGE', es: 'SABOTAJE DIAPOS',
      font: "'Archivo Black', sans-serif", szEn: 36, szEs: 36, tilt: -1,
      c1: '#ffffff', c2: '#bae6fd', c3: '#38bdf8', ink: '#0f172a', shadow: '#1e293b',
      bg: () => {
        const elems = [
          svgEl('polygon', { points: '24,18 398,10 388,82 14,88', fill: '#0f172a', stroke: '#38bdf8', 'stroke-width': 3.5 }),
          svgEl('polygon', { points: '356,14 374,14 362,40 378,40 344,76 352,48 338,48', fill: '#facc15', opacity: 0.9 })
        ];
        if (!compact) {
          elems.push(
            svgEl('rect', { x: 28, y: 8, width: 78, height: 22, rx: 5, fill: '#ef4444' }),
            svgEl('text', { x: 67, y: 23, 'text-anchor': 'middle', 'font-family': "'Space Mono', monospace", 'font-size': 12, 'font-weight': 700, fill: '#fff' }, isEs ? 'EN VIVO' : 'ON AIR')
          );
        }
        return elems;
      }
    },
    clue_babble: {
      en: 'CLUE BABBLE', es: 'CHARLA DE PISTAS',
      font: "'Patrick Hand', cursive", szEn: 52, szEs: 40, tilt: 1.5,
      c1: '#fffbeb', c2: '#fde68a', c3: '#fb923c', ink: '#292524', shadow: '#78350f',
      bg: () => [
        svgEl('rect', { x: 24, y: 16, width: 170, height: 64, rx: 8, fill: '#fde68a', stroke: '#292524', 'stroke-width': 3.5, transform: 'rotate(-2 109 48)' }),
        svgEl('rect', { x: 198, y: 14, width: 196, height: 64, rx: 8, fill: '#99f6e4', stroke: '#292524', 'stroke-width': 3.5, transform: 'rotate(1.8 296 46)' }),
        svgEl('circle', { cx: 44, cy: 26, r: 6, fill: '#ef4444', stroke: '#292524', 'stroke-width': 2 }),
        svgEl('circle', { cx: 374, cy: 24, r: 6, fill: '#f59e0b', stroke: '#292524', 'stroke-width': 2 })
      ]
    },
    flea_market: {
      en: 'FLEA MARKET', es: 'MERCADO LOCO',
      font: "'Rye', serif", szEn: 38, szEs: 36, tilt: 0, sw: 6.2,
      c1: '#fffbeb', c2: '#fcd34d', c3: '#f59e0b', ink: '#450a0a', shadow: '#2d0606',
      bg: () => [
        svgEl('polygon', { points: '8,28 38,48 8,70 42,70 42,28', fill: '#991b1b', stroke: '#fde047', 'stroke-width': 2 }),
        svgEl('polygon', { points: '412,28 382,48 412,70 378,70 378,28', fill: '#991b1b', stroke: '#fde047', 'stroke-width': 2 }),
        svgEl('rect', { x: 34, y: 14, width: 352, height: 68, rx: 10, fill: '#7f1d1d', stroke: '#fbbf24', 'stroke-width': 4 }),
        svgEl('path', { d: 'M34,26 Q64,8 94,26 Q124,8 154,26 Q184,8 214,26 Q244,8 274,26 Q304,8 334,26 Q360,10 386,26', fill: 'none', stroke: '#fef08a', 'stroke-width': 2.5 })
      ]
    },
    housemate_chaos: {
      en: 'HOUSEMATE CHAOS', es: 'CAOS DE ROOMIES',
      font: "'Righteous', sans-serif", szEn: 36, szEs: 36, tilt: 0,
      c1: '#fdf2f8', c2: '#f472b6', c3: '#22d3ee', ink: '#1e1b4b', shadow: '#0f0a2e',
      bg: () => [
        svgEl('rect', { x: 18, y: 14, width: 384, height: 68, rx: 34, fill: '#1e1b4b', stroke: '#f472b6', 'stroke-width': 4 }),
        svgEl('rect', { x: 24, y: 20, width: 372, height: 56, rx: 28, fill: 'none', stroke: '#22d3ee', 'stroke-width': 2, opacity: 0.78 }),
        svgEl('circle', { cx: 46, cy: 34, r: 6.5, fill: '#ef4444' })
      ]
    },
    sort_sprint: {
      en: 'SORT SPRINT', es: 'CARRERA ORDEN',
      font: "'Bungee Shade', sans-serif", szEn: 34, szEs: 31, tilt: 0,
      c1: '#67e8f9', c2: '#facc15', c3: '#fb923c', ink: '#0f172a', shadow: '#020617',
      bg: () => [
        svgEl('polygon', { points: '12,48 44,14 376,14 408,48 376,82 44,82', fill: '#1e293b', stroke: '#facc15', 'stroke-width': 4, 'stroke-linejoin': 'round' }),
        svgEl('path', { d: 'M32,14 L48,14 L26,48 L48,82 L32,82 L12,48 Z', fill: '#facc15' }),
        svgEl('path', { d: 'M388,14 L372,14 L394,48 L372,82 L388,82 L408,48 Z', fill: '#facc15' })
      ]
    },
    chores_from_hell: {
      en: 'CHORES FROM HELL', es: 'TAREAS DEL CAOS',
      font: "'Emilys Candy', serif", szEn: 36, szEs: 36, tilt: -1, sw: 6.2,
      c1: '#fef08a', c2: '#fb923c', c3: '#ef4444', ink: '#290d0a', shadow: '#1c0605',
      bg: () => [
        svgEl('path', { d: 'M140,26 L124,4 L162,18 Z M280,26 L296,4 L258,18 Z', fill: '#dc2626', stroke: '#290d0a', 'stroke-width': 3 }),
        svgEl('rect', { x: 20, y: 18, width: 380, height: 62, rx: 18, fill: '#450a0a', stroke: '#fde047', 'stroke-width': 3.5 }),
        svgEl('circle', { cx: 38, cy: 49, r: 5, fill: '#facc15' }),
        svgEl('circle', { cx: 382, cy: 49, r: 5, fill: '#facc15' })
      ]
    },
    dream_deck: {
      en: 'DREAM DECK', es: 'BARAJA DE SUEÑOS',
      font: "'Cinzel Decorative', serif", szEn: 41, szEs: 29, tilt: 0, sw: 6.2,
      c1: '#fefce8', c2: '#f5d061', c3: '#d4a24c', ink: '#140b2e', shadow: '#090418',
      bg: () => [
        svgEl('ellipse', { cx: 210, cy: 48, rx: 188, ry: 36, fill: '#1e1042', stroke: '#e8b954', 'stroke-width': 3 }),
        svgEl('path', { d: 'M52,32 A16,16 0 1,0 52,64 A12,12 0 1,1 52,32 Z', fill: '#f5c96b' }),
        svgEl('path', { d: 'M370,34 L374,44 L384,48 L374,52 L370,62 L366,52 L356,48 L366,44 Z', fill: '#fde68a' })
      ]
    },
    maraton: {
      en: 'MARATÓN', es: 'MARATÓN',
      font: "'Luckiest Guy', sans-serif", szEn: 50, szEs: 50, tilt: 0,
      c1: '#fef08a', c2: '#f59e0b', c3: '#ec4899', ink: '#1b0f2e', shadow: '#0e061c',
      bg: () => {
        const flags = [];
        const cols = ['#ec4899', '#f59e0b', '#06b6d4', '#84cc16', '#f97316', '#a855f7'];
        for (let i = 0; i < 10; i++) {
          const x = 36 + i * 35;
          flags.push(svgEl('polygon', { points: `${x},4 ${x + 32},4 ${x + 16},24`, fill: cols[i % cols.length], stroke: '#1b0f2e', 'stroke-width': 1.8 }));
        }
        const checks = [
          svgEl('rect', { x: 46, y: 64, width: 336, height: 10, fill: '#1b0f2e', stroke: '#1b0f2e', 'stroke-width': 1 })
        ];
        for (let i = 0; i < 14; i++) {
          checks.push(svgEl('rect', { x: 46 + i * 24, y: 64, width: 12, height: 5, fill: i % 2 === 0 ? '#ffffff' : '#1b0f2e' }));
          checks.push(svgEl('rect', { x: 58 + i * 24, y: 64, width: 12, height: 5, fill: i % 2 === 0 ? '#1b0f2e' : '#ffffff' }));
          checks.push(svgEl('rect', { x: 46 + i * 24, y: 69, width: 12, height: 5, fill: i % 2 === 0 ? '#1b0f2e' : '#ffffff' }));
          checks.push(svgEl('rect', { x: 58 + i * 24, y: 69, width: 12, height: 5, fill: i % 2 === 0 ? '#ffffff' : '#1b0f2e' }));
        }
        return [
          ...flags,
          svgEl('rect', { x: 30, y: 14, width: 360, height: 48, rx: 12, fill: '#2e1065', stroke: '#fde047', 'stroke-width': 4 }),
          ...checks
        ];
      }
    }
  };
  const spec = SPECS[gid] || SPECS.quip_clash;
  const label = spec.en;
  const fontSize = spec.szEn;
  const textY = gid === 'maraton' ? 54 : 63;
  const strokeW = spec.sw || 5.5;
  const transform = spec.tilt ? `rotate(${spec.tilt} 210 48)` : null;
  const nodes = [
    svgEl('defs', null,
      svgEl('linearGradient', { id: g, x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': spec.c1 }),
        svgEl('stop', { offset: '55%', 'stop-color': spec.c2 }),
        svgEl('stop', { offset: '100%', 'stop-color': spec.c3 })
      )
    ),
    svgEl('g', { transform },
      ...spec.bg(),
      svgEl('text', {
        x: 210,
        y: textY,
        'text-anchor': 'middle',
        'font-family': spec.font,
        'font-size': fontSize,
        'letter-spacing': 1,
        fill: spec.shadow,
        transform: 'translate(3.5 3.5)'
      }, label),
      svgEl('text', {
        x: 210,
        y: textY,
        'text-anchor': 'middle',
        'font-family': spec.font,
        'font-size': fontSize,
        'letter-spacing': 1,
        fill: `url(#${g})`,
        stroke: spec.ink,
        'stroke-width': strokeW,
        'paint-order': 'stroke',
        'stroke-linejoin': 'round'
      }, label)
    )
  ];
  if (gid === 'maraton' && !compact) {
    nodes.push(
      svgEl('rect', {
        x: 112,
        y: 78,
        width: 196,
        height: 16,
        rx: 8,
        fill: '#1b0f2e',
        stroke: '#fde047',
        'stroke-width': 1.2
      }),
      svgEl('text', {
        x: 210,
        y: 89.5,
        'text-anchor': 'middle',
        'font-family': "'Space Mono', monospace",
        'font-size': 9.5,
        'font-weight': 700,
        'letter-spacing': 1.4,
        fill: '#fef08a'
      }, isEs ? 'CARRERA DE 42 KM' : '42 KM TRIVIA RACE')
    );
  }
  return svgEl('svg', {
    viewBox: '0 0 420 96',
    width: 420,
    height: 96,
    class: cls,
    role: 'img',
    'aria-label': label
  }, ...nodes);
}

export function buildComicBurstSvg(label, variant = 'pow', extraCls = '') {
  const fills = {
    pow: { outer: '#facc15', inner: '#ef4444', ink: '#11100f', txt: '#ffffff' },
    ko: { outer: '#ef4444', inner: '#fde047', ink: '#11100f', txt: '#11100f' },
    zap: { outer: '#22d3ee', inner: '#facc15', ink: '#11100f', txt: '#11100f' },
    sweep: { outer: '#d4ff3f', inner: '#f97316', ink: '#11100f', txt: '#ffffff' }
  };
  const pal = fills[variant] || fills.pow;
  const txt = asStr(label);
  return svgEl('svg', {
    viewBox: '0 0 110 64',
    class: `comic-burst-svg is-${variant} ${extraCls}`.trim(),
    role: 'img',
    'aria-label': txt
  },
    svgEl('polygon', {
      points: '55,3 69,18 96,10 88,30 108,38 85,48 92,62 63,54 50,63 38,50 10,58 22,40 2,28 28,22 22,6 45,16',
      fill: pal.outer,
      stroke: pal.ink,
      'stroke-width': 3,
      'stroke-linejoin': 'round'
    }),
    svgEl('polygon', {
      points: '55,11 66,22 86,16 80,31 94,37 78,44 82,53 62,48 52,55 42,45 22,50 30,37 16,30 35,25 32,14 48,21',
      fill: pal.inner
    }),
    svgEl('text', {
      x: 55,
      y: 38,
      'text-anchor': 'middle',
      'font-family': "'Bangers', 'Luckiest Guy', sans-serif",
      'font-size': txt.length > 6 ? 15 : 20,
      'letter-spacing': 0.8,
      fill: pal.txt,
      stroke: pal.ink,
      'stroke-width': 3.5,
      'paint-order': 'stroke'
    }, txt)
  );
}

export function buildVsBoltSvg(label = 'VS') {
  return svgEl('svg', {
    viewBox: '0 0 88 96',
    class: 'gs-vs-bolt',
    'aria-hidden': 'true'
  },
    svgEl('polygon', {
      points: '54,6 18,52 43,52 34,92 72,42 46,42',
      fill: '#070606',
      transform: 'translate(3 4)'
    }),
    svgEl('polygon', {
      points: '54,6 18,52 43,52 34,92 72,42 46,42',
      fill: '#f7b731',
      stroke: '#070606',
      'stroke-width': 4,
      'stroke-linejoin': 'round'
    }),
    svgEl('circle', {
      cx: 44,
      cy: 48,
      r: 22,
      fill: '#070606',
      stroke: '#d4ff3f',
      'stroke-width': 3.5
    }),
    svgEl('text', {
      x: 44,
      y: 54,
      'text-anchor': 'middle',
      fill: '#d4ff3f',
      'font-family': 'Arial Black, Helvetica Neue, sans-serif',
      'font-size': 18,
      'font-weight': 900,
      'letter-spacing': '0.04em'
    }, asStr(label, 'VS'))
  );
}

export function gameIconSvg(id) {
  const base = {
    viewBox: '0 0 24 24',
    class: 'game-svg-icon',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 2.1,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true'
  };
  switch (id) {
    case 'quip_clash':
      return svgEl('svg', base,
        svgEl('path', { d: 'M4 5h10v7H8l-4 3V5z' }),
        svgEl('path', { d: 'M11 12h9v6h-3l-3 2.5V18h-3' }));
    case 'bluffalo':
      return svgEl('svg', base,
        svgEl('path', { d: 'M4 8c0-2 2-3 4-3h8c2 0 4 1 4 3' }),
        svgEl('path', { d: 'M7 9l-2 9h14l-2-9' }),
        svgEl('circle', { cx: 10, cy: 13, r: 1, fill: 'currentColor' }),
        svgEl('circle', { cx: 14, cy: 13, r: 1, fill: 'currentColor' }));
    case 'doodle_duel':
      return svgEl('svg', base,
        svgEl('path', { d: 'M4 20l4-1 11-11-3-3L5 16l-1 4z' }),
        svgEl('path', { d: 'M13.5 6.5l3 3' }),
        svgEl('path', { d: 'M15 20l5-5' }));
    case 'vibe_scale':
      return svgEl('svg', base,
        svgEl('path', { d: 'M4 17a8 8 0 0 1 16 0' }),
        svgEl('path', { d: 'M12 17l4.5-6' }),
        svgEl('circle', { cx: 12, cy: 17, r: 1.5, fill: 'currentColor' }));
    case 'slide_sabotage':
      return svgEl('svg', base,
        svgEl('rect', { x: 3, y: 4, width: 18, height: 12, rx: 1.5 }),
        svgEl('path', { d: 'M12 16v4M8 20h8M12 7l-2.5 4h3l-1 3 3-4.5h-2.8L12 7z' }));
    case 'clue_babble':
      return svgEl('svg', base,
        svgEl('rect', { x: 3, y: 4, width: 7, height: 7, rx: 1 }),
        svgEl('rect', { x: 14, y: 4, width: 7, height: 7, rx: 1 }),
        svgEl('rect', { x: 3, y: 14, width: 18, height: 6, rx: 1 }),
        svgEl('path', { d: 'M7 17h10' }));
    case 'flea_market':
      return svgEl('svg', base,
        svgEl('path', { d: 'M3 12l9-9h7a2 2 0 0 1 2 2v7l-9 9-9-9z' }),
        svgEl('circle', { cx: 16.5, cy: 7.5, r: 1.4, fill: 'currentColor' }));
    case 'housemate_chaos':
      return svgEl('svg', base,
        svgEl('path', { d: 'M3 11l9-7 9 7' }),
        svgEl('path', { d: 'M5 10v10h14V10' }),
        svgEl('path', { d: 'M12 11l-1.8 3h3.6L12 17' }));
    case 'sort_sprint':
      return svgEl('svg', base,
        svgEl('rect', { x: 4, y: 14, width: 4, height: 6, rx: 0.5 }),
        svgEl('rect', { x: 10, y: 9, width: 4, height: 11, rx: 0.5 }),
        svgEl('rect', { x: 16, y: 4, width: 4, height: 16, rx: 0.5 }));
    case 'dream_deck':
      return svgEl('svg', base,
        svgEl('rect', { x: 5, y: 3, width: 14, height: 18, rx: 2 }),
        svgEl('path', { d: 'M13.5 8.5a3.8 3.8 0 1 0 0 6.5 3.1 3.1 0 1 1 0-6.5z', fill: 'currentColor' }),
        svgEl('circle', { cx: 15.2, cy: 7.4, r: 0.75, fill: 'currentColor', stroke: 'none' }),
        svgEl('line', { x1: 8.5, y1: 17.5, x2: 15.5, y2: 17.5 }));
    case 'maraton':
      return svgEl('svg', base,
        svgEl('path', { d: 'M5 21V4' }),
        svgEl('path', { d: 'M5 5h12l-2 4 2 4H5' }),
        svgEl('rect', { x: 7.5, y: 7, width: 2.5, height: 2, fill: 'currentColor', stroke: 'none' }),
        svgEl('rect', { x: 10, y: 9, width: 2.5, height: 2, fill: 'currentColor', stroke: 'none' }));
    case 'chores_from_hell':
    default:
      return svgEl('svg', base,
        svgEl('path', { d: 'M4 7h11M4 12h8M4 17h11' }),
        svgEl('path', { d: 'M16 14c1.2-1.8 3-2.5 3-5.2A3 3 0 0 0 16 12c-.5.7-.8 1.3-.8 2a2.2 2.2 0 0 0 4.4 0' }));
  }
}

export function buildMotifSvg(motif) {
  const m = asStr(motif).toLowerCase();
  const attrs = {
    class: 'slide-motif',
    viewBox: '0 0 640 360',
    preserveAspectRatio: 'xMidYMid slice',
    'aria-hidden': 'true'
  };
  const shapes = [];
  if (m.includes('bar') || m.includes('chart')) {
    for (let i = 0; i < 6; i++) {
      const h = 70 + ((i * 53) % 190);
      shapes.push(svgEl('rect', { x: 60 + i * 92, y: 340 - h, width: 58, height: h, rx: 10, fill: i % 2 ? '#d4ff3f' : '#f7b731' }));
    }
  } else if (m.includes('wave')) {
    shapes.push(svgEl('path', { d: 'M0,220 C160,120 320,310 480,190 C560,130 610,180 640,160 L640,360 L0,360 Z', fill: '#d4ff3f' }));
    shapes.push(svgEl('path', { d: 'M0,260 C180,330 340,170 640,240 L640,360 L0,360 Z', fill: '#f04e23' }));
  } else if (m.includes('ring') || m.includes('orbit') || m.includes('target')) {
    [150, 110, 72, 36].forEach((rad, i) => {
      shapes.push(svgEl('circle', { cx: 520, cy: 100, r: rad, fill: 'none', stroke: i % 2 ? '#f7b731' : '#f6f1e7', 'stroke-width': 10 }));
    });
    shapes.push(svgEl('circle', { cx: 90, cy: 290, r: 85, fill: 'none', stroke: '#d4ff3f', 'stroke-width': 8 }));
  } else if (m.includes('peak') || m.includes('rocket')) {
    shapes.push(svgEl('polygon', { points: '0,360 180,110 340,360', fill: '#24d17e' }));
    shapes.push(svgEl('polygon', { points: '220,360 430,75 640,360', fill: '#f04e23' }));
  } else if (m.includes('grid')) {
    for (let x = 20; x < 640; x += 64) {
      for (let y = 20; y < 360; y += 64) {
        shapes.push(svgEl('rect', { x, y, width: 32, height: 32, rx: 8, fill: (x + y) % 128 === 0 ? '#d4ff3f' : '#f7b731' }));
      }
    }
  } else if (m.includes('burst') || m.includes('star')) {
    for (let i = 0; i < 12; i++) {
      const ang = (i * Math.PI) / 6;
      shapes.push(svgEl('line', {
        x1: 320, y1: 180,
        x2: 320 + Math.cos(ang) * 380,
        y2: 180 + Math.sin(ang) * 280,
        stroke: i % 2 ? '#f7b731' : '#f04e23',
        'stroke-width': 14
      }));
    }
  } else {
    shapes.push(svgEl('circle', { cx: 110, cy: 90, r: 90, fill: '#24d17e' }));
    shapes.push(svgEl('rect', { x: 430, y: 180, width: 170, height: 170, rx: 28, transform: 'rotate(18 515 265)', fill: '#d4ff3f' }));
    shapes.push(svgEl('polygon', { points: '300,40 350,130 250,130', fill: '#f7b731' }));
  }
  return svgEl('svg', attrs, ...shapes);
}

export function buildDreamMoonSvg(cls = 'dream-pill-icon') {
  return svgEl('svg', { viewBox: '0 0 24 24', class: cls, fill: 'currentColor', 'aria-hidden': 'true' },
    svgEl('path', { d: 'M14.5 2.5a9.5 9.5 0 1 0 7 15.9A8 8 0 0 1 14.5 2.5z' }));
}

export function buildDreamSparkSvg(cls = 'dream-pill-icon') {
  return svgEl('svg', { viewBox: '0 0 24 24', class: cls, fill: 'currentColor', 'aria-hidden': 'true' },
    svgEl('path', { d: 'M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2z' }));
}

export function buildDreamCrownMiniSvg(cls = 'dream-pill-icon') {
  return svgEl('svg', { viewBox: '0 0 24 24', class: cls, fill: 'currentColor', 'aria-hidden': 'true' },
    svgEl('path', { d: 'M3 18l1.6-10 4.6 4 2.8-5.5 2.8 5.5 4.6-4L21 18H3zm1 2h16v2H4v-2z' }));
}

export function buildDreamCrownSvg() {
  return svgEl('svg', {
    viewBox: '0 0 24 24',
    class: 'dream-crown-svg',
    'aria-hidden': 'true'
  },
    svgEl('path', {
      d: 'M3 18L2 7l5.5 4.5L12 5l4.5 6.5L22 7l-1 11H3z',
      fill: '#f7b731',
      stroke: '#070606',
      'stroke-width': 1.8,
      'stroke-linejoin': 'round'
    }),
    svgEl('rect', { x: 3.5, y: 18, width: 17, height: 2.5, rx: 0.8, fill: '#070606' })
  );
}

export function buildZoomIconSvg() {
  return svgEl('svg', {
    viewBox: '0 0 24 24',
    class: 'dream-zoom-svg',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 2.4,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true'
  },
    svgEl('circle', { cx: 11, cy: 11, r: 7 }),
    svgEl('line', { x1: 16.5, y1: 16.5, x2: 21, y2: 21 }),
    svgEl('line', { x1: 11, y1: 8, x2: 11, y2: 14 }),
    svgEl('line', { x1: 8, y1: 11, x2: 14, y2: 11 })
  );
}
