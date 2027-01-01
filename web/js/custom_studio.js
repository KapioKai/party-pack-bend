/* Party Pack Bend — Custom Episode Studio (<dialog>) & Compact Lobby Mode Bar */
import { el, clearEl, replaceChildrenSafe, asStr, asNum, asArr, bindImeEnter } from './dom.js';
import { GAME_ORDER, GAME_META, MARATON_CATS } from './i18n.js';
import { iconSvg, iconLabel, setButtonIconLabel } from './icons.js';

function tf(t, lang, key, fallbackEn, fallbackEs, vars) {
  const res = typeof t === 'function' ? t(key, vars) : key;
  if (res && res !== key) return res;
  let out = lang === 'es' ? (fallbackEs || fallbackEn) : fallbackEn;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.replaceAll(`{${k}}`, String(v));
    }
  }
  return out;
}

const TIMER_MODES = ['relaxed', 'normal', 'turbo'];

const TIMER_META = {
  relaxed: { icon: 'turtle', en: 'Relaxed', es: 'Relax' },
  normal:  { icon: 'clock',  en: 'Normal',  es: 'Normal' },
  turbo:   { icon: 'bolt',   en: 'Turbo',   es: 'Turbo' }
};

const SCALING_MODES = ['brackets', 'teams', 'audience'];
const TEAM_COUNTS = [2, 4, 6];

const SCALING_META = {
  brackets: {
    icon: 'layers',
    labelKey: 'scalingBrackets',
    descKey: 'scalingBracketsDesc',
    en: 'Brackets',
    es: 'Llaves',
    descEn: 'Everyone plays individually in fair rotating heats.',
    descEs: 'Todos juegan individualmente en rondas rotativas justas.'
  },
  teams: {
    icon: 'teams_banner',
    labelKey: 'scalingTeams',
    descKey: 'scalingTeamsDesc',
    en: 'Teams',
    es: 'Equipos',
    descEn: 'Split into 2, 4, or 6 balanced mascot squads.',
    descEs: 'Divídanse en 2, 4 o 6 equipos equilibrados con mascota.'
  },
  audience: {
    icon: 'audience_crowd',
    labelKey: 'scalingAudience',
    descKey: 'scalingAudienceDesc',
    en: 'Cast + Audience',
    es: 'Elenco + Público',
    descEn: 'Up to 8 on stage while the rest vote live together.',
    descEs: 'Hasta 8 en escena mientras el resto vota en vivo.'
  }
};

function normalizeScalingMode(v) {
  const s = asStr(v).trim().toLowerCase();
  return SCALING_MODES.includes(s) ? s : 'brackets';
}

function normalizeTeamCount(v, fallback = 2) {
  const n = Math.round(asNum(v, fallback));
  if (TEAM_COUNTS.includes(n)) return n;
  return TEAM_COUNTS.includes(fallback) ? fallback : 2;
}

function recommendedTeamCountFor(playerCount, cfg = {}) {
  const raw = asNum(cfg && cfg.recommended_team_count, 0);
  if (TEAM_COUNTS.includes(raw)) return raw;
  if (playerCount >= 21) return 6;
  if (playerCount >= 13) return 4;
  return 2;
}

const dismissedSuggestionKeys = new Set();

function resolveLangFromState(st, explicitLang) {
  if (explicitLang === 'es' || explicitLang === 'en') return explicitLang;
  if (st && (st.lang === 'es' || st.lang === 'en')) return st.lang;
  return 'en';
}

export function renderLargeGroupBanner(st, opts = {}) {
  const {
    isTv = false,
    isVip = false,
    sendAction = null,
    t = null,
    iconSvg: iconSvgOverride = null,
    lang = ''
  } = opts || {};

  if (!isVip && !isTv) return null;

  const cfg = (st && st.room_config) || {};
  const players = asArr(st && st.players);
  const pCount = players.length;
  const curMode = normalizeScalingMode(cfg.group_scaling);
  const shouldSuggest = (pCount >= 9 && curMode === 'brackets')
    || (cfg.suggest_large_group === true && curMode === 'brackets');

  if (!shouldSuggest) return null;

  const roomKey = `${asStr(st && (st.room_code || st.code), 'room')}:${curMode}`;
  if (dismissedSuggestionKeys.has(roomKey)) return null;

  const useLang = resolveLangFromState(st, lang);
  const tr = (key, en, es, vars) => tf(t, useLang, key, en, es, vars);
  const renderIcon = typeof iconSvgOverride === 'function' ? iconSvgOverride : iconSvg;
  const recTeams = recommendedTeamCountFor(pCount, cfg);
  const altTeams = recTeams === 2 ? 4 : 2;

  const buildChipContent = (iconName, label) => el('span', { class: 'ui-icon-label' },
    renderIcon(iconName, { size: 16 }),
    el('span', { text: label })
  );

  const banner = el('aside', {
    class: `large-group-banner card card-amber ${isTv ? 'is-tv' : 'is-vip'}`,
    role: 'region',
    'aria-label': tr('scalingSuggestTitle', 'Big Party Detected ({n} players)', '¡Fiesta Grande! ({n} jugadores)', { n: pCount }),
    dataset: { scalingSuggest: 'true', recommendedTeams: String(recTeams) }
  },
    el('div', { class: 'large-group-banner-head' },
      el('div', { class: 'large-group-banner-badge' },
        renderIcon('audience_crowd', { size: 22 })
      ),
      el('div', { class: 'large-group-banner-copy' },
        el('div', { class: 'badge-row' },
          el('span', { class: 'pill pill-amber', text: `${pCount} / 32` }),
          el('strong', {
            class: 'large-group-banner-title',
            text: tr('scalingSuggestTitle', 'Big Party Detected ({n} players)', '¡Fiesta Grande! ({n} jugadores)', { n: pCount })
          })
        ),
        el('p', {
          class: 'large-group-banner-body small-note',
          text: tr(
            'scalingSuggestBody',
            'Switch to balanced mascot teams or an 8-player cast with a live Audience Bloc to keep everyone engaged.',
            'Cambia a equipos equilibrados o a un elenco de 8 con Público en vivo para que todos sigan en la acción.'
          )
        })
      )
    ),
    isVip && typeof sendAction === 'function'
      ? el('div', { class: 'large-group-banner-actions btn-row' },
        el('button', {
          type: 'button',
          class: 'btn btn-primary btn-chip btn-comic-square',
          onClick: () => sendAction('set_room_config', { group_scaling: 'teams', team_count: recTeams })
        }, buildChipContent('teams_banner', tr('scalingSwitchTeams', 'Switch to {n} Teams', 'Cambiar a {n} Equipos', { n: recTeams }))),
        pCount >= 9
          ? el('button', {
            type: 'button',
            class: 'btn btn-secondary btn-chip btn-comic-square',
            onClick: () => sendAction('set_room_config', { group_scaling: 'teams', team_count: altTeams })
          }, buildChipContent('teams_banner', tr('scalingNTeams', '{n} Teams', '{n} Equipos', { n: altTeams })))
          : null,
        el('button', {
          type: 'button',
          class: 'btn btn-secondary btn-chip btn-comic-square',
          onClick: () => sendAction('set_room_config', { group_scaling: 'audience', team_count: recTeams })
        }, buildChipContent('audience_crowd', tr('scalingSwitchAudience', 'Cast + Audience', 'Elenco + Público'))),
        el('button', {
          type: 'button',
          class: 'btn btn-ghost btn-chip btn-comic-square',
          onClick: () => {
            dismissedSuggestionKeys.add(roomKey);
            banner.remove();
          }
        }, buildChipContent('layers', tr('scalingKeepAll', 'Keep All (Brackets)', 'Todos (Llaves)')))
      )
      : el('div', { class: 'large-group-banner-preview badge-row' },
        el('span', { class: 'pill pill-teal' }, buildChipContent('teams_banner', tr('scalingSwitchTeams', 'Switch to {n} Teams', 'Cambiar a {n} Equipos', { n: recTeams }))),
        el('span', { class: 'pill pill-peri' }, buildChipContent('audience_crowd', tr('scalingSwitchAudience', 'Cast + Audience', 'Elenco + Público')))
      )
  );

  return banner;
}

const ROUND_TYPE_OPTIONS = {
  quip_clash: [
    { value: '', en: 'Standard (1×/2×)', es: 'Normal (1×/2×)' },
    { value: 'triple', en: 'Finale / Triple (3×)', es: 'Final / Triple (3×)' }
  ],
  bluffalo: [
    { value: '', en: 'Single Blank', es: '1 Espacio' },
    { value: 'double', en: 'Double Blank', es: 'Doble Espacio' }
  ],
  slide_sabotage: [
    { value: 'title', en: 'Talk Title', es: 'Título' },
    { value: 'slide', en: 'Slide Caption', es: 'Diapositiva' }
  ]
};

function getFieldLabels(gid, lang) {
  const es = lang === 'es';
  switch (gid) {
    case 'quip_clash':
      return {
        en: es ? 'Prompt (EN)' : 'Prompt (EN)',
        es: es ? 'Pregunta (ES)' : 'Prompt (ES)',
        subEn: es ? 'Hint / Alt (EN, opt.)' : 'Alt / Hint (EN, opt.)',
        subEs: es ? 'Pista / Alt (ES, opc.)' : 'Alt / Hint (ES, opt.)',
        extraEn: es ? 'House Note (EN, opt.)' : 'House Note (EN, opt.)',
        extraEs: es ? 'Nota (ES, opc.)' : 'House Note (ES, opt.)',
        tag: es ? 'Tipo de ronda' : 'Round type'
      };
    case 'bluffalo':
      return {
        en: es ? 'Trivia w/ ___ (EN)' : 'Trivia w/ ___ (EN)',
        es: es ? 'Trivia con ___ (ES)' : 'Trivia w/ ___ (ES)',
        subEn: es ? 'Truth Answer (EN)' : 'Truth Answer (EN)',
        subEs: es ? 'Respuesta Real (ES)' : 'Truth Answer (ES)',
        extraEn: es ? 'Second Truth / Clue (EN)' : 'Second Truth / Clue (EN)',
        extraEs: es ? 'Segunda Resp. / Pista (ES)' : 'Second Truth / Clue (ES)',
        tag: es ? 'Tipo de ronda' : 'Round type'
      };
    case 'maraton':
      return {
        en: es ? 'Question (EN)' : 'Question (EN)',
        es: es ? 'Pregunta (ES)' : 'Question (ES)',
        subEn: es ? 'Correct Answer (EN)' : 'Correct Answer (EN)',
        subEs: es ? 'Respuesta Correcta (ES)' : 'Correct Answer (ES)',
        extraEn: es ? 'Choices (|) / Source (EN)' : 'Choices (|) / Source (EN)',
        extraEs: es ? 'Opciones (|) / Fuente (ES)' : 'Choices (|) / Source (ES)',
        tag: es ? 'Categoría' : 'Category'
      };
    case 'flea_market':
      return {
        en: es ? 'Curiosity Desc (EN)' : 'Curiosity Desc (EN)',
        es: es ? 'Descripción (ES)' : 'Curiosity Desc (ES)',
        subEn: es ? 'Prompt Q1 (EN)' : 'Prompt Q1 (EN)',
        subEs: es ? 'Pregunta 1 (ES)' : 'Prompt Q1 (ES)',
        extraEn: es ? 'Prompt Q2 (EN)' : 'Prompt Q2 (EN)',
        extraEs: es ? 'Pregunta 2 (ES)' : 'Prompt Q2 (ES)',
        tag: es ? 'Etiqueta' : 'Tag'
      };
    case 'clue_babble':
      return {
        en: es ? 'Secret Word (EN)' : 'Secret Word (EN)',
        es: es ? 'Palabra Secreta (ES)' : 'Secret Word (ES)',
        subEn: es ? 'Category (EN)' : 'Category (EN)',
        subEs: es ? 'Categoría (ES)' : 'Category (ES)',
        extraEn: es ? 'Bonus Words (csv, EN)' : 'Bonus Words (csv, EN)',
        extraEs: es ? 'Palabras Extra (csv, ES)' : 'Bonus Words (csv, ES)',
        tag: es ? 'Etiqueta' : 'Tag'
      };
    case 'dream_deck':
      return {
        en: es ? 'Card Whisper / Title (EN)' : 'Card Whisper / Title (EN)',
        es: es ? 'Susurro / Título (ES)' : 'Card Whisper / Title (ES)',
        subEn: es ? 'Theme (EN, opt.)' : 'Theme (EN, opt.)',
        subEs: es ? 'Tema (ES, opc.)' : 'Theme (ES, opt.)',
        extraEn: es ? 'Mood (EN, opt.)' : 'Mood (EN, opt.)',
        extraEs: es ? 'Ambiente (ES, opc.)' : 'Mood (ES, opt.)',
        tag: es ? 'Etiqueta' : 'Tag'
      };
    case 'vibe_scale':
      return {
        en: es ? 'Spectrum Prompt (EN)' : 'Spectrum Prompt (EN)',
        es: es ? 'Pregunta de Vibra (ES)' : 'Spectrum Prompt (ES)',
        subEn: es ? 'Low Pole (EN)' : 'Low Pole (EN)',
        subEs: es ? 'Extremo Bajo (ES)' : 'Low Pole (ES)',
        extraEn: es ? 'High Pole (EN)' : 'High Pole (EN)',
        extraEs: es ? 'Extremo Alto (ES)' : 'High Pole (ES)',
        tag: es ? 'Modo (text/draw)' : 'Mode (text/draw)'
      };
    default:
      return {
        en: es ? 'Main Prompt (EN)' : 'Main Prompt (EN)',
        es: es ? 'Texto Principal (ES)' : 'Main Prompt (ES)',
        subEn: es ? 'Sub / Truth / Answer (EN)' : 'Sub / Truth / Answer (EN)',
        subEs: es ? 'Sub / Verdad / Resp. (ES)' : 'Sub / Truth / Answer (ES)',
        extraEn: es ? 'Extra / Choices / Source (EN)' : 'Extra / Choices / Source (EN)',
        extraEs: es ? 'Extra / Opciones / Fuente (ES)' : 'Extra / Opciones / Fuente (ES)',
        tag: es ? 'Etiqueta' : 'Tag'
      };
  }
}

function emptyItem(gid = 'quip_clash') {
  return {
    id: `it_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    en: '',
    es: '',
    sub_en: '',
    sub_es: '',
    extra_en: '',
    extra_es: '',
    tag: gid === 'maraton' ? 'general_nature' : (gid === 'slide_sabotage' ? 'slide' : ''),
    image: ''
  };
}

function extractItemImage(item) {
  const direct = asStr(item && item.image).trim();
  if (direct.startsWith('/custom_media/')) return direct;
  const tag = asStr(item && item.tag).trim();
  const idx = tag.indexOf('img:');
  if (idx >= 0) {
    const rest = tag.slice(idx + 4).split(/[;\s,]/)[0].trim();
    if (rest.startsWith('/custom_media/')) return rest;
  }
  for (const field of ['sub_en', 'sub_es', 'extra_en', 'extra_es']) {
    const val = asStr(item && item[field]).trim();
    if (val.startsWith('/custom_media/')) return val;
  }
  return direct;
}

function normalizeDraftFromPack(pack) {
  const gid = GAME_META[pack.game_id] ? pack.game_id : 'quip_clash';
  const items = asArr(pack.items).map((it, idx) => ({
    id: asStr(it.id, `it_${idx + 1}`),
    en: asStr(it.en),
    es: asStr(it.es),
    sub_en: asStr(it.sub_en),
    sub_es: asStr(it.sub_es),
    extra_en: asStr(it.extra_en),
    extra_es: asStr(it.extra_es),
    tag: asStr(it.tag).replace(/^img:\/custom_media\/[^\s;,]+/, '').trim() || (gid === 'maraton' ? 'general_nature' : ''),
    image: extractItemImage(it)
  }));
  return {
    id: asStr(pack.id),
    code: asStr(pack.code),
    game_id: gid,
    title_en: asStr(pack.title_en),
    title_es: asStr(pack.title_es),
    author: asStr(pack.author),
    timer_mode: TIMER_MODES.includes(pack.timer_mode) ? pack.timer_mode : 'normal',
    quip_finale_mode: pack.quip_finale_mode === 'last_lash' ? 'last_lash' : 'thriplash',
    mix_builtin: pack.mix_builtin !== false,
    maraton_goal: Math.max(10, Math.min(100, asNum(pack.maraton_goal, 42))),
    items: items.length ? items : [emptyItem(gid)]
  };
}

function resizeImageToJpegBase64(file, maxSide = 720, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode_failed'));
      img.onload = () => {
        const w = img.naturalWidth || img.width || 1;
        const h = img.naturalHeight || img.height || 1;
        const scale = Math.min(1, maxSide / Math.max(w, h));
        const tw = Math.max(1, Math.round(w * scale));
        const th = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        if (!ctx) { reject(new Error('canvas_failed')); return; }
        ctx.fillStyle = '#181330';
        ctx.fillRect(0, 0, tw, th);
        ctx.drawImage(img, 0, 0, tw, th);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const comma = dataUrl.indexOf(',');
        const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
        resolve(b64);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function createCustomStudio({
  apiUrl,
  assetUrl,
  getBendUI,
  getLang,
  t,
  gameTitle,
  sendAction,
  showToast,
  playSfx
}) {
  let packs = [];
  let dialogEl = null;
  let activeTab = 'browse';
  let filterGame = 'all';
  let pendingDeleteId = '';
  let loadingPacks = false;
  let statusMsg = '';
  let statusKind = '';
  let draft = normalizeDraftFromPack({ game_id: 'quip_clash', items: [emptyItem('quip_clash')] });
  let liveScalingMode = 'brackets';
  let liveTeamCount = 2;
  let bodyHost = null;
  let tabBrowseBtn = null;
  let tabEditBtn = null;
  let validationBanner = null;
  let saveBtn = null;
  let saveEquipBtn = null;

  const lang = () => (typeof getLang === 'function' ? getLang() : 'en');
  const tr = (key, en, es, vars) => tf(t, lang(), key, en, es, vars);

  function setScalingConfig(nextMode, nextTeams) {
    const group_scaling = normalizeScalingMode(nextMode);
    const team_count = normalizeTeamCount(nextTeams, liveTeamCount);
    liveScalingMode = group_scaling;
    liveTeamCount = team_count;
    if (typeof sendAction === 'function') {
      sendAction('set_room_config', { group_scaling, team_count });
    }
  }

  function buildPayload(src) {
    return {
      ...(src.id ? { id: src.id } : {}),
      ...(src.code ? { code: src.code } : {}),
      game_id: src.game_id,
      title_en: src.title_en.trim(),
      title_es: src.title_es.trim(),
      author: src.author.trim(),
      timer_mode: src.timer_mode,
      quip_finale_mode: src.quip_finale_mode,
      mix_builtin: Boolean(src.mix_builtin),
      maraton_goal: Math.max(10, Math.min(100, asNum(src.maraton_goal, 42))),
      items: src.items.map((it) => {
        const cleanTag = asStr(it.tag).trim();
        const img = asStr(it.image).trim();
        return {
          id: asStr(it.id),
          en: asStr(it.en).trim(),
          es: asStr(it.es).trim(),
          sub_en: asStr(it.sub_en).trim(),
          sub_es: asStr(it.sub_es).trim(),
          extra_en: asStr(it.extra_en).trim(),
          extra_es: asStr(it.extra_es).trim(),
          tag: cleanTag || (img ? `img:${img}` : ''),
          ...(img ? { image: img } : {})
        };
      })
    };
  }

  function validateDraftJson(payloadObj) {
    const raw = JSON.stringify(payloadObj);
    const bend = typeof getBendUI === 'function' ? getBendUI() : null;
    if (bend && typeof bend.validate_custom_pack_json === 'function') {
      try {
        const res = JSON.parse(bend.validate_custom_pack_json(raw));
        if (res && typeof res === 'object') return res;
      } catch {}
    }
    const count = asArr(payloadObj.items).filter((it) => asStr(it.en).trim() || asStr(it.es).trim()).length;
    if (!GAME_META[payloadObj.game_id]) return { ok: false, error: 'bad_game', item_count: count };
    if (!asStr(payloadObj.title_en).trim() && !asStr(payloadObj.title_es).trim()) return { ok: false, error: 'empty_title', item_count: count };
    if (count === 0) return { ok: false, error: 'empty_items', item_count: 0 };
    if (count > 120) return { ok: false, error: 'too_many_items', item_count: count };
    return { ok: true, error: '', item_count: count };
  }

  function validationErrorText(code) {
    switch (code) {
      case 'bad_json': return tr('studioErrJson', 'Invalid episode JSON format.', 'Formato JSON de episodio inválido.');
      case 'bad_game': return tr('studioErrGame', 'Choose a valid game.', 'Elige un juego válido.');
      case 'empty_title': return tr('studioErrTitle', 'Add an episode title (EN or ES).', 'Agrega un título (EN o ES).');
      case 'empty_items': return tr('studioErrItems', 'Add at least 1 valid item prompt.', 'Agrega al menos 1 ítem válido.');
      case 'too_many_items': return tr('studioErrTooMany', 'Max 120 items per episode.', 'Máximo 120 ítems por episodio.');
      default: return tr('studioErrGeneric', 'Check episode fields.', 'Revisa los campos del episodio.');
    }
  }

  function updateValidationUi() {
    const res = validateDraftJson(buildPayload(draft));
    if (validationBanner) {
      validationBanner.className = `studio-validation ${res.ok ? 'is-ok' : 'is-error'}`;
      replaceChildrenSafe(
        validationBanner,
        res.ok
          ? iconLabel('check', tr('studioValidOk', 'Ready to save — {n} valid item(s)', 'Listo para guardar — {n} ítem(s) válido(s)', { n: res.item_count }), { size: 15 })
          : iconLabel('warn', validationErrorText(res.error), { size: 15 })
      );
    }
    if (saveBtn) saveBtn.disabled = !res.ok;
    if (saveEquipBtn) saveEquipBtn.disabled = !res.ok;
    return res;
  }

  async function refreshPacks() {
    loadingPacks = true;
    try {
      const resp = await fetch(apiUrl('/api/custom/list'), { cache: 'no-store' });
      if (resp.ok) {
        const data = await resp.json();
        const list = Array.isArray(data) ? data : asArr(data && data.packs);
        packs = list;
      }
    } catch {
      // Quietly keep cached packs when offline/transient error
    } finally {
      loadingPacks = false;
    }
    if (dialogEl && dialogEl.open && activeTab === 'browse') renderDialogBody();
    return packs;
  }

  async function fetchFullPack(keyObj) {
    const qs = new URLSearchParams();
    if (keyObj.code) qs.set('code', String(keyObj.code).trim().toUpperCase());
    else if (keyObj.id) qs.set('id', String(keyObj.id).trim());
    const resp = await fetch(apiUrl(`/api/custom/get?${qs.toString()}`), { cache: 'no-store' });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (!data || data.ok === false) return null;
    return data.pack || (data.game_id ? data : null);
  }

  function triggerJsonDownload(pack) {
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = el('a', {
      href: url,
      download: `${asStr(pack.code || pack.id || 'episode').replace(/[^a-zA-Z0-9_-]/g, '_')}.json`
    });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (typeof playSfx === 'function') playSfx('submit');
  }

  async function equipPack(pack, resetOfficial = false) {
    const payload = resetOfficial
      ? { custom_pack_id: '' }
      : {
        custom_pack_id: asStr(pack.id),
        timer_mode: TIMER_MODES.includes(pack.timer_mode) ? pack.timer_mode : 'normal',
        quip_finale_mode: pack.quip_finale_mode === 'last_lash' ? 'last_lash' : 'thriplash',
        mix_builtin: pack.mix_builtin !== false,
        maraton_goal: Math.max(10, Math.min(100, asNum(pack.maraton_goal, 42)))
      };
    const res = await sendAction('set_room_config', payload, {
      successToast: resetOfficial
        ? tr('studioOfficialEquipped', 'Switched to Official Pack!', '¡Paquete oficial activado!')
        : tr('studioEquipped', 'Episode equipped!', '¡Episodio equipado!')
    });
    if (res && res.ok) {
      if (!resetOfficial && GAME_META[pack.game_id]) {
        await sendAction('select_game', { game: pack.game_id });
      }
      close();
    }
  }

  async function savePack(andEquip = false, btnNode = null) {
    const payload = buildPayload(draft);
    const check = validateDraftJson(payload);
    if (!check.ok) {
      showToast(validationErrorText(check.error), 'error');
      return;
    }
    if (btnNode) btnNode.disabled = true;
    try {
      const resp = await fetch(apiUrl('/api/custom/save'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      let data = {};
      try { data = await resp.json(); } catch {}
      if (!resp.ok || data.ok === false) {
        statusKind = 'error';
        statusMsg = asStr(data.message || data.error || tr('studioSaveFailed', 'Could not save episode.', 'No se pudo guardar.'));
        showToast(statusMsg, 'error');
        return;
      }
      const saved = data.pack || payload;
      draft = normalizeDraftFromPack(saved);
      await refreshPacks();
      if (typeof playSfx === 'function') playSfx('chime_hit');
      showToast(tr('studioSaved', 'Saved episode {code}!', '¡Episodio {code} guardado!', { code: asStr(saved.code, '') }), 'ok');
      if (andEquip) {
        await equipPack(saved, false);
      } else {
        activeTab = 'browse';
        renderDialogBody();
      }
    } catch {
      showToast(tr('connectionLost', 'Connection hiccup — retrying…', 'Error de conexión…'), 'error');
    } finally {
      if (btnNode) btnNode.disabled = false;
    }
  }

  async function deletePack(pack) {
    try {
      const resp = await fetch(apiUrl('/api/custom/delete'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: asStr(pack.id), code: asStr(pack.code) })
      });
      let data = {};
      try { data = await resp.json(); } catch {}
      if (!resp.ok || data.ok === false) {
        showToast(asStr(data.message || data.error || tr('studioDeleteErr', 'Delete failed.', 'Error al eliminar.')), 'error');
        return;
      }
      pendingDeleteId = '';
      await refreshPacks();
      showToast(tr('studioDeleted', 'Episode deleted.', 'Episodio eliminado.'), 'ok');
    } catch {
      showToast(tr('connectionLost', 'Connection hiccup — retrying…', 'Error de conexión…'), 'error');
    }
  }

  async function uploadPhotoForItem(item, file, statusNode, previewWrap) {
    if (!file) return;
    statusNode.textContent = tr('studioUploading', 'Uploading…', 'Subiendo…');
    try {
      const base64 = await resizeImageToJpegBase64(file, 720, 0.78);
      const resp = await fetch(apiUrl('/api/custom/upload'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: base64 })
      });
      let data = {};
      try { data = await resp.json(); } catch {}
      const imgUrl = asStr(data && (data.url || data.path));
      if (!resp.ok || data.ok === false || !imgUrl) {
        statusNode.textContent = asStr(data && (data.message || data.error)) || tr('studioUploadErr', 'Upload failed.', 'Error al subir foto.');
        showToast(statusNode.textContent, 'error');
        return;
      }
      item.image = imgUrl;
      statusNode.textContent = tr('studioPhotoReady', 'Photo attached!', '¡Foto lista!');
      renderPhotoPreview(item, previewWrap, statusNode);
      if (typeof playSfx === 'function') playSfx('submit');
    } catch {
      statusNode.textContent = tr('studioUploadErr', 'Could not read photo.', 'No se pudo leer la foto.');
    }
  }

  function renderPhotoPreview(item, wrap, statusNode) {
    clearEl(wrap);
    const imgPath = asStr(item.image).trim();
    if (!imgPath) return;
    wrap.appendChild(
      el('div', { class: 'studio-photo-preview' },
        el('img', { src: assetUrl(imgPath), alt: asStr(item.en || item.es || 'Custom photo'), decoding: 'async' }),
        el('button', {
          type: 'button',
          class: 'btn btn-ghost btn-chip btn-comic-square',
          onClick: () => {
            item.image = '';
            statusNode.textContent = '';
            renderPhotoPreview(item, wrap, statusNode);
          }
        }, iconLabel('close', tr('studioRemovePhoto', 'Remove', 'Quitar'), { size: 14 }))
      )
    );
  }

  function buildBrowseView() {
    const codeIn = el('input', {
      type: 'text',
      class: 'studio-code-input',
      maxlength: 10,
      autocomplete: 'off',
      placeholder: 'EP-ABCD',
      'aria-label': tr('studioLoadCode', 'Load by Code', 'Cargar por Código')
    });
    const doLoadCode = async () => {
      const code = codeIn.value.trim().toUpperCase();
      if (!code) return;
      const found = await fetchFullPack({ code });
      if (!found) {
        showToast(tr('studioCodeNotFound', 'Episode code not found.', 'Código de episodio no encontrado.'), 'error');
        return;
      }
      draft = normalizeDraftFromPack(found);
      activeTab = 'edit';
      renderDialogBody();
      showToast(tr('studioLoadedCode', 'Loaded {code}!', '¡{code} cargado!', { code: asStr(found.code, code) }), 'ok');
    };
    bindImeEnter(codeIn, doLoadCode);

    const importFileIn = el('input', {
      type: 'file',
      accept: 'application/json,.json',
      class: 'visually-hidden',
      onChange: async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        try {
          const text = await f.text();
          const obj = JSON.parse(text);
          const check = validateDraftJson(obj);
          if (!check.ok) {
            showToast(validationErrorText(check.error), 'error');
            return;
          }
          const resp = await fetch(apiUrl('/api/custom/save'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(obj)
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok || data.ok === false) {
            showToast(asStr(data.message || data.error || tr('studioErrJson', 'Import failed.', 'Error al importar.')), 'error');
            return;
          }
          await refreshPacks();
          showToast(tr('studioImported', 'Episode imported!', '¡Episodio importado!'), 'ok');
        } catch {
          showToast(tr('studioErrJson', 'Invalid JSON file.', 'Archivo JSON inválido.'), 'error');
        } finally {
          e.target.value = '';
        }
      }
    });

    const filterSel = el('select', {
      class: 'studio-filter-select',
      'aria-label': tr('studioFilterGame', 'Filter by game', 'Filtrar por juego'),
      onChange: (e) => {
        filterGame = e.target.value;
        renderDialogBody();
      }
    },
      el('option', { value: 'all', selected: filterGame === 'all', text: tr('studioAllGames', 'All 12 Games', 'Los 12 Juegos') }),
      ...GAME_ORDER.map((gid) => el('option', {
        value: gid,
        selected: filterGame === gid,
        text: gameTitle(gid)
      }))
    );

    const toolbar = el('div', { class: 'studio-browse-bar' },
      filterSel,
      el('div', { class: 'studio-code-group' },
        codeIn,
        el('button', { type: 'button', class: 'btn btn-secondary btn-chip btn-comic-square', text: tr('studioLoadBtn', 'Load Code', 'Cargar'), onClick: doLoadCode })
      ),
      el('label', { class: 'btn btn-secondary btn-chip btn-comic-square studio-file-btn' },
        iconLabel('download', tr('studioImport', 'Import JSON', 'Importar JSON'), { size: 15 }),
        importFileIn
      ),
      el('button', {
        type: 'button',
        class: 'btn btn-ghost btn-chip btn-comic-square',
        onClick: () => equipPack(null, true)
      }, iconLabel('box', tr('studioUseOfficial', 'Use Official', 'Usar Oficial'), { size: 15 }))
    );

    const visible = filterGame === 'all' ? packs : packs.filter((p) => p.game_id === filterGame);
    const listWrap = visible.length
      ? el('div', { class: 'studio-pack-grid' },
        visible.map((p) => {
          const gid = asStr(p.game_id);
          const tm = TIMER_META[p.timer_mode] || TIMER_META.normal;
          const isDelArmed = pendingDeleteId === asStr(p.id);
          const title = lang() === 'es' ? asStr(p.title_es || p.title_en) : asStr(p.title_en || p.title_es);
          return el('article', { class: 'studio-pack-card' },
            el('div', { class: 'studio-pack-head' },
              el('span', { class: 'pill pill-teal' }, iconLabel((GAME_META[gid] && GAME_META[gid].icon) || 'dice', gameTitle(gid), { size: 15 })),
              el('span', { class: 'pill pill-amber studio-code-pill', text: asStr(p.code, 'EP-0000') })
            ),
            el('h2', { class: 'studio-pack-title', text: title || asStr(p.id) }),
            p.author ? el('p', { class: 'small-note', text: tr('studioByAuthor', 'By {name}', 'Por {name}', { name: asStr(p.author) }) }) : null,
            el('div', { class: 'badge-row' },
              el('span', { class: 'pill pill-ghost', text: tr('studioItemCount', '{n} items', '{n} ítems', { n: asNum(p.item_count, asArr(p.items).length) }) }),
              p.has_photos ? el('span', { class: 'pill pill-lime' }, iconLabel('camera', tr('studioPhotos', 'Photos', 'Fotos'), { size: 14 })) : null,
              el('span', { class: 'pill pill-ghost' }, iconLabel(tm.icon, lang() === 'es' ? tm.es : tm.en, { size: 14 })),
              p.mix_builtin === false ? el('span', { class: 'pill pill-ghost', text: tr('studioCustomOnly', 'Pure Custom', 'Solo Custom') }) : null,
              gid === 'quip_clash' ? el('span', { class: 'pill pill-peri' }, p.quip_finale_mode === 'last_lash' ? iconLabel('medal_gold', 'Last Lash', { size: 14 }) : '3× Thriplash') : null,
              gid === 'maraton' ? el('span', { class: 'pill pill-amber', text: `${asNum(p.maraton_goal, 42)} km` }) : null
            ),
            el('div', { class: 'studio-pack-actions' },
              el('button', { type: 'button', class: 'btn btn-primary btn-chip btn-comic-square', text: tr('studioEquip', 'Equip', 'Equipar'), onClick: () => equipPack(p, false) }),
              el('button', {
                type: 'button',
                class: 'btn btn-secondary btn-chip btn-comic-square',
                onClick: async () => {
                  const full = asArr(p.items).length ? p : (await fetchFullPack(p)) || p;
                  draft = normalizeDraftFromPack(full);
                  activeTab = 'edit';
                  renderDialogBody();
                }
              }, iconLabel('edit', tr('studioEdit', 'Edit', 'Editar'), { size: 14 })),
              el('button', {
                type: 'button',
                class: 'btn btn-ghost btn-chip btn-comic-square',
                onClick: async () => {
                  const full = asArr(p.items).length ? p : (await fetchFullPack(p)) || p;
                  triggerJsonDownload(full);
                }
              }, iconLabel('upload', tr('studioExport', 'Export JSON', 'Exportar'), { size: 14 })),
              el('button', {
                type: 'button',
                class: `btn ${isDelArmed ? 'btn-coral' : 'btn-ghost'} btn-chip btn-comic-square`,
                onClick: () => {
                  if (isDelArmed) deletePack(p);
                  else { pendingDeleteId = asStr(p.id); renderDialogBody(); }
                }
              }, iconLabel('trash', isDelArmed ? tr('studioConfirmDel', 'Confirm?', '¿Seguro?') : tr('studioDelete', 'Delete', 'Eliminar'), { size: 14 }))
            )
          );
        })
      )
      : el('div', { class: 'studio-empty card center-stage' },
        el('div', { class: 'big-emoji big-icon' }, iconSvg('sparkle', { size: 42 })),
        el('p', { class: 'subtitle', text: loadingPacks
          ? tr('studioLoading', 'Loading episodes…', 'Cargando episodios…')
          : tr('studioNoPacks', 'No custom episodes yet — create your first one!', 'Aún no hay episodios propios — ¡crea el primero!') }),
        el('button', {
          type: 'button',
          class: 'btn btn-primary btn-chip btn-comic-square',
          onClick: () => {
            draft = normalizeDraftFromPack({ game_id: filterGame !== 'all' ? filterGame : 'quip_clash', items: [emptyItem(filterGame !== 'all' ? filterGame : 'quip_clash')] });
            activeTab = 'edit';
            renderDialogBody();
          }
        }, iconLabel('plus', tr('studioCreateFirst', 'Create Episode', 'Crear Episodio'), { size: 15 }))
      );

    return el('div', { class: 'studio-panel' }, toolbar, listWrap);
  }

  function buildEditView() {
    const labels = getFieldLabels(draft.game_id, lang());
    const gameSel = el('select', {
      id: 'studio-game-sel',
      onChange: (e) => {
        draft.game_id = e.target.value;
        renderDialogBody();
      }
    },
      ...GAME_ORDER.map((gid) => el('option', {
        value: gid,
        selected: draft.game_id === gid,
        text: gameTitle(gid)
      }))
    );

    const tEnIn = el('input', {
      type: 'text',
      id: 'studio-title-en',
      maxlength: 64,
      value: draft.title_en,
      placeholder: tr('studioTitleEnPh', 'Friday Family Chaos', 'Caos Familiar del Viernes'),
      onInput: (e) => { draft.title_en = e.target.value; updateValidationUi(); }
    });
    const tEsIn = el('input', {
      type: 'text',
      id: 'studio-title-es',
      maxlength: 64,
      value: draft.title_es,
      placeholder: tr('studioTitleEsPh', 'Título en español…', 'Caos Familiar del Viernes'),
      onInput: (e) => { draft.title_es = e.target.value; updateValidationUi(); }
    });
    const authorIn = el('input', {
      type: 'text',
      id: 'studio-author',
      maxlength: 32,
      value: draft.author,
      placeholder: tr('studioAuthorPh', 'Your name', 'Tu nombre'),
      onInput: (e) => { draft.author = e.target.value; }
    });

    const timerSel = el('select', {
      id: 'studio-timer-mode',
      onChange: (e) => { draft.timer_mode = e.target.value; }
    },
      ...TIMER_MODES.map((m) => el('option', {
        value: m,
        selected: draft.timer_mode === m,
        text: lang() === 'es' ? TIMER_META[m].es : TIMER_META[m].en
      }))
    );

    const mixCb = el('input', {
      type: 'checkbox',
      id: 'studio-mix-builtin',
      checked: draft.mix_builtin,
      onChange: (e) => { draft.mix_builtin = e.target.checked; }
    });

    const finaleSel = draft.game_id === 'quip_clash'
      ? el('div', { class: 'field' },
        el('label', { for: 'studio-quip-finale', text: tr('studioFinaleMode', 'Quip Finale Mode', 'Modo Final Quip') }),
        el('select', {
          id: 'studio-quip-finale',
          onChange: (e) => { draft.quip_finale_mode = e.target.value; }
        },
          el('option', { value: 'thriplash', selected: draft.quip_finale_mode !== 'last_lash', text: '3× Thriplash' }),
          el('option', { value: 'last_lash', selected: draft.quip_finale_mode === 'last_lash', text: 'Last Lash (Gold/Silver/Bronze)' })
        )
      )
      : null;

    const maratonGoalIn = draft.game_id === 'maraton'
      ? el('div', { class: 'field' },
        el('label', { for: 'studio-maraton-goal', text: tr('studioMaratonGoal', 'Race Goal (10–100 km)', 'Meta de Carrera (10–100 km)') }),
        el('input', {
          type: 'number',
          id: 'studio-maraton-goal',
          min: 10,
          max: 100,
          value: String(draft.maraton_goal),
          onInput: (e) => { draft.maraton_goal = Math.max(10, Math.min(100, asNum(e.target.value, 42))); }
        })
      )
      : null;

    const itemsWrap = el('div', { class: 'studio-items-list' },
      draft.items.map((item, idx) => {
        const photoStatus = el('span', { class: 'small-note studio-photo-status', text: item.image ? tr('studioPhotoReady', 'Photo attached!', '¡Foto lista!') : '' });
        const previewWrap = el('div', { class: 'studio-photo-wrap' });
        renderPhotoPreview(item, previewWrap, photoStatus);

        const photoInput = el('input', {
          type: 'file',
          accept: 'image/*',
          class: 'visually-hidden',
          onChange: (e) => {
            const f = e.target.files && e.target.files[0];
            if (f) uploadPhotoForItem(item, f, photoStatus, previewWrap);
            e.target.value = '';
          }
        });

        let tagControl = null;
        if (draft.game_id === 'maraton') {
          tagControl = el('select', {
            'aria-label': labels.tag,
            onChange: (e) => { item.tag = e.target.value; }
          },
            ...MARATON_CATS.map((c) => el('option', {
              value: c.id,
              selected: item.tag === c.id,
              text: lang() === 'es' ? c.es : c.en
            }))
          );
        } else if (ROUND_TYPE_OPTIONS[draft.game_id]) {
          tagControl = el('select', {
            'aria-label': labels.tag,
            onChange: (e) => { item.tag = e.target.value; }
          },
            ...ROUND_TYPE_OPTIONS[draft.game_id].map((opt) => el('option', {
              value: opt.value,
              selected: item.tag === opt.value,
              text: lang() === 'es' ? opt.es : opt.en
            }))
          );
        } else {
          tagControl = el('input', {
            type: 'text',
            maxlength: 60,
            value: item.tag,
            placeholder: labels.tag,
            onInput: (e) => { item.tag = e.target.value; }
          });
        }

        return el('div', { class: 'studio-item-row' },
          el('div', { class: 'studio-item-head' },
            el('span', { class: 'pill pill-amber', text: `#${idx + 1}` }),
            el('div', { class: 'studio-item-tools' },
              el('label', { class: 'btn btn-secondary btn-chip btn-comic-square studio-file-btn' },
                iconLabel('camera', tr('studioUploadPhoto', 'Upload Photo', 'Subir Foto'), { size: 15 }),
                photoInput
              ),
              draft.items.length > 1 ? el('button', {
                type: 'button',
                class: 'btn btn-ghost btn-chip btn-comic-square',
                'aria-label': tr('studioRemoveItem', 'Remove item', 'Quitar ítem'),
                onClick: () => {
                  draft.items.splice(idx, 1);
                  renderDialogBody();
                }
              }, iconSvg('trash', { size: 16 })) : null
            )
          ),
          photoStatus,
          previewWrap,
          el('div', { class: 'studio-item-grid' },
            el('label', { class: 'studio-mini-field' }, el('span', { text: labels.en }),
              el('input', { type: 'text', maxlength: 240, value: item.en, onInput: (e) => { item.en = e.target.value; updateValidationUi(); } })
            ),
            el('label', { class: 'studio-mini-field' }, el('span', { text: labels.es }),
              el('input', { type: 'text', maxlength: 240, value: item.es, onInput: (e) => { item.es = e.target.value; updateValidationUi(); } })
            ),
            el('label', { class: 'studio-mini-field' }, el('span', { text: labels.subEn }),
              el('input', { type: 'text', maxlength: 240, value: item.sub_en, onInput: (e) => { item.sub_en = e.target.value; } })
            ),
            el('label', { class: 'studio-mini-field' }, el('span', { text: labels.subEs }),
              el('input', { type: 'text', maxlength: 240, value: item.sub_es, onInput: (e) => { item.sub_es = e.target.value; } })
            ),
            el('label', { class: 'studio-mini-field' }, el('span', { text: labels.extraEn }),
              el('input', { type: 'text', maxlength: 300, value: item.extra_en, onInput: (e) => { item.extra_en = e.target.value; } })
            ),
            el('label', { class: 'studio-mini-field' }, el('span', { text: labels.extraEs }),
              el('input', { type: 'text', maxlength: 300, value: item.extra_es, onInput: (e) => { item.extra_es = e.target.value; } })
            ),
            el('label', { class: 'studio-mini-field' }, el('span', { text: labels.tag }), tagControl)
          )
        );
      })
    );

    validationBanner = el('div', { class: 'studio-validation', role: 'status', 'aria-live': 'polite' });
    saveBtn = el('button', {
      type: 'button',
      class: 'btn btn-secondary btn-comic-square',
      onClick: (e) => savePack(false, e.currentTarget)
    }, iconLabel('save', tr('studioSave', 'Save Episode', 'Guardar Episodio'), { size: 16 }));
    saveEquipBtn = el('button', {
      type: 'button',
      class: 'btn btn-primary btn-comic-square',
      onClick: (e) => savePack(true, e.currentTarget)
    }, iconLabel('next', tr('studioSaveEquip', 'Save & Equip', 'Guardar y Equipar'), { size: 16 }));

    const view = el('div', { class: 'studio-panel studio-editor' },
      el('div', { class: 'studio-meta-grid' },
        el('div', { class: 'field' }, el('label', { for: 'studio-game-sel', text: tr('studioGameLabel', 'Game', 'Juego') }), gameSel),
        el('div', { class: 'field' }, el('label', { for: 'studio-title-en', text: tr('studioTitleEn', 'Title (EN)', 'Título (EN)') }), tEnIn),
        el('div', { class: 'field' }, el('label', { for: 'studio-title-es', text: tr('studioTitleEs', 'Title (ES)', 'Título (ES)') }), tEsIn),
        el('div', { class: 'field' }, el('label', { for: 'studio-author', text: tr('studioAuthor', 'Author', 'Autor') }), authorIn)
      ),
      el('fieldset', { class: 'studio-rules-box' },
        el('legend', { text: tr('studioHouseRules', 'House Rules', 'Reglas de Casa') }),
        el('div', { class: 'studio-rules-grid' },
          el('div', { class: 'field' }, el('label', { for: 'studio-timer-mode', text: tr('studioTimerPace', 'Timer Pace', 'Ritmo del Reloj') }), timerSel),
          el('label', { class: 'studio-check-label' }, mixCb, el('span', { text: tr('studioMixBuiltin', 'Mix with built-in prompts', 'Mezclar con prompts oficiales') })),
          finaleSel,
          maratonGoalIn
        ),
        el('div', { class: 'studio-scaling-block', role: 'group', 'aria-label': tr('scalingTitle', 'Group Scaling Rule', 'Regla de Grupo') },
          el('div', { class: 'studio-scaling-head' },
            el('span', { class: 'studio-scaling-title', text: tr('scalingTitle', 'Group Scaling Rule', 'Regla de Grupo') }),
            el('span', {
              class: 'small-note',
              text: tr(
                SCALING_META[liveScalingMode].descKey,
                SCALING_META[liveScalingMode].descEn,
                SCALING_META[liveScalingMode].descEs
              )
            })
          ),
          el('div', { class: 'studio-scaling-modes btn-row' },
            ...SCALING_MODES.map((mode) => {
              const meta = SCALING_META[mode];
              const active = liveScalingMode === mode;
              return el('button', {
                type: 'button',
                class: `btn btn-chip btn-comic-square studio-scaling-btn ${active ? 'btn-primary is-active' : 'btn-ghost'}`,
                'aria-pressed': active ? 'true' : 'false',
                dataset: { scalingMode: mode },
                onClick: () => {
                  setScalingConfig(mode, liveTeamCount);
                  renderDialogBody();
                }
              }, iconLabel(meta.icon, tr(meta.labelKey, meta.en, meta.es), { size: 15 }));
            })
          ),
          liveScalingMode === 'teams'
            ? el('div', { class: 'studio-team-count-row btn-row', role: 'group', 'aria-label': tr('scalingTeamCount', 'Team Count', 'Número de Equipos') },
              el('span', { class: 'small-note studio-team-count-label', text: tr('scalingTeamCount', 'Team Count', 'Número de Equipos') }),
              ...TEAM_COUNTS.map((cnt) => {
                const active = liveTeamCount === cnt;
                return el('button', {
                  type: 'button',
                  class: `btn btn-chip btn-comic-square studio-team-count-btn ${active ? 'btn-secondary is-active' : 'btn-ghost'}`,
                  'aria-pressed': active ? 'true' : 'false',
                  dataset: { teamCount: String(cnt) },
                  text: tr('scalingNTeams', '{n} Teams', '{n} Equipos', { n: cnt }),
                  onClick: () => {
                    setScalingConfig('teams', cnt);
                    renderDialogBody();
                  }
                });
              })
            )
            : null
        )
      ),
      el('div', { class: 'studio-items-header' },
        el('h2', { class: 'section-title', text: `${tr('studioItemsTitle', 'Prompts / Items', 'Ítems / Preguntas')} (${draft.items.length}/120)` }),
        el('div', { class: 'btn-row' },
          el('button', {
            type: 'button',
            class: 'btn btn-secondary btn-chip btn-comic-square',
            disabled: draft.items.length >= 120,
            onClick: () => {
              draft.items.push(emptyItem(draft.game_id));
              renderDialogBody();
            }
          }, iconLabel('plus', tr('studioAddItem', 'Add Item', 'Agregar Ítem'), { size: 15 })),
          el('button', {
            type: 'button',
            class: 'btn btn-ghost btn-chip btn-comic-square',
            text: tr('studioNewBlank', 'New Blank', 'Nuevo'),
            onClick: () => {
              draft = normalizeDraftFromPack({ game_id: draft.game_id, items: [emptyItem(draft.game_id)] });
              renderDialogBody();
            }
          })
        )
      ),
      itemsWrap,
      statusMsg ? el('p', { class: statusKind === 'error' ? 'field-error' : 'small-note', text: statusMsg }) : null,
      validationBanner,
      el('div', { class: 'studio-footer-actions' }, saveBtn, saveEquipBtn)
    );

    updateValidationUi();
    return view;
  }

  function renderDialogBody() {
    if (!bodyHost) return;
    if (tabBrowseBtn) {
      tabBrowseBtn.classList.toggle('is-active', activeTab === 'browse');
      tabBrowseBtn.setAttribute('aria-selected', activeTab === 'browse' ? 'true' : 'false');
      setButtonIconLabel(tabBrowseBtn, 'book', tr('studioTabBrowse', 'Browse Episodes', 'Explorar Episodios'), { size: 16 });
    }
    if (tabEditBtn) {
      tabEditBtn.classList.toggle('is-active', activeTab === 'edit');
      tabEditBtn.setAttribute('aria-selected', activeTab === 'edit' ? 'true' : 'false');
      setButtonIconLabel(
        tabEditBtn,
        draft.id ? 'edit' : 'plus',
        draft.id ? tr('studioTabEdit', 'Edit Episode', 'Editar Episodio') : tr('studioTabCreate', 'Create Episode', 'Crear Episodio'),
        { size: 16 }
      );
    }
    const titleNode = document.getElementById('custom-studio-title');
    if (titleNode) replaceChildrenSafe(titleNode, iconLabel('sparkle', tr('studioTitle', 'Custom Episode Studio', 'Estudio de Episodios'), { size: 20 }));
    replaceChildrenSafe(bodyHost, activeTab === 'edit' ? buildEditView() : buildBrowseView());
  }

  function ensureDialog() {
    if (dialogEl && dialogEl.isConnected) return dialogEl;
    tabBrowseBtn = el('button', {
      type: 'button',
      role: 'tab',
      class: 'studio-tab-btn is-active',
      'aria-selected': 'true',
      onClick: () => { activeTab = 'browse'; statusMsg = ''; renderDialogBody(); }
    });
    tabEditBtn = el('button', {
      type: 'button',
      role: 'tab',
      class: 'studio-tab-btn',
      'aria-selected': 'false',
      onClick: () => { activeTab = 'edit'; statusMsg = ''; renderDialogBody(); }
    });
    const closeBtn = el('button', {
      type: 'button',
      class: 'btn btn-ghost btn-chip btn-comic-square studio-close-btn',
      'aria-label': tr('drmCloseZoom', 'Close', 'Cerrar'),
      onClick: close
    }, iconSvg('close', { size: 18 }));
    bodyHost = el('div', { class: 'studio-body' });

    const dlg = el('dialog', {
      id: 'custom-studio-dialog',
      class: 'studio-dialog',
      closedby: 'any',
      'aria-labelledby': 'custom-studio-title'
    },
      el('header', { class: 'studio-header' },
        el('h1', { id: 'custom-studio-title', class: 'studio-title' }, iconLabel('sparkle', tr('studioTitle', 'Custom Episode Studio', 'Estudio de Episodios'), { size: 20 })),
        closeBtn
      ),
      el('div', { class: 'studio-tabs', role: 'tablist' }, tabBrowseBtn, tabEditBtn),
      bodyHost
    );

    dlg.addEventListener('close', () => {
      dlg.returnValue = '';
      pendingDeleteId = '';
    });

    // Light-dismiss fallback for browsers without <dialog closedby="any">
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dlg.addEventListener('pointerdown', (e) => { pressedOutside = outside(e); });
      dlg.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e)) dlg.close(); });
    }

    document.body.appendChild(dlg);
    dialogEl = dlg;
    return dlg;
  }

  async function open(defaultGameId = '') {
    const dlg = ensureDialog();
    const gid = GAME_META[defaultGameId] ? defaultGameId : 'quip_clash';
    filterGame = defaultGameId && GAME_META[defaultGameId] ? gid : 'all';
    if (!draft.id && defaultGameId && GAME_META[defaultGameId]) {
      draft.game_id = gid;
    }
    statusMsg = '';
    activeTab = 'browse';
    renderDialogBody();
    if (typeof dlg.showModal === 'function') {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute('open', '');
    }
    await refreshPacks();
  }

  function close() {
    if (dialogEl && dialogEl.open && typeof dialogEl.close === 'function') {
      dialogEl.close();
    } else if (dialogEl) {
      dialogEl.removeAttribute('open');
    }
  }

  function buildLobbyControls(st, selGid, isVip, isTv) {
    const cfg = (st && st.room_config) || {};
    const curPackId = asStr(cfg.custom_pack_id);
    const curTimer = TIMER_MODES.includes(cfg.timer_mode) ? cfg.timer_mode : 'normal';
    const curFinale = cfg.quip_finale_mode === 'last_lash' ? 'last_lash' : 'thriplash';
    const curScaling = normalizeScalingMode(cfg.group_scaling);
    const curTeams = normalizeTeamCount(cfg.team_count, recommendedTeamCountFor(asArr(st && st.players).length, cfg));
    liveScalingMode = curScaling;
    liveTeamCount = curTeams;
    const tmMeta = TIMER_META[curTimer];
    const scMeta = SCALING_META[curScaling];
    const matchingPacks = packs.filter((p) => p.game_id === selGid);
    const canEdit = Boolean(isVip || isTv);

    const epControl = canEdit
      ? el('select', {
        class: 'mode-chip mode-select',
        'aria-label': tr('studioEpisodeLabel', 'Episode pack', 'Episodio'),
        onChange: (e) => sendAction('set_room_config', { custom_pack_id: e.target.value })
      },
        el('option', { value: '', selected: !curPackId, text: tr('studioOfficialShort', 'Official', 'Oficial') }),
        ...matchingPacks.map((p) => el('option', {
          value: asStr(p.id),
          selected: curPackId === asStr(p.id),
          text: lang() === 'es' ? asStr(p.title_es || p.title_en) : asStr(p.title_en || p.title_es)
        })),
        curPackId && !matchingPacks.some((p) => asStr(p.id) === curPackId)
          ? el('option', { value: curPackId, selected: true, text: tr('studioCustomActive', 'Custom Pack', 'Pack Custom') })
          : null
      )
      : (curPackId ? el('span', { class: 'mode-chip is-static' }, iconLabel('sparkle', tr('studioCustomActive', 'Custom', 'Custom'), { size: 14 })) : null);

    const nextTimer = () => {
      const idx = TIMER_MODES.indexOf(curTimer);
      return TIMER_MODES[(idx + 1) % TIMER_MODES.length];
    };

    const timerChip = canEdit
      ? el('button', {
        type: 'button',
        class: `mode-chip mode-chip-timer is-${curTimer}`,
        'aria-label': tr('studioTimerPace', 'Timer Pace', 'Ritmo del Reloj'),
        onClick: () => sendAction('set_room_config', { timer_mode: nextTimer() })
      }, iconLabel(tmMeta.icon, lang() === 'es' ? tmMeta.es : tmMeta.en, { size: 14 }))
      : el('span', { class: `mode-chip is-static is-${curTimer}` }, iconLabel(tmMeta.icon, lang() === 'es' ? tmMeta.es : tmMeta.en, { size: 14 }));

    const finaleChip = selGid === 'quip_clash'
      ? (canEdit
        ? el('button', {
          type: 'button',
          class: `mode-chip mode-chip-finale ${curFinale === 'last_lash' ? 'is-lastlash' : ''}`,
          onClick: () => sendAction('set_room_config', {
            quip_finale_mode: curFinale === 'last_lash' ? 'thriplash' : 'last_lash'
          })
        }, curFinale === 'last_lash' ? iconLabel('medal_gold', 'Last Lash', { size: 14 }) : '3× Thriplash')
        : el('span', { class: 'mode-chip is-static' }, curFinale === 'last_lash' ? iconLabel('medal_gold', 'Last Lash', { size: 14 }) : '3× Thriplash'))
      : null;

    const studioBtn = canEdit
      ? el('button', {
        type: 'button',
        class: 'mode-chip mode-chip-studio',
        onClick: () => open(selGid)
      }, iconLabel('sparkle', tr('studioShort', 'Studio', 'Estudio'), { size: 14 }))
      : null;

    const scalingControls = canEdit
      ? el('div', {
        class: 'lobby-scaling-controls',
        role: 'group',
        'aria-label': tr('scalingTitle', 'Group Scaling Rule', 'Regla de Grupo')
      },
        el('div', { class: 'lobby-scaling-modes' },
          ...SCALING_MODES.map((mode) => {
            const meta = SCALING_META[mode];
            const active = curScaling === mode;
            return el('button', {
              type: 'button',
              class: `mode-chip mode-chip-scaling is-${mode} ${active ? 'is-active' : ''}`,
              'aria-pressed': active ? 'true' : 'false',
              dataset: { scalingMode: mode },
              onClick: () => setScalingConfig(mode, curTeams)
            }, iconLabel(meta.icon, tr(meta.labelKey, meta.en, meta.es), { size: 14 }));
          })
        ),
        curScaling === 'teams'
          ? el('div', {
            class: 'lobby-team-counts',
            role: 'group',
            'aria-label': tr('scalingTeamCount', 'Team Count', 'Número de Equipos')
          },
            ...TEAM_COUNTS.map((cnt) => {
              const active = curTeams === cnt;
              return el('button', {
                type: 'button',
                class: `mode-chip mode-chip-team-count ${active ? 'is-active' : ''}`,
                'aria-pressed': active ? 'true' : 'false',
                dataset: { teamCount: String(cnt) },
                text: tr('scalingNTeams', '{n} Teams', '{n} Equipos', { n: cnt }),
                onClick: () => setScalingConfig('teams', cnt)
              });
            })
          )
          : null
      )
      : el('span', { class: `mode-chip is-static mode-chip-scaling is-${curScaling}` },
        iconLabel(
          scMeta.icon,
          curScaling === 'teams'
            ? `${tr(scMeta.labelKey, scMeta.en, scMeta.es)} · ${tr('scalingNTeams', '{n} Teams', '{n} Equipos', { n: curTeams })}`
            : tr(scMeta.labelKey, scMeta.en, scMeta.es),
          { size: 14 }
        )
      );

    return el('div', { class: `lobby-mode-bar ${isTv ? 'is-tv' : 'is-phone'}` },
      epControl,
      timerChip,
      finaleChip,
      studioBtn,
      scalingControls
    );
  }

  return {
    open,
    close,
    refreshPacks,
    buildLobbyControls,
    getPacks: () => packs
  };
}
