// Drop-in browser helper for Party Pack images, bilingual voices, SFX, and ducking loop music.
// Serve /assets/* from web/assets/ and call: await PartyAssets.init('/assets')
window.PartyAssets = (() => {
  let manifest = null;
  let currentVoice = null;
  let currentMusic = null;
  let currentMusicKey = null;
  let musicVolume = 0.28;
  let muted = false;
  let musicMuted = false;

  async function init(basePath = "/assets") {
    const res = await fetch(`${basePath}/assets_manifest.json?v=w3`, { cache: "no-cache" });
    manifest = await res.json();
    manifest._base = basePath;
    return manifest;
  }

  function url(rel) {
    if (!manifest || !rel) return "";
    const full = `${manifest._base}/${rel}`;
    const v = manifest.asset_version;
    if (v && !rel.includes("?")) return `${full}?v=${encodeURIComponent(v)}`;
    return full;
  }

  function applyMusicVol(ducked = false) {
    if (!currentMusic) return;
    if (muted || musicMuted) {
      currentMusic.volume = 0;
    } else {
      currentMusic.volume = ducked ? musicVolume * 0.25 : musicVolume;
    }
  }

  function setMuted(flag) {
    muted = Boolean(flag);
    if (muted && currentVoice) {
      currentVoice.pause();
      currentVoice = null;
    }
    applyMusicVol(false);
  }

  function setMusicMuted(flag) {
    musicMuted = Boolean(flag);
    applyMusicVol(Boolean(currentVoice && !currentVoice.paused));
  }

  function playMusic(key = "lobby_lounge", volume = 0.28) {
    if (!manifest) return null;
    musicVolume = volume;
    const rel = manifest.music && manifest.music[key];
    if (!rel) return null;
    if (currentMusic && currentMusicKey === key) {
      applyMusicVol(Boolean(currentVoice && !currentVoice.paused));
      if (currentMusic.paused) currentMusic.play().catch(() => {});
      return currentMusic;
    }
    stopMusic();
    const audio = new Audio(url(rel));
    audio.loop = true;
    currentMusic = audio;
    currentMusicKey = key;
    applyMusicVol(Boolean(currentVoice && !currentVoice.paused));
    audio.play().catch(() => {});
    return audio;
  }

  function stopMusic() {
    if (currentMusic) {
      currentMusic.pause();
      currentMusic.currentTime = 0;
      currentMusic = null;
      currentMusicKey = null;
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
    applyMusicVol(true);
    const restore = () => {
      if (currentVoice === audio) {
        currentVoice = null;
        applyMusicVol(false);
      }
    };
    audio.addEventListener("ended", restore, { once: true });
    audio.addEventListener("error", restore, { once: true });
    audio.play().catch(restore);
    return audio;
  }

  function playSfx(key) {
    if (muted || !manifest) return null;
    const rel = manifest.sfx && manifest.sfx[key];
    if (!rel) return null;
    const audio = new Audio(url(rel));
    audio.play().catch(() => {});
    return audio;
  }

  function lobbyBanner() { return manifest ? url(manifest.lobby_banner) : ""; }
  function gameCard(gameId) {
    const g = manifest && manifest.games.find((x) => x.id === gameId);
    return g ? url(g.card_image) : "";
  }
  function stageBg(gameId) {
    const g = manifest && manifest.games.find((x) => x.id === gameId);
    return g ? url(g.stage_image) : lobbyBanner();
  }
  function mapImages(list) { return (list || []).map((x) => ({ ...x, url: url(x.image) })); }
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
    setMusicMuted,
    playMusic,
    stopMusic,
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
