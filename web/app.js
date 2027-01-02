/* Party Pack Bend — Slim Modular Orchestrator (TV Stage & Phone Controller) */
import BendUI from './ui_bend.mjs';
import {
  asStr,
  asNum,
  asArr,
  stableHash,
  appendChildSafe,
  el,
  svgEl,
  clearEl,
  replaceChildrenSafe,
  bindImeEnter
} from './js/dom.js';
import {
  GAME_ORDER,
  GAME_META,
  GAME_STYLE_MAP,
  PACK_TAGS,
  MARATON_CATS,
  I18N,
  createTranslator
} from './js/i18n.js';
import { buildQrSvg } from './js/qr.js';
import {
  buildPackCrestSvg,
  buildGameLogoSvg,
  buildComicBurstSvg,
  buildVsBoltSvg,
  gameIconSvg,
  buildMotifSvg,
  buildDreamMoonSvg,
  buildDreamSparkSvg,
  buildDreamCrownMiniSvg,
  buildDreamCrownSvg,
  buildZoomIconSvg
} from './js/svg_art.js';
import { createAudioEngine } from './js/audio_engine.js';
import {
  MAX_DRAWING_BYTES,
  DRAW_LOGICAL_SIZE,
  INK_COLORS,
  parseDrawingJson,
  paintDrawing,
  renderDrawingCanvas,
  createDrawingWidget
} from './js/canvas_studio.js';
import { createCustomStudio, renderLargeGroupBanner } from './js/custom_studio.js';
import { renderClassicGame } from './js/renderers_classic.js';
import { renderOriginalGame } from './js/renderers_original.js';
import { iconSvg, iconLabel, setButtonIconLabel, buildAvatarFallbackSvg } from './js/icons.js';
import { updateClueSpiralWheel } from './js/clue_wheel.js';
import { playStageTransition, cancelActiveTransition } from './js/transitions.js';
import { updateRomanColumnWidget } from './js/roman_column.js';
import { renderTutorialStage, updateTutorialBeat } from './js/tutorial_stage.js';
import { showMaratonAdvanceOverlay, openMaratonMapManual } from './js/maraton_map.js';
import { scheduleBendOverlapGuard } from './js/bend_overlap_guard.js';
import { playTvComicIntro, cancelTvComicIntro } from './js/tv_intro.js';
import {
  buildRevealChompWidget,
  ensureRevealChompStyles,
  triggerRevealChompSfx
} from './js/reveal_chomp.js';

void appendChildSafe;
void MARATON_CATS;
void I18N;
void buildComicBurstSvg;
void buildVsBoltSvg;
void buildDreamMoonSvg;
void buildDreamSparkSvg;
void buildDreamCrownSvg;
void MAX_DRAWING_BYTES;
void DRAW_LOGICAL_SIZE;
void INK_COLORS;
void parseDrawingJson;
void paintDrawing;
void renderDrawingCanvas;
void createDrawingWidget;

(() => {
  'use strict';

  const ROLE = document.body.dataset.role === 'tv' ? 'tv' : 'player';
  const SESSION_KEY = 'partyPackBend.session';
  const LAST_NAME_KEY = 'partyPackBend.lastName';
  const TV_ROOM_KEY = 'partyPackBend.tvRoom';
  const SERVER_URL_KEY = 'partyPackBend.serverUrl';
  const HUB_VIEW_KEY = 'partyPackBend.hubViewMode';
  const IS_TAURI = Boolean(
    window.__TAURI_INTERNALS__ ||
    window.__TAURI__ ||
    window.location.protocol === 'tauri:' ||
    window.location.protocol === 'file:' ||
    window.location.hostname === 'tauri.localhost'
  );
  const DEFAULT_TUNNEL_URL = 'https://pablo-party.nimblr.me';
  const POLL_MS = 550;
  const POLL_MS_ACTIVE = 550;
  const POLL_MS_LOBBY = 700;
  const POLL_MS_PAUSED = 1100;
  let tvStage3D = null;
  let resizeRaf = 0;
  const paletteVarsCache = new Map();
  const layoutVarsCache = new Map();

  function loadHubViewMode() {
    try {
      const saved = sessionStorage.getItem(HUB_VIEW_KEY);
      if (saved === 'shelf' || saved === 'wii') return saved;
    } catch {}
    return 'shelf';
  }

  function saveHubViewMode(mode) {
    const clean = mode === 'wii' ? 'wii' : 'shelf';
    try { sessionStorage.setItem(HUB_VIEW_KEY, clean); } catch {}
    return clean;
  }

  const TEAM_META = [
    { idx: 0, icon: 'team_axolotl', key: 'teamLabel0', color: '#ff5c9e', ink: '#141118', fallbackEn: 'Axolotls', fallbackEs: 'Ajolotes' },
    { idx: 1, icon: 'team_capybara', key: 'teamLabel1', color: '#f5b041', ink: '#141118', fallbackEn: 'Capybaras', fallbackEs: 'Capibaras' },
    { idx: 2, icon: 'team_jaguar', key: 'teamLabel2', color: '#2dd4bf', ink: '#0d1a1a', fallbackEn: 'Jaguars', fallbackEs: 'Jaguares' },
    { idx: 3, icon: 'team_quetzal', key: 'teamLabel3', color: '#a3e635', ink: '#121a09', fallbackEn: 'Quetzals', fallbackEs: 'Quetzales' },
    { idx: 4, icon: 'team_toucan', key: 'teamLabel4', color: '#fb923c', ink: '#18110c', fallbackEn: 'Toucans', fallbackEs: 'Tucanes' },
    { idx: 5, icon: 'team_ocelot', key: 'teamLabel5', color: '#a78bfa', ink: '#131020', fallbackEn: 'Ocelots', fallbackEs: 'Ocelotes' }
  ];

  /* ------------------------------------------------------------------ */
  /* 1. Application State                                               */
  /* ------------------------------------------------------------------ */
  const app = {
    lang: 'en',
    room: '',
    session: null,
    state: null,
    version: 0,
    lastScreenKey: '',
    lastPhaseEventKey: '',
    lastStingerKey: '',
    lastSceneryKey: '',
    lastCastKey: '',
    lastRosterSig: '',
    lastPauseSig: '',
    lastStage3dKey: '',
    lastMaratonMapKey: '',
    lastLobbyCtrlSynced: { view: '', drawer: '', preview_game: '' },
    hubViewMode: loadHubViewMode(),
    wiiModalGame: '',
    roomDrawerOpen: null,
    suppressModalRemoteClose: false,
    prevTvGame: '',
    prevTvPhase: '',
    transitionActive: false,
    transitionResetTimer: null,
    stingerTimer: null,
    tvBootPlayed: false,
    lastChannelGid: '',
    channelOsdTimer: null,
    lastCounts: { players: 0, submitted: 0, cheers: 0, groans: 0, selfish: 0 },
    lastUrgentSec: -1,
    wasTimerUrgent: false,
    prevTimerSecs: -1,
    lastTimerPhaseToken: '',
    firedTimerAlerts: Object.create(null),
    assetsReady: false,
    lastVoiceGameIntro: '',
    maratonRulesToken: '',
    pollTimer: null,
    toastTimer: null,
    drafts: Object.create(null),
    drawingDrafts: Object.create(null),
    cbDraft: '',
    choreSeqProgress: Object.create(null),
    likedIds: Object.create(null),
    busy: false,
    joinError: '',
    rawStateJson: '',
    serverBase: '',
    pollInFlight: false,
    pollUrgent: false,
    pollEpoch: 0,
    pollAbortCtrl: null,
    pollFailCount: 0,
    zeroTimerStaleCount: 0,
    autoRejoinAttempted: '',
    ddLastVotes: { c: 0, r: 0 },
    lastEmoteSeq: -1,
    lastEmoteSentAt: 0,
    audioEnabled: true
  };

  let openLeaveDialog = () => {};

  const { t, gameTitle, minPlayersForGame, genreTag, gameHook } = createTranslator(() => app.lang);

  function tf(key, fallbackEn, fallbackEs, vars) {
    const res = t(key, vars);
    if (res && res !== key) return res;
    let out = app.lang === 'es' ? (fallbackEs || fallbackEn) : fallbackEn;
    if (vars) {
      for (const [k, val] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(val));
    }
    return out;
  }

  function hasPartyAssets() {
    return Boolean(app.assetsReady && window.PartyAssets);
  }

  const AudioEngine = createAudioEngine({
    role: ROLE,
    getBendUI: () => BendUI,
    getPartyAssets: () => (hasPartyAssets() ? window.PartyAssets : null),
    getLang: () => app.lang
  });

  function sanitizeServerBase(raw) {
    const s = String(raw || '').trim().replace(/\/+$/, '');
    if (!s) return '';
    try {
      const u = new URL(s);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      return `${u.protocol}//${u.host}`;
    } catch {
      return '';
    }
  }

  function loadServerBase() {
    const params = new URLSearchParams(window.location.search);
    const paramServer = sanitizeServerBase(params.get('server'));
    if (paramServer) {
      saveServerBase(paramServer);
      return paramServer;
    }
    try {
      const saved = sanitizeServerBase(localStorage.getItem(SERVER_URL_KEY));
      if (saved) return saved;
    } catch {}
    return IS_TAURI ? DEFAULT_TUNNEL_URL : '';
  }

  function saveServerBase(base) {
    const clean = sanitizeServerBase(base);
    app.serverBase = clean;
    try {
      if (clean) localStorage.setItem(SERVER_URL_KEY, clean);
      else localStorage.removeItem(SERVER_URL_KEY);
    } catch {}
    return clean;
  }

  function apiUrl(path) {
    return app.serverBase ? `${app.serverBase}${path}` : path;
  }

  function assetUrl(path) {
    const raw = asStr(path).trim();
    if (!raw) return '';
    if (/^(https?:|data:|blob:|tauri:|file:)/i.test(raw)) return raw;
    const norm = raw.startsWith('/') ? raw : `/${raw}`;
    if (!app.serverBase && (window.location.protocol === 'file:' || IS_TAURI)) {
      return `.${norm}`;
    }
    return apiUrl(norm);
  }

  function getGameCardArtUrl(id) {
    const partyUrl = hasPartyAssets() ? asStr(window.PartyAssets.gameCard(id)) : '';
    if (partyUrl) return partyUrl;
    if (id === 'dream_deck') return assetUrl('/dream_cards/lobby_card.svg');
    if (id === 'maraton') return assetUrl('/maraton_art/lobby_card.svg');
    return '';
  }

  /* ------------------------------------------------------------------ */
  /* 2. Asset Helpers (Avatars, Slides, Flea Items, Housemates, Chores) */
  /* ------------------------------------------------------------------ */
  const AVATAR_NAMES = [
    'fox', 'frog', 'octopus', 'bee', 'unicorn', 'dino', 'crab', 'owl',
    'penguin', 'cat', 'dog', 'lion', 'panda', 'koala', 'tiger', 'monkey',
    'whale', 'shark', 'butterfly', 'snail', 'turtle', 'flamingo', 'parrot', 'peacock',
    'hedgehog', 'raccoon', 'sloth', 'alpaca', 'squid', 'lizard', 'dragon', 'otter'
  ];

  const PICKER_COLORS = [
    '#ff5e7e', '#22d3a6', '#a855f7', '#facc15', '#fb923c', '#38bdf8',
    '#f472b6', '#4ade80', '#ef4444', '#14b8a6', '#8b5cf6', '#eab308'
  ];

  const EMOTE_META = [
    { kind: 'honk', icon: 'megaphone', labelKey: 'emoteHonk', sfx: 'player_join', sfxOpts: { slot: 5 }, color: '#facc15' },
    { kind: 'popcorn', icon: 'popcorn', labelKey: 'emotePopcorn', sfx: 'vote_pop', sfxOpts: {}, color: '#fb923c' },
    { kind: 'applause', icon: 'cheer', labelKey: 'emoteApplause', sfx: 'cheer', sfxOpts: {}, color: '#4ade80' },
    { kind: 'confetti', icon: 'sparkle', labelKey: 'emoteConfetti', sfx: 'clue_chime', sfxOpts: {}, color: '#f472b6' }
  ];

  function playerAssetIndex(playerOrId, mod) {
    if (!mod || mod <= 0) return 0;
    if (playerOrId && typeof playerOrId === 'object') {
      const avSlug = asStr(playerOrId.avatar).trim().toLowerCase();
      if (avSlug) {
        const avIdx = AVATAR_NAMES.indexOf(avSlug);
        if (avIdx >= 0) return avIdx % mod;
      }
    }
    const rawId = typeof playerOrId === 'string'
      ? playerOrId
      : asStr(playerOrId && (playerOrId.id || playerOrId.player_id || playerOrId.name || playerOrId.player_name));
    const m = /^p(\d+)$/i.exec(rawId.trim());
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > 0) return (n - 1) % mod;
    }
    return stableHash(rawId || 'player') % mod;
  }

  function spawnTvLobbyEmotes(st) {
    if (ROLE !== 'tv' || !st) return;
    const seq = asNum(st.emote_seq, 0);
    if (app.lastEmoteSeq < 0) {
      app.lastEmoteSeq = seq;
      return;
    }
    if (seq <= app.lastEmoteSeq) return;
    const prevSeq = app.lastEmoteSeq;
    app.lastEmoteSeq = seq;
    const fresh = asArr(st.emotes)
      .filter((e) => e && asNum(e.seq, 0) > prevSeq)
      .sort((a, b) => asNum(a.seq, 0) - asNum(b.seq, 0))
      .slice(-4);
    if (!fresh.length) return;
    let layer = document.getElementById('tv-emote-layer');
    if (!layer) {
      layer = el('div', { id: 'tv-emote-layer', class: 'tv-emote-layer', 'aria-hidden': 'true' });
      document.body.appendChild(layer);
    }
    fresh.forEach((em, idx) => {
      const meta = EMOTE_META.find((m) => m.kind === asStr(em.kind)) || EMOTE_META[0];
      const pid = asStr(em.player_id);
      const anchor = pid ? document.querySelector(`[data-player-id="${pid.replace(/[^a-zA-Z0-9_-]/g, '')}"]`) : null;
      let leftPx = window.innerWidth * (0.24 + ((idx * 19 + asNum(em.seq, 0) * 13) % 52) / 100);
      let topPx = window.innerHeight * 0.72;
      if (anchor && typeof anchor.getBoundingClientRect === 'function') {
        const rect = anchor.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          leftPx = Math.max(96, Math.min(window.innerWidth - 96, rect.left + rect.width / 2));
          topPx = Math.max(120, Math.min(window.innerHeight - 90, rect.top));
        }
      }
      const badgeColor = asStr(em.color) || meta.color;
      const node = el('div', {
        class: 'tv-emote-burst',
        style: {
          left: `${Math.round(leftPx)}px`,
          top: `${Math.round(topPx)}px`,
          '--emote-color': badgeColor
        }
      },
        el('span', { class: 'tv-emote-icon' }, iconSvg(meta.icon, { size: 19 })),
        el('span', { class: 'tv-emote-name', text: asStr(em.name || '').slice(0, 14) })
      );
      while (layer.children.length >= 8) {
        layer.firstElementChild.remove();
      }
      layer.appendChild(node);
      window.setTimeout(() => { try { node.remove(); } catch {} }, 2400);
    });
    const newest = fresh[fresh.length - 1];
    const newestMeta = EMOTE_META.find((m) => m.kind === asStr(newest.kind));
    if (newestMeta && typeof AudioEngine !== 'undefined' && typeof AudioEngine.playSfx === 'function') {
      try { AudioEngine.playSfx(newestMeta.sfx, newestMeta.sfxOpts || {}); } catch {}
    }
  }

  function buildEmoteBar(isGameOver = false) {
    return el('div', { class: 'phone-emote-bar', role: 'group', 'aria-label': t('crowdReactions') },
      el('span', { class: 'phone-emote-hint', text: isGameOver ? t('podiumCelebrateHint') : t('crowdReactions') }),
      el('div', { class: 'phone-emote-row' },
        EMOTE_META.map((meta) => el('button', {
          type: 'button',
          class: 'phone-emote-btn',
          style: { '--emote-color': meta.color },
          dataset: { emoteKind: meta.kind },
          'aria-label': t(meta.labelKey),
          onClick: (e) => {
            const now = Date.now();
            if (now - (app.lastEmoteSentAt || 0) < 400) return;
            app.lastEmoteSentAt = now;
            const btn = e.currentTarget;
            btn.classList.remove('is-popping');
            void btn.offsetWidth;
            btn.classList.add('is-popping');
            window.setTimeout(() => { btn.classList.remove('is-popping'); }, 240);
            sendAction('lobby_emote', { kind: meta.kind }, { silent: true });
          }
        },
          iconSvg(meta.icon, { size: 22 }),
          el('span', { text: t(meta.labelKey) })
        ))
      )
    );
  }

  function avatarDisplayLabel(idx, fallbackSlug = '') {
    const assetAvs = hasPartyAssets() ? asArr(window.PartyAssets.avatars()) : [];
    const item = assetAvs[idx % Math.max(1, assetAvs.length)];
    if (item) {
      const nm = app.lang === 'es' ? asStr(item.name_es || item.name_en) : asStr(item.name_en || item.name_es);
      if (nm) return nm;
    }
    return fallbackSlug || AVATAR_NAMES[idx] || '';
  }

  function buildLookPicker(me) {
    const curAvSlug = asStr(me && me.avatar).trim().toLowerCase();
    const curColor = asStr(me && me.color).trim().toLowerCase();
    const curAvIdx = Math.max(0, AVATAR_NAMES.indexOf(curAvSlug));
    const assetAvs = hasPartyAssets() ? asArr(window.PartyAssets.avatars()) : [];
    const avButtons = [];
    for (let i = 0; i < 12; i += 1) {
      const slug = AVATAR_NAMES[i];
      const lbl = avatarDisplayLabel(i, slug);
      const imgUrl = assetAvs[i] && assetAvs[i].url ? assetAvs[i].url : '';
      const dot = imgUrl
        ? el('span', { class: 'avatar-dot has-avatar-img', style: { backgroundColor: asStr(me && me.color, PICKER_COLORS[i]) }, 'aria-hidden': 'true' },
          el('img', { class: 'avatar-img', src: imgUrl, alt: '', decoding: 'async' })
        )
        : el('span', { class: 'avatar-dot', style: { backgroundColor: asStr(me && me.color, PICKER_COLORS[i]) }, 'aria-hidden': 'true' },
          buildAvatarFallbackSvg(slug, asStr(me && me.color, PICKER_COLORS[i]))
        );
      avButtons.push(el('button', {
        type: 'button',
        class: `phone-look-av-btn ${curAvIdx === i ? 'is-selected' : ''}`.trim(),
        dataset: { avatarIdx: String(i), avatarSlug: slug },
        'aria-label': `${t('pickAvatar')} ${lbl}`,
        'aria-pressed': curAvIdx === i ? 'true' : 'false',
        onClick: () => sendAction('set_avatar', { avatar: i }, { silent: true, onSuccess: () => schedulePoll(25) })
      }, dot));
    }
    const colorButtons = PICKER_COLORS.map((hex, i) => {
      const isSel = curColor === hex.toLowerCase();
      return el('button', {
        type: 'button',
        class: `phone-look-color-btn ${isSel ? 'is-selected' : ''}`.trim(),
        style: { '--swatch-color': hex },
        dataset: { colorIdx: String(i) },
        'aria-label': `${t('pickColor')} ${i + 1}`,
        'aria-pressed': isSel ? 'true' : 'false',
        onClick: () => sendAction('set_avatar', { color: i }, { silent: true, onSuccess: () => schedulePoll(25) })
      });
    });
    return el('details', { id: 'phone-look-picker', class: 'vip-disclosure phone-look-picker' },
      el('summary', { class: 'vip-disclosure-summary' },
        el('span', { class: 'vip-disclosure-title phone-look-preview' },
          el('span', { class: 'phone-look-preview-slot' }, me ? buildAvatarDot(me) : iconSvg('palette', { size: 16 })),
          el('span', { text: t('customizeLook') })
        ),
        el('span', { class: 'vip-disclosure-meta phone-look-meta', text: avatarDisplayLabel(curAvIdx, curAvSlug) })
      ),
      el('div', { class: 'phone-look-body' },
        el('span', { class: 'phone-look-label', text: t('pickAvatar') }),
        el('div', { class: 'phone-look-avatars' }, avButtons),
        el('span', { class: 'phone-look-label', text: t('pickColor') }),
        el('div', { class: 'phone-look-colors' }, colorButtons)
      )
    );
  }

  function patchLookPicker(me) {
    const picker = document.getElementById('phone-look-picker');
    if (!picker || !me) return;
    const curAvSlug = asStr(me.avatar).trim().toLowerCase();
    const curColor = asStr(me.color).trim().toLowerCase();
    const curAvIdx = Math.max(0, AVATAR_NAMES.indexOf(curAvSlug));
    const slot = picker.querySelector('.phone-look-preview-slot');
    if (slot) replaceChildrenSafe(slot, buildAvatarDot(me));
    const meta = picker.querySelector('.phone-look-meta');
    if (meta) meta.textContent = avatarDisplayLabel(curAvIdx, curAvSlug);
    picker.querySelectorAll('.phone-look-av-btn').forEach((btn) => {
      const idx = Number(btn.dataset.avatarIdx);
      const isSel = idx === curAvIdx;
      btn.classList.toggle('is-selected', isSel);
      btn.setAttribute('aria-pressed', isSel ? 'true' : 'false');
      const dot = btn.querySelector('.avatar-dot');
      if (dot && me.color) dot.style.backgroundColor = asStr(me.color);
    });
    picker.querySelectorAll('.phone-look-color-btn').forEach((btn) => {
      const idx = Number(btn.dataset.colorIdx);
      const hex = PICKER_COLORS[idx] || '';
      const isSel = Boolean(hex) && curColor === hex.toLowerCase();
      btn.classList.toggle('is-selected', isSel);
      btn.setAttribute('aria-pressed', isSel ? 'true' : 'false');
    });
  }

  function buildPodiumAwards(st, standings, ignoWon) {
    if (!standings || !standings.length) return null;
    const gid = asStr(st && st.game_id);
    const awards = [];
    const first = standings[0];
    const second = standings[1] || null;
    const gameAwardKey = `awardGame_${gid}`;
    if (!ignoWon && first) {
      awards.push({
        icon: 'crown',
        accent: '#facc15',
        title: t(gameAwardKey) !== gameAwardKey ? t(gameAwardKey) : t('awardRunaway'),
        winner: asStr(first.name)
      });
      if (gid === 'maraton') {
        awards.push({
          icon: 'trophy',
          accent: '#4ade80',
          title: t('awardIgnoranciaBeat'),
          winner: asStr(first.name)
        });
      }
    }
    if (second) {
      const gap = Math.abs(asNum(first.score) - asNum(second.score));
      const closeThresh = gid === 'maraton' ? 2 : 300;
      const blowThresh = gid === 'maraton' ? 8 : 1200;
      if (ignoWon) {
        awards.push({
          icon: 'heart',
          accent: '#fb7185',
          title: t('awardSoClose'),
          winner: asStr(first.name)
        });
      } else if (gap <= closeThresh) {
        awards.push({
          icon: 'bolt',
          accent: '#38bdf8',
          title: t('awardPhotoFinish'),
          winner: `${asStr(first.name)} / ${asStr(second.name)}`
        });
      } else if (gap >= blowThresh && awards.length < 2) {
        awards.push({
          icon: 'star',
          accent: '#fb923c',
          title: t('awardRunaway'),
          winner: asStr(first.name)
        });
      } else if (awards.length < 2) {
        awards.push({
          icon: 'heart',
          accent: '#fb7185',
          title: t('awardSoClose'),
          winner: asStr(second.name)
        });
      }
    }
    if (standings.length >= 3 && awards.length < 3) {
      const pickIdx = 1 + ((standings.length - 1 + asNum(st && st.round, 0)) % (standings.length - 1));
      const wild = standings[pickIdx] || standings[2];
      if (wild) {
        awards.push({
          icon: 'sparkle',
          accent: '#c084fc',
          title: t('awardWildcard'),
          winner: asStr(wild.name)
        });
      }
    }
    const capped = awards.slice(0, 3);
    if (!capped.length) return null;
    return el('div', { class: 'podium-awards-strip', role: 'list', 'aria-label': t('podiumAwardsTitle') },
      capped.map((aw) => el('div', { class: 'podium-award-card', role: 'listitem', style: { '--award-accent': aw.accent } },
        el('span', { class: 'podium-award-icon', 'aria-hidden': 'true' }, iconSvg(aw.icon, { size: 17 })),
        el('div', { class: 'podium-award-copy' },
          el('span', { class: 'podium-award-title', text: aw.title }),
          el('span', { class: 'podium-award-winner', text: aw.winner })
        )
      ))
    );
  }

  function getPlayerAvatarUrl(player) {
    if (!hasPartyAssets() || !player) return '';
    const list = window.PartyAssets.avatars();
    if (!list || !list.length) return '';
    const idx = playerAssetIndex(player, list.length);
    return list[idx] && list[idx].url ? list[idx].url : '';
  }

  function buildAvatarDot(player, extraClass = '', inlineStyle = null) {
    const cls = ['avatar-dot'];
    if (extraClass) cls.push(extraClass);
    const style = Object.assign({ backgroundColor: asStr(player && player.color, '#f04e23') }, inlineStyle || {});
    const url = getPlayerAvatarUrl(player);
    if (url) {
      cls.push('has-avatar-img');
      return el('span', { class: cls.join(' '), style, 'aria-hidden': 'true' },
        el('img', { class: 'avatar-img', src: url, alt: '', decoding: 'async' })
      );
    }
    return el('span', { class: cls.join(' '), style, 'aria-hidden': 'true' },
      buildAvatarFallbackSvg(player && player.avatar, player && player.color)
    );
  }

  function resolveSlideVisualIdx(v) {
    const cs = (v && v.current_slide) || {};
    if (cs.visual_idx !== undefined && cs.visual_idx !== null && Number.isFinite(Number(cs.visual_idx))) {
      return Math.max(0, Number(cs.visual_idx) | 0);
    }
    const choices = asArr(v && v.visual_choices);
    if (cs.emoji !== undefined) {
      const found = choices.find((vc) => asStr(vc.emoji) === asStr(cs.emoji));
      if (found && found.idx !== undefined) return Math.max(0, Number(found.idx) | 0);
      const foundPos = choices.findIndex((vc) => asStr(vc.emoji) === asStr(cs.emoji));
      if (foundPos >= 0) return foundPos;
    }
    return 0;
  }

  const shuffledSlideCache = new Map();
  const shuffledFleaCache = new Map();

  function seededShuffleArray(arr, seedKey) {
    const out = arr.slice();
    let s = (stableHash(seedKey) ^ 0x9e3779b9) >>> 0;
    for (let i = out.length - 1; i > 0; i--) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      const j = s % (i + 1);
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function getShuffledSlideDeck(cards) {
    const key = `${asStr(app.room, 'ROOM')}|${cards.length}`;
    let deck = shuffledSlideCache.get(key);
    if (!deck) {
      if (shuffledSlideCache.size > 16) shuffledSlideCache.clear();
      deck = seededShuffleArray(cards, `ss|${key}`);
      shuffledSlideCache.set(key, deck);
    }
    return deck;
  }

  function getShuffledFleaDeck(items) {
    const key = `${asStr(app.room, 'ROOM')}|${items.length}`;
    let deck = shuffledFleaCache.get(key);
    if (!deck) {
      if (shuffledFleaCache.size > 16) shuffledFleaCache.clear();
      deck = seededShuffleArray(items, `fm|${key}`);
      shuffledFleaCache.set(key, deck);
    }
    return deck;
  }

  function getSlideCardForChoice(st, v, choiceIdx) {
    if (!hasPartyAssets()) return null;
    const cards = window.PartyAssets.slideCards();
    if (!cards || !cards.length) return null;
    const deck = getShuffledSlideDeck(cards);
    const n = deck.length;
    const round = Math.max(1, asNum(st && st.round, 1));
    const slideNum = Math.max(1, asNum(v && v.slide_num, 1));
    const pos = ((round - 1) * 12 + (slideNum - 1) * 4 + Math.max(0, choiceIdx | 0)) % n;
    return deck[pos] || null;
  }

  const preloadedSlideUrls = new Set();

  function preloadSlideChoices(st, v) {
    const choices = asArr(v && v.visual_choices);
    const indices = choices.length
      ? choices.map((vc, idxPos) => (vc && vc.idx !== undefined ? asNum(vc.idx, idxPos) : idxPos))
      : [0, 1, 2, 3];
    for (const choiceIdx of indices) {
      const card = getSlideCardForChoice(st, v, choiceIdx);
      if (card && card.url && !preloadedSlideUrls.has(card.url)) {
        preloadedSlideUrls.add(card.url);
        const img = new Image();
        img.src = card.url;
      }
    }
  }

  function buildFleaItemArt(item, sizeClass = '', slotIdx = null) {
    const fallbackBox = () => el('div', { class: 'market-emoji', 'aria-hidden': 'true' },
      iconSvg('box', { size: 42, className: 'big-svg-icon' })
    );
    if (!hasPartyAssets()) return fallbackBox();
    const items = window.PartyAssets.fleaItems();
    if (!items || !items.length) return fallbackBox();
    const deck = getShuffledFleaDeck(items);
    const idx = (slotIdx !== null && Number.isFinite(Number(slotIdx)))
      ? (Math.max(0, Number(slotIdx) | 0) % deck.length)
      : (stableHash(asStr((item && (item.id || item.desc || item.name || item.emoji)) || 'item')) % deck.length);
    const chosen = deck[idx];
    if (!chosen || !chosen.url) return fallbackBox();
    const alt = app.lang === 'es' ? asStr(chosen.hint_es) : asStr(chosen.hint_en);
    return el('div', { class: `market-art-frame ${sizeClass}`.trim() },
      el('img', { class: 'market-art-img', src: chosen.url, alt, decoding: 'async' }),
      el('span', { class: 'market-art-badge', 'aria-hidden': 'true' }, iconSvg('curio', { size: 15 }))
    );
  }

  function getHousemateMeta(playerOrId) {
    if (!hasPartyAssets() || !playerOrId) return null;
    const list = window.PartyAssets.housemates();
    if (!list || !list.length) return null;
    return list[playerAssetIndex(playerOrId, list.length)] || null;
  }

  function buildHousematePortrait(playerOrId, sizeClass = '') {
    const hm = getHousemateMeta(playerOrId);
    if (!hm || !hm.url) return null;
    const alt = app.lang === 'es' ? asStr(hm.role_es) : asStr(hm.role_en);
    return el('img', { class: `housemate-art-img ${sizeClass}`.trim(), src: hm.url, alt, decoding: 'async' });
  }

  function buildChoreArt(seedKey, extraClass = '') {
    if (!hasPartyAssets()) return null;
    const list = window.PartyAssets.chores();
    if (!list || !list.length) return null;
    const chosen = list[stableHash(asStr(seedKey, '1')) % list.length];
    if (!chosen || !chosen.url) return null;
    const alt = app.lang === 'es' ? asStr(chosen.title_es) : asStr(chosen.title_en);
    return el('div', { class: `chore-art-wrap ${extraClass}`.trim() },
      el('img', { class: 'chore-art-img', src: chosen.url, alt, decoding: 'async' })
    );
  }

  function buildSplashBanner(splashId) {
    if (ROLE !== 'tv' || !hasPartyAssets() || !splashId) return null;
    const sp = window.PartyAssets.splash(splashId);
    if (!sp || !sp.url) return null;
    const title = app.lang === 'es' ? asStr(sp.title_es) : asStr(sp.title_en);
    return el('div', { class: 'splash-banner as-stamp' },
      el('span', { class: 'splash-medallion', 'aria-hidden': 'true' },
        el('img', { class: 'splash-banner-img', src: sp.url, alt: '', decoding: 'async' })
      ),
      title ? el('span', { class: 'splash-banner-title', text: title }) : null
    );
  }

  function updateTvBackdrop(st) {
    if (ROLE !== 'tv') return;
    const img = document.getElementById('tv-stage-backdrop');
    if (!img) return;
    const isLobby = !st || st.phase === 'lobby' || st.game_id === 'lobby';
    const gid = asStr(st && st.game_id);
    let nextUrl = '';
    if (isLobby) {
      nextUrl = hasPartyAssets() ? asStr(window.PartyAssets.lobbyBanner()) : '';
    } else if (hasPartyAssets()) {
      const candidate = asStr(window.PartyAssets.stageBg(gid));
      const lobbyFallback = asStr(window.PartyAssets.lobbyBanner());
      if (candidate && ((gid !== 'dream_deck' && gid !== 'maraton') || candidate !== lobbyFallback)) {
        nextUrl = candidate;
      }
    }
    if (!nextUrl && gid === 'dream_deck') nextUrl = assetUrl('/dream_cards/stage_bg.svg');
    if (!nextUrl && gid === 'maraton') nextUrl = assetUrl('/maraton_art/stage_bg.svg');
    if (nextUrl) {
      if (img.getAttribute('src') !== nextUrl) img.setAttribute('src', nextUrl);
      img.hidden = false;
    } else {
      img.hidden = true;
    }
  }

  /* ------------------------------------------------------------------ */
  /* 3. Voice Narration with AudioEngine Ducking                        */
  /* ------------------------------------------------------------------ */
  const VOICE = {
    enabled: false,
    lastSpoken: '',
    lastClipKey: '',
    duckTimer: null,
    clearDuck() {
      clearTimeout(this.duckTimer);
      this.duckTimer = null;
      AudioEngine.setVoiceDucking(false);
    },
    beginDuck(safetyMs = 12000) {
      clearTimeout(this.duckTimer);
      AudioEngine.setVoiceDucking(true);
      this.duckTimer = setTimeout(() => AudioEngine.setVoiceDucking(false), safetyMs);
    },
    playClip(voiceKey, dedupToken, fallbackText = '', lang = app.lang) {
      if (ROLE !== 'tv' || !this.enabled || AudioEngine.isMuted()) return false;
      const token = dedupToken || `${lang}|${voiceKey}`;
      if (token && token === this.lastClipKey) return false;
      if (voiceKey && hasPartyAssets()) {
        try {
          const audio = window.PartyAssets.playVoice(voiceKey, lang === 'es' ? 'es' : 'en');
          if (audio) {
            this.lastClipKey = token;
            this.lastSpoken = '';
            if ('speechSynthesis' in window) {
              try { window.speechSynthesis.cancel(); } catch {}
            }
            this.beginDuck(14000);
            if (typeof audio.addEventListener === 'function') {
              const done = () => this.clearDuck();
              audio.addEventListener('ended', done, { once: true });
              audio.addEventListener('error', done, { once: true });
            }
            return true;
          }
        } catch {}
      }
      if (fallbackText) {
        this.lastClipKey = token;
        this.speak(fallbackText, lang);
        return true;
      }
      return false;
    },
    speak(text, lang) {
      if (!this.enabled || AudioEngine.isMuted() || !text || !('speechSynthesis' in window)) return;
      const clean = String(text).trim();
      if (!clean || clean === this.lastSpoken) return;
      this.lastSpoken = clean;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(clean);
        u.lang = lang === 'es' ? 'es-MX' : 'en-US';
        u.rate = 1.03;
        u.pitch = 1.05;
        this.beginDuck(16000);
        u.onend = () => this.clearDuck();
        u.onerror = () => this.clearDuck();
        window.speechSynthesis.speak(u);
      } catch {
        this.clearDuck();
      }
    },
    stop() {
      this.lastSpoken = '';
      this.lastClipKey = '';
      this.clearDuck();
      if (ROLE === 'tv' && hasPartyAssets()) {
        try {
          window.PartyAssets.setMuted(true);
          if (!AudioEngine.isMuted()) window.PartyAssets.setMuted(false);
        } catch {}
      }
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch {}
      }
    }
  };

  const unlockAudioGesture = () => { AudioEngine.unlock(); };
  document.addEventListener('pointerdown', unlockAudioGesture, { once: false, passive: true });
  document.addEventListener('keydown', unlockAudioGesture, { once: false, passive: true });

  /* ------------------------------------------------------------------ */
  /* 4. Dream Deck Lightbox & Asset Helpers                             */
  /* ------------------------------------------------------------------ */
  function dreamLocalFallbackPath(path) {
    const raw = asStr(path).trim();
    if (!raw || raw.startsWith('/custom_media/') || /^(https?:|data:|blob:|tauri:|file:)/i.test(raw)) return '';
    return `.${raw.startsWith('/') ? raw : `/${raw}`}`;
  }

  function buildDreamCardImg(rawPath, alt = '', cls = 'dream-card-img') {
    const src = assetUrl(rawPath);
    const localSrc = dreamLocalFallbackPath(rawPath);
    const img = el('img', { class: cls, src, alt, decoding: 'sync', draggable: 'false' });
    if (localSrc && IS_TAURI && src !== localSrc) {
      img.addEventListener('error', () => {
        if (!img.dataset.fellBackLocal) {
          img.dataset.fellBackLocal = '1';
          img.setAttribute('src', localSrc);
        }
      }, { once: true });
    }
    return img;
  }

  let dreamLightboxEl = null;

  function ensureDreamLightbox() {
    if (dreamLightboxEl && dreamLightboxEl.isConnected) return dreamLightboxEl;
    const dlg = el('dialog', {
      id: 'dream-card-lightbox',
      class: 'dream-lightbox',
      closedby: 'any',
      'aria-label': t('drmZoomCard')
    });
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      dlg.addEventListener('pointerdown', (e) => { pressedOutside = isOutside(e); });
      dlg.addEventListener('pointerup', (e) => { if (pressedOutside && isOutside(e)) dlg.close(); });
    }
    document.body.appendChild(dlg);
    dreamLightboxEl = dlg;
    return dlg;
  }

  function openDreamLightbox({ image, num, whisper, ownerLabel, isStoryteller, isPhantom, voteSummary }) {
    const dlg = ensureDreamLightbox();
    dlg.setAttribute('aria-label', num ? t('drmCardNum', { n: num }) : t('drmZoomCard'));
    const badges = [];
    if (num) badges.push(el('span', { class: 'pill pill-amber', text: `#${num}` }));
    if (isStoryteller) badges.push(el('span', { class: 'pill pill-amber' }, buildDreamCrownMiniSvg(), ` ${t('drmStoryteller')}`));
    if (isPhantom) badges.push(el('span', { class: 'pill pill-ghost' }, iconLabel('ghost', t('drmPhantom'), { size: 14 })));
    if (ownerLabel && !isPhantom) badges.push(el('span', { class: 'pill pill-teal', text: ownerLabel }));
    if (voteSummary) badges.push(el('span', { class: 'pill pill-ghost', text: voteSummary }));

    const header = el('form', { method: 'dialog', class: 'dream-lightbox-head' },
      el('div', { class: 'badge-row' }, badges),
      el('button', { type: 'submit', class: 'btn btn-secondary btn-chip dream-lightbox-close', autofocus: true }, iconLabel('close', t('drmCloseZoom'), { size: 15 }))
    );
    const frameCls = ['dream-lightbox-frame'];
    if (isStoryteller) frameCls.push('is-storyteller-win');
    if (isPhantom) frameCls.push('is-phantom');
    const body = el('div', { class: frameCls.join(' ') },
      buildDreamCardImg(image, whisper || (num ? t('drmCardNum', { n: num }) : ''), 'dream-lightbox-img')
    );
    const footer = whisper ? el('p', { class: 'dream-lightbox-whisper', text: `“${whisper}”` }) : null;
    replaceChildrenSafe(dlg, header, body, footer);
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); }
    else dlg.setAttribute('open', '');
  }

  function buildDreamZoomBtn(cardInfo) {
    return el('button', {
      type: 'button',
      class: 'dream-zoom-btn',
      'aria-label': t('drmZoomCard'),
      title: t('drmZoomCard'),
      onClick: (e) => { e.preventDefault(); e.stopPropagation(); openDreamLightbox(cardInfo); }
    }, buildZoomIconSvg());
  }

  /* ------------------------------------------------------------------ */
  /* 5. Core Actions, Session, Polling & Custom Studio                  */
  /* ------------------------------------------------------------------ */
  function showToast(msg, kind = 'info') {
    const box = document.getElementById('toast-container');
    if (!box || !msg) return;
    clearEl(box);
    box.appendChild(el('div', { class: `toast ${kind === 'error' ? 'is-error' : kind === 'ok' ? 'is-ok' : ''}`, text: msg }));
    const live = document.getElementById(kind === 'error' ? 'live-alert' : 'live-status');
    if (live) live.textContent = msg;
    clearTimeout(app.toastTimer);
    app.toastTimer = setTimeout(() => { clearEl(box); }, 3400);
  }

  function saveSession(sess) {
    app.session = sess;
    try {
      if (sess) sessionStorage.setItem(SESSION_KEY, JSON.stringify(sess));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch {}
  }

  function loadSession() {
    try {
      const obj = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      if (obj && obj.room && obj.player_id && obj.token) return obj;
    } catch {}
    return null;
  }

  function saveLastName(nm) {
    try {
      const clean = String(nm || '').trim();
      if (clean) localStorage.setItem(LAST_NAME_KEY, clean);
    } catch {}
  }

  function loadLastName() {
    try {
      return String(localStorage.getItem(LAST_NAME_KEY) || '').trim();
    } catch { return ''; }
  }

  function saveTvRoom(code) {
    try {
      if (code) sessionStorage.setItem(TV_ROOM_KEY, JSON.stringify({ room: code }));
      else sessionStorage.removeItem(TV_ROOM_KEY);
    } catch {}
  }

  function loadTvRoom() {
    try {
      const obj = JSON.parse(sessionStorage.getItem(TV_ROOM_KEY) || 'null');
      return obj && typeof obj.room === 'string' ? obj.room.toUpperCase() : '';
    } catch { return ''; }
  }

  function getMe(st) {
    if (!st || !app.session) return null;
    return asArr(st.players).find((p) => p.id === app.session.player_id) || null;
  }

  function getVip(st) {
    if (!st) return null;
    return asArr(st.players).find((p) => p.is_vip) || asArr(st.players)[0] || null;
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = 5000, externalCtrl = null) {
    const ctrl = externalCtrl || new AbortController();
    const timer = setTimeout(() => {
      try { ctrl.abort(); } catch {}
    }, timeoutMs);
    try {
      return await fetch(url, { ...options, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async function postJson(url, body, timeoutMs = 8000) {
    const resp = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }, timeoutMs);
    let data = {};
    try { data = await resp.json(); } catch {}
    return { status: resp.status, ok: resp.ok && data.ok !== false, data };
  }

  function syncConnectionStatus(reconnecting) {
    if (typeof document === 'undefined' || !document.body) return;
    let pill = document.getElementById('conn-status-pill');
    if (!reconnecting) {
      if (pill) pill.hidden = true;
      return;
    }
    if (!pill) {
      pill = el('div', {
        id: 'conn-status-pill',
        class: 'conn-status-pill',
        role: 'status',
        'aria-live': 'polite'
      },
        el('span', { class: 'conn-status-dot', 'aria-hidden': 'true' }),
        el('span', { class: 'conn-status-label', text: t('reconnecting') })
      );
      document.body.appendChild(pill);
    } else {
      const lbl = pill.querySelector('.conn-status-label');
      if (lbl) lbl.textContent = t('reconnecting');
      pill.hidden = false;
    }
  }

  async function sendAction(kind, payload = {}, opts = {}) {
    if (!app.room) return null;
    const isTv = ROLE === 'tv';
    const body = {
      room: app.room,
      player_id: isTv ? 'tv' : (app.session ? app.session.player_id : ''),
      token: isTv ? '' : (app.session ? app.session.token : ''),
      kind,
      payload
    };
    const canRetry = !opts.noRetry && kind !== 'leave_room';
    if (opts.btn) opts.btn.disabled = true;
    try {
      let res = null;
      let lastErr = null;
      const maxAttempts = canRetry ? 2 : 1;
      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        try {
          res = await postJson(apiUrl('/api/action'), body, opts.timeoutMs || 8000);
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
          if (attempt + 1 < maxAttempts) {
            await new Promise((r) => setTimeout(r, 350));
          }
        }
      }
      if (lastErr !== null || !res) {
        throw lastErr || new Error('network_error');
      }
      syncConnectionStatus(false);
      if (!opts.silent) AudioEngine.playAction(kind, res.ok);
      if (!res.ok) {
        if (
          ROLE === 'player' &&
          !opts._rejoined &&
          kind !== 'leave_room' &&
          (res.status === 403 || (res.data && res.data.error === 'unauthorized')) &&
          app.session &&
          app.session.token
        ) {
          try {
            const rej = await postJson(apiUrl('/api/room/join'), {
              room: app.room,
              name: app.session.name || loadLastName() || 'Player',
              token: app.session.token
            }, 5000);
            if (rej && rej.ok && rej.data && rej.data.player_id && rej.data.token) {
              const nextSess = {
                room: asStr(rej.data.room_code, app.room).toUpperCase(),
                player_id: asStr(rej.data.player_id),
                token: asStr(rej.data.token),
                name: asStr(rej.data.name, app.session.name)
              };
              saveSession(nextSess);
              app.session = nextSess;
              return sendAction(kind, payload, { ...opts, _rejoined: true });
            }
          } catch {}
        }
        const msg = res.data.message || res.data.error || 'Action failed';
        if (!opts.silent) {
          if (opts.onError) opts.onError(res.data, msg);
          else showToast(msg, 'error');
        }
        if (res.data.error === 'TRUTH_REJECTED') {
          if (typeof AudioEngine !== 'undefined' && typeof AudioEngine.playSfx === 'function') {
            AudioEngine.playSfx('clue_chime');
          }
          if (opts.shakeTarget) {
            opts.shakeTarget.classList.remove('is-shaking');
            void opts.shakeTarget.offsetWidth;
            opts.shakeTarget.classList.add('is-shaking');
          }
        } else if (!opts.silent && kind !== 'leave_room') {
          app.version = 0;
          schedulePoll(30);
        }
        return res;
      }
      if (!opts.silent && opts.successToast) showToast(opts.successToast, 'ok');
      if (ROLE === 'player' && opts.onSuccess) opts.onSuccess(res.data);
      if (!opts.silent && kind !== 'leave_room') schedulePoll(40);
      return res;
    } catch {
      if (!opts.silent) {
        AudioEngine.playAction(kind, false);
        showToast(t('connectionLost'), 'error');
      }
      if (kind !== 'leave_room') {
        app.version = 0;
        schedulePoll(80);
      }
      return null;
    } finally {
      if (opts.btn && !opts.keepDisabled) opts.btn.disabled = false;
    }
  }

  const CustomStudio = createCustomStudio({
    apiUrl,
    assetUrl,
    getBendUI: () => BendUI,
    getRoom: () => app.room,
    getRole: () => ROLE,
    getLang: () => app.lang,
    t,
    gameTitle,
    sendAction,
    showToast,
    playSfx: (name) => AudioEngine.playSfx(name)
  });

  function buildMiniBendState(st) {
    if (!st || typeof st !== 'object') return '{}';
    const v = st.view && typeof st.view === 'object' ? st.view : {};
    const cfg = st.room_config && typeof st.room_config === 'object' ? st.room_config : {};
    const miniPlayers = asArr(st.players).slice(0, 32).map((p) => ({
      id: asStr(p && p.id),
      name: asStr(p && p.name),
      submitted: Boolean(p && p.submitted)
    }));
    const miniView = {
      prompt: asStr(v.prompt),
      title: asStr(v.title),
      clue: asStr(v.clue),
      secret_word: asStr(v.secret_word),
      winner_name: asStr(v.winner_name),
      outcome: asStr(v.outcome),
      cursor: v.cursor !== undefined ? v.cursor : '',
      slot: v.slot !== undefined ? v.slot : '',
      role: v.role !== undefined ? v.role : '',
      stage: v.stage !== undefined ? v.stage : '',
      slide_num: v.slide_num !== undefined ? v.slide_num : '',
      swapped: v.swapped !== undefined ? Boolean(v.swapped) : false,
      haggled: v.haggled !== undefined ? Boolean(v.haggled) : false,
      is_presenter: v.is_presenter !== undefined ? Boolean(v.is_presenter) : false,
      is_assistant: v.is_assistant !== undefined ? Boolean(v.is_assistant) : false,
      is_storyteller: v.is_storyteller !== undefined ? Boolean(v.is_storyteller) : false,
      turn: asNum(v.turn, 0),
      options_shown: Boolean(v.options_shown),
      elim_idx: asNum(v.elim_idx, -1),
      can_steal: Boolean(v.can_steal),
      goal: asNum(v.goal, 42),
      finale_mode: asStr(v.finale_mode),
      is_active: Boolean(v.is_active)
    };
    if (v.my_task && v.my_task.id !== undefined) {
      miniView.my_task = { id: v.my_task.id };
    }
    const mini = {
      game_id: asStr(st.game_id, 'lobby'),
      phase: asStr(st.phase, 'lobby'),
      round: asNum(st.round, 0),
      lang: asStr(st.lang, 'en'),
      timer_ms: asNum(st.timer_ms, 0),
      timer_total_ms: asNum(st.timer_total_ms, 0),
      paused: Boolean(st.paused),
      selected_game: asStr(st.selected_game),
      room_config: {
        custom_pack_id: asStr(cfg.custom_pack_id),
        timer_mode: asStr(cfg.timer_mode),
        quip_finale_mode: asStr(cfg.quip_finale_mode)
      },
      players: miniPlayers,
      view: miniView
    };
    try { return JSON.stringify(mini); } catch { return '{}'; }
  }

  function applyBendWorldPalette(gid) {
    if (!BendUI || typeof BendUI.world_palette_css_vars !== 'function') return;
    try {
      const worldKey = (!gid || gid === 'lobby') ? 'hub' : String(gid);
      let vars = paletteVarsCache.get(worldKey);
      if (!vars) {
        vars = JSON.parse(BendUI.world_palette_css_vars(worldKey));
        paletteVarsCache.set(worldKey, vars);
      }
      const root = document.documentElement.style;
      for (const [k, v] of Object.entries(vars)) root.setProperty(k, String(v));
    } catch {}
  }

  function applyBendTvGrid(gridEl, itemCount) {
    if (ROLE !== 'tv' || !gridEl || !BendUI || typeof BendUI.tv_grid_layout !== 'function') return;
    try {
      const count = Math.max(1, Math.min(12, Number(itemCount) || gridEl.children.length || 1));
      const spec = JSON.parse(BendUI.tv_grid_layout(window.innerWidth, window.innerHeight, count));
      if (spec && spec.cols) {
        gridEl.style.setProperty('--bend-grid-cols', String(spec.cols));
        gridEl.style.setProperty('--bend-grid-rows', String(spec.rows));
        gridEl.style.setProperty('--bend-grid-cell-h', `${spec.cell_h}px`);
        gridEl.style.setProperty('--bend-grid-gap', `${spec.gap}px`);
        gridEl.style.setProperty('--bend-grid-font-px', `${spec.font_px}px`);
      }
    } catch {}
  }

  function syncActiveTvGrids() {
    if (ROLE !== 'tv') return;
    const bfGrid = document.querySelector('#stage-main .bf-tiles-grid');
    if (bfGrid) applyBendTvGrid(bfGrid, bfGrid.querySelectorAll('.bf-tile').length);
    const fmGrid = document.querySelector('#stage-main .fm-auction .market-grid');
    if (fmGrid) applyBendTvGrid(fmGrid, fmGrid.querySelectorAll('.fm-lot-card').length);
    const qcRow = document.querySelector('#stage-main .qc-duel-row');
    if (qcRow) applyBendTvGrid(qcRow, qcRow.querySelectorAll('.qc-placard').length);
    const hcRow = document.querySelector('#stage-main .hc-cam .options-grid');
    if (hcRow) applyBendTvGrid(hcRow, hcRow.querySelectorAll('.hc-confessional').length);
    const dreamRow = document.querySelector('#stage-main .dream-table-grid');
    if (dreamRow) applyBendTvGrid(dreamRow, dreamRow.querySelectorAll('.dream-table-slot').length);
  }

  function applyBendLayout() {
    try {
      const isTv = ROLE === 'tv';
      const w = window.innerWidth;
      const h = window.innerHeight;
      const cacheKey = `${isTv ? 'tv' : 'p'}|${w}x${h}`;
      let vars = layoutVarsCache.get(cacheKey);
      if (!vars) {
        vars = JSON.parse(BendUI.layout_css_vars(isTv, w, h));
        layoutVarsCache.set(cacheKey, vars);
      }
      const root = document.documentElement.style;
      for (const [k, v] of Object.entries(vars)) root.setProperty(k, String(v));
    } catch {}
    applyBendWorldPalette(document.body.dataset.game || 'hub');
    syncActiveTvGrids();
    scheduleBendOverlapGuard(() => BendUI, { role: ROLE });
    if (tvStage3D) {
      try { tvStage3D.resize(window.innerWidth, window.innerHeight); } catch {}
    }
  }

  function shouldSkipStage3D() {
    if (prefersReducedMotion()) return true;
    const cores = typeof navigator !== 'undefined' ? Number(navigator.hardwareConcurrency || 0) : 0;
    return Boolean(cores > 0 && cores <= 2);
  }

  function syncStage3DState(st) {
    if (!tvStage3D || !st) return;
    const gid = asStr(st.game_id, 'lobby');
    const ph = asStr(st.phase, 'lobby');
    const key = `${gid}|${ph}|${asNum(st.round, 0)}|${st.paused ? 1 : 0}|${window.innerWidth}x${window.innerHeight}`;
    if (key === app.lastStage3dKey) return;
    app.lastStage3dKey = key;
    try {
      tvStage3D.update(BendUI.scene3d_state(buildMiniBendState(st), window.innerWidth, window.innerHeight));
    } catch {}
  }

  async function bootStage3D() {
    if (ROLE !== 'tv') return;
    if (shouldSkipStage3D()) return;
    const canvas = document.getElementById('tv-3d-stage');
    if (!canvas) return;
    try {
      const mod = await import('./stage3d.js');
      if (mod && typeof mod.initStage3D === 'function') {
        tvStage3D = mod.initStage3D(canvas);
        tvStage3D.resize(window.innerWidth, window.innerHeight);
        app.lastStage3dKey = '';
        if (app.state) syncStage3DState(app.state);
      }
    } catch {
      tvStage3D = null;
    }
  }

  async function createTvRoom() {
    try {
      const res = await postJson(apiUrl('/api/room/create'), { lang: app.lang });
      if (res.ok && res.data.room_code) {
        app.room = String(res.data.room_code).toUpperCase();
        app.lang = res.data.lang === 'es' ? 'es' : app.lang;
        app.version = 0;
        app.lastScreenKey = '';
        app.prevTvGame = '';
        app.prevTvPhase = '';
        app.transitionActive = false;
        if (app.transitionResetTimer) { clearTimeout(app.transitionResetTimer); app.transitionResetTimer = null; }
        if (typeof cancelActiveTransition === 'function') cancelActiveTransition();
        saveTvRoom(app.room);
        schedulePoll(10);
      } else {
        showToast(t('connectionLost'), 'error');
        setTimeout(createTvRoom, 1200);
      }
    } catch {
      showToast(t('connectionLost'), 'error');
      setTimeout(createTvRoom, 1200);
    }
  }

  function getAdaptivePollDelay(st) {
    if (!st) return POLL_MS_LOBBY;
    if (st.paused === true) return POLL_MS_PAUSED;
    if (st.phase === 'lobby' || st.game_id === 'lobby') return POLL_MS_LOBBY;
    return POLL_MS_ACTIVE;
  }

  function schedulePoll(ms = POLL_MS) {
    if (app.pollInFlight && ms < POLL_MS) { app.pollUrgent = true; return; }
    clearTimeout(app.pollTimer);
    app.pollTimer = setTimeout(pollOnce, ms);
  }

  async function pollOnce() {
    if (!app.room || (ROLE === 'player' && !app.session)) return;
    if (app.pollInFlight) { app.pollUrgent = true; return; }
    app.pollInFlight = true;
    app.pollUrgent = false;
    const epoch = app.pollEpoch;
    const ctrl = new AbortController();
    app.pollAbortCtrl = ctrl;
    const qs = new URLSearchParams({ room: app.room, role: ROLE === 'tv' ? 'tv' : 'player', ver: String(app.version || 0) });
    if (ROLE !== 'tv') qs.set('player', app.session.player_id);

    let nextDelay = getAdaptivePollDelay(app.state);
    let shouldReschedule = true;
    try {
      const resp = await fetchWithTimeout(apiUrl(`/api/state?${qs.toString()}`), { cache: 'no-store' }, 8000, ctrl);
      if (epoch !== app.pollEpoch) { shouldReschedule = false; return; }
      if (resp.status === 404) {
        shouldReschedule = false;
        syncConnectionStatus(false);
        if (ROLE === 'tv') { saveTvRoom(''); app.room = ''; app.state = null; createTvRoom(); return; }
        saveSession(null); app.room = ''; app.state = null; app.version = 0; app.lastScreenKey = '';
        app.joinError = t('roomExpired');
        renderPhoneJoin();
        return;
      }
      if (!resp.ok) {
        app.pollFailCount += 1;
        if (app.pollFailCount >= 2) syncConnectionStatus(true);
        if (app.pollFailCount >= 3) app.version = 0;
        nextDelay = Math.min(2000, 900 + app.pollFailCount * 200);
        return;
      }
      const rawText = await resp.text();
      if (epoch !== app.pollEpoch) { shouldReschedule = false; return; }
      let data = null;
      try { data = JSON.parse(rawText); } catch { nextDelay = 800; return; }
      if (!data || data.ok === false) { nextDelay = 800; return; }
      app.pollFailCount = 0;
      syncConnectionStatus(false);
      if (data.unchanged) {
        if (app.state) {
          app.state.timer_ms = asNum(data.timer_ms, app.state.timer_ms);
          app.state.timer_total_ms = asNum(data.timer_total_ms, app.state.timer_total_ms);
          if (data.tutorial_ms !== undefined) app.state.tutorial_ms = asNum(data.tutorial_ms, app.state.tutorial_ms);
          if (data.paused !== undefined) app.state.paused = Boolean(data.paused);
          const staleZero = !app.state.paused && isTimedInteractivePhase(asStr(app.state.phase)) &&
            asNum(data.timer_total_ms) > 0 && asNum(data.timer_ms) === 0;
          if (staleZero) {
            app.zeroTimerStaleCount = (app.zeroTimerStaleCount || 0) + 1;
            if (app.zeroTimerStaleCount >= 2) {
              app.zeroTimerStaleCount = 0;
              app.version = 0;
              nextDelay = 120;
              return;
            }
          } else {
            app.zeroTimerStaleCount = 0;
          }
          updateTimerInPlace(app.state);
          updatePauseButtons(app.state);
          syncPauseOverlay(app.state);
          if (app.state.tutorial_active === true) {
            try {
              const tutRoot = document.querySelector('.tut-stage');
              updateTutorialBeat(tutRoot || app.state, tutRoot ? app.state : buildRendererCtx(app.state, ROLE === 'tv'), tutRoot ? buildRendererCtx(app.state, ROLE === 'tv') : undefined);
            } catch {}
          }
          nextDelay = getAdaptivePollDelay(app.state);
        }
        return;
      }
      app.zeroTimerStaleCount = 0;
      if (ROLE === 'player' && app.session && !asArr(data.players).some((p) => p.id === app.session.player_id)) {
        const guardKey = `${app.room}|${app.session.player_id}`;
        if (app.autoRejoinAttempted !== guardKey) {
          app.autoRejoinAttempted = guardKey;
          try {
            const rejoin = await postJson(apiUrl('/api/room/join'), {
              room: app.room,
              name: app.session.name || loadLastName(),
              token: app.session.token || ''
            }, 6000);
            if (epoch !== app.pollEpoch) { shouldReschedule = false; return; }
            if (rejoin.ok && rejoin.data && rejoin.data.player_id) {
              const sess = {
                room: asStr(rejoin.data.room_code, app.room).toUpperCase(),
                player_id: asStr(rejoin.data.player_id),
                token: asStr(rejoin.data.token),
                name: asStr(rejoin.data.name, app.session.name || '')
              };
              saveSession(sess);
              saveLastName(sess.name);
              app.room = sess.room;
              app.version = 0;
              app.lastScreenKey = '';
              app.autoRejoinAttempted = '';
              nextDelay = 30;
              return;
            }
          } catch {}
        }
        shouldReschedule = false;
        saveSession(null); app.room = ''; app.state = null; app.version = 0; app.lastScreenKey = '';
        app.joinError = t('roomExpired');
        renderPhoneJoin();
        return;
      }
      app.autoRejoinAttempted = '';
      app.version = asNum(data.version, app.version);
      app.lang = data.lang === 'es' ? 'es' : 'en';
      document.documentElement.lang = app.lang === 'es' ? 'es-MX' : 'en';
      const prevState = app.state;
      app.rawStateJson = rawText;
      app.state = data;
      nextDelay = getAdaptivePollDelay(data);
      updateTimerInPlace(data);
      if (ROLE === 'tv') {
        syncStage3DState(data);
        handleTvSfxAndVoice(prevState, data);
        renderTV(data);
      } else {
        renderPhone(data);
      }
    } catch {
      if (epoch !== app.pollEpoch) { shouldReschedule = false; return; }
      app.pollFailCount += 1;
      if (app.pollFailCount >= 2) syncConnectionStatus(true);
      if (app.pollFailCount >= 3) app.version = 0;
      nextDelay = Math.min(2000, 900 + app.pollFailCount * 200);
    } finally {
      if (app.pollAbortCtrl === ctrl) {
        app.pollAbortCtrl = null;
        app.pollInFlight = false;
      }
      if (shouldReschedule && epoch === app.pollEpoch) {
        const urgent = Boolean(app.pollUrgent);
        app.pollUrgent = false;
        schedulePoll(urgent ? 30 : nextDelay);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* 6. Timer, SFX & Voice Transition Logic                             */
  /* ------------------------------------------------------------------ */
  function isTimedInteractivePhase(ph) {
    return ph !== 'lobby' && ph !== 'gameover' && ph !== 'scoreboard' &&
      ph !== 'reveal' && ph !== 'boomerang' && ph !== 'day_summary';
  }

  function isQuipClashTie(v) {
    const opts = asArr(v && v.options);
    if (opts.length < 2) return false;
    const maxV = Math.max(0, ...opts.map((o) => asNum(o.votes)));
    return opts.filter((o) => asNum(o.votes) === maxV).length >= 2;
  }

  function isDoodleDuelTie(v) {
    const ch = (v && v.champ) || {};
    const cr = (v && v.challenger) || {};
    return asNum(ch.votes) === asNum(cr.votes);
  }

  function resolveVoiceKey(prev, st, allowGameIntro = true) {
    const gid = asStr(st && st.game_id, 'lobby');
    const ph = asStr(st && st.phase, 'lobby');
    const v = (st && st.view) || {};
    const round = asNum(st && st.round, 1);
    const totalRounds = asNum(st && st.total_rounds, 0);
    const isFinalRound = totalRounds >= 2 && round === totalRounds;

    if (ph === 'lobby' || gid === 'lobby') return 'lobby_welcome';
    if (ph === 'gameover') return 'winner_fanfare';
    if (ph === 'scoreboard') return 'scoreboard';

    const introToken = `${app.room}|${gid}`;
    const isEnteringGame = allowGameIntro && app.lastVoiceGameIntro !== introToken &&
      (!prev || prev.phase === 'lobby' || prev.game_id === 'lobby' || prev.game_id !== gid);
    if (isEnteringGame && GAME_META[gid]) {
      app.lastVoiceGameIntro = introToken;
      return `${gid}_intro`;
    }
    switch (gid) {
      case 'quip_clash':
        if (ph === 'write') return isFinalRound ? 'quip_clash_finale' : 'quip_clash_prompt';
        if (ph === 'vote') return 'vote_now';
        if (ph === 'reveal') return v.is_sweep ? 'unanimous_win' : (isQuipClashTie(v) ? 'tie_vote' : 'reveal_time');
        break;
      case 'bluffalo':
        if (ph === 'write') return (v.is_double || isFinalRound) ? 'final_round' : 'bluffalo_write';
        if (ph === 'vote') return 'bluffalo_guess';
        if (ph === 'reveal') return 'reveal_time';
        break;
      case 'doodle_duel':
        if (ph === 'draw_champ' || ph === 'draw_challenger') return 'doodle_duel_draw';
        if (ph === 'vote') return 'doodle_duel_match';
        if (ph === 'reveal') return isDoodleDuelTie(v) ? 'tie_vote' : 'reveal_time';
        break;
      case 'vibe_scale':
        if (ph === 'create') return 'vibe_scale_clue';
        if (ph === 'guess') return 'vibe_scale_guess';
        if (ph === 'reveal') return 'reveal_time';
        break;
      case 'slide_sabotage':
        if (ph === 'pick_title') return 'slide_sabotage_intro';
        if (ph === 'present') return asNum(v.slide_num, 1) === 1 ? 'slide_sabotage_stage' : '';
        if (ph === 'awards') return 'slide_sabotage_done';
        break;
      case 'clue_babble':
        if (ph === 'describe') return 'clue_babble_go';
        if (ph === 'reveal') return v.winner_name ? 'clue_babble_solved' : 'reveal_time';
        break;
      case 'flea_market':
        if (ph === 'shop') return 'flea_market_shop';
        if (ph === 'pitch') return 'flea_market_pitch';
        if (ph === 'vote') return 'vote_now';
        if (ph === 'reveal') return 'reveal_time';
        break;
      case 'housemate_chaos':
        if (ph === 'write') return 'housemate_chaos_prompt';
        if (ph === 'vote') return 'vote_now';
        if (ph === 'boomerang') return 'housemate_chaos_elim';
        break;
      case 'sort_sprint':
        if (ph === 'place') return 'sort_sprint_go';
        if (ph === 'reveal') return asNum(v.longest_streak) >= 3 ? 'sort_sprint_streak' : 'reveal_time';
        break;
      case 'chores_from_hell':
        if (ph === 'day') return 'chores_from_hell_day';
        if (ph === 'day_summary') return 'chores_from_hell_end';
        break;
      case 'dream_deck':
        if (ph === 'clue') return 'dream_deck_clue';
        if (ph === 'decoy') return '';
        if (ph === 'vote') return 'dream_deck_vote';
        if (ph === 'reveal') return 'reveal_time';
        break;
      case 'maraton':
        if (ph === 'pick_cat') return '';
        if (ph === 'answer') {
          const rTok = `${app.room}|maraton`;
          if (app.maratonRulesToken !== rTok) { app.maratonRulesToken = rTok; return 'maraton_rules'; }
          return '';
        }
        if (ph === 'steal') return 'maraton_steal';
        if (ph === 'reveal') return asStr(v.outcome) === 'ignorancia' ? 'maraton_ignorancia' : 'reveal_time';
        break;
      default: break;
    }
    if (ph === 'vote' || ph === 'guess' || ph === 'awards') return 'vote_now';
    if (ph === 'reveal' || ph === 'boomerang' || ph === 'day_summary') return 'reveal_time';
    return '';
  }

  function applyTimerUrgentClass(txt, isUrgent, secs) {
    if (!txt) return;
    if (isUrgent) {
      txt.classList.add('is-urgent');
      if (!app.wasTimerUrgent || secs !== app.lastUrgentSec) {
        txt.classList.remove('as-timer-urgent');
        void txt.offsetWidth;
        txt.classList.add('as-timer-urgent');
        app.lastUrgentSec = secs;
      }
      app.wasTimerUrgent = true;
    } else {
      txt.classList.remove('is-urgent', 'as-timer-urgent');
      app.wasTimerUrgent = false;
      app.lastUrgentSec = -1;
    }
  }

  function updateTimerInPlace(st) {
    const ms = Math.max(0, asNum(st.timer_ms));
    const total = Math.max(0, asNum(st.timer_total_ms));
    const secs = Math.ceil(ms / 1000);
    const pct = total > 0 ? Math.max(0, Math.min(100, (ms / total) * 100)) : 0;
    const isUrgent = total > 0 && ms > 0 && ms <= 5000;

    AudioEngine.updateTimer(ms, total);

    if (ROLE === 'tv') {
      const fill = document.getElementById('tv-timer-fill');
      const txt = document.getElementById('tv-timer-text');
      const timerWrap = txt ? txt.closest('.topbar-timer') : document.querySelector('#tv-topbar .topbar-timer');
      if (timerWrap) {
        timerWrap.style.setProperty('--timer-pct', `${pct.toFixed(1)}%`);
        timerWrap.classList.toggle('is-urgent', isUrgent);
      }
      if (fill) { fill.style.inlineSize = `${pct}%`; fill.classList.toggle('is-urgent', isUrgent); }
      if (txt) { txt.textContent = total > 0 ? `${secs}s` : '—'; applyTimerUrgentClass(txt, isUrgent, secs); }

      const v = st.view || {};
      const timerToken = `${asStr(st.game_id)}|${asStr(st.phase)}|${asNum(st.round)}|${asStr(v.turn)}|${asStr(v.cursor)}|${asStr(v.slide_num)}`;
      if (timerToken !== app.lastTimerPhaseToken) {
        app.lastTimerPhaseToken = timerToken;
        app.firedTimerAlerts = Object.create(null);
        app.prevTimerSecs = secs;
      }

      if (st.phase !== 'lobby' && st.phase !== 'gameover' && total > 0 && isTimedInteractivePhase(asStr(st.phase))) {
        if (total >= 40000 && secs <= 30 && secs >= 27 && !app.firedTimerAlerts.t30) {
          app.firedTimerAlerts.t30 = true;
          VOICE.playClip('timer_30s', `${timerToken}|timer_30s`, '', app.lang);
        } else if (total >= 18000 && secs <= 10 && secs >= 7 && !app.firedTimerAlerts.t10) {
          app.firedTimerAlerts.t10 = true;
          VOICE.playClip('timer_10s', `${timerToken}|timer_10s`, '', app.lang);
        } else if (ms === 0 && app.prevTimerSecs > 0 && !app.firedTimerAlerts.t0) {
          app.firedTimerAlerts.t0 = true;
          AudioEngine.playSfx('buzzer');
          VOICE.playClip('times_up', `${timerToken}|times_up`, '', app.lang);
        }
      }
      app.prevTimerSecs = secs;
    } else {
      const wrap = document.getElementById('phone-timer-wrap');
      const fill = document.getElementById('phone-timer-fill');
      const txt = document.getElementById('phone-timer-text');
      if (wrap) wrap.hidden = !(total > 0 && st.phase !== 'lobby' && st.phase !== 'gameover');
      if (fill) { fill.style.inlineSize = `${pct}%`; fill.classList.toggle('is-urgent', isUrgent); }
      if (txt) { txt.textContent = total > 0 ? `${secs}s` : '—'; applyTimerUrgentClass(txt, isUrgent, secs); }
      const fsTimer = document.getElementById('draw-fs-timer');
      if (fsTimer) {
        fsTimer.textContent = txt ? txt.textContent : (total > 0 ? `${secs}s` : '—');
        fsTimer.classList.toggle('is-urgent', total > 0 && ms > 0 && ms <= 10000);
      }
    }
  }

  function handleTvSfxAndVoice(prev, st) {
    const playersCount = asArr(st.players).length;
    const submittedCount = asArr(st.players).filter((p) => p.submitted).length;
    const v = st.view || {};
    const ph = asStr(st.phase);
    const gid = asStr(st.game_id);

    if (ph === 'lobby' || gid === 'lobby') {
      app.lastVoiceGameIntro = '';
      app.maratonRulesToken = '';
    }

    // Drive Bend-directed procedural music + 35+ SFX transition cues
    AudioEngine.syncState(st);

    if (prev && playersCount > app.lastCounts.players && (ph === 'lobby' || gid === 'lobby')) {
      const joinIdx = ((playersCount - 1) % 3) + 1;
      VOICE.playClip(`player_joined_${joinIdx}`, `join|${app.room}|${playersCount}|${app.lang}`, '', app.lang);
    }

    const phaseKey = `${gid}|${ph}|${st.round}|${v.turn ?? ''}|${v.cursor ?? ''}|${v.slide_num ?? ''}|${asStr(v.outcome)}`;
    if (phaseKey !== app.lastPhaseEventKey) {
      app.lastPhaseEventKey = phaseKey;
      let speech = '';
      try { speech = asStr(BendUI.host_speech(buildMiniBendState(st))); } catch {}
      const voiceKey = resolveVoiceKey(prev, st, true);
      const dedupToken = `${app.room}|${phaseKey}|${voiceKey}|${app.lang}`;

      if (ph === 'gameover') {
        app.lastVoiceGameIntro = '';
        app.maratonRulesToken = '';
        if (gid === 'maraton' && v.ignorancia_won) {
          VOICE.playClip('maraton_ignorancia', dedupToken, t('maratonIgnoranciaWins'), app.lang);
        } else {
          const winner = asStr(v.winner_name);
          VOICE.playClip(voiceKey || 'winner_fanfare', dedupToken, speech || (winner ? t('winnerBanner', { name: winner }) : t('gameOverTitle')), app.lang);
        }
      } else if (gid === 'maraton' && ph === 'reveal') {
        const out = asStr(v.outcome);
        VOICE.playClip(out === 'ignorancia' ? 'maraton_ignorancia' : (voiceKey || 'reveal_time'), dedupToken, out === 'ignorancia' ? t('maratonOutIgnorancia') : speech, app.lang);
      } else if (ph === 'reveal' || ph === 'boomerang' || ph === 'day_summary') {
        VOICE.playClip(voiceKey || 'reveal_time', dedupToken, speech || asStr(v.prompt || v.title || v.secret_word || ''), app.lang);
      } else if (voiceKey) {
        VOICE.playClip(voiceKey, dedupToken, speech || asStr(v.prompt || v.title || ''), app.lang);
      } else if (speech) {
        VOICE.playClip('', dedupToken, speech, app.lang);
      }
    }

    app.lastCounts = {
      players: playersCount,
      submitted: submittedCount,
      cheers: asNum(v.cheers),
      groans: asNum(v.groans),
      selfish: asNum(v.selfish_count)
    };
  }

  /* ------------------------------------------------------------------ */
  /* 6b. v8 Lobby Remote, Game Vote & Maraton Save Helpers              */
  /* ------------------------------------------------------------------ */
  function getLobbyCtrl(st) {
    const raw = (st && st.lobby_ctrl && typeof st.lobby_ctrl === 'object') ? st.lobby_ctrl : {};
    const countsRaw = (raw.counts && typeof raw.counts === 'object') ? raw.counts : {};
    const counts = Object.create(null);
    for (const [k, val] of Object.entries(countsRaw)) {
      const n = asNum(val, 0);
      if (n > 0) counts[asStr(k)] = n;
    }
    const view = raw.view === 'shelf' ? 'shelf' : (raw.view === 'wii' ? 'wii' : '');
    const drawer = (raw.drawer === 'open' || raw.drawer === 'closed' || raw.drawer === 'auto') ? raw.drawer : 'auto';
    const previewGame = asStr(raw.preview_game);
    const leaderGame = asStr(raw.leader_game);
    return {
      view,
      preview_game: GAME_META[previewGame] ? previewGame : '',
      drawer,
      vote_open: Boolean(raw.vote_open),
      total_votes: asNum(raw.total_votes, 0),
      leader_game: GAME_META[leaderGame] ? leaderGame : '',
      leader_votes: asNum(raw.leader_votes, 0),
      counts,
      my_vote: GAME_META[asStr(raw.my_vote)] ? asStr(raw.my_vote) : ''
    };
  }

  function getLobbyCtrlSig(st) {
    const lc = getLobbyCtrl(st);
    return `${lc.view}|${lc.preview_game}|${lc.drawer}|${lc.vote_open ? 1 : 0}|${lc.leader_game}|${lc.total_votes}`;
  }

  function getMaratonSave(st) {
    const raw = (st && st.maraton_save && typeof st.maraton_save === 'object') ? st.maraton_save : null;
    if (!raw || !raw.has_save) return null;
    return {
      has_save: true,
      save_id: asStr(raw.save_id),
      turn: asNum(raw.turn, 0),
      goal: asNum(raw.goal, 42),
      ignorancia: asNum(raw.ignorancia, asNum(raw.ignorancia_pos, asNum(raw.ignorancia_km, 0))),
      player_count: asNum(raw.player_count, 0),
      leader_name: asStr(raw.leader_name),
      leader_km: asNum(raw.leader_km, 0)
    };
  }

  function buildMaratonResumeBanner(st, isVipPhone = false) {
    const save = getMaratonSave(st);
    if (!save) return null;
    const baseSummary = t('maratonResumeSummary', { turn: save.turn + 1, goal: save.goal, igno: save.ignorancia });
    const leaderPart = save.leader_name ? ` · ${save.leader_name}: ${save.leader_km} km` : '';
    const summary = `${baseSummary}${leaderPart}`;
    return el('div', { class: 'maraton-resume-banner', dataset: { saveId: save.save_id || 'latest' } },
      el('div', { class: 'maraton-resume-info' },
        el('span', { class: 'maraton-autosave-pill' }, iconLabel('clock', t('maratonAutosaved'), { size: 12 })),
        el('span', { class: 'maraton-resume-summary', text: summary })
      ),
      el('div', { class: 'maraton-resume-actions' },
        el('button', {
          type: 'button',
          class: 'btn btn-primary btn-sm maraton-resume-btn',
          onClick: (e) => {
            e.stopPropagation();
            const m = document.getElementById('wii-channel-modal');
            if (m && m.open) {
              app.suppressModalRemoteClose = true;
              m.close();
            }
            sendAction('resume_maraton', { save_id: save.save_id }, { btn: e.currentTarget });
          }
        }, iconLabel('next', t('maratonResumeBtn'), { size: 14 })),
        isVipPhone ? el('button', {
          type: 'button',
          class: 'btn btn-ghost btn-sm maraton-discard-btn',
          onClick: (e) => {
            e.stopPropagation();
            sendAction('clear_maraton_save', { save_id: save.save_id }, { btn: e.currentTarget });
          }
        }, t('maratonClearSaveBtn')) : null
      )
    );
  }

  function resolveLobbyStartTarget(st, selGid) {
    const lc = getLobbyCtrl(st);
    if (lc.vote_open && lc.leader_game && lc.leader_votes > 0) return lc.leader_game;
    return selGid;
  }

  function renderVoteBadgeInner(badge, count, isLeader) {
    if (!badge) return;
    badge.hidden = count <= 0;
    badge.classList.toggle('is-leader-badge', Boolean(isLeader && count > 0));
    if (count <= 0) {
      replaceChildrenSafe(badge);
      return;
    }
    if (isLeader) {
      replaceChildrenSafe(badge, iconSvg('crown', { size: 13 }), el('span', { text: String(count) }));
    } else {
      replaceChildrenSafe(badge, el('span', { text: String(count) }));
    }
  }

  function buildTvVoteBanner(st) {
    const lc = getLobbyCtrl(st);
    if (!lc.vote_open) return null;
    const leaderName = lc.leader_game ? gameTitle(lc.leader_game) : '';
    const chips = [
      el('span', { class: 'vote-banner-chip is-live' },
        el('span', { class: 'lobby-vote-dot', 'aria-hidden': 'true' }),
        el('span', { text: t('vipVoteLiveChip') })
      ),
      el('span', { class: 'vote-banner-text', text: t('gameVoteOpenBanner') }),
      el('span', { class: 'vote-banner-chip is-count', text: t('gameVoteCount', { n: lc.total_votes }) })
    ];
    if (lc.total_votes > 0 && leaderName) {
      chips.push(
        el('span', { class: 'vote-banner-chip is-leader' },
          iconSvg('crown', { size: 14 }),
          el('span', { text: leaderName })
        )
      );
    }
    return el('div', { id: 'tv-lobby-vote-banner', class: 'lobby-vote-banner', role: 'status', 'aria-live': 'polite' }, ...chips);
  }

  function maybeTriggerMaratonMapOverlay(st) {
    if (ROLE !== 'tv' || !st) return;
    const gid = asStr(st.game_id);
    const ph = asStr(st.phase);
    const v = st.view || {};
    if (gid !== 'maraton' || ph !== 'reveal') return;
    if (asNum(v.steps_moved, 0) <= 0) return;
    const mapKey = `${app.room}|${asNum(v.turn, 0)}|${asStr(v.outcome)}|${asStr(v.mover_id)}`;
    if (mapKey === app.lastMaratonMapKey) return;
    app.lastMaratonMapKey = mapKey;
    try {
      showMaratonAdvanceOverlay(st, buildRendererCtx(st, true));
    } catch {}
  }

  /* ------------------------------------------------------------------ */
  /* 7. Screen Key Computation (BendUI Anti-Reset Guarantee)            */
  /* ------------------------------------------------------------------ */
  function computeScreenKey(st) {
    const v = st.view || {};
    const me = getMe(st);
    const gid = asStr(st.game_id);
    const ph = asStr(st.phase);
    const myPid = app.session ? app.session.player_id : '';
    const tutFlag = st && st.tutorial_active === true ? 'tut1' : 'tut0';

    if (st && st.tutorial_active === true) {
      return `${app.lang}|${ROLE}|${tutFlag}|${gid}|${me && me.is_vip ? 'vip' : 'mem'}`;
    }

    if (ph === 'lobby' || gid === 'lobby') {
      const cfg = st.room_config || {};
      const lc = getLobbyCtrl(st);
      const hasSave = getMaratonSave(st) ? 'sv1' : 'sv0';
      const ctrlSig = `${lc.view}|${lc.preview_game}|${lc.drawer}|${lc.vote_open ? 1 : 0}|${lc.leader_game}|${lc.total_votes}`;
      const cfgSig = `${asStr(cfg.custom_pack_id)}:${asStr(cfg.timer_mode)}:${asStr(cfg.quip_finale_mode)}:${cfg.mix_builtin ? 1 : 0}:${asNum(cfg.maraton_goal, 42)}:${asStr(cfg.group_scaling, 'brackets')}:${asNum(cfg.team_count, 2)}:${asArr(st.players).length >= 9 ? 'lg' : 'sm'}`;
      if (ROLE === 'tv') {
        return `${app.lang}|tv|lobby|${app.hubViewMode}|${hasSave}|${asStr(cfg.group_scaling, 'brackets')}|${asNum(cfg.team_count, 2)}|${asArr(st.players).length >= 9 ? 'lg' : 'sm'}`;
      }
      if (me && me.is_vip) {
        return `${app.lang}|player|lobby|vip|${cfgSig}|${hasSave}`;
      }
      const memberVoteSig = lc.vote_open ? 'vo1' : 'vo0';
      if (me && me.is_audience) {
        return `${app.lang}|player|lobby|aud|${cfgSig}|${memberVoteSig}`;
      }
      if (me) {
        return `${app.lang}|player|lobby|mem|${asStr(cfg.group_scaling, 'brackets')}|${memberVoteSig}`;
      }
      return `${app.lang}|player|lobby|unjoined|${ctrlSig}`;
    }

    let baseKey = '';
    if (ROLE === 'player' && st) {
      try { baseKey = asStr(BendUI.screen_key(buildMiniBendState(st), myPid)); } catch {}
    }
    const parts = baseKey ? [baseKey, ROLE, tutFlag] : [app.lang, ROLE, tutFlag, gid, ph, st.round ?? 0];
    if (ROLE === 'player') {
      if (!baseKey) {
        parts.push(me && me.submitted ? 'sub1' : 'sub0');
        if (v.cursor !== undefined) parts.push(`c:${v.cursor}`);
        if (v.slide_num !== undefined) parts.push(`sl:${v.slide_num}`);
        if (v.swapped !== undefined) parts.push(`sw:${v.swapped}`);
        if (v.haggled !== undefined) parts.push(`hg:${v.haggled}`);
        if (v.is_presenter !== undefined) parts.push(`ip:${v.is_presenter}`);
        if (v.is_assistant !== undefined) parts.push(`ia:${v.is_assistant}`);
        if (v.my_task && v.my_task.id !== undefined) parts.push(`tk:${v.my_task.id}`);
      }
      if (v.stage !== undefined) parts.push(`st:${v.stage}`);
      if (v.is_author !== undefined) parts.push(`iu:${v.is_author}`);
      if (v.is_my_turn !== undefined) parts.push(`mt:${v.is_my_turn}`);
      if (v.can_vote !== undefined) parts.push(`cv:${v.can_vote}`);
      if (v.my_entry_id !== undefined) parts.push(`me:${v.my_entry_id}`);
      if (v.my_item && v.my_item.desc !== undefined) parts.push(`mi:${v.my_item.desc}`);
      if (v.finale_mode !== undefined) parts.push(`fm:${v.finale_mode}`);
      if (v.refreshes_left !== undefined) parts.push(`rlf:${v.refreshes_left}`);
      if (gid === 'quip_clash' && ph === 'write') {
        parts.push(`slots:${asArr(v.prompts).map((p) => `${p.slot}:${p.is_triple ? 3 : 1}:${p.submitted ? 1 : 0}`).join(',')}`);
      }
      if (gid === 'sort_sprint' && ph === 'place') parts.push(`cur:${asStr(v.current_item)}:${asArr(v.placed).length}`);
      if (gid === 'dream_deck') {
        parts.push(`ist:${v.is_storyteller ? 1 : 0}`);
        if (ph === 'decoy') parts.push(`hs:${v.has_submitted ? 1 : 0}`, `ids:${v.is_decoy_submitter === false ? 0 : 1}`);
        if (ph === 'vote') parts.push(`hv:${v.has_voted ? 1 : 0}`, `tc:${asArr(v.table_cards).length}`);
        if (ph === 'clue') parts.push(`hn:${asArr(v.hand).length}`);
      }
      if (gid === 'maraton') {
        const myTried = myPid && asArr(v.thieves_tried).map(String).includes(String(myPid)) ? 1 : 0;
        parts.push(`tn:${v.turn ?? 0}`, `act:${v.is_active ? 1 : 0}`, `os:${v.options_shown ? 1 : 0}`, `el:${v.elim_idx ?? -1}`, `cs:${v.can_steal ? 1 : 0}`, `out:${asStr(v.outcome)}`, `ttm:${myTried}`);
      }
    } else {
      if (v.cursor !== undefined) parts.push(`c:${v.cursor}`);
      if (v.stage !== undefined) parts.push(`st:${v.stage}`);
      if (v.slide_num !== undefined) parts.push(`sl:${v.slide_num}`);
      if (v.finale_mode !== undefined) parts.push(`fm:${v.finale_mode}`);
      if (gid === 'dream_deck' && ph === 'vote') parts.push(`tc:${asArr(v.table_cards).length}`);
      if (gid === 'maraton') parts.push(`tn:${v.turn ?? 0}`, `os:${v.options_shown ? 1 : 0}`, `el:${v.elim_idx ?? -1}`, `out:${asStr(v.outcome)}`, `g:${v.goal ?? 42}`);
    }
    return parts.join('|');
  }

  /* ------------------------------------------------------------------ */
  /* 8. Shared UI Components & Adaptive 32-Player Helpers               */
  /* ------------------------------------------------------------------ */
  function partyModeBadge(st) {
    const playersCount = asArr(st && st.players).length;
    const mode = asStr(st && st.party_mode).toLowerCase() || (playersCount === 2 ? 'duet' : (playersCount === 3 ? 'trio' : ''));
    if (mode === 'duet') {
      return el('span', { class: 'pill party-mode-badge is-duet', id: 'live-party-mode-badge' }, iconLabel('duet', tf('partyDuet', 'Duet 1v1', 'Dúo 1v1'), { size: 14 }));
    }
    if (mode === 'trio') {
      return el('span', { class: 'pill party-mode-badge is-trio', id: 'live-party-mode-badge' }, iconLabel('trio', tf('partyTrio', 'Trio 3-Way', 'Trío 3'), { size: 14 }));
    }
    return null;
  }

  function playerDensity(count) {
    const n = asNum(count, 0);
    if (n <= 0) return 'empty';
    if (n <= 8) return 'few';
    if (n <= 16) return 'medium';
    return 'crowd';
  }

  function shortName(name, maxLen = 8) {
    const s = asStr(name, '?').trim();
    return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
  }

  function capCrowdGrid(items, isTv, maxTv = 12, prioritizeFn = null) {
    const list = asArr(items);
    if (!isTv || list.length <= 8) return { visible: list, overflow: 0, isCrowd: false };
    if (list.length <= maxTv) return { visible: list, overflow: 0, isCrowd: true };
    let chosen = list;
    if (typeof prioritizeFn === 'function') {
      const prio = [];
      const rest = [];
      list.forEach((item) => (prioritizeFn(item) ? prio.push(item) : rest.push(item)));
      chosen = [...prio, ...rest].slice(0, maxTv);
    } else {
      chosen = list.slice(0, maxTv);
    }
    return { visible: chosen, overflow: Math.max(0, list.length - chosen.length), isCrowd: true };
  }

  function getScalingMode(st) {
    const cfg = (st && st.room_config) || {};
    const m = asStr(cfg.group_scaling, 'brackets').toLowerCase();
    return (m === 'teams' || m === 'audience') ? m : 'brackets';
  }

  function getTeamCount(st) {
    const cfg = (st && st.room_config) || {};
    return Math.max(2, Math.min(6, asNum(cfg.team_count, 2) | 0));
  }

  function resolvePlayerTeamIdx(p, fallbackIdx = 0, teamCount = 2) {
    if (p && p.team_idx !== undefined && p.team_idx !== null && Number.isFinite(Number(p.team_idx))) {
      return Math.abs(Number(p.team_idx) | 0) % TEAM_META.length;
    }
    return Math.abs(fallbackIdx | 0) % Math.max(2, Math.min(6, teamCount | 0));
  }

  function teamDisplayName(meta) {
    return tf(meta.key, meta.fallbackEn, meta.fallbackEs);
  }

  function buildTeamBadge(teamIdx) {
    const meta = TEAM_META[((Number(teamIdx) | 0) % TEAM_META.length + TEAM_META.length) % TEAM_META.length];
    return el('span', {
      class: 'team-badge',
      dataset: { teamIdx: String(meta.idx) },
      style: { '--team-color': meta.color, '--team-ink': meta.ink }
    },
      iconSvg(meta.icon, { size: 13 }),
      el('span', { text: teamDisplayName(meta) })
    );
  }

  function buildAudienceBlocChip() {
    return el('span', { class: 'audience-bloc-chip' },
      iconSvg('audience', { size: 14 }),
      el('span', { text: tf('studioAudienceBadge', 'Studio Audience', 'Público en Estudio') })
    );
  }

  function buildScalingModePill(st) {
    const mode = getScalingMode(st);
    const players = asArr(st && st.players);
    if (mode === 'teams') {
      const n = getTeamCount(st);
      return el('span', { class: 'scaling-mode-pill', id: 'live-scaling-mode-pill' },
        iconSvg('users', { size: 13 }),
        el('span', { text: tf('scalingTeamsPill', 'Teams: {n}', 'Equipos: {n}', { n }) })
      );
    }
    if (mode === 'audience') {
      const audCount = players.filter((p) => p.is_audience).length || Math.max(0, players.length - 8);
      const castCount = Math.max(0, players.length - audCount);
      return el('span', { class: 'scaling-mode-pill', id: 'live-scaling-mode-pill' },
        iconSvg('audience', { size: 13 }),
        el('span', { text: tf('scalingAudiencePill', 'Cast {c} + Audience {a}', 'Elenco {c} + Público {a}', { c: castCount, a: audCount }) })
      );
    }
    return null;
  }

  function buildTeamStandingsGrid(players, teamCount = 2) {
    const count = Math.max(2, Math.min(6, asNum(teamCount, 2) | 0));
    const totals = [];
    for (let i = 0; i < count; i++) {
      totals.push({ idx: i, score: 0, members: 0 });
    }
    asArr(players).forEach((p, idx) => {
      if (p && p.is_audience) return;
      const ti = resolvePlayerTeamIdx(p, idx, count) % count;
      totals[ti].score += asNum(p && p.score);
      totals[ti].members += 1;
    });
    totals.sort((a, b) => b.score - a.score || a.idx - b.idx);
    const topScore = totals.length ? totals[0].score : 0;
    return el('div', { class: 'team-standings-grid', role: 'list', 'aria-label': tf('teamStandingsLabel', 'Team standings', 'Posiciones por equipo') },
      totals.map((entry, pos) => {
        const meta = TEAM_META[entry.idx % TEAM_META.length];
        const isLeader = pos === 0 && topScore > 0;
        return el('div', {
          class: `team-standing-card ${isLeader ? 'is-leader' : ''}`.trim(),
          role: 'listitem',
          style: { '--team-color': meta.color, '--team-ink': meta.ink }
        },
          el('div', { class: 'badge-row', style: { gap: '0.45rem', flexWrap: 'nowrap' } },
            el('span', { class: 'team-standing-rank', text: `#${pos + 1}` }),
            buildTeamBadge(entry.idx)
          ),
          el('span', { class: 'team-standing-score', text: String(entry.score) })
        );
      })
    );
  }

  function buildHubPlayerDock(players, newIds = null, st = app.state) {
    const list = asArr(players);
    const density = playerDensity(list.length);
    const mode = getScalingMode(st);
    const teamCount = getTeamCount(st);
    if (!list.length) {
      return el('div', { id: 'live-players-grid', class: 'hub-player-list', dataset: { density: 'empty' } },
        el('p', { class: 'hub-player-empty hub-empty-msg', text: t('hubEmptyMsg') })
      );
    }
    const isCompact = density === 'medium';
    const isCrowd = density === 'crowd';
    return el('div', { id: 'live-players-grid', class: 'hub-player-list', dataset: { density } },
      list.map((p, idx) => {
        const pid = asStr(p.id || p.name);
        const cls = ['hub-player-chip'];
        if (p.is_vip) cls.push('is-vip');
        if (isCompact) cls.push('is-compact');
        if (isCrowd) cls.push('is-crowd');
        if (!newIds || newIds.has(pid)) cls.push('as-chip-in');
        return el('div', { class: cls.join(' '), dataset: { playerId: pid }, title: asStr(p.name) },
          buildAvatarDot(p, 'hub-chip-avatar'),
          el('span', { class: 'hub-chip-name', text: isCrowd ? shortName(p.name, 8) : asStr(p.name, '?') }),
          mode === 'teams' && !p.is_audience ? buildTeamBadge(resolvePlayerTeamIdx(p, idx, teamCount)) : null,
          p.is_audience ? el('span', { class: 'audience-bloc-chip', text: tf('audShort', 'Aud', 'Púb') }) : null,
          p.is_bot ? el('span', { class: 'bot-badge', 'aria-label': 'Bot' }, iconSvg('bot', { size: 14 })) : null,
          p.is_vip ? el('span', { class: 'hub-vip-crown', 'aria-label': t('vipBadge') }, iconSvg('crown', { size: 15 })) : null
        );
      })
    );
  }

  function buildPlayerChips(players, showSubmitted = false, showScore = false, isLobby = false, newIds = null, st = app.state) {
    const list = asArr(players);
    const density = playerDensity(list.length);
    const isCrowd = density === 'crowd';
    const mode = getScalingMode(st);
    const teamCount = getTeamCount(st);
    return el('div', { class: `players-grid ${density !== 'few' ? `is-${density}` : ''}`.trim(), id: 'live-players-grid', dataset: { density } },
      list.map((p, idx) => {
        const cls = ['player-chip'];
        if (showSubmitted && p.submitted) cls.push('is-done');
        if (p.is_vip) cls.push('is-vip');
        if (isCrowd) cls.push('is-crowd');
        if (isLobby && (!newIds || newIds.has(asStr(p.id || p.name)))) cls.push('as-chip-in');
        return el('div', { class: cls.join(' '), dataset: { playerId: asStr(p.id || p.name) } },
          buildAvatarDot(p, '', { inlineSize: isCrowd ? '1.45rem' : '1.9rem', blockSize: isCrowd ? '1.45rem' : '1.9rem', fontSize: isCrowd ? '0.82rem' : '1rem' }),
          el('span', { text: isCrowd ? shortName(p.name, 8) : asStr(p.name, '?') }),
          mode === 'teams' && !p.is_audience ? buildTeamBadge(resolvePlayerTeamIdx(p, idx, teamCount)) : null,
          p.is_audience ? el('span', { class: 'audience-bloc-chip', text: tf('audShort', 'Aud', 'Púb') }) : null,
          p.is_bot ? el('span', { class: 'bot-badge', 'aria-label': 'Bot' }, iconSvg('bot', { size: 14 })) : null,
          p.is_vip && !isCrowd ? el('span', { class: 'pill pill-amber', style: { fontSize: '0.68rem', paddingInline: '0.45rem' } }, iconLabel('crown', t('vipBadge'), { size: 12 })) : null,
          p.is_vip && isCrowd ? el('span', { 'aria-label': t('vipBadge') }, iconSvg('crown', { size: 14 })) : null,
          showSubmitted && p.submitted ? el('span', { 'aria-label': t('submitted') }, iconSvg('check', { size: 14 })) : null,
          showScore ? el('span', { class: 'player-chip-score', text: String(asNum(p.score)) }) : null
        );
      })
    );
  }

  function buildLobbyTitleLogo(gid, titleText, extraCls = '') {
    const svg = buildGameLogoSvg(gid, app.lang, true);
    svg.setAttribute('aria-hidden', 'true');
    svg.removeAttribute('role');
    return el('div', { class: `game-card-title game-card-title-logo${extraCls ? ' ' + extraCls : ''}` },
      svg,
      el('span', { class: 'visually-hidden', text: titleText })
    );
  }

  function buildGameCards(games, selectedGame, onSelect, compactPhone = false, lobbyCtrl = null) {
    const serverList = asArr(games);
    const seen = new Set(serverList.map((g) => asStr(g.id)));
    const list = serverList.length ? [...serverList] : [];
    GAME_ORDER.forEach((id) => {
      if (!seen.has(id)) {
        const m = GAME_META[id];
        list.push({ id, title_en: m.title_en, title_es: m.title_es, pack: m.pack, min_players: m.min });
      }
    });
    const lc = lobbyCtrl || { vote_open: false, counts: {}, leader_game: '' };
    const gridCls = compactPhone ? 'games-grid games-grid-phone' : 'game-grid';
    return el('div', { class: gridCls, id: 'live-games-grid' },
      list.slice(0, 12).map((g, i) => {
        const id = asStr(g.id);
        const meta = GAME_META[id] || { icon: '', desc_en: '', desc_es: '', pack: 'Party', min: 2 };
        const styleKey = GAME_STYLE_MAP[id] || 'cartoon';
        const isSel = id === selectedGame;
        const voteCount = lc.vote_open ? asNum(lc.counts && lc.counts[id], 0) : 0;
        const isLeader = Boolean(lc.vote_open && lc.leader_game === id && voteCount > 0);
        const title = gameTitle(id, g);
        const badgeText = id === 'maraton' ? t('newBadge') : genreTag(id);
        const cardUrl = getGameCardArtUrl(id);
        const minP = minPlayersForGame(id);
        const descText = compactPhone ? `${app.lang === 'es' ? meta.desc_es : meta.desc_en} · ${minP}–${asNum(meta.max, 32)}` : '';
        const artImg = cardUrl ? el('img', { class: 'game-card-art', src: cardUrl, alt: '', decoding: 'sync', loading: 'eager' }) : null;
        if (artImg && (id === 'dream_deck' || id === 'maraton')) {
          const localFallback = assetUrl(id === 'maraton' ? '/maraton_art/lobby_card.svg' : '/dream_cards/lobby_card.svg');
          artImg.addEventListener('error', () => {
            if (!artImg.dataset.fellBackLocal) { artImg.dataset.fellBackLocal = '1'; artImg.setAttribute('src', localFallback); }
          }, { once: true });
        }
        const voteBadge = el('span', {
          class: `tile-vote-badge${isLeader ? ' is-leader-badge' : ''}`,
          hidden: voteCount <= 0
        });
        renderVoteBadgeInner(voteBadge, voteCount, isLeader);
        if (cardUrl) {
          return el('button', {
            type: 'button',
            class: `game-card as-press has-art ${voteCount > 0 ? 'has-votes' : ''} ${isSel ? 'selected is-selected' : ''} ${isLeader ? 'is-vote-leader' : ''}`.trim(),
            dataset: { gameId: id, game: id, style: styleKey },
            'aria-pressed': isSel ? 'true' : 'false',
            onClick: () => onSelect(id)
          },
            el('div', { class: 'game-card-media' },
              artImg,
              id === 'maraton' ? el('span', { class: 'game-card-badge is-new', text: badgeText }) : null,
              voteBadge,
              el('div', { class: 'game-card-art-scrim', 'aria-hidden': 'true' }),
              buildLobbyTitleLogo(id, title, compactPhone ? 'is-phone-grid-logo' : '')
            )
          );
        }
        return el('button', {
          type: 'button',
          class: `game-card as-press ${voteCount > 0 ? 'has-votes' : ''} ${isSel ? 'selected is-selected' : ''} ${isLeader ? 'is-vote-leader' : ''}`.trim(),
          dataset: { gameId: id, game: id, style: styleKey },
          'aria-pressed': isSel ? 'true' : 'false',
          onClick: () => onSelect(id)
        },
          el('div', { class: 'game-card-head' },
            el('span', { class: 'game-card-icon-box', 'aria-hidden': 'true' }, gameIconSvg(id)),
            id === 'maraton' ? el('span', { class: 'game-card-badge is-new', text: badgeText }) : null,
            voteBadge
          ),
          el('div', { class: 'game-card-body' },
            buildLobbyTitleLogo(id, title, compactPhone ? 'is-phone-row' : '')
          )
        );
      })
    );
  }

  function buildPodiumEmblemSvg(rank) {
    const base = {
      viewBox: '0 0 64 64',
      class: 'podium-emblem-svg',
      'aria-hidden': 'true'
    };
    if (rank === 1) {
      // Bold geometric Gold/Marigold Crown on dark ink contour
      return svgEl('svg', base,
        svgEl('polygon', {
          points: '10,48 6,20 22,32 32,12 42,32 58,20 54,48',
          fill: '#f6f1e7',
          stroke: '#070606',
          'stroke-width': 4.5,
          'stroke-linejoin': 'round'
        }),
        svgEl('rect', {
          x: 11, y: 42, width: 42, height: 10, rx: 2,
          fill: '#070606'
        }),
        svgEl('rect', {
          x: 15, y: 45, width: 34, height: 4, rx: 1,
          fill: '#f7b731'
        }),
        svgEl('polygon', {
          points: '32,23 37,31 32,39 27,31',
          fill: '#d4ff3f',
          stroke: '#070606',
          'stroke-width': 2.5,
          'stroke-linejoin': 'round'
        }),
        svgEl('circle', { cx: 18, cy: 33, r: 3.5, fill: '#f04e23', stroke: '#070606', 'stroke-width': 2 }),
        svgEl('circle', { cx: 46, cy: 33, r: 3.5, fill: '#f04e23', stroke: '#070606', 'stroke-width': 2 }),
        svgEl('circle', { cx: 32, cy: 11, r: 4, fill: '#f7b731', stroke: '#070606', 'stroke-width': 2.5 }),
        svgEl('circle', { cx: 6, cy: 19, r: 3.5, fill: '#f7b731', stroke: '#070606', 'stroke-width': 2.5 }),
        svgEl('circle', { cx: 58, cy: 19, r: 3.5, fill: '#f7b731', stroke: '#070606', 'stroke-width': 2.5 })
      );
    }
    if (rank === 2) {
      // Crisp Bone-Cream/Silver Star-Ribbon Emblem inside a dark ink disc (high contrast on #d4ff3f)
      return svgEl('svg', base,
        svgEl('polygon', {
          points: '22,38 14,58 24,53 28,59 32,42',
          fill: '#070606'
        }),
        svgEl('polygon', {
          points: '42,38 50,58 40,53 36,59 32,42',
          fill: '#070606'
        }),
        svgEl('polygon', {
          points: '23,41 18,53 24,50 26,54 30,42',
          fill: '#e4ddd0'
        }),
        svgEl('polygon', {
          points: '41,41 46,53 40,50 38,54 34,42',
          fill: '#e4ddd0'
        }),
        svgEl('circle', {
          cx: 32, cy: 26, r: 19,
          fill: '#070606',
          stroke: '#f6f1e7',
          'stroke-width': 3
        }),
        svgEl('circle', {
          cx: 32, cy: 26, r: 14,
          fill: 'none',
          stroke: '#8c8273',
          'stroke-width': 1.5
        }),
        svgEl('polygon', {
          points: '32,12 35.6,21.1 45.3,21.7 37.8,28 40.2,37.4 32,32.1 23.8,37.4 26.2,28 18.7,21.7 28.4,21.1',
          fill: '#f6f1e7',
          stroke: '#070606',
          'stroke-width': 1.5,
          'stroke-linejoin': 'round'
        }),
        svgEl('circle', { cx: 32, cy: 26, r: 3.6, fill: '#070606' })
      );
    }
    // Rank 3: Bold Bronze/Bone Shield Emblem (high contrast on #f04e23)
    return svgEl('svg', base,
      svgEl('path', {
        d: 'M32 6L52 13v19c0 12.5-8.4 21.8-20 26-11.6-4.2-20-13.5-20-26V13L32 6z',
        fill: '#070606',
        stroke: '#f6f1e7',
        'stroke-width': 2.5,
        'stroke-linejoin': 'round'
      }),
      svgEl('path', {
        d: 'M32 11.5L47 16.8v14.8c0 9.6-6.2 17-15 20.4-8.8-3.4-15-10.8-15-20.4V16.8L32 11.5z',
        fill: '#c97a3a'
      }),
      svgEl('path', {
        d: 'M17 20h30v14H17z',
        fill: '#f6f1e7'
      }),
      svgEl('polygon', {
        points: '32,37 39,42 32,49 25,42',
        fill: '#f6f1e7',
        stroke: '#070606',
        'stroke-width': 2,
        'stroke-linejoin': 'round'
      }),
      svgEl('text', {
        x: 32, y: 31.8,
        'text-anchor': 'middle',
        fill: '#070606',
        'font-family': 'Arial Black, Helvetica Neue, sans-serif',
        'font-size': 14,
        'font-weight': 900
      }, '3')
    );
  }

  function buildWaitingStampSvg() {
    // Editorial ink-pen / broadcast signal badge
    return svgEl('svg', {
      viewBox: '0 0 64 64',
      class: 'broadcast-stamp-svg',
      'aria-hidden': 'true'
    },
      svgEl('rect', { x: 10, y: 10, width: 48, height: 48, rx: 8, fill: '#070606' }),
      svgEl('rect', {
        x: 6, y: 6, width: 48, height: 48, rx: 8,
        fill: '#f6f1e7',
        stroke: '#070606',
        'stroke-width': 3.5
      }),
      svgEl('rect', { x: 11, y: 11, width: 38, height: 38, rx: 4, fill: '#1b1917' }),
      // Signal arcs top-left
      svgEl('path', {
        d: 'M16 24a8 8 0 0 1 8-8',
        fill: 'none', stroke: '#d4ff3f', 'stroke-width': 3, 'stroke-linecap': 'round'
      }),
      svgEl('path', {
        d: 'M16 30a14 14 0 0 1 14-14',
        fill: 'none', stroke: '#f7b731', 'stroke-width': 2.5, 'stroke-linecap': 'round'
      }),
      // Baseline ink stroke
      svgEl('path', {
        d: 'M16 42h16',
        fill: 'none', stroke: '#d4ff3f', 'stroke-width': 3.5, 'stroke-linecap': 'round'
      }),
      // Editorial nib pen
      svgEl('polygon', {
        points: '23,41 26,31 41,16 48,23 33,38',
        fill: '#f04e23',
        stroke: '#f6f1e7',
        'stroke-width': 2.2,
        'stroke-linejoin': 'round'
      }),
      svgEl('line', { x1: 37, y1: 20, x2: 44, y2: 27, stroke: '#070606', 'stroke-width': 2.5 })
    );
  }

  function buildSubmittedStampSvg() {
    // Bold broadcast-stamped checkmark seal
    return svgEl('svg', {
      viewBox: '0 0 64 64',
      class: 'broadcast-stamp-svg',
      'aria-hidden': 'true'
    },
      svgEl('polygon', {
        points: '22,9 46,9 59,22 59,46 46,59 22,59 9,46 9,22',
        fill: '#070606'
      }),
      svgEl('polygon', {
        points: '19,6 43,6 56,19 56,43 43,56 19,56 6,43 6,19',
        fill: '#d4ff3f',
        stroke: '#070606',
        'stroke-width': 3.5,
        'stroke-linejoin': 'round'
      }),
      svgEl('polygon', {
        points: '21,11 41,11 51,21 51,41 41,51 21,51 11,41 11,21',
        fill: 'none',
        stroke: '#070606',
        'stroke-width': 2,
        'stroke-dasharray': '4 3'
      }),
      svgEl('polyline', {
        points: '19,31 28,40 44,22',
        fill: 'none',
        stroke: '#070606',
        'stroke-width': 7,
        'stroke-linecap': 'square',
        'stroke-linejoin': 'miter'
      })
    );
  }

  function buildCornerBurstSvg(posClass, primaryFill, accentFill) {
    return svgEl('svg', {
      viewBox: '0 0 80 80',
      class: `gameover-burst as-svg-burst ${posClass}`,
      'aria-hidden': 'true'
    },
      svgEl('polygon', {
        points: '40,4 47,26 69,14 55,33 76,40 55,47 69,66 47,54 40,76 33,54 11,66 25,47 4,40 25,33 11,14 33,26',
        fill: primaryFill,
        stroke: '#070606',
        'stroke-width': 3,
        'stroke-linejoin': 'round'
      }),
      svgEl('polygon', {
        points: '40,25 49,40 40,55 31,40',
        fill: accentFill,
        stroke: '#070606',
        'stroke-width': 2.5,
        'stroke-linejoin': 'round'
      })
    );
  }
  const HOST_QUIPS = {
    en: {
      quip_clash: {
        write: ['Sharp punchlines beat safe answers.', 'Make the couch gasp (or snort).', 'No dad jokes… unless they slap.'],
        vote: ['Only one quip gets the crown.', 'Vote funny, not for your roommate.', 'Two answers enter. One wins glory.'],
        reveal: ['The living room has spoken!', 'Put that quote on a fridge magnet.', 'Cue the dramatic sitcom applause!']
      },
      bluffalo: {
        write: ['Lie like a confident uncle.', 'Weirdly specific beats wildly silly.', 'Sell the bluff. Don’t blink.'],
        vote: ['Trust nobody. Especially your bestie.', 'One tile is real. The rest are pure chaos.', 'Channel your inner trivia detective.'],
        reveal: ['Truth hits harder than a plot twist!', 'Bravo to whoever fooled the room!', 'Someone deserves an Oscar for that lie.']
      },
      doodle_duel: {
        draw_champ: ['Bold lines beat museum shading.', 'Stick figures fight with heart!', 'Draw a legend before time runs out.'],
        draw_challenger: ['Counter-sketch time. Get weird.', 'Big arms, tiny hat, instant victory.', 'Unleash your inner napkin artist!'],
        vote: ['Judge art, lore, and raw chaotic vibes.', 'Who survives five seconds in the ring?'],
        reveal: ['Ding ding! Ring the imaginary bell!', 'Frame that doodle immediately.']
      },
      vibe_scale: {
        create: ['One razor-sharp clue. Zero rambling.', 'Hit the sweet spot, win the hearts.'],
        guess: ['Read the author’s mind… gently.', 'Not too hot, not too cold. Dial it in!'],
        reveal: ['Science! Precision! Pure living-room telepathy.', 'Close counts in vibes and horseshoes.']
      },
      slide_sabotage: {
        pick_title: ['Bold talk titles win confused applause.', 'Speak like a CEO who skimmed the deck.'],
        present: ['Act confident! The chart is totally real.', 'Point at the slide like it explains everything.', 'Audience: smash Cheer or Groan!'],
        awards: ['Who earned the Golden Laser Pointer?']
      },
      clue_babble: {
        describe: ['No talking! Let the word magnets cook.', 'Every weird tile tells a story.', 'Type fast before someone snipes it!'],
        reveal: ['Mystery cracked! Roll the credits.']
      },
      flea_market: {
        shop: ['One person’s junk is another’s goldmine.', 'Haggle hard. Keep a straight face.'],
        pitch: ['Call it “vintage” and double the price.', 'Add drama. Invent a royal backstory!'],
        vote: ['Whose cardboard box feels priceless?'],
        reveal: ['Sold to the boldest storyteller!']
      },
      housemate_chaos: {
        write: ['Stay in character. Stir polite drama.', 'The confession cam catches everything.'],
        vote: ['Keep the laughs or stir the plot?', 'Hand out a Bravo with dramatic flair.'],
        boomerang: ['And just like that… plot twist!', 'Reality TV never lets you rest.']
      },
      sort_sprint: {
        place: ['Trust the gut. Check the conveyor!', 'One sneaky rank can flip the streak.'],
        reveal: ['Inspecting the lineup… hold your breath!']
      },
      chores_from_hell: {
        day: ['Teamwork makes the dream work… mostly.', 'Watch that greedy bonus button.'],
        day_summary: ['Another day, another laundry miracle.']
      },
      dream_deck: {
        clue: ['Not too obvious. Not too ghostly.', 'Follow the moonlit thread…'],
        decoy: ['Pick the card that tricks one friend.'],
        vote: ['Follow your intuition across the velvet.'],
        reveal: ['Every dream leaves a clue behind.']
      },
      maraton: {
        pick_cat: ['Pick your best turf — or dare a 3-star sprint!', 'La Ignorancia never stops jogging.'],
        answer: ['Go solo for +2 km, or take options for +1!', 'Trust the memory before peaking at A/B/C/D!'],
        steal: ['Buzz fast! One km is up for grabs!', 'Steal the spotlight before Ignorancia scores!'],
        reveal: ['Every kilometer counts on the road to 42!', 'Verified trivia keeps the crown honest.']
      },
      default: {
        any: ['Warm up those thumbs — game night is live!', 'Snacks recommended. Honesty optional.', 'Great vibes detected in the living room.']
      }
    },
    es: {
      quip_clash: {
        write: ['El chiste más filoso se lleva el aplauso.', 'Haz reír a toda la sala.', 'Vale humor absurdo de sobremesa.'],
        vote: ['Solo un remate se lleva la corona.', 'Vota con risa, no por compromiso.', 'Dos respuestas entran. Una triunfa.'],
        reveal: ['¡La sala ha dictado sentencia!', 'Esa frase merece ir en el refri.', '¡Aplausos de comedia en vivo!']
      },
      bluffalo: {
        write: ['Miente con cara de tío seguro.', 'Lo raro y específico engaña mejor.', 'Vende tu trampa sin parpadear.'],
        vote: ['No confíes ni en tu mejor amigo.', 'Solo una es verdad. El resto es humo.', 'Saca tu lupa de detective.'],
        reveal: ['¡La verdad pega más fuerte que el chisme!', '¡Óscar para quien engañó a todos!']
      },
      doodle_duel: {
        draw_champ: ['Los monitos de palito pelean con alma.', 'Trazo firme y cero pena.'],
        draw_challenger: ['¡Dibuja el contraataque más loco!', 'Brazos grandes y sombrero chico = victoria.'],
        vote: ['Juzga arte, lore y pura vibra caótica.', '¿Quién aguanta tres segundos en el ring?'],
        reveal: ['¡Campanazo final! Qué joya de garabato.']
      },
      vibe_scale: {
        create: ['Una pista fina. Cero rodeos.', 'Apunta justo al centro mental.'],
        guess: ['Lee la mente del autor con calma.', 'Ni tan frío ni tan pasado. ¡Ajusta la aguja!'],
        reveal: ['¡Telepatía de sala en vivo!', 'En vibras casi siempre cuenta acercarse.']
      },
      slide_sabotage: {
        pick_title: ['Habla como experto que no leyó el archivo.', 'Título audaz, cara seria.'],
        present: ['¡Finge seguridad! La gráfica es “real”.', 'Público: ¡lluvia de aplausos o abucheos!'],
        awards: ['¿Quién se ganó el apuntador láser de oro?']
      },
      clue_babble: {
        describe: ['¡Sin hablar! Que los imanes digan todo.', '¡Adivina rápido antes que te ganen!'],
        reveal: ['¡Misterio resuelto!']
      },
      flea_market: {
        shop: ['Cháchara ajena, tesoro propio.', 'Regatea duro con cara de póker.'],
        pitch: ['Dile “vintage” y súbele el precio.', 'Invéntale una historia de la realeza.'],
        vote: ['¿Qué caja de cartón sí comprarías?'],
        reveal: ['¡Vendido al mejor vendedor del tianguis!']
      },
      housemate_chaos: {
        write: ['Quédate en papel. Mete drama sabroso.', 'La cámara del confesionario lo ve todo.'],
        vote: ['¿Drama o lealtad? Decide ya.'],
        boomerang: ['¡Giro digno de telenovela estelar!']
      },
      sort_sprint: {
        place: ['Confía en tu instinto. ¡Revisa la banda!', 'Un solo lugar mueve toda la racha.'],
        reveal: ['¡Revisando el orden en la fábrica!']
      },
      chores_from_hell: {
        day: ['El equipo limpia junto… casi siempre.', 'Ojo con el botón egoísta.'],
        day_summary: ['Sobrevivimos otro día de quehaceres.']
      },
      dream_deck: {
        clue: ['Ni muy obvia ni muy críptica.', 'Sigue el hilo lunar…'],
        decoy: ['Elige la carta que confunda a alguien.'],
        vote: ['Deja que tu instinto elija en el terciopelo.'],
        reveal: ['Cada sueño deja su señal.']
      },
      maraton: {
        pick_cat: ['¡Elige tu fuerte o arriésgate en 3 estrellas!', 'La Ignorancia no se detiene nunca.'],
        answer: ['¡Solo vale +2 km, o pide opciones por +1!', '¡Confía en tu memoria antes de ver A/B/C/D!'],
        steal: ['¡Roba rápido antes que La Ignorancia avance!', '¡1 km gratis para el más veloz!'],
        reveal: ['¡Cada kilómetro cuenta rumbo a los 42!', 'Datos verificados para jugar con orgullo.']
      },
      default: {
        any: ['¡Calienten pulgares, arrancó la noche de juegos!', 'Botana recomendada. Sinceridad opcional.', 'Buena vibra detectada en la sala.']
      }
    }
  };

  function prefersReducedMotion() {
    try { return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
  }

  function getHostQuip(gid, ph, round) {
    const langPack = HOST_QUIPS[app.lang === 'es' ? 'es' : 'en'];
    const gamePack = langPack[gid] || langPack.default;
    const list = asArr(gamePack[ph]).length ? gamePack[ph] : (asArr(gamePack.any).length ? gamePack.any : langPack.default.any);
    const seedKey = `${gid}|${ph}`;
    let h = 0;
    for (let i = 0; i < seedKey.length; i++) h = (h * 31 + seedKey.charCodeAt(i)) >>> 0;
    return asStr(list[(h + Math.max(0, asNum(round, 1))) % list.length]);
  }

  function buildHostMicSvg() {
    return svgEl('svg', {
      viewBox: '0 0 24 24', width: 18, height: 18, class: 'host-quip-mic-svg',
      fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'
    },
      svgEl('rect', { x: 9, y: 2.5, width: 6, height: 11, rx: 3, fill: 'currentColor', 'fill-opacity': 0.18 }),
      svgEl('path', { d: 'M5.5 11a6.5 6.5 0 0 0 13 0' }),
      svgEl('line', { x1: 12, y1: 17.5, x2: 12, y2: 21 }),
      svgEl('line', { x1: 8.5, y1: 21, x2: 15.5, y2: 21 }),
      svgEl('path', { d: 'M2.5 8.5a4 4 0 0 0 0 5M21.5 8.5a4 4 0 0 1 0 5', opacity: 0.72 })
    );
  }

  function buildHostQuipBubble(gid, ph, round) {
    const text = getHostQuip(gid, ph, round);
    if (!text) return null;
    return el('div', { class: 'host-quip-bubble', 'aria-live': 'off' },
      el('span', { class: 'host-quip-icon', 'aria-hidden': 'true' }, buildHostMicSvg()),
      el('span', { class: 'host-quip-text', text })
    );
  }

  function spawnBurstParticles(kind, targetId = 'tv-fx-layer') {
    if (prefersReducedMotion()) return;
    const layer = document.getElementById(targetId);
    if (!layer) return;
    if (kind === 'cheer' || kind === 'groan') {
      const iconName = kind === 'cheer' ? 'cheer' : 'groan';
      const spawned = [];
      for (let i = 0; i < 4; i++) {
        const node = el('span', {
          class: `fx-react-float ${kind === 'cheer' ? 'is-cheer' : 'is-groan'}`, 'aria-hidden': 'true',
          style: {
            '--fx-x': `${(18 + Math.random() * 64).toFixed(1)}%`,
            '--fx-dx': `${Math.round((Math.random() - 0.5) * 56)}px`,
            '--fx-dur': `${860 + Math.round(Math.random() * 260)}ms`,
            '--fx-delay': `${i * 55}ms`
          }
        }, iconSvg(iconName, { size: 28 }));
        layer.appendChild(node);
        spawned.push(node);
      }
      window.setTimeout(() => spawned.forEach((n) => n.remove()), 1200);
      return;
    }
    const palette = [
      { cls: 'is-gold', color: '#ffd23f' }, { cls: 'is-coral', color: '#ff4f6d' },
      { cls: 'is-cyan', color: '#22d3ee' }, { cls: 'is-lime', color: '#4ade80' }, { cls: 'is-cream', color: '#fff8ea' }
    ];
    const count = (kind === 'gameover' || kind === 'sweep' || kind === 'underdog') ? 24 : 18;
    const spawned = [];
    for (let i = 0; i < count; i++) {
      const isRound = i % 4 === 0;
      const swatch = palette[i % palette.length];
      const node = el('span', {
        class: `fx-confetti ${swatch.cls} ${isRound ? 'is-round' : 'is-strip'}`, 'aria-hidden': 'true',
        style: {
          '--fx-x': `${Math.max(4, Math.min(96, 6 + (i / count) * 88 + (Math.random() - 0.5) * 6)).toFixed(1)}%`,
          '--fx-size': `${isRound ? (10 + (i % 3) * 2) : (11 + (i % 4) * 2)}px`,
          '--fx-color': swatch.color,
          '--fx-dx': `${Math.round((Math.random() - 0.5) * 180)}px`,
          '--fx-dy': `${240 + Math.round(Math.random() * 260)}px`,
          '--fx-rot': `${Math.round((Math.random() - 0.5) * 540)}deg`,
          '--fx-dur': `${820 + Math.round(Math.random() * 320)}ms`,
          '--fx-delay': `${Math.round(Math.random() * 180)}ms`
        }
      });
      layer.appendChild(node);
      spawned.push(node);
    }
    window.setTimeout(() => spawned.forEach((n) => n.remove()), 1200);
  }

  function triggerStageStinger(gid, ph, st) {
    if (ROLE !== 'tv') return;
    const v = (st && st.view) || {};
    const dedupKey = `${app.room}|${gid}|${ph}|${st.round ?? ''}|${v.turn ?? ''}|${v.cursor ?? ''}|${v.slide_num ?? ''}|${v.day_num ?? ''}|${v.episode ?? ''}|${v.is_sweep ? 1 : 0}|${v.underdog_won ? 1 : 0}|${asStr(v.outcome)}`;
    if (dedupKey === app.lastStingerKey) return;
    app.lastStingerKey = dedupKey;
    if (ph === 'lobby' || gid === 'lobby' || prefersReducedMotion()) return;

    const es = app.lang === 'es';
    let label = ''; let variant = ''; let burstKind = '';
    if (gid === 'maraton' && ph === 'steal') { label = es ? '¡ROBO ABIERTO!' : 'STEAL OPEN!'; variant = 'is-vote'; }
    else if (gid === 'maraton' && ph === 'reveal') {
      const out = asStr(v.outcome);
      if (out === 'solo_hit') { label = es ? '¡SOLO +2 km!' : 'SOLO +2 km!'; variant = 'is-sweep'; burstKind = 'sweep'; }
      else if (out === 'choice_hit') { label = es ? '¡ACIERTO +1!' : 'CORRECT +1!'; variant = 'is-sweet'; burstKind = 'confetti'; }
      else if (out === 'stolen') { label = es ? '¡ROBO +1!' : 'STOLEN +1!'; variant = 'is-underdog'; burstKind = 'underdog'; }
      else { label = es ? '¡LA IGNORANCIA!' : 'IGNORANCIA!'; variant = 'is-underdog'; }
    } else if (gid === 'quip_clash' && ph === 'reveal' && v.is_sweep) { label = es ? '¡ARRASA!' : 'QUIP SWEEP!'; variant = 'is-sweep'; burstKind = 'sweep'; }
    else if (gid === 'doodle_duel' && ph === 'reveal' && v.underdog_won) { label = es ? '¡BATACAZO!' : 'UNDERDOG!'; variant = 'is-underdog'; burstKind = 'underdog'; }
    else if (gid === 'dream_deck' && ph === 'reveal' && asStr(v.outcome) === 'sweet') { label = es ? '¡EN EL CLAVO!' : 'SWEET SPOT!'; variant = 'is-sweet'; burstKind = 'confetti'; }
    else if (ph === 'vote') {
      const vl = { quip_clash: es ? '¡A VOTAR!' : 'VOTE NOW!', bluffalo: es ? '¡CAZA LA VERDAD!' : 'SPOT THE TRUTH!', doodle_duel: es ? '¡A PELEAR!' : 'DUEL TIME!', flea_market: es ? '¡A LA UNA!' : 'BID NOW!', housemate_chaos: es ? '¡VOTO DRAMA!' : 'CHAOS VOTE!', dream_deck: es ? '¿CUÁL SUEÑO?' : 'WHICH DREAM?' };
      label = vl[gid] || (es ? '¡A VOTAR!' : 'VOTE NOW!'); variant = 'is-vote';
    } else if (ph === 'reveal') {
      const rl = { quip_clash: es ? '¡VEREDICTO!' : 'THE VERDICT!', bluffalo: es ? '¡LA VERDAD!' : 'TRUTH OUT!', doodle_duel: es ? '¡GANADOR!' : 'WINNER!', vibe_scale: es ? '¡DIANA!' : 'NEEDLE DROP!', clue_babble: es ? '¡REVELADO!' : 'SECRET OUT!', flea_market: es ? '¡VENDIDO!' : 'SOLD!', sort_sprint: es ? '¡A REVISAR!' : 'LINEUP CHECK!', dream_deck: es ? '¡REVELACIÓN!' : 'DREAM REVEAL!' };
      label = rl[gid] || (es ? '¡REVELACIÓN!' : 'REVEAL!'); variant = 'is-reveal'; burstKind = 'confetti';
    } else if (ph === 'boomerang') { label = es ? '¡GIRO LOCO!' : 'PLOT TWIST!'; variant = 'is-boomerang'; burstKind = 'confetti'; }
    else if (ph === 'day_summary') { label = v.survived ? (es ? '¡SOBREVIVIMOS!' : 'SURVIVED!') : (es ? '¡COLAPSO!' : 'MELTDOWN!'); variant = v.survived ? 'is-sweet' : 'is-underdog'; if (v.survived) burstKind = 'confetti'; }
    else if (ph === 'awards') { label = es ? '¡PREMIOS!' : 'AWARDS!'; variant = 'is-reveal'; burstKind = 'confetti'; }
    else if (ph === 'gameover') {
      label = (gid === 'maraton' && v.ignorancia_won) ? (es ? '¡LA IGNORANCIA!' : 'IGNORANCIA WINS!') : (es ? '¡CAMPEÓN!' : 'CHAMPION!');
      variant = (gid === 'maraton' && v.ignorancia_won) ? 'is-underdog' : 'is-gameover';
      burstKind = (gid === 'maraton' && v.ignorancia_won) ? '' : 'gameover';
    }
    if (!label) return;
    if (burstKind) spawnBurstParticles(burstKind, 'tv-fx-layer');
    const host = document.getElementById('tv-stage-stinger');
    if (!host) return;
    if (app.stingerTimer) { clearTimeout(app.stingerTimer); app.stingerTimer = null; }
    const banner = el('div', { class: `stinger-banner ${variant}`, dataset: { game: gid, phase: ph } }, el('span', { class: 'stinger-text', text: label }));
    replaceChildrenSafe(host, banner);
    app.stingerTimer = window.setTimeout(() => { if (banner.parentNode === host) banner.remove(); app.stingerTimer = null; }, 850);
  }

  function vibeAngle(val, minS, maxS) {
    const span = Math.max(1, maxS - minS);
    return -86 + ((Math.max(minS, Math.min(maxS, asNum(val, minS))) - minS) / span) * 172;
  }

  function updateVibeDialNeedle(svgNode, value, minS, maxS, opts = null) {
    if (!svgNode) return;
    const angle = vibeAngle(value, minS, maxS);
    const needle = svgNode.querySelector('.vs-dial-needle');
    if (needle) {
      needle.setAttribute('transform', `rotate(${angle.toFixed(2)})`);
      needle.dataset.angle = angle.toFixed(2);
      needle.dataset.value = String(value);
      if (opts && typeof opts.trembling === 'boolean') {
        needle.classList.toggle('is-trembling', opts.trembling);
      }
    }
  }

  function buildVibeDialSvg(value, minS, maxS, targetVal = null, opts = null) {
    const cx = 160;
    const cy = 152;
    const r = 114;
    const polar = (deg, radOverride = r) => {
      const rad = (deg - 90) * Math.PI / 180;
      return [cx + radOverride * Math.cos(rad), cy + radOverride * Math.sin(rad)];
    };
    const arcPath = (d1, d2, radOverride = r) => {
      const a = Math.max(-88, Math.min(88, d1));
      const b = Math.max(-88, Math.min(88, d2));
      if (b <= a) return '';
      const [x1, y1] = polar(a, radOverride);
      const [x2, y2] = polar(b, radOverride);
      return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${radOverride} ${radOverride} 0 ${(b - a) > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    };

    const hasTarget = targetVal !== null && targetVal !== undefined;
    const centerDeg = hasTarget ? vibeAngle(targetVal, minS, maxS) : 0;
    const gradId = `vs-spectrum-${hasTarget ? 't' : 'n'}-${minS}-${maxS}`;
    const brassGradId = 'vs-brass-pin-grad';

    // Crisp major/minor ticks along the chalk arc
    const span = Math.max(1, maxS - minS);
    const isHundredScale = maxS === 100 && minS === 0;
    const majorCount = isHundredScale ? 4 : Math.min(9, Math.max(2, span));
    const totalTicks = isHundredScale ? 20 : majorCount;
    const ticks = [];
    const labels = [];
    for (let i = 0; i <= totalTicks; i++) {
      const frac = i / totalTicks;
      const deg = -86 + frac * 172;
      const isMajor = isHundredScale ? (i % 5 === 0) : true;
      const rIn = isMajor ? r - 20 : r - 13;
      const rOut = r - 6;
      const [x1, y1] = polar(deg, rIn);
      const [x2, y2] = polar(deg, rOut);
      ticks.push(svgEl('line', {
        x1: x1.toFixed(1), y1: y1.toFixed(1),
        x2: x2.toFixed(1), y2: y2.toFixed(1),
        stroke: isMajor ? '#f4f7f2' : 'rgba(244,247,242,0.52)',
        'stroke-width': isMajor ? 2.8 : 1.5,
        'stroke-linecap': 'round'
      }));
      const shouldLabel = isHundredScale ? (i % 5 === 0) : (span <= 10 || i === 0 || i === totalTicks || i === Math.floor(totalTicks / 2));
      if (isMajor && shouldLabel) {
        const valLabel = Math.round(minS + frac * span);
        const [lxBase, lyBase] = polar(deg, r - 35);
        const lx = i === 0 ? lxBase + 6 : (i === totalTicks ? lxBase - 6 : lxBase);
        const ly = (i === 0 || i === totalTicks) ? lyBase - 7 : lyBase;
        labels.push(svgEl('text', {
          x: lx.toFixed(1), y: (ly + 4).toFixed(1),
          'text-anchor': 'middle',
          fill: 'rgba(244,247,242,0.9)',
          'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace',
          'font-size': span <= 10 && !isHundredScale ? 11.5 : 12,
          'font-weight': 800
        }, String(valLabel)));
      }
    }

    const angle = vibeAngle(value, minS, maxS);
    const isTrembling = Boolean(opts && (opts.trembling || opts.phase === 'guess'));
    const dialChildren = [
      svgEl('defs', {},
        svgEl('linearGradient', { id: gradId, x1: '0%', y1: '50%', x2: '100%', y2: '50%' },
          svgEl('stop', { offset: '0%', 'stop-color': '#38bdf8' }),
          svgEl('stop', { offset: '28%', 'stop-color': '#2dd4bf' }),
          svgEl('stop', { offset: '52%', 'stop-color': '#fde047' }),
          svgEl('stop', { offset: '78%', 'stop-color': '#fb923c' }),
          svgEl('stop', { offset: '100%', 'stop-color': '#fb7185' })
        ),
        svgEl('radialGradient', { id: brassGradId, cx: '38%', cy: '32%', r: '68%' },
          svgEl('stop', { offset: '0%', 'stop-color': '#fef08a' }),
          svgEl('stop', { offset: '58%', 'stop-color': '#d4a24c' }),
          svgEl('stop', { offset: '100%', 'stop-color': '#7c5317' })
        )
      ),
      // Vivid warm-to-cool spectrum band (box-free floating on chalkboard)
      svgEl('path', {
        d: arcPath(-88, 88, r + 4),
        fill: 'none',
        stroke: `url(#${gradId})`,
        'stroke-width': 18,
        'stroke-linecap': 'round',
        opacity: 0.92
      })
    ];

    if (hasTarget) {
      const targetZones = [
        { d1: centerDeg - 30, d2: centerDeg + 30, stroke: '#f04e23', w: 20, op: 0.86 },
        { d1: centerDeg - 18, d2: centerDeg + 18, stroke: '#f7b731', w: 20, op: 0.94 },
        { d1: centerDeg - 7.5, d2: centerDeg + 7.5, stroke: '#22c55e', w: 20, op: 1 }
      ];
      targetZones.forEach((z) => {
        const d = arcPath(z.d1, z.d2, r + 4);
        if (d) {
          dialChildren.push(svgEl('path', { d, fill: 'none', stroke: z.stroke, 'stroke-width': z.w, 'stroke-linecap': 'butt', opacity: z.op }));
        }
      });
    }

    // Crisp chalk-white semi-circle guide arcs & baseline rule
    dialChildren.push(
      svgEl('path', {
        d: arcPath(-88, 88, r + 15),
        fill: 'none',
        stroke: '#f4f7f2',
        'stroke-width': 2.6,
        'stroke-linecap': 'round',
        opacity: 0.94
      }),
      svgEl('path', {
        d: arcPath(-86, 86, r - 6),
        fill: 'none',
        stroke: 'rgba(244,247,242,0.58)',
        'stroke-width': 1.6,
        'stroke-dasharray': '5 5'
      }),
      svgEl('line', {
        x1: 30, y1: cy, x2: 290, y2: cy,
        stroke: 'rgba(244,247,242,0.72)',
        'stroke-width': 2.4,
        'stroke-linecap': 'round'
      }),
      ...ticks,
      ...labels
    );

    if (opts && Array.isArray(opts.guesses) && opts.guesses.length > 0) {
      const dotPalette = ['#38bdf8', '#f472b6', '#a78bfa', '#34d399', '#fb923c', '#facc15', '#22d3ee', '#fb7185'];
      const usedDegs = new Map();
      opts.guesses.forEach((g, idx) => {
        const gv = (g && typeof g === 'object') ? (g.value ?? g.guess ?? g.num) : g;
        if (gv === null || gv === undefined || Number.isNaN(Number(gv))) return;
        const gDeg = vibeAngle(gv, minS, maxS);
        const bucket = Math.round(gDeg / 3);
        const stack = usedDegs.get(bucket) || 0;
        usedDegs.set(bucket, stack + 1);
        const dotR = (r + 4) + stack * 7;
        const [gx, gy] = polar(gDeg, dotR);
        const fill = (g && typeof g === 'object' && g.color) ? asStr(g.color) : dotPalette[idx % dotPalette.length];
        const titleText = (g && typeof g === 'object' && (g.player_name || g.name))
          ? `${asStr(g.player_name || g.name)}: ${gv}`
          : String(gv);
        dialChildren.push(
          svgEl('circle', {
            class: 'vs-dial-guess-dot',
            cx: gx.toFixed(1),
            cy: gy.toFixed(1),
            r: 5.2,
            fill,
            stroke: '#070606',
            'stroke-width': 2
          }, svgEl('title', {}, titleText))
        );
      });
    }

    if (hasTarget) {
      const [tx, ty] = polar(centerDeg, r + 4);
      dialChildren.push(svgEl('circle', {
        cx: tx.toFixed(1), cy: ty.toFixed(1), r: 8,
        fill: '#d4ff3f', stroke: '#070606', 'stroke-width': 2.5
      }));
    }

    // Exact nested (0,0) pivot group so NO browser can drift the rotation center
    dialChildren.push(
      svgEl('g', { class: 'vs-dial-pivot', transform: `translate(${cx} ${cy})` },
        svgEl('g', {
          class: `vs-dial-needle${isTrembling ? ' is-trembling' : ''}`,
          transform: `rotate(${angle.toFixed(2)})`,
          'data-angle': angle.toFixed(2),
          'data-value': String(value)
        },
          svgEl('g', { class: 'vs-dial-needle-body' },
            svgEl('polygon', {
              points: '-5,0 0,-116 5,0',
              fill: '#ff5e4d',
              stroke: '#070606',
              'stroke-width': 2.2,
              'stroke-linejoin': 'round'
            }),
            svgEl('line', {
              x1: 0, y1: -16, x2: 0, y2: -104,
              stroke: '#fff8ea',
              'stroke-width': 1.4,
              opacity: 0.78
            })
          )
        )
      ),
      // Brass pivot pin at (160, 152)
      svgEl('circle', { cx, cy, r: 13, fill: `url(#${brassGradId})`, stroke: '#070606', 'stroke-width': 3 }),
      svgEl('circle', { cx, cy, r: 4.5, fill: '#2c1e0a' })
    );

    return svgEl('svg', {
      viewBox: '0 0 320 175',
      class: 'vs-dial-svg',
      role: 'img',
      'aria-label': hasTarget ? `Vibe dial targeting ${asNum(targetVal)} on scale ${minS} to ${maxS}` : `Vibe dial at ${asNum(value)} on scale ${minS} to ${maxS}`
    }, ...dialChildren);
  }

  function formatBluffaloPromptNodes(text) {
    const parts = asStr(text).split(/(_{2,})/g);
    const out = [];
    for (const seg of parts) {
      if (!seg) continue;
      out.push(/^_{2,}$/.test(seg) ? el('span', { class: 'bf-blank-slot', text: '_____' }) : seg);
    }
    return out.length ? out : [''];
  }

  function animateScoreTick(node, val, prefix = '+') {
    if (!node) return;
    const target = Math.max(0, Math.round(asNum(val)));
    if (prefersReducedMotion() || target <= 0) { node.textContent = `${prefix}${target}`; return; }
    const start = performance.now();
    const step = (now) => {
      const elapsed = now - start;
      if (elapsed > 16 && !node.isConnected) return;
      const p = Math.min(1, elapsed / 380);
      node.textContent = `${prefix}${Math.round(target * (1 - Math.pow(1 - p, 3)))}`;
      if (p < 1) requestAnimationFrame(step);
      else node.textContent = `${prefix}${target}`;
    };
    requestAnimationFrame(step);
  }

  function buildWaitingProgress(done, total, subtitleText, players, meta = null) {
    const pct = total > 0 ? Math.max(0, Math.min(100, (done / total) * 100)) : 0;
    const qGid = meta && meta.gid ? meta.gid : asStr(app.state && app.state.game_id);
    const qPh = meta && meta.ph ? meta.ph : asStr(app.state && app.state.phase);
    const qRound = meta && meta.round !== undefined ? meta.round : asNum(app.state && app.state.round, 1);
    return el('section', { class: 'card card-accent center-stage' },
      el('div', { class: 'broadcast-stamp-wrap', 'aria-hidden': 'true' }, buildWaitingStampSvg()),
      el('h2', { class: 'stage-title', text: subtitleText }),
      el('div', { class: 'progress-bar-lg', role: 'progressbar', 'aria-valuenow': done, 'aria-valuemin': 0, 'aria-valuemax': total },
        el('div', { class: 'progress-bar-fill', id: 'live-wait-fill', style: { inlineSize: `${pct}%` } })
      ),
      el('div', { class: 'progress-stat', id: 'live-wait-text', text: t('progressCount', { done, total }) }),
      qGid && qGid !== 'lobby' ? buildHostQuipBubble(qGid, qPh, qRound) : null,
      buildPlayerChips(players, true, true)
    );
  }

  function buildScoreboard(st, isGameOver) {
    const v = st.view || {};
    const gid = asStr(st.game_id);
    const standings = asArr(v.standings).length ? asArr(v.standings) : [...asArr(st.players)].sort((a, b) => asNum(b.score) - asNum(a.score)).map((p, i) => ({ ...p, rank: i + 1 }));
    const title = asStr(v.title, isGameOver ? t('gameOverTitle') : t('scoreboardTitle'));
    const winnerName = asStr(v.winner_name, standings[0] ? standings[0].name : '');
    const extraNote = asStr(v.extra_note);
    const me = getMe(st);
    const ignoWon = gid === 'maraton' && isGameOver && Boolean(v.ignorancia_won);
    const unitFmt = (score) => (gid === 'maraton' ? `${asNum(score)} km` : t('pts', { n: asNum(score) }));
    const podiumNodes = [];
    const podiumCount = Math.min(3, standings.length);
    if (podiumCount >= 1) {
      const order = podiumCount === 1 ? [standings[0]] : (podiumCount === 2 ? [standings[1], standings[0]] : [standings[1], standings[0], standings[2]]);
      const ranks = podiumCount === 1 ? [1] : (podiumCount === 2 ? [2, 1] : [2, 1, 3]);
      order.forEach((p, idx) => {
        const rk = ranks[idx];
        podiumNodes.push(
          el('div', { class: `podium-col podium-${rk}`, dataset: { playerId: asStr(p.id || p.player_id) } },
            buildAvatarDot(p, 'avatar-dot-lg'),
            el('div', { class: 'podium-name', text: asStr(p.name) }),
            el('div', { class: 'podium-score', text: gid === 'maraton' ? `${asNum(p.score)} km` : String(asNum(p.score)) }),
            el('div', { class: `podium-pillar as-podium-rise as-podium-${rk}`, 'aria-label': t('rankNum', { r: rk }) }, buildPodiumEmblemSvg(rk))
          )
        );
      });
    }
    const runnerCap = 7;
    const runners = ROLE === 'tv' ? standings.slice(podiumCount, podiumCount + runnerCap) : [];
    const overflowCount = Math.max(0, standings.length - (podiumCount + runnerCap));
    const actions = [];
    if (ROLE === 'player' && isGameOver) {
      actions.push(buildEmoteBar(true));
    }
    if (ROLE === 'player' && me && me.is_vip && isGameOver) {
      actions.push(el('div', { class: 'btn-row', style: { inlineSize: '100%', maxInlineSize: '460px' } },
        el('button', { type: 'button', class: 'btn btn-primary btn-xl', text: t('playAgain'), onClick: () => sendAction('start_game', { game: st.game_id }) }),
        el('button', { type: 'button', class: 'btn btn-secondary btn-xl', text: t('backToLobby'), onClick: () => sendAction('back_to_lobby', {}) })
      ));
    } else if (ROLE === 'player' && me && me.is_vip && !isGameOver) {
      actions.push(el('button', { type: 'button', class: 'btn btn-amber', onClick: () => sendAction('skip_timer', {}) },
        el('span', { class: 'ui-icon-label' }, t('skip'), iconSvg('next', { size: 16 }))
      ));
    }
    const ignoBanner = ignoWon
      ? el('div', { class: 'maraton-igno-victory' },
        el('img', { class: 'maraton-igno-hero-img', src: assetUrl('/maraton_art/ignorancia.svg'), alt: t('maratonIgnorancia'), decoding: 'sync' }),
        el('div', { class: 'maraton-igno-victory-copy' },
          el('span', { class: 'pill pill-coral', text: t('maratonIgnorancia') }),
          el('h2', { class: 'prompt-headline', text: t('maratonIgnoranciaWins') }),
          el('p', { class: 'subtitle', text: `${asNum(v.ignorancia, asNum(v.goal, 42))} / ${asNum(v.goal, 42)} km` })
        )
      )
      : null;
    const listNode = ROLE === 'tv'
      ? (runners.length ? el('div', { class: 'podium-runners' },
        runners.map((p, i) => el('div', { class: 'podium-runner-chip' },
          el('span', { class: 'runner-rank standing-rank', text: t('rankNum', { r: asNum(p.rank, podiumCount + i + 1) }) }),
          buildAvatarDot(p),
          el('span', { class: 'standing-name', text: asStr(p.name) }),
          el('span', { class: 'runner-score standing-score', text: unitFmt(p.score) })
        )),
        overflowCount > 0 ? el('span', { class: 'podium-more-pill', text: t('podiumMore', { n: overflowCount }) }) : null
      ) : null)
      : el('ol', { class: 'standings-list' }, standings.map((p, i) => el('li', { class: 'standing-row' },
        el('span', { class: 'standing-rank', text: t('rankNum', { r: asNum(p.rank, i + 1) }) }),
        buildAvatarDot(p),
        el('span', { class: 'standing-name', text: asStr(p.name) }),
        el('span', { class: 'standing-score', text: unitFmt(p.score) })
      )));
    const podiumAwardsNode = (ROLE === 'tv' && isGameOver) ? buildPodiumAwards(st, standings, ignoWon) : null;
    return el('section', { class: `card scoreboard-card ${ignoWon ? 'card-coral as-stamp is-gameover' : (isGameOver ? 'card-amber as-stamp is-gameover' : 'card-accent as-card-rise')} center-stage` },
      isGameOver && !ignoWon ? buildCornerBurstSvg('is-top-left', '#d4ff3f', '#f04e23') : null,
      isGameOver && !ignoWon ? buildCornerBurstSvg('is-top-right', '#f7b731', '#f6f1e7') : null,
      isGameOver && !ignoWon ? buildSplashBanner('splash_05_champion') : null,
      ignoBanner,
      el('div', { class: 'badge-row' }, el('span', { class: `pill ${ignoWon ? 'pill-coral' : 'pill-amber'}` }, isGameOver ? iconLabel('trophy', t('finaleBadge'), { size: 14 }) : iconLabel('sparkle', t('scoreboardTitle'), { size: 14 }))),
      el('h1', { class: 'stage-title', text: title }),
      isGameOver && !ignoWon && winnerName ? el('p', { class: 'prompt-headline', style: { color: '#d4ff3f' }, text: t('winnerBanner', { name: winnerName }) }) : null,
      extraNote ? el('p', { class: 'subtitle', text: extraNote }) : null,
      podiumNodes.length ? el('div', { class: 'podium-wrap' }, podiumNodes) : null,
      podiumAwardsNode,
      getScalingMode(st) === 'teams' ? buildTeamStandingsGrid(st.players, getTeamCount(st)) : null,
      listNode,
      ...actions
    );
  }

  function buildPhoneSubmittedCard(subtitle = t('watchTv')) {
    return el('section', { class: 'card card-teal center-stage as-stage-enter' },
      el('div', { class: 'broadcast-stamp-wrap as-stamp', 'aria-hidden': 'true' }, buildSubmittedStampSvg()),
      el('h2', { class: 'stage-title', text: t('submitted') }),
      el('p', { class: 'subtitle', text: subtitle })
    );
  }

  /* ------------------------------------------------------------------ */
  /* 9. In-Place Live Patchers (Never Touch Inputs / Canvas!)           */
  /* ------------------------------------------------------------------ */
  function buildPauseIconSvg(size = 15) {
    return svgEl('svg', { viewBox: '0 0 24 24', width: size, height: size, class: 'ui-icon', 'aria-hidden': 'true', focusable: 'false' },
      svgEl('rect', { x: 6, y: 5, width: 4.5, height: 14, rx: 1.5, fill: 'currentColor' }),
      svgEl('rect', { x: 13.5, y: 5, width: 4.5, height: 14, rx: 1.5, fill: 'currentColor' })
    );
  }

  function buildPlayIconSvg(size = 15) {
    return svgEl('svg', { viewBox: '0 0 24 24', width: size, height: size, class: 'ui-icon', 'aria-hidden': 'true', focusable: 'false' },
      svgEl('path', { d: 'M7 5l12 7-12 7V5z', fill: 'currentColor', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linejoin': 'round' })
    );
  }

  function buildGridIconSvg(size = 15) {
    return svgEl('svg', { viewBox: '0 0 24 24', width: size, height: size, class: 'ui-icon', 'aria-hidden': 'true', focusable: 'false' },
      svgEl('rect', { x: 3, y: 4, width: 5, height: 4.5, rx: 1, fill: 'currentColor' }),
      svgEl('rect', { x: 9.5, y: 4, width: 5, height: 4.5, rx: 1, fill: 'currentColor' }),
      svgEl('rect', { x: 16, y: 4, width: 5, height: 4.5, rx: 1, fill: 'currentColor' }),
      svgEl('rect', { x: 3, y: 10, width: 5, height: 4.5, rx: 1, fill: 'currentColor' }),
      svgEl('rect', { x: 9.5, y: 10, width: 5, height: 4.5, rx: 1, fill: 'currentColor' }),
      svgEl('rect', { x: 16, y: 10, width: 5, height: 4.5, rx: 1, fill: 'currentColor' }),
      svgEl('rect', { x: 3, y: 16, width: 5, height: 4.5, rx: 1, fill: 'currentColor' }),
      svgEl('rect', { x: 9.5, y: 16, width: 5, height: 4.5, rx: 1, fill: 'currentColor' }),
      svgEl('rect', { x: 16, y: 16, width: 5, height: 4.5, rx: 1, fill: 'currentColor' })
    );
  }

  function buildShelfIconSvg(size = 15) {
    return svgEl('svg', { viewBox: '0 0 24 24', width: size, height: size, class: 'ui-icon', 'aria-hidden': 'true', focusable: 'false' },
      svgEl('rect', { x: 3, y: 4, width: 18, height: 10, rx: 2, fill: 'currentColor' }),
      svgEl('rect', { x: 3, y: 16, width: 5, height: 4, rx: 1, fill: 'currentColor', opacity: 0.75 }),
      svgEl('rect', { x: 9.5, y: 16, width: 5, height: 4, rx: 1, fill: 'currentColor' }),
      svgEl('rect', { x: 16, y: 16, width: 5, height: 4, rx: 1, fill: 'currentColor', opacity: 0.75 })
    );
  }

  function buildChevronSvg(dir = 'right', size = 18) {
    const d = dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7';
    return svgEl('svg', { viewBox: '0 0 24 24', width: size, height: size, class: 'ui-icon', 'aria-hidden': 'true', focusable: 'false' },
      svgEl('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
    );
  }

  function computeRosterSig(st) {
    const players = asArr(st && st.players);
    const mode = getScalingMode(st);
    const tc = getTeamCount(st);
    return `${app.lang}|${mode}|${tc}|${players.map((p) => `${asStr(p.id || p.name)}:${asStr(p.name)}:${asNum(p.score)}:${p.submitted ? 1 : 0}:${p.is_vip ? 1 : 0}:${p.is_audience ? 1 : 0}:${p.team_idx ?? ''}:${asStr(p.avatar)}:${asStr(p.color)}`).join(';')}`;
  }

  function getPauseInfo(st) {
    const pObj = (st && st.pause && typeof st.pause === 'object') ? st.pause : {};
    const rawVotes = st && st.pause_votes;
    const voters = Array.isArray(rawVotes)
      ? rawVotes.map(String)
      : asArr((st && st.pause_voters) || pObj.voters).map(String);
    const myPid = app.session ? String(app.session.player_id) : '';
    const me = getMe(st);
    const paused = Boolean(st && (st.paused === true || pObj.paused === true));
    const pausedBy = asStr((st && (st.paused_by || st.paused_by_name)) || pObj.by || pObj.paused_by);
    const votes = Array.isArray(rawVotes)
      ? rawVotes.length
      : asNum((st && st.pause_votes) ?? pObj.votes, voters.length);
    const need = Math.max(1, asNum((st && (st.pause_votes_needed ?? st.pause_need)) ?? pObj.need ?? pObj.needed, 1));
    const myVoted = Boolean(myPid && voters.includes(myPid));
    const isVip = Boolean(me && me.is_vip);
    return { paused, pausedBy, votes, need, myVoted, isVip };
  }

  function updatePauseButtons(st) {
    const gid = asStr(st && st.game_id);
    const ph = asStr(st && st.phase);
    const isLobby = !st || ph === 'lobby' || gid === 'lobby';
    const isGameOver = ph === 'gameover';
    const info = getPauseInfo(st);

    const tvBtn = document.getElementById('tv-pause-btn');
    if (tvBtn) {
      tvBtn.hidden = isLobby || isGameOver;
      const lbl = info.paused
        ? tf('resumeBtn', 'Resume', 'Reanudar')
        : (info.votes > 0 && info.need > 1
          ? tf('votePauseCount', 'Vote Pause ({n}/{need})', 'Votar Pausa ({n}/{need})', { n: info.votes, need: info.need })
          : tf('pauseBtn', 'Pause', 'Pausa'));
      replaceChildrenSafe(tvBtn, el('span', { class: 'ui-icon-label' }, info.paused ? buildPlayIconSvg(14) : buildPauseIconSvg(14), el('span', { text: lbl })));
      tvBtn.setAttribute('aria-pressed', info.paused ? 'true' : 'false');
      tvBtn.setAttribute('aria-label', lbl);
      tvBtn.classList.toggle('is-paused', info.paused);
    }

    const phoneBtn = document.getElementById('phone-pause-btn');
    if (phoneBtn) {
      phoneBtn.hidden = isLobby || isGameOver;
      let lbl = '';
      if (info.paused) {
        lbl = (!info.isVip && info.need > 1 && info.votes > 0)
          ? tf('voteResumeCount', 'Vote Resume ({n}/{need})', 'Votar Seguir ({n}/{need})', { n: info.votes, need: info.need })
          : tf('resumeBtn', 'Resume', 'Reanudar');
      } else if (!info.isVip && info.need > 1 && info.votes > 0) {
        lbl = tf('votePauseCount', 'Vote Pause ({n}/{need})', 'Votar Pausa ({n}/{need})', { n: info.votes, need: info.need });
      } else {
        lbl = tf('pauseBtn', 'Pause', 'Pausa');
      }
      replaceChildrenSafe(phoneBtn, el('span', { class: 'ui-icon-label' }, info.paused ? buildPlayIconSvg(13) : buildPauseIconSvg(13), el('span', { text: lbl })));
      phoneBtn.setAttribute('aria-pressed', info.paused ? 'true' : 'false');
      phoneBtn.setAttribute('aria-label', lbl);
      phoneBtn.classList.toggle('is-paused', info.paused);
    }
  }

  function syncPauseOverlay(st) {
    const existing = document.getElementById('pause-overlay');
    const isLobby = !st || st.phase === 'lobby' || st.game_id === 'lobby';
    const info = getPauseInfo(st);
    if (isLobby || !info.paused) {
      if (existing) existing.remove();
      app.lastPauseSig = '';
      return;
    }
    const sig = `${app.lang}|${ROLE}|${info.pausedBy}|${info.votes}|${info.need}|${info.myVoted ? 1 : 0}|${info.isVip ? 1 : 0}`;
    if (existing && app.lastPauseSig === sig) return;
    app.lastPauseSig = sig;

    const showVotes = info.need > 1;
    const isHostOrVip = ROLE === 'tv' || info.isVip;
    const ctaLabel = isHostOrVip
      ? tf('resumeGameBtn', 'Resume Game', 'Reanudar Juego')
      : (info.myVoted
        ? tf('voteResumeSent', 'Voted to Resume ({n}/{need})', 'Voto enviado ({n}/{need})', { n: info.votes, need: info.need })
        : (showVotes
          ? tf('voteResumeCount', 'Vote Resume ({n}/{need})', 'Votar Seguir ({n}/{need})', { n: info.votes, need: info.need })
          : tf('resumeGameBtn', 'Resume Game', 'Reanudar Juego')));

    const overlay = el('div', { id: 'pause-overlay', class: 'pause-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pause-overlay-title' },
      el('div', { class: 'pause-card' },
        el('div', { class: 'pause-icon-badge', 'aria-hidden': 'true' }, buildPauseIconSvg(32)),
        el('h2', { id: 'pause-overlay-title', class: 'pause-title', text: tf('gamePausedTitle', 'Game Paused', 'Juego en Pausa') }),
        info.pausedBy ? el('p', { class: 'pause-meta', text: tf('pausedByLabel', 'Paused by {name}', 'Pausado por {name}', { name: info.pausedBy }) }) : null,
        showVotes ? el('div', { class: 'pause-votes' },
          el('div', { class: 'pause-votes-track' },
            el('div', { class: 'pause-votes-fill', style: { inlineSize: `${Math.max(0, Math.min(100, (info.votes / info.need) * 100))}%` } })
          ),
          el('span', { class: 'pause-votes-text', text: tf('pauseVoteProgress', '{n} / {need} votes to resume', '{n} / {need} votos para seguir', { n: info.votes, need: info.need }) })
        ) : null,
        el('div', { class: 'pause-actions' },
          el('button', {
            type: 'button',
            id: 'pause-resume-btn',
            class: 'btn btn-primary btn-xl pause-resume-btn',
            disabled: !isHostOrVip && info.myVoted,
            onClick: () => sendAction('toggle_pause', {})
          }, buildPlayIconSvg(18), el('span', { text: ctaLabel }))
        )
      )
    );

    if (existing) existing.replaceWith(overlay);
    else {
      const host = document.getElementById('app') || document.body;
      host.appendChild(overlay);
    }
  }

  function isRoomDrawerOpen(playersCount) {
    if (app.roomDrawerOpen === null) return playersCount === 0;
    return Boolean(app.roomDrawerOpen);
  }

  function applyRoomDrawerState(drawerEl, open) {
    if (!drawerEl) return;
    drawerEl.classList.toggle('is-collapsed', !open);
    drawerEl.dataset.open = open ? 'true' : 'false';
    const btn = drawerEl.querySelector('#tv-room-drawer-btn');
    if (btn) {
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.textContent = open
        ? tf('hideRoomBtn', 'Hide', 'Ocultar')
        : tf('showRoomBtn', 'Join', 'Unirse');
    }
  }

  function syncRoomDrawerPill(st) {
    const pillText = document.getElementById('tv-room-drawer-summary');
    if (pillText) {
      const count = asArr(st && st.players).length;
      pillText.textContent = `${tf('codePrefix', 'CODE', 'CÓDIGO')}: ${app.room} · ${count}`;
    }
  }

  function syncPartyModeBadgeInPlace(st) {
    const next = partyModeBadge(st);
    const cur = document.getElementById('live-party-mode-badge');
    if (cur && next) { cur.replaceWith(next); return; }
    if (cur && !next) { cur.remove(); return; }
    if (!cur && next) {
      const head = document.querySelector('.hub-dock-head');
      if (head) head.appendChild(next);
    }
  }

  function updateWiiModalState(selGid, st) {
    const modal = document.getElementById('wii-channel-modal');
    if (!modal || !modal.open) return;
    const g = app.wiiModalGame || selGid;
    const minNeeded = minPlayersForGame(g);
    const canStart = asArr(st && st.players).length >= minNeeded;
    const cta = document.getElementById('wii-modal-cta');
    if (cta) {
      cta.classList.toggle('is-ready', canStart);
      cta.textContent = canStart ? t('hubStartCue') : t('hubNeedPlayers', { n: minNeeded });
    }
  }

  function syncTvLobbyFromCtrl(st) {
    if (ROLE !== 'tv' || !st) return false;
    const lc = getLobbyCtrl(st);
    const prev = app.lastLobbyCtrlSynced || { view: '', drawer: '', preview_game: '' };
    let needLobbyRebuild = false;

    const targetView = lc.vote_open ? 'wii' : 'shelf';
    if (targetView !== prev.view || targetView !== app.hubViewMode) {
      const hadPrevView = Boolean(prev.view && prev.view !== targetView);
      prev.view = targetView;
      if (targetView !== app.hubViewMode) {
        app.hubViewMode = saveHubViewMode(targetView);
        needLobbyRebuild = true;
        if (hadPrevView && typeof playGuideWipeTransition === 'function') {
          playGuideWipeTransition(targetView === 'wii');
        }
      }
    }

    if (lc.drawer && lc.drawer !== prev.drawer) {
      prev.drawer = lc.drawer;
      const openVal = lc.drawer === 'open' ? true : (lc.drawer === 'closed' ? false : null);
      app.roomDrawerOpen = openVal;
      const drawerEl = document.getElementById('tv-room-drawer');
      if (drawerEl) {
        applyRoomDrawerState(drawerEl, isRoomDrawerOpen(asArr(st.players).length));
      }
    }

    if (lc.preview_game !== prev.preview_game) {
      prev.preview_game = lc.preview_game;
      const modal = document.getElementById('wii-channel-modal');
      if (!lc.preview_game) {
        if (modal && modal.open) {
          app.suppressModalRemoteClose = true;
          modal.close();
        }
      } else if (GAME_META[lc.preview_game]) {
        if (!modal || !modal.open || app.wiiModalGame !== lc.preview_game) {
          openWiiChannelModal(lc.preview_game, st, true);
        }
      }
    }

    app.lastLobbyCtrlSynced = prev;
    return needLobbyRebuild;
  }

  function buildVipLiveVoteCard(st, lc) {
    if (!lc || !lc.vote_open) return null;
    const entries = normalizeLobbyGames(st && st.view && st.view.games)
      .map((g) => ({ id: asStr(g.id), title: gameTitle(asStr(g.id), g), count: asNum(lc.counts && lc.counts[asStr(g.id)], 0) }))
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
    const maxC = Math.max(1, entries.length ? entries[0].count : 1);
    return el('div', { id: 'vip-live-vote-card', class: 'vip-live-vote-card', role: 'status', 'aria-live': 'polite' },
      el('div', { class: 'vip-live-vote-head' },
        el('div', { class: 'vip-live-vote-title-wrap' },
          el('span', { class: 'lobby-vote-dot', 'aria-hidden': 'true' }),
          el('span', { class: 'vip-live-vote-title', text: t('vipVoteLiveChip') }),
          el('span', { class: 'vip-live-vote-total', text: t('gameVoteCount', { n: lc.total_votes }) })
        ),
        el('button', {
          type: 'button',
          class: 'vip-ghost-btn',
          text: t('vipCloseVote'),
          onClick: (e) => sendAction('toggle_game_vote', { open: false }, { btn: e.currentTarget })
        })
      ),
      entries.length
        ? el('div', { class: 'vip-live-vote-bars' },
            entries.map((it, idx) => el('div', { class: `vip-vote-bar-row ${idx === 0 ? 'is-leading' : ''}`.trim() },
              el('span', { class: 'vip-vote-bar-name', text: it.title }),
              el('div', { class: 'vip-vote-bar-track' },
                el('div', { class: 'vip-vote-bar-fill', style: { inlineSize: `${Math.max(14, Math.round((it.count / maxC) * 100))}%` } })
              ),
              el('span', { class: 'vip-vote-bar-num', text: String(it.count) })
            ))
          )
        : el('p', { class: 'vip-live-vote-empty', text: t('gameVoteOpenBanner') })
    );
  }

  function patchLobbyTileVotes(st) {
    const lc = getLobbyCtrl(st);
    const gGrid = document.getElementById('live-games-grid');
    if (gGrid) {
      gGrid.querySelectorAll('.game-card').forEach((btn) => {
        const gid = asStr(btn.dataset.gameId || btn.dataset.game);
        const count = lc.vote_open ? asNum(lc.counts && lc.counts[gid], 0) : 0;
        const isLeader = Boolean(lc.vote_open && lc.leader_game === gid && count > 0);
        btn.classList.toggle('has-votes', count > 0);
        btn.classList.toggle('is-vote-leader', isLeader);
        let badge = btn.querySelector('.tile-vote-badge');
        if (!badge) {
          const anchor = btn.querySelector('.game-card-media') || btn.querySelector('.wii-channel-top') || btn.querySelector('.game-card-head') || btn;
          badge = el('span', { class: 'tile-vote-badge', hidden: true });
          anchor.appendChild(badge);
        }
        renderVoteBadgeInner(badge, count, isLeader);
      });
    }

    if (ROLE === 'tv') {
      const existingBanner = document.getElementById('tv-lobby-vote-banner');
      const nextBanner = buildTvVoteBanner(st);
      if (existingBanner && nextBanner) {
        existingBanner.replaceWith(nextBanner);
      } else if (existingBanner && !nextBanner) {
        existingBanner.remove();
      } else if (!existingBanner && nextBanner) {
        const shell = document.querySelector('.hub-shell');
        const header = shell && shell.querySelector('.hub-header');
        if (header && header.parentNode) {
          header.insertAdjacentElement('afterend', nextBanner);
        }
      }
    } else {
      const existingCard = document.getElementById('vip-live-vote-card');
      const nextCard = buildVipLiveVoteCard(st, lc);
      if (existingCard && nextCard) {
        existingCard.replaceWith(nextCard);
      } else if (existingCard && !nextCard) {
        existingCard.remove();
      } else if (!existingCard && nextCard) {
        const anchor = document.querySelector('.vip-channel-slider');
        if (anchor && anchor.parentNode) {
          anchor.insertAdjacentElement('afterend', nextCard);
        }
      }
    }
  }

  function patchPhoneRemoteDeck(st, selGid) {
    const lc = getLobbyCtrl(st);
    const curDrawer = lc.drawer || 'auto';
    const isDrawerShown = curDrawer === 'open' || (curDrawer === 'auto' && asArr(st.players).length === 0);
    const isPreviewOpen = Boolean(lc.preview_game);
    const isVoteOpen = Boolean(lc.vote_open);

    const drawerBtn = document.getElementById('remote-drawer-btn');
    if (drawerBtn) {
      drawerBtn.setAttribute('aria-pressed', isDrawerShown ? 'true' : 'false');
      drawerBtn.dataset.nextDrawer = isDrawerShown ? 'closed' : 'open';
      replaceChildrenSafe(drawerBtn,
        iconSvg(isDrawerShown ? 'close' : 'layers', { size: 16 }),
        el('span', { text: isDrawerShown ? t('remoteHideQr') : t('remoteShowQr') })
      );
    }
    const previewBtn = document.getElementById('remote-preview-btn');
    if (previewBtn) {
      previewBtn.setAttribute('aria-pressed', isPreviewOpen ? 'true' : 'false');
      previewBtn.dataset.nextPreview = isPreviewOpen ? '' : selGid;
      replaceChildrenSafe(previewBtn,
        iconSvg(isPreviewOpen ? 'close' : 'slide_deck', { size: 16 }),
        el('span', { text: isPreviewOpen ? t('remoteClosePreview') : t('remotePreviewTv') })
      );
    }
    const voteBtn = document.getElementById('remote-vote-btn');
    if (voteBtn) {
      voteBtn.classList.toggle('is-active', isVoteOpen);
      voteBtn.setAttribute('aria-pressed', isVoteOpen ? 'true' : 'false');
      voteBtn.dataset.nextOpen = isVoteOpen ? '0' : '1';
      replaceChildrenSafe(voteBtn,
        iconSvg('star', { size: 16 }),
        el('span', { text: isVoteOpen ? t('vipCloseVote') : t('vipOpenVote') })
      );
    }
  }

  function patchPhoneVoteGrid(st) {
    const grid = document.getElementById('phone-vote-games-grid');
    if (!grid) return;
    const lc = getLobbyCtrl(st);
    const totalEl = document.getElementById('phone-vote-total');
    if (totalEl) {
      totalEl.textContent = t('gameVoteCount', { n: lc.total_votes });
    }
    grid.querySelectorAll('.phone-vote-tile').forEach((btn) => {
      const gid = asStr(btn.dataset.gameId);
      const count = asNum(lc.counts && lc.counts[gid], 0);
      const isMine = lc.my_vote === gid;
      const isLeader = Boolean(lc.leader_game === gid && count > 0);
      btn.classList.toggle('has-votes', count > 0);
      btn.classList.toggle('is-my-vote', isMine);
      btn.classList.toggle('is-vote-leader', isLeader);
      btn.setAttribute('aria-pressed', isMine ? 'true' : 'false');
      const countBadge = btn.querySelector('.tile-vote-badge');
      renderVoteBadgeInner(countBadge, count, isLeader);
      const tagEl = btn.querySelector('.phone-vote-status');
      if (tagEl) {
        if (isMine) {
          replaceChildrenSafe(tagEl, iconSvg('check', { size: 11 }), el('span', { text: t('gameVoteYourPick') }));
          tagEl.hidden = false;
        } else if (isLeader) {
          replaceChildrenSafe(tagEl, iconSvg('crown', { size: 11 }), el('span', { text: t('gameVoteLeading') }));
          tagEl.hidden = false;
        } else {
          replaceChildrenSafe(tagEl);
          tagEl.hidden = true;
        }
      }
    });
  }

  function patchLiveAreas(st) {
    const v = st.view || {};
    const gid = asStr(st.game_id);
    const ph = asStr(st.phase);

    updatePauseButtons(st);
    syncPauseOverlay(st);

    if (st && st.tutorial_active === true) {
      try {
        const tutRoot = document.querySelector('.tut-stage');
        const tutCtx = buildRendererCtx(st, ROLE === 'tv');
        if (tutRoot) updateTutorialBeat(tutRoot, st, tutCtx);
        else updateTutorialBeat(st, tutCtx);
      } catch {}
      return;
    }

    if (ph === 'lobby' || gid === 'lobby') {
      const players = asArr(st.players);
      const density = playerDensity(players.length);
      const selGid = GAME_META[st.selected_game] ? st.selected_game : 'quip_clash';
      const launchGid = resolveLobbyStartTarget(st, selGid);
      const minNeeded = minPlayersForGame(launchGid);
      const canStart = players.length >= minNeeded;
      const lc = getLobbyCtrl(st);
      const me = getMe(st);
      const isVip = Boolean(me && me.is_vip);
      const rosterSig = computeRosterSig(st);

      if (ROLE === 'tv') {
        document.body.dataset.hubFocus = selGid;
        const needRebuild = syncTvLobbyFromCtrl(st);
        if (needRebuild) {
          app.lastScreenKey = '';
          renderTV(st);
          return;
        }
        syncRoomDrawerPill(st);
        const dock = document.getElementById('live-players-dock');
        if (dock) dock.dataset.density = density;
        const pGrid = document.getElementById('live-players-grid');
        if (pGrid && pGrid.dataset.rosterSig !== rosterSig) {
          const existingIds = new Set();
          pGrid.querySelectorAll('.hub-player-chip[data-player-id], .player-chip[data-player-id]').forEach((node) => existingIds.add(node.dataset.playerId));
          const newIds = new Set();
          players.forEach((p) => { const pid = asStr(p.id || p.name); if (!existingIds.has(pid)) newIds.add(pid); });
          const nextGrid = buildHubPlayerDock(players, newIds, st);
          nextGrid.dataset.rosterSig = rosterSig;
          pGrid.replaceWith(nextGrid);
          app.lastRosterSig = rosterSig;
        }
        const spot = document.getElementById('hub-spotlight');
        if (spot) {
          const prevSpotGame = asStr(spot.dataset.game || app.lastChannelGid);
          if (spot.dataset.game !== selGid || (spot.dataset.lang || app.lang) !== app.lang) {
            const nextSpot = buildHubSpotlight(selGid, st);
            spot.replaceWith(nextSpot);
            if (prevSpotGame && prevSpotGame !== selGid) {
              playChannelChangeTransition(selGid, prevSpotGame, nextSpot);
            }
          } else {
            const cta = document.getElementById('hub-spot-cta');
            if (cta) { cta.classList.toggle('is-ready', canStart); cta.textContent = canStart ? t('hubStartCue') : t('hubNeedPlayers', { n: minNeeded }); }
          }
        }
        updateWiiModalState(selGid, st);
      } else {
        const dock = document.querySelector('.hub-player-dock');
        if (dock) dock.dataset.density = density;
        const pGrid = document.getElementById('live-players-grid');
        if (pGrid && pGrid.dataset.rosterSig !== rosterSig) {
          const existingIds = new Set();
          pGrid.querySelectorAll('.player-chip[data-player-id]').forEach((node) => existingIds.add(node.dataset.playerId));
          const newIds = new Set();
          players.forEach((p) => { const pid = asStr(p.id || p.name); if (!existingIds.has(pid)) newIds.add(pid); });
          const nextGrid = buildPlayerChips(players, false, false, true, newIds, st);
          nextGrid.dataset.rosterSig = rosterSig;
          pGrid.replaceWith(nextGrid);
          app.lastRosterSig = rosterSig;
        }
        if (isVip) {
          patchPhoneRemoteDeck(st, selGid);
          patchVipChannelSlider(st, selGid);
        } else {
          const waitCard = document.querySelector('.phone-wait-card');
          if (waitCard && (waitCard.dataset.game !== selGid || waitCard.dataset.lang !== app.lang)) {
            waitCard.dataset.game = selGid;
            waitCard.dataset.lang = app.lang;
            waitCard.dataset.style = GAME_STYLE_MAP[selGid] || 'cartoon';
            const emoNode = waitCard.querySelector('.big-emoji');
            if (emoNode) replaceChildrenSafe(emoNode, gameIconSvg(selGid));
            const logoNode = waitCard.querySelector('.phone-wait-logo');
            if (logoNode) replaceChildrenSafe(logoNode, buildGameLogoSvg(selGid, app.lang));
            const pillNode = waitCard.querySelector('.vip-channel-genre') || waitCard.querySelector('.pill-teal');
            if (pillNode) pillNode.textContent = genreTag(selGid);
          }
          patchPhoneVoteGrid(st);
        }
      }

      syncPartyModeBadgeInPlace(st);
      patchLobbyTileVotes(st);

      const pCount = document.getElementById('live-player-count');
      if (pCount) pCount.textContent = `${t('playersJoined')} (${players.length} / 32)`;
      const gGrid = document.getElementById('live-games-grid');
      if (gGrid) {
        let selectedBtn = null;
        gGrid.querySelectorAll('.game-card').forEach((btn) => {
          const isSel = btn.dataset.gameId === selGid;
          btn.classList.toggle('is-selected', isSel);
          btn.classList.toggle('selected', isSel);
          btn.setAttribute('aria-pressed', isSel ? 'true' : 'false');
          if (isSel) {
            btn.setAttribute('aria-current', 'true');
            selectedBtn = btn;
          } else {
            btn.removeAttribute('aria-current');
          }
        });
        if (ROLE === 'tv' && selGid !== app.lastTvSyncedGame) {
          const prevCh = app.lastTvSyncedGame || app.lastChannelGid || selGid;
          app.lastTvSyncedGame = selGid;
          app.lastChannelGid = selGid;
          if (gGrid.classList.contains('shelf-rail')) {
            syncInfiniteReel(gGrid, selGid, prevCh);
          } else if (selectedBtn && typeof selectedBtn.scrollIntoView === 'function') {
            selectedBtn.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest', inline: 'center' });
          }
        }
      }
      const waitVip = document.getElementById('live-wait-vip');
      if (waitVip) {
        const vip = getVip(st);
        waitVip.textContent = t('waitForVip', { vip: vip ? vip.name : 'VIP', game: gameTitle(selGid) });
      }
      const startBtn = document.getElementById('phone-start-btn');
      if (startBtn) {
        const isVoteLaunch = Boolean(lc.vote_open && lc.leader_game && lc.leader_votes > 0);
        startBtn.disabled = !canStart;
        startBtn.classList.toggle('is-vote-leader', isVoteLaunch && canStart);
        startBtn.dataset.launchGame = launchGid;
        replaceChildrenSafe(startBtn,
          el('span', {
            class: 'vip-cta-main',
            text: canStart
              ? (isVoteLaunch ? t('vipLaunchWinner', { game: gameTitle(launchGid) }) : `${t('startGame')} · ${gameTitle(launchGid)}`)
              : t('needMinPlayers', { n: minNeeded })
          }),
          (canStart && isVoteLaunch)
            ? el('span', { class: 'vip-cta-sub', text: t('vipVoteWinSub', { n: lc.leader_votes }) })
            : null
        );
      }
      if (ROLE === 'tv') {
        spawnTvLobbyEmotes(st);
      } else {
        patchLookPicker(me);
      }
      return;
    }

    if (ROLE === 'tv' && ph === 'gameover') {
      spawnTvLobbyEmotes(st);
    }

    const waitFill = document.getElementById('live-wait-fill');
    const waitText = document.getElementById('live-wait-text');
    if (waitFill && waitText) {
      const done = v.submitted_count !== undefined ? asNum(v.submitted_count) : asNum(v.done_count, asArr(st.players).filter((p) => p.submitted).length);
      const total = v.total_expected !== undefined ? asNum(v.total_expected) : asNum(v.total_count, asArr(st.players).length);
      waitFill.style.inlineSize = `${total > 0 ? Math.max(0, Math.min(100, (done / total) * 100)) : 0}%`;
      waitText.textContent = t('progressCount', { done, total });
      const pGrid = document.getElementById('live-players-grid');
      const rosterSig = computeRosterSig(st);
      if (pGrid && pGrid.dataset.rosterSig !== rosterSig) {
        const nextGrid = buildPlayerChips(st.players, true, true);
        nextGrid.dataset.rosterSig = rosterSig;
        pGrid.replaceWith(nextGrid);
        app.lastRosterSig = rosterSig;
      }
    }

    if (gid === 'doodle_duel' && ph === 'vote') {
      const bar = document.getElementById('dd-tug-bar');
      if (bar) {
        const lc = asNum(v.live_champ_votes);
        const lr = asNum(v.live_chall_votes);
        const prevVotes = app.ddLastVotes || { c: 0, r: 0 };
        const tot = lc + lr;
        const cp = tot > 0 ? Math.round((lc / tot) * 100) : 50;
        const fc = document.getElementById('dd-tug-fill-champ');
        const fr = document.getElementById('dd-tug-fill-chall');
        const nc = document.getElementById('dd-tug-label-champ');
        const nr = document.getElementById('dd-tug-label-chall');
        if (fc) fc.style.inlineSize = `${cp}%`;
        if (fr) fr.style.inlineSize = `${100 - cp}%`;
        if (nc) nc.textContent = String(lc);
        if (nr) nr.textContent = String(lr);
        const popClass = (id, cls) => {
          const node = document.getElementById(id);
          if (!node) return;
          node.classList.remove(cls);
          void node.offsetWidth;
          node.classList.add(cls);
          setTimeout(() => { node.classList.remove(cls); }, 650);
        };
        if (lc > prevVotes.c || lr > prevVotes.r) {
          if (typeof AudioEngine !== 'undefined' && typeof AudioEngine.playSfx === 'function') {
            AudioEngine.playSfx('quip_slam');
          }
          const ringEl = bar.closest('.dd-ring');
          if (ringEl && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
            ringEl.classList.remove('is-impact-shake');
            void ringEl.offsetWidth;
            ringEl.classList.add('is-impact-shake');
            setTimeout(() => ringEl.classList.remove('is-impact-shake'), 320);
          }
        }
        if (lc > prevVotes.c) { popClass('dd-sprite-champ', 'is-flexing'); popClass('dd-sprite-chall', 'is-rattled'); }
        else if (lr > prevVotes.r) { popClass('dd-sprite-chall', 'is-flexing'); popClass('dd-sprite-champ', 'is-rattled'); }
        app.ddLastVotes = { c: lc, r: lr };
      }
    }

    if (gid === 'vibe_scale' && ph === 'guess') {
      const gcEl = document.getElementById('vs-author-guess-count');
      if (gcEl) {
        const gc = asNum(v.guess_count, 0);
        const ev = asNum(v.eligible_voters, Math.max(0, asArr(st.players).length - 1));
        gcEl.textContent = `${gc} / ${ev}`;
      }
    }

    if (gid === 'clue_babble' && ph === 'describe') {
      const wheelEl = document.getElementById('cb-spiral-wheel');
      if (wheelEl) {
        updateClueSpiralWheel(wheelEl, v, st, buildRendererCtx(st, ROLE === 'tv'));
      }
      const cList = document.getElementById('cb-clues-list');
      if (cList) {
        const clues = asArr(v.clues);
        replaceChildrenSafe(cList, clues.length ? clues.map((c) => el('li', { class: 'feed-item cb-magnet-clue', text: asStr(c) })) : el('li', { class: 'muted', text: t('cbNoCluesYet') }));
      }
      const gList = document.getElementById('cb-guesses-list');
      if (gList) {
        const guesses = asArr(v.guesses);
        replaceChildrenSafe(gList, guesses.length ? guesses.map((g) => el('li', { class: 'feed-item feed-item-guess cb-sticky-guess', text: `${asStr(g.player_name)}: ${asStr(g.text)}` })) : el('li', { class: 'muted', text: t('cbNoGuessesYet') }));
      }
    }

    if (gid === 'slide_sabotage' && ph === 'present') {
      preloadSlideChoices(st, v);
      const cs = v.current_slide || {};
      const activeVisualIdx = resolveSlideVisualIdx(v);
      const slideCard = getSlideCardForChoice(st, v, activeVisualIdx);
      const customImg = asStr(cs.image).trim() ? assetUrl(cs.image) : '';
      const nextUrl = customImg || (slideCard && slideCard.url ? slideCard.url : '');
      const deckEl = document.querySelector('.slide-deck.ss-projector');
      if (deckEl && v.slide_template) {
        deckEl.classList.remove('is-tpl-keynote', 'is-tpl-retro', 'is-tpl-grid', 'is-tpl-chalk');
        deckEl.classList.add(`is-tpl-${asStr(v.slide_template, 'keynote')}`);
      }
      const artFrame = document.getElementById('ss-slide-art-frame');
      const artImg = document.getElementById('ss-slide-art');
      const emo = document.getElementById('ss-slide-emoji');
      if (artImg) {
        if (nextUrl) {
          if (artImg.getAttribute('src') !== nextUrl) artImg.setAttribute('src', nextUrl);
          artImg.alt = customImg ? asStr(cs.caption, 'Custom slide') : (app.lang === 'es' ? asStr(slideCard.caption_es) : asStr(slideCard.caption_en));
          artImg.hidden = false; if (artFrame) artFrame.hidden = false; if (emo) emo.hidden = true;
        } else {
          artImg.hidden = true; if (artFrame) artFrame.hidden = true; if (emo) emo.hidden = false;
        }
      }
      if (emo) replaceChildrenSafe(emo, iconSvg('slide_deck', { size: 48 }));
      const cap = document.getElementById('ss-slide-caption');
      if (cap && cs.caption !== undefined) cap.textContent = asStr(cs.caption);
      const motifWrap = document.getElementById('ss-slide-motif');
      if (motifWrap && cs.motif !== undefined) replaceChildrenSafe(motifWrap, buildMotifSvg(cs.motif));
      const vcWrap = document.getElementById('ss-visual-choices');
      if (vcWrap) {
        vcWrap.querySelectorAll('.slide-choice-card').forEach((btn) => {
          const isSel = Number(btn.dataset.visualIdx) === activeVisualIdx;
          btn.classList.toggle('is-selected', isSel);
          btn.setAttribute('aria-pressed', isSel ? 'true' : 'false');
        });
      }
      const fxTarget = ROLE === 'tv' ? 'tv-fx-layer' : 'phone-fx-layer';
      let burstedCheer = false;
      let burstedGroan = false;
      const ch = document.getElementById('ss-cheers');
      if (ch) {
        const nextCheers = asNum(v.cheers); const prevCheers = ch.dataset.count !== undefined ? asNum(ch.dataset.count) : nextCheers;
        replaceChildrenSafe(ch, iconSvg('cheer', { size: 18 }), el('span', { class: 'reaction-count', text: String(nextCheers) }));
        ch.dataset.count = String(nextCheers);
        if (nextCheers > prevCheers) { spawnBurstParticles('cheer', fxTarget); burstedCheer = true; }
      }
      const gr = document.getElementById('ss-groans');
      if (gr) {
        const nextGroans = asNum(v.groans); const prevGroans = gr.dataset.count !== undefined ? asNum(gr.dataset.count) : nextGroans;
        replaceChildrenSafe(gr, iconSvg('groan', { size: 18 }), el('span', { class: 'reaction-count', text: String(nextGroans) }));
        gr.dataset.count = String(nextGroans);
        if (nextGroans > prevGroans) { spawnBurstParticles('groan', fxTarget); burstedGroan = true; }
      }
      const colHost = document.getElementById('ss-live-column-host');
      if (colHost && typeof updateRomanColumnWidget === 'function') {
        const prevColCheers = asNum(colHost.dataset.cheers, 0);
        const prevColGroans = asNum(colHost.dataset.groans, 0);
        const presenterName = asStr(v.presenter_name || v.presenter || '');
        updateRomanColumnWidget(colHost, v, t, {
          presenterName,
          onTier5: () => {
            if (typeof AudioEngine !== 'undefined' && typeof AudioEngine.playSfx === 'function') {
              AudioEngine.playSfx('medal_gold');
            }
          }
        });
        if (!burstedCheer && asNum(v.cheers) > prevColCheers) spawnBurstParticles('cheer', fxTarget);
        if (!burstedGroan && asNum(v.groans) > prevColGroans) spawnBurstParticles('groan', fxTarget);
      }
    }

    if (gid === 'sort_sprint' && ph === 'place' && ROLE === 'tv') {
      const teamEl = document.getElementById('sp-active-team');
      if (teamEl) teamEl.textContent = t('ssActiveTeam', { team: asStr(v.active_team_name, '?') });
      const remEl = document.getElementById('sp-remaining-pill');
      if (remEl) remEl.textContent = t('ssRemaining', { n: asNum(v.remaining_count) });
      const curEl = document.getElementById('sp-crane-item');
      if (curEl) {
        const nextCur = asStr(v.current_item);
        if (curEl.textContent !== nextCur) {
          curEl.textContent = nextCur;
          curEl.classList.remove('sp-live-pop');
          void curEl.offsetWidth;
          curEl.classList.add('sp-live-pop');
        }
      }
      const beltEl = document.getElementById('sp-belt-list');
      if (beltEl) {
        const placed = asArr(v.placed);
        const prevCount = beltEl.children.length;
        if (prevCount !== placed.length || [...beltEl.children].some((c, idx) => c.dataset.text !== asStr(placed[idx] && placed[idx].text))) {
          replaceChildrenSafe(beltEl, placed.map((it, idx) => el('div', {
            class: `sort-item sp-crate so-conveyor-rail${idx >= prevCount ? ' sp-live-pop' : ''}`,
            dataset: { text: asStr(it.text) }
          }, el('span', { text: `${idx + 1}. ${asStr(it.text)}` }))));
        }
      }
    }

    if (gid === 'chores_from_hell' && ph === 'day') {
      const fScore = asNum(v.family_score); const fGoal = Math.max(1, asNum(v.family_goal, 100));
      const pct = Math.max(0, Math.min(100, (fScore / fGoal) * 100));
      const meter = document.getElementById('ch-family-meter'); if (meter) { meter.value = fScore; meter.max = fGoal; }
      const bar = document.getElementById('ch-family-fill'); if (bar) { bar.style.inlineSize = `${pct}%`; bar.classList.toggle('is-success', pct >= 100); }
      const txt = document.getElementById('ch-family-text'); if (txt) txt.textContent = `${fScore} / ${fGoal}`;
      const scNum = asNum(v.selfish_count);
      const sc = document.getElementById('ch-selfish-count'); if (sc) sc.textContent = t('cfSelfishCount', { n: scNum });
      const banner = document.getElementById('ch-selfish-banner'); if (banner) banner.hidden = !Boolean(v.selfish_alert);
      const warnOne = document.getElementById('ch-selfish-warn'); if (warnOne) warnOne.hidden = scNum !== 1;
      const thermo = document.getElementById('ch-thermo-wrap'); if (thermo) thermo.classList.toggle('ch-alarm-active', Boolean(v.selfish_alert));
      const clueBox = document.getElementById('ch-partner-clue-box');
      if (clueBox && v.partner_clue && v.partner_clue.code) {
        clueBox.hidden = false;
        const clueText = document.getElementById('ch-partner-clue-text');
        if (clueText) clueText.textContent = `${t('cfPartnerClue', { name: asStr(v.partner_clue.from_name, '?') })} ${asStr(v.partner_clue.code)}`;
      }
      const feed = document.getElementById('ch-recent-feed');
      if (feed) {
        const items = asArr(v.recent_feed);
        replaceChildrenSafe(feed, items.length ? items.map((it) => el('li', { class: 'feed-item feed-item-warn', text: typeof it === 'string' ? it : asStr(it && (it.text || `${asStr(it.name)} ${asStr(it.kind)}`)) })) : el('li', { class: 'muted', text: t('cfNoFeed') }));
      }
    }

    if (gid === 'dream_deck' && (ph === 'decoy' || ph === 'vote')) {
      const done = ph === 'decoy' ? asNum(v.submitted_count) : asNum(v.votes_count);
      const total = Math.max(1, asNum(v.needed_count, 1));
      const txt = document.getElementById('dd-progress-text');
      if (txt) txt.textContent = t(ph === 'decoy' ? 'drmProgressSubmitted' : 'drmProgressVotes', { done, total: asNum(v.needed_count) });
      const fill = document.getElementById('dd-progress-fill');
      if (fill) { fill.style.inlineSize = `${Math.max(0, Math.min(100, (done / total) * 100))}%`; fill.classList.toggle('is-success', done >= asNum(v.needed_count) && asNum(v.needed_count) > 0); }
      const bar = document.getElementById('dd-progress-bar');
      if (bar) { bar.setAttribute('aria-valuenow', String(done)); bar.setAttribute('aria-valuemax', String(asNum(v.needed_count))); }
      const pGrid = document.getElementById('live-players-grid');
      const rosterSig = computeRosterSig(st);
      if (pGrid && pGrid.dataset.rosterSig !== rosterSig) {
        const nextGrid = buildPlayerChips(st.players, true, true);
        nextGrid.dataset.rosterSig = rosterSig;
        pGrid.replaceWith(nextGrid);
        app.lastRosterSig = rosterSig;
      }
    }

    if (gid === 'maraton') {
      const gp = document.getElementById('maraton-goal-pill'); if (gp && v.goal !== undefined) gp.textContent = `${asNum(v.goal, 42)} km`;
      document.querySelectorAll('.maraton-goal-btn').forEach((btn) => {
        const match = Number(btn.dataset.goal) === asNum(v.goal, 42);
        btn.classList.toggle('is-selected', match); btn.classList.toggle('btn-teal', match); btn.classList.toggle('btn-secondary', !match);
        btn.setAttribute('aria-pressed', match ? 'true' : 'false');
      });
      const thieves = asArr(v.thieves_tried);
      const tc = document.getElementById('maraton-thieves-count'); if (tc) tc.textContent = t('mrStealAttempts', { n: thieves.length, max: Math.max(1, asArr(st.players).length - 1) });
      const ta = document.getElementById('maraton-thieves-avatars');
      if (ta) {
        const sig = thieves.map(String).join(',');
        if (ta.dataset.sig !== sig) {
          ta.dataset.sig = sig;
          ta.hidden = thieves.length === 0;
          const pArr = asArr(st.players);
          replaceChildrenSafe(ta, [
            ...thieves.slice(0, 6).map((tid) => {
              const tp = pArr.find((p) => asStr(p.id) === asStr(tid));
              return buildAvatarDot(tp || { id: asStr(tid), name: '?' }, 'mr-thief-dot');
            }),
            thieves.length > 6 ? el('span', { class: 'crowd-more-pill is-mini', text: `+${thieves.length - 6}` }) : null
          ]);
        }
      }
      if (ROLE === 'tv' && ph === 'reveal') maybeTriggerMaratonMapOverlay(st);
    }
    if (ROLE === 'tv') updateTvCastBar(st);
    scheduleBendOverlapGuard(() => BendUI, { role: ROLE });
  }

  /* ------------------------------------------------------------------ */
  /* 10. Modular Game Dispatch                                          */
  /* ------------------------------------------------------------------ */
  function buildRendererCtx(st, isTv = (ROLE === 'tv')) {
    const gid = asStr(st.game_id);
    const ph = asStr(st.phase);
    const v = st.view || {};
    const me = getMe(st);
    return {
      st, isTv, gid, ph, v, me, app, t, gameTitle, assetUrl, sendAction,
      audio: AudioEngine,
      openMaratonMap: (stateObj) => {
        const target = stateObj || app.state;
        try { openMaratonMapManual(target, buildRendererCtx(target, ROLE === 'tv')); } catch {}
      },
      getBendUI: () => BendUI,
      playSfx: (name) => AudioEngine.playSfx(name),
      isAudioMuted: () => AudioEngine.isMuted(),
      toggleAudio: toggleAudioMute,
      openLeaveDialog,
      applyBendTvGrid,
      capCrowdGrid, buildAvatarDot, buildWaitingProgress, buildHostQuipBubble,
      buildPhoneSubmittedCard, buildPlayerChips, buildSplashBanner, animateScoreTick,
      formatBluffaloPromptNodes, isQuipClashTie, isDoodleDuelTie,
      buildVibeDialSvg, updateVibeDialNeedle,
      preloadSlideChoices, resolveSlideVisualIdx, getSlideCardForChoice,
      buildFleaItemArt, getHousemateMeta, buildHousematePortrait, buildChoreArt,
      buildDreamCardImg, buildDreamZoomBtn,
      buildRevealChompWidget,
      triggerRevealChompSfx: (mood = 'happy') => triggerRevealChompSfx(AudioEngine, mood),
      playRevealChompOnce: (key, mood = 'happy', delayMs = 220) => {
        if (!isTv || !key || app.lastChompSfxKey === key) return;
        app.lastChompSfxKey = key;
        window.setTimeout(() => {
          triggerRevealChompSfx(AudioEngine, mood);
        }, Math.max(0, Number(delayMs) || 0));
      },
      getScalingMode, getTeamCount, buildTeamBadge, buildTeamStandingsGrid, buildAudienceBlocChip
    };
  }

  function renderGameView(st, isTv) {
    const gid = asStr(st.game_id);
    const ph = asStr(st.phase);
    if (isTv) ensureRevealChompStyles();
    if (st && st.tutorial_active === true) {
      const tutNode = renderTutorialStage(st, buildRendererCtx(st, isTv));
      if (tutNode) return tutNode;
    }
    if (ph === 'scoreboard') return buildScoreboard(st, false);
    if (ph === 'gameover') return buildScoreboard(st, true);

    const ctx = buildRendererCtx(st, isTv);
    const classic = renderClassicGame(ctx);
    if (classic) return classic;
    const original = renderOriginalGame(ctx);
    if (original) return original;

    return el('section', { class: 'card center-stage' },
      el('h1', { class: 'stage-title', text: asStr(st.game_title, gameTitle(gid)) }),
      el('p', { class: 'subtitle', text: ph || t('watchTv') })
    );
  }

  /* ------------------------------------------------------------------ */
  /* 11. TV & Phone Topbar Controls                                     */
  /* ------------------------------------------------------------------ */
  function syncDrawFsTopControls(st) {
    const fsTimer = document.getElementById('draw-fs-timer');
    if (fsTimer) {
      const phoneTimer = document.getElementById('phone-timer-text');
      const ms = st ? Math.max(0, asNum(st.timer_ms)) : 0;
      const total = st ? Math.max(0, asNum(st.timer_total_ms)) : 0;
      const fallback = total > 0 ? `${Math.ceil(ms / 1000)}s` : '—';
      fsTimer.textContent = phoneTimer && phoneTimer.textContent ? phoneTimer.textContent : fallback;
      fsTimer.classList.toggle('is-urgent', total > 0 && ms > 0 && ms <= 10000);
    }
    const fsAudioBtn = document.getElementById('draw-fs-audio-btn');
    if (fsAudioBtn) {
      const muted = AudioEngine.isMuted();
      app.audioEnabled = !muted;
      replaceChildrenSafe(fsAudioBtn, iconSvg(muted ? 'sound_off' : 'sound_on', { size: 18 }));
      fsAudioBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
      fsAudioBtn.setAttribute('aria-label', muted ? t('audioOff') : t('audioOn'));
    }
    if (ROLE === 'player' && st && typeof app.activeDrawAutoSubmit === 'function') {
      const me = getMe(st);
      const ms = asNum(st.timer_ms);
      if (!(me && me.submitted) && ms > 0 && ms <= 700) {
        const fn = app.activeDrawAutoSubmit;
        app.activeDrawAutoSubmit = null;
        try { fn(); } catch {}
      }
    }
  }

  function updateAudioControlButtons() {
    const muted = AudioEngine.isMuted();
    app.audioEnabled = !muted;
    const musicMuted = AudioEngine.isMusicMuted();
    const audioBtn = document.getElementById('tv-audio-btn');
    if (audioBtn) {
      replaceChildrenSafe(audioBtn, iconSvg(muted ? 'sound_off' : 'sound_on', { size: 18 }));
      audioBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
      audioBtn.setAttribute('aria-label', muted ? t('audioOff') : t('audioOn'));
    }
    const musicBtn = document.getElementById('tv-music-btn');
    if (musicBtn) {
      replaceChildrenSafe(musicBtn, iconSvg(musicMuted ? 'music_off' : 'music_on', { size: 18 }));
      musicBtn.setAttribute('aria-pressed', musicMuted ? 'false' : 'true');
      musicBtn.setAttribute('aria-label', musicMuted ? tf('musicOff', 'Music Off', 'Música Off') : tf('musicOn', 'Music On', 'Música On'));
    }
    const lobbyAudioBtn = document.getElementById('tv-lobby-audio-btn');
    if (lobbyAudioBtn) {
      setButtonIconLabel(lobbyAudioBtn, muted ? 'sound_off' : 'sound_on', muted ? t('audioOff') : t('audioOn'));
      lobbyAudioBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
    }
    const lobbyMusicBtn = document.getElementById('tv-lobby-music-btn');
    if (lobbyMusicBtn) {
      replaceChildrenSafe(lobbyMusicBtn, iconSvg(musicMuted ? 'music_off' : 'music_on', { size: 18 }));
      lobbyMusicBtn.setAttribute('aria-pressed', musicMuted ? 'false' : 'true');
      lobbyMusicBtn.setAttribute('aria-label', musicMuted ? tf('musicOff', 'Music Off', 'Música Off') : tf('musicOn', 'Music On', 'Música On'));
    }
    const packLabel = musicPackLabel(AudioEngine.getMusicPack());
    const packTitle = tf('musicPackSwitch', 'Switch soundtrack pack', 'Cambiar banda sonora');
    const musicPackBtn = document.getElementById('tv-music-pack-btn');
    if (musicPackBtn) {
      musicPackBtn.textContent = packLabel;
      musicPackBtn.setAttribute('aria-label', packTitle);
      musicPackBtn.dataset.muted = musicMuted ? '1' : '0';
    }
    const lobbyMusicPackBtn = document.getElementById('tv-lobby-music-pack-btn');
    if (lobbyMusicPackBtn) {
      lobbyMusicPackBtn.textContent = packLabel;
      lobbyMusicPackBtn.setAttribute('aria-label', packTitle);
      lobbyMusicPackBtn.dataset.muted = musicMuted ? '1' : '0';
    }
    const phoneAudioBtn = document.getElementById('phone-audio-btn');
    if (phoneAudioBtn) {
      replaceChildrenSafe(phoneAudioBtn, iconSvg(muted ? 'sound_off' : 'sound_on', { size: 18 }));
      phoneAudioBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
      phoneAudioBtn.setAttribute('aria-label', muted ? t('audioOff') : t('audioOn'));
    }
    const fsAudioBtn = document.getElementById('draw-fs-audio-btn');
    if (fsAudioBtn) {
      replaceChildrenSafe(fsAudioBtn, iconSvg(muted ? 'sound_off' : 'sound_on', { size: 18 }));
      fsAudioBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
      fsAudioBtn.setAttribute('aria-label', muted ? t('audioOff') : t('audioOn'));
    }
  }

  function musicPackLabel(pack) {
    if (pack === 'lyria') return tf('musicPackLyria', 'OST: Lyria', 'OST: Lyria');
    if (pack === 'synth') return tf('musicPackSynth', 'OST: Synth', 'OST: Synth');
    return tf('musicPackStudio', 'OST: Studio', 'OST: Estudio');
  }

  function updateTvTopbarControls() {
    const langBtn = document.getElementById('tv-lang-btn');
    if (langBtn) { setButtonIconLabel(langBtn, 'globe', t('switchLang')); }
    const voiceBtn = document.getElementById('tv-voice-btn');
    if (voiceBtn) {
      replaceChildrenSafe(voiceBtn, iconSvg(VOICE.enabled ? 'mic_on' : 'mic_off', { size: 18 }));
      voiceBtn.setAttribute('aria-pressed', VOICE.enabled ? 'true' : 'false');
      voiceBtn.setAttribute('aria-label', VOICE.enabled ? t('hostVoiceOn') : t('hostVoiceOff'));
    }
    const lobbyVoiceBtn = document.getElementById('tv-lobby-voice-btn');
    if (lobbyVoiceBtn) {
      setButtonIconLabel(lobbyVoiceBtn, VOICE.enabled ? 'mic_on' : 'mic_off', VOICE.enabled ? t('hostVoiceOn') : t('hostVoiceOff'));
      lobbyVoiceBtn.setAttribute('aria-pressed', VOICE.enabled ? 'true' : 'false');
    }
    const skipBtn = document.getElementById('tv-skip-btn');
    if (skipBtn) {
      setButtonIconLabel(skipBtn, 'next', t('skip'), { size: 15 });
      skipBtn.hidden = Boolean(app.state && app.state.phase === 'gameover');
    }
    const lobbyBtn = document.getElementById('tv-lobby-btn');
    if (lobbyBtn) {
      setButtonIconLabel(lobbyBtn, 'back', t('lobby'), { size: 15 });
    }
    updatePauseButtons(app.state);
    updateAudioControlButtons();
  }

  function toggleAudioMute() {
    AudioEngine.unlock();
    const muted = AudioEngine.toggleMuted();
    if (muted) VOICE.stop();
    else AudioEngine.playSfx('join');
    updateTvTopbarControls();
  }

  function toggleMusicMute() {
    AudioEngine.unlock();
    AudioEngine.toggleMusicMuted();
    updateTvTopbarControls();
  }

  function cycleMusicPack() {
    AudioEngine.unlock();
    AudioEngine.cycleMusicPack();
    AudioEngine.playSfx('ui_tap');
    updateTvTopbarControls();
  }

  function toggleTvVoice() {
    AudioEngine.unlock();
    VOICE.enabled = !VOICE.enabled;
    if (!VOICE.enabled) {
      VOICE.stop();
    } else if (!AudioEngine.isMuted()) {
      const st = app.state;
      const isLobby = !st || st.phase === 'lobby' || st.game_id === 'lobby';
      if (isLobby) {
        VOICE.playClip('lobby_welcome', `toggle|lobby|${app.lang}|${Date.now()}`, `${t('appTitle')}. ${t('roomCode')} ${app.room.split('').join(' ')}`, app.lang);
      } else {
        const voiceKey = resolveVoiceKey(null, st, false);
        let speech = '';
        try { speech = asStr(BendUI.host_speech(buildMiniBendState(st))); } catch {}
        VOICE.playClip(voiceKey, `toggle|${app.lastPhaseEventKey}|${app.lang}|${Date.now()}`, speech, app.lang);
      }
    }
    updateTvTopbarControls();
  }

  function buildWorldScenerySvg(gid, ph) {
    const W = 1280;
    const H = 720;
    const root = (children, extraCls = '') => svgEl('svg', {
      viewBox: `0 0 ${W} ${H}`,
      preserveAspectRatio: 'none',
      class: `world-scenery-svg world-${gid} ${extraCls}`.trim(),
      'aria-hidden': 'true'
    }, ...children);

    if (gid === 'quip_clash') {
      const bulbs = [];
      for (let i = 0; i <= 14; i++) {
        const bx = 130 + i * 72.8;
        const by = 40 - Math.sin((i / 14) * Math.PI) * 26;
        bulbs.push(svgEl('circle', { cx: bx.toFixed(1), cy: by.toFixed(1), r: 10, fill: '#ffd23f', opacity: 0.28 }));
        bulbs.push(svgEl('circle', { cx: bx.toFixed(1), cy: by.toFixed(1), r: 5, fill: '#fff8d6', opacity: 0.9 }));
      }
      return root([
        // Soft spotlight cones from top
        svgEl('polygon', { points: '220,0 560,0 440,720 120,720', fill: '#60a5fa', opacity: 0.08 }),
        svgEl('polygon', { points: '720,0 1060,0 1160,720 840,720', fill: '#fbbf24', opacity: 0.07 }),
        // Crimson velvet side theater curtains with scalloped folds
        svgEl('path', { d: 'M0,0 L126,0 C110,130 92,230 56,318 C92,392 108,520 96,720 L0,720 Z', fill: '#7f1d1d' }),
        svgEl('path', { d: 'M0,0 L94,0 C78,125 66,225 38,318 C64,395 76,520 66,720 L0,720 Z', fill: '#991b1b' }),
        svgEl('path', { d: 'M0,0 L56,0 C48,130 38,230 22,318 C36,395 44,520 34,720 L0,720 Z', fill: '#b91c1c', opacity: 0.65 }),
        svgEl('path', { d: 'M1280,0 L1154,0 C1170,130 1188,230 1224,318 C1188,392 1172,520 1184,720 L1280,720 Z', fill: '#7f1d1d' }),
        svgEl('path', { d: 'M1280,0 L1186,0 C1202,125 1214,225 1242,318 C1216,395 1204,520 1214,720 L1280,720 Z', fill: '#991b1b' }),
        svgEl('path', { d: 'M1280,0 L1224,0 C1232,130 1242,230 1258,318 C1244,395 1236,520 1246,720 L1280,720 Z', fill: '#b91c1c', opacity: 0.65 }),
        // Gold rope tie-backs
        svgEl('path', { d: 'M0,312 Q42,334 62,316', fill: 'none', stroke: '#f59e0b', 'stroke-width': 9, 'stroke-linecap': 'round' }),
        svgEl('circle', { cx: 64, cy: 320, r: 8, fill: '#ffd23f' }),
        svgEl('path', { d: 'M1280,312 Q1238,334 1218,316', fill: 'none', stroke: '#f59e0b', 'stroke-width': 9, 'stroke-linecap': 'round' }),
        svgEl('circle', { cx: 1216, cy: 320, r: 8, fill: '#ffd23f' }),
        // Top scalloped crimson valance & golden marquee arch
        svgEl('path', { d: 'M0,0 L1280,0 L1280,46 Q1180,82 1080,44 Q980,82 880,44 Q760,72 640,40 Q520,72 400,44 Q300,82 200,44 Q100,82 0,46 Z', fill: '#5c1111' }),
        svgEl('path', { d: 'M110,42 Q640,-10 1170,42', fill: 'none', stroke: '#f59e0b', 'stroke-width': 4, opacity: 0.65 }),
        ...bulbs,
        // Cut-paper clay stars & clouds in corners
        svgEl('path', { d: 'M140,615 C140,590 165,578 190,590 C210,566 250,572 260,598 C286,598 298,622 284,644 L132,644 C118,634 122,616 140,615 Z', fill: '#dbeafe', opacity: 0.14 }),
        svgEl('path', { d: 'M1000,618 C1000,596 1022,584 1044,595 C1066,574 1106,578 1118,604 C1140,604 1152,626 1138,644 L992,644 C980,636 984,619 1000,618 Z', fill: '#fef3c7', opacity: 0.14 }),
        svgEl('path', { d: 'M158,136 L164,154 L182,160 L164,166 L158,184 L152,166 L134,160 L152,154 Z', fill: '#ffd23f', opacity: 0.72 }),
        svgEl('path', { d: 'M1122,126 L1128,142 L1144,148 L1128,154 L1122,170 L1116,154 L1100,148 L1116,142 Z', fill: '#38bdf8', opacity: 0.7 }),
        svgEl('path', { d: 'M1146,515 L1150,527 L1162,531 L1150,535 L1146,547 L1142,535 L1130,531 L1142,527 Z', fill: '#fb7185', opacity: 0.65 })
      ]);
    }

    if (gid === 'bluffalo') {
      return root([
        // 1970s diagonal retro studio stripes in outer corners
        svgEl('polygon', { points: '0,0 145,0 0,340', fill: '#c2410c', opacity: 0.28 }),
        svgEl('polygon', { points: '145,0 245,0 0,560 0,340', fill: '#d97706', opacity: 0.22 }),
        svgEl('polygon', { points: '245,0 320,0 10,720 0,720 0,560', fill: '#0f766e', opacity: 0.2 }),
        svgEl('polygon', { points: '1280,0 1135,0 1280,340', fill: '#c2410c', opacity: 0.28 }),
        svgEl('polygon', { points: '1135,0 1035,0 1280,560 1280,340', fill: '#d97706', opacity: 0.22 }),
        svgEl('polygon', { points: '1035,0 960,0 1270,720 1280,720 1280,560', fill: '#0f766e', opacity: 0.2 }),
        // Walnut studio proscenium outer frame & brass pinstripe
        svgEl('rect', { x: 0, y: 0, width: 1280, height: 18, fill: '#26140c' }),
        svgEl('rect', { x: 0, y: 18, width: 1280, height: 3, fill: '#d4a24c', opacity: 0.85 }),
        svgEl('rect', { x: 0, y: 0, width: 18, height: 720, fill: '#26140c' }),
        svgEl('rect', { x: 18, y: 18, width: 3, height: 702, fill: '#d4a24c', opacity: 0.55 }),
        svgEl('rect', { x: 1262, y: 0, width: 18, height: 720, fill: '#26140c' }),
        svgEl('rect', { x: 1259, y: 18, width: 3, height: 702, fill: '#d4a24c', opacity: 0.55 }),
        // Subtle 70s rounded proscenium corners
        svgEl('path', { d: 'M18,18 L140,18 Q18,18 18,140 Z', fill: '#26140c' }),
        svgEl('path', { d: 'M1262,18 L1140,18 Q1262,18 1262,140 Z', fill: '#26140c' }),
        // Chrome studio ribbon microphone silhouette (bottom-left)
        svgEl('g', { transform: 'translate(34, 520)', opacity: 0.45 },
          svgEl('rect', { x: 18, y: 20, width: 42, height: 68, rx: 21, fill: '#d6d3d1', stroke: '#78716c', 'stroke-width': 3 }),
          svgEl('line', { x1: 24, y1: 36, x2: 54, y2: 36, stroke: '#44403c', 'stroke-width': 2 }),
          svgEl('line', { x1: 24, y1: 48, x2: 54, y2: 48, stroke: '#44403c', 'stroke-width': 2 }),
          svgEl('line', { x1: 24, y1: 60, x2: 54, y2: 60, stroke: '#44403c', 'stroke-width': 2 }),
          svgEl('line', { x1: 24, y1: 72, x2: 54, y2: 72, stroke: '#44403c', 'stroke-width': 2 }),
          svgEl('path', { d: 'M10,58 Q10,98 39,98 Q68,98 68,58', fill: 'none', stroke: '#a8a29e', 'stroke-width': 5 }),
          svgEl('rect', { x: 35, y: 98, width: 8, height: 102, fill: '#78716c' })
        ),
        // Glowing ON AIR tube-lamp box (bottom-right)
        svgEl('g', { transform: 'translate(1134, 608)', opacity: 0.85 },
          svgEl('rect', { x: 0, y: 0, width: 112, height: 42, rx: 8, fill: '#3f1212', stroke: '#d4a24c', 'stroke-width': 2.5 }),
          svgEl('rect', { x: 5, y: 5, width: 102, height: 32, rx: 5, fill: '#dc2626', opacity: 0.82 }),
          svgEl('text', { x: 56, y: 27, 'text-anchor': 'middle', fill: '#fff8ea', 'font-family': 'Archivo Black, sans-serif', 'font-size': 15, 'letter-spacing': 1.5 }, 'ON AIR')
        )
      ]);
    }

    if (gid === 'doodle_duel') {
      const rays = [];
      for (let i = 0; i < 20; i++) {
        const a1 = (i / 20) * Math.PI * 2;
        const a2 = a1 + 0.09;
        const x1 = 640 + Math.cos(a1) * 900;
        const y1 = 360 + Math.sin(a1) * 900;
        const x2 = 640 + Math.cos(a2) * 900;
        const y2 = 360 + Math.sin(a2) * 900;
        rays.push(svgEl('polygon', { points: `640,360 ${x1.toFixed(0)},${y1.toFixed(0)} ${x2.toFixed(0)},${y2.toFixed(0)}`, fill: '#ffffff', opacity: 0.055 }));
      }
      return root([
        svgEl('defs', {},
          svgEl('linearGradient', { id: 'dd-beam-l-grad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
            svgEl('stop', { offset: '0%', 'stop-color': '#7dd3fc', 'stop-opacity': '0.52' }),
            svgEl('stop', { offset: '55%', 'stop-color': '#38bdf8', 'stop-opacity': '0.28' }),
            svgEl('stop', { offset: '100%', 'stop-color': '#0284c7', 'stop-opacity': '0.06' })
          ),
          svgEl('linearGradient', { id: 'dd-beam-r-grad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
            svgEl('stop', { offset: '0%', 'stop-color': '#fda4af', 'stop-opacity': '0.54' }),
            svgEl('stop', { offset: '55%', 'stop-color': '#fb7185', 'stop-opacity': '0.3' }),
            svgEl('stop', { offset: '100%', 'stop-color': '#e11d48', 'stop-opacity': '0.06' })
          ),
          svgEl('radialGradient', { id: 'dd-pool-l-grad', cx: '50%', cy: '50%', r: '50%' },
            svgEl('stop', { offset: '0%', 'stop-color': '#7dd3fc', 'stop-opacity': '0.58' }),
            svgEl('stop', { offset: '52%', 'stop-color': '#38bdf8', 'stop-opacity': '0.26' }),
            svgEl('stop', { offset: '100%', 'stop-color': '#38bdf8', 'stop-opacity': '0' })
          ),
          svgEl('radialGradient', { id: 'dd-pool-r-grad', cx: '50%', cy: '50%', r: '50%' },
            svgEl('stop', { offset: '0%', 'stop-color': '#fda4af', 'stop-opacity': '0.38' }),
            svgEl('stop', { offset: '52%', 'stop-color': '#fb7185', 'stop-opacity': '0.16' }),
            svgEl('stop', { offset: '100%', 'stop-color': '#fb7185', 'stop-opacity': '0' })
          )
        ),
        ...rays,
        // Sweeping volumetric cyan & magenta crossed arena spotlights with crisp edge contrast
        svgEl('g', { class: 'scenery-spot-l', style: 'transform-origin: 110px 0px;' },
          svgEl('polygon', { points: '52,-20 168,-20 710,740 270,740', fill: 'url(#dd-beam-l-grad)' }),
          svgEl('polygon', { points: '86,-20 134,-20 575,740 405,740', fill: '#bae6fd', opacity: 0.2 }),
          svgEl('line', { x1: 52, y1: -20, x2: 270, y2: 740, stroke: '#e0f2fe', 'stroke-width': 2.2, opacity: 0.3 }),
          svgEl('line', { x1: 168, y1: -20, x2: 710, y2: 740, stroke: '#e0f2fe', 'stroke-width': 2.2, opacity: 0.3 })
        ),
        svgEl('g', { class: 'scenery-spot-r', style: 'transform-origin: 1170px 0px;' },
          svgEl('polygon', { points: '1112,-20 1228,-20 1010,740 570,740', fill: 'url(#dd-beam-r-grad)', opacity: 0.72 }),
          svgEl('polygon', { points: '1146,-20 1194,-20 875,740 705,740', fill: '#fecdd3', opacity: 0.14 }),
          svgEl('line', { x1: 1112, y1: -20, x2: 570, y2: 740, stroke: '#ffe4e6', 'stroke-width': 2, opacity: 0.22 }),
          svgEl('line', { x1: 1228, y1: -20, x2: 1010, y2: 740, stroke: '#ffe4e6', 'stroke-width': 2, opacity: 0.22 })
        ),
        // Soft glowing animated arena floor spotlight pools
        svgEl('ellipse', { class: 'scenery-spot-pool-l', cx: 390, cy: 616, rx: 220, ry: 52, fill: 'url(#dd-pool-l-grad)' }),
        svgEl('ellipse', { class: 'scenery-spot-pool-r', cx: 890, cy: 616, rx: 220, ry: 52, fill: 'url(#dd-pool-r-grad)' }),
        // Wrestling ring turnbuckle ropes placed below the title band
        svgEl('line', { x1: 0, y1: 240, x2: 1280, y2: 240, stroke: '#ffffff', 'stroke-width': 2.5, opacity: 0.10 }),
        svgEl('line', { x1: 0, y1: 370, x2: 1280, y2: 370, stroke: '#ff2d6f', 'stroke-width': 2.5, opacity: 0.10 }),
        svgEl('line', { x1: 0, y1: 500, x2: 1280, y2: 500, stroke: '#38bdf8', 'stroke-width': 2.5, opacity: 0.10 }),
        // Roaring wrestling crowd silhouettes along bottom edge
        svgEl('path', {
          d: 'M0,720 L0,645 Q28,622 46,648 Q70,618 98,645 L108,595 L122,595 L126,648 Q158,615 186,646 Q216,620 246,650 Q278,618 310,648 L314,610 L328,610 L336,652 Q382,626 420,656 Q466,628 504,658 Q554,624 598,658 Q640,626 688,658 Q736,624 780,658 Q830,628 874,656 Q914,624 958,650 L968,604 L982,604 L992,650 Q1034,620 1072,648 Q1112,618 1148,648 L1162,586 L1188,586 L1192,642 Q1226,618 1256,645 L1280,636 L1280,720 Z',
          fill: '#080714',
          opacity: 0.72
        }),
        // Foam finger highlight
        svgEl('rect', { x: 1164, y: 589, width: 10, height: 32, rx: 5, fill: '#facc15', opacity: 0.5 })
      ]);
    }

    if (gid === 'vibe_scale') {
      return root([
        // Warm oak chalkboard wood molding border
        svgEl('rect', { x: 0, y: 0, width: 1280, height: 18, fill: '#6b4226' }),
        svgEl('rect', { x: 0, y: 18, width: 1280, height: 4, fill: '#3d2413' }),
        svgEl('rect', { x: 0, y: 0, width: 18, height: 720, fill: '#6b4226' }),
        svgEl('rect', { x: 1262, y: 0, width: 18, height: 720, fill: '#6b4226' }),
        svgEl('rect', { x: 0, y: 696, width: 1280, height: 24, fill: '#5b371e' }),
        svgEl('rect', { x: 0, y: 692, width: 1280, height: 6, fill: '#8a5733' }),
        // Chalk sticks & felt eraser on bottom chalk tray
        svgEl('rect', { x: 102, y: 684, width: 42, height: 8, rx: 3, fill: '#f4f7f2', opacity: 0.9 }),
        svgEl('rect', { x: 156, y: 685, width: 32, height: 7, rx: 3, fill: '#fef08a', opacity: 0.85 }),
        svgEl('rect', { x: 1110, y: 676, width: 68, height: 16, rx: 2, fill: '#3f2e21' }),
        svgEl('rect', { x: 1110, y: 676, width: 68, height: 6, rx: 2, fill: '#d6d3d1', opacity: 0.75 }),
        // Hand-drawn chalk doodles in outer left/right margins
        svgEl('g', { fill: 'none', stroke: '#e8f4ef', 'stroke-width': 2.2, opacity: 0.24, 'stroke-linecap': 'round' },
          // Bubbling Erlenmeyer flask (left)
          svgEl('path', { d: 'M56,160 L82,160 M63,160 L63,188 L40,242 Q37,252 48,252 L90,252 Q101,252 98,242 L75,188 L75,160' }),
          svgEl('circle', { cx: 66, cy: 142, r: 5 }),
          svgEl('circle', { cx: 76, cy: 128, r: 7 }),
          svgEl('path', { d: 'M48,232 Q68,224 90,232' }),
          // Sine wave graph (bottom-left)
          svgEl('line', { x1: 36, y1: 495, x2: 112, y2: 495 }),
          svgEl('line', { x1: 36, y1: 455, x2: 36, y2: 535 }),
          svgEl('path', { d: 'M36,495 Q55,462 74,495 T112,495', stroke: '#67e8f9' }),
          // Protractor arc (top-right)
          svgEl('path', { d: 'M1168,200 A44,44 0 0,1 1244,200 Z' }),
          svgEl('line', { x1: 1206, y1: 200, x2: 1206, y2: 158 }),
          svgEl('line', { x1: 1206, y1: 200, x2: 1236, y2: 170 }),
          // Ruler ticks (bottom-right)
          svgEl('rect', { x: 1188, y: 420, width: 32, height: 112, rx: 3 }),
          svgEl('path', { d: 'M1188,438 H1202 M1188,456 H1198 M1188,474 H1204 M1188,492 H1198 M1188,510 H1204' })
        ),
        svgEl('text', { x: 46, y: 310, fill: '#fef08a', opacity: 0.25, 'font-family': 'Patrick Hand, cursive', 'font-size': 22, transform: 'rotate(-8 46 310)' }, 'v ~ 10?'),
        svgEl('text', { x: 1164, y: 264, fill: '#67e8f9', opacity: 0.24, 'font-family': 'Patrick Hand, cursive', 'font-size': 20, transform: 'rotate(7 1164 264)' }, 'E = mc²'),
        svgEl('text', { x: 1160, y: 584, fill: '#e8f4ef', opacity: 0.22, 'font-family': 'Patrick Hand, cursive', 'font-size': 20, transform: 'rotate(-6 1160 584)' }, 'Δ = 0.0')
      ]);
    }

    if (gid === 'slide_sabotage') {
      return root([
        // Subtle conical projector beam from bottom-center
        svgEl('polygon', { points: '540,720 740,720 1160,40 120,40', fill: '#fffbeb', opacity: 0.06 }),
        // Brushed-aluminum pull-down projector screen roller housing across top
        svgEl('rect', { x: 0, y: 0, width: 1280, height: 22, fill: '#2c313c' }),
        svgEl('rect', { x: 84, y: 12, width: 1112, height: 20, rx: 10, fill: '#94a3b8' }),
        svgEl('rect', { x: 84, y: 14, width: 1112, height: 6, rx: 3, fill: '#e2e8f0', opacity: 0.72 }),
        svgEl('rect', { x: 76, y: 8, width: 16, height: 28, rx: 4, fill: '#334155' }),
        svgEl('rect', { x: 1188, y: 8, width: 16, height: 28, rx: 4, fill: '#334155' }),
        // Auditorium dark silhouettes along bottom edge
        svgEl('path', {
          d: 'M0,720 L0,664 Q42,638 82,664 Q122,630 166,668 Q210,636 254,672 Q302,642 350,676 Q394,648 440,680 L840,680 Q886,646 930,676 Q978,638 1024,672 Q1072,634 1116,668 Q1162,632 1206,664 Q1244,640 1280,662 L1280,720 Z',
          fill: '#0a0c10',
          opacity: 0.78
        }),
        // tiny glowing laptop/phone glints in auditorium
        svgEl('circle', { cx: 185, cy: 642, r: 22, fill: '#facc15', opacity: 0.08 }),
        svgEl('circle', { cx: 1094, cy: 642, r: 22, fill: '#38bdf8', opacity: 0.08 })
      ]);
    }

    if (gid === 'clue_babble') {
      return root([
        // Retro enameled fridge outer bevel & rounded chrome door trim
        svgEl('rect', { x: 0, y: 0, width: 1280, height: 14, fill: '#d1e7e5', opacity: 0.45 }),
        svgEl('rect', { x: 0, y: 0, width: 14, height: 720, fill: '#d1e7e5', opacity: 0.35 }),
        svgEl('rect', { x: 1266, y: 0, width: 14, height: 720, fill: '#0b2f32', opacity: 0.55 }),
        svgEl('line', { x1: 22, y1: 112, x2: 1258, y2: 112, stroke: '#ffffff', 'stroke-width': 2, opacity: 0.14 }),
        // Vertical chrome refrigerator door handle on right edge
        svgEl('rect', { x: 1226, y: 218, width: 22, height: 22, rx: 5, fill: '#64748b' }),
        svgEl('rect', { x: 1226, y: 472, width: 22, height: 22, rx: 5, fill: '#64748b' }),
        svgEl('rect', { x: 1230, y: 212, width: 18, height: 286, rx: 9, fill: '#e2e8f0', stroke: '#475569', 'stroke-width': 2 }),
        svgEl('rect', { x: 1234, y: 220, width: 5, height: 270, rx: 2.5, fill: '#ffffff', opacity: 0.85 }),
        // Playful decorative 3D fridge magnets around outer margins
        svgEl('g', { transform: 'translate(38, 152) rotate(-14)' },
          svgEl('path', { d: 'M18,2 L23,13 L35,14 L26,22 L29,34 L18,27 L7,34 L10,22 L1,14 L13,13 Z', fill: '#facc15', stroke: '#854d0e', 'stroke-width': 2 })
        ),
        svgEl('g', { transform: 'translate(36, 360) rotate(9)' },
          svgEl('rect', { x: 0, y: 6, width: 26, height: 26, rx: 5, fill: '#fff8ea', stroke: '#0f172a', 'stroke-width': 2 }),
          svgEl('path', { d: 'M26,12 Q35,12 35,19 Q35,26 26,26', fill: 'none', stroke: '#fff8ea', 'stroke-width': 4 }),
          svgEl('rect', { x: 4, y: 10, width: 18, height: 8, rx: 2, fill: '#78350f' })
        ),
        svgEl('g', { transform: 'translate(42, 540) rotate(-10)' },
          svgEl('polygon', { points: '16,0 4,18 14,18 10,34 26,14 16,14', fill: '#fb7185', stroke: '#881337', 'stroke-width': 2 })
        ),
        svgEl('g', { transform: 'translate(1196, 130) rotate(12)' },
          svgEl('path', { d: 'M16,28 C16,28 2,19 2,10 C2,4 7,1 12,1 C14,1 16,3 16,5 C16,3 18,1 20,1 C25,1 30,4 30,10 C30,19 16,28 16,28 Z', fill: '#f43f5e', stroke: '#881337', 'stroke-width': 2 })
        ),
        svgEl('g', { transform: 'translate(1188, 560) rotate(-18)' },
          svgEl('path', { d: 'M6,28 Q26,28 32,4 Q24,14 4,20 Z', fill: '#fde047', stroke: '#854d0e', 'stroke-width': 2 })
        )
      ]);
    }

    if (gid === 'flea_market') {
      const buntingColors = ['#b91c1c', '#d97706', '#fef3c7', '#15803d', '#ca8a04'];
      const bunting = [];
      for (let i = 0; i < 16; i++) {
        const x1 = 40 + i * 75;
        const x2 = x1 + 54;
        const xm = (x1 + x2) / 2;
        const yTop = 26 + Math.sin((i / 15) * Math.PI) * 20;
        bunting.push(svgEl('polygon', { points: `${x1},${yTop.toFixed(0)} ${x2},${yTop.toFixed(0)} ${xm},${(yTop + 34).toFixed(0)}`, fill: buntingColors[i % buntingColors.length], opacity: 0.72 }));
      }
      const edisons = [];
      for (let i = 0; i < 9; i++) {
        const bx = 90 + i * 138;
        const by = 28 + Math.sin((i / 8) * Math.PI) * 22;
        edisons.push(svgEl('circle', { cx: bx, cy: by.toFixed(0), r: 16, fill: '#fcd34d', opacity: 0.2 }));
        edisons.push(svgEl('circle', { cx: bx, cy: by.toFixed(0), r: 5.5, fill: '#fff8d6', opacity: 0.92 }));
      }
      return root([
        // Warm dark-oak shop cornice top beam
        svgEl('rect', { x: 0, y: 0, width: 1280, height: 18, fill: '#220b09' }),
        svgEl('rect', { x: 0, y: 18, width: 1280, height: 3, fill: '#c9a24b', opacity: 0.75 }),
        svgEl('path', { d: 'M0,26 Q640,68 1280,26', fill: 'none', stroke: '#1c1917', 'stroke-width': 2.5 }),
        ...bunting,
        ...edisons,
        // Side burgundy velvet valance hints
        svgEl('path', { d: 'M0,0 L76,0 L26,240 L0,300 Z', fill: '#3f0c18', opacity: 0.7 }),
        svgEl('path', { d: 'M1280,0 L1204,0 L1254,240 L1280,300 Z', fill: '#3f0c18', opacity: 0.7 }),
        // Carved antique oak shop counter across bottom
        svgEl('rect', { x: 0, y: 660, width: 1280, height: 60, fill: '#2b140d' }),
        svgEl('rect', { x: 0, y: 656, width: 1280, height: 6, fill: '#a16207', opacity: 0.65 }),
        svgEl('rect', { x: 0, y: 678, width: 1280, height: 2, fill: '#57281a' })
      ]);
    }

    if (gid === 'housemate_chaos') {
      if (ph === 'boomerang') {
        const rays = [];
        for (let i = 0; i < 24; i++) {
          const a1 = (i / 24) * Math.PI * 2;
          const a2 = a1 + 0.13;
          rays.push(svgEl('polygon', {
            points: `640,360 ${(640 + Math.cos(a1) * 900).toFixed(0)},${(360 + Math.sin(a1) * 900).toFixed(0)} ${(640 + Math.cos(a2) * 900).toFixed(0)},${(360 + Math.sin(a2) * 900).toFixed(0)}`,
            fill: '#ffbe0b',
            opacity: i % 2 === 0 ? 0.2 : 0.08
          }));
        }
        return root([
          ...rays,
          svgEl('rect', { x: 24, y: 24, width: 1232, height: 672, fill: 'none', stroke: '#ffffff', 'stroke-width': 2, opacity: 0.22, 'stroke-dasharray': '48 1136' })
        ]);
      }
      return root([
        // Tropical villa sunset corner palm silhouettes
        svgEl('g', { fill: '#1e0826', opacity: 0.56 },
          svgEl('path', { d: 'M-10,0 Q95,12 162,74 Q92,50 40,68 Q78,96 92,158 Q46,102 10,96 Q38,144 36,204 Q10,148 -10,118 Z' }),
          svgEl('path', { d: 'M1290,0 Q1185,12 1118,74 Q1188,50 1240,68 Q1202,96 1188,158 Q1234,102 1270,96 Q1242,144 1244,204 Q1270,148 1290,118 Z' })
        ),
        // Subtle glossy studio sweep light
        svgEl('ellipse', { cx: 640, cy: 140, rx: 560, ry: 260, fill: '#ff4fa3', opacity: 0.14 }),
        // Authentic broadcast camcorder viewfinder brackets & metadata
        svgEl('g', { fill: 'none', stroke: '#ffffff', 'stroke-width': 3, opacity: 0.48 },
          svgEl('path', { d: 'M24,64 L24,24 L64,24' }),
          svgEl('path', { d: 'M1216,24 L1256,24 L1256,64' }),
          svgEl('path', { d: 'M24,656 L24,696 L64,696' }),
          svgEl('path', { d: 'M1216,696 L1256,696 L1256,656' }),
          svgEl('path', { d: 'M630,360 L650,360 M640,350 L640,370', 'stroke-width': 1.5, opacity: 0.35 })
        ),
        svgEl('text', { x: 42, y: 682, fill: '#ffffff', opacity: 0.52, 'font-family': 'Space Mono, monospace', 'font-size': 12, 'font-weight': 700 }, 'HD 60P'),
        svgEl('g', { transform: 'translate(1196, 668)', opacity: 0.55 },
          svgEl('rect', { x: 0, y: 0, width: 32, height: 15, rx: 2, fill: 'none', stroke: '#fff', 'stroke-width': 2 }),
          svgEl('rect', { x: 3, y: 3, width: 20, height: 9, fill: '#4ade80' }),
          svgEl('rect', { x: 32, y: 4, width: 3, height: 7, fill: '#fff' })
        )
      ]);
    }

    if (gid === 'sort_sprint') {
      const gears = [];
      for (let i = 0; i < 12; i++) {
        const gx = 54 + i * 106;
        gears.push(svgEl('g', { transform: `translate(${gx}, 694)` },
          svgEl('g', { class: 'scenery-gear' },
            svgEl('circle', { cx: 0, cy: 0, r: 22, fill: '#334155', stroke: '#94a3b8', 'stroke-width': 3 }),
            svgEl('circle', { cx: 0, cy: 0, r: 7, fill: '#facc15' }),
            svgEl('line', { x1: -16, y1: 0, x2: 16, y2: 0, stroke: '#cbd5e1', 'stroke-width': 2.5 }),
            svgEl('line', { x1: 0, y1: -16, x2: 0, y2: 16, stroke: '#cbd5e1', 'stroke-width': 2.5 })
          )
        ));
      }
      return root([
        // Overhead industrial steel gantry beam + trusses
        svgEl('rect', { x: 0, y: 0, width: 1280, height: 28, fill: '#0f172a' }),
        svgEl('rect', { x: 0, y: 24, width: 1280, height: 6, fill: '#facc15', opacity: 0.72 }),
        // Steel I-beam side pillars with rivets
        svgEl('rect', { x: 0, y: 28, width: 24, height: 692, fill: '#1e293b' }),
        svgEl('rect', { x: 18, y: 28, width: 6, height: 692, fill: '#475569' }),
        svgEl('rect', { x: 1256, y: 28, width: 24, height: 692, fill: '#1e293b' }),
        svgEl('rect', { x: 1256, y: 28, width: 6, height: 692, fill: '#475569' }),
        // Caution beacons left & right
        svgEl('circle', { cx: 48, cy: 52, r: 16, fill: '#facc15', opacity: 0.2 }),
        svgEl('circle', { cx: 48, cy: 52, r: 7, fill: '#facc15' }),
        svgEl('circle', { cx: 1232, cy: 52, r: 16, fill: '#facc15', opacity: 0.2 }),
        svgEl('circle', { cx: 1232, cy: 52, r: 7, fill: '#facc15' }),
        // Conveyor belt bed & spinning steel roller gears
        svgEl('rect', { x: 0, y: 668, width: 1280, height: 52, fill: '#0f172a' }),
        svgEl('rect', { x: 0, y: 666, width: 1280, height: 5, fill: '#64748b' }),
        ...gears
      ]);
    }

    if (gid === 'chores_from_hell') {
      // 1950s UPA mid-century scalloped gingham valance, atomic starbursts & diner floor
      const checks = [];
      for (let i = 0; i < 40; i++) {
        checks.push(svgEl('rect', { x: i * 32, y: 678, width: 32, height: 22, fill: i % 2 === 0 ? '#18181b' : '#f8f4e8' }));
        checks.push(svgEl('rect', { x: i * 32, y: 700, width: 32, height: 22, fill: i % 2 === 1 ? '#18181b' : '#f8f4e8' }));
      }
      const scallops = [];
      for (let i = 0; i < 20; i++) {
        const cx = i * 64 + 32;
        scallops.push(svgEl('path', { d: `M${i * 64},0 L${(i + 1) * 64},0 L${(i + 1) * 64},20 Q${cx},44 ${i * 64},20 Z`, fill: i % 2 === 0 ? '#dc2626' : '#fef2f2' }));
      }
      return root([
        ...scallops,
        svgEl('line', { x1: 0, y1: 18, x2: 1280, y2: 18, stroke: '#991b1b', 'stroke-width': 2, 'stroke-dasharray': '6 4', opacity: 0.5 }),
        // UPA mid-century atomic starbursts & boomerangs
        svgEl('g', { stroke: '#fde68a', 'stroke-width': 3, opacity: 0.42 },
          svgEl('line', { x1: 72, y1: 180, x2: 72, y2: 244 }),
          svgEl('line', { x1: 40, y1: 212, x2: 104, y2: 212 }),
          svgEl('line', { x1: 50, y1: 190, x2: 94, y2: 234 }),
          svgEl('line', { x1: 94, y1: 190, x2: 50, y2: 234 }),
          svgEl('circle', { cx: 72, cy: 212, r: 8, fill: '#fb7185', stroke: 'none' })
        ),
        svgEl('path', { d: 'M36,480 Q68,412 124,432 Q74,458 60,518 Z', fill: '#ffd166', opacity: 0.34 }),
        svgEl('path', { d: 'M1222,420 Q1168,386 1144,442 Q1190,428 1228,472 Z', fill: '#fb7185', opacity: 0.34 }),
        // Cute retro teal sunburst wall clock in top-right margin
        svgEl('g', { transform: 'translate(1204, 148)', opacity: 0.8 },
          svgEl('line', { x1: 0, y1: -44, x2: 0, y2: 44, stroke: '#ffd166', 'stroke-width': 3 }),
          svgEl('line', { x1: -44, y1: 0, x2: 44, y2: 0, stroke: '#ffd166', 'stroke-width': 3 }),
          svgEl('line', { x1: -32, y1: -32, x2: 32, y2: 32, stroke: '#ffd166', 'stroke-width': 2.5 }),
          svgEl('line', { x1: -32, y1: 32, x2: 32, y2: -32, stroke: '#ffd166', 'stroke-width': 2.5 }),
          svgEl('circle', { cx: 0, cy: 0, r: 22, fill: '#fef9c3', stroke: '#1f1912', 'stroke-width': 3 }),
          svgEl('line', { x1: 0, y1: 0, x2: 0, y2: -13, stroke: '#1f1912', 'stroke-width': 3, 'stroke-linecap': 'round' }),
          svgEl('line', { x1: 0, y1: 0, x2: 10, y2: 6, stroke: '#dc2626', 'stroke-width': 2.5, 'stroke-linecap': 'round' })
        ),
        // Black & white checkered diner floor strip
        ...checks
      ]);
    }

    if (gid === 'dream_deck') {
      const fireflies = [
        [88, 220, 4], [140, 420, 3], [116, 560, 5], [1180, 190, 4.5], [1140, 450, 3.5], [1204, 580, 5],
        [320, 108, 3], [960, 118, 3.5], [220, 620, 3], [1050, 635, 3]
      ];
      return root([
        // Candlelit warm radial halos
        svgEl('circle', { cx: 90, cy: 610, r: 160, fill: '#f59e0b', opacity: 0.1 }),
        svgEl('circle', { cx: 1190, cy: 610, r: 160, fill: '#f59e0b', opacity: 0.1 }),
        // Draped deep-indigo velvet corner curtains with gold trim
        svgEl('path', { d: 'M0,0 L122,0 Q92,165 44,296 L0,360 Z', fill: '#0f0a21', opacity: 0.85 }),
        svgEl('path', { d: 'M0,0 L122,0 Q92,165 44,296', fill: 'none', stroke: '#d4a24c', 'stroke-width': 2.5, opacity: 0.65 }),
        svgEl('path', { d: 'M1280,0 L1158,0 Q1188,165 1236,296 L1280,360 Z', fill: '#0f0a21', opacity: 0.85 }),
        svgEl('path', { d: 'M1280,0 L1158,0 Q1188,165 1236,296', fill: 'none', stroke: '#d4a24c', 'stroke-width': 2.5, opacity: 0.65 }),
        // Hanging brass crescent moon & star mobile pendants
        svgEl('line', { x1: 92, y1: 0, x2: 92, y2: 120, stroke: '#e8b954', 'stroke-width': 1.5, opacity: 0.72 }),
        svgEl('path', { d: 'M98,118 A18,18 0 1,0 98,154 A14,14 0 1,1 98,118 Z', fill: '#f5c96b' }),
        svgEl('line', { x1: 1190, y1: 0, x2: 1190, y2: 108, stroke: '#e8b954', 'stroke-width': 1.5, opacity: 0.72 }),
        svgEl('path', { d: 'M1190,108 L1195,122 L1209,127 L1195,132 L1190,146 L1185,132 L1171,127 L1185,122 Z', fill: '#f5c96b' }),
        // Art-Nouveau filigree corner flourishes
        svgEl('g', { fill: 'none', stroke: '#e8b954', 'stroke-width': 1.8, opacity: 0.42 },
          svgEl('path', { d: 'M24,620 Q24,696 100,696' }),
          svgEl('circle', { cx: 34, cy: 686, r: 5 }),
          svgEl('path', { d: 'M1256,620 Q1256,696 1180,696' }),
          svgEl('circle', { cx: 1246, cy: 686, r: 5 })
        ),
        // Drifting golden firefly orbs
        ...fireflies.map(([cx, cy, r], idx) => svgEl('circle', {
          cx,
          cy,
          r,
          fill: '#fde68a',
          class: 'scenery-firefly',
          style: `animation-delay: ${(idx * 0.45).toFixed(2)}s;`
        }))
      ]);
    }

    if (gid === 'maraton') {
      const flagColors = ['#ec4899', '#f59e0b', '#06b6d4', '#84cc16', '#f97316', '#a855f7'];
      const buildBunting = (x1, y1, x2, y2, count) => {
        const nodes = [svgEl('path', {
          d: `M${x1},${y1} Q${(x1 + x2) / 2},${Math.max(y1, y2) + 46} ${x2},${y2}`,
          fill: 'none',
          stroke: '#fde68a',
          'stroke-width': 2.4,
          opacity: 0.72
        })];
        for (let i = 0; i < count; i++) {
          const u = (i + 0.5) / count;
          const cx = (1 - u) * (1 - u) * x1 + 2 * (1 - u) * u * ((x1 + x2) / 2) + u * u * x2;
          const cy = (1 - u) * (1 - u) * y1 + 2 * (1 - u) * u * (Math.max(y1, y2) + 46) + u * u * y2;
          const col = flagColors[i % flagColors.length];
          nodes.push(svgEl('g', { transform: `translate(${cx.toFixed(1)} ${cy.toFixed(1)})` },
            svgEl('path', { d: 'M-18,0 L18,0 L18,24 L9,18 L0,27 L-9,18 L-18,24 Z', fill: col, stroke: '#1b0f2e', 'stroke-width': 1.5, opacity: 0.86 }),
            svgEl('circle', { cx: 0, cy: 10, r: 3.5, fill: '#fff8d6', opacity: 0.75 }),
            svgEl('circle', { cx: -9, cy: 7, r: 1.6, fill: '#1b0f2e', opacity: 0.45 }),
            svgEl('circle', { cx: 9, cy: 7, r: 1.6, fill: '#1b0f2e', opacity: 0.45 })
          ));
        }
        return nodes;
      };
      const checks = [];
      for (let i = 0; i < 32; i++) {
        if (i % 2 === 0) {
          checks.push(svgEl('rect', { x: i * 40, y: 698, width: 40, height: 11, fill: '#fff8d6', opacity: 0.2 }));
        } else {
          checks.push(svgEl('rect', { x: i * 40, y: 709, width: 40, height: 11, fill: '#fff8d6', opacity: 0.2 }));
        }
      }
      const crowd = [];
      for (let i = 0; i < 28; i++) {
        const cx = 22 + i * 46;
        const r = 14 + (i % 3) * 4;
        const cy = 690 + (i % 2) * 8;
        crowd.push(svgEl('circle', { cx, cy, r, fill: '#1e0b36', opacity: 0.62 }));
        crowd.push(svgEl('ellipse', { cx, cy: cy + 20, rx: r + 8, ry: 16, fill: '#1e0b36', opacity: 0.62 }));
      }
      return root([
        // Warm fiesta stadium floodlights
        svgEl('polygon', { points: '120,0 440,0 520,720 40,720', fill: '#f59e0b', opacity: 0.07 }),
        svgEl('polygon', { points: '840,0 1160,0 1240,720 760,720', fill: '#ec4899', opacity: 0.07 }),
        svgEl('polygon', { points: '480,0 800,0 920,720 360,720', fill: '#06b6d4', opacity: 0.05 }),
        // Subtle sunlit stadium arches
        svgEl('path', { d: 'M-20,660 Q640,510 1300,660 L1300,720 L-20,720 Z', fill: '#2e1065', opacity: 0.36 }),
        // Papel picado bunting strung across both top corners
        ...buildBunting(-10, 44, 460, 12, 9),
        ...buildBunting(820, 12, 1290, 44, 9),
        // Cheering crowd silhouettes & subtle checkered race trim
        ...crowd,
        ...checks
      ]);
    }

    return null;
  }

  function updateTvWorldScenery(gid, ph) {
    if (ROLE !== 'tv') return;
    const host = document.getElementById('tv-world-scenery');
    if (!host) return;
    const key = `${gid}|${ph}`;
    if (key === app.lastSceneryKey) return;
    app.lastSceneryKey = key;
    if (gid === 'lobby' || ph === 'lobby' || ph === 'gameover' || ph === 'scoreboard') {
      replaceChildrenSafe(host, null);
      return;
    }
    replaceChildrenSafe(host, buildWorldScenerySvg(gid, ph));
  }

  function getActivePlayerId(st) {
    const v = (st && st.view) || {};
    return asStr(v.active_pid || v.storyteller_id || v.presenter_id || v.active_player_id);
  }

  function selectCastBarPlayers(players, activePid) {
    const list = asArr(players);
    const n = list.length;
    if (n <= 8) return { density: 'few', shown: list, overflow: 0 };
    const ranked = [...list].sort((a, b) => asNum(b.score) - asNum(a.score));
    const cap = n <= 16 ? 10 : 8;
    const topCount = n <= 16 ? Math.min(cap, n) : 6;
    const chosen = []; const seen = new Set();
    const pushIfNew = (p) => {
      if (!p) return;
      const pid = asStr(p.id || p.name);
      if (seen.has(pid) || chosen.length >= cap) return;
      seen.add(pid); chosen.push(p);
    };
    if (activePid) pushIfNew(list.find((p) => asStr(p.id) === activePid || asStr(p.name) === activePid));
    ranked.slice(0, topCount).forEach(pushIfNew);
    list.forEach((p) => { if (chosen.length < cap && (p.is_active || p.is_presenter)) pushIfNew(p); });
    ranked.forEach((p) => { if (chosen.length < cap) pushIfNew(p); });
    return { density: n <= 16 ? 'medium' : 'crowd', shown: chosen, overflow: Math.max(0, n - chosen.length) };
  }

  function updateTvCastBar(st) {
    if (ROLE !== 'tv') return;
    const bar = document.getElementById('tv-cast-bar');
    if (!bar) return;
    const gid = asStr(st && st.game_id);
    const ph = asStr(st && st.phase);
    const players = asArr(st && st.players);
    const hide = !st || players.length === 0 || gid === 'lobby' || ph === 'lobby' || ph === 'gameover' || ph === 'scoreboard';
    bar.hidden = hide;
    if (hide) { delete bar.dataset.density; app.lastCastKey = ''; replaceChildrenSafe(bar, null); return; }
    const activePid = getActivePlayerId(st);
    const mode = getScalingMode(st);
    const teamCount = getTeamCount(st);
    const key = `${activePid}|${mode}|${teamCount}|` + players.map((p) => `${asStr(p.id || p.name)}:${asNum(p.score)}:${p.submitted ? 1 : 0}:${p.team_idx ?? ''}:${p.is_audience ? 1 : 0}`).join('|');
    if (key === app.lastCastKey) return;
    app.lastCastKey = key;
    const { density, shown, overflow } = selectCastBarPlayers(players, activePid);
    bar.dataset.density = density;
    const scalingPill = buildScalingModePill(st);
    const nodes = scalingPill ? [scalingPill] : [];
    shown.forEach((p, idx) => {
      const pid = asStr(p.id || p.name);
      const isAct = Boolean(activePid && (pid === activePid || asStr(p.id) === activePid));
      const tiltDeg = idx % 2 === 0 ? '-2.4deg' : '2.1deg';
      const plateStyle = { '--plate-tilt': tiltDeg };
      if (mode === 'teams' && !p.is_audience) {
        plateStyle['--team-bar'] = TEAM_META[resolvePlayerTeamIdx(p, idx, teamCount) % TEAM_META.length].color;
      }
      nodes.push(el('div', { class: `cast-pod ${p.submitted ? 'is-done' : ''} ${isAct ? 'is-active' : ''}`.trim() },
        el('div', { class: 'cast-avatar-wrap' },
          buildAvatarDot(p, 'cast-avatar'),
          p.is_bot ? el('span', { class: 'bot-badge', 'aria-label': 'Bot' }, iconSvg('bot', { size: 11 })) : null,
          p.submitted ? el('span', { class: 'cast-check', 'aria-label': t('submitted') }, iconSvg('check', { size: 11 })) : null
        ),
        el('div', { class: `cast-plate ${mode === 'teams' && !p.is_audience ? 'has-team-bar' : ''}`.trim(), style: plateStyle },
          el('span', { class: 'cast-name', text: density === 'crowd' ? shortName(p.name, 9) : asStr(p.name) }),
          el('span', { class: 'cast-score', text: String(asNum(p.score)) })
        )
      ));
    });
    if (overflow > 0) nodes.push(el('span', { class: 'cast-more-pill', text: `+${overflow}` }));
    replaceChildrenSafe(bar, nodes);
  }

  function buildHubSpotlight(selGid, st) {
    const styleKey = GAME_STYLE_MAP[selGid] || 'cartoon';
    const artUrl = getGameCardArtUrl(selGid);
    const minP = minPlayersForGame(selGid);
    const canStart = asArr(st && st.players).length >= minP;
    const resumeBanner = selGid === 'maraton' ? buildMaratonResumeBanner(st, false) : null;
    const spotImg = artUrl ? el('img', { id: 'hub-spot-art', class: 'hub-spot-art', src: artUrl, alt: '', decoding: 'sync', loading: 'eager' }) : null;
    if (spotImg && selGid === 'maraton') {
      spotImg.addEventListener('error', () => {
        if (!spotImg.dataset.fellBackLocal) { spotImg.dataset.fellBackLocal = '1'; spotImg.setAttribute('src', assetUrl('/maraton_art/lobby_card.svg')); }
      }, { once: true });
    }
    return el('section', { id: 'hub-spotlight', class: 'hub-spotlight', dataset: { game: selGid, style: styleKey, lang: app.lang } },
      spotImg,
      el('div', { class: 'hub-spot-scrim', 'aria-hidden': 'true' }),
      el('div', { class: 'hub-spot-content' },
        el('div', { class: 'hub-spot-logo', id: 'hub-spot-logo' }, buildGameLogoSvg(selGid, app.lang)),
        el('div', { class: 'hub-spot-meta', id: 'hub-spot-meta' },
          selGid === 'maraton' ? el('span', { class: 'pill pill-amber hub-new-pill', text: t('newBadge') }) : null,
          el('span', { class: 'pill pill-teal', text: genreTag(selGid) })
        ),
        el('p', { class: 'hub-spot-desc', id: 'hub-spot-desc', text: gameHook(selGid) }),
        resumeBanner,
        el('div', { class: `hub-spot-cta ${canStart ? 'is-ready' : ''}`.trim(), id: 'hub-spot-cta', text: canStart ? t('hubStartCue') : t('hubNeedPlayers', { n: minP }) })
      )
    );
  }

  function normalizeLobbyGames(games) {
    const serverList = asArr(games);
    const seen = new Set(serverList.map((g) => asStr(g.id)));
    const list = serverList.length ? [...serverList] : [];
    GAME_ORDER.forEach((id) => {
      if (!seen.has(id)) {
        const m = GAME_META[id];
        list.push({ id, title_en: m.title_en, title_es: m.title_es, pack: m.pack, min_players: m.min });
      }
    });
    return list.slice(0, 12);
  }

  function ensureWiiChannelModal() {
    let dialog = document.getElementById('wii-channel-modal');
    if (dialog) return dialog;
    dialog = el('dialog', {
      id: 'wii-channel-modal',
      class: 'wii-channel-modal',
      'aria-labelledby': 'wii-modal-title'
    });
    dialog.setAttribute('closedby', 'any');
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside = (
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width
        );
        if (!inside) dialog.close();
      });
    }
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      const suppressed = app.suppressModalRemoteClose;
      app.suppressModalRemoteClose = false;
      const hadGame = Boolean(app.wiiModalGame);
      app.wiiModalGame = '';
      if (!suppressed && hadGame && ROLE === 'tv' && app.state && (app.state.phase === 'lobby' || app.state.game_id === 'lobby')) {
        app.lastLobbyCtrlSynced.preview_game = '';
        sendAction('lobby_remote', { preview_game: '' }, { silent: true });
      }
    });
    (document.getElementById('app') || document.body).appendChild(dialog);
    return dialog;
  }

  function stepLobbyChannel(delta, st) {
    const list = normalizeLobbyGames(st && st.view && st.view.games);
    if (!list.length) return '';
    const curId = asStr((app.state && app.state.selected_game) || (st && st.selected_game) || 'quip_clash');
    const idx = Math.max(0, list.findIndex((g) => asStr(g.id) === curId));
    const next = list[(idx + delta + list.length) % list.length];
    const nextId = asStr(next && next.id);
    if (!nextId) return '';
    sendAction('select_game', { game: nextId });
    const latestLc = getLobbyCtrl(app.state || st);
    if (latestLc.preview_game) {
      app.lastLobbyCtrlSynced.preview_game = nextId;
      sendAction('lobby_remote', { preview_game: nextId }, { silent: true });
    }
    return nextId;
  }

  function buildVipChannelSlider(games, selGid, st) {
    const list = normalizeLobbyGames(games);
    const lc = getLobbyCtrl(st);
    const curIdx = Math.max(0, list.findIndex((g) => asStr(g.id) === selGid));
    let programmaticUntil = 0;
    let isPointerDown = false;
    let scrollTimer = null;

    const strip = el('div', {
      id: 'vip-channel-strip',
      class: 'vip-channel-strip',
      role: 'region',
      'aria-roledescription': 'carousel',
      'aria-label': t('vipSwipeChannels'),
      dataset: { activeIdx: String(curIdx), activeGame: selGid }
    });

    const dotsWrap = el('div', { class: 'vip-channel-segments', role: 'tablist', 'aria-label': t('chooseGame') });
    const counterEl = el('span', { class: 'vip-channel-counter', text: `${curIdx + 1} / ${list.length}` });

    const setActiveVisual = (idx) => {
      const clamped = Math.max(0, Math.min(list.length - 1, idx));
      const g = list[clamped];
      const gid = asStr(g && g.id);
      strip.dataset.activeIdx = String(clamped);
      strip.dataset.activeGame = gid;
      counterEl.textContent = `${clamped + 1} / ${list.length}`;
      dotsWrap.querySelectorAll('.vip-channel-seg').forEach((d, di) => {
        const active = di === clamped;
        d.classList.toggle('is-active', active);
        d.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      strip.querySelectorAll('.vip-channel-slide').forEach((sl, si) => {
        sl.classList.toggle('is-active', si === clamped);
      });
      return gid;
    };

    const selectSlideId = (gid) => {
      if (!gid) return;
      const latestSel = asStr((app.state && app.state.selected_game) || '');
      if (gid === latestSel) return;
      sendAction('select_game', { game: gid });
      const latestLc = getLobbyCtrl(app.state || st);
      if (latestLc.preview_game) {
        sendAction('lobby_remote', { preview_game: gid }, { silent: true });
      }
    };

    const goToSlide = (targetIdx, instant = false, broadcast = true) => {
      if (!list.length) return;
      const clamped = ((targetIdx % list.length) + list.length) % list.length;
      const targetLeft = clamped * Math.max(1, strip.clientWidth || 1);
      programmaticUntil = Date.now() + 450;
      const gid = setActiveVisual(clamped);
      if (typeof strip.scrollTo === 'function') {
        strip.scrollTo({ left: targetLeft, behavior: (instant || prefersReducedMotion()) ? 'auto' : 'smooth' });
      } else {
        strip.scrollLeft = targetLeft;
      }
      if (broadcast) selectSlideId(gid);
    };

    strip._vipGoToGame = (gid, instant = false) => {
      if (isPointerDown || Date.now() < programmaticUntil) return;
      const idx = list.findIndex((g) => asStr(g.id) === gid);
      if (idx < 0) return;
      const activeIdx = asNum(strip.dataset.activeIdx, -1);
      if (idx === activeIdx) return;
      goToSlide(idx, instant, false);
    };

    const commitSettledScroll = () => {
      if (Date.now() <= programmaticUntil || isPointerDown) return;
      const w = Math.max(1, strip.clientWidth || 1);
      const idx = Math.max(0, Math.min(list.length - 1, Math.round(strip.scrollLeft / w)));
      const gid = setActiveVisual(idx);
      selectSlideId(gid);
    };

    strip.addEventListener('pointerdown', () => { isPointerDown = true; }, { passive: true });
    strip.addEventListener('touchstart', () => { isPointerDown = true; }, { passive: true });
    const releasePointer = () => {
      isPointerDown = false;
      if (scrollTimer) clearTimeout(scrollTimer);
      scrollTimer = setTimeout(commitSettledScroll, 120);
    };
    strip.addEventListener('pointerup', releasePointer, { passive: true });
    strip.addEventListener('pointercancel', releasePointer, { passive: true });
    strip.addEventListener('touchend', releasePointer, { passive: true });
    strip.addEventListener('scroll', () => {
      if (Date.now() <= programmaticUntil) return;
      if (scrollTimer) clearTimeout(scrollTimer);
      scrollTimer = setTimeout(commitSettledScroll, 120);
    }, { passive: true });
    strip.addEventListener('scrollend', commitSettledScroll, { passive: true });

    list.forEach((g, i) => {
      const id = asStr(g.id);
      const styleKey = GAME_STYLE_MAP[id] || 'cartoon';
      const title = gameTitle(id, g);
      const artUrl = getGameCardArtUrl(id);
      const voteCount = lc.vote_open ? asNum(lc.counts && lc.counts[id], 0) : 0;
      const isLeader = Boolean(lc.vote_open && lc.leader_game === id && voteCount > 0);
      const artImg = artUrl ? el('img', { class: 'vip-channel-art', src: artUrl, alt: '', decoding: 'sync', loading: 'eager' }) : null;
      if (artImg && (id === 'dream_deck' || id === 'maraton')) {
        const localFallback = assetUrl(id === 'maraton' ? '/maraton_art/lobby_card.svg' : '/dream_cards/lobby_card.svg');
        artImg.addEventListener('error', () => {
          if (!artImg.dataset.fellBackLocal) { artImg.dataset.fellBackLocal = '1'; artImg.setAttribute('src', localFallback); }
        }, { once: true });
      }
      const slideVoteBadge = el('span', { class: 'tile-vote-badge vip-channel-vote-badge', hidden: voteCount <= 0 });
      renderVoteBadgeInner(slideVoteBadge, voteCount, isLeader);
      strip.appendChild(
        el('div', {
          class: `vip-channel-slide ${i === curIdx ? 'is-active' : ''} ${voteCount > 0 ? 'has-votes' : ''} ${isLeader ? 'is-vote-leader' : ''}`.trim(),
          dataset: { gameId: id, style: styleKey }
        },
          artImg,
          el('div', { class: 'vip-channel-scrim', 'aria-hidden': 'true' }),
          slideVoteBadge,
          el('div', { class: 'vip-channel-overlay' },
            buildLobbyTitleLogo(id, title, 'is-vip-slide'),
            el('div', { class: 'vip-channel-meta' },
              el('span', { class: 'vip-channel-genre', text: genreTag(id) }),
              el('span', { class: 'vip-channel-players', text: `${minPlayersForGame(id)}–32` })
            )
          )
        )
      );
      dotsWrap.appendChild(
        el('button', {
          type: 'button',
          class: `vip-channel-seg ${i === curIdx ? 'is-active' : ''}`.trim(),
          role: 'tab',
          'aria-selected': i === curIdx ? 'true' : 'false',
          'aria-label': title,
          dataset: { gameId: id },
          onClick: () => goToSlide(i, false, true)
        })
      );
    });

    const prevBtn = el('button', {
      type: 'button',
      id: 'vip-chan-prev',
      class: 'vip-chan-nav is-prev as-press',
      'aria-label': t('prevChannel'),
      onClick: () => goToSlide(asNum(strip.dataset.activeIdx, curIdx) - 1, false, true)
    }, buildChevronSvg('left', 18));

    const nextBtn = el('button', {
      type: 'button',
      id: 'vip-chan-next',
      class: 'vip-chan-nav is-next as-press',
      'aria-label': t('nextChannel'),
      onClick: () => goToSlide(asNum(strip.dataset.activeIdx, curIdx) + 1, false, true)
    }, buildChevronSvg('right', 18));

    const root = el('div', { class: 'vip-channel-slider' },
      el('div', { class: 'vip-channel-head' },
        el('span', { class: 'vip-channel-label', text: t('vipOnTvLabel') }),
        counterEl
      ),
      el('div', { class: 'vip-channel-stage' },
        prevBtn,
        strip,
        nextBtn
      ),
      dotsWrap
    );

    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (strip.clientWidth > 0 && curIdx > 0) {
          programmaticUntil = Date.now() + 260;
          strip.scrollLeft = curIdx * strip.clientWidth;
        }
      });
    }
    return root;
  }

  function patchVipChannelSlider(st, selGid) {
    const strip = document.getElementById('vip-channel-strip');
    if (!strip) return;
    const lc = getLobbyCtrl(st);
    strip.querySelectorAll('.vip-channel-slide').forEach((sl) => {
      const gid = asStr(sl.dataset.gameId);
      const count = lc.vote_open ? asNum(lc.counts && lc.counts[gid], 0) : 0;
      const isLeader = Boolean(lc.vote_open && lc.leader_game === gid && count > 0);
      sl.classList.toggle('has-votes', count > 0);
      sl.classList.toggle('is-vote-leader', isLeader);
      const badge = sl.querySelector('.tile-vote-badge');
      renderVoteBadgeInner(badge, count, isLeader);
    });
    if (typeof strip._vipGoToGame === 'function') {
      strip._vipGoToGame(selGid, false);
    }
  }

  function openWiiChannelModal(id, st, fromRemote = false) {
    const gid = GAME_META[id] ? id : 'quip_clash';
    app.wiiModalGame = gid;
    const styleKey = GAME_STYLE_MAP[gid] || 'cartoon';
    const artUrl = getGameCardArtUrl(gid);
    const minNeeded = minPlayersForGame(gid);
    const canStart = asArr(st && st.players).length >= minNeeded;
    const resumeBanner = gid === 'maraton' ? buildMaratonResumeBanner(st, false) : null;
    const dialog = ensureWiiChannelModal();
    dialog.dataset.game = gid;
    dialog.dataset.style = styleKey;

    if (!fromRemote && ROLE === 'tv') {
      app.lastLobbyCtrlSynced.preview_game = gid;
      sendAction('lobby_remote', { preview_game: gid }, { silent: true });
    }

    const artImg = artUrl ? el('img', { class: 'wii-modal-art', src: artUrl, alt: '', decoding: 'async' }) : null;
    if (artImg && (gid === 'dream_deck' || gid === 'maraton')) {
      const localFallback = assetUrl(gid === 'maraton' ? '/maraton_art/lobby_card.svg' : '/dream_cards/lobby_card.svg');
      artImg.addEventListener('error', () => {
        if (!artImg.dataset.fellBackLocal) { artImg.dataset.fellBackLocal = '1'; artImg.setAttribute('src', localFallback); }
      }, { once: true });
    }

    replaceChildrenSafe(dialog,
      el('div', { class: 'wii-modal-card' },
        artImg,
        el('div', { class: 'wii-modal-scrim', 'aria-hidden': 'true' }),
        el('button', {
          type: 'button',
          id: 'wii-modal-prev-btn',
          class: 'wii-modal-nav is-prev as-press',
          'aria-label': t('prevChannel'),
          onClick: () => {
            const nextId = stepLobbyChannel(-1, app.state || st);
            if (nextId) openWiiChannelModal(nextId, app.state || st, true);
          }
        }, buildChevronSvg('left', 22)),
        el('button', {
          type: 'button',
          id: 'wii-modal-next-btn',
          class: 'wii-modal-nav is-next as-press',
          'aria-label': t('nextChannel'),
          onClick: () => {
            const nextId = stepLobbyChannel(1, app.state || st);
            if (nextId) openWiiChannelModal(nextId, app.state || st, true);
          }
        }, buildChevronSvg('right', 22)),
        el('div', { class: 'wii-modal-content' },
          el('div', { class: 'wii-modal-badges' },
            gid === 'maraton' ? el('span', { class: 'pill pill-amber', text: t('newBadge') }) : null,
            el('span', { class: 'pill pill-teal', text: genreTag(gid) })
          ),
          el('div', { class: 'wii-modal-logo', id: 'wii-modal-title' }, buildGameLogoSvg(gid, app.lang)),
          el('p', { class: 'wii-modal-pitch', text: gameHook(gid) }),
          resumeBanner,
          el('div', { class: `hub-spot-cta wii-modal-cta ${canStart ? 'is-ready' : ''}`.trim(), id: 'wii-modal-cta', text: canStart ? t('hubStartCue') : t('hubNeedPlayers', { n: minNeeded }) }),
          el('div', { class: 'wii-modal-actions' },
            el('button', {
              type: 'button',
              id: 'wii-modal-back-btn',
              class: 'btn btn-secondary btn-lg wii-modal-back-btn',
              onClick: () => dialog.close()
            }, iconSvg('back', { size: 18 }), el('span', { text: tf('allGamesBtn', 'All Games', 'Todos los Juegos') })),
            el('button', {
              type: 'button',
              id: 'wii-modal-studio-btn',
              class: 'btn btn-chip mode-chip-studio wii-modal-studio-btn',
              onClick: () => { dialog.close(); CustomStudio.open(gid); }
            }, iconLabel('sliders', tf('studioShort', 'Studio', 'Estudio'), { size: 16 }))
          )
        )
      )
    );
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    const backBtn = dialog.querySelector('#wii-modal-back-btn');
    if (backBtn) backBtn.focus();
  }

  function buildLobbyTile(g, i, selGid, variant, onSelect, lobbyCtrl = null) {
    const id = asStr(g.id);
    const styleKey = GAME_STYLE_MAP[id] || 'cartoon';
    const isSel = id === selGid;
    const lc = lobbyCtrl || { vote_open: false, counts: {}, leader_game: '' };
    const voteCount = lc.vote_open ? asNum(lc.counts && lc.counts[id], 0) : 0;
    const isLeader = Boolean(lc.vote_open && lc.leader_game === id && voteCount > 0);
    const title = gameTitle(id, g);
    const cardUrl = getGameCardArtUrl(id);
    const artImg = cardUrl ? el('img', { class: 'game-card-art', src: cardUrl, alt: '', decoding: 'sync', loading: 'eager' }) : null;
    if (artImg && (id === 'dream_deck' || id === 'maraton')) {
      const localFallback = assetUrl(id === 'maraton' ? '/maraton_art/lobby_card.svg' : '/dream_cards/lobby_card.svg');
      artImg.addEventListener('error', () => {
        if (!artImg.dataset.fellBackLocal) { artImg.dataset.fellBackLocal = '1'; artImg.setAttribute('src', localFallback); }
      }, { once: true });
    }
    const cls = `game-card as-press has-art ${variant === 'wii' ? 'wii-channel-tile' : 'shelf-tile'} ${voteCount > 0 ? 'has-votes' : ''} ${isSel ? 'selected is-selected' : ''} ${isLeader ? 'is-vote-leader' : ''}`.trim();
    const tileBadge = el('span', { class: 'tile-vote-badge', hidden: voteCount <= 0 });
    renderVoteBadgeInner(tileBadge, voteCount, isLeader);
    return el('button', {
      type: 'button',
      class: cls,
      dataset: { gameId: id, game: id, style: styleKey },
      'aria-pressed': isSel ? 'true' : 'false',
      onClick: () => onSelect(id)
    },
      artImg,
      el('div', { class: 'wii-channel-top' },
        tileBadge,
        id === 'maraton' ? el('span', { class: 'game-card-badge is-new', text: t('newBadge') }) : null
      ),
      el('div', { class: 'game-card-body wii-channel-plaque' },
        buildLobbyTitleLogo(id, title)
      )
    );
  }

  function buildWiiChannelsGrid(games, selGid, st) {
    const list = normalizeLobbyGames(games);
    const lc = getLobbyCtrl(st);
    return el('div', { class: 'game-grid wii-channels-grid', id: 'live-games-grid' },
      list.map((g, i) => buildLobbyTile(g, i, selGid, 'wii', (id) => {
        sendAction('select_game', { game: id });
        openWiiChannelModal(id, app.state || st, false);
      }, lc))
    );
  }

  function computeChannelDelta(fromGid, toGid) {
    const n = GAME_ORDER.length;
    const fromIdx = GAME_ORDER.indexOf(fromGid);
    const toIdx = GAME_ORDER.indexOf(toGid);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return 0;
    let delta = toIdx - fromIdx;
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    return delta;
  }

  function channelNumberStr(gid) {
    const idx = GAME_ORDER.indexOf(gid);
    const num = idx >= 0 ? idx + 1 : 1;
    return String(num).padStart(2, '0');
  }

  function playTvBootTransition(forceFull = false) {
    if (ROLE !== 'tv') return;
    if (!forceFull && app.tvBootPlayed) return;
    app.tvBootPlayed = true;
    document.body.dataset.tvBooted = '1';
    let urlForce = false;
    let urlSkip = false;
    try {
      const qs = new URLSearchParams(window.location.search);
      urlForce = qs.get('intro') === '1';
      urlSkip = qs.get('skip_intro') === '1';
    } catch {}
    if (!forceFull && urlSkip) return;
    playTvComicIntro({
      lang: app.lang,
      t,
      audio: AudioEngine,
      forceFull: Boolean(forceFull || urlForce)
    });
  }

  function ensurePhoneAmbientScenery() {
    if (ROLE !== 'player' || typeof document === 'undefined') return;
    const host = document.getElementById('phone-world-scenery');
    if (!host || host.querySelector('svg.phone-ambient-svg')) return;
    const ambSvg = svgEl('svg', {
      viewBox: '0 0 390 844',
      preserveAspectRatio: 'xMidYMid slice',
      class: 'phone-ambient-svg',
      'aria-hidden': 'true'
    },
      svgEl('g', { class: 'pa-drift-a' },
        svgEl('circle', { cx: 340, cy: 118, r: 96, fill: 'none', stroke: 'var(--world-accent, #d4ff3f)', 'stroke-width': 1.8, opacity: '0.32', 'stroke-dasharray': '10 12' }),
        svgEl('circle', { cx: 340, cy: 118, r: 58, fill: 'none', stroke: '#f6f1e7', 'stroke-width': 1.2, opacity: '0.22' })
      ),
      svgEl('g', { class: 'pa-drift-b' },
        svgEl('circle', { cx: 48, cy: 716, r: 112, fill: 'none', stroke: 'var(--world-accent-2, #38bdf8)', 'stroke-width': 1.8, opacity: '0.28', 'stroke-dasharray': '6 14' }),
        svgEl('path', { d: 'M304 652 L310 666 L324 670 L310 676 L304 690 L298 676 L284 670 L298 666 Z', fill: '#facc15', opacity: '0.34' }),
        svgEl('path', { d: 'M72 198 L76 208 L86 211 L76 215 L72 225 L68 215 L58 211 L68 208 Z', fill: '#f6f1e7', opacity: '0.28' }),
        svgEl('path', { d: 'M326 420 L330 428 L338 431 L330 434 L326 442 L322 434 L314 431 L322 428 Z', fill: 'var(--world-accent, #d4ff3f)', opacity: '0.32' })
      )
    );
    host.appendChild(ambSvg);
  }

  function playGuideWipeTransition(toVoteBoard) {
    if (ROLE !== 'tv') return;
    AudioEngine.playSfx('tv_channel_zap');
    if (prefersReducedMotion()) return;
    const old = document.querySelector('.tv-guide-wipe');
    if (old) old.remove();
    const wipe = el('div', { class: `tv-guide-wipe ${toVoteBoard ? 'is-to-vote' : 'is-to-shelf'}`, 'aria-hidden': 'true' },
      el('span', { class: 'tv-guide-wipe-label', text: toVoteBoard ? t('voteGuideTag') : `${t('channelPrefix')} ${channelNumberStr(asStr(app.state && app.state.selected_game, 'quip_clash'))}` })
    );
    document.body.appendChild(wipe);
    let removed = false;
    const cleanup = () => { if (!removed) { removed = true; wipe.remove(); } };
    wipe.addEventListener('animationend', cleanup);
    window.setTimeout(cleanup, 380);
  }

  function playChannelChangeTransition(selGid, prevGid, spotEl) {
    if (ROLE !== 'tv' || !selGid || selGid === prevGid) return;
    const delta = computeChannelDelta(prevGid, selGid);
    const dirCls = delta < 0 ? 'is-ch-prev' : 'is-ch-next';
    AudioEngine.playSfx('tv_channel_zap');
    if (spotEl && !prefersReducedMotion()) {
      spotEl.classList.remove('is-ch-next', 'is-ch-prev');
      spotEl.classList.add(dirCls);
      const wipe = el('div', { class: `tv-channel-wipe ${dirCls}`, 'aria-hidden': 'true' });
      spotEl.appendChild(wipe);
      window.setTimeout(() => {
        spotEl.classList.remove('is-ch-next', 'is-ch-prev');
        wipe.remove();
      }, 320);
    }
    const shell = document.querySelector('body.role-tv[data-game="lobby"] .hub-shell.hub-view-shelf');
    if (shell) {
      let osd = shell.querySelector('.tv-channel-osd');
      if (!osd) {
        osd = el('div', { class: 'tv-channel-osd', 'aria-hidden': 'true' });
        shell.appendChild(osd);
      }
      replaceChildrenSafe(osd,
        el('span', { class: 'tv-channel-osd-num', text: `${t('channelPrefix')} ${channelNumberStr(selGid)}` }),
        el('span', { class: 'tv-channel-osd-name', text: gameTitle(selGid) })
      );
      osd.classList.add('is-visible');
      if (app.channelOsdTimer) clearTimeout(app.channelOsdTimer);
      app.channelOsdTimer = window.setTimeout(() => {
        osd.classList.remove('is-visible');
        app.channelOsdTimer = null;
      }, 1250);
    }
    const status = document.getElementById('shelf-live-status');
    if (status) {
      const idx = Math.max(0, GAME_ORDER.indexOf(selGid)) + 1;
      status.textContent = `${t('channelPrefix')} ${channelNumberStr(selGid)}: ${gameTitle(selGid)} (${idx} / ${GAME_ORDER.length})`;
    }
  }

  function syncInfiniteReel(rail, selGid, prevGid = '') {
    if (!rail) return;
    const tiles = Array.from(rail.querySelectorAll('.game-card.shelf-tile'));
    const n = tiles.length;
    if (!n) return;
    let curIdx = GAME_ORDER.indexOf(selGid);
    if (curIdx < 0) {
      curIdx = tiles.findIndex((tNode) => tNode.dataset.gameId === selGid);
    }
    if (curIdx < 0) curIdx = 0;
    const centerSlot = Math.floor(n / 2);
    let activeTile = null;
    tiles.forEach((tile, i) => {
      const gid = asStr(tile.dataset.gameId);
      const canonIdx = GAME_ORDER.indexOf(gid);
      const idx = canonIdx >= 0 ? canonIdx : i;
      const visSlot = (idx - curIdx + centerSlot + n) % n;
      tile.style.order = String(visSlot);
      const isSel = gid === selGid;
      tile.classList.toggle('is-selected', isSel);
      tile.classList.toggle('selected', isSel);
      tile.setAttribute('aria-pressed', isSel ? 'true' : 'false');
      if (isSel) {
        tile.setAttribute('aria-current', 'true');
        activeTile = tile;
      } else {
        tile.removeAttribute('aria-current');
      }
    });
    const centerScroll = () => {
      if (!activeTile) return;
      const targetLeft = activeTile.offsetLeft + activeTile.offsetWidth / 2 - rail.clientWidth / 2;
      rail.scrollLeft = Math.max(0, targetLeft);
    };
    centerScroll();
    if (!prevGid || prevGid === selGid) {
      requestAnimationFrame(centerScroll);
      return;
    }
    if (!prefersReducedMotion() && typeof rail.animate === 'function') {
      const delta = computeChannelDelta(prevGid, selGid);
      if (delta !== 0) {
        const tileW = (activeTile && activeTile.offsetWidth) || 214;
        const shiftPx = Math.max(-428, Math.min(428, delta * tileW));
        rail.animate(
          [
            { transform: `translateX(${shiftPx}px)` },
            { transform: 'translateX(0px)' }
          ],
          { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      }
    }
  }

  function stepShelfChannel(delta) {
    const st = app.state;
    if (!st) return;
    const isLobby = asStr(st.phase) === 'lobby' || asStr(st.game_id) === 'lobby';
    if (!isLobby || getLobbyCtrl(st).vote_open) return;
    const list = normalizeLobbyGames(st.view && st.view.games);
    if (!list.length) return;
    const curId = asStr(st.selected_game || 'quip_clash');
    const idx = Math.max(0, list.findIndex((g) => asStr(g.id) === curId));
    const next = list[(idx + delta + list.length) % list.length];
    if (!next) return;
    const nextId = asStr(next.id);
    const prevId = curId;
    st.selected_game = nextId;
    app.lastTvSyncedGame = nextId;
    app.lastChannelGid = nextId;
    document.body.dataset.hubFocus = nextId;
    const spot = document.getElementById('hub-spotlight');
    if (spot) {
      const nextSpot = buildHubSpotlight(nextId, st);
      spot.replaceWith(nextSpot);
      playChannelChangeTransition(nextId, prevId, nextSpot);
    }
    const rail = document.getElementById('live-games-grid');
    if (rail && rail.classList.contains('shelf-rail')) {
      syncInfiniteReel(rail, nextId, prevId);
    }
    sendAction('select_game', { game: nextId }, { silent: true });
  }

  function buildShelfView(games, selGid, st) {
    const list = normalizeLobbyGames(games);
    const lc = getLobbyCtrl(st);
    const rail = el('div', {
      class: 'game-grid shelf-rail',
      id: 'live-games-grid',
      role: 'group',
      'aria-label': t('chooseGame')
    },
      list.map((g, i) => {
        const gid = asStr(g.id);
        const tile = buildLobbyTile(g, i, selGid, 'shelf', (id) => {
          const curId = asStr((app.state && app.state.selected_game) || selGid);
          if (id === curId) return;
          const delta = computeChannelDelta(curId, id);
          if (delta !== 0) {
            stepShelfChannel(delta);
          } else {
            sendAction('select_game', { game: id });
          }
        }, lc);
        tile.setAttribute('role', 'group');
        tile.setAttribute('aria-roledescription', 'slide');
        tile.setAttribute('aria-label', `${gameTitle(gid, g)} (${i + 1} / ${list.length})`);
        return tile;
      })
    );
    const wrap = el('section', {
      class: 'shelf-rail-wrap',
      'aria-roledescription': 'carousel',
      'aria-label': t('appTitle')
    },
      el('button', {
        type: 'button',
        id: 'shelf-prev-btn',
        class: 'shelf-nav-btn is-prev',
        'aria-label': t('prevChannel'),
        onClick: () => stepShelfChannel(-1)
      }, buildChevronSvg('left', 24)),
      rail,
      el('button', {
        type: 'button',
        id: 'shelf-next-btn',
        class: 'shelf-nav-btn is-next',
        'aria-label': t('nextChannel'),
        onClick: () => stepShelfChannel(1)
      }, buildChevronSvg('right', 24)),
      el('p', { id: 'shelf-live-status', class: 'visually-hidden', role: 'status', 'aria-live': 'polite' })
    );
    syncInfiniteReel(rail, selGid, '');
    return el('div', { class: 'shelf-shell' },
      el('div', { class: 'shelf-hero' }, buildHubSpotlight(selGid, st)),
      wrap
    );
  }

  function buildRoomFloatDrawer(st, qr, joinUrlDisplay, players, density, lgBanner, dockBadges) {
    const isOpen = isRoomDrawerOpen(players.length);
    const pGrid = buildHubPlayerDock(players, null, st);
    const rosterSig = computeRosterSig(st);
    pGrid.dataset.rosterSig = rosterSig;
    app.lastRosterSig = rosterSig;

    const drawer = el('aside', {
      id: 'tv-room-drawer',
      class: `room-float-drawer ${isOpen ? '' : 'is-collapsed'}`.trim(),
      dataset: { open: isOpen ? 'true' : 'false' },
      'aria-label': tf('roomDrawerLabel', 'Room code and players', 'Código de sala y jugadores')
    },
      el('div', { class: 'room-drawer-pill' },
        el('span', { class: 'room-drawer-dot', 'aria-hidden': 'true' }),
        el('span', { id: 'tv-room-drawer-summary', class: 'room-drawer-summary', text: `${tf('codePrefix', 'CODE', 'CÓDIGO')}: ${app.room} · ${players.length}` }),
        el('button', {
          type: 'button',
          id: 'tv-room-drawer-btn',
          class: 'btn btn-chip btn-secondary room-drawer-toggle',
          'aria-expanded': isOpen ? 'true' : 'false',
          'aria-controls': 'tv-room-drawer-body',
          text: isOpen ? tf('hideRoomBtn', 'Hide', 'Ocultar') : tf('showRoomBtn', 'Join', 'Unirse'),
          onClick: () => {
            const nextOpen = !isRoomDrawerOpen(asArr(app.state && app.state.players).length);
            app.roomDrawerOpen = nextOpen;
            applyRoomDrawerState(drawer, nextOpen);
            const drawerState = nextOpen ? 'open' : 'closed';
            app.lastLobbyCtrlSynced.drawer = drawerState;
            sendAction('lobby_remote', { drawer: drawerState }, { silent: true });
          }
        })
      ),
      el('div', { id: 'tv-room-drawer-body', class: 'room-drawer-body hub-join-ticket' },
        el('div', { class: 'hub-ticket-top' },
          el('div', { class: 'hub-ticket-code-col hub-ticket-code' },
            el('span', { class: 'pill pill-teal', text: t('roomCode') }),
            el('div', { class: 'room-code-giant', text: app.room }),
            el('p', { class: 'small-note', text: t('scanToJoin') }),
            el('p', { class: 'join-url-hint', text: joinUrlDisplay })
          ),
          el('div', { class: 'qr-frame' }, qr)
        ),
        lgBanner,
        el('div', { id: 'live-players-dock', class: 'hub-player-dock', dataset: { density } },
          el('div', { class: 'hub-dock-head' },
            el('span', { class: 'hub-dock-title', id: 'live-player-count', text: `${t('playersJoined')} (${players.length} / 32)` }),
            dockBadges.length ? el('div', { class: 'badge-row', style: { gap: '0.35rem' } }, ...dockBadges) : null
          ),
          pGrid
        )
      )
    );
    return drawer;
  }

  function renderTV(st) {
    const topbar = document.getElementById('tv-topbar');
    const main = document.getElementById('stage-main');
    if (!main) return;
    updateTvBackdrop(st);
    const gid = asStr(st.game_id);
    const ph = asStr(st.phase);
    const isLobby = ph === 'lobby' || gid === 'lobby';
    const curGame = isLobby ? 'lobby' : gid;
    const curPhase = isLobby ? 'lobby' : ph;
    const selGid = GAME_META[st.selected_game] ? st.selected_game : 'quip_clash';
    document.body.dataset.game = curGame;
    document.body.dataset.phase = curPhase;
    applyBendWorldPalette(isLobby ? 'hub' : gid);
    if (isLobby) {
      const lc = getLobbyCtrl(st);
      const targetView = lc.vote_open ? 'wii' : 'shelf';
      app.lastLobbyCtrlSynced.view = targetView;
      app.hubViewMode = saveHubViewMode(targetView);
      document.body.dataset.hubFocus = selGid;
      document.body.dataset.hubView = app.hubViewMode;
    } else {
      delete document.body.dataset.hubFocus;
      delete document.body.dataset.hubView;
      const openModal = document.getElementById('wii-channel-modal');
      if (openModal && openModal.open) {
        app.suppressModalRemoteClose = true;
        openModal.close();
      }
    }
    updateTvWorldScenery(curGame, curPhase);
    updateTvCastBar(st);
    updatePauseButtons(st);
    syncPauseOverlay(st);
    if (topbar) topbar.hidden = isLobby;
    if (!isLobby) {
      const bb = document.getElementById('tv-brand-badge');
      if (bb && bb.dataset.gameId !== gid) {
        bb.dataset.gameId = gid;
        replaceChildrenSafe(bb, gameIconSvg(gid));
      }
      const gt = document.getElementById('tv-game-title');
      if (gt && (gt.dataset.logoGame !== gid || gt.dataset.logoLang !== app.lang)) {
        gt.dataset.logoGame = gid; gt.dataset.logoLang = app.lang;
        replaceChildrenSafe(gt, buildGameLogoSvg(gid, app.lang, true));
      }
      const rb = document.getElementById('tv-round-badge');
      if (rb) {
        rb.textContent = gid === 'maraton'
          ? `${t('maratonTurn', { n: asNum(st.view && st.view.turn, 0) + 1 })} · ${asNum(st.view && st.view.goal, 42)} km`
          : (asNum(st.total_rounds) > 0 ? t('roundLabel', { r: asNum(st.round, 1), t: asNum(st.total_rounds) }) : t('roundSingle', { r: asNum(st.round, 1) }));
      }
      const rm = document.getElementById('tv-room-mini'); if (rm) rm.textContent = app.room;
      updateTvTopbarControls();
    }

    const key = computeScreenKey(st);
    if (key === app.lastScreenKey) {
      if (!app.transitionActive) triggerStageStinger(gid, ph, st);
      patchLiveAreas(st);
      if (!isLobby && gid === 'maraton' && ph === 'reveal') maybeTriggerMaratonMapOverlay(st);
      return;
    }
    const prevGame = app.prevTvGame;
    const prevPhase = app.prevTvPhase;
    const phaseChanged = Boolean(prevPhase && prevGame && (prevPhase !== curPhase || prevGame !== curGame));
    app.prevTvGame = curGame;
    app.prevTvPhase = curPhase;
    app.lastScreenKey = key;
    app.tvMountGen = (app.tvMountGen || 0) + 1;
    const myGen = app.tvMountGen;

    if (gid === 'doodle_duel' && ph === 'vote') {
      const vv = st.view || {};
      app.ddLastVotes = { c: asNum(vv.live_champ_votes), r: asNum(vv.live_chall_votes) };
    }

    let mounted = false;
    const mountNow = () => {
      if (mounted || myGen !== app.tvMountGen) return;
      mounted = true;
      const liveSt = (app.state && computeScreenKey(app.state) === key) ? app.state : st;
      app.transitionActive = false;
      if (app.transitionResetTimer) {
        clearTimeout(app.transitionResetTimer);
        app.transitionResetTimer = null;
      }
      if (isLobby) {
        const params = new URLSearchParams(window.location.search);
        const publicBase = sanitizeServerBase(params.get('public'));
        const proto = window.location.protocol === 'https:' ? 'https:' : 'http:';
        const joinUrl = publicBase ? `${publicBase}/?room=${app.room}` : `${proto}//${window.location.host}/?room=${app.room}`;
        const joinUrlDisplay = publicBase ? `${publicBase.replace(/^https?:\/\//, '')}/?room=${app.room}` : `${window.location.host}/?room=${app.room}`;
        const qr = buildQrSvg(joinUrl, `${t('scanToJoin')} ${joinUrl}`);
        const muted = AudioEngine.isMuted();
        const musicMuted = AudioEngine.isMusicMuted();
        const isShelf = app.hubViewMode === 'shelf';
        const langBtn = el('button', { type: 'button', id: 'tv-lobby-lang-btn', class: 'btn btn-chip btn-secondary', onClick: () => sendAction('set_lang', { lang: app.lang === 'es' ? 'en' : 'es' }) }, iconLabel('globe', app.lang === 'es' ? 'EN' : 'ES', { size: 15 }));
        const audioBtn = el('button', { type: 'button', id: 'tv-lobby-audio-btn', class: 'btn btn-chip btn-secondary', 'aria-pressed': muted ? 'false' : 'true', onClick: toggleAudioMute }, iconLabel(muted ? 'sound_off' : 'sound_on', muted ? t('audioOff') : t('audioOn'), { size: 16 }));
        const musicBtn = el('button', { type: 'button', id: 'tv-lobby-music-btn', class: 'btn btn-chip btn-secondary', 'aria-pressed': musicMuted ? 'false' : 'true', 'aria-label': musicMuted ? tf('musicOff', 'Music Off', 'Música Off') : tf('musicOn', 'Music On', 'Música On'), onClick: toggleMusicMute }, iconSvg(musicMuted ? 'music_off' : 'music_on', { size: 18 }));
        const musicPackBtn = el('button', { type: 'button', id: 'tv-lobby-music-pack-btn', class: 'btn btn-chip btn-secondary', 'aria-label': tf('musicPackSwitch', 'Switch soundtrack pack', 'Cambiar banda sonora'), onClick: cycleMusicPack }, musicPackLabel(AudioEngine.getMusicPack()));
        const voiceBtn = el('button', { type: 'button', id: 'tv-lobby-voice-btn', class: 'btn btn-chip btn-secondary', 'aria-pressed': VOICE.enabled ? 'true' : 'false', onClick: toggleTvVoice }, iconLabel(VOICE.enabled ? 'mic_on' : 'mic_off', VOICE.enabled ? t('hostVoiceOn') : t('hostVoiceOff'), { size: 16 }));
        const introBtn = el('button', { type: 'button', id: 'tv-lobby-intro-btn', class: 'btn btn-chip btn-ghost tv-intro-replay-btn', onClick: () => playTvBootTransition(true) }, iconLabel('tv_play', t('replayIntro'), { size: 15 }));
        const studioBtn = el('button', { type: 'button', id: 'tv-lobby-studio-btn', class: 'btn btn-chip mode-chip-studio', onClick: () => CustomStudio.open(asStr(app.state && app.state.selected_game, 'quip_clash')) }, iconLabel('sliders', tf('studioShort', 'Studio', 'Estudio'), { size: 16 }));
        const players = asArr(liveSt.players);
        const density = playerDensity(players.length);
        const showLgBanner = players.length >= 9 && getScalingMode(liveSt) === 'brackets' && typeof renderLargeGroupBanner === 'function';
        const lgBanner = showLgBanner
          ? renderLargeGroupBanner(liveSt, { isTv: true, isVip: false, sendAction, t, iconSvg })
          : null;
        const dockBadges = [partyModeBadge(liveSt), buildScalingModePill(liveSt)].filter(Boolean);
        const drawer = buildRoomFloatDrawer(liveSt, qr, joinUrlDisplay, players, density, lgBanner, dockBadges);
        const voteBanner = buildTvVoteBanner(liveSt);
        const mainHubView = isShelf
          ? buildShelfView(liveSt.view && liveSt.view.games, selGid, liveSt)
          : buildWiiChannelsGrid(liveSt.view && liveSt.view.games, selGid, liveSt);

        replaceChildrenSafe(main, el('div', { class: `hub-shell has-header hub-view-${app.hubViewMode}` },
          el('div', { class: 'hub-header' },
            el('div', { class: 'hub-brand-cluster' },
              el('div', { class: 'hub-pack-crest' }, buildPackCrestSvg(app.lang)),
              el('span', { class: 'on-air-badge' }, el('span', { class: 'as-live-dot', 'aria-hidden': 'true' }), t('onAir'))
            ),
            el('div', { class: 'tv-lobby-actions' }, introBtn, studioBtn, langBtn, audioBtn, musicBtn, musicPackBtn, voiceBtn)
          ),
          voteBanner,
          mainHubView,
          drawer
        ));
        app.lastChannelGid = selGid;
        app.lastTvSyncedGame = selGid;
        if (isShelf) {
          const rail = document.getElementById('live-games-grid');
          if (rail) syncInfiniteReel(rail, selGid, '');
        }
        syncTvLobbyFromCtrl(liveSt);
        playTvBootTransition();
        spawnTvLobbyEmotes(liveSt);
        scheduleBendOverlapGuard(() => BendUI, { role: 'tv' });
        return;
      }

      const stageNode = renderGameView(liveSt, true);
      if (stageNode && stageNode.classList && !stageNode.classList.contains('as-stamp') && !stageNode.classList.contains('as-card-rise')) {
        stageNode.classList.add('as-stage-enter');
      }
      replaceChildrenSafe(main, stageNode);
      syncActiveTvGrids();
      if (gid === 'maraton' && ph === 'reveal') maybeTriggerMaratonMapOverlay(liveSt);
      if (ph === 'gameover') spawnTvLobbyEmotes(liveSt);
      scheduleBendOverlapGuard(() => BendUI, { role: 'tv' });
    };

    let playedTransition = false;
    if (phaseChanged && typeof playStageTransition === 'function') {
      const transitionGid = isLobby ? (prevGame || 'quip_clash') : gid;
      app.transitionActive = true;
      let started = false;
      try {
        started = Boolean(playStageTransition(transitionGid, prevPhase, curPhase, st, mountNow));
      } catch {
        started = false;
      }
      if (started) {
        playedTransition = true;
        if (app.transitionResetTimer) clearTimeout(app.transitionResetTimer);
        app.transitionResetTimer = window.setTimeout(() => {
          app.transitionResetTimer = null;
          app.transitionActive = false;
          if (!mounted && myGen === app.tvMountGen) mountNow();
        }, 1050);
      } else {
        app.transitionActive = false;
        mountNow();
      }
    } else {
      if (typeof cancelActiveTransition === 'function') cancelActiveTransition();
      mountNow();
    }

    if (!playedTransition) {
      triggerStageStinger(gid, ph, st);
    }
  }

  /* ------------------------------------------------------------------ */
  /* 12. Phone Controller Renderer                                      */
  /* ------------------------------------------------------------------ */
  function isDrawFullscreenState(st) {
    if (ROLE !== 'player' || !st) return false;
    const gid = asStr(st.game_id);
    const ph = asStr(st.phase);
    if (ph === 'lobby' || gid === 'lobby') return false;
    const me = getMe(st);
    if (me && me.submitted) return false;
    return (
      (gid === 'doodle_duel' && (ph === 'draw_champ' || ph === 'draw_challenger')) ||
      (gid === 'vibe_scale' && ph === 'create' && Boolean(st.view && st.view.mode === 'draw'))
    );
  }

  function updatePhoneTopbar(st) {
    const topbar = document.getElementById('phone-topbar');
    if (!topbar || !st) return;
    const me = getMe(st);
    topbar.hidden = false;
    const av = document.getElementById('phone-player-avatar');
    if (av && me) {
      av.style.backgroundColor = asStr(me.color, '#f04e23');
      const avatarUrl = getPlayerAvatarUrl(me);
      if (avatarUrl) {
        av.classList.add('has-avatar-img');
        const existingImg = av.querySelector('img.avatar-img');
        if (!existingImg || existingImg.getAttribute('src') !== avatarUrl) replaceChildrenSafe(av, el('img', { class: 'avatar-img', src: avatarUrl, alt: '', decoding: 'async' }));
      } else {
        av.classList.remove('has-avatar-img');
        replaceChildrenSafe(av, buildAvatarFallbackSvg(me.avatar, me.color));
      }
    }
    const isLobbyPhase = st.phase === 'lobby' || st.game_id === 'lobby';
    const nm = document.getElementById('phone-player-name'); if (nm && me) nm.textContent = asStr(me.name);
    const mt = document.getElementById('phone-player-meta');
    if (mt) {
      mt.textContent = isLobbyPhase
        ? `${app.room}${me && me.is_vip ? ' · ' + t('vipBadge') : ''}`
        : `${app.room}`;
    }
    const sc = document.getElementById('phone-score-badge');
    if (sc && me) {
      const nextScore = asNum(me.score);
      const prevScore = Number(sc.dataset.lastScore || '0');
      sc.hidden = isLobbyPhase;
      sc.textContent = String(nextScore);
      sc.dataset.lastScore = String(nextScore);
      if (!isLobbyPhase && nextScore > prevScore) {
        sc.classList.remove('is-score-pop');
        void sc.offsetWidth;
        sc.classList.add('is-score-pop');
      }
    }
    ensurePhoneAmbientScenery();
    const leaveBtn = document.getElementById('phone-leave-btn');
    if (leaveBtn && !leaveBtn.querySelector('svg')) replaceChildrenSafe(leaveBtn, iconSvg('close', { size: 18 }));
    updatePauseButtons(st);
    updateAudioControlButtons();
    syncDrawFsTopControls(st);
  }

  function renderPhoneJoin() {
    document.body.classList.remove('is-draw-fullscreen');
    document.body.dataset.game = 'join';
    document.body.dataset.phase = 'join';
    applyBendWorldPalette('hub');
    ensurePhoneAmbientScenery();
    const topbar = document.getElementById('phone-topbar');
    if (topbar) topbar.hidden = true;
    const main = document.getElementById('phone-main');
    if (!main) return;
    const params = new URLSearchParams(window.location.search);
    const urlRoom = (params.get('room') || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
    const errBox = el('div', { class: 'field-error', role: 'alert', hidden: !app.joinError, text: app.joinError });
    const roomIn = el('input', {
      type: 'text', id: 'room-input', name: 'room', class: 'room-code-input', maxlength: 4, required: true,
      autocomplete: 'off', autocorrect: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'next',
      placeholder: t('roomPlaceholder'), value: urlRoom || app.drafts.joinRoom || '',
      onInput: (e) => { const up = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); e.target.value = up; app.drafts.joinRoom = up; roomIn.removeAttribute('aria-invalid'); errBox.hidden = true; }
    });
    const nameIn = el('input', {
      type: 'text', id: 'name-input', name: 'name', maxlength: 16, required: true, autocomplete: 'nickname', enterkeyhint: 'go',
      placeholder: t('namePlaceholder'), value: app.drafts.joinName || loadLastName() || '',
      onInput: (e) => { app.drafts.joinName = e.target.value; nameIn.removeAttribute('aria-invalid'); errBox.hidden = true; }
    });
    const joinBtn = el('button', { type: 'submit', id: 'join-btn', class: 'btn btn-primary btn-xl btn-block', text: t('joinBtn') });
    const doJoin = async () => {
      const code = roomIn.value.trim().toUpperCase();
      const name = nameIn.value.trim();
      if (code.length !== 4) { errBox.hidden = false; errBox.textContent = t('invalidRoom'); roomIn.setAttribute('aria-invalid', 'true'); roomIn.focus(); return; }
      if (!name) { errBox.hidden = false; errBox.textContent = t('invalidName'); nameIn.setAttribute('aria-invalid', 'true'); nameIn.focus(); return; }
      joinBtn.disabled = true; joinBtn.textContent = t('joining');
      try {
        const res = await postJson(apiUrl('/api/room/join'), { room: code, name });
        if (!res.ok) { errBox.hidden = false; errBox.textContent = res.data.message || res.data.error || t('roomExpired'); joinBtn.disabled = false; joinBtn.textContent = t('joinBtn'); return; }
        const sess = { room: asStr(res.data.room_code, code).toUpperCase(), player_id: asStr(res.data.player_id), token: asStr(res.data.token), name: asStr(res.data.name, name) };
        saveSession(sess); saveLastName(sess.name);
        app.room = sess.room; app.version = 0; app.lastScreenKey = ''; app.joinError = ''; app.autoRejoinAttempted = '';
        delete app.drafts.joinRoom;
        schedulePoll(10);
      } catch {
        errBox.hidden = false; errBox.textContent = t('connectionLost'); joinBtn.disabled = false; joinBtn.textContent = t('joinBtn');
      }
    };
    bindImeEnter(nameIn, doJoin);
    const form = el('form', { class: 'card form-stack', onSubmit: (e) => { e.preventDefault(); doJoin(); } },
      el('div', { style: { textAlign: 'center' } }, el('h1', { class: 'brand-display brand-display-sm', text: t('appTitle') }), el('p', { class: 'subtitle', text: t('joinSubtitle') })),
      el('div', { class: 'field' }, el('label', { for: 'room-input', text: t('roomLabel') }), roomIn),
      el('div', { class: 'field' }, el('label', { for: 'name-input', text: t('nameLabel') }), nameIn),
      errBox, joinBtn
    );
    let serverBox = null;
    if (IS_TAURI || Boolean(app.serverBase)) {
      const serverIn = el('input', { type: 'text', id: 'server-url-input', name: 'server_url', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: t('serverUrlPlaceholder'), value: app.serverBase || '' });
      const serverStatus = el('p', { class: 'small-note' }, app.serverBase ? iconLabel('next', app.serverBase, { size: 13 }) : '');
      serverBox = el('details', { class: 'server-details', open: true },
        el('summary', { text: t('serverSettings') }),
        el('form', { class: 'form-stack', onSubmit: (e) => {
          e.preventDefault();
          const raw = serverIn.value.trim();
          if (!raw) { saveServerBase(''); serverStatus.textContent = ''; showToast(t('serverSaved'), 'ok'); initPartyAssets(); return; }
          const cleaned = saveServerBase(raw);
          if (!cleaned) { serverStatus.textContent = t('serverUrlPlaceholder'); serverIn.setAttribute('aria-invalid', 'true'); return; }
          serverIn.removeAttribute('aria-invalid'); serverIn.value = cleaned; replaceChildrenSafe(serverStatus, iconLabel('next', cleaned, { size: 13 })); showToast(t('serverSaved'), 'ok'); initPartyAssets();
        } },
          el('div', { class: 'field' }, el('label', { for: 'server-url-input', text: t('serverUrlLabel') }), serverIn),
          el('button', { type: 'submit', class: 'btn btn-secondary btn-block', text: t('serverSave') }),
          serverStatus
        )
      );
    }
    const langToggle = el('button', { type: 'button', class: 'btn btn-ghost btn-chip', style: { alignSelf: 'center' }, onClick: () => { app.lang = app.lang === 'es' ? 'en' : 'es'; document.documentElement.lang = app.lang === 'es' ? 'es-MX' : 'en'; renderPhoneJoin(); } }, iconLabel('globe', app.lang === 'es' ? 'EN' : 'ES', { size: 15 }));
    replaceChildrenSafe(main, form, serverBox, langToggle);
  }

  function renderPhone(st) {
    const main = document.getElementById('phone-main');
    if (!main) return;
    const gid = asStr(st.game_id);
    const ph = asStr(st.phase);
    const isLobby = ph === 'lobby' || gid === 'lobby';
    const isDrawFull = !isLobby && isDrawFullscreenState(st);
    document.body.classList.toggle('is-draw-fullscreen', isDrawFull);
    if (isLobby) document.body.classList.remove('is-draw-fullscreen');
    document.body.dataset.game = isLobby ? 'lobby' : gid;
    document.body.dataset.phase = isLobby ? 'lobby' : ph;
    applyBendWorldPalette(isLobby ? 'hub' : gid);
    const me = getMe(st);
    updatePhoneTopbar(st);
    syncPauseOverlay(st);

    const likedScope = `${app.room}|${isLobby ? 'lobby' : gid}|${asNum(st.round)}`;
    if (app.likedScopeKey !== likedScope) {
      app.likedIds = Object.create(null);
      app.likedScopeKey = likedScope;
    }

    const key = computeScreenKey(st);
    if (key === app.lastScreenKey) { patchLiveAreas(st); syncDrawFsTopControls(st); return; }
    app.lastScreenKey = key;
    app.activeDrawAutoSubmit = null;
    try { window.scrollTo(0, 0); } catch {}

    if (isLobby) {
      const vip = getVip(st);
      const isVip = Boolean(me && me.is_vip);
      const selGid = GAME_META[st.selected_game] ? st.selected_game : 'quip_clash';
      const lc = getLobbyCtrl(st);
      const launchGid = resolveLobbyStartTarget(st, selGid);
      const isVoteLaunch = Boolean(lc.vote_open && lc.leader_game && lc.leader_votes > 0);
      const minNeeded = minPlayersForGame(launchGid);
      const players = asArr(st.players);
      const pCount = players.length;
      const canStart = pCount >= minNeeded;
      const density = playerDensity(pCount);
      const showLgBanner = pCount >= 9 && getScalingMode(st) === 'brackets' && typeof renderLargeGroupBanner === 'function';
      const lgBanner = (isVip && showLgBanner)
        ? renderLargeGroupBanner(st, { isTv: false, isVip: true, sendAction, t, iconSvg })
        : null;
      const dockBadges = [partyModeBadge(st), buildScalingModePill(st)].filter(Boolean);

      if (isVip) {
        const isDrawerShown = lc.drawer === 'open' || (lc.drawer === 'auto' && pCount === 0);
        const isPreviewOpen = Boolean(lc.preview_game);
        const isVoteOpen = Boolean(lc.vote_open);
        const liveVoteCard = buildVipLiveVoteCard(st, lc);
        const remoteDeck = el('div', { class: 'phone-tv-remote', role: 'group', 'aria-label': t('vipRemoteTitle') },
          el('div', { class: 'phone-remote-grid' },
            el('button', {
              type: 'button',
              id: 'remote-drawer-btn',
              class: 'phone-remote-btn as-press',
              'aria-pressed': isDrawerShown ? 'true' : 'false',
              dataset: { nextDrawer: isDrawerShown ? 'closed' : 'open' },
              onClick: (e) => {
                const nextDrawer = e.currentTarget.dataset.nextDrawer || (isDrawerShown ? 'closed' : 'open');
                sendAction('lobby_remote', { drawer: nextDrawer }, { btn: e.currentTarget });
              }
            }, iconSvg(isDrawerShown ? 'close' : 'layers', { size: 16 }), el('span', { text: isDrawerShown ? t('remoteHideQr') : t('remoteShowQr') })),
            el('button', {
              type: 'button',
              id: 'remote-preview-btn',
              class: 'phone-remote-btn as-press',
              'aria-pressed': isPreviewOpen ? 'true' : 'false',
              dataset: { nextPreview: isPreviewOpen ? '' : selGid },
              onClick: (e) => {
                const latestLc = getLobbyCtrl(app.state || st);
                const latestSel = GAME_META[(app.state && app.state.selected_game) || selGid] ? ((app.state && app.state.selected_game) || selGid) : 'quip_clash';
                const nextPreview = latestLc.preview_game ? '' : latestSel;
                sendAction('lobby_remote', { preview_game: nextPreview }, { btn: e.currentTarget });
              }
            }, iconSvg(isPreviewOpen ? 'close' : 'slide_deck', { size: 16 }), el('span', { text: isPreviewOpen ? t('remoteClosePreview') : t('remotePreviewTv') })),
            el('button', {
              type: 'button',
              id: 'remote-vote-btn',
              class: `phone-remote-btn phone-remote-vote-btn as-press ${isVoteOpen ? 'is-active' : ''}`.trim(),
              'aria-pressed': isVoteOpen ? 'true' : 'false',
              dataset: { nextOpen: isVoteOpen ? '0' : '1' },
              onClick: (e) => {
                const latestLc = getLobbyCtrl(app.state || st);
                sendAction('toggle_game_vote', { open: !latestLc.vote_open }, { btn: e.currentTarget });
              }
            }, iconSvg('star', { size: 16 }), el('span', { text: isVoteOpen ? t('vipCloseVote') : t('vipOpenVote') }))
          )
        );
        const resumeBanner = buildMaratonResumeBanner(st, true);
        const cfg = (st && st.room_config) || {};
        const timerSummary = asStr(cfg.timer_mode || 'normal');
        const optionsSheet = el('details', { class: 'vip-disclosure vip-options-sheet' },
          el('summary', { class: 'vip-disclosure-summary' },
            el('span', { class: 'vip-disclosure-title' }, iconSvg('sliders', { size: 16 }), el('span', { text: t('vipOptionsTitle') })),
            el('span', { class: 'vip-disclosure-meta', text: timerSummary })
          ),
          el('div', { class: 'vip-disclosure-body' },
            CustomStudio.buildLobbyControls(st, selGid, true, false),
            lgBanner,
            el('div', { class: 'vip-lang-row' },
              el('button', { type: 'button', class: 'vip-ghost-btn', onClick: () => sendAction('set_lang', { lang: app.lang === 'es' ? 'en' : 'es' }) }, iconLabel('globe', app.lang === 'es' ? 'English' : 'Español', { size: 15 }))
            )
          )
        );
        const allGamesSheet = el('details', { class: 'vip-disclosure vip-all-games-sheet' },
          el('summary', { class: 'vip-disclosure-summary' },
            el('span', { class: 'vip-disclosure-title' }, buildGridIconSvg(16), el('span', { text: t('vipAllGamesBtn') })),
            el('span', { class: 'vip-disclosure-meta', text: gameTitle(selGid) })
          ),
          el('div', { class: 'vip-disclosure-body' },
            buildGameCards(st.view && st.view.games, selGid, (id) => {
              sendAction('select_game', { game: id });
              const latestLc = getLobbyCtrl(app.state || st);
              if (latestLc.preview_game) {
                sendAction('lobby_remote', { preview_game: id }, { silent: true });
              }
            }, true, lc)
          )
        );
        replaceChildrenSafe(main,
          el('div', { class: 'vip-companion-shell' },
            buildVipChannelSlider(st.view && st.view.games, selGid, st),
            liveVoteCard,
            remoteDeck,
            resumeBanner,
            optionsSheet,
            buildEmoteBar(false),
            buildLookPicker(me),
            el('section', { class: 'vip-surface-card hub-player-dock', dataset: { density } },
              el('div', { class: 'hub-dock-head' },
                el('h2', { class: 'vip-section-title', id: 'live-player-count', text: `${t('playersJoined')} (${pCount} / 32)` }),
                dockBadges.length ? el('div', { class: 'badge-row', style: { gap: '0.35rem' } }, ...dockBadges) : null
              ),
              buildPlayerChips(players, false, false, true, null, st)
            ),
            allGamesSheet,
            el('div', { class: 'vip-sticky-cta-wrap' },
              el('button', {
                type: 'button',
                id: 'phone-start-btn',
                class: `btn btn-primary btn-xl btn-block vip-primary-cta ${isVoteLaunch && canStart ? 'is-vote-leader' : ''}`.trim(),
                disabled: !canStart,
                dataset: { launchGame: launchGid },
                onClick: (e) => {
                  const target = e.currentTarget.dataset.launchGame || resolveLobbyStartTarget(app.state || st, selGid);
                  sendAction('start_game', { game: target }, { btn: e.currentTarget });
                }
              },
                el('span', {
                  class: 'vip-cta-main',
                  text: canStart
                    ? (isVoteLaunch ? t('vipLaunchWinner', { game: gameTitle(launchGid) }) : `${t('startGame')} · ${gameTitle(launchGid)}`)
                    : t('needMinPlayers', { n: minNeeded })
                }),
                (canStart && isVoteLaunch)
                  ? el('span', { class: 'vip-cta-sub', text: t('vipVoteWinSub', { n: lc.leader_votes }) })
                  : null
              )
            )
          )
        );
      } else {
        const voteSection = lc.vote_open ? el('section', { class: 'vip-surface-card phone-vote-card' },
          el('div', { class: 'phone-vote-head' },
            el('h2', { class: 'vip-section-title', text: t('gameVoteOpenBanner') }),
            el('span', { id: 'phone-vote-total', class: 'vip-live-vote-total', text: t('gameVoteCount', { n: lc.total_votes }) })
          ),
          el('div', { class: 'phone-vote-games-grid', id: 'phone-vote-games-grid' },
            normalizeLobbyGames(st.view && st.view.games).map((g) => {
              const id = asStr(g.id);
              const count = asNum(lc.counts && lc.counts[id], 0);
              const isMine = lc.my_vote === id;
              const isLeader = Boolean(lc.leader_game === id && count > 0);
              const artUrl = getGameCardArtUrl(id);
              const artImg = artUrl ? el('img', { class: 'phone-vote-art', src: artUrl, alt: '', decoding: 'sync', loading: 'eager' }) : null;
              const vBadge = el('span', { class: 'tile-vote-badge', hidden: count <= 0 });
              renderVoteBadgeInner(vBadge, count, isLeader);
              const statusNode = el('span', { class: 'phone-vote-status', hidden: !(isMine || isLeader) });
              if (isMine) {
                replaceChildrenSafe(statusNode, iconSvg('check', { size: 11 }), el('span', { text: t('gameVoteYourPick') }));
              } else if (isLeader) {
                replaceChildrenSafe(statusNode, iconSvg('crown', { size: 11 }), el('span', { text: t('gameVoteLeading') }));
              }
              return el('button', {
                type: 'button',
                class: `phone-vote-tile as-press ${count > 0 ? 'has-votes' : ''} ${isMine ? 'is-my-vote' : ''} ${isLeader ? 'is-vote-leader' : ''}`.trim(),
                dataset: { gameId: id, style: GAME_STYLE_MAP[id] || 'cartoon' },
                'aria-pressed': isMine ? 'true' : 'false',
                onClick: (e) => sendAction('vote_game', { game: id }, { btn: e.currentTarget })
              },
                artImg,
                el('div', { class: 'phone-vote-scrim', 'aria-hidden': 'true' }),
                vBadge,
                statusNode,
                buildLobbyTitleLogo(id, gameTitle(id, g), 'phone-vote-logo')
              );
            })
          )
        ) : null;

        replaceChildrenSafe(main,
          el('section', { class: 'vip-surface-card center-stage phone-wait-card', dataset: { game: selGid, lang: app.lang, style: GAME_STYLE_MAP[selGid] || 'cartoon' } },
            me && me.is_audience ? buildAudienceBlocChip() : null,
            el('div', { class: 'phone-wait-logo' }, buildGameLogoSvg(selGid, app.lang)),
            el('span', { class: 'vip-channel-genre', text: genreTag(selGid) }),
            el('p', { class: 'subtitle', id: 'live-wait-vip', text: t('waitForVip', { vip: vip ? vip.name : 'VIP', game: gameTitle(selGid) }) }),
            !lc.vote_open ? el('p', { class: 'small-note phone-vote-closed-hint', text: t('gameVoteClosedHint') }) : null
          ),
          voteSection,
          buildEmoteBar(false),
          buildLookPicker(me),
          el('section', { class: 'vip-surface-card hub-player-dock', dataset: { density } },
            el('div', { class: 'hub-dock-head' },
              el('h2', { class: 'vip-section-title', id: 'live-player-count', text: `${t('playersJoined')} (${pCount} / 32)` }),
              dockBadges.length ? el('div', { class: 'badge-row', style: { gap: '0.35rem' } }, ...dockBadges) : null
            ),
            buildPlayerChips(players, false, false, true, null, st)
          )
        );
      }
      scheduleBendOverlapGuard(() => BendUI, { role: 'player' });
      return;
    }

    const stageNode = renderGameView(st, false);
    if (stageNode && stageNode.classList && !stageNode.classList.contains('as-stamp') && !stageNode.classList.contains('as-card-rise')) {
      stageNode.classList.add('as-stage-enter');
    }
    if (me && me.is_audience && !isDrawFull) {
      replaceChildrenSafe(main, buildAudienceBlocChip(), stageNode);
    } else {
      replaceChildrenSafe(main, stageNode);
    }
    syncDrawFsTopControls(st);
    scheduleBendOverlapGuard(() => BendUI, { role: 'player' });
  }

  /* ------------------------------------------------------------------ */
  /* 13. Boot & Controls Wiring                                         */
  /* ------------------------------------------------------------------ */
  async function initPartyAssets() {
    if (!window.PartyAssets || typeof window.PartyAssets.init !== 'function') return;
    try {
      const manifest = await window.PartyAssets.init(apiUrl('/assets'));
      window.__PARTY_MANIFEST = manifest;
      if (AudioEngine && typeof AudioEngine.setAssetManifest === 'function') {
        AudioEngine.setAssetManifest(manifest, apiUrl('/assets'));
      }
      app.assetsReady = true;
      if (ROLE === 'tv') {
        try { window.PartyAssets.setMuted(AudioEngine.isMuted()); } catch {}
        updateTvBackdrop(app.state);
        if (app.state) {
          const isLobbyState = app.state.phase === 'lobby' || app.state.game_id === 'lobby';
          const alreadyHasTwelveTiles = isLobbyState && document.querySelectorAll('#live-games-grid .game-card').length === 12;
          if (!alreadyHasTwelveTiles) {
            app.lastScreenKey = '';
            renderTV(app.state);
          }
        }
      } else {
        if (app.state) {
          updatePhoneTopbar(app.state);
          if (app.state.phase === 'lobby' || app.state.game_id === 'lobby') { app.lastScreenKey = ''; renderPhone(app.state); }
        } else if (!app.session) {
          const activeTag = document.activeElement ? document.activeElement.tagName : '';
          if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') renderPhoneJoin();
        }
      }
    } catch { app.assetsReady = false; }
  }

  function initTv() {
    const langBtn = document.getElementById('tv-lang-btn'); if (langBtn) langBtn.addEventListener('click', () => sendAction('set_lang', { lang: app.lang === 'es' ? 'en' : 'es' }));
    const audioBtn = document.getElementById('tv-audio-btn'); if (audioBtn) audioBtn.addEventListener('click', toggleAudioMute);
    const musicBtn = document.getElementById('tv-music-btn'); if (musicBtn) musicBtn.addEventListener('click', toggleMusicMute);
    const musicPackBtn = document.getElementById('tv-music-pack-btn'); if (musicPackBtn) musicPackBtn.addEventListener('click', cycleMusicPack);
    const voiceBtn = document.getElementById('tv-voice-btn'); if (voiceBtn) voiceBtn.addEventListener('click', toggleTvVoice);
    const pauseBtn = document.getElementById('tv-pause-btn'); if (pauseBtn) pauseBtn.addEventListener('click', () => sendAction('toggle_pause', {}));
    const skipBtn = document.getElementById('tv-skip-btn'); if (skipBtn) skipBtn.addEventListener('click', () => sendAction('skip_timer', {}));
    const lobbyBtn = document.getElementById('tv-lobby-btn'); if (lobbyBtn) lobbyBtn.addEventListener('click', () => sendAction('back_to_lobby', {}));
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (document.querySelector('dialog[open]')) return;
      if (document.body.dataset.game !== 'lobby' || document.body.dataset.hubView !== 'shelf') return;
      e.preventDefault();
      stepShelfChannel(e.key === 'ArrowRight' ? 1 : -1);
    });
    void buildShelfIconSvg;
    void cancelTvComicIntro;
    ensureRevealChompStyles();
    window.__partyAudio = AudioEngine;
    window.__replayTvIntro = () => playTvBootTransition(true);
    updateTvTopbarControls();
    CustomStudio.refreshPacks();

    const params = new URLSearchParams(window.location.search);
    const saved = (params.get('room') || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || loadTvRoom();
    if (saved) { app.room = saved; saveTvRoom(saved); schedulePoll(10); }
    else createTvRoom();
  }

  function initPhone() {
    const phonePauseBtn = document.getElementById('phone-pause-btn');
    if (phonePauseBtn) phonePauseBtn.addEventListener('click', () => sendAction('toggle_pause', {}));
    const phoneAudioBtn = document.getElementById('phone-audio-btn');
    if (phoneAudioBtn) phoneAudioBtn.addEventListener('click', toggleAudioMute);
    const leaveBtn = document.getElementById('phone-leave-btn');
    if (leaveBtn) replaceChildrenSafe(leaveBtn, iconSvg('close', { size: 18 }));
    updateAudioControlButtons();
    const dialog = document.getElementById('leave-dialog');
    const cancelBtn = document.getElementById('leave-cancel-btn');
    const confirmBtn = document.getElementById('leave-confirm-btn');
    const performCleanLeave = async () => {
      const prevRoom = app.room;
      const prevName = (app.session && app.session.name) || loadLastName() || '';
      app.pollEpoch += 1;
      if (app.pollAbortCtrl) { try { app.pollAbortCtrl.abort(); } catch {} app.pollAbortCtrl = null; }
      clearTimeout(app.pollTimer);
      app.pollInFlight = false;
      if (prevRoom && app.session) {
        await sendAction('leave_room', {}, { silent: true, timeoutMs: 1800 });
      }
      saveSession(null);
      app.room = '';
      app.state = null;
      app.version = 0;
      app.lastScreenKey = '';
      app.joinError = '';
      app.autoRejoinAttempted = '';
      app.drafts.joinRoom = prevRoom || '';
      app.drafts.joinName = prevName;
      renderPhoneJoin();
    };
    openLeaveDialog = () => {
      if (dialog) {
        document.getElementById('leave-dialog-title').textContent = t('leaveTitle');
        document.getElementById('leave-dialog-body').textContent = t('leaveBody');
        if (cancelBtn) cancelBtn.textContent = t('stay');
        if (confirmBtn) confirmBtn.textContent = t('leave');
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else performCleanLeave();
      } else {
        performCleanLeave();
      }
    };
    if (leaveBtn) leaveBtn.addEventListener('click', openLeaveDialog);
    if (cancelBtn && dialog) cancelBtn.addEventListener('click', () => dialog.close());
    if (confirmBtn && dialog) confirmBtn.addEventListener('click', () => {
      dialog.close();
      performCleanLeave();
    });
    CustomStudio.refreshPacks();

    const saved = loadSession();
    const params = new URLSearchParams(window.location.search);
    const urlRoom = (params.get('room') || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
    if (saved && (!urlRoom || urlRoom === saved.room)) { app.session = saved; app.room = saved.room; schedulePoll(10); }
    else renderPhoneJoin();
  }

  const triggerInstantResync = () => {
    if (!app.room || (ROLE === 'player' && !app.session)) return;
    app.pollEpoch += 1;
    if (app.pollAbortCtrl) { try { app.pollAbortCtrl.abort(); } catch {} app.pollAbortCtrl = null; }
    app.pollInFlight = false;
    app.version = 0;
    app.pollFailCount = 0;
    app.zeroTimerStaleCount = 0;
    schedulePoll(20);
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) triggerInstantResync(); });
  window.addEventListener('pageshow', triggerInstantResync);
  window.addEventListener('online', triggerInstantResync);

  app.serverBase = loadServerBase();
  applyBendLayout();
  window.addEventListener('resize', () => { cancelAnimationFrame(resizeRaf); resizeRaf = requestAnimationFrame(applyBendLayout); }, { passive: true });
  initPartyAssets();
  if (ROLE === 'tv') {
    initTv();
    window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(() => { bootStage3D(); }, { timeout: 500 });
      } else {
        bootStage3D();
      }
    }, 300);
  } else {
    initPhone();
  }
})();
