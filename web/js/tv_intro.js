/* TV Slop — Skippable 1-Point Perspective Comic-Doodle SVG Intro & Static Signal Tuner */
import { el, svgEl, asStr } from './dom.js';
import { buildPackCrestSvg } from './svg_art.js';

let activeIntroCleanup = null;

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

function makeStaticSpecks() {
  const specks = [];
  let seed = 1337;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 64; i += 1) {
    const x = 510 + Math.round(next() * 290);
    const y = 216 + Math.round(next() * 190);
    const w = next() > 0.7 ? 16 : 7;
    const h = next() > 0.8 ? 5 : 3;
    const tone = next() > 0.5 ? '#f8fafc' : (next() > 0.4 ? '#94a3b8' : '#38bdf8');
    specks.push(svgEl('rect', {
      x, y, width: w, height: h, rx: 1,
      fill: tone,
      opacity: (0.28 + next() * 0.62).toFixed(2)
    }));
  }
  return specks;
}

function buildPerspectiveIntroSvg(lang) {
  const isEs = lang === 'es';
  const clickWord = isEs ? '*CLIC*' : '*CLICK*';
  const noSigText = isEs ? 'SIN SEÑAL' : 'NO SIGNAL';
  const tuningText = isEs ? 'SINTONIZANDO…' : 'TUNING…';
  const lockedText = isEs ? 'CH 01 · SEÑAL LISTA' : 'CH 01 · LOCKED';

  return svgEl('svg', {
    viewBox: '0 0 1280 720',
    preserveAspectRatio: 'xMidYMid slice',
    class: 'tv-intro-svg',
    role: 'img',
    'aria-label': isEs ? 'Introducción animada de TV Slop' : 'TV Slop animated intro'
  },
    svgEl('defs', null,
      svgEl('linearGradient', { id: 'ti-wall-grad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#181a2c' }),
        svgEl('stop', { offset: '62%', 'stop-color': '#23263e' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#1d1c2b' })
      ),
      svgEl('linearGradient', { id: 'ti-floor-grad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#2c2220' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#181214' })
      ),
      svgEl('radialGradient', { id: 'ti-lamp-glow', cx: '50%', cy: '50%', r: '50%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#fde68a', 'stop-opacity': '0.46' }),
        svgEl('stop', { offset: '55%', 'stop-color': '#f59e0b', 'stop-opacity': '0.16' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#f59e0b', 'stop-opacity': '0' })
      ),
      svgEl('radialGradient', { id: 'ti-screen-glow', cx: '50%', cy: '50%', r: '50%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#d4ff3f', 'stop-opacity': '0.42' }),
        svgEl('stop', { offset: '42%', 'stop-color': '#38bdf8', 'stop-opacity': '0.26' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#38bdf8', 'stop-opacity': '0' })
      ),
      svgEl('clipPath', { id: 'ti-crt-clip' },
        svgEl('path', { d: 'M514 218 Q656 206 800 220 Q814 312 800 404 Q656 418 514 402 Q502 310 514 218 Z' })
      )
    ),

    /* --- Camera Zoom Wrapper anchored near TV center (660, 315) --- */
    svgEl('g', { class: 'ti-camera' },

      /* Back Wall & 1-Point Perspective Side Walls */
      svgEl('rect', { x: 0, y: 0, width: 1280, height: 472, fill: 'url(#ti-wall-grad)' }),
      svgEl('polygon', { points: '0,0 318,126 318,452 0,610', fill: '#141626', stroke: '#0c0b12', 'stroke-width': 3 }),
      svgEl('polygon', { points: '1280,0 980,126 980,452 1280,610', fill: '#151829', stroke: '#0c0b12', 'stroke-width': 3 }),
      /* Baseboard in perspective */
      svgEl('line', { x1: 318, y1: 444, x2: 980, y2: 444, stroke: '#12101a', 'stroke-width': 6 }),
      svgEl('line', { x1: 318, y1: 452, x2: 0, y2: 610, stroke: '#12101a', 'stroke-width': 6 }),
      svgEl('line', { x1: 980, y1: 452, x2: 1280, y2: 610, stroke: '#12101a', 'stroke-width': 6 }),

      /* Subtle back-wall doodle poster & shelf */
      svgEl('g', { transform: 'translate(378 158) rotate(-2.5)' },
        svgEl('rect', { x: 0, y: 0, width: 84, height: 108, rx: 4, fill: '#f6efe0', stroke: '#14121d', 'stroke-width': 3 }),
        svgEl('circle', { cx: 42, cy: 40, r: 19, fill: '#f04e23', opacity: '0.88' }),
        svgEl('path', { d: 'M18 76 Q42 64 66 78', fill: 'none', stroke: '#14121d', 'stroke-width': 3, 'stroke-linecap': 'round' }),
        svgEl('line', { x1: 20, y1: 90, x2: 60, y2: 90, stroke: '#14121d', 'stroke-width': 2.5, 'stroke-linecap': 'round' }),
        svgEl('rect', { x: 30, y: -6, width: 24, height: 11, fill: '#facc15', opacity: '0.78', stroke: '#14121d', 'stroke-width': 1.8 })
      ),
      /* Tiny doodle window slit with night moon on left perspective wall */
      svgEl('polygon', { points: '88,128 228,176 228,312 88,292', fill: '#0f172a', stroke: '#12101a', 'stroke-width': 5 }),
      svgEl('circle', { cx: 148, cy: 204, r: 14, fill: '#fef3c7', opacity: '0.9' }),
      svgEl('circle', { cx: 154, cy: 199, r: 12, fill: '#0f172a' }),
      svgEl('line', { x1: 158, y1: 152, x2: 158, y2: 302, stroke: '#1e293b', 'stroke-width': 4 }),

      /* Floor & Perspective Floorboards */
      svgEl('polygon', { points: '0,610 318,452 980,452 1280,610 1280,720 0,720', fill: 'url(#ti-floor-grad)', stroke: '#0e0c12', 'stroke-width': 3 }),
      svgEl('line', { x1: 420, y1: 452, x2: 180, y2: 720, stroke: '#161113', 'stroke-width': 2.5, opacity: '0.65' }),
      svgEl('line', { x1: 540, y1: 452, x2: 430, y2: 720, stroke: '#161113', 'stroke-width': 2.5, opacity: '0.65' }),
      svgEl('line', { x1: 660, y1: 452, x2: 660, y2: 720, stroke: '#161113', 'stroke-width': 2.5, opacity: '0.65' }),
      svgEl('line', { x1: 780, y1: 452, x2: 910, y2: 720, stroke: '#161113', 'stroke-width': 2.5, opacity: '0.65' }),
      svgEl('line', { x1: 890, y1: 452, x2: 1135, y2: 720, stroke: '#161113', 'stroke-width': 2.5, opacity: '0.65' }),

      /* Perspective Woven Rug */
      svgEl('polygon', { points: '352,516 942,516 1054,672 268,672', fill: '#3f2e3e', stroke: '#14121d', 'stroke-width': 3.5 }),
      svgEl('polygon', { points: '382,532 916,532 1006,652 316,652', fill: 'none', stroke: '#d97706', 'stroke-width': 2.5, 'stroke-dasharray': '12 8', opacity: '0.72' }),

      /* Side Table & Steaming Mug (Midground-Right) */
      svgEl('g', { class: 'ti-side-lamp' },
        svgEl('ellipse', { cx: 1030, cy: 292, rx: 196, ry: 176, fill: 'url(#ti-lamp-glow)' }),
        svgEl('polygon', { points: '962,402 1094,402 1122,424 944,424', fill: '#6b4226', stroke: '#14121d', 'stroke-width': 3.5, 'stroke-linejoin': 'round' }),
        svgEl('line', { x1: 966, y1: 424, x2: 952, y2: 530, stroke: '#14121d', 'stroke-width': 5, 'stroke-linecap': 'round' }),
        svgEl('line', { x1: 1096, y1: 424, x2: 1110, y2: 530, stroke: '#14121d', 'stroke-width': 5, 'stroke-linecap': 'round' }),
        svgEl('rect', { x: 1020, y: 318, width: 22, height: 84, rx: 6, fill: '#b45309', stroke: '#14121d', 'stroke-width': 3.5 }),
        svgEl('polygon', { points: '986,320 1076,320 1058,246 1004,246', fill: '#fde68a', stroke: '#14121d', 'stroke-width': 3.5, 'stroke-linejoin': 'round' }),
        /* Mug + animated doodle steam */
        svgEl('rect', { x: 956, y: 374, width: 24, height: 28, rx: 5, fill: '#f6f1e7', stroke: '#14121d', 'stroke-width': 2.8 }),
        svgEl('path', { d: 'M980 382 Q990 382 990 390 Q990 397 980 397', fill: 'none', stroke: '#14121d', 'stroke-width': 2.5 }),
        svgEl('path', { class: 'ti-steam', d: 'M964 368 Q958 354 966 342 Q974 330 966 318', fill: 'none', stroke: '#e2e8f0', 'stroke-width': 2.5, 'stroke-linecap': 'round', opacity: '0.65' })
      ),

      /* Screen Light Flood (lights up on Beat 3!) */
      svgEl('ellipse', { class: 'ti-room-screen-flood', cx: 656, cy: 312, rx: 430, ry: 270, fill: 'url(#ti-screen-glow)' }),

      /* TV Credenza & Retro-Modern Boxed CRT TV (Midground Focal Point) */
      svgEl('g', { class: 'ti-tv-unit' },
        /* Credenza */
        svgEl('polygon', { points: '442,438 874,438 898,464 422,464', fill: '#7c4a2d', stroke: '#14121d', 'stroke-width': 4, 'stroke-linejoin': 'round' }),
        svgEl('rect', { x: 422, y: 464, width: 476, height: 74, rx: 6, fill: '#5b341e', stroke: '#14121d', 'stroke-width': 4 }),
        svgEl('line', { x1: 658, y1: 464, x2: 658, y2: 538, stroke: '#14121d', 'stroke-width': 3.5 }),
        svgEl('circle', { cx: 632, cy: 500, r: 5, fill: '#fbbf24' }),
        svgEl('circle', { cx: 684, cy: 500, r: 5, fill: '#fbbf24' }),
        svgEl('line', { x1: 446, y1: 538, x2: 434, y2: 568, stroke: '#14121d', 'stroke-width': 6, 'stroke-linecap': 'round' }),
        svgEl('line', { x1: 874, y1: 538, x2: 886, y2: 568, stroke: '#14121d', 'stroke-width': 6, 'stroke-linecap': 'round' }),

        /* Rabbit-ears antennae with spark burst on tune */
        svgEl('g', { class: 'ti-antenna' },
          svgEl('ellipse', { cx: 658, cy: 186, rx: 32, ry: 9, fill: '#334155', stroke: '#14121d', 'stroke-width': 3.5 }),
          svgEl('line', { x1: 648, y1: 182, x2: 574, y2: 96, stroke: '#cbd5e1', 'stroke-width': 5, 'stroke-linecap': 'round' }),
          svgEl('circle', { cx: 572, cy: 94, r: 7, fill: '#facc15', stroke: '#14121d', 'stroke-width': 3 }),
          svgEl('line', { x1: 668, y1: 182, x2: 742, y2: 98, stroke: '#cbd5e1', 'stroke-width': 5, 'stroke-linecap': 'round' }),
          svgEl('circle', { cx: 744, cy: 96, r: 7, fill: '#facc15', stroke: '#14121d', 'stroke-width': 3 }),
          svgEl('path', { class: 'ti-antenna-spark', d: 'M556 76 Q574 62 590 78 M726 78 Q744 62 762 78 M544 92 Q546 72 560 66', fill: 'none', stroke: '#d4ff3f', 'stroke-width': 4, 'stroke-linecap': 'round' })
        ),

        /* TV Cabinet Shell */
        svgEl('path', { d: 'M482 192 Q658 176 842 192 L858 206 L858 430 L472 430 L472 206 Z', fill: '#3f3d56', stroke: '#14121d', 'stroke-width': 5, 'stroke-linejoin': 'round' }),
        svgEl('rect', { x: 486, y: 204, width: 356, height: 214, rx: 20, fill: '#232136', stroke: '#14121d', 'stroke-width': 4 }),
        /* Side rotary dial + speaker grille + standby LED */
        svgEl('circle', { cx: 830, cy: 254, r: 16, fill: '#f59e0b', stroke: '#14121d', 'stroke-width': 3.5 }),
        svgEl('line', { x1: 830, y1: 254, x2: 838, y2: 243, stroke: '#14121d', 'stroke-width': 3.5, 'stroke-linecap': 'round' }),
        svgEl('circle', { cx: 830, cy: 300, r: 12, fill: '#94a3b8', stroke: '#14121d', 'stroke-width': 3 }),
        svgEl('line', { x1: 816, y1: 334, x2: 844, y2: 334, stroke: '#14121d', 'stroke-width': 3, 'stroke-linecap': 'round' }),
        svgEl('line', { x1: 816, y1: 344, x2: 844, y2: 344, stroke: '#14121d', 'stroke-width': 3, 'stroke-linecap': 'round' }),
        svgEl('line', { x1: 816, y1: 354, x2: 844, y2: 354, stroke: '#14121d', 'stroke-width': 3, 'stroke-linecap': 'round' }),
        svgEl('circle', { class: 'ti-standby-led', cx: 830, cy: 394, r: 6.5, fill: '#ef4444', stroke: '#14121d', 'stroke-width': 2 }),

        /* --- CRT Screen Interior --- */
        svgEl('g', { 'clip-path': 'url(#ti-crt-clip)' },
          /* Dark screen off state */
          svgEl('rect', { x: 498, y: 204, width: 320, height: 222, fill: '#0b0e17' }),
          svgEl('path', { d: 'M528 228 Q610 218 670 232 Q590 250 530 302 Z', fill: '#334155', opacity: '0.22' }),
          svgEl('text', {
            class: 'ti-no-signal',
            x: 657, y: 322,
            'text-anchor': 'middle',
            fill: '#94a3b8',
            'font-family': 'Fredoka, system-ui, sans-serif',
            'font-size': 22,
            'font-weight': 700,
            'letter-spacing': '0.12em'
          }, noSigText),

          /* Phosphor Snap-On Horizontal Beam */
          svgEl('rect', { class: 'ti-crt-beam', x: 500, y: 309, width: 316, height: 8, rx: 4, fill: '#ecfccb' }),

          /* Static Snow & Scan Interference Layer */
          svgEl('g', { class: 'ti-static-layer' },
            svgEl('rect', { x: 498, y: 204, width: 320, height: 222, fill: '#1e293b' }),
            svgEl('g', { class: 'ti-static-specks-a' }, ...makeStaticSpecks()),
            svgEl('rect', { class: 'ti-scan-bar', x: 498, y: 210, width: 320, height: 28, fill: 'rgba(212,255,63,0.22)' })
          ),

          /* Gathering Signal Bars + Sweeping Frequency Meter */
          svgEl('g', { class: 'ti-signal-ui' },
            svgEl('rect', { x: 498, y: 204, width: 320, height: 222, fill: '#131726' }),
            svgEl('text', {
              x: 657, y: 256,
              'text-anchor': 'middle',
              fill: '#facc15',
              'font-family': 'Fredoka, system-ui, sans-serif',
              'font-size': 20,
              'font-weight': 800,
              'letter-spacing': '0.09em'
            }, tuningText),
            /* 5 climbing signal bars */
            svgEl('rect', { class: 'ti-sig-bar ti-sb-1', x: 582, y: 316, width: 22, height: 26, rx: 5, fill: '#d4ff3f' }),
            svgEl('rect', { class: 'ti-sig-bar ti-sb-2', x: 614, y: 300, width: 22, height: 42, rx: 5, fill: '#d4ff3f' }),
            svgEl('rect', { class: 'ti-sig-bar ti-sb-3', x: 646, y: 284, width: 22, height: 58, rx: 5, fill: '#d4ff3f' }),
            svgEl('rect', { class: 'ti-sig-bar ti-sb-4', x: 678, y: 268, width: 22, height: 74, rx: 5, fill: '#d4ff3f' }),
            svgEl('rect', { class: 'ti-sig-bar ti-sb-5', x: 710, y: 252, width: 22, height: 90, rx: 5, fill: '#38bdf8' }),
            /* Frequency dial line */
            svgEl('rect', { x: 552, y: 362, width: 210, height: 8, rx: 4, fill: '#334155' }),
            svgEl('rect', { class: 'ti-tune-needle', x: 556, y: 356, width: 10, height: 20, rx: 3, fill: '#f04e23' })
          ),

          /* Locked TV SLOP Screen! */
          svgEl('g', { class: 'ti-locked-ui' },
            svgEl('rect', { x: 498, y: 204, width: 320, height: 222, fill: '#15121d' }),
            svgEl('ellipse', { cx: 657, cy: 306, rx: 148, ry: 96, fill: 'url(#ti-screen-glow)' }),
            svgEl('text', {
              x: 657, y: 296,
              'text-anchor': 'middle',
              fill: '#d4ff3f',
              'font-family': 'Fredoka, system-ui, sans-serif',
              'font-size': 48,
              'font-weight': 900,
              'letter-spacing': '0.03em'
            }, 'TV SLOP'),
            svgEl('text', {
              x: 657, y: 332,
              'text-anchor': 'middle',
              fill: '#f6f1e7',
              'font-family': 'Fredoka, system-ui, sans-serif',
              'font-size': 17,
              'font-weight': 700,
              'letter-spacing': '0.14em'
            }, lockedText)
          )
        )
      ),

      /* IR Remote Signal Rings racing from remote to TV sensor */
      svgEl('g', { class: 'ti-ir-waves' },
        svgEl('path', { class: 'ti-ir-1', d: 'M368 474 Q396 446 420 462', fill: 'none', stroke: '#d4ff3f', 'stroke-width': 5, 'stroke-linecap': 'round' }),
        svgEl('path', { class: 'ti-ir-2', d: 'M424 434 Q456 404 484 422', fill: 'none', stroke: '#38bdf8', 'stroke-width': 5, 'stroke-linecap': 'round' }),
        svgEl('path', { class: 'ti-ir-3', d: 'M486 396 Q522 364 554 384', fill: 'none', stroke: '#facc15', 'stroke-width': 5, 'stroke-linecap': 'round' })
      ),

      /* Foreground-Left 3/4 Over-The-Shoulder Couch + Bored Comic Doodle Character */
      svgEl('g', { class: 'ti-couch-group' },
        /* Couch Back & Seat in dramatic foreground perspective */
        svgEl('path', { d: 'M-40 468 Q120 426 294 468 Q324 510 318 728 L-40 728 Z', fill: '#5b3b49', stroke: '#14121d', 'stroke-width': 6, 'stroke-linejoin': 'round' }),
        svgEl('path', { d: 'M-20 510 Q138 486 286 520 Q306 580 282 728 L-20 728 Z', fill: '#7c4d60', stroke: '#14121d', 'stroke-width': 5 }),
        /* Throw pillow doodle */
        svgEl('path', { d: 'M24 532 Q80 516 112 562 Q92 612 36 604 Q10 572 24 532 Z', fill: '#d97706', stroke: '#14121d', 'stroke-width': 4 }),

        /* Bored Character Body (slumps Beat 1 -> perks up Beat 4!) */
        svgEl('g', { class: 'ti-character' },
          /* Hoodie torso */
          svgEl('path', { d: 'M84 584 Q158 518 242 568 Q272 628 248 726 L56 726 Q48 648 84 584 Z', fill: '#38bdf8', stroke: '#14121d', 'stroke-width': 5.5, 'stroke-linejoin': 'round' }),
          svgEl('path', { d: 'M140 562 Q178 588 214 560', fill: 'none', stroke: '#0c4a6e', 'stroke-width': 4, 'stroke-linecap': 'round' }),

          /* Left hoodie sleeve + hand resting under chin (cleanly connected to shoulder) */
          svgEl('g', { class: 'ti-left-arm' },
            svgEl('path', { d: 'M86 588 Q74 624 94 646 Q116 658 134 636 L146 584 Q122 568 86 588 Z', fill: '#0ea5e9', stroke: '#14121d', 'stroke-width': 4.5, 'stroke-linejoin': 'round' }),
            svgEl('path', { d: 'M126 576 Q142 544 162 536 Q172 544 166 558 Q154 574 142 588 Z', fill: '#0ea5e9', stroke: '#14121d', 'stroke-width': 4.5, 'stroke-linejoin': 'round' }),
            svgEl('circle', { cx: 168, cy: 534, r: 12, fill: '#f4c7a1', stroke: '#14121d', 'stroke-width': 4 })
          ),

          /* Head */
          svgEl('g', { class: 'ti-head' },
            svgEl('circle', { cx: 196, cy: 486, r: 58, fill: '#f4c7a1', stroke: '#14121d', 'stroke-width': 5.5 }),
            /* Messy comic hair tuft */
            svgEl('path', { d: 'M142 478 Q138 424 188 416 Q216 404 236 426 Q256 418 258 456 Q236 446 218 446 Q188 438 164 466 Z', fill: '#1e1b29', stroke: '#14121d', 'stroke-width': 4.5, 'stroke-linejoin': 'round' }),
            /* Ear */
            svgEl('circle', { cx: 140, cy: 492, r: 12, fill: '#f4c7a1', stroke: '#14121d', 'stroke-width': 4 }),
            /* Cheek blush */
            svgEl('ellipse', { cx: 214, cy: 506, rx: 10, ry: 5, fill: '#fb7185', opacity: '0.4' }),
            /* Expressive eyes (half-lidded bored -> bright wide awake) */
            svgEl('g', { class: 'ti-eyes-bored' },
              svgEl('circle', { cx: 188, cy: 484, r: 8, fill: '#f8fafc', stroke: '#14121d', 'stroke-width': 3 }),
              svgEl('circle', { cx: 191, cy: 486, r: 3.5, fill: '#14121d' }),
              svgEl('path', { d: 'M177 480 L199 480 L199 472 L177 472 Z', fill: '#f4c7a1' }),
              svgEl('line', { x1: 178, y1: 480, x2: 198, y2: 480, stroke: '#14121d', 'stroke-width': 3.5, 'stroke-linecap': 'round' }),
              svgEl('circle', { cx: 228, cy: 482, r: 8, fill: '#f8fafc', stroke: '#14121d', 'stroke-width': 3 }),
              svgEl('circle', { cx: 231, cy: 484, r: 3.5, fill: '#14121d' }),
              svgEl('path', { d: 'M217 478 L239 478 L239 470 L217 470 Z', fill: '#f4c7a1' }),
              svgEl('line', { x1: 218, y1: 478, x2: 238, y2: 478, stroke: '#14121d', 'stroke-width': 3.5, 'stroke-linecap': 'round' }),
              svgEl('path', { d: 'M198 518 Q210 512 224 516', fill: 'none', stroke: '#14121d', 'stroke-width': 3.5, 'stroke-linecap': 'round' })
            ),
            svgEl('g', { class: 'ti-eyes-awake' },
              svgEl('circle', { cx: 188, cy: 484, r: 9.5, fill: '#f8fafc', stroke: '#14121d', 'stroke-width': 3.5 }),
              svgEl('circle', { cx: 191, cy: 483, r: 4.5, fill: '#14121d' }),
              svgEl('circle', { cx: 193, cy: 481, r: 1.6, fill: '#ffffff' }),
              svgEl('circle', { cx: 228, cy: 482, r: 9.5, fill: '#f8fafc', stroke: '#14121d', 'stroke-width': 3.5 }),
              svgEl('circle', { cx: 231, cy: 481, r: 4.5, fill: '#14121d' }),
              svgEl('circle', { cx: 233, cy: 479, r: 1.6, fill: '#ffffff' }),
              svgEl('path', { d: 'M194 512 Q212 530 232 510', fill: '#fff7ed', stroke: '#14121d', 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
            ),
            /* Doodle boredom sigh coil */
            svgEl('path', { class: 'ti-sigh', d: 'M256 446 Q278 430 264 416 Q254 404 274 394 Q288 386 278 370', fill: 'none', stroke: '#fde68a', 'stroke-width': 3.5, 'stroke-linecap': 'round' })
          ),

          /* Right Forearm + Hand holding chunky Retro TV Remote aimed at TV! */
          svgEl('g', { class: 'ti-remote-arm' },
            svgEl('path', { d: 'M222 598 Q232 586 244 592 L322 530 L342 556 L246 636 Q226 630 222 598 Z', fill: '#38bdf8', stroke: '#14121d', 'stroke-width': 4.5, 'stroke-linejoin': 'round' }),
            /* Remote Body in perspective */
            svgEl('g', { transform: 'translate(316 492) rotate(-32)' },
              svgEl('rect', { x: 0, y: 0, width: 34, height: 68, rx: 9, fill: '#1f2937', stroke: '#14121d', 'stroke-width': 4 }),
              svgEl('circle', { cx: 17, cy: 14, r: 6.5, fill: '#ef4444', stroke: '#14121d', 'stroke-width': 2 }),
              svgEl('rect', { x: 9, y: 27, width: 6, height: 6, rx: 1.5, fill: '#cbd5e1' }),
              svgEl('rect', { x: 19, y: 27, width: 6, height: 6, rx: 1.5, fill: '#cbd5e1' }),
              svgEl('rect', { x: 9, y: 37, width: 6, height: 6, rx: 1.5, fill: '#facc15' }),
              svgEl('rect', { x: 19, y: 37, width: 6, height: 6, rx: 1.5, fill: '#38bdf8' }),
              svgEl('circle', { cx: 17, cy: 52, r: 6, fill: '#64748b' })
            ),
            /* Gripping hand + thumb */
            svgEl('circle', { cx: 332, cy: 540, r: 16, fill: '#f4c7a1', stroke: '#14121d', 'stroke-width': 4 }),
            /* Comic *CLICK* starburst! */
            svgEl('g', { class: 'ti-click-burst', transform: 'translate(356 474)' },
              svgEl('polygon', { points: '0,-27 11,-12 37,-15 17,2 32,22 6,13 -12,25 -14,6 -37,-4 -12,-12', fill: '#facc15', stroke: '#14121d', 'stroke-width': 3 }),
              svgEl('text', {
                x: 0, y: 3.5,
                'text-anchor': 'middle',
                fill: '#14121d',
                'font-family': 'system-ui, -apple-system, sans-serif',
                'font-size': 9.5,
                'font-weight': 900,
                'letter-spacing': '0.02em'
              }, clickWord)
            )
          )
        )
      )
    )
  );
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
  const safeDone = typeof onDone === 'function' ? onDone : () => {};
  const tr = (key, fbEn, fbEs) => {
    if (typeof t === 'function') {
      const val = t(key);
      if (val && val !== key) return val;
    }
    return lang === 'es' ? fbEs : fbEn;
  };
  const playSfx = (name) => {
    try {
      if (audio && typeof audio.playSfx === 'function') audio.playSfx(name);
    } catch {}
  };

  if (prefersReducedMotion()) {
    safeDone();
    return false;
  }

  const hasRoomParam = (() => {
    try {
      return new URLSearchParams(window.location.search).has('room');
    } catch { return false; }
  })();
  let seen = false;
  try {
    seen = sessionStorage.getItem('tvSlop.introSeen') === '1';
  } catch {}
  const playFull = Boolean(forceFull || (!hasRoomParam && !seen));

  try {
    sessionStorage.setItem('tvSlop.introSeen', '1');
  } catch {}

  const existing = document.getElementById('tv-boot-overlay');
  if (existing) existing.remove();

  if (!playFull) {
    // Fast 880ms signal-lock wipe for repeat loads / direct ?room= links
    const overlay = el('div', {
      id: 'tv-boot-overlay',
      class: 'tv-boot-overlay tv-boot-quick',
      'aria-hidden': 'true'
    },
      el('div', { class: 'tv-boot-scanlines' }),
      el('div', { class: 'tv-boot-beam' }),
      el('div', { class: 'tv-boot-brand' },
        buildPackCrestSvg(lang),
        el('div', { class: 'tv-boot-meta' },
          el('span', { class: 'tv-boot-ch', text: `${tr('channelPrefix', 'CH', 'CANAL')} 01` }),
          el('span', { class: 'tv-boot-live', text: tr('signalLocked', 'LOCKED', 'LISTO') })
        )
      )
    );
    document.body.appendChild(overlay);
    playSfx('tv_power_on');
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      overlay.remove();
      if (activeIntroCleanup === finish) activeIntroCleanup = null;
      safeDone();
    };
    activeIntroCleanup = finish;
    window.setTimeout(finish, 880);
    return true;
  }

  // Full 5.4s Skippable Perspective Comic-Doodle SVG Intro
  const skipBtn = el('button', {
    type: 'button',
    id: 'tv-intro-skip-btn',
    class: 'tv-intro-skip-btn',
    text: tr('skipIntro', 'Skip Intro ›', 'Saltar intro ›')
  });

  const overlay = el('div', {
    id: 'tv-boot-overlay',
    class: 'tv-boot-overlay tv-comic-intro-overlay',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': tr('appTitle', 'TV Slop', 'TV Slop')
  },
    el('div', { class: 'tv-comic-intro-stage' },
      buildPerspectiveIntroSvg(asStr(lang, 'en'))
    ),
    skipBtn
  );

  const timers = [];
  let finished = false;
  const onKey = (ev) => {
    if (ev.key === 'Escape' || ev.key === ' ' || ev.key === 'Enter') {
      ev.preventDefault();
      finish();
    }
  };
  const finish = () => {
    if (finished) return;
    finished = true;
    timers.forEach((id) => clearTimeout(id));
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    if (activeIntroCleanup === finish) activeIntroCleanup = null;
    safeDone();
  };

  skipBtn.addEventListener('click', finish);
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
  activeIntroCleanup = finish;

  timers.push(window.setTimeout(() => playSfx('remote_click'), 1450));
  timers.push(window.setTimeout(() => playSfx('tv_static_tune'), 2150));
  timers.push(window.setTimeout(() => playSfx('tv_signal_lock'), 3550));
  timers.push(window.setTimeout(finish, 5400));
  return true;
}
