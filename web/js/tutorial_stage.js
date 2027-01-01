/* Party Pack Bend — Modular In-Theme Live Phone-Preview Tutorials (DOM/SVG only, zero emojis) */
import { el, svgEl, asStr, asNum, asArr, replaceChildrenSafe } from './dom.js';
import { iconSvg, iconLabel, buildAvatarFallbackSvg } from './icons.js';
import { renderClassicGame } from './renderers_classic.js';
import { renderOriginalGame } from './renderers_original.js';

const DEFAULT_TOTAL_MS = 12000;

const CLASSIC_IDS = new Set([
  'quip_clash',
  'bluffalo',
  'doodle_duel',
  'vibe_scale',
  'slide_sabotage'
]);

const GAME_TITLES = {
  quip_clash:     ['Quip Clash',       'Choque de Remates'],
  bluffalo:       ['Bluffalo',         'Búfalo Embustero'],
  doodle_duel:    ['Doodle Duel',      'Duelo de Garabatos'],
  vibe_scale:     ['Vibe Scale',       'Escala de Vibra'],
  slide_sabotage: ['Slide Sabotage',   'Sabotaje de Diapositivas'],
  clue_babble:    ['Clue Babble',      'Pistas en Espiral'],
  flea_market:    ['Flea Market',      'Mercado de Pulgas'],
  housemate_chaos:['Housemate Chaos',  'Caos en la Casa'],
  sort_sprint:    ['Sort Sprint',      'Orden Relámpago'],
  chores_from_hell:['Chores from Hell','Tareas del Infierno'],
  dream_deck:     ['Dream Deck',       'Baraja Onírica'],
  maraton:        ['Maratón',          'Maratón']
};

/* Concise, punchy 3-beat EN/ES tutorial captions per game (no banned filler words) */
const TUT_COPY = {
  quip_clash: {
    en: [
      'Type a sharp punchline for both prompts on your phone.',
      'Two anonymous answers go head-to-head on the big screen.',
      'Vote your favorite—sweeps and upsets score bonus points.'
    ],
    es: [
      'Escribe un remate ingenioso para cada pregunta en tu teléfono.',
      'Dos respuestas anónimas chocan cara a cara en la pantalla.',
      'Vota por tu favorita: arrasar o dar batacazo suma puntos extra.'
    ]
  },
  bluffalo: {
    en: [
      'Write a believable fake answer to fill the blank.',
      'Every bluff hides right beside the single real truth.',
      'Spot the truth to score—and trick friends for extra points.'
    ],
    es: [
      'Escribe una mentira convincente para llenar el espacio.',
      'Cada engaño se mezcla junto a la única respuesta real.',
      'Encuentra la verdad para sumar y engaña amigos por puntos extra.'
    ]
  },
  doodle_duel: {
    en: [
      'Sketch a weird fighter on your phone and give it a name.',
      'Your drawing steps into the ring to fight for the title.',
      'Vote the winner of each duel to claim the championship belt.'
    ],
    es: [
      'Dibuja un luchador absurdo en tu teléfono y ponle nombre.',
      'Tu dibujo sube al ring para pelear por el título.',
      'Vota al ganador de cada duelo para ganar el cinturón.'
    ]
  },
  vibe_scale: {
    en: [
      'Check your secret dial target and leave one tight clue.',
      'Everyone slides their guess along the scale on their phone.',
      'Closer guesses score higher—and great clues pay the author.'
    ],
    es: [
      'Mira tu meta secreta y da una pista corta en el medidor.',
      'Todos deslizan su cálculo en la escala desde su teléfono.',
      'Mientras más cerca, más puntos para ti y para quien dio la pista.'
    ]
  },
  slide_sabotage: {
    en: [
      'One presenter pitches slides they have never seen before.',
      'The assistant slips in wild captions and picks the next graphic.',
      'Cheer or groan live—push the pedestal straight off the charts.'
    ],
    es: [
      'Quien presenta improvisa diapositivas que nunca había visto.',
      'El asistente mete títulos sorpresa y elige la siguiente imagen.',
      'Aplaude o abuchea en vivo y lleva la columna fuera de escala.'
    ]
  },
  clue_babble: {
    en: [
      'The speaker builds clues strictly from the magnet word bank.',
      'Everyone else fires guesses on their phones as clues land.',
      'Fast guesses earn points for both guesser and clue-giver.'
    ],
    es: [
      'Quien da pistas solo puede usar palabras del banco magnético.',
      'Los demás escriben intentos en su teléfono en tiempo real.',
      'Adivinar rápido premia tanto a quien acierta como a quien guía.'
    ]
  },
  flea_market: {
    en: [
      'Haggle prices down and buy one odd flea-market lot.',
      'Invent a story and two selling points to pitch your find.',
      'Vote the best pitch—the more votes, the bigger the profit.'
    ],
    es: [
      'Regatea precios y compra una rareza del mercado.',
      'Inventa su historia y dos datos para vender tu hallazgo.',
      'Vota la mejor venta: más votos multiplican tus ganancias.'
    ]
  },
  housemate_chaos: {
    en: [
      'Read your secret housemate rule and write your confessional.',
      'Toss a Bravo star or vote to evict someone from the house.',
      'Plot twists bounce eliminations back—play alliances smart.'
    ],
    es: [
      'Lee tu regla secreta de roomie y escribe tu confesionario.',
      'Da un Bravo o vota para expulsar a alguien de la casa.',
      'Los giros rebotan expulsiones: cuida tus alianzas.'
    ]
  },
  sort_sprint: {
    en: [
      'One active team orders weird items along the conveyor belt.',
      'Tap the exact slot where the new crate belongs on your phone.',
      'Chain correct drops for streaks before the belt jams.'
    ],
    es: [
      'El equipo activo ordena objetos raros en la banda.',
      'Toca el hueco exacto donde va la caja desde tu teléfono.',
      'Encadena aciertos para subir tu racha antes del fallo.'
    ]
  },
  chores_from_hell: {
    en: [
      'Finish family chores by sharing codes or tapping sequences.',
      'Keep the house meter full before the day runs out.',
      'Tempted by a selfish bribe? Grab cash—just watch the alarm.'
    ],
    es: [
      'Completa tareas pasando códigos o tocando secuencias.',
      'Llena el medidor familiar antes de que acabe el día.',
      '¿Aceptas un soborno egoísta? Suma puntos, pero salta la alarma.'
    ]
  },
  dream_deck: {
    en: [
      'The storyteller plays one card and drops a cryptic clue.',
      'Everyone else slips in a decoy card to fool the table.',
      'Find the storyteller card—just avoid making it too obvious.'
    ],
    es: [
      'Quien narra elige una carta y da una pista breve.',
      'Los demás meten una carta trampa para confundir a la mesa.',
      'Encuentra la carta real, pero evita que sea demasiado obvia.'
    ]
  },
  maraton: {
    en: [
      'Pick a category and difficulty to race toward the finish line.',
      'Type solo for 2 km or reveal options for 1 km.',
      'Miss a question and rivals can steal—or La Ignorancia advances.'
    ],
    es: [
      'Elige categoría y dificultad para correr hacia la meta.',
      'Responde directo por 2 km o muestra opciones por 1 km.',
      'Si fallas, otros pueden robar o avanza La Ignorancia.'
    ]
  }
};

/* Target coordinates (in % of .tut-phone-screen) for animated tap cursor per game & beat */
const CURSOR_TARGETS = {
  quip_clash:       [[50, 44], [50, 62], [72, 82]],
  bluffalo:         [[50, 56], [50, 74], [74, 86]],
  doodle_duel:      [[28, 72], [72, 72], [50, 44]],
  vibe_scale:       [[35, 62], [68, 62], [50, 82]],
  slide_sabotage:   [[50, 58], [50, 72], [50, 86]],
  clue_babble:      [[34, 68], [66, 68], [26, 48]],
  flea_market:      [[34, 78], [72, 78], [50, 44]],
  housemate_chaos:  [[50, 62], [50, 76], [50, 88]],
  sort_sprint:      [[50, 46], [50, 66], [50, 84]],
  chores_from_hell: [[50, 56], [50, 72], [50, 88]],
  dream_deck:       [[28, 48], [72, 48], [50, 80]],
  maraton:          [[50, 56], [50, 68], [50, 80]]
};

/* Sample compact Doodle Duel fighters in canonical 320x320 canvas_studio format */
const SAMPLE_CHAMP_DRAW = JSON.stringify({
  v: 2,
  w: 320,
  h: 320,
  bg: [
    [3, 2, 84, 96, 236, 96, 236, 248, 84, 248, 84, 96],
    [3, 2, 112, 128, 208, 128, 208, 226, 112, 226, 112, 128]
  ],
  s: [
    [0, 1, 82, 94, 238, 94, 238, 250, 82, 250, 82, 94],
    [0, 1, 124, 152, 134, 152],
    [0, 1, 186, 152, 196, 152],
    [0, 1, 128, 196, 160, 212, 192, 196],
    [1, 1, 82, 110, 42, 146],
    [1, 1, 238, 110, 278, 80],
    [0, 1, 124, 250, 112, 294],
    [0, 1, 196, 250, 208, 294]
  ]
});

const SAMPLE_CHALL_DRAW = JSON.stringify({
  v: 2,
  w: 320,
  h: 320,
  bg: [
    [7, 2, 64, 186, 96, 112, 160, 86, 224, 112, 256, 186, 64, 186],
    [5, 1, 88, 174, 160, 146, 232, 174]
  ],
  s: [
    [0, 1, 62, 188, 96, 110, 160, 84, 224, 110, 258, 188, 62, 188],
    [0, 1, 130, 154, 138, 154],
    [0, 1, 182, 154, 190, 154],
    [0, 1, 134, 172, 160, 164, 186, 172],
    [6, 1, 74, 160, 38, 128],
    [6, 1, 246, 160, 282, 128],
    [0, 1, 124, 190, 116, 276],
    [0, 1, 196, 190, 204, 276]
  ]
});

let lastVoiceMountKey = '';

function detectLang(ctx) {
  const appLang = ctx && ctx.app && ctx.app.lang;
  if (appLang === 'es') return 'es';
  if (appLang === 'en') return 'en';
  if (typeof document !== 'undefined') {
    const dl = String((document.documentElement && document.documentElement.lang) || '').toLowerCase();
    if (dl.startsWith('es')) return 'es';
  }
  return 'en';
}

function tf(t, lang, key, fallbackEn, fallbackEs, vars) {
  if (typeof t === 'function') {
    const res = t(key, vars);
    if (res && res !== key) return res;
  }
  let out = lang === 'es' ? (fallbackEs || fallbackEn) : fallbackEn;
  if (vars) {
    for (const [k, val] of Object.entries(vars)) {
      out = out.replaceAll(`{${k}}`, String(val));
    }
  }
  return out;
}

function getBeatInfo(st) {
  const totalMs = Math.max(1000, asNum(st && st.tutorial_total_ms, DEFAULT_TOTAL_MS));
  let leftMs;
  if (st && st.tutorial_ms !== undefined && st.tutorial_ms !== null && Number.isFinite(Number(st.tutorial_ms))) {
    leftMs = Math.max(0, Math.min(totalMs, Number(st.tutorial_ms)));
  } else if (st && st.timer_left !== undefined && st.timer_left !== null && Number.isFinite(Number(st.timer_left))) {
    leftMs = Math.max(0, Math.min(totalMs, Number(st.timer_left) * 1000));
  } else {
    leftMs = totalMs;
  }
  const elapsedRatio = Math.max(0, Math.min(1, 1 - (leftMs / totalMs)));
  let beat = 1;
  if (st && st.tutorial_step !== undefined && Number.isFinite(Number(st.tutorial_step))) {
    beat = Math.max(1, Math.min(3, Math.round(Number(st.tutorial_step))));
  } else if (elapsedRatio >= 0.66) {
    beat = 3;
  } else if (elapsedRatio >= 0.33) {
    beat = 2;
  }
  return { beat, leftMs, totalMs, pct: Math.round(elapsedRatio * 100) };
}

function getGameTitle(gid, lang, ctx) {
  if (ctx && typeof ctx.gameTitle === 'function') {
    try {
      const res = ctx.gameTitle(gid);
      if (res && res !== gid) return res;
    } catch {}
  }
  const pair = GAME_TITLES[gid];
  if (pair) return lang === 'es' ? pair[1] : pair[0];
  return asStr(gid, 'Party Game').replace(/_/g, ' ');
}

function getBeatCaption(gid, beat, lang, t) {
  const safeBeat = Math.max(1, Math.min(3, beat));
  const pack = TUT_COPY[gid] || TUT_COPY.quip_clash;
  const fbEn = pack.en[safeBeat - 1] || pack.en[0];
  const fbEs = pack.es[safeBeat - 1] || pack.es[0];
  return tf(t, lang, `tut_${gid}_${safeBeat}`, fbEn, fbEs);
}

function buildStubState(gid, lang) {
  const es = lang === 'es';
  const basePlayers = [
    { id: 'p_alex', name: 'Alex', color: '#f59e0b', avatar: 'fox', score: 1200, submitted: false },
    { id: 'p_maya', name: 'Maya', color: '#14b8a6', avatar: 'frog', score: 900, submitted: true },
    { id: 'p_leo',  name: 'Leo',  color: '#fb7185', avatar: 'owl', score: 750, submitted: false },
    { id: 'p_zoe',  name: 'Zoe',  color: '#818cf8', avatar: 'tiger', score: 600, submitted: true }
  ];
  const me = { ...basePlayers[0] };

  const mk = (phase, round, view) => ({
    game_id: gid,
    phase,
    round,
    total_rounds: 3,
    timer_left: 45,
    players: basePlayers,
    view
  });

  switch (gid) {
    case 'quip_clash':
      return {
        me,
        st: mk('write', 1, {
          round_mult: 1,
          prompts: [{
            slot: 0,
            is_triple: false,
            text: es
              ? 'El peor consejo que te puede dar un piloto antes de despegar'
              : 'The worst advice a pilot can give before takeoff'
          }]
        })
      };

    case 'bluffalo':
      return {
        me,
        st: mk('write', 1, {
          is_double: false,
          prompt: es
            ? 'En 1998 un museo subastó un frasco que supuestamente contenía ______.'
            : 'In 1998 a museum auctioned a jar supposedly filled with ______.'
        })
      };

    case 'doodle_duel':
      return {
        me,
        st: mk('vote', 1, {
          can_vote: true,
          title: es ? '¿Quién defiende el último taco?' : 'Who guards the last taco?',
          champ: { name: es ? 'Capitán Bolillo' : 'Captain Toast', drawing: SAMPLE_CHAMP_DRAW },
          challenger: { name: es ? 'Taco Turbo' : 'Disco Taco', drawing: SAMPLE_CHALL_DRAW }
        })
      };

    case 'vibe_scale':
      return {
        me,
        st: mk('guess', 1, {
          mode: 'text',
          is_author: false,
          min_scale: 1,
          max_scale: 10,
          prompt: es ? 'Nivel de caos en una boda' : 'Wedding reception chaos level',
          low_label: es ? 'Silencio' : 'Quiet',
          high_label: es ? 'Descontrol' : 'Total mess',
          clue_text: es ? 'El tío toma el micrófono' : 'Uncle grabs the microphone',
          cursor: 0
        })
      };

    case 'slide_sabotage':
      return {
        me,
        st: mk('present', 1, {
          is_assistant: true,
          is_presenter: false,
          talk_title: es ? 'Cómo domar un microondas' : 'How to Outsmart a Microwave',
          slide_num: 2,
          total_slides: 3,
          cheers: 4,
          groans: 1,
          current_slide: {
            caption: es ? 'Paso 2: Negociar con los botones' : 'Step 2: Negotiate with the buttons',
            motif: 'grid'
          },
          slide_choices: [
            { idx: 0, caption: es ? 'El secreto estaba en la tapa' : 'The secret was under the lid' },
            { idx: 1, caption: es ? 'Nunca confíes en 30 segundos' : 'Never trust 30 seconds' }
          ],
          visual_choices: [
            { idx: 0, label: es ? 'Gráfica seria' : 'Serious chart' },
            { idx: 1, label: es ? 'Gato sospechoso' : 'Suspicious cat' }
          ]
        })
      };

    case 'clue_babble':
      return {
        me,
        st: mk('describe', 1, {
          is_presenter: true,
          secret_word: es ? 'Patineta' : 'Skateboard',
          category: es ? 'Objeto' : 'Object',
          refreshes_left: 2,
          templates: es ? ['Sirve para ___', 'Tiene ___'] : ['Used for ___', 'Has ___'],
          word_bank: es
            ? ['ruedas', 'madera', 'parque', 'rápido', 'pies', 'truco']
            : ['wheels', 'wood', 'park', 'fast', 'feet', 'trick'],
          clues: [es ? 'Tiene ruedas' : 'Has wheels'],
          guesses: []
        })
      };

    case 'flea_market':
      return {
        me,
        st: mk('shop', 1, {
          cash: 100,
          haggled: false,
          items: [
            { idx: 0, desc: es ? 'Tostadora con brújula' : 'Compass toaster', price: 35, icon: 'box' },
            { idx: 1, desc: es ? 'Lámpara de bolsillo gigante' : 'Giant pocket lamp', price: 50, icon: 'star' }
          ]
        })
      };

    case 'housemate_chaos':
      return {
        me,
        st: mk('write', 1, {
          episode: 1,
          my_trait: es ? 'Acumulador de tazas' : 'Mug hoarder',
          my_trait_rule: es ? 'Menciona el fregadero.' : 'Mention the sink.',
          my_comeback: es ? 'Estaba en remojo.' : 'It was soaking.',
          prompt: es
            ? '¿Quién dejó el refri abierto toda la noche?'
            : 'Who left the fridge open all night?'
        })
      };

    case 'sort_sprint':
      return {
        me,
        st: mk('place', 1, {
          is_my_turn: true,
          active_team_name: 'Team Axolotl',
          remaining_count: 3,
          category: es ? 'Por peso' : 'By weight',
          low_label: es ? 'Ligero' : 'Light',
          high_label: es ? 'Pesado' : 'Heavy',
          current_item: es ? 'Boliche' : 'Bowling ball',
          placed: [
            { text: es ? 'Pluma' : 'Feather' },
            { text: es ? 'Sandía' : 'Watermelon' }
          ]
        })
      };

    case 'chores_from_hell':
      return {
        me,
        st: mk('day', 1, {
          day_num: 1,
          family_score: 55,
          family_goal: 100,
          selfish_count: 0,
          selfish_alert: false,
          my_task: {
            id: 'tut_seq',
            kind: 'tap_seq',
            title: es ? 'Dobla las sábanas en orden' : 'Fold sheets in order',
            seq: es ? ['Esquina', 'Mitad', 'Pila'] : ['Corner', 'Half', 'Stack']
          },
          selfish_task: {
            id: 'tut_bribe',
            title: es ? 'Esconde los platos bajo la cama' : 'Hide dishes under the bed',
            reward: 300
          }
        })
      };

    case 'dream_deck':
      return {
        me,
        st: mk('vote', 1, {
          is_storyteller: false,
          has_voted: false,
          storyteller_name: 'Maya',
          clue: es ? 'Viento de medianoche' : 'Midnight wind',
          votes_count: 1,
          needed_count: 3,
          table_cards: [
            { id: 'c1', image: '/dream_cards/card_01.svg', is_mine: false },
            { id: 'c2', image: '/dream_cards/card_02.svg', is_mine: true },
            { id: 'c3', image: '/dream_cards/card_03.svg', is_mine: false }
          ]
        })
      };

    case 'maraton':
    default:
      return {
        me,
        st: mk('answer', 1, {
          turn: 0,
          goal: 42,
          ignorancia: 4,
          active_pid: 'p_alex',
          active_name: 'Alex',
          is_active: true,
          cat: 'history',
          level: 1,
          options_shown: true,
          question_en: 'Which city hosted the first modern Olympic Games in 1896?',
          question_es: '¿Qué ciudad fue sede de los primeros Juegos Olímpicos modernos en 1896?',
          options_en: ['Athens', 'Paris', 'Rome', 'London'],
          options_es: ['Atenas', 'París', 'Roma', 'Londres'],
          thieves_tried: []
        })
      };
  }
}

function buildStubCtx(gid, stubSt, stubMe, lang, realCtx) {
  const realT = realCtx && typeof realCtx.t === 'function' ? realCtx.t : (k) => k;
  const realAssetUrl = realCtx && typeof realCtx.assetUrl === 'function' ? realCtx.assetUrl : (p) => p;
  const noop = () => {};

  const safeBuildAvatarDot = (player, extraClass = '') => {
    if (realCtx && typeof realCtx.buildAvatarDot === 'function') {
      try { return realCtx.buildAvatarDot(player, extraClass); } catch {}
    }
    return el('span', { class: `avatar-dot ${extraClass}`.trim() },
      buildAvatarFallbackSvg(player && player.avatar, (player && player.color) || '#f59e0b')
    );
  };

  const safeVibeDial = (val, minS, maxS) => {
    if (realCtx && typeof realCtx.buildVibeDialSvg === 'function') {
      try { return realCtx.buildVibeDialSvg(val, minS, maxS); } catch {}
    }
    const pct = Math.max(0, Math.min(1, (asNum(val, 5) - minS) / Math.max(1, maxS - minS)));
    const deg = -90 + pct * 180;
    return svgEl('svg', { viewBox: '0 0 180 104', class: 'vibe-dial-svg', 'aria-hidden': 'true' },
      svgEl('path', { d: 'M 20 92 A 70 70 0 0 1 160 92', fill: 'none', stroke: '#334155', 'stroke-width': 16, 'stroke-linecap': 'round' }),
      svgEl('path', { d: 'M 20 92 A 70 70 0 0 1 160 92', fill: 'none', stroke: '#fbbf24', 'stroke-width': 10, 'stroke-linecap': 'round', 'stroke-dasharray': '110 220' }),
      svgEl('g', { transform: `translate(90 92) rotate(${deg.toFixed(1)})` },
        svgEl('line', { x1: 0, y1: 0, x2: 0, y2: -62, stroke: '#f8fafc', 'stroke-width': 4, 'stroke-linecap': 'round' })
      ),
      svgEl('circle', { cx: 90, cy: 92, r: 8, fill: '#f8fafc', stroke: '#0f172a', 'stroke-width': 2.5 })
    );
  };

  const safeFleaArt = (item, sizeClass = '') => {
    if (realCtx && typeof realCtx.buildFleaItemArt === 'function') {
      try { return realCtx.buildFleaItemArt(item, sizeClass); } catch {}
    }
    return el('div', { class: `market-art-frame ${sizeClass}`.trim() },
      iconSvg((item && item.icon) || 'curio', { size: 32 })
    );
  };

  const safeHousematePortrait = (playerOrId, sizeClass = '') => {
    if (realCtx && typeof realCtx.buildHousematePortrait === 'function') {
      try { return realCtx.buildHousematePortrait(playerOrId, sizeClass); } catch {}
    }
    const name = typeof playerOrId === 'string' ? playerOrId : asStr(playerOrId && playerOrId.name, 'A');
    return el('div', { class: `housemate-art ${sizeClass}`.trim() },
      buildAvatarFallbackSvg(name.toLowerCase(), '#fb7185')
    );
  };

  const safeChoreArt = (seed, cls = '') => {
    if (realCtx && typeof realCtx.buildChoreArt === 'function') {
      try { return realCtx.buildChoreArt(seed, cls); } catch {}
    }
    return el('div', { class: `chore-art ${cls}`.trim() }, iconSvg('check', { size: 28 }));
  };

  const safeDreamCardImg = (rawPath, alt = '', cls = 'dream-card-img') => {
    if (realCtx && typeof realCtx.buildDreamCardImg === 'function') {
      try { return realCtx.buildDreamCardImg(rawPath, alt, cls); } catch {}
    }
    return el('img', { class: cls, src: realAssetUrl(rawPath), alt, decoding: 'async' });
  };

  const safeDreamZoomBtn = () => el('span', { class: 'visually-hidden' });

  const stubApp = {
    lang,
    session: { player_id: stubMe.id, name: stubMe.name },
    drafts: {},
    drawingDrafts: {},
    choreSeqProgress: {},
    likedIds: {},
    cbDraft: ''
  };

  return {
    st: stubSt,
    isTv: false,
    gid,
    ph: asStr(stubSt.phase),
    v: stubSt.view || {},
    me: stubMe,
    app: stubApp,
    t: realT,
    gameTitle: (id) => getGameTitle(id || gid, lang, realCtx),
    assetUrl: realAssetUrl,
    sendAction: noop,
    getBendUI: () => null,
    playSfx: noop,
    isAudioMuted: () => true,
    toggleAudio: noop,
    openLeaveDialog: noop,
    capCrowdGrid: (arr) => ({ visible: asArr(arr), overflow: 0, isCrowd: false }),
    buildAvatarDot: safeBuildAvatarDot,
    buildWaitingProgress: () => el('div', { class: 'card center-stage' }, iconSvg('clock', { size: 28 })),
    buildHostQuipBubble: () => null,
    buildPhoneSubmittedCard: () => el('div', { class: 'card center-stage' }, iconSvg('check', { size: 28 })),
    buildPlayerChips: () => el('div', { class: 'badge-row' }),
    buildSplashBanner: () => null,
    animateScoreTick: noop,
    formatBluffaloPromptNodes: (txt) => [el('span', { text: asStr(txt) })],
    isQuipClashTie: () => false,
    isDoodleDuelTie: () => false,
    buildVibeDialSvg: safeVibeDial,
    updateVibeDialNeedle: noop,
    preloadSlideChoices: noop,
    resolveSlideVisualIdx: (v) => asNum(v && v.visual_idx, 0),
    getSlideCardForChoice: () => null,
    buildFleaItemArt: safeFleaArt,
    getHousemateMeta: () => ({ role_en: 'Housemate', role_es: 'Roomie' }),
    buildHousematePortrait: safeHousematePortrait,
    buildChoreArt: safeChoreArt,
    buildDreamCardImg: safeDreamCardImg,
    buildDreamZoomBtn: safeDreamZoomBtn
  };
}

function stripDuplicateIds(node) {
  if (!node || typeof node.querySelectorAll !== 'function') return node;
  if (node.id) node.removeAttribute('id');
  node.querySelectorAll('[id]').forEach((child) => {
    child.removeAttribute('id');
  });
  return node;
}

function renderPhonePreviewNode(gid, lang, realCtx) {
  try {
    const { st: stubSt, me: stubMe } = buildStubState(gid, lang);
    const stubCtx = buildStubCtx(gid, stubSt, stubMe, lang, realCtx);
    const node = CLASSIC_IDS.has(gid)
      ? renderClassicGame(stubCtx)
      : renderOriginalGame(stubCtx);
    if (node) return stripDuplicateIds(node);
  } catch {
    // Clean compact fallback below
  }
  const title = getGameTitle(gid, lang, realCtx);
  return el('section', { class: 'card center-stage tut-preview-fallback' },
    el('span', { class: 'pill pill-amber', text: title }),
    iconSvg('sparkle', { size: 36 }),
    el('p', { class: 'phone-prompt', text: getBeatCaption(gid, 1, lang, realCtx && realCtx.t) })
  );
}

function buildTapCursorSvg() {
  return svgEl('svg', { viewBox: '0 0 48 48', class: 'tut-tap-cursor-svg', 'aria-hidden': 'true' },
    svgEl('circle', { cx: 20, cy: 18, r: 12, fill: 'none', stroke: '#fde047', 'stroke-width': 3.5, class: 'tut-tap-ring' }),
    svgEl('path', {
      d: 'M20 14 L20 34 L26 28 L34 32 L36 27 L29 22 L36 18 Z',
      fill: '#ffffff',
      stroke: '#0f172a',
      'stroke-width': 2.6,
      'stroke-linejoin': 'round'
    })
  );
}

function applyCursorTarget(rootEl, gid, beat) {
  const cursor = rootEl.querySelector('.tut-tap-cursor');
  if (!cursor) return;
  const targets = CURSOR_TARGETS[gid] || CURSOR_TARGETS.quip_clash;
  const pt = targets[Math.max(0, Math.min(2, beat - 1))] || [50, 60];
  cursor.style.setProperty('--cursor-x', `${pt[0]}%`);
  cursor.style.setProperty('--cursor-y', `${pt[1]}%`);
  cursor.style.left = `${pt[0]}%`;
  cursor.style.top = `${pt[1]}%`;
  cursor.dataset.beat = String(beat);
}

function tryPlayTutorialVoice(gid, st, rootEl) {
  if (typeof window === 'undefined') return;
  const assets = window.PartyAssets;
  if (!assets || typeof assets.playVoice !== 'function') return;
  const mountKey = `${asStr(st && st.room_code)}:${gid}:${asStr(st && st.phase)}:${asNum(st && st.round, 1)}`;
  if (lastVoiceMountKey === mountKey) return;
  lastVoiceMountKey = mountKey;
  if (rootEl) rootEl.dataset.voicePlayed = '1';
  try {
    const lang = String((document.documentElement && document.documentElement.lang) || '').toLowerCase().startsWith('es') ? 'es' : 'en';
    const maybe = assets.playVoice(`tut_${gid}`, lang);
    if (maybe && typeof maybe.catch === 'function') maybe.catch(() => {});
  } catch {
    // Voice clip optional — ignore gracefully if not landed yet
  }
}

export function renderTutorialStage(st, ctx = {}) {
  const gid = asStr((st && st.game_id) || ctx.gid, 'quip_clash');
  const isTv = Boolean(ctx.isTv);
  const lang = detectLang(ctx);
  const t = ctx.t;
  const sendAction = typeof ctx.sendAction === 'function' ? ctx.sendAction : () => {};
  const title = getGameTitle(gid, lang, ctx);
  const { beat, leftMs, totalMs, pct } = getBeatInfo(st);

  const stepOfText = tf(t, lang, 'tutStepOf', `Step ${beat} of 3`, `Paso ${beat} de 3`, { n: beat, t: 3, step: beat, total: 3 });
  const skipLabel = tf(t, lang, 'tutSkip', 'Skip Tutorial', 'Saltar tutorial');
  const captionText = getBeatCaption(gid, beat, lang, t);

  const stepDots = [1, 2, 3].map((n) => el('span', {
    class: `tut-step-chip${n === beat ? ' is-active' : (n < beat ? ' is-done' : '')}`,
    dataset: { step: String(n) },
    text: String(n)
  }));

  const progressFill = el('div', {
    class: 'tut-progress-fill',
    style: { inlineSize: `${pct}%` }
  });
  const progressBar = el('div', {
    class: 'tut-progress-bar',
    role: 'progressbar',
    'aria-valuemin': '0',
    'aria-valuemax': String(totalMs),
    'aria-valuenow': String(Math.round(totalMs - leftMs))
  }, progressFill);

  const skipBtn = el('button', {
    type: 'button',
    id: 'tut-skip-btn',
    class: isTv ? 'btn btn-amber tut-skip-btn' : 'btn btn-amber btn-xl btn-block tut-skip-btn',
    onClick: (e) => sendAction('skip_tutorial', {}, { btn: e.currentTarget })
  }, iconLabel('next', skipLabel));

  if (!isTv) {
    return el('section', {
      class: 'card center-stage form-stack tut-stage tut-phone-stage',
      dataset: { game: gid, beat: String(beat) }
    },
      el('div', { class: 'badge-row', style: { justifyContent: 'center' } },
        el('span', { class: 'pill pill-amber', text: title }),
        el('span', { class: 'pill pill-ghost tut-step-label', text: stepOfText })
      ),
      el('div', { class: 'tut-step-dots', 'aria-hidden': 'true' }, stepDots),
      el('h1', { class: 'phone-prompt tut-caption', text: captionText }),
      progressBar,
      skipBtn
    );
  }

  const previewContent = renderPhonePreviewNode(gid, lang, ctx);
  const phoneScreen = el('div', { class: 'tut-phone-screen' },
    previewContent
  );

  const tapCursor = el('div', {
    class: 'tut-tap-cursor',
    'aria-hidden': 'true',
    dataset: { beat: String(beat) }
  }, buildTapCursorSvg());

  const phoneFrame = el('div', {
    class: 'tut-phone-frame',
    'aria-hidden': 'true',
    style: { pointerEvents: 'none' }
  },
    el('div', { class: 'tut-phone-notch' },
      el('span', { class: 'tut-phone-speaker' }),
      el('span', { class: 'tut-phone-cam' })
    ),
    el('div', { class: 'tut-phone-viewport' },
      phoneScreen,
      tapCursor
    ),
    el('div', { class: 'tut-phone-homebar' })
  );
  try { phoneFrame.setAttribute('inert', ''); } catch {}

  const phoneHint = tf(
    t,
    lang,
    'tutPhoneHint',
    'Follow along on your phone screen.',
    'Sigue los pasos en la pantalla de tu teléfono.'
  );

  const copyCol = el('div', { class: 'tut-copy-panel card card-accent form-stack' },
    el('div', { class: 'tut-head-row badge-row', style: { justifyContent: 'space-between', alignItems: 'center' } },
      el('span', { class: 'pill pill-amber', text: tf(t, lang, 'tutBadge', 'HOW TO PLAY', 'CÓMO JUGAR') }),
      el('span', { class: 'pill pill-ghost tut-step-label', text: stepOfText })
    ),
    el('h1', { class: 'stage-title tut-game-title', text: title }),
    el('div', { class: 'tut-step-dots', 'aria-hidden': 'true' }, stepDots),
    el('p', { class: 'prompt-headline tut-caption', 'aria-live': 'polite', text: captionText }),
    progressBar,
    el('p', { class: 'small-note tut-phone-hint' },
      iconLabel('info', phoneHint)
    ),
    el('div', { class: 'tut-actions-row' }, skipBtn)
  );

  const root = el('section', {
    class: 'tut-stage tut-tv-stage',
    dataset: { game: gid, beat: String(beat) }
  },
    el('div', { class: 'tut-preview-col' }, phoneFrame),
    copyCol
  );

  applyCursorTarget(root, gid, beat);
  tryPlayTutorialVoice(gid, st, root);
  return root;
}

export function updateTutorialBeat(rootElOrSt, stOrCtx, maybeCtx) {
  let rootEl = null;
  let st = null;
  let ctx = {};
  if (rootElOrSt && typeof rootElOrSt.querySelector === 'function') {
    rootEl = rootElOrSt;
    st = stOrCtx;
    ctx = maybeCtx || {};
  } else {
    st = rootElOrSt;
    ctx = stOrCtx || {};
    if (typeof document !== 'undefined') {
      rootEl = document.querySelector('.tut-stage');
    }
  }
  if (!rootEl) return;
  const gid = asStr((st && st.game_id) || rootEl.dataset.game || ctx.gid, 'quip_clash');
  const lang = detectLang(ctx);
  const t = ctx.t;
  const { beat, leftMs, totalMs, pct } = getBeatInfo(st);

  rootEl.dataset.beat = String(beat);

  const stepLabel = rootEl.querySelector('.tut-step-label');
  if (stepLabel) {
    stepLabel.textContent = tf(t, lang, 'tutStepOf', `Step ${beat} of 3`, `Paso ${beat} de 3`, { n: beat, t: 3, step: beat, total: 3 });
  }

  rootEl.querySelectorAll('.tut-step-chip').forEach((chip) => {
    const n = asNum(chip.dataset.step, 1);
    chip.classList.toggle('is-active', n === beat);
    chip.classList.toggle('is-done', n < beat);
  });

  const captionEl = rootEl.querySelector('.tut-caption');
  if (captionEl) {
    const nextCaption = getBeatCaption(gid, beat, lang, t);
    if (captionEl.textContent !== nextCaption) {
      captionEl.textContent = nextCaption;
    }
  }

  const bar = rootEl.querySelector('.tut-progress-bar');
  if (bar) {
    bar.setAttribute('aria-valuemax', String(totalMs));
    bar.setAttribute('aria-valuenow', String(Math.round(totalMs - leftMs)));
  }
  const fill = rootEl.querySelector('.tut-progress-fill');
  if (fill) {
    fill.style.inlineSize = `${pct}%`;
  }

  applyCursorTarget(rootEl, gid, beat);
}
