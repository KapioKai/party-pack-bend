/* Party Pack Bend — Broadcast Studio Procedural Audio Engine (Web Audio API) */
import { asArr, asNum, asStr } from './dom.js';

const MUTE_KEY = 'ppb_audio_muted';
const MUSIC_MUTE_KEY = 'ppb_music_muted';

const MUSIC_PACK_KEY = 'ppb_music_pack';
const MUSIC_PACKS = ['studio', 'lyria', 'synth'];

const midiHz = (midi, shift = 0) => 440 * Math.pow(2, (midi + shift - 69) / 12);

const readFlag = (key, fallback) => {
  try {
    const v = localStorage.getItem(key);
    if (v === '1') return true;
    if (v === '0') return false;
  } catch {}
  return fallback;
};

const writeFlag = (key, flag) => {
  try { localStorage.setItem(key, flag ? '1' : '0'); } catch {}
};

const readMusicPack = () => {
  try {
    const v = localStorage.getItem(MUSIC_PACK_KEY);
    if (MUSIC_PACKS.includes(v)) return v;
  } catch {}
  return 'studio';
};

const writeMusicPack = (pack) => {
  try { localStorage.setItem(MUSIC_PACK_KEY, pack); } catch {}
};

const SECTION_FILTER_HZ = {
  groove: 3600,
  think: 2350,
  tension: 3000,
  showdown: 4900,
  hurry: 5800,
  fanfare: 6500
};

const STUDIO_FILTER_HZ = {
  groove: 15000,
  think: 2800,
  tension: 6400,
  showdown: 15000,
  hurry: 16000,
  fanfare: 15000
};

const STUDIO_TRACKS = [
  'lobby',
  'quip_clash',
  'bluffalo',
  'doodle_duel',
  'vibe_scale',
  'slide_sabotage',
  'clue_babble',
  'flea_market',
  'housemate_chaos',
  'sort_sprint',
  'chores_from_hell',
  'dream_deck',
  'maraton',
  'podium'
];

const STUDIO_STINGS = [
  'quip_slam',
  'truth_choir',
  'ko_bell',
  'podium_fanfare',
  'ignorancia_trombone',
  'tv_signal_lock',
  'gavel_sold',
  'boomerang_twist'
];

const STUDIO_TRACK_SET = new Set(STUDIO_TRACKS);

const SFX_TO_STING = {
  quip_slam: 'quip_slam',
  truth_choir: 'truth_choir',
  wrestling_bell: 'ko_bell',
  podium_fanfare: 'podium_fanfare',
  quiplash_fanfare: 'podium_fanfare',
  ignorancia_trombone: 'ignorancia_trombone',
  tv_signal_lock: 'tv_signal_lock',
  gavel_bang: 'gavel_sold',
  boomerang_whoosh: 'boomerang_twist'
};

/* ------------------------------------------------------------------ */
/* 13 Distinct Musical Themes (Real Chord Progressions & Catchy Hooks)*/
/* Each bar has 16 steps (or 12 for dream_deck 3/4 waltz), 4-bar loop */
/* ------------------------------------------------------------------ */
const THEMES = {
  // Warm funk-jazz Rhodes: Fmaj7 - Em7 - Dm7 - Cmaj7
  lobby: {
    stepsPerBar: 16,
    chords: [
      [53, 57, 60, 64],
      [52, 55, 59, 62],
      [50, 53, 57, 60],
      [48, 52, 55, 59]
    ],
    bassRoots: [41, 40, 38, 36],
    bassStyle: 'slap',
    chordStyle: 'rhodes',
    leadStyle: 'vibraphone',
    drumStyle: 'jazz',
    kick:   [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,0],
    snare:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1],
    hat:    [1,0,1,0, 1,0,1,1, 1,0,1,0, 1,0,1,0],
    openH:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
    chordH: [1,0,0,1, 0,0,1,0, 0,0,1,0, 0,1,0,0],
    bassPt: [[0,1,0],[3,0.6,12],[6,0.8,7],[8,0.9,0],[11,0.55,10],[14,0.75,7]],
    lead: [
      [null,null,76,null, null,null,74,null, 72,null,null,69, null,null,null,null],
      [null,null,74,null, null,76,null,74, 71,null,null,null, null,67,null,null],
      [null,null,72,null, 74,null,76,null, 74,null,72,null, 69,null,null,null],
      [null,null,76,null, null,null,79,null, 76,null,72,null, null,null,71,null]
    ]
  },

  // Late-night TV brass funk: G7 - C7 - D7 - G7
  quip_clash: {
    stepsPerBar: 16,
    chords: [
      [55, 59, 62, 65],
      [52, 55, 58, 60],
      [54, 57, 60, 62],
      [55, 59, 62, 65]
    ],
    bassRoots: [43, 36, 38, 43],
    bassStyle: 'slap',
    chordStyle: 'brass',
    leadStyle: 'brass',
    drumStyle: 'clap',
    kick:   [1,0,0,0, 0,0,1,0, 1,0,0,1, 0,0,0,0],
    snare:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    hat:    [1,1,1,0, 1,0,1,1, 1,1,1,0, 1,0,1,1],
    openH:  [0,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0],
    chordH: [1,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0],
    bassPt: [[0,1,0],[2,0.5,12],[5,0.65,3],[6,0.9,5],[8,1,7],[11,0.7,10],[14,0.85,12]],
    lead: [
      [79,null,null,77, null,null,74,null, 71,null,74,null, 77,null,null,null],
      [76,null,null,79, null,null,76,null, 72,null,null,null, 70,null,72,null],
      [74,null,null,78, null,null,81,null, 79,null,78,null, 74,null,null,null],
      [79,null,77,null, 74,null,71,null, 74,null,null,79, null,null,null,null]
    ]
  },

  // 70s detective mystery clavinet & vibraphone: Dm7 - Gm7 - A7b9 - Dm7
  bluffalo: {
    stepsPerBar: 16,
    chords: [
      [50, 53, 57, 60],
      [55, 58, 62, 65],
      [52, 55, 58, 61],
      [50, 53, 57, 60]
    ],
    bassRoots: [38, 43, 45, 38],
    bassStyle: 'walking',
    chordStyle: 'clav',
    leadStyle: 'vibraphone',
    drumStyle: 'brush',
    kick:   [1,0,0,0, 0,0,0,0, 1,0,1,0, 0,0,0,0],
    snare:  [0,0,0,0, 1,0,0,1, 0,0,0,0, 1,0,0,0],
    hat:    [1,0,0,1, 1,0,1,0, 1,0,0,1, 1,0,1,0],
    openH:  [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
    chordH: [1,0,0,1, 0,0,1,0, 0,1,0,0, 1,0,0,0],
    bassPt: [[0,1,0],[4,0.85,3],[8,0.9,5],[12,0.8,6]],
    lead: [
      [69,null,null,null, 72,null,74,null, 73,null,null,null, 69,null,null,null],
      [74,null,null,null, 70,null,67,null, 70,null,null,null, null,null,null,null],
      [73,null,76,null, 79,null,76,null, 73,null,70,null, 69,null,null,null],
      [74,null,null,72, 69,null,65,null, 69,null,null,null, null,null,62,null]
    ]
  },

  // Arcade wrestling arena rock synth-brass: E5 - G5 - A5 - B5
  doodle_duel: {
    stepsPerBar: 16,
    chords: [
      [52, 59, 64],
      [55, 62, 67],
      [57, 64, 69],
      [59, 66, 71]
    ],
    bassRoots: [40, 43, 45, 47],
    bassStyle: 'rock',
    chordStyle: 'brass',
    leadStyle: 'brass',
    drumStyle: 'rock',
    kick:   [1,0,1,0, 0,0,1,0, 1,0,1,0, 0,0,1,0],
    snare:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1],
    hat:    [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
    openH:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
    chordH: [1,0,1,0, 0,0,1,0, 1,0,0,0, 0,0,1,0],
    bassPt: [[0,1,0],[2,0.8,0],[4,0.85,0],[6,0.9,0],[8,1,0],[10,0.8,0],[12,0.85,7],[14,0.9,10]],
    lead: [
      [76,null,76,null, 79,null,76,null, 71,null,null,null, 74,null,76,null],
      [79,null,79,null, 83,null,79,null, 74,null,null,null, 76,null,79,null],
      [81,null,81,null, 84,null,81,null, 76,null,null,null, 79,null,81,null],
      [83,null,null,83, 81,null,78,null, 75,null,78,null, 83,null,null,null]
    ]
  },

  // Bright synthwave marimba: Am - F - C - G
  vibe_scale: {
    stepsPerBar: 16,
    chords: [
      [57, 60, 64],
      [53, 57, 60],
      [55, 60, 64],
      [55, 59, 62]
    ],
    bassRoots: [45, 41, 36, 43],
    bassStyle: 'synth',
    chordStyle: 'pad',
    leadStyle: 'marimba',
    drumStyle: 'clap',
    kick:   [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
    snare:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    hat:    [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,1],
    openH:  [0,0,1,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
    chordH: [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
    bassPt: [[0,1,0],[3,0.65,12],[6,0.8,0],[8,0.95,0],[11,0.65,12],[14,0.8,7]],
    lead: [
      [69,72,76,72, 69,76,72,69, 72,76,81,76, 72,null,76,null],
      [65,69,72,69, 65,72,69,65, 69,72,77,72, 69,null,72,null],
      [67,72,76,72, 67,76,72,67, 72,76,79,76, 72,null,76,null],
      [67,71,74,71, 67,74,71,67, 71,74,79,74, 71,null,67,null]
    ]
  },

  // Snappy upbeat keynote jazz: Bbmaj7 - Gm7 - Cm7 - F7
  slide_sabotage: {
    stepsPerBar: 16,
    chords: [
      [58, 62, 65, 69],
      [55, 58, 62, 65],
      [55, 58, 60, 63],
      [53, 57, 60, 63]
    ],
    bassRoots: [46, 43, 36, 41],
    bassStyle: 'walking',
    chordStyle: 'rhodes',
    leadStyle: 'whistle',
    drumStyle: 'brush',
    kick:   [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,0,0],
    snare:  [0,0,0,0, 1,0,0,0, 0,0,1,0, 1,0,0,0],
    hat:    [1,0,1,1, 1,0,1,1, 1,0,1,1, 1,0,1,0],
    openH:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
    chordH: [1,0,0,1, 0,0,0,0, 0,1,0,0, 0,0,1,0],
    bassPt: [[0,1,0],[4,0.8,4],[8,0.9,7],[12,0.8,9]],
    lead: [
      [74,null,77,null, 79,null,77,null, 74,null,70,null, null,null,74,null],
      [74,null,70,null, 67,null,70,null, 74,null,null,null, null,null,70,null],
      [72,null,75,null, 79,null,75,null, 72,null,67,null, null,null,72,null],
      [77,null,75,null, 74,null,72,null, 69,null,72,null, 74,null,null,null]
    ]
  },

  // Playful pizzicato woodblock shuffle: C - Am - F - G7
  clue_babble: {
    stepsPerBar: 16,
    chords: [
      [55, 60, 64],
      [57, 60, 64],
      [53, 57, 60],
      [55, 59, 62, 65]
    ],
    bassRoots: [36, 45, 41, 43],
    bassStyle: 'walking',
    chordStyle: 'rhodes',
    leadStyle: 'marimba',
    drumStyle: 'rim',
    kick:   [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,1,0],
    snare:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    hat:    [1,0,1,0, 1,0,1,1, 1,0,1,0, 1,0,1,1],
    openH:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
    chordH: [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
    wood:   [0,1,0,1, 0,0,0,1, 0,1,0,0, 0,0,1,0],
    bassPt: [[0,1,0],[4,0.75,7],[8,0.9,0],[12,0.75,4]],
    lead: [
      [72,null,76,null, 79,null,76,null, 72,null,null,74, 76,null,null,null],
      [76,null,72,null, 69,null,72,null, 76,null,null,null, 74,null,72,null],
      [69,null,72,null, 77,null,74,null, 72,null,69,null, null,null,72,null],
      [74,null,77,null, 79,null,77,null, 74,null,71,null, 67,null,null,null]
    ]
  },

  // Carnival gypsy-swing calliope: Dm - A7 - Dm - Gm
  flea_market: {
    stepsPerBar: 16,
    chords: [
      [50, 53, 57],
      [52, 55, 57, 61],
      [50, 53, 57],
      [55, 58, 62]
    ],
    bassRoots: [38, 45, 38, 43],
    bassStyle: 'tuba',
    chordStyle: 'guitar',
    leadStyle: 'trumpet',
    drumStyle: 'jazz',
    kick:   [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
    snare:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1],
    hat:    [1,0,1,1, 1,0,1,1, 1,0,1,1, 1,0,1,0],
    openH:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
    chordH: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    bassPt: [[0,1,0],[8,0.95,7]],
    lead: [
      [74,null,77,null, 81,null,77,null, 74,null,76,null, 77,null,74,null],
      [73,null,76,null, 79,null,76,null, 73,null,70,null, 69,null,null,null],
      [74,null,77,null, 81,null,86,null, 81,null,77,null, 74,null,null,null],
      [79,null,77,null, 74,null,70,null, 74,null,73,null, 74,null,null,null]
    ]
  },

  // Glossy reality-TV pop: F#m - D - A - E
  housemate_chaos: {
    stepsPerBar: 16,
    chords: [
      [54, 57, 61],
      [50, 54, 57],
      [57, 61, 64],
      [52, 56, 59]
    ],
    bassRoots: [42, 38, 45, 40],
    bassStyle: 'synth',
    chordStyle: 'organ',
    leadStyle: 'brass',
    drumStyle: 'clap',
    kick:   [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
    snare:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    hat:    [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
    openH:  [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
    chordH: [1,0,0,1, 0,0,1,0, 0,0,1,0, 1,0,0,0],
    bassPt: [[0,1,0],[3,0.7,12],[6,0.85,0],[8,1,0],[11,0.7,7],[14,0.85,12]],
    lead: [
      [78,null,76,null, 73,null,null,73, 76,null,78,null, 81,null,null,null],
      [74,null,null,74, 78,null,81,null, 78,null,74,null, null,null,73,null],
      [76,null,73,null, 69,null,73,null, 76,null,81,null, 78,null,null,null],
      [76,null,null,76, 75,null,71,null, 76,null,78,null, 76,null,null,null]
    ]
  },

  // Crisp factory electro chiptune: Em - C - D - B7
  sort_sprint: {
    stepsPerBar: 16,
    chords: [
      [52, 55, 59],
      [48, 52, 55],
      [50, 54, 57],
      [47, 51, 54, 57]
    ],
    bassRoots: [40, 36, 38, 35],
    bassStyle: 'synth',
    chordStyle: 'clav',
    leadStyle: 'chip',
    drumStyle: 'clap',
    kick:   [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,1,0],
    snare:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    hat:    [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
    openH:  [0,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
    chordH: [1,0,1,0, 0,0,1,0, 1,0,1,0, 0,0,1,0],
    bassPt: [[0,1,0],[2,0.7,12],[4,0.9,0],[6,0.7,12],[8,1,0],[10,0.7,12],[12,0.9,0],[14,0.8,7]],
    lead: [
      [76,79,83,79, 76,71,76,79, 83,79,76,71, 76,null,79,null],
      [72,76,79,76, 72,67,72,76, 79,76,72,67, 72,null,76,null],
      [74,78,81,78, 74,69,74,78, 81,78,74,69, 74,null,78,null],
      [71,75,78,75, 71,78,81,78, 75,71,75,78, 83,null,null,null]
    ]
  },

  // Frantic sitcom ska-punk brass: G - D - Em - C
  chores_from_hell: {
    stepsPerBar: 16,
    chords: [
      [55, 59, 62],
      [50, 54, 57],
      [52, 55, 59],
      [48, 52, 55]
    ],
    bassRoots: [43, 38, 40, 36],
    bassStyle: 'walking',
    chordStyle: 'skank',
    leadStyle: 'brass',
    drumStyle: 'rock',
    kick:   [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,1,0],
    snare:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1],
    hat:    [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
    openH:  [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
    chordH: [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
    bassPt: [[0,1,0],[4,0.85,4],[8,0.9,7],[12,0.85,4]],
    lead: [
      [79,null,79,null, 83,null,79,null, 74,null,79,null, 83,null,null,null],
      [78,null,74,null, 78,null,81,null, 78,null,74,null, 69,null,null,null],
      [76,null,79,null, 83,null,79,null, 76,null,71,null, 76,null,null,null],
      [72,null,76,null, 79,null,76,null, 74,null,72,null, 71,null,null,null]
    ]
  },

  // Lush dreamy 3/4 celesta & harp waltz: Emaj7 - C#m7 - Amaj7 - B7 (NO harsh drums!)
  dream_deck: {
    stepsPerBar: 12,
    chords: [
      [52, 56, 59, 63],
      [49, 52, 56, 59],
      [57, 61, 64, 68],
      [59, 63, 66, 69]
    ],
    bassRoots: [40, 37, 45, 47],
    bassStyle: 'walking',
    chordStyle: 'pad',
    leadStyle: 'celesta',
    drumStyle: 'none',
    kick:   [0,0,0,0, 0,0,0,0, 0,0,0,0],
    snare:  [0,0,0,0, 0,0,0,0, 0,0,0,0],
    hat:    [0,0,0,0, 0,0,0,0, 0,0,0,0],
    openH:  [0,0,0,0, 0,0,0,0, 0,0,0,0],
    chordH: [1,0,0,0, 0,0,0,0, 0,0,0,0],
    bassPt: [[0,0.72,0],[4,0.45,7],[8,0.42,11]],
    lead: [
      [76,null,80,null, 83,null,75,null, 78,null,83,null],
      [73,null,76,null, 80,null,83,null, 80,null,76,null],
      [69,null,73,null, 76,null,80,null, 76,null,73,null],
      [71,null,75,null, 78,null,81,null, 78,null,75,null]
    ]
  },

  // Festive Mexican brass & marimba stadium fiesta: C - G7 - F - G7
  maraton: {
    stepsPerBar: 16,
    chords: [
      [55, 60, 64],
      [55, 59, 62, 65],
      [53, 57, 60, 65],
      [55, 59, 62, 65]
    ],
    bassRoots: [36, 43, 41, 43],
    bassStyle: 'tuba',
    chordStyle: 'guitar',
    leadStyle: 'trumpet',
    drumStyle: 'fiesta',
    kick:   [1,0,0,0, 0,0,1,0, 1,0,0,0, 0,0,1,0],
    snare:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,1,1],
    hat:    [1,0,1,1, 1,0,1,1, 1,0,1,1, 1,1,1,1],
    openH:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
    chordH: [0,0,1,0, 1,0,1,0, 0,0,1,0, 1,0,1,0],
    wood:   [1,0,0,1, 0,0,1,0, 1,0,0,1, 0,0,0,0],
    bassPt: [[0,1,0],[6,0.7,4],[8,0.95,7],[14,0.8,5]],
    // Harmonized mariachi thirds added automatically for maraton lead!
    lead: [
      [76,null,76,79, 84,null,79,null, 76,null,72,null, 74,null,76,null],
      [74,null,74,77, 83,null,79,null, 77,null,74,null, 71,null,74,null],
      [77,null,77,81, 84,null,81,null, 77,null,72,null, 77,null,81,null],
      [79,null,77,74, 71,null,74,null, 77,null,79,null, 83,null,null,null]
    ]
  }
};

export function createAudioEngine({ role = 'tv', getBendUI, getPartyAssets, getLang } = {}) {
  const isTv = role === 'tv';
  let muted = readFlag(MUTE_KEY, false);
  // TV music ON by default; phone music OFF by default so phones don't fight the TV!
  let musicMuted = readFlag(MUSIC_MUTE_KEY, !isTv);

  let ctx = null;
  let musicBus = null;
  let musicFilter = null;
  let musicGain = null;
  let duckGain = null;
  let sfxBus = null;
  let compressor = null;
  let lowShelf = null;
  let presenceEq = null;
  let masterGain = null;
  let noiseBuffer = null;
  let pinkBuffer = null;
  let voiceDucked = false;

  // Lookahead sequencer state (fallback while studio MP3s decode)
  let seqTimer = null;
  let seqPlaying = false;
  let nextNoteTime = 0;
  let stepIdx = 0;
  let barIdx = 0;

  // Studio-sampled & Lyria Web Audio playback state
  let musicPack = readMusicPack();
  const musicBuffers = new Map();
  const musicLoading = new Map();
  const stingBuffers = new Map();
  const stingLoading = new Map();
  const lyriaUrls = new Map();
  const lyriaStingUrls = new Map();
  const lyriaBuffers = new Map();
  const lyriaLoading = new Map();
  const lyriaStingBuffers = new Map();
  const lyriaStingLoading = new Map();
  let currentStudioTrack = '';
  let currentStudioSource = null;
  let musicMode = 'synth';
  let preloadingStarted = false;

  let activeSpec = {
    theme: 'lobby',
    section: 'groove',
    bpm: 108,
    energy: 56,
    swing: 18,
    key_shift: 0
  };
  let lastStateSnapshot = '';
  let lastGameId = 'lobby';
  let lastPhase = 'lobby';
  let lastRound = 1;
  let lastTimerMs = 0;
  let lastTimerTotalMs = 0;
  let lastTickSecond = -1;

  function resolveBend() {
    if (typeof getBendUI === 'function') {
      try { return getBendUI() || null; } catch { return null; }
    }
    return null;
  }

  function resolvePartyAssets() {
    if (typeof getPartyAssets === 'function') {
      try { return getPartyAssets() || null; } catch { return null; }
    }
    return null;
  }

  function silenceLegacyMusic() {
    if (!isTv) return;
    const pa = resolvePartyAssets();
    if (pa && typeof pa.setMusicMuted === 'function') {
      try { pa.setMusicMuted(true); } catch {}
    }
  }

  function buildNoiseBuffers(audioCtx) {
    const len = Math.floor(audioCtx.sampleRate * 1.5);
    const white = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const wd = white.getChannelData(0);
    for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1;
    noiseBuffer = white;

    const pink = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const pd = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const wn = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + wn * 0.0555179;
      b1 = 0.99332 * b1 + wn * 0.0750759;
      b2 = 0.96900 * b2 + wn * 0.1538520;
      b3 = 0.86650 * b3 + wn * 0.3104856;
      b4 = 0.55000 * b4 + wn * 0.5329522;
      b5 = -0.7616 * b5 - wn * 0.0168980;
      pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + wn * 0.5362) * 0.08;
      b6 = wn * 0.115926;
    }
    pinkBuffer = pink;
  }

  function pickStudioTrack(spec) {
    if (!spec) return 'lobby';
    if (spec.section === 'fanfare') return 'podium';
    if (STUDIO_TRACK_SET.has(spec.theme)) return spec.theme;
    return 'lobby';
  }

  function targetPlaybackRate(spec, round) {
    if (spec && spec.section === 'hurry') return 1.08;
    if (round >= 3) return 1.07;
    return 1.0;
  }

  function applyBusGains() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const isSampledMode = musicMode === 'studio' || musicMode === 'lyria';
    const mTarget = muted ? 0 : 0.9;
    const baseMusic = isSampledMode ? (isTv ? 0.44 : 0.24) : (isTv ? 0.38 : 0.24);
    const musTarget = muted || musicMuted ? 0 : baseMusic;
    const dTarget = voiceDucked ? 0.22 : 1.0;
    masterGain.gain.setTargetAtTime(mTarget, now, 0.025);
    musicGain.gain.setTargetAtTime(musTarget, now, 0.05);
    duckGain.gain.setTargetAtTime(dTarget, now, 0.075);
    const filterMap = isSampledMode ? STUDIO_FILTER_HZ : SECTION_FILTER_HZ;
    const fTarget = filterMap[activeSpec.section] || (isSampledMode ? 15000 : 3600);
    musicFilter.frequency.setTargetAtTime(fTarget, now, 0.18);
    musicFilter.Q.setTargetAtTime(
      isSampledMode ? 0.7 : (activeSpec.section === 'tension' ? 2.2 : 0.7),
      now,
      0.15
    );
    if (currentStudioSource && currentStudioSource.src) {
      try {
        const rate = targetPlaybackRate(activeSpec, lastRound);
        currentStudioSource.src.playbackRate.setTargetAtTime(rate, now, 0.25);
      } catch {}
    }
  }

  function ensureContext() {
    if (ctx) return ctx;
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      musicBus = ctx.createGain();
      musicBus.gain.value = 1.0;
      musicFilter = ctx.createBiquadFilter();
      musicFilter.type = 'lowpass';
      musicFilter.frequency.value = 3600;
      musicFilter.Q.value = 0.7;
      musicGain = ctx.createGain();
      musicGain.gain.value = 0;
      duckGain = ctx.createGain();
      duckGain.gain.value = 1.0;

      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.85;

      // Shared warm studio slapback send (85ms, LPF 2400Hz, wet 0.11)
      const slapDelay = ctx.createDelay(0.2);
      slapDelay.delayTime.value = 0.085;
      const slapLp = ctx.createBiquadFilter();
      slapLp.type = 'lowpass';
      slapLp.frequency.value = 2400;
      const slapWet = ctx.createGain();
      slapWet.gain.value = 0.11;

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.18;

      lowShelf = ctx.createBiquadFilter();
      lowShelf.type = 'lowshelf';
      lowShelf.frequency.value = 110;
      lowShelf.gain.value = 2.5;

      presenceEq = ctx.createBiquadFilter();
      presenceEq.type = 'peaking';
      presenceEq.frequency.value = 2800;
      presenceEq.Q.value = 1.1;
      presenceEq.gain.value = 1.5;

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.9;

      musicBus.connect(musicFilter);
      musicFilter.connect(musicGain);
      musicGain.connect(duckGain);
      duckGain.connect(compressor);

      sfxBus.connect(compressor);
      sfxBus.connect(slapDelay);
      slapDelay.connect(slapLp);
      slapLp.connect(slapWet);
      slapWet.connect(compressor);

      compressor.connect(lowShelf);
      lowShelf.connect(presenceEq);
      presenceEq.connect(masterGain);
      masterGain.connect(ctx.destination);

      buildNoiseBuffers(ctx);
      applyBusGains();
      return ctx;
    } catch {
      ctx = null;
      return null;
    }
  }

  /* ---------------------------------------------------------------- */
  /* Instrument Voices (Warm, Punchy Broadcast Studio Synthesis)      */
  /* ---------------------------------------------------------------- */
  function playTone(dest, freq, time, dur, type, peak, opts = {}) {
    if (!ctx || peak <= 0.0001) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), time);
    if (opts.detune) osc.detune.setValueAtTime(opts.detune, time);
    if (opts.slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), time + Math.max(0.015, opts.slideDur || dur));
    }
    const atk = opts.attack ?? 0.008;
    const rel = opts.release ?? dur;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(peak, time + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, time + atk + rel);

    if (opts.filterHz) {
      const flt = ctx.createBiquadFilter();
      flt.type = opts.filterType || 'lowpass';
      flt.frequency.setValueAtTime(opts.filterHz, time);
      if (opts.filterQ) flt.Q.setValueAtTime(opts.filterQ, time);
      if (opts.filterEnd) {
        flt.frequency.exponentialRampToValueAtTime(Math.max(40, opts.filterEnd), time + atk + rel);
      }
      osc.connect(flt);
      flt.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(dest);
    osc.start(time);
    osc.stop(time + atk + rel + 0.03);
  }

  function playNoiseBurst(dest, time, dur, peak, opts = {}) {
    if (!ctx || !noiseBuffer || peak <= 0.0001) return;
    const src = ctx.createBufferSource();
    src.buffer = opts.pink && pinkBuffer ? pinkBuffer : noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = opts.filterType || 'bandpass';
    flt.frequency.setValueAtTime(opts.freq || 2000, time);
    if (opts.freqEnd) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(60, opts.freqEnd), time + dur);
    }
    flt.Q.setValueAtTime(opts.q || 1.2, time);
    const g = ctx.createGain();
    const atk = opts.attack ?? 0.003;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(peak, time + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(dest);
    const startOff = Math.random() * 0.4;
    src.start(time, startOff, dur + 0.04);
  }

  function playKick(dest, time, vel = 0.8, style = 'tight') {
    const startHz = style === 'rock' ? 165 : style === 'fiesta' ? 148 : 138;
    const endHz = style === 'rock' ? 50 : 44;
    const dur = style === 'rock' ? 0.22 : 0.18;
    playTone(dest, startHz, time, dur, 'sine', 0.46 * vel, {
      attack: 0.002,
      release: dur,
      slideTo: endHz,
      slideDur: 0.085
    });
    // Subtle click transient for studio definition
    playTone(dest, 1100, time, 0.02, 'triangle', 0.12 * vel, {
      attack: 0.001,
      release: 0.018,
      slideTo: 180,
      slideDur: 0.018
    });
  }

  function playSnare(dest, time, vel = 0.6, style = 'tight') {
    if (style === 'rim') {
      playTone(dest, 820, time, 0.045, 'triangle', 0.18 * vel, { attack: 0.001, release: 0.04, slideTo: 520 });
      playNoiseBurst(dest, time, 0.035, 0.1 * vel, { filterType: 'bandpass', freq: 2400, q: 2.0 });
      return;
    }
    if (style === 'clap') {
      // Multi-tap 3-burst studio handclap
      for (let i = 0; i < 3; i++) {
        playNoiseBurst(dest, time + i * 0.011, i === 2 ? 0.13 : 0.028, (i === 2 ? 0.2 : 0.14) * vel, {
          filterType: 'bandpass',
          freq: 1450 + i * 250,
          q: 1.4
        });
      }
      playTone(dest, 210, time, 0.06, 'triangle', 0.08 * vel, { attack: 0.002, release: 0.055, slideTo: 120 });
      return;
    }
    if (style === 'brush') {
      playNoiseBurst(dest, time, 0.11, 0.12 * vel, { pink: true, filterType: 'bandpass', freq: 3200, q: 0.9, attack: 0.008 });
      playTone(dest, 185, time, 0.06, 'sine', 0.07 * vel, { attack: 0.003, release: 0.05, slideTo: 130 });
      return;
    }
    const noiseDur = style === 'rock' ? 0.17 : 0.12;
    playNoiseBurst(dest, time, noiseDur, (style === 'rock' ? 0.28 : 0.22) * vel, {
      filterType: 'highpass',
      freq: 1700,
      q: 0.8
    });
    playNoiseBurst(dest, time, 0.08, 0.16 * vel, {
      filterType: 'bandpass',
      freq: 3600,
      q: 1.2
    });
    playTone(dest, style === 'rock' ? 210 : 195, time, 0.09, 'triangle', 0.22 * vel, {
      attack: 0.002,
      release: 0.085,
      slideTo: 122,
      slideDur: 0.06
    });
  }

  function playHat(dest, time, vel = 0.4, open = false, shaker = false) {
    if (shaker) {
      playNoiseBurst(dest, time, open ? 0.09 : 0.055, 0.09 * vel, {
        pink: true,
        filterType: 'bandpass',
        freq: 5600,
        q: 1.5,
        attack: 0.009
      });
      return;
    }
    const dur = open ? 0.19 : 0.042;
    playNoiseBurst(dest, time, dur, (open ? 0.1 : 0.085) * vel, {
      filterType: 'highpass',
      freq: 7600,
      q: 0.9
    });
    playNoiseBurst(dest, time, dur * 0.8, 0.04 * vel, {
      filterType: 'bandpass',
      freq: 10800,
      q: 1.8
    });
  }

  function playWoodblock(dest, time, midi, vel = 0.35) {
    const f = midiHz(midi);
    playTone(dest, f, time, 0.06, 'sine', 0.16 * vel, { attack: 0.001, release: 0.055 });
    playTone(dest, f * 2.1, time, 0.03, 'triangle', 0.07 * vel, { attack: 0.001, release: 0.025 });
  }

  function playBass(dest, time, midi, dur, vel = 0.7, style = 'slap') {
    const f = midiHz(midi);
    if (style === 'slap') {
      playTone(dest, f, time, dur, 'sawtooth', 0.24 * vel, {
        attack: 0.004,
        release: dur * 0.85,
        filterHz: 1150,
        filterEnd: 220,
        filterQ: 2.2
      });
      playTone(dest, f, time, dur, 'triangle', 0.2 * vel, { attack: 0.004, release: dur * 0.9 });
    } else if (style === 'walking') {
      playTone(dest, f, time, dur, 'triangle', 0.3 * vel, {
        attack: 0.008,
        release: dur * 0.92,
        filterHz: 520,
        filterEnd: 180
      });
      playTone(dest, f * 2, time, dur * 0.35, 'sine', 0.06 * vel, { attack: 0.005, release: dur * 0.3 });
    } else if (style === 'rock') {
      playTone(dest, f, time, dur, 'sawtooth', 0.22 * vel, {
        detune: -5,
        attack: 0.004,
        release: dur * 0.85,
        filterHz: 850,
        filterEnd: 280
      });
      playTone(dest, f, time, dur, 'square', 0.14 * vel, {
        detune: 5,
        attack: 0.004,
        release: dur * 0.85,
        filterHz: 700
      });
    } else if (style === 'tuba') {
      playTone(dest, f, time, dur, 'sawtooth', 0.24 * vel, {
        attack: 0.018,
        release: dur * 0.88,
        filterHz: 460,
        filterEnd: 210,
        filterQ: 1.4
      });
      playTone(dest, f, time, dur, 'sine', 0.22 * vel, { attack: 0.015, release: dur * 0.9 });
    } else {
      // synth
      playTone(dest, f, time, dur, 'sawtooth', 0.22 * vel, {
        attack: 0.005,
        release: dur * 0.88,
        filterHz: 960,
        filterEnd: 240,
        filterQ: 2.0
      });
      playTone(dest, f * 0.5, time, dur, 'sine', 0.16 * vel, { attack: 0.006, release: dur * 0.9 });
    }
  }

  function playRhodesNote(dest, time, midi, dur, vel) {
    const f = midiHz(midi);
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const g = ctx.createGain();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(f, time);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(f * 2.0, time);
    modGain.gain.setValueAtTime(f * 1.15 * vel, time);
    modGain.gain.exponentialRampToValueAtTime(0.01, time + Math.min(0.45, dur));
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.095 * vel, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(g);
    g.connect(dest);
    carrier.start(time);
    mod.start(time);
    carrier.stop(time + dur + 0.04);
    mod.stop(time + dur + 0.04);
  }

  function playChord(dest, time, midis, dur, vel = 0.5, style = 'rhodes') {
    const n = midis.length || 1;
    const perNote = vel / Math.sqrt(n);
    for (let i = 0; i < midis.length; i++) {
      const m = midis[i];
      const f = midiHz(m);
      if (style === 'rhodes') {
        playRhodesNote(dest, time + i * 0.008, m, dur, perNote);
      } else if (style === 'brass') {
        playTone(dest, f, time, dur, 'sawtooth', 0.075 * perNote, {
          detune: -6,
          attack: 0.012,
          release: dur * 0.85,
          filterHz: 2600,
          filterEnd: 880,
          filterQ: 1.0
        });
        playTone(dest, f, time, dur, 'sawtooth', 0.075 * perNote, {
          detune: 6,
          attack: 0.012,
          release: dur * 0.85,
          filterHz: 2400,
          filterEnd: 850
        });
      } else if (style === 'clav') {
        playTone(dest, f, time, dur * 0.65, 'square', 0.07 * perNote, {
          attack: 0.003,
          release: dur * 0.5,
          filterType: 'bandpass',
          filterHz: 1850,
          filterQ: 1.8
        });
      } else if (style === 'skank') {
        playTone(dest, f, time, 0.075, 'sawtooth', 0.08 * perNote, {
          attack: 0.002,
          release: 0.068,
          filterType: 'bandpass',
          filterHz: 1650,
          filterQ: 1.3
        });
      } else if (style === 'guitar') {
        playTone(dest, f, time + i * 0.012, Math.min(0.24, dur), 'triangle', 0.1 * perNote, {
          attack: 0.003,
          release: Math.min(0.22, dur * 0.9),
          filterHz: 2400,
          filterEnd: 620
        });
      } else if (style === 'organ') {
        playTone(dest, f, time, dur, 'sine', 0.06 * perNote, { attack: 0.01, release: dur * 0.9 });
        playTone(dest, f * 2, time, dur, 'sine', 0.032 * perNote, { attack: 0.01, release: dur * 0.85 });
        playTone(dest, f * 3, time, dur, 'sine', 0.018 * perNote, { attack: 0.01, release: dur * 0.8 });
      } else {
        // lush slow-attack pad
        playTone(dest, f, time, dur, 'triangle', 0.065 * perNote, {
          detune: -5,
          attack: Math.min(0.28, dur * 0.28),
          release: dur * 0.92,
          filterHz: 1500
        });
        playTone(dest, f, time, dur, 'sawtooth', 0.03 * perNote, {
          detune: 5,
          attack: Math.min(0.32, dur * 0.3),
          release: dur * 0.9,
          filterHz: 1100
        });
      }
    }
  }

  function playLead(dest, time, midi, dur, vel = 0.5, style = 'brass') {
    const f = midiHz(midi);
    if (style === 'marimba') {
      playTone(dest, f, time, Math.min(0.32, dur), 'sine', 0.18 * vel, { attack: 0.002, release: Math.min(0.28, dur) });
      playTone(dest, f * 4, time, 0.045, 'sine', 0.055 * vel, { attack: 0.001, release: 0.04 });
    } else if (style === 'celesta') {
      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const g = ctx.createGain();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(f, time);
      mod.type = 'sine';
      mod.frequency.setValueAtTime(f * 3.0, time);
      modGain.gain.setValueAtTime(f * 0.75 * vel, time);
      modGain.gain.exponentialRampToValueAtTime(0.01, time + 0.38);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.11 * vel, time + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(g);
      g.connect(dest);
      carrier.start(time);
      mod.start(time);
      carrier.stop(time + dur + 0.05);
      mod.stop(time + dur + 0.05);
    } else if (style === 'vibraphone') {
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoG = ctx.createGain();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, time);
      lfo.frequency.value = 5.2;
      lfoG.gain.value = 0.028 * vel;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.12 * vel, time + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      lfo.connect(lfoG);
      lfoG.connect(g.gain);
      osc.connect(g);
      g.connect(dest);
      osc.start(time);
      lfo.start(time);
      osc.stop(time + dur + 0.04);
      lfo.stop(time + dur + 0.04);
    } else if (style === 'whistle') {
      playTone(dest, f * 0.96, time, dur, 'sine', 0.11 * vel, {
        attack: 0.025,
        release: dur * 0.85,
        slideTo: f,
        slideDur: 0.035
      });
    } else if (style === 'chip') {
      playTone(dest, f, time, dur * 0.85, 'square', 0.08 * vel, {
        attack: 0.003,
        release: dur * 0.72,
        filterHz: 2600
      });
    } else if (style === 'trumpet') {
      playTone(dest, f * 0.985, time, dur, 'sawtooth', 0.1 * vel, {
        detune: -4,
        attack: 0.015,
        release: dur * 0.85,
        slideTo: f,
        slideDur: 0.022,
        filterHz: 3200,
        filterEnd: 1200,
        filterQ: 1.4
      });
      playTone(dest, f, time, dur, 'triangle', 0.075 * vel, {
        detune: 4,
        attack: 0.015,
        release: dur * 0.85,
        filterHz: 2800
      });
    } else {
      // saw-brass
      playTone(dest, f, time, dur, 'sawtooth', 0.105 * vel, {
        detune: -5,
        attack: 0.01,
        release: dur * 0.85,
        filterHz: 2800,
        filterEnd: 1050,
        filterQ: 1.2
      });
      playTone(dest, f, time, dur, 'sawtooth', 0.08 * vel, {
        detune: 5,
        attack: 0.01,
        release: dur * 0.85,
        filterHz: 2500,
        filterEnd: 980
      });
    }
  }

  /* ---------------------------------------------------------------- */
  /* Lookahead 16-Step (and 12-Step Waltz) Procedural Sequencer       */
  /* ---------------------------------------------------------------- */
  function scheduleStep(bar, step, time, stepSec) {
    if (!ctx || !musicBus || muted || musicMuted) return;
    const theme = THEMES[activeSpec.theme] || THEMES.lobby;
    const section = activeSpec.section || 'groove';
    const shift = asNum(activeSpec.key_shift, 0);
    const stepsPerBar = theme.stepsPerBar || 16;
    const chord = theme.chords[bar % theme.chords.length];
    const root = theme.bassRoots[bar % theme.bassRoots.length];
    const isThink = section === 'think';
    const isTension = section === 'tension';
    const isShowdown = section === 'showdown';
    const isHurry = section === 'hurry';
    const isFanfare = section === 'fanfare';

    const swingFrac = Math.min(0.32, Math.max(0, asNum(activeSpec.swing, 0) / 100));
    const swingOffset = (step % 2 === 1) ? stepSec * swingFrac : 0;
    const t = time + swingOffset;

    // Drums (dream_deck uses zero harsh drums!)
    if (theme.drumStyle !== 'none') {
      const kickVel = isHurry ? 0.95 : isThink ? 0.58 : isShowdown || isFanfare ? 0.88 : 0.76;
      const snareVel = isHurry ? 0.82 : isThink ? 0.45 : isShowdown || isFanfare ? 0.74 : 0.62;
      const hatVel = isHurry ? 0.65 : isThink ? 0.34 : 0.5;

      if (theme.kick[step]) playKick(musicBus, t, kickVel, theme.drumStyle);
      if (isHurry && step % 4 === 0 && !theme.kick[step]) playKick(musicBus, t, 0.72, theme.drumStyle);

      if (theme.snare[step]) {
        playSnare(musicBus, t, snareVel, theme.drumStyle === 'fiesta' ? 'tight' : theme.drumStyle);
      }
      if ((isShowdown || isFanfare) && theme.drumStyle !== 'brush' && (step === 4 || step === 12)) {
        playSnare(musicBus, t + 0.006, 0.42, 'clap');
      }

      if (theme.hat[step] || (isHurry && step % 2 === 1) || (isTension && step % 2 === 0)) {
        const useShaker = theme.drumStyle === 'fiesta' || theme.drumStyle === 'jazz';
        playHat(musicBus, t, hatVel * (step % 2 === 0 ? 1 : 0.72), false, useShaker);
      }
      if (theme.openH && theme.openH[step] && !isThink) {
        playHat(musicBus, t, 0.42, true, false);
      }
      if (theme.wood && theme.wood[step]) {
        playWoodblock(musicBus, t, 76 + (step % 3) * 2 + shift, isThink ? 0.25 : 0.38);
      }
      if (isHurry && step % 4 === 0) {
        playWoodblock(musicBus, t, step === 0 ? 88 : 84, 0.28);
      }
      // Lively bar-4 fill for Fiesta / Maratón
      if (theme.drumStyle === 'fiesta' && bar === 3 && step >= 12 && !isThink) {
        playSnare(musicBus, t, 0.48 + (step - 12) * 0.08, 'tight');
      }
    }

    // Bassline
    if (theme.bassPt) {
      for (let i = 0; i < theme.bassPt.length; i++) {
        const [bs, bv, semi] = theme.bassPt[i];
        if (bs === step) {
          const bDur = theme.bassStyle === 'tuba' ? stepSec * 2.2 : stepSec * 2.4;
          const bVel = isThink ? bv * 0.75 : isHurry ? bv * 0.92 : bv * 0.85;
          playBass(musicBus, t, root + semi + shift, bDur, bVel, theme.bassStyle);
          break;
        }
      }
    }

    // Chords
    if (theme.chordH && theme.chordH[step]) {
      const shifted = chord.map((m) => m + shift);
      const isPad = theme.chordStyle === 'pad';
      const cDur = isPad ? stepSec * (stepsPerBar * 0.96) : theme.chordStyle === 'skank' ? stepSec * 0.8 : stepSec * 2.6;
      const cVel = isPad ? 0.7 : isThink ? 0.42 : isShowdown || isFanfare ? 0.68 : 0.56;
      playChord(musicBus, t, shifted, cDur, cVel, theme.chordStyle);
    }

    // Lead Hook (sparingly pulled back during 'think', big and bold on 'showdown'/'fanfare')
    const barLead = theme.lead[bar % theme.lead.length];
    const leadNote = barLead ? barLead[step] : null;
    if (leadNote !== null && leadNote !== undefined) {
      const playIt = isShowdown || isFanfare || isHurry ||
        (section === 'groove' && (bar % 2 === 1 || theme.leadStyle === 'celesta' || theme.leadStyle === 'marimba')) ||
        (isTension && step < 12) ||
        (isThink && bar % 2 === 0 && step % 4 === 0);
      if (playIt) {
        const lVel = isShowdown || isFanfare ? 0.62 : isThink ? 0.34 : 0.48;
        const lDur = theme.leadStyle === 'celesta' ? stepSec * 4.5 : stepSec * 2.1;
        playLead(musicBus, t, leadNote + shift, lDur, lVel, theme.leadStyle);
        // Diatonic harmonized mariachi trumpets for Maratón (zero out-of-key clashes)
        if (activeSpec.theme === 'maraton' && !isThink) {
          const MARIACHI_THIRD = { 71: 67, 72: 67, 74: 71, 76: 72, 77: 74, 79: 76, 81: 77, 83: 79, 84: 79 };
          const harm = (bar % 2 === 1 && leadNote === 79) ? 74
            : (bar === 2 && leadNote === 72) ? 69
            : (MARIACHI_THIRD[leadNote] ?? (leadNote - 4));
          playLead(musicBus, t, harm + shift, lDur * 0.92, lVel * 0.72, 'trumpet');
        }
      }
    }
    // Fanfare shimmer chimes
    if (isFanfare && step === 0) {
      chord.forEach((m, idx) => {
        playLead(musicBus, t + idx * 0.055, m + 12 + shift, stepSec * 3.8, 0.32, 'celesta');
      });
    }
  }

  function sequencerTick() {
    if (!seqPlaying || !ctx || ctx.state !== 'running') return;
    const lookahead = 0.12;
    const bpm = Math.max(60, Math.min(185, asNum(activeSpec.bpm, 108)));
    const theme = THEMES[activeSpec.theme] || THEMES.lobby;
    const stepsPerBar = theme.stepsPerBar || 16;
    const stepSec = (60 / bpm) / 4; // 16th note (or 3/4 waltz pulse)

    // Guard against huge jumps after tab backgrounding
    if (nextNoteTime < ctx.currentTime - 0.2) {
      nextNoteTime = ctx.currentTime + 0.03;
    }

    while (nextNoteTime < ctx.currentTime + lookahead) {
      scheduleStep(barIdx, stepIdx, nextNoteTime, stepSec);
      nextNoteTime += stepSec;
      stepIdx++;
      if (stepIdx >= stepsPerBar) {
        stepIdx = 0;
        barIdx = (barIdx + 1) % 4;
      }
    }
  }

  function startSequencer() {
    if (seqPlaying || muted || musicMuted) return;
    if (!ctx || ctx.state !== 'running') return;
    seqPlaying = true;
    nextNoteTime = ctx.currentTime + 0.04;
    if (!seqTimer) {
      seqTimer = setInterval(sequencerTick, 25);
    }
  }

  function stopSequencer() {
    seqPlaying = false;
    if (seqTimer) {
      clearInterval(seqTimer);
      seqTimer = null;
    }
  }

  /* ---------------------------------------------------------------- */
  /* Studio-Sampled & Lyria MP3 Loop Crossfader & Stinger Player      */
  /* ---------------------------------------------------------------- */
  function buildManifestAssetUrl(rel, version, base) {
    if (!rel) return '';
    const cleanBase = String(base || '/assets').replace(/\/+$/, '');
    const cleanRel = String(rel).replace(/^\/+/, '');
    const full = `${cleanBase}/${cleanRel}`;
    if (version && !cleanRel.includes('?')) {
      return `${full}?v=${encodeURIComponent(version)}`;
    }
    return full;
  }

  function setAssetManifest(manifest, assetsBase = '/assets') {
    lyriaUrls.clear();
    lyriaStingUrls.clear();
    if (manifest && typeof manifest === 'object') {
      const ver = manifest.asset_version || '';
      const ml = manifest.music_lyria;
      if (ml && typeof ml === 'object') {
        STUDIO_TRACKS.forEach((track) => {
          if (typeof ml[track] === 'string' && ml[track].trim()) {
            lyriaUrls.set(track, buildManifestAssetUrl(ml[track].trim(), ver, assetsBase));
          }
        });
      }
      const mls = manifest.music_lyria_stings;
      if (mls && typeof mls === 'object') {
        STUDIO_STINGS.forEach((cue) => {
          if (typeof mls[cue] === 'string' && mls[cue].trim()) {
            lyriaStingUrls.set(cue, buildManifestAssetUrl(mls[cue].trim(), ver, assetsBase));
          }
        });
      }
    }
    if (!muted && !musicMuted && ctx && ctx.state === 'running' && musicPack === 'lyria') {
      const track = pickStudioTrack(activeSpec);
      if (lyriaUrls.has(track)) loadLyriaBuffer(track);
      if (isTv) lyriaStingUrls.forEach((_, cue) => loadLyriaStingBuffer(cue));
      startOrCrossfadeStudioTrack(track);
    }
  }

  function loadMusicBuffer(track) {
    if (!track || !STUDIO_TRACK_SET.has(track)) return Promise.resolve(null);
    if (musicBuffers.has(track)) return Promise.resolve(musicBuffers.get(track));
    if (musicLoading.has(track)) return musicLoading.get(track);
    if (typeof fetch !== 'function') return Promise.resolve(null);
    const p = fetch(`./music/${track}.mp3`)
      .then((res) => (res && res.ok ? res.arrayBuffer() : null))
      .then((ab) => {
        if (!ab) return null;
        const c = ensureContext();
        if (!c) return null;
        return c.decodeAudioData(ab.slice(0));
      })
      .then((buf) => {
        musicLoading.delete(track);
        if (!buf) return null;
        musicBuffers.set(track, buf);
        if (!muted && !musicMuted && ctx && ctx.state === 'running' && musicPack !== 'synth') {
          if (pickStudioTrack(activeSpec) === track) {
            if (!currentStudioSource || (musicPack === 'studio' && currentStudioSource.pack !== 'studio') || currentStudioTrack !== track) {
              startOrCrossfadeStudioTrack(track);
            }
          }
        }
        return buf;
      })
      .catch(() => {
        musicLoading.delete(track);
        return null;
      });
    musicLoading.set(track, p);
    return p;
  }

  function loadLyriaBuffer(track) {
    // Zero-404 rule: never fetch any Lyria URL unless explicitly registered in manifest.music_lyria
    if (!track || !lyriaUrls.has(track)) return Promise.resolve(null);
    if (lyriaBuffers.has(track)) return Promise.resolve(lyriaBuffers.get(track));
    if (lyriaLoading.has(track)) return lyriaLoading.get(track);
    if (typeof fetch !== 'function') return Promise.resolve(null);
    const url = lyriaUrls.get(track);
    const p = fetch(url)
      .then((res) => (res && res.ok ? res.arrayBuffer() : null))
      .then((ab) => {
        if (!ab) return null;
        const c = ensureContext();
        if (!c) return null;
        return c.decodeAudioData(ab.slice(0));
      })
      .then((buf) => {
        lyriaLoading.delete(track);
        if (!buf) return null;
        lyriaBuffers.set(track, buf);
        if (!muted && !musicMuted && ctx && ctx.state === 'running' && musicPack === 'lyria') {
          if (pickStudioTrack(activeSpec) === track) {
            if (!currentStudioSource || currentStudioSource.pack !== 'lyria' || currentStudioTrack !== track) {
              startOrCrossfadeStudioTrack(track);
            }
          }
        }
        return buf;
      })
      .catch(() => {
        lyriaLoading.delete(track);
        return null;
      });
    lyriaLoading.set(track, p);
    return p;
  }

  function loadStingBuffer(cue) {
    if (!cue) return Promise.resolve(null);
    if (stingBuffers.has(cue)) return Promise.resolve(stingBuffers.get(cue));
    if (stingLoading.has(cue)) return stingLoading.get(cue);
    if (typeof fetch !== 'function') return Promise.resolve(null);
    const p = fetch(`./music/stings/${cue}.mp3`)
      .then((res) => (res && res.ok ? res.arrayBuffer() : null))
      .then((ab) => {
        if (!ab) return null;
        const c = ensureContext();
        if (!c) return null;
        return c.decodeAudioData(ab.slice(0));
      })
      .then((buf) => {
        stingLoading.delete(cue);
        if (!buf) return null;
        stingBuffers.set(cue, buf);
        return buf;
      })
      .catch(() => {
        stingLoading.delete(cue);
        return null;
      });
    stingLoading.set(cue, p);
    return p;
  }

  function loadLyriaStingBuffer(cue) {
    if (!cue || !lyriaStingUrls.has(cue)) return Promise.resolve(null);
    if (lyriaStingBuffers.has(cue)) return Promise.resolve(lyriaStingBuffers.get(cue));
    if (lyriaStingLoading.has(cue)) return lyriaStingLoading.get(cue);
    if (typeof fetch !== 'function') return Promise.resolve(null);
    const p = fetch(lyriaStingUrls.get(cue))
      .then((res) => (res && res.ok ? res.arrayBuffer() : null))
      .then((ab) => {
        if (!ab) return null;
        const c = ensureContext();
        if (!c) return null;
        return c.decodeAudioData(ab.slice(0));
      })
      .then((buf) => {
        lyriaStingLoading.delete(cue);
        if (!buf) return null;
        lyriaStingBuffers.set(cue, buf);
        return buf;
      })
      .catch(() => {
        lyriaStingLoading.delete(cue);
        return null;
      });
    lyriaStingLoading.set(cue, p);
    return p;
  }

  function preloadCoreAudio() {
    if (preloadingStarted) return;
    preloadingStarted = true;
    const initialTrack = pickStudioTrack(activeSpec);
    loadMusicBuffer(initialTrack);
    if (initialTrack !== 'lobby') loadMusicBuffer('lobby');
    if (lyriaUrls.has(initialTrack)) loadLyriaBuffer(initialTrack);
    if (isTv) {
      STUDIO_STINGS.forEach((cue) => loadStingBuffer(cue));
      lyriaStingUrls.forEach((_, cue) => loadLyriaStingBuffer(cue));
      // Warm remaining OST loops gently after core boot
      setTimeout(() => {
        if (!ctx) return;
        loadMusicBuffer('podium');
        STUDIO_TRACKS.forEach((tr) => {
          if (!musicBuffers.has(tr) && !musicLoading.has(tr)) loadMusicBuffer(tr);
        });
      }, 1500);
    }
  }

  function stopStudioTrack(fadeSec = 0.08) {
    const prev = currentStudioSource;
    currentStudioSource = null;
    currentStudioTrack = '';
    musicMode = 'synth';
    if (prev && prev.src && prev.gain && ctx) {
      try {
        const now = ctx.currentTime;
        prev.gain.gain.cancelScheduledValues(now);
        prev.gain.gain.setValueAtTime(Math.max(0.0001, prev.gain.gain.value), now);
        prev.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
        prev.src.stop(now + fadeSec + 0.04);
      } catch {}
    }
  }

  function startOrCrossfadeStudioTrack(track) {
    if (!ctx || !musicBus || muted || musicMuted) return false;
    if (ctx.state !== 'running') return false;
    if (musicPack === 'synth') {
      stopStudioTrack(0.18);
      musicMode = 'synth';
      applyBusGains();
      return false;
    }

    const target = STUDIO_TRACK_SET.has(track) ? track : 'lobby';
    let targetPack = 'studio';
    let buf = null;

    if (musicPack === 'lyria' && lyriaUrls.has(target)) {
      const lb = lyriaBuffers.get(target);
      if (lb) {
        targetPack = 'lyria';
        buf = lb;
      } else {
        loadLyriaBuffer(target);
        // Seamless per-track fallback to FluidSynth studio while Lyria decodes
        buf = musicBuffers.get(target) || null;
        if (!buf) loadMusicBuffer(target);
      }
    } else {
      buf = musicBuffers.get(target) || null;
      if (!buf) loadMusicBuffer(target);
    }

    if (!buf) return false;

    if (currentStudioSource && currentStudioSource.pack === targetPack && currentStudioTrack === target) {
      musicMode = targetPack;
      stopSequencer();
      applyBusGains();
      return true;
    }

    const now = ctx.currentTime;
    const hadPrev = Boolean(currentStudioSource && currentStudioSource.src);
    const fadeDur = hadPrev ? 0.55 : 0.16;

    if (hadPrev) {
      const old = currentStudioSource;
      try {
        old.gain.gain.cancelScheduledValues(now);
        old.gain.gain.setValueAtTime(Math.max(0.0001, old.gain.gain.value), now);
        old.gain.gain.linearRampToValueAtTime(0.0001, now + fadeDur);
        old.src.stop(now + fadeDur + 0.08);
      } catch {}
    }

    stopSequencer();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.setValueAtTime(targetPlaybackRate(activeSpec, lastRound), now);

    const srcGain = ctx.createGain();
    srcGain.gain.setValueAtTime(0.0001, now);
    srcGain.gain.linearRampToValueAtTime(1.0, now + fadeDur);

    src.connect(srcGain);
    srcGain.connect(musicBus);
    src.start(now);

    currentStudioSource = { pack: targetPack, track: target, src, gain: srcGain };
    currentStudioTrack = target;
    musicMode = targetPack;
    applyBusGains();
    return true;
  }

  function startMusic() {
    if (muted || musicMuted) return;
    if (!ctx || ctx.state !== 'running') return;
    if (musicPack === 'synth') {
      stopStudioTrack(0.18);
      musicMode = 'synth';
      applyBusGains();
      startSequencer();
      return;
    }
    preloadCoreAudio();
    const track = pickStudioTrack(activeSpec);
    if (!startOrCrossfadeStudioTrack(track)) {
      startSequencer();
    }
  }

  /* ---------------------------------------------------------------- */
  /* 35+ Layered Broadcast Studio SFX + Legacy Aliases                */
  /* ---------------------------------------------------------------- */
  let joinFoleyIdx = 0;
  let introZapIdx = 0;
  let tuningBlipIdx = 0;

  function stingDuck(holdMs = 140) {
    if (!ctx || !duckGain) return;
    try {
      const now = ctx.currentTime;
      duckGain.gain.cancelScheduledValues(now);
      duckGain.gain.setTargetAtTime(0.02, now, 0.015);
      duckGain.gain.setTargetAtTime(1.0, now + holdMs / 1000, 0.14);
    } catch {}
  }

  function playStudioSting(stingKey, out, now) {
    if (musicPack === 'synth') return false;
    let buf = null;
    if (musicPack === 'lyria' && lyriaStingUrls.has(stingKey)) {
      buf = lyriaStingBuffers.get(stingKey) || null;
      if (!buf) loadLyriaStingBuffer(stingKey);
    }
    if (!buf) {
      buf = stingBuffers.get(stingKey) || null;
      if (!buf) {
        loadStingBuffer(stingKey);
        return false;
      }
    }
    const hold = stingKey === 'podium_fanfare' ? 320 : stingKey === 'truth_choir' ? 240 : 180;
    stingDuck(hold);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.setValueAtTime(stingKey === 'podium_fanfare' ? 1.0 : 0.92, now);
    src.connect(g);
    g.connect(out);
    src.start(now);
    return true;
  }

  function playSfx(rawName, opts = null) {
    if (muted) return;
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') {
      c.resume().then(() => {
        if (!muted && c.state === 'running') playSfx(rawName, opts);
      }).catch(() => {});
      return;
    }
    if (c.state !== 'running') return;
    const now = c.currentTime;
    const out = sfxBus;

    const ALIASES = {
      join: 'player_join',
      start: 'game_start_sting',
      submit: 'submit_lock',
      vote: 'vote_pop',
      reveal: 'quip_slam',
      fanfare: 'quiplash_fanfare',
      buzzer: 'buzzer_horn',
      cheer: 'crowd_cheer',
      groan: 'crowd_groan',
      steal_alarm: 'steal_siren',
      chime_hit: 'clue_chime'
    };
    const name = ALIASES[rawName] || rawName;

    const stingKey = SFX_TO_STING[name];
    if (stingKey && playStudioSting(stingKey, out, now)) {
      return;
    }

    switch (name) {
      case 'game_start_sting':
        stingDuck(150);
        playKick(out, now, 0.9, 'rock');
        playChord(out, now, [48, 55, 60, 64], 0.24, 0.6, 'brass');
        playChord(out, now + 0.14, [55, 62, 67, 71], 0.24, 0.65, 'brass');
        playChord(out, now + 0.28, [60, 64, 67, 72], 0.55, 0.78, 'brass');
        playSnare(out, now + 0.28, 0.55, 'clap');
        playLead(out, now + 0.3, 84, 0.5, 0.45, 'celesta');
        break;
      case 'player_join': {
        const slot = (opts && Number.isFinite(opts.slot) ? Math.abs(opts.slot | 0) : (joinFoleyIdx++)) % 8;
        if (slot === 0) {
          // Spring boing
          playTone(out, 210, now, 0.22, 'sine', 0.28, { attack: 0.004, release: 0.2, slideTo: 520, slideDur: 0.14 });
          playLead(out, now + 0.08, 76, 0.14, 0.32, 'celesta');
        } else if (slot === 1) {
          // Rubber duck quack
          playTone(out, 420, now, 0.09, 'sawtooth', 0.15, { attack: 0.005, release: 0.07, slideTo: 300, filterHz: 1100, filterEnd: 620, filterQ: 3.5 });
          playTone(out, 455, now + 0.09, 0.11, 'sawtooth', 0.15, { attack: 0.005, release: 0.09, slideTo: 270, filterHz: 1200, filterEnd: 580, filterQ: 3.5 });
        } else if (slot === 2) {
          // Slide whistle up
          playTone(out, 520, now, 0.2, 'sine', 0.2, { attack: 0.006, release: 0.14, slideTo: 1320, slideDur: 0.17 });
        } else if (slot === 3) {
          // Kazoo chirp buzz
          playTone(out, 310, now, 0.16, 'square', 0.11, { attack: 0.005, release: 0.12, slideTo: 480, filterHz: 1450, filterQ: 2.2 });
        } else if (slot === 4) {
          // Cartoon gulp pop
          playTone(out, 240, now, 0.08, 'sine', 0.24, { attack: 0.003, release: 0.06, slideTo: 690, slideDur: 0.05 });
          playTone(out, 610, now + 0.07, 0.09, 'triangle', 0.16, { attack: 0.003, release: 0.08, slideTo: 340 });
        } else if (slot === 5) {
          // Party horn toot
          playChord(out, now, [64, 67, 72], 0.18, 0.36, 'brass');
        } else if (slot === 6) {
          // Classic marimba triad
          playLead(out, now, 67, 0.16, 0.48, 'marimba');
          playLead(out, now + 0.075, 72, 0.18, 0.52, 'marimba');
          playLead(out, now + 0.15, 76, 0.28, 0.54, 'celesta');
        } else {
          // Muted trumpet pop
          playTone(out, 392, now, 0.08, 'sawtooth', 0.13, { attack: 0.004, release: 0.06, filterHz: 950, filterQ: 2.4 });
          playTone(out, 523, now + 0.08, 0.16, 'sawtooth', 0.14, { attack: 0.004, release: 0.12, filterHz: 1200, filterQ: 2.4 });
        }
        break;
      }
      case 'quiplash_fanfare':
        stingDuck(160);
        playChord(out, now, [60, 64, 67], 0.16, 0.58, 'brass');
        playChord(out, now + 0.12, [64, 67, 72], 0.16, 0.6, 'brass');
        playChord(out, now + 0.24, [67, 72, 76], 0.48, 0.72, 'brass');
        playSnare(out, now + 0.24, 0.5, 'clap');
        playLead(out, now + 0.26, 84, 0.52, 0.4, 'celesta');
        break;
      case 'quip_slam':
        stingDuck(130);
        playKick(out, now, 1.0, 'rock');
        playSnare(out, now + 0.015, 0.72, 'tight');
        playChord(out, now, [55, 59, 62, 65], 0.28, 0.62, 'brass');
        break;
      case 'truth_choir':
        stingDuck(150);
        playChord(out, now, [60, 64, 67, 71, 74], 0.85, 0.68, 'pad');
        playLead(out, now + 0.06, 76, 0.5, 0.38, 'celesta');
        playLead(out, now + 0.14, 79, 0.55, 0.4, 'celesta');
        playLead(out, now + 0.22, 84, 0.65, 0.42, 'celesta');
        break;
      case 'bluff_boing':
        playTone(out, 190, now, 0.3, 'triangle', 0.34, { attack: 0.004, release: 0.28, slideTo: 540, slideDur: 0.12 });
        playTone(out, 520, now + 0.12, 0.22, 'sine', 0.22, { attack: 0.006, release: 0.2, slideTo: 280, slideDur: 0.2 });
        break;
      case 'wrestling_bell':
        for (let i = 0; i < 3; i++) {
          const bt = now + i * 0.19;
          playTone(out, 1180, bt, 0.42, 'sine', 0.28, { attack: 0.001, release: 0.4 });
          playTone(out, 2360, bt, 0.3, 'sine', 0.14, { attack: 0.001, release: 0.28 });
          playTone(out, 3190, bt, 0.22, 'triangle', 0.09, { attack: 0.001, release: 0.2 });
        }
        break;
      case 'tag_in_roar':
        playNoiseBurst(out, now, 0.85, 0.24, { pink: true, filterType: 'bandpass', freq: 520, freqEnd: 1650, q: 0.7, attack: 0.12 });
        playChord(out, now, [52, 59, 64], 0.42, 0.68, 'brass');
        playKick(out, now, 0.9, 'rock');
        break;
      case 'dial_sweep':
        playTone(out, 280, now, 0.28, 'triangle', 0.2, { attack: 0.01, release: 0.26, slideTo: 880, slideDur: 0.24 });
        playLead(out, now + 0.24, 81, 0.35, 0.4, 'celesta');
        break;
      case 'projector_click':
        playNoiseBurst(out, now, 0.035, 0.26, { filterType: 'bandpass', freq: 2600, q: 2.2 });
        playTone(out, 640, now + 0.01, 0.025, 'square', 0.09, { attack: 0.001, release: 0.02, slideTo: 240 });
        playNoiseBurst(out, now + 0.048, 0.03, 0.16, { filterType: 'bandpass', freq: 1800, q: 2.0 });
        break;
      case 'crowd_cheer':
        playNoiseBurst(out, now, 0.95, 0.26, { pink: true, filterType: 'bandpass', freq: 950, freqEnd: 2100, q: 0.65, attack: 0.09 });
        for (let i = 0; i < 6; i++) {
          playSnare(out, now + 0.04 + i * 0.085 + Math.random() * 0.02, 0.26, 'clap');
        }
        playChord(out, now + 0.04, [60, 64, 67, 72], 0.45, 0.34, 'brass');
        break;
      case 'crowd_groan':
        playNoiseBurst(out, now, 0.65, 0.2, { pink: true, filterType: 'bandpass', freq: 580, freqEnd: 280, q: 1.5, attack: 0.08 });
        playTone(out, 260, now + 0.05, 0.45, 'sawtooth', 0.12, {
          attack: 0.04,
          release: 0.4,
          slideTo: 155,
          filterHz: 680
        });
        break;
      case 'clue_chime':
        playLead(out, now, 74, 0.24, 0.48, 'celesta');
        playLead(out, now + 0.08, 79, 0.26, 0.5, 'celesta');
        playLead(out, now + 0.16, 86, 0.42, 0.54, 'celesta');
        break;
      case 'gavel_bang':
        playTone(out, 170, now, 0.12, 'triangle', 0.45, { attack: 0.001, release: 0.1, slideTo: 65 });
        playNoiseBurst(out, now, 0.06, 0.28, { filterType: 'bandpass', freq: 1100, q: 2.4 });
        playTone(out, 195, now + 0.16, 0.11, 'triangle', 0.38, { attack: 0.001, release: 0.1, slideTo: 70 });
        playNoiseBurst(out, now + 0.16, 0.055, 0.22, { filterType: 'bandpass', freq: 1200, q: 2.4 });
        break;
      case 'boomerang_whoosh':
        playNoiseBurst(out, now, 0.38, 0.24, { pink: true, filterType: 'bandpass', freq: 380, freqEnd: 2800, q: 1.6, attack: 0.06 });
        playTone(out, 280, now, 0.34, 'sine', 0.18, { attack: 0.05, release: 0.28, slideTo: 720, slideDur: 0.16 });
        playNoiseBurst(out, now + 0.22, 0.28, 0.16, { pink: true, filterType: 'bandpass', freq: 2400, freqEnd: 520, q: 1.8 });
        break;
      case 'sort_streak':
        [69, 73, 76, 81].forEach((m, i) => playLead(out, now + i * 0.055, m, 0.2, 0.44, 'chip'));
        break;
      case 'chore_ding':
        playTone(out, 1046.5, now, 0.35, 'sine', 0.26, { attack: 0.002, release: 0.34 });
        playTone(out, 2093, now, 0.22, 'sine', 0.12, { attack: 0.002, release: 0.2 });
        playLead(out, now + 0.08, 79, 0.32, 0.35, 'celesta');
        break;
      case 'selfish_siren':
        for (let i = 0; i < 2; i++) {
          const st = now + i * 0.22;
          playTone(out, 620, st, 0.2, 'sawtooth', 0.16, {
            attack: 0.01,
            release: 0.18,
            slideTo: 980,
            slideDur: 0.1,
            filterHz: 2200
          });
        }
        break;
      case 'dream_harp':
        [64, 68, 71, 75, 76, 80, 83].forEach((m, i) => {
          playLead(out, now + i * 0.052, m, 0.65, 0.38, 'celesta');
        });
        break;
      case 'maraton_trumpet':
        playLead(out, now, 72, 0.12, 0.46, 'trumpet');
        playLead(out, now, 68, 0.12, 0.32, 'trumpet');
        playLead(out, now + 0.11, 76, 0.12, 0.48, 'trumpet');
        playLead(out, now + 0.11, 72, 0.12, 0.34, 'trumpet');
        playLead(out, now + 0.22, 79, 0.42, 0.56, 'trumpet');
        playLead(out, now + 0.22, 76, 0.42, 0.4, 'trumpet');
        playKick(out, now + 0.22, 0.72, 'fiesta');
        break;
      case 'maraton_hop':
        // Bouncy rising marimba/spring pop (260Hz -> 580Hz)
        playTone(out, 260, now, 0.14, 'sine', 0.3, {
          attack: 0.003,
          release: 0.13,
          slideTo: 580,
          slideDur: 0.095
        });
        playTone(out, 260, now, 0.1, 'triangle', 0.18, {
          attack: 0.002,
          release: 0.095,
          slideTo: 580,
          slideDur: 0.085,
          filterHz: 2200
        });
        break;
      case 'maraton_igno_step':
        // Low ominous brass/timpani thud (115Hz -> 62Hz)
        playTone(out, 115, now, 0.28, 'sine', 0.38, {
          attack: 0.004,
          release: 0.26,
          slideTo: 62,
          slideDur: 0.18
        });
        playTone(out, 115, now, 0.22, 'sawtooth', 0.15, {
          attack: 0.008,
          release: 0.2,
          slideTo: 62,
          slideDur: 0.16,
          filterHz: 420,
          filterEnd: 180,
          filterQ: 1.5
        });
        break;
      case 'lobby_vote':
        // Snappy tactile two-note click-chime (520Hz -> 780Hz)
        playTone(out, 520, now, 0.075, 'triangle', 0.22, {
          attack: 0.002,
          release: 0.07
        });
        playTone(out, 780, now + 0.055, 0.12, 'sine', 0.24, {
          attack: 0.002,
          release: 0.115
        });
        break;
      case 'steal_siren':
        [0, 0.14, 0.28].forEach((off, i) => {
          playTone(out, i % 2 === 0 ? 740 : 1040, now + off, 0.13, 'sawtooth', 0.18, {
            attack: 0.008,
            release: 0.12,
            slideTo: i % 2 === 0 ? 1120 : 880,
            filterHz: 2600
          });
        });
        break;
      case 'ignorancia_trombone':
        stingDuck(160);
        // Classic wah-wah-wah-waaaah muted trombone
        playTone(out, 293.66, now, 0.18, 'sawtooth', 0.2, { attack: 0.02, release: 0.15, filterHz: 950, filterQ: 3 });
        playTone(out, 277.18, now + 0.2, 0.18, 'sawtooth', 0.2, { attack: 0.02, release: 0.15, filterHz: 900, filterQ: 3 });
        playTone(out, 261.63, now + 0.4, 0.18, 'sawtooth', 0.2, { attack: 0.02, release: 0.15, filterHz: 850, filterQ: 3 });
        playTone(out, 246.94, now + 0.6, 0.62, 'sawtooth', 0.22, {
          attack: 0.02,
          release: 0.58,
          slideTo: 215,
          slideDur: 0.55,
          filterHz: 880,
          filterEnd: 460,
          filterQ: 3.5
        });
        break;
      case 'podium_fanfare':
        stingDuck(180);
        playKick(out, now, 0.9, 'rock');
        playChord(out, now, [60, 64, 67], 0.18, 0.58, 'brass');
        playChord(out, now + 0.16, [65, 69, 72], 0.18, 0.62, 'brass');
        playChord(out, now + 0.32, [67, 71, 74], 0.18, 0.65, 'brass');
        playChord(out, now + 0.48, [60, 64, 67, 72], 0.85, 0.78, 'brass');
        playNoiseBurst(out, now + 0.48, 0.85, 0.2, { pink: true, filterType: 'bandpass', freq: 1100, freqEnd: 2200, q: 0.7, attack: 0.08 });
        [72, 76, 79, 84].forEach((m, i) => playLead(out, now + 0.5 + i * 0.06, m, 0.55, 0.38, 'celesta'));
        break;
      case 'submit_lock':
        playTone(out, 480, now, 0.075, 'triangle', 0.22, { attack: 0.003, release: 0.07, slideTo: 720, slideDur: 0.05 });
        playLead(out, now + 0.04, 79, 0.15, 0.3, 'celesta');
        break;
      case 'vote_pop':
        playTone(out, 520, now, 0.08, 'sine', 0.24, { attack: 0.002, release: 0.075, slideTo: 920, slideDur: 0.05 });
        playTone(out, 1040, now + 0.035, 0.09, 'triangle', 0.14, { attack: 0.002, release: 0.08 });
        break;
      case 'buzzer_horn':
        playTone(out, 148, now, 0.4, 'sawtooth', 0.24, { attack: 0.006, release: 0.36, slideTo: 124, filterHz: 950 });
        playTone(out, 155, now, 0.4, 'sawtooth', 0.18, { attack: 0.006, release: 0.36, slideTo: 128, filterHz: 850 });
        playNoiseBurst(out, now, 0.12, 0.08, { filterType: 'bandpass', freq: 720, q: 2 });
        break;
      case 'error_bonk':
        playTone(out, 210, now, 0.16, 'triangle', 0.26, { attack: 0.002, release: 0.15, slideTo: 95, slideDur: 0.12 });
        playTone(out, 165, now + 0.09, 0.18, 'sawtooth', 0.12, { attack: 0.002, release: 0.16, slideTo: 82, filterHz: 520 });
        break;
      case 'ui_tick':
        playWoodblock(out, now, 84, 0.35);
        break;
      case 'ui_tap':
        playTone(out, 620, now, 0.04, 'sine', 0.14, { attack: 0.002, release: 0.035, slideTo: 420 });
        break;
      case 'tv_power_on':
        playNoiseBurst(out, now, 0.055, 0.12, { pink: true, filterType: 'bandpass', freq: 620, freqEnd: 1850, q: 1.6 });
        playTone(out, 196, now + 0.015, 0.24, 'triangle', 0.14, { attack: 0.018, release: 0.22, slideTo: 392, slideDur: 0.18 });
        playTone(out, 587.33, now + 0.09, 0.18, 'sine', 0.1, { attack: 0.012, release: 0.16, slideTo: 783.99, slideDur: 0.1 });
        break;
      case 'remote_click':
        playWoodblock(out, now, 96, 0.28);
        playTone(out, 1180, now, 0.045, 'square', 0.08, { attack: 0.002, release: 0.04, slideTo: 620, slideDur: 0.035 });
        break;
      case 'tv_static_tune':
        playNoiseBurst(out, now, 0.42, 0.12, { pink: true, filterType: 'bandpass', freq: 920, freqEnd: 2400, q: 1.1, attack: 0.02 });
        playTone(out, 220, now + 0.05, 0.34, 'triangle', 0.07, { attack: 0.04, release: 0.22, slideTo: 520, slideDur: 0.3 });
        break;
      case 'tv_signal_lock':
        stingDuck(150);
        playTone(out, 523.25, now, 0.14, 'triangle', 0.15, { attack: 0.008, release: 0.12 });
        playTone(out, 659.25, now + 0.08, 0.14, 'triangle', 0.15, { attack: 0.008, release: 0.12 });
        playTone(out, 783.99, now + 0.16, 0.24, 'sine', 0.16, { attack: 0.01, release: 0.22 });
        break;
      case 'om_nom_happy':
        // 3 rapid bouncy formant-swept munch bites + playful gulp + bright chime!
        [0, 0.17, 0.34].forEach((dt, i) => {
          const st = now + dt;
          const base = 320 + i * 38;
          playTone(out, base, st, 0.075, 'triangle', 0.24, {
            attack: 0.006,
            release: 0.06,
            slideTo: base + 420,
            slideDur: 0.045,
            filterHz: 1150,
            filterEnd: 460,
            filterQ: 2.2
          });
          playNoiseBurst(out, st + 0.018, 0.055, 0.16, {
            pink: true,
            filterType: 'bandpass',
            freq: 1450 + i * 160,
            freqEnd: 720,
            q: 2.0,
            attack: 0.004
          });
        });
        playTone(out, 360, now + 0.48, 0.09, 'sine', 0.22, { attack: 0.008, release: 0.08, slideTo: 760, slideDur: 0.07 });
        playLead(out, now + 0.56, 84, 0.26, 0.42, 'celesta');
        break;
      case 'om_nom_sad':
        // 2 slow deflated muffled nibbles + descending "bleh / wah" trombone sigh
        [0, 0.24].forEach((dt, i) => {
          const st = now + dt;
          playTone(out, 240 - i * 24, st, 0.11, 'triangle', 0.2, {
            attack: 0.01,
            release: 0.09,
            slideTo: 150 - i * 16,
            slideDur: 0.085,
            filterHz: 620,
            filterEnd: 310,
            filterQ: 1.8
          });
          playNoiseBurst(out, st + 0.03, 0.045, 0.09, {
            pink: true,
            filterType: 'bandpass',
            freq: 760,
            freqEnd: 420,
            q: 1.6,
            attack: 0.005
          });
        });
        playTone(out, 232, now + 0.48, 0.42, 'sawtooth', 0.14, {
          attack: 0.03,
          release: 0.36,
          slideTo: 118,
          slideDur: 0.34,
          filterHz: 680,
          filterEnd: 260,
          filterQ: 2.1
        });
        break;
      case 'tick': {
        const sec = opts && Number.isFinite(opts.sec) ? Math.max(1, Math.min(10, opts.sec | 0)) : 8;
        playWoodblock(out, now, 80 + (10 - sec), 0.42);
        break;
      }
      case 'urgent': {
        const sec = opts && Number.isFinite(opts.sec) ? Math.max(1, Math.min(5, opts.sec | 0)) : 3;
        playWoodblock(out, now, 86 + (5 - sec), 0.5);
        playWoodblock(out, now + 0.075, 90 + (5 - sec), 0.48);
        if (sec <= 3) playLead(out, now + 0.02, 84 + (3 - sec) * 2, 0.08, 0.24, 'celesta');
        break;
      }
      case 'brush_pop':
        playTone(out, 420, now, 0.055, 'sine', 0.15, { attack: 0.002, release: 0.05, slideTo: 690, slideDur: 0.04 });
        break;
      case 'layer_flip':
        playNoiseBurst(out, now, 0.075, 0.16, { pink: true, filterType: 'bandpass', freq: 1400, freqEnd: 2800, q: 1.5 });
        playTone(out, 520, now + 0.015, 0.09, 'triangle', 0.16, { attack: 0.003, release: 0.08, slideTo: 780 });
        break;
      case 'undo_blip':
        playTone(out, 580, now, 0.07, 'triangle', 0.16, { attack: 0.002, release: 0.065, slideTo: 320, slideDur: 0.06 });
        break;
      case 'draw_stroke': {
        const baseFreq = 1650 + Math.random() * 950;
        const endFreq = baseFreq * (0.86 + Math.random() * 0.34);
        const dur = 0.048 + Math.random() * 0.024;
        playNoiseBurst(out, now, dur, 0.11 + Math.random() * 0.025, {
          pink: true,
          filterType: 'bandpass',
          freq: baseFreq,
          freqEnd: endFreq,
          q: 2.2,
          attack: 0.008
        });
        break;
      }
      case 'quill_scratch': {
        const baseFreq = 2500 + Math.random() * 1400;
        const endFreq = baseFreq * (0.82 + Math.random() * 0.32);
        const dur = 0.036 + Math.random() * 0.02;
        playNoiseBurst(out, now, dur, 0.10 + Math.random() * 0.03, {
          pink: true,
          filterType: 'bandpass',
          freq: baseFreq,
          freqEnd: endFreq,
          q: 2.8,
          attack: 0.005
        });
        playNoiseBurst(out, now, 0.014, 0.045, {
          filterType: 'bandpass',
          freq: 4200 + Math.random() * 800,
          q: 3.0,
          attack: 0.002
        });
        break;
      }
      case 'letter_fold':
        playNoiseBurst(out, now, 0.056, 0.15, {
          pink: true,
          filterType: 'bandpass',
          freq: 920,
          freqEnd: 2450,
          q: 1.8,
          attack: 0.006
        });
        playNoiseBurst(out, now + 0.06, 0.06, 0.13, {
          pink: true,
          filterType: 'bandpass',
          freq: 2250,
          freqEnd: 1100,
          q: 2.1,
          attack: 0.006
        });
        break;
      case 'wax_seal':
        playTone(out, 148, now, 0.125, 'sine', 0.28, {
          attack: 0.002,
          release: 0.115,
          slideTo: 52,
          slideDur: 0.085
        });
        playTone(out, 340, now + 0.015, 0.055, 'triangle', 0.14, {
          attack: 0.002,
          release: 0.05,
          slideTo: 180,
          slideDur: 0.04
        });
        playNoiseBurst(out, now + 0.012, 0.034, 0.16, {
          filterType: 'bandpass',
          freq: 1450,
          q: 2.6,
          attack: 0.003
        });
        playTone(out, 988, now + 0.048, 0.09, 'sine', 0.065, {
          attack: 0.004,
          release: 0.085
        });
        break;
      case 'letter_whoosh':
        playNoiseBurst(out, now, 0.27, 0.2, {
          pink: true,
          filterType: 'bandpass',
          freq: 420,
          freqEnd: 3800,
          q: 1.5,
          attack: 0.035
        });
        playTone(out, 360, now + 0.01, 0.24, 'sine', 0.15, {
          attack: 0.02,
          release: 0.22,
          slideTo: 1560,
          slideDur: 0.21
        });
        playLead(out, now + 0.185, 88, 0.095, 0.24, 'celesta');
        break;
      case 'medal_gold':
        [72, 76, 79, 84, 88].forEach((m, i) => playLead(out, now + i * 0.05, m, 0.46, 0.42, 'celesta'));
        playChord(out, now + 0.05, [60, 64, 67], 0.42, 0.42, 'brass');
        break;
      case 'medal_silver':
        [69, 73, 76, 81].forEach((m, i) => playLead(out, now + i * 0.055, m, 0.36, 0.36, 'celesta'));
        break;
      case 'medal_bronze':
        [64, 68, 71].forEach((m, i) => playLead(out, now + i * 0.06, m, 0.3, 0.34, 'marimba'));
        break;
      case 'intro_sigh':
        playNoiseBurst(out, now, 0.42, 0.14, { pink: true, filterType: 'bandpass', freq: 1100, freqEnd: 460, q: 1.4, attack: 0.04 });
        playTone(out, 270, now + 0.02, 0.38, 'sine', 0.09, { attack: 0.04, release: 0.3, slideTo: 180, slideDur: 0.34 });
        break;
      case 'crt_degauss':
        playTone(out, 62, now, 0.36, 'triangle', 0.24, { attack: 0.01, release: 0.3, slideTo: 124, slideDur: 0.18 });
        playTone(out, 1180, now + 0.03, 0.22, 'sine', 0.06, { attack: 0.01, release: 0.2, slideTo: 820 });
        break;
      case 'tuning_blip': {
        const ti = (opts && Number.isFinite(opts.step) ? opts.step : tuningBlipIdx++) % 5;
        playLead(out, now, 72 + ti * 2, 0.085, 0.3, 'celesta');
        break;
      }
      case 'tv_channel_zap': {
        const zi = (opts && Number.isFinite(opts.step) ? opts.step : introZapIdx++) % 6;
        playNoiseBurst(out, now, 0.065, 0.22, { pink: true, filterType: 'bandpass', freq: 1100 + zi * 220, freqEnd: 2400 + zi * 280, q: 1.9, attack: 0.002 });
        playTone(out, 880 + zi * 95, now, 0.06, 'triangle', 0.16, { attack: 0.002, release: 0.055, slideTo: 1320 + zi * 130, slideDur: 0.05 });
        break;
      }
      case 'hero_leap_boing':
        playTone(out, 190, now, 0.28, 'sine', 0.26, { attack: 0.004, release: 0.24, slideTo: 540, slideDur: 0.15 });
        playLead(out, now + 0.11, 79, 0.18, 0.36, 'celesta');
        break;
      case 'tv_zoom_whoosh':
        stingDuck(110);
        playNoiseBurst(out, now, 0.65, 0.22, { pink: true, filterType: 'bandpass', freq: 340, freqEnd: 3200, q: 1.4, attack: 0.08 });
        playChord(out, now + 0.12, [60, 64, 67, 71, 74], 0.72, 0.32, 'pad');
        break;
      default:
        break;
    }
  }

  function playAction(kind, ok = true) {
    const bend = resolveBend();
    let cue = '';
    if (bend && typeof bend.audio_action_cue === 'function') {
      try { cue = asStr(bend.audio_action_cue(asStr(kind), Boolean(ok))); } catch {}
    }
    if (!cue) {
      cue = ok ? 'ui_tap' : 'error_bonk';
    }
    playSfx(cue);
    return cue;
  }

  function queryMusicSpec(gid, phase, round, timerMs, timerTotalMs) {
    const bend = resolveBend();
    if (bend && typeof bend.audio_music_spec === 'function') {
      try {
        const raw = bend.audio_music_spec(asStr(gid, 'lobby'), asStr(phase, 'lobby'), round | 0, timerMs | 0, timerTotalMs | 0);
        const parsed = JSON.parse(raw);
        if (parsed && parsed.theme) return parsed;
      } catch {}
    }
    const theme = phase === 'lobby' || !THEMES[gid] ? 'lobby' : gid;
    const isHurry = timerMs > 0 && timerMs <= 10000 && phase !== 'lobby' && phase !== 'gameover' && phase !== 'scoreboard';
    const section = isHurry ? 'hurry'
      : (phase === 'scoreboard' || phase === 'gameover') ? 'fanfare'
      : (phase === 'vote' || phase === 'guess' || phase === 'steal' || phase === 'awards') ? 'tension'
      : (phase === 'reveal' || phase === 'present' || phase === 'boomerang' || phase === 'day_summary') ? 'showdown'
      : phase === 'lobby' ? 'groove' : 'think';
    const baseBpm = theme === 'chores_from_hell' ? 146 : theme === 'sort_sprint' ? 142
      : theme === 'doodle_duel' ? 136 : theme === 'maraton' ? 132 : theme === 'flea_market' ? 128
      : theme === 'housemate_chaos' ? 124 : theme === 'slide_sabotage' ? 122 : theme === 'quip_clash' ? 118
      : theme === 'clue_babble' ? 114 : theme === 'vibe_scale' ? 112 : theme === 'bluffalo' ? 106
      : theme === 'dream_deck' ? 96 : 108;
    return {
      theme,
      section,
      bpm: baseBpm + (round >= 3 ? 4 : 0) + (isHurry ? 16 : 0),
      energy: isHurry ? 96 : 64,
      swing: theme === 'flea_market' ? 26 : theme === 'bluffalo' ? 22 : theme === 'lobby' ? 18 : 0,
      key_shift: isHurry ? 2 : (round >= 3 ? 1 : 0)
    };
  }

  function compactStateForBend(st) {
    const v = (st && st.view) || {};
    return JSON.stringify({
      game_id: asStr(st && st.game_id, 'lobby'),
      phase: asStr(st && st.phase, 'lobby'),
      players: asArr(st && st.players).map(() => ({})),
      view: {
        outcome: asStr(v.outcome),
        is_sweep: Boolean(v.is_sweep),
        is_jinx: Boolean(v.is_jinx),
        upset_bonus: Boolean(v.upset_bonus),
        all_fooled: Boolean(v.all_fooled),
        bullseye_hit: Boolean(v.bullseye_hit),
        underdog_won: Boolean(v.underdog_won),
        cheers: asNum(v.cheers, 0),
        groans: asNum(v.groans, 0),
        selfish_count: asNum(v.selfish_count, 0),
        slide_num: asNum(v.slide_num, 0)
      }
    });
  }

  function syncState(st) {
    if (!st) return;
    silenceLegacyMusic();
    lastGameId = asStr(st.game_id, 'lobby');
    lastPhase = asStr(st.phase, 'lobby');
    lastRound = Math.max(1, asNum(st.round, 1) | 0);
    if (st.timer_ms !== undefined) lastTimerMs = Math.max(0, asNum(st.timer_ms, 0) | 0);
    if (st.timer_total_ms !== undefined) lastTimerTotalMs = Math.max(0, asNum(st.timer_total_ms, 0) | 0);

    const prevTheme = activeSpec.theme;
    const prevStudioTrack = pickStudioTrack(activeSpec);
    activeSpec = queryMusicSpec(lastGameId, lastPhase, lastRound, lastTimerMs, lastTimerTotalMs);
    const nextStudioTrack = pickStudioTrack(activeSpec);
    if (activeSpec.theme !== prevTheme) {
      stepIdx = 0;
      barIdx = 0;
    }
    if (!muted && !musicMuted && ctx && ctx.state === 'running') {
      if (musicPack === 'synth') {
        if (currentStudioSource) stopStudioTrack(0.18);
        if (!seqPlaying) startSequencer();
      } else if (nextStudioTrack !== prevStudioTrack || currentStudioTrack !== nextStudioTrack) {
        if (!startOrCrossfadeStudioTrack(nextStudioTrack) && musicMode !== 'studio' && musicMode !== 'lyria') {
          startSequencer();
        }
      }
    }
    applyBusGains();

    const nextSnap = compactStateForBend(st);
    if (lastStateSnapshot && lastStateSnapshot !== nextSnap) {
      const bend = resolveBend();
      let cues = [];
      if (bend && typeof bend.audio_transition_cues === 'function') {
        try {
          const raw = bend.audio_transition_cues(lastStateSnapshot, nextSnap);
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) cues = parsed;
        } catch {}
      }
      if (cues.length && isTv) {
        cues.forEach((cue, i) => {
          if (i === 0) playSfx(cue);
          else setTimeout(() => playSfx(cue), i * 85);
        });
      }
    }
    lastStateSnapshot = nextSnap;
  }

  function updateTimer(timerMs, timerTotalMs = 0) {
    const ms = Math.max(0, asNum(timerMs, 0) | 0);
    const total = Math.max(0, asNum(timerTotalMs || lastTimerTotalMs, 0) | 0);
    lastTimerMs = ms;
    lastTimerTotalMs = total;
    activeSpec = queryMusicSpec(lastGameId, lastPhase, lastRound, ms, total);
    applyBusGains();

    if (!isTv || ms <= 0 || ms > 10000 || lastPhase === 'lobby' || lastPhase === 'scoreboard' || lastPhase === 'gameover') {
      lastTickSecond = -1;
      return;
    }
    const sec = Math.ceil(ms / 1000);
    if (sec !== lastTickSecond && sec >= 1 && sec <= 10) {
      lastTickSecond = sec;
      playSfx(sec <= 5 ? 'urgent' : 'tick', { sec });
    }
  }

  function unlock() {
    silenceLegacyMusic();
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') {
      c.resume().then(() => {
        applyBusGains();
        if (!muted && !musicMuted) startMusic();
      }).catch(() => {});
    } else if (c.state === 'running') {
      applyBusGains();
      if (!muted && !musicMuted) startMusic();
    }
  }

  function setMuted(flag) {
    muted = Boolean(flag);
    writeFlag(MUTE_KEY, muted);
    const pa = resolvePartyAssets();
    if (pa && typeof pa.setMuted === 'function') {
      try { pa.setMuted(muted); } catch {}
    }
    if (muted) {
      stopSequencer();
      stopStudioTrack();
    } else if (!musicMuted && ctx && ctx.state === 'running') {
      startMusic();
    }
    applyBusGains();
  }

  function setMusicMuted(flag) {
    musicMuted = Boolean(flag);
    writeFlag(MUSIC_MUTE_KEY, musicMuted);
    silenceLegacyMusic();
    if (musicMuted) {
      stopSequencer();
      stopStudioTrack();
    } else if (!muted && ctx && ctx.state === 'running') {
      startMusic();
    }
    applyBusGains();
  }

  function setMusicPack(pack) {
    const next = MUSIC_PACKS.includes(pack) ? pack : 'studio';
    musicPack = next;
    writeMusicPack(next);
    if (ctx && ctx.state === 'running' && !muted && !musicMuted) {
      if (next === 'synth') {
        stopStudioTrack(0.18);
        musicMode = 'synth';
        startSequencer();
      } else {
        preloadCoreAudio();
        const track = pickStudioTrack(activeSpec);
        if (!startOrCrossfadeStudioTrack(track)) {
          startSequencer();
        }
      }
    } else {
      musicMode = next === 'synth' ? 'synth' : next;
    }
    applyBusGains();
    return next;
  }

  function cycleMusicPack() {
    const idx = MUSIC_PACKS.indexOf(musicPack);
    const next = MUSIC_PACKS[(idx + 1) % MUSIC_PACKS.length];
    return setMusicPack(next);
  }

  function setVoiceDucking(flag) {
    voiceDucked = Boolean(flag);
    applyBusGains();
  }

  function stopAll() {
    stopSequencer();
    stopStudioTrack();
    voiceDucked = false;
    lastTickSecond = -1;
    applyBusGains();
  }

  function getMusicStatus() {
    return {
      pack: musicPack,
      mode: musicMode,
      activeTrack: currentStudioTrack || pickStudioTrack(activeSpec),
      loadedTracks: Array.from(musicBuffers.keys()),
      loadedLyriaTracks: Array.from(lyriaBuffers.keys()),
      lyriaAvailableCount: lyriaUrls.size,
      loadedStings: Array.from(stingBuffers.keys())
    };
  }

  // Expose lang helper usage softly without unused-param warnings
  void getLang;

  return {
    unlock,
    isMuted: () => muted,
    isMusicMuted: () => musicMuted,
    getMusicPack: () => musicPack,
    setMuted,
    setMusicMuted,
    setMusicPack,
    cycleMusicPack,
    setAssetManifest,
    toggleMuted: () => { setMuted(!muted); return muted; },
    toggleMusicMuted: () => { setMusicMuted(!musicMuted); return musicMuted; },
    playSfx,
    playAction,
    syncState,
    updateTimer,
    setVoiceDucking,
    stopAll,
    getMusicStatus
  };
}
