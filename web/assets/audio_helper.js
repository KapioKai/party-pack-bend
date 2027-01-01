// Drop-in browser helper for Party Pack 200-image pack, bilingual voices, and SFX.
// Serve /assets/* from web/assets/ and call: await PartyAssets.init('/assets')
window.PartyAssets = (() => {
  let manifest = null;
  let currentVoice = null;
  const sfxPool = new Map();
  let muted = false;

  async function init(basePath = "/assets") {
    const res = await fetch(`${basePath}/assets_manifest.json`);
    manifest = await res.json();
    manifest._base = basePath;
    return manifest;
  }

  function url(rel) {
    return manifest && rel ? `${manifest._base}/${rel}` : "";
  }

  function setMuted(flag) {
    muted = Boolean(flag);
    if (muted && currentVoice) {
      currentVoice.pause();
      currentVoice = null;
    }
  }

  function playVoice(key, lang = "es") {
    if (muted || !manifest) return null;
    const bank = manifest.audio[lang] || manifest.audio.es;
    const rel = bank && bank[key];
    if (!rel) return null;
    if (currentVoice) {
      currentVoice.pause();
      currentVoice.currentTime = 0;
    }
    const audio = new Audio(url(rel));
    currentVoice = audio;
    audio.play().catch(() => {});
    return audio;
  }

  function playSfx(key) {
    if (muted || !manifest) return null;
    const rel = manifest.sfx && manifest.sfx[key];
    if (!rel) return null;
    const audio = new Audio(url(rel));
    sfxPool.set(key, audio);
    audio.play().catch(() => {});
    return audio;
  }

  function lobbyBanner() {
    return manifest ? url(manifest.lobby_banner) : "";
  }

  function gameCard(gameId) {
    const g = manifest && manifest.games.find((x) => x.id === gameId);
    return g ? url(g.card_image) : "";
  }

  function stageBg(gameId) {
    const g = manifest && manifest.games.find((x) => x.id === gameId);
    return g ? url(g.stage_image) : lobbyBanner();
  }

  function mapImages(list) {
    return (list || []).map((x) => ({ ...x, url: url(x.image) }));
  }

  function slideCards() { return manifest ? mapImages(manifest.slide_cards) : []; }
  function fleaItems() { return manifest ? mapImages(manifest.flea_items) : []; }
  function avatars() { return manifest ? mapImages(manifest.avatars) : []; }
  function housemates() { return manifest ? mapImages(manifest.housemates) : []; }
  function chores() { return manifest ? mapImages(manifest.chores) : []; }
  function splash(id) {
    const sp = manifest && manifest.splashes && manifest.splashes[id];
    return sp ? { ...sp, url: url(sp.image) } : null;
  }

  return {
    init,
    setMuted,
    playVoice,
    playSfx,
    lobbyBanner,
    gameCard,
    stageBg,
    slideCards,
    fleaItems,
    avatars,
    housemates,
    chores,
    splash,
  };
})();
