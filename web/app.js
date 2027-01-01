/* Party Pack Bend — Zero-Dependency Offline TV Stage & Phone Controller */
import BendUI from './ui_bend.mjs';

(() => {
  'use strict';

  const ROLE = document.body.dataset.role === 'tv' ? 'tv' : 'player';
  const SESSION_KEY = 'partyPackBend.session';
  const TV_ROOM_KEY = 'partyPackBend.tvRoom';
  const AUDIO_MUTE_KEY = 'partyPackBend.muted';
  const SERVER_URL_KEY = 'partyPackBend.serverUrl';
  const IS_TAURI = Boolean(
    window.__TAURI_INTERNALS__ ||
    window.__TAURI__ ||
    window.location.protocol === 'tauri:' ||
    window.location.protocol === 'file:' ||
    window.location.hostname === 'tauri.localhost'
  );
  const DEFAULT_TUNNEL_URL = 'https://pablo-party.nimblr.me';
  const POLL_MS = 400;
  const MAX_DRAWING_BYTES = 7750; // Strictly under 7800 B / 8 KB server cap
  const DRAW_LOGICAL_SIZE = 320;
  const INK_COLORS = ['#181330', '#ff3e6c', '#00a896', '#f59e0b', '#5c4dff', '#16a34a'];
  const STROKE_WIDTHS = [4, 8, 14];
  const SVG_NS = 'http://www.w3.org/2000/svg';
  let tvStage3D = null;
  let resizeRaf = 0;

  /* ------------------------------------------------------------------ */
  /* 1. Bilingual UI Dictionary (en / es-MX)                            */
  /* ------------------------------------------------------------------ */
  const I18N = {
    en: {
      appTitle: 'Party Pack Bend',
      lobbyTag: '12 original offline party games for your living room',
      roomCode: 'Room Code',
      scanToJoin: 'Scan with your phone or visit:',
      playersJoined: 'Players',
      playersShort: 'players',
      waitingPlayers: 'Waiting for players to join…',
      hubEmptyMsg: 'Scan QR to join!',
      hubStartCue: 'Press START on the VIP phone',
      hubNeedPlayers: 'Need {n}+ players to start',
      newBadge: 'NEW',
      podiumMore: '+{n} more',
      chooseGame: 'Pick a Game',
      minPlayers: '{n}+ players',
      selectedBadge: 'Selected',
      startGame: 'Start Game',
      needTwoPlayers: 'Need at least 2 players to start',
      needMinPlayers: 'Need at least {n} player(s) to start',
      waitForVip: 'Waiting for {vip} (VIP) to start {game}…',
      youAreVip: 'You are the VIP host!',
      joinTitle: 'Join the Party',
      joinSubtitle: 'Enter the 4-letter code shown on the TV.',
      roomLabel: 'Room Code (4 letters)',
      roomPlaceholder: 'ABCD',
      nameLabel: 'Your Nickname',
      namePlaceholder: 'Alex',
      joinBtn: 'Join Room',
      joining: 'Joining…',
      invalidRoom: 'Enter a 4-letter room code.',
      invalidName: 'Enter a nickname (1–16 characters).',
      roomExpired: 'That room expired. Enter a new code from the TV.',
      connectionLost: 'Connection hiccup — retrying…',
      serverSettings: 'Game Server URL',
      serverUrlLabel: 'Game server address',
      serverUrlPlaceholder: 'https://pablo-party.nimblr.me',
      serverSave: 'Save Server',
      serverSaved: 'Server saved!',
      leaveRoom: 'Leave room',
      leaveTitle: 'Leave this room?',
      leaveBody: 'You can rejoin anytime using the same room code.',
      stay: 'Stay',
      leave: 'Leave',
      skip: 'Skip',
      lobby: 'Lobby',
      backToLobby: 'Back to Lobby',
      playAgain: 'Play Again',
      roundLabel: 'Round {r}/{t}',
      roundSingle: 'Round {r}',
      hostVoiceOn: 'Voice On',
      hostVoiceOff: 'Voice Off',
      audioOn: 'SFX On',
      audioOff: 'Muted',
      switchLang: 'ES',
      submit: 'Submit',
      send: 'Send',
      sent: 'Sent!',
      submitted: 'Submitted!',
      waitingOthers: 'Waiting for everyone else…',
      watchTv: 'Eyes on the TV!',
      progressCount: '{done} / {total} ready',
      votesCount: '{n} votes',
      voteSingle: '1 vote',
      voteBtn: 'Vote',
      voteFor: 'Vote {name}',
      hcVotesOut: '{n} out',
      pts: '{n} pts',
      winnerBanner: '{name} takes the crown!',
      gameOverTitle: 'Final Results',
      scoreboardTitle: 'Scoreboard',
      rankNum: '#{r}',
      youBadge: 'YOU',
      vipBadge: 'VIP',
      undo: 'Undo',
      clear: 'Clear',
      inkFull: 'Ink limit reached — ready to send!',
      blankSketch: 'Blank sketch',
      colorLabel: 'Ink color {i}',
      widthLabel: 'Brush size {i}',
      // Quip Clash
      qcWriteTitle: 'Write a witty answer!',
      qcWriteHint: 'Make the room laugh.',
      qcYourAnswer: 'Your answer',
      qcVotePrompt: 'Pick the funniest answer!',
      qcMultBadge: '{m}× Points',
      qcThriplash: 'THRIPLASH ×3',
      qcSweep: 'SWEEP BONUS!',
      qcNoVote: 'Your matchup — relax and watch the votes roll in!',
      qcBy: 'By {name}',
      // Bluffalo
      bfWriteTitle: 'Invent a convincing lie!',
      bfBlank1: 'Fake answer',
      bfBlank2: 'Second blank',
      bfTruthRejected: 'You found the truth! Write a sneaky lie instead.',
      bfVotePrompt: 'Spot the real truth!',
      bfLike: 'Like',
      bfLiked: 'Liked',
      bfTruthBadge: 'THE TRUTH',
      bfFooled: 'Fooled: {names}',
      bfFoundBy: 'Found truth: {names}',
      onAir: 'ON AIR',
      bfNoVoteSelf: 'You cannot vote for your own lie.',
      bfDouble: 'Double Blank Finale',
      // Doodle Duel
      ddChampRole: 'Champion',
      ddChallengerRole: 'Challenger',
      ddDrawTitle: 'Draw your fighter!',
      ddFighterName: 'Fighter name',
      ddFighterPlaceholder: 'Captain Toast',
      ddSwapBtn: 'Swap Title',
      ddSwapped: 'Title swapped!',
      ddVotePrompt: 'Who wins this ridiculous duel?',
      ddUnderdog: 'UNDERDOG UPSET!',
      ddArtist: 'Artist: {name}',
      ddStageChamp: 'Champions are sketching…',
      ddStageChallenger: 'Challengers are sketching…',
      // Vibe Scale
      vsSecretTarget: 'Secret Target',
      vsWriteClue: 'Write a clue matching this spot',
      vsDrawClue: 'Draw a clue matching this spot',
      vsClueLabel: 'Your clue',
      vsGuessTitle: 'Lock in your guess!',
      vsAuthorWait: 'You wrote this clue — watch everyone guess!',
      vsAuthorBy: 'Clue by {name}',
      vsLockGuess: 'Lock Guess',
      vsTargetWas: 'Target: {n}',
      vsAuthorBonus: 'Clarity bonus: +{n}',
      // Slide Sabotage
      ssPickTitle: 'Pick your talk title!',
      ssWaitTitle: '{name} is picking a talk title…',
      ssPresenterRole: 'You are the Presenter!',
      ssAssistantRole: 'You are the Slide Saboteur!',
      ssAudienceRole: 'Audience',
      ssPresenterCue: 'Pitch this slide with total confidence!',
      ssNextSlideTitle: 'Next slide caption',
      ssNextVisual: 'Visual mood',
      ssNextSlideBtn: 'Next Slide ▶',
      ssCheer: 'Cheer!',
      ssGroan: 'Groan!',
      ssSlideNum: 'Slide {n} / {t}',
      ssAwardPrompt: 'Who stole the show?',
      ssVotePresenter: 'Presenter: {name}',
      ssVoteAssistant: 'Saboteur: {name}',
      // Clue Babble
      cbSecretWord: 'Secret Word',
      cbCategory: 'Category: {cat}',
      cbTemplates: 'Templates',
      cbWordBank: 'Word Bank',
      cbPreview: 'Clue draft',
      cbSendClue: 'Post Clue',
      cbClearDraft: 'Clear',
      cbCluesTitle: 'Live Clues',
      cbGuessesTitle: 'Live Guesses',
      cbGuessLabel: 'Guess the secret word',
      cbGuessBtn: 'Guess!',
      cbPresenterNote: 'Build clues with the word bank — no speaking allowed!',
      cbWinnerIs: '{name} guessed it!',
      cbNoWinner: 'Nobody cracked it this time!',
      cbNoCluesYet: 'Clues will appear here…',
      cbNoGuessesYet: 'No guesses yet…',
      // Flea Market
      fmCash: 'Cash: ${n}',
      fmHaggle: 'Haggle',
      fmBuy: 'Buy',
      fmHaggled: 'Price dropped!',
      fmPitchTitle: 'Sell your treasure!',
      fmItemName: 'Item name',
      fmFact1: 'Pitch detail 1',
      fmFact2: 'Pitch detail 2',
      fmVotePrompt: 'Vote for the best pitch!',
      fmRevealTitle: 'Auction Profits',
      fmProfit: 'Profit: {n}',
      fmValue: 'Value: ${n}',
      fmBasePrice: 'Paid ${n}',
      fmShopStage: 'Shoppers are bargaining…',
      fmPitchStage: 'Vendors are writing pitches…',
      fmAwningUpTo: 'APPRAISAL UP TO ×3!',
      // Housemate Chaos
      hcEpisode: 'Episode {e}',
      hcYourTrait: 'Secret Trait',
      hcComeback: 'Comeback line',
      hcWriteLabel: 'Your dramatic confession',
      hcVotePrompt: 'Vote someone out + award a Bravo!',
      hcVoteOut: 'Vote Out',
      hcBravo: 'Bravo ★',
      hcEliminated: 'Eliminated: {name}',
      hcBravoWinner: 'Bravo Star: {name}',
      // Sort Sprint
      ssActiveTeam: '{team} is sorting!',
      ssYourTurn: 'Your team is up — place this item!',
      ssWatchTeam: 'Watch {team} sort!',
      ssPlaceHere: '+ Place Here',
      ssRemaining: '{n} left in stack',
      ssCurrentItem: 'Place this item',
      ssStreak: 'Longest streak: {n}',
      ssStreakFire: 'STREAK ×{n}',
      ssTeamPoints: 'Team points: +{n}',
      // Chores from Hell
      cfDay: 'Day {d}',
      cfFamilyMeter: 'Family Score',
      cfSelfishCount: 'Selfish grabs: {n}',
      cfSelfishAlert: 'ALERT! Someone got greedy!',
      cfYourChore: 'Your Chore',
      cfSelfishOffer: 'Tempting Selfish Bonus',
      cfDoSelfish: 'Grab +{n} for me!',
      cfCodeInput: 'Enter code',
      cfComplete: 'Complete Chore',
      cfSeqHint: 'Tap in order ({done}/{total})',
      cfPartnerClue: 'Tell {name} this code:',
      cfRelayHint: 'Ask {name} for your code!',
      finaleBadge: 'FINALE',
      cfWrongStep: 'Oops — wrong order! Start from the first step.',
      cfSurvived: 'The house SURVIVED!',
      cfFailed: 'Total household meltdown!',
      cfMvp: 'Chore MVP: {name}',
      cfMostSelfish: 'Most Selfish: {name}',
      cfRecentFeed: 'House Feed',
      cfNoFeed: 'Quiet… for now.',
      // Dream Deck
      drmStoryteller: 'Storyteller',
      drmStorytellerYou: 'You are the Storyteller!',
      drmDeckCount: '{n} cards left',
      drmWaitClue: '{name} is dreaming up a clue…',
      drmWaitClueSub: 'Admire your hand while you wait!',
      drmPickCardClue: 'Pick a card & write a clue',
      drmClueLabel: 'Poetic clue',
      drmCluePlaceholder: 'A fleeting whisper or phrase…',
      drmSendClue: 'Send Clue',
      drmNeedCard: 'Pick a card from your hand first.',
      drmNeedClue: 'Write a short clue for your card.',
      drmPickDecoy: 'Pick a card that matches the clue!',
      drmPlayDecoy: 'Play Decoy',
      drmWaitDecoys: 'Players are picking matching cards…',
      drmCircleWait: 'Dream Circle is picking decoys — get ready to vote!',
      drmDecoySent: 'Decoy locked in — watch the table!',
      drmProgressSubmitted: '{done} / {total} cards in',
      drmProgressVotes: '{done} / {total} votes in',
      drmVotePrompt: 'Which card belongs to the Storyteller?',
      drmWaitVotes: 'Players are guessing the Storyteller’s card…',
      drmVoteBtn: 'Vote #{n}',
      drmYourCard: 'Your Card',
      drmVoted: 'Vote locked in!',
      drmStorytellerWaitVote: 'Your clue is out — watch the guesses roll in!',
      drmPhantom: 'Phantom',
      drmRevealTitle: 'The Dream Revealed',
      drmOutcomeSweet: 'Sweet Spot! Storyteller & finders score!',
      drmOutcomeAll: 'Too Easy! Everyone found it (+2 to others)',
      drmOutcomeNone: 'Too Cryptic! Nobody found it (+2 to others)',
      drmOutcomeDuoHit: 'Mind Sync! Direct Hit (+3 each)',
      drmOutcomeDuoMiss: 'Missed Connection! (+2 Phantom)',
      drmZoomCard: 'Zoom card',
      drmCloseZoom: 'Close',
      drmCardNum: 'Card #{n}',
      drmNoVotes: 'No votes',
      drmRoundPts: 'Round',
      // Maratón
      maratonTurn: 'Turn {n}',
      maratonGoalLabel: 'Race Distance (VIP)',
      maratonDifficulty: 'Difficulty',
      maratonDiff1: 'Easy',
      maratonDiff2: 'Medium',
      maratonDiff3: 'Hard',
      maratonPickCategory: 'Pick a category!',
      maratonPickingCat: '{name} is picking a category…',
      maratonYourTurn: 'Your Turn!',
      maratonWatchTurn: 'Watch the runner pick a question…',
      maratonYourKm: 'You',
      maratonIgnorancia: 'La Ignorancia',
      maratonIgnoranciaWins: 'La Ignorancia wins the race!',
      maratonPtsSolo: '+2 SOLO',
      maratonPtsOptions: '+1 OPTIONS',
      maratonAnsweringSolo: '{name} is answering solo…',
      maratonSoloPlaceholder: 'Type your solo answer (+2 km)…',
      maratonSubmitSolo: 'Submit Solo (+2 km)',
      maratonShowOptions: 'Show 4 Choices (+1)',
      maratonPass: 'Pass',
      maratonReadySteal: 'Get ready to STEAL! (+1 km)',
      maratonStealOpen: 'STEAL OPEN! +1 km',
      maratonStealCta: 'STEAL! (+1 km)',
      maratonThievesCount: '{n} tried',
      maratonOopsSteal: 'Oops! Watch the steal!',
      maratonMissedWait: 'Missed! Waiting for the outcome…',
      maratonOutSolo: '{name} nailed it solo! (+{pts} km)',
      maratonOutChoice: '{name} got it right! (+{pts} km)',
      maratonOutSteal: '{name} stole it! (+{pts} km)',
      maratonOutIgnorancia: 'La Ignorancia scores +1 km!',
      maratonCorrectAnswer: 'Correct Answer',
      maratonSourcePrefix: 'Source'
    },
    es: {
      appTitle: 'Party Pack Bend',
      lobbyTag: '12 juegos originales de fiesta sin internet para tu sala',
      roomCode: 'Código de Sala',
      scanToJoin: 'Escanea con tu cel o entra a:',
      playersJoined: 'Jugadores',
      playersShort: 'jug.',
      waitingPlayers: 'Esperando jugadores…',
      hubEmptyMsg: '¡Escanea el QR para entrar!',
      hubStartCue: 'Toca ¡EMPEZAR! en el cel VIP',
      hubNeedPlayers: 'Se necesitan {n}+ jug. para empezar',
      newBadge: 'NUEVO',
      podiumMore: '+{n} más',
      chooseGame: 'Elige un Juego',
      minPlayers: '{n}+ jug.',
      selectedBadge: 'Elegido',
      startGame: '¡Empezar!',
      needTwoPlayers: 'Se necesitan al menos 2 jugadores',
      needMinPlayers: 'Se necesitan al menos {n} jugador(es)',
      waitForVip: 'Esperando a {vip} (VIP) para iniciar {game}…',
      youAreVip: '¡Eres el anfitrión VIP!',
      joinTitle: 'Únete a la Fiesta',
      joinSubtitle: 'Escribe el código de 4 letras que ves en la TV.',
      roomLabel: 'Código de sala (4 letras)',
      roomPlaceholder: 'ABCD',
      nameLabel: 'Tu Apodo',
      namePlaceholder: 'Sofía',
      joinBtn: 'Entrar',
      joining: 'Entrando…',
      invalidRoom: 'Escribe un código de 4 letras.',
      invalidName: 'Escribe un apodo (1–16 caracteres).',
      roomExpired: 'Esa sala expiró. Usa el nuevo código de la TV.',
      connectionLost: 'Sin conexión — reintentando…',
      serverSettings: 'Servidor del Juego',
      serverUrlLabel: 'Dirección del servidor',
      serverUrlPlaceholder: 'https://pablo-party.nimblr.me',
      serverSave: 'Guardar Servidor',
      serverSaved: '¡Servidor guardado!',
      leaveRoom: 'Salir de la sala',
      leaveTitle: '¿Salir de la sala?',
      leaveBody: 'Puedes volver a entrar con el mismo código.',
      stay: 'Quedarse',
      leave: 'Salir',
      skip: 'Saltar',
      lobby: 'Sala',
      backToLobby: 'Volver a la Sala',
      playAgain: 'Jugar de Nuevo',
      roundLabel: 'Ronda {r}/{t}',
      roundSingle: 'Ronda {r}',
      hostVoiceOn: 'Voz Sí',
      hostVoiceOff: 'Voz No',
      audioOn: 'Sonido Sí',
      audioOff: 'Silencio',
      switchLang: 'EN',
      submit: 'Enviar',
      send: 'Mandar',
      sent: '¡Enviado!',
      submitted: '¡Listo!',
      waitingOthers: 'Esperando a los demás…',
      watchTv: '¡Ojos a la TV!',
      progressCount: '{done} / {total} listos',
      votesCount: '{n} votos',
      voteSingle: '1 voto',
      voteBtn: 'Votar',
      voteFor: 'Votar por {name}',
      hcVotesOut: '{n} votos',
      pts: '{n} pts',
      winnerBanner: '¡{name} se lleva la corona!',
      gameOverTitle: 'Resultados Finales',
      scoreboardTitle: 'Marcador',
      rankNum: '#{r}',
      youBadge: 'TÚ',
      vipBadge: 'VIP',
      undo: 'Deshacer',
      clear: 'Borrar',
      inkFull: 'Tinta al límite — ¡ya puedes enviar!',
      blankSketch: 'Sin dibujo',
      colorLabel: 'Color {i}',
      widthLabel: 'Grosor {i}',
      // Quip Clash
      qcWriteTitle: '¡Escribe una respuesta ingeniosa!',
      qcWriteHint: 'Haz reír a todos.',
      qcYourAnswer: 'Tu respuesta',
      qcVotePrompt: '¡Elige la más graciosa!',
      qcMultBadge: 'Puntos ×{m}',
      qcThriplash: '¡TRIPLE ×3!',
      qcSweep: '¡ARRASA TOTAL!',
      qcNoVote: 'Es tu duelo — ¡mira cómo llegan los votos!',
      qcBy: 'De {name}',
      // Bluffalo
      bfWriteTitle: '¡Inventa una mentira creíble!',
      bfBlank1: 'Respuesta falsa',
      bfBlank2: 'Segundo espacio',
      bfTruthRejected: '¡Encontraste la verdad! Escribe una mentira.',
      bfVotePrompt: '¡Encuentra la verdad!',
      bfLike: 'Me gusta',
      bfLiked: 'Te gustó',
      bfTruthBadge: 'LA VERDAD',
      bfFooled: 'Engañó a: {names}',
      bfFoundBy: 'Acertaron: {names}',
      onAir: 'EN VIVO',
      bfNoVoteSelf: 'No puedes votar por tu propia mentira.',
      bfDouble: 'Final de Doble Espacio',
      // Doodle Duel
      ddChampRole: 'Campeón',
      ddChallengerRole: 'Retador',
      ddDrawTitle: '¡Dibuja a tu luchador!',
      ddFighterName: 'Nombre del luchador',
      ddFighterPlaceholder: 'Capitán Bolillo',
      ddSwapBtn: 'Cambiar Título',
      ddSwapped: '¡Título cambiado!',
      ddVotePrompt: '¿Quién gana este duelo absurdo?',
      ddUnderdog: '¡SORPRESA DEL RETADOR!',
      ddArtist: 'Artista: {name}',
      ddStageChamp: 'Los campeones están dibujando…',
      ddStageChallenger: 'Los retadores están dibujando…',
      // Vibe Scale
      vsSecretTarget: 'Meta Secreta',
      vsWriteClue: 'Escribe una pista para este punto',
      vsDrawClue: 'Dibuja una pista para este punto',
      vsClueLabel: 'Tu pista',
      vsGuessTitle: '¡Elige tu número!',
      vsAuthorWait: '¡Es tu pista — mira cómo adivinan!',
      vsAuthorBy: 'Pista de {name}',
      vsLockGuess: 'Fijar Respuesta',
      vsTargetWas: 'Meta: {n}',
      vsAuthorBonus: 'Bono de claridad: +{n}',
      // Slide Sabotage
      ssPickTitle: '¡Elige el título de tu charla!',
      ssWaitTitle: '{name} está eligiendo título…',
      ssPresenterRole: '¡Eres el Expositor!',
      ssAssistantRole: '¡Eres el Saboteador!',
      ssAudienceRole: 'Público',
      ssPresenterCue: '¡Defiende esta diapositiva con toda seguridad!',
      ssNextSlideTitle: 'Título siguiente',
      ssNextVisual: 'Visual',
      ssNextSlideBtn: 'Siguiente Diapo ▶',
      ssCheer: '¡Bravo!',
      ssGroan: '¡Booo!',
      ssSlideNum: 'Diapo {n} / {t}',
      ssAwardPrompt: '¿Quién se robó el show?',
      ssVotePresenter: 'Expositor: {name}',
      ssVoteAssistant: 'Saboteador: {name}',
      // Clue Babble
      cbSecretWord: 'Palabra Secreta',
      cbCategory: 'Categoría: {cat}',
      cbTemplates: 'Plantillas',
      cbWordBank: 'Banco de Palabras',
      cbPreview: 'Borrador de pista',
      cbSendClue: 'Mandar Pista',
      cbClearDraft: 'Limpiar',
      cbCluesTitle: 'Pistas en Vivo',
      cbGuessesTitle: 'Intentos en Vivo',
      cbGuessLabel: 'Adivina la palabra secreta',
      cbGuessBtn: '¡Adivinar!',
      cbPresenterNote: 'Arma pistas con las fichas — ¡prohibido hablar!',
      cbWinnerIs: '¡{name} le atinó!',
      cbNoWinner: '¡Nadie le atinó esta vez!',
      cbNoCluesYet: 'Las pistas aparecerán aquí…',
      cbNoGuessesYet: 'Sin intentos todavía…',
      // Flea Market
      fmCash: 'Efectivo: ${n}',
      fmHaggle: 'Regatear',
      fmBuy: 'Comprar',
      fmHaggled: '¡Bajó el precio!',
      fmPitchTitle: '¡Vende tu tesoro!',
      fmItemName: 'Nombre del objeto',
      fmFact1: 'Dato de venta 1',
      fmFact2: 'Dato de venta 2',
      fmVotePrompt: '¡Vota por la mejor venta!',
      fmRevealTitle: 'Ganancias de Subasta',
      fmProfit: 'Ganancia: {n}',
      fmValue: 'Valor: ${n}',
      fmBasePrice: 'Pagó ${n}',
      fmShopStage: 'Están regateando…',
      fmPitchStage: 'Están preparando sus ventas…',
      fmAwningUpTo: '¡AVALÚO HASTA ×3!',
      // Housemate Chaos
      hcEpisode: 'Episodio {e}',
      hcYourTrait: 'Rasgo Secreto',
      hcComeback: 'Frase de regreso',
      hcWriteLabel: 'Tu confesión dramática',
      hcVotePrompt: '¡Expulsa a alguien y da un Bravo!',
      hcVoteOut: 'Expulsar',
      hcBravo: 'Bravo ★',
      hcEliminated: 'Expulsado: {name}',
      hcBravoWinner: 'Estrella Bravo: {name}',
      // Sort Sprint
      ssActiveTeam: '¡Turno de {team}!',
      ssYourTurn: '¡Tu equipo ordena — coloca este objeto!',
      ssWatchTeam: '¡Observa a {team}!',
      ssPlaceHere: '+ Colocar Aquí',
      ssRemaining: '{n} restantes',
      ssCurrentItem: 'Coloca este objeto',
      ssStreak: 'Mejor racha: {n}',
      ssStreakFire: 'RACHA ×{n}',
      ssTeamPoints: 'Puntos de equipo: +{n}',
      // Chores from Hell
      cfDay: 'Día {d}',
      cfFamilyMeter: 'Medidor Familiar',
      cfSelfishCount: 'Egoístas: {n}',
      cfSelfishAlert: '¡ALERTA! ¡Alguien fue egoísta!',
      cfYourChore: 'Tu Tarea',
      cfSelfishOffer: 'Bono Egoísta Tentador',
      cfDoSelfish: '¡Agarrar +{n} solo!',
      cfCodeInput: 'Escribe el código',
      cfComplete: 'Terminar Tarea',
      cfSeqHint: 'Toca en orden ({done}/{total})',
      cfPartnerClue: 'Dile a {name} este código:',
      cfRelayHint: '¡Pídele tu código a {name}!',
      finaleBadge: 'FINAL',
      cfWrongStep: '¡Ups — orden incorrecto! Empieza de nuevo.',
      cfSurvived: '¡La casa SOBREVIVIÓ!',
      cfFailed: '¡Caos total en la casa!',
      cfMvp: 'MVP de Tareas: {name}',
      cfMostSelfish: 'Más Egoísta: {name}',
      cfRecentFeed: 'Actividad en Casa',
      cfNoFeed: 'Todo tranquilo… por ahora.',
      // Dream Deck / Baraja de Sueños
      drmStoryteller: 'Narrador',
      drmStorytellerYou: '¡Eres el Narrador!',
      drmDeckCount: '{n} cartas restantes',
      drmWaitClue: '{name} está imaginando una pista…',
      drmWaitClueSub: '¡Observa tus cartas mientras esperas!',
      drmPickCardClue: 'Elige una carta y escribe una pista',
      drmClueLabel: 'Pista poética',
      drmCluePlaceholder: 'Un susurro o frase fugaz…',
      drmSendClue: 'Enviar Pista',
      drmNeedCard: 'Primero elige una carta de tu mano.',
      drmNeedClue: 'Escribe una pista corta para tu carta.',
      drmPickDecoy: '¡Elige una carta que combine con la pista!',
      drmPlayDecoy: 'Jugar Señuelo',
      drmWaitDecoys: 'Los jugadores eligen su carta señuelo…',
      drmCircleWait: 'El Círculo de Sueños elige señuelos — ¡prepárate para votar!',
      drmDecoySent: '¡Señuelo listo — mira la mesa!',
      drmProgressSubmitted: '{done} / {total} cartas listas',
      drmProgressVotes: '{done} / {total} votos listos',
      drmVotePrompt: '¿Cuál carta es la del Narrador?',
      drmWaitVotes: 'Los jugadores votan por la carta del Narrador…',
      drmVoteBtn: 'Votar #{n}',
      drmYourCard: 'Tu Carta',
      drmVoted: '¡Voto registrado!',
      drmStorytellerWaitVote: 'Tu pista está en la mesa — ¡mira cómo votan!',
      drmPhantom: 'Fantasma',
      drmRevealTitle: 'El Sueño Revelado',
      drmOutcomeSweet: '¡En el punto exacto! ¡Narrador y acertantes suman!',
      drmOutcomeAll: '¡Muy fácil! Todos acertaron (+2 a los demás)',
      drmOutcomeNone: '¡Muy difícil! Nadie acertó (+2 a los demás)',
      drmOutcomeDuoHit: '¡Mentes conectadas! Acierto (+3 c/u)',
      drmOutcomeDuoMiss: '¡Sin conexión! (+2 Fantasma)',
      drmZoomCard: 'Ampliar carta',
      drmCloseZoom: 'Cerrar',
      drmCardNum: 'Carta #{n}',
      drmNoVotes: 'Sin votos',
      drmRoundPts: 'Ronda',
      // Maratón
      maratonTurn: 'Turno {n}',
      maratonGoalLabel: 'Meta de la carrera (VIP)',
      maratonDifficulty: 'Dificultad',
      maratonDiff1: 'Fácil',
      maratonDiff2: 'Media',
      maratonDiff3: 'Experto',
      maratonPickCategory: '¡Elige una categoría!',
      maratonPickingCat: '{name} está eligiendo categoría…',
      maratonYourTurn: '¡Tu Turno!',
      maratonWatchTurn: 'Mira qué categoría elige el corredor…',
      maratonYourKm: 'Tú',
      maratonIgnorancia: 'La Ignorancia',
      maratonIgnoranciaWins: '¡La Ignorancia gana la carrera!',
      maratonPtsSolo: '+2 SOLO',
      maratonPtsOptions: '+1 OPCIONES',
      maratonAnsweringSolo: '{name} responde solo…',
      maratonSoloPlaceholder: 'Escribe tu respuesta solo (+2 km)…',
      maratonSubmitSolo: 'Enviar Solo (+2 km)',
      maratonShowOptions: 'Ver 4 opciones (+1)',
      maratonPass: 'Pasar',
      maratonReadySteal: '¡Prepárate para ROBAR! (+1 km)',
      maratonStealOpen: '¡ROBO ABIERTO! +1 km',
      maratonStealCta: '¡ROBA! (+1 km)',
      maratonThievesCount: '{n} intentos',
      maratonOopsSteal: '¡Ups! ¡Mira quién te roba!',
      maratonMissedWait: '¡Fallaste! Esperando el resultado…',
      maratonOutSolo: '¡{name} acertó solo! (+{pts} km)',
      maratonOutChoice: '¡{name} acertó! (+{pts} km)',
      maratonOutSteal: '¡{name} robó el km! (+{pts} km)',
      maratonOutIgnorancia: '¡La Ignorancia suma +1 km!',
      maratonCorrectAnswer: 'Respuesta Correcta',
      maratonSourcePrefix: 'Fuente'
    }
  };

  const GAME_STYLE_MAP = {
    quip_clash:       'cartoon',
    bluffalo:         'retro70',
    doodle_duel:      'comic',
    vibe_scale:       'bouncy',
    slide_sabotage:   'broadcast',
    clue_babble:      'hand',
    flea_market:      'circus',
    housemate_chaos:  'neon',
    sort_sprint:      'arcade',
    chores_from_hell: 'sitcom',
    dream_deck:       'ornate',
    maraton:          'fiesta'
  };

  const GENRE_TAGS = {
    en: {
      quip_clash:       'Comedy Theater',
      bluffalo:         '70s Quiz Show',
      doodle_duel:      'Comic Arena',
      vibe_scale:       'Mind Dial',
      slide_sabotage:   'Live Keynote',
      clue_babble:      'Word Scramble',
      flea_market:      'Auction Big-Top',
      housemate_chaos:  'Reality Villa',
      sort_sprint:      'Sorting Factory',
      chores_from_hell: '50s Crisis Sitcom',
      dream_deck:       'Storybook Salon',
      maraton:          'Trivia Race · 1,800 Qs'
    },
    es: {
      quip_clash:       'Teatro de Comedia',
      bluffalo:         'Concurso 70s',
      doodle_duel:      'Arena Cómic',
      vibe_scale:       'Dial Mental',
      slide_sabotage:   'Conferencia en Vivo',
      clue_babble:      'Caos de Pistas',
      flea_market:      'Circo de Subastas',
      housemate_chaos:  'Villa Reality',
      sort_sprint:      'Fábrica de Orden',
      chores_from_hell: 'Sitcom Infernal 50s',
      dream_deck:       'Salón de Sueños',
      maraton:          'Carrera Trivia · 1,800 Preg.'
    }
  };

  const GAME_HOOKS = {
    en: {
      quip_clash:       'Write razor-sharp punchlines head-to-head — unanimous sweeps and 3× Thriplash finales flip the leaderboard!',
      bluffalo:         'Invent believable lies to real bizarre trivia. Fool the room, spot the truth, double-blank the finale.',
      doodle_duel:      'Sketch ridiculous champions on your phone and throw them into comic-book brawls for the crowd vote!',
      vibe_scale:       'Drop one laser-sharp clue for a secret spot on the dial while everyone tries to read your mind.',
      slide_sabotage:   'Deliver a dead-serious improv keynote while a saboteur ambushes your slides in real time!',
      clue_babble:      'No speaking allowed! Build wild magnet clues from a tiny word bank before rivals snipe your word.',
      flea_market:      'Haggle weird treasures, spin royal backstories, and chase ×3 auction appraisals for maximum profit!',
      housemate_chaos:  'Stay in secret reality-TV character, stir polite villa drama, and survive the Boomerang twist!',
      sort_sprint:      'Race as a team to slot crazy items onto the factory conveyor — keep a 3+ streak burning!',
      chores_from_hell: 'Co-op household panic vs. secret greedy bonuses. Save the house or trigger the crisis siren!',
      dream_deck:       'Whisper a poetic clue over illustrated dream cards — hit the sweet spot where some guess right!',
      maraton:          'Sprint 42 km across 6 cited trivia categories! Answer solo for +2 km, show choices for +1, or steal from rivals before La Ignorancia wins.'
    },
    es: {
      quip_clash:       'Escribe remates filosos frente a frente — ¡arrasas totales y finales Triple ×3 voltean el marcador!',
      bluffalo:         'Inventa mentiras creíbles para trivia real rarísima. Engaña a todos y caza la verdad en la final doble.',
      doodle_duel:      'Dibuja campeones absurdos en tu celular y mándalos a pelear en arena cómic por el voto de la sala.',
      vibe_scale:       'Da una pista exacta para un punto secreto del dial mientras todos intentan leerte la mente.',
      slide_sabotage:   'Improvisa una charla muy seria mientras un saboteador cambia tus diapositivas en vivo.',
      clue_babble:      '¡Prohibido hablar! Arma pistas con imanes limitados antes de que alguien adivine tu palabra.',
      flea_market:      'Regatea cháchara extraña, inventa una historia épica y busca avalúos ×3 en el circo de subastas.',
      housemate_chaos:  'Actúa tu rasgo secreto de reality, arma drama en la villa y sobrevive al giro Bumerán.',
      sort_sprint:      'Ordena objetos locos en equipo sobre la banda transportadora — ¡enciende una racha ×3 o más!',
      chores_from_hell: 'Caos familiar cooperativo contra tentaciones egoístas. ¡Salva la casa o activa la sirena!',
      dream_deck:       'Susurra una pista poética sobre cartas ilustradas — logra el punto exacto donde solo algunos acierten.',
      maraton:          '¡Corre 42 km con 6 categorías de trivia verificada! Solo vale +2 km, con opciones +1, o roba antes de que gane La Ignorancia.'
    }
  };

  const GAME_META = {
    quip_clash:       { icon: '🎤', title_en: 'Quip Clash',       title_es: 'Duelo de Ingenio',        pack: 'Classic', style: 'cartoon',   min: 2, max: 32, desc_en: 'Head-to-head punchlines',       desc_es: 'Chistes frente a frente' },
    bluffalo:         { icon: '🦬', title_en: 'Bluffalo',         title_es: 'Búfalo de Mentiras',      pack: 'Classic', style: 'retro70',   min: 2, max: 32, desc_en: 'Bluff weird true trivia',       desc_es: 'Inventa mentiras creíbles' },
    doodle_duel:      { icon: '✏️', title_en: 'Doodle Duel',      title_es: 'Duelo de Garabatos',      pack: 'Draw',    style: 'comic',     min: 2, max: 32, desc_en: 'Sketch & battle champions',     desc_es: 'Dibuja luchadores locos' },
    vibe_scale:       { icon: '🎚️', title_en: 'Vibe Scale',       title_es: 'Escala de Vibra',         pack: 'Brain',   style: 'bouncy',    min: 2, max: 32, desc_en: 'Guess the secret spectrum',     desc_es: 'Adivina el número secreto' },
    slide_sabotage:   { icon: '📊', title_en: 'Slide Sabotage',   title_es: 'Sabotaje de Diapositivas',pack: 'Stage',   style: 'broadcast', min: 2, max: 32, desc_en: 'Improv talk with wild slides',  desc_es: 'Expón con diapos sorpresa' },
    clue_babble:      { icon: '🧩', title_en: 'Clue Babble',      title_es: 'Charla de Pistas',        pack: 'Word',    style: 'hand',      min: 2, max: 32, desc_en: 'Describe with word tiles',      desc_es: 'Da pistas con fichas' },
    flea_market:      { icon: '🏷️', title_en: 'Flea Market',      title_es: 'Mercado de Curiosidades', pack: 'Pitch',   style: 'circus',    min: 2, max: 32, desc_en: 'Haggle & hype junk items',      desc_es: 'Regatea y vende chácharas' },
    housemate_chaos:  { icon: '🎭', title_en: 'Housemate Chaos',  title_es: 'Caos de Roomies',         pack: 'Drama',   style: 'neon',      min: 2, max: 32, desc_en: 'Reality-TV secret traits',      desc_es: 'Drama con rasgos secretos' },
    sort_sprint:      { icon: '📶', title_en: 'Sort Sprint',      title_es: 'Carrera de Orden',        pack: 'Team',    style: 'arcade',    min: 2, max: 32, desc_en: 'Team timeline ranking',         desc_es: 'Ordena en equipo' },
    chores_from_hell: { icon: '🧹', title_en: 'Chores from Hell', title_es: 'Tareas del Caos',         pack: 'Co-op',   style: 'sitcom',    min: 2, max: 32, desc_en: 'Co-op tasks vs. greed',         desc_es: 'Tareas vs. tentación' },
    dream_deck:       { icon: '🌙', title_en: 'Dream Deck',       title_es: 'Baraja de Sueños',        pack: 'Story',   style: 'ornate',    min: 2, max: 32, desc_en: 'Poetic clues & dream cards',    desc_es: 'Pistas poéticas y cartas' },
    maraton:          { icon: '🏁', title_en: 'Maratón',          title_es: 'Maratón',                 pack: 'Fiesta',  style: 'fiesta',    min: 1, max: 32, desc_en: '42 km trivia race vs Ignorancia', desc_es: 'Carrera trivia 42 km' }
  };

  const GAME_META_ES = {
    quip_clash:       { title: 'Duelo de Ingenio',         genre: 'Teatro de Comedia' },
    bluffalo:         { title: 'Búfalo de Mentiras',       genre: 'Concurso 70s' },
    doodle_duel:      { title: 'Duelo de Garabatos',       genre: 'Arena Cómic' },
    vibe_scale:       { title: 'Escala de Vibra',          genre: 'Dial Mental' },
    slide_sabotage:   { title: 'Sabotaje de Diapositivas', genre: 'Conferencia en Vivo' },
    clue_babble:      { title: 'Charla de Pistas',         genre: 'Caos de Pistas' },
    flea_market:      { title: 'Mercado de Curiosidades',  genre: 'Circo de Subastas' },
    housemate_chaos:  { title: 'Caos de Roomies',          genre: 'Villa Reality' },
    sort_sprint:      { title: 'Carrera de Orden',         genre: 'Fábrica de Orden' },
    chores_from_hell: { title: 'Tareas del Caos',          genre: 'Sitcom Infernal 50s' },
    dream_deck:       { title: 'Baraja de Sueños',         genre: 'Salón de Sueños' },
    maraton:          { title: 'Maratón',                  genre: 'Carrera Trivia · 1,800 Preg.' }
  };
  const GAME_ORDER = Object.keys(GAME_META);

  function minPlayersForGame(id) {
    return asNum(GAME_META[id] && GAME_META[id].min, 2);
  }

  function genreTag(id) {
    const langPack = GENRE_TAGS[app.lang === 'es' ? 'es' : 'en'];
    return asStr(langPack[id], GAME_META[id] ? GAME_META[id].pack : 'Party');
  }

  function gameHook(id) {
    const langPack = GAME_HOOKS[app.lang === 'es' ? 'es' : 'en'];
    return asStr(langPack[id], app.lang === 'es' ? (GAME_META[id]?.desc_es || '') : (GAME_META[id]?.desc_en || ''));
  }

  function getGameCardArtUrl(id) {
    const partyUrl = hasPartyAssets() ? asStr(window.PartyAssets.gameCard(id)) : '';
    if (partyUrl) return partyUrl;
    if (id === 'dream_deck') return assetUrl('/dream_cards/lobby_card.svg');
    if (id === 'maraton') return assetUrl('/maraton_art/lobby_card.svg');
    return '';
  }

  /* ------------------------------------------------------------------ */
  /* 2. Safe DOM Helpers (NO innerHTML anywhere)                       */
  /* ------------------------------------------------------------------ */
  function appendChildSafe(parent, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) {
      for (let i = 0; i < child.length; i++) appendChildSafe(parent, child[i]);
    } else if (child instanceof Node) {
      parent.appendChild(child);
    } else {
      parent.appendChild(document.createTextNode(String(child)));
    }
  }

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class' || k === 'className') {
          node.className = v;
        } else if (k === 'text') {
          node.textContent = String(v);
        } else if (k === 'style' && typeof v === 'object') {
          for (const [sk, sv] of Object.entries(v)) {
            if (sk.startsWith('--')) node.style.setProperty(sk, String(sv));
            else node.style[sk] = sv;
          }
        } else if (k === 'dataset' && typeof v === 'object') {
          for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
        } else if (k.startsWith('on') && typeof v === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (v === true) {
          node.setAttribute(k, '');
        } else {
          node.setAttribute(k, String(v));
        }
      }
    }
    appendChildSafe(node, children);
    return node;
  }

  function svgEl(tag, attrs, ...children) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        node.setAttribute(k, String(v));
      }
    }
    for (const c of children) {
      if (c instanceof Node) node.appendChild(c);
      else if (c !== null && c !== undefined && c !== false) node.appendChild(document.createTextNode(String(c)));
    }
    return node;
  }

  function clearEl(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function replaceChildrenSafe(node, ...children) {
    clearEl(node);
    appendChildSafe(node, children);
  }

  const asArr = (x) => (Array.isArray(x) ? x : []);
  const asStr = (x, fallback = '') => (x === null || x === undefined ? fallback : String(x));
  const asNum = (x, fallback = 0) => {
    const n = Number(x);
    return Number.isFinite(n) ? n : fallback;
  };

  /* ------------------------------------------------------------------ */
  /* 3. Pure JS QR Code Encoder (Byte mode, V1-V4, ECC L, GF(256))      */
  /* ------------------------------------------------------------------ */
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

  function buildQrSvg(url, label) {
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

  /* ------------------------------------------------------------------ */
  /* 4. Audio (PartyAssets MP3 SFX / Voices / Music + Web Audio fallback)*/
  /* ------------------------------------------------------------------ */
  const SFX_MAP = {
    join: 'player_join',
    submit: 'button_pop',
    tick: 'timer_tick',
    urgent: 'timer_urgent',
    buzzer: 'times_up_buzzer',
    reveal: 'reveal_sting',
    vote: 'vote_ding',
    cheer: 'vote_ding',
    start: 'round_start',
    fanfare: 'victory_fanfare',
    groan: 'sad_trombone'
  };

  function hasPartyAssets() {
    return Boolean(app.assetsReady && window.PartyAssets);
  }

  function stableHash(str) {
    const s = asStr(str);
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function playerAssetIndex(playerOrId, mod) {
    if (!mod || mod <= 0) return 0;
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
    const style = Object.assign(
      { backgroundColor: asStr(player && player.color, '#f04e23') },
      inlineStyle || {}
    );
    const url = getPlayerAvatarUrl(player);
    if (url) {
      cls.push('has-avatar-img');
      return el('span', { class: cls.join(' '), style, 'aria-hidden': 'true' },
        el('img', { class: 'avatar-img', src: url, alt: '', decoding: 'async' })
      );
    }
    return el('span', {
      class: cls.join(' '),
      style,
      'aria-hidden': 'true',
      text: asStr(player && player.avatar, '😀')
    });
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

  function getSlideCardForChoice(st, v, choiceIdx) {
    if (!hasPartyAssets()) return null;
    const cards = window.PartyAssets.slideCards();
    if (!cards || !cards.length) return null;
    const n = cards.length;
    const round = asNum(st && st.round, 1);
    const slideNum = asNum(v && v.slide_num, 1);
    const roomSeed = stableHash(`${asStr(app.room, 'ROOM')}|r${round}|s${slideNum}`);
    const stride = n >= 4 && (n % 13 !== 0) ? 13 : 1;
    const idx = (roomSeed + (Math.max(0, choiceIdx | 0) * stride)) % n;
    return cards[idx] || null;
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

  function buildFleaItemArt(item, sizeClass = '') {
    const emoji = asStr(item && item.emoji, '📦');
    if (!hasPartyAssets()) {
      return el('div', { class: 'market-emoji', 'aria-hidden': 'true', text: emoji });
    }
    const items = window.PartyAssets.fleaItems();
    if (!items || !items.length) {
      return el('div', { class: 'market-emoji', 'aria-hidden': 'true', text: emoji });
    }
    const key = asStr((item && (item.desc || item.name)) || emoji);
    const chosen = items[stableHash(key) % items.length];
    if (!chosen || !chosen.url) {
      return el('div', { class: 'market-emoji', 'aria-hidden': 'true', text: emoji });
    }
    const alt = app.lang === 'es' ? asStr(chosen.hint_es) : asStr(chosen.hint_en);
    return el('div', { class: `market-art-frame ${sizeClass}`.trim() },
      el('img', { class: 'market-art-img', src: chosen.url, alt, decoding: 'async' }),
      el('span', { class: 'market-art-badge', 'aria-hidden': 'true', text: emoji })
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
    return el('img', {
      class: `housemate-art-img ${sizeClass}`.trim(),
      src: hm.url,
      alt,
      decoding: 'async'
    });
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
    if (!nextUrl && gid === 'dream_deck') {
      nextUrl = assetUrl('/dream_cards/stage_bg.svg');
    }
    if (!nextUrl && gid === 'maraton') {
      nextUrl = assetUrl('/maraton_art/stage_bg.svg');
    }
    if (nextUrl) {
      if (img.getAttribute('src') !== nextUrl) {
        img.setAttribute('src', nextUrl);
      }
      img.hidden = false;
    } else {
      img.hidden = true;
    }
  }

  function musicForPhase(st) {
    const ph = asStr(st && st.phase, 'lobby');
    const gid = asStr(st && st.game_id, 'lobby');
    if (ph === 'lobby' || gid === 'lobby') return { key: 'lobby_lounge', vol: 0.24 };
    if (ph === 'scoreboard' || ph === 'gameover') return { key: 'victory_party', vol: 0.28 };
    if (ph === 'vote' || ph === 'guess' || ph === 'awards' || ph === 'bid' || ph === 'assign' || ph === 'steal') {
      return { key: 'voting_tension', vol: 0.26 };
    }
    if (ph === 'reveal' || ph === 'present' || ph === 'boomerang' || ph === 'day_summary') {
      return { key: 'comedy_showdown', vol: 0.26 };
    }
    return { key: 'thinking_groove', vol: 0.24 };
  }

  function updateTvMusic(st) {
    if (ROLE !== 'tv' || !hasPartyAssets()) return;
    const spec = musicForPhase(st);
    try {
      window.PartyAssets.playMusic(spec.key, spec.vol);
      app.lastMusicKey = spec.key;
    } catch {}
  }

  const SFX = {
    ctx: null,
    muted: (() => {
      try { return localStorage.getItem(AUDIO_MUTE_KEY) === '1'; } catch { return false; }
    })(),
    unlock() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch { this.ctx = null; }
    },
    tone(freq, dur, type = 'triangle', gainVal = 0.12, delay = 0, slideTo = null) {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    },
    play(name) {
      if (this.muted) return;
      if (ROLE === 'tv' && hasPartyAssets()) {
        const mapped = SFX_MAP[name];
        if (mapped) {
          try {
            const audio = window.PartyAssets.playSfx(mapped);
            if (audio) return;
          } catch {}
        }
      }
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      switch (name) {
        case 'join':
          this.tone(523, 0.11, 'triangle', 0.14, 0);
          this.tone(659, 0.14, 'triangle', 0.14, 0.07);
          this.tone(784, 0.18, 'triangle', 0.12, 0.14);
          break;
        case 'start':
          this.tone(440, 0.1, 'triangle', 0.14, 0);
          this.tone(554, 0.12, 'triangle', 0.14, 0.08);
          this.tone(659, 0.2, 'triangle', 0.15, 0.16);
          break;
        case 'submit':
          this.tone(440, 0.09, 'sine', 0.12, 0, 620);
          break;
        case 'tick':
          this.tone(880, 0.06, 'square', 0.055, 0);
          break;
        case 'urgent':
          this.tone(1046, 0.055, 'square', 0.075, 0);
          this.tone(1175, 0.07, 'square', 0.075, 0.07);
          break;
        case 'steal_alarm':
          this.tone(660, 0.11, 'sawtooth', 0.11, 0, 990);
          this.tone(880, 0.13, 'sawtooth', 0.12, 0.12, 1320);
          this.tone(660, 0.11, 'sawtooth', 0.11, 0.26, 990);
          break;
        case 'chime_hit':
          this.tone(587, 0.12, 'triangle', 0.15, 0);
          this.tone(784, 0.14, 'triangle', 0.15, 0.09);
          this.tone(1046, 0.26, 'sine', 0.16, 0.18);
          break;
        case 'buzzer':
          this.tone(155, 0.28, 'sawtooth', 0.11, 0, 120);
          this.tone(142, 0.3, 'sawtooth', 0.08, 0.02, 108);
          break;
        case 'reveal':
          this.tone(392, 0.12, 'triangle', 0.14, 0);
          this.tone(523, 0.14, 'triangle', 0.14, 0.09);
          this.tone(659, 0.26, 'triangle', 0.16, 0.18);
          break;
        case 'fanfare':
          this.tone(523, 0.15, 'triangle', 0.16, 0);
          this.tone(659, 0.15, 'triangle', 0.16, 0.11);
          this.tone(784, 0.15, 'triangle', 0.16, 0.22);
          this.tone(1046, 0.48, 'triangle', 0.18, 0.34);
          break;
        case 'vote':
        case 'cheer':
          this.tone(587, 0.1, 'sine', 0.1, 0, 880);
          this.tone(784, 0.14, 'triangle', 0.1, 0.06, 1175);
          break;
        case 'groan':
          this.tone(240, 0.22, 'sawtooth', 0.08, 0, 115);
          break;
        default:
          break;
      }
    }
  };

  const VOICE = {
    enabled: false,
    lastSpoken: '',
    lastClipKey: '',
    playClip(voiceKey, dedupToken, fallbackText = '', lang = app.lang) {
      if (ROLE !== 'tv' || !this.enabled || SFX.muted) return false;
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
      if (!this.enabled || SFX.muted || !text || !('speechSynthesis' in window)) return;
      const clean = String(text).trim();
      if (!clean || clean === this.lastSpoken) return;
      this.lastSpoken = clean;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(clean);
        u.lang = lang === 'es' ? 'es-MX' : 'en-US';
        u.rate = 1.03;
        u.pitch = 1.05;
        window.speechSynthesis.speak(u);
      } catch {
        // Gracefully ignore speech synthesis errors offline
      }
    },
    stop() {
      this.lastSpoken = '';
      this.lastClipKey = '';
      if (ROLE === 'tv' && hasPartyAssets()) {
        try {
          window.PartyAssets.setMuted(true);
          if (!SFX.muted) window.PartyAssets.setMuted(false);
        } catch {}
      }
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch {}
      }
    }
  };

  if (ROLE === 'tv') {
    const unlockTvAudio = () => {
      SFX.unlock();
      if (hasPartyAssets() && !SFX.muted) {
        updateTvMusic(app.state);
      }
    };
    document.addEventListener('pointerdown', unlockTvAudio, { once: false, passive: true });
    document.addEventListener('keydown', unlockTvAudio, { once: false, passive: true });
  }

  /* ------------------------------------------------------------------ */
  /* 5. Compact Touch Drawing Canvas (<= 7750 B JSON polyline)          */
  /* ------------------------------------------------------------------ */
  function parseDrawingJson(jsonStr) {
    if (!jsonStr || typeof jsonStr !== 'string') return null;
    try {
      const obj = JSON.parse(jsonStr);
      if (!obj || !Array.isArray(obj.s)) return null;
      const w = Number(obj.w) > 0 ? Number(obj.w) : DRAW_LOGICAL_SIZE;
      const h = Number(obj.h) > 0 ? Number(obj.h) : DRAW_LOGICAL_SIZE;
      return { w, h, s: obj.s };
    } catch {
      return null;
    }
  }

  function paintDrawing(canvas, parsed) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    if (!parsed || !parsed.s.length) return;
    const sx = w / parsed.w;
    const sy = h / parsed.h;
    const sw = (sx + sy) * 0.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const stroke of parsed.s) {
      if (!Array.isArray(stroke) || stroke.length < 4) continue;
      const color = INK_COLORS[Math.max(0, Math.min(INK_COLORS.length - 1, stroke[0] | 0))];
      const lw = STROKE_WIDTHS[Math.max(0, Math.min(STROKE_WIDTHS.length - 1, stroke[1] | 0))] * sw;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = lw;
      if (stroke.length === 4) {
        ctx.beginPath();
        ctx.arc(stroke[2] * sx, stroke[3] * sy, lw * 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(stroke[2] * sx, stroke[3] * sy);
        for (let i = 4; i + 1 < stroke.length; i += 2) {
          ctx.lineTo(stroke[i] * sx, stroke[i + 1] * sy);
        }
        ctx.stroke();
      }
    }
  }

  function renderDrawingCanvas(drawingJson, label) {
    const parsed = parseDrawingJson(drawingJson);
    const frame = el('div', { class: 'draw-view-frame' });
    if (!parsed || !parsed.s.length) {
      frame.appendChild(el('div', { class: 'draw-view-empty', text: t('blankSketch') }));
      return frame;
    }
    const c = el('canvas', {
      class: 'draw-view',
      width: 640,
      height: 640,
      role: 'img',
      'aria-label': label || 'Player drawing'
    });
    paintDrawing(c, parsed);
    frame.appendChild(c);
    return frame;
  }

  function createDrawingWidget(draftKey) {
    const existing = app.drawingDrafts[draftKey];
    const strokes = existing ? existing.strokes : [];
    let colorIdx = existing ? existing.colorIdx : 0;
    let widthIdx = existing ? existing.widthIdx : 1;
    let activeStroke = null;
    let lastX = 0;
    let lastY = 0;
    let inkFull = false;

    const encoder = new TextEncoder();
    const serialize = () => JSON.stringify({ w: DRAW_LOGICAL_SIZE, h: DRAW_LOGICAL_SIZE, s: strokes });
    const byteLen = (str) => encoder.encode(str).length;

    const canvas = el('canvas', {
      class: 'draw-canvas',
      width: 640,
      height: 640,
      'aria-label': t('ddDrawTitle')
    });
    const budgetText = el('span', { class: 'small-note', text: '' });

    const saveDraft = () => {
      app.drawingDrafts[draftKey] = { strokes, colorIdx, widthIdx };
    };

    const refresh = () => {
      paintDrawing(canvas, { w: DRAW_LOGICAL_SIZE, h: DRAW_LOGICAL_SIZE, s: strokes });
      const json = serialize();
      const bytes = byteLen(json);
      let withinBendLimit = true;
      try { withinBendLimit = Boolean(BendUI.drawing_within_limit(json)); } catch {}
      inkFull = bytes >= MAX_DRAWING_BYTES || !withinBendLimit;
      budgetText.textContent = inkFull
        ? t('inkFull')
        : `${(bytes / 1024).toFixed(1)} / 7.6 KB`;
      budgetText.className = inkFull ? 'field-error' : 'small-note';
      saveDraft();
    };

    const getLogicalPt = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const x = Math.round(Math.max(0, Math.min(DRAW_LOGICAL_SIZE, ((ev.clientX - rect.left) / rect.width) * DRAW_LOGICAL_SIZE)));
      const y = Math.round(Math.max(0, Math.min(DRAW_LOGICAL_SIZE, ((ev.clientY - rect.top) / rect.height) * DRAW_LOGICAL_SIZE)));
      return [x, y];
    };

    canvas.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      ev.preventDefault();
      const curJson = serialize();
      let withinBend = true;
      try { withinBend = Boolean(BendUI.drawing_within_limit(curJson)); } catch {}
      if (byteLen(curJson) >= MAX_DRAWING_BYTES - 16 || !withinBend) {
        inkFull = true;
        refresh();
        return;
      }
      try { canvas.setPointerCapture(ev.pointerId); } catch {}
      const [x, y] = getLogicalPt(ev);
      activeStroke = [colorIdx, widthIdx, x, y];
      strokes.push(activeStroke);
      lastX = x;
      lastY = y;
      refresh();
    });

    canvas.addEventListener('pointermove', (ev) => {
      if (!activeStroke) return;
      ev.preventDefault();
      const [x, y] = getLogicalPt(ev);
      const dx = x - lastX;
      const dy = y - lastY;
      if (dx * dx + dy * dy < 16) return; // >= 4px distance thinning
      // Fast check before committing point
      const curJson = serialize();
      let withinBend = true;
      try { withinBend = Boolean(BendUI.drawing_within_limit(curJson)); } catch {}
      if (byteLen(curJson) + 9 >= MAX_DRAWING_BYTES || !withinBend) {
        activeStroke = null;
        inkFull = true;
        refresh();
        return;
      }
      activeStroke.push(x, y);
      lastX = x;
      lastY = y;
      paintDrawing(canvas, { w: DRAW_LOGICAL_SIZE, h: DRAW_LOGICAL_SIZE, s: strokes });
    });

    const endStroke = () => {
      if (!activeStroke) return;
      activeStroke = null;
      refresh();
    };
    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', endStroke);

    const swatchBtns = INK_COLORS.map((hex, i) => {
      const b = el('button', {
        type: 'button',
        class: 'swatch-btn',
        'aria-label': t('colorLabel', { i: i + 1 }),
        'aria-pressed': i === colorIdx ? 'true' : 'false',
        style: { backgroundColor: hex },
        onClick: () => {
          colorIdx = i;
          swatchBtns.forEach((sb, bi) => sb.setAttribute('aria-pressed', bi === colorIdx ? 'true' : 'false'));
          saveDraft();
        }
      });
      return b;
    });

    const widthBtns = STROKE_WIDTHS.map((w, i) => {
      const dotSize = Math.max(8, w * 1.5);
      const b = el('button', {
        type: 'button',
        class: 'width-btn',
        'aria-label': t('widthLabel', { i: i + 1 }),
        'aria-pressed': i === widthIdx ? 'true' : 'false',
        onClick: () => {
          widthIdx = i;
          widthBtns.forEach((wb, bi) => wb.setAttribute('aria-pressed', bi === widthIdx ? 'true' : 'false'));
          saveDraft();
        }
      }, el('span', { class: 'width-dot', style: { inlineSize: `${dotSize}px`, blockSize: `${dotSize}px` } }));
      return b;
    });

    const undoBtn = el('button', {
      type: 'button',
      class: 'btn btn-secondary btn-chip',
      text: `↶ ${t('undo')}`,
      onClick: () => {
        if (strokes.length) { strokes.pop(); refresh(); }
      }
    });

    const clearBtn = el('button', {
      type: 'button',
      class: 'btn btn-ghost btn-chip',
      text: `🗑 ${t('clear')}`,
      onClick: () => {
        strokes.length = 0;
        refresh();
      }
    });

    const widget = el('div', { class: 'draw-widget' },
      el('div', { class: 'draw-canvas-wrap' }, canvas),
      el('div', { class: 'draw-toolbar' },
        el('div', { class: 'swatch-row' }, swatchBtns),
        el('div', { class: 'width-row' }, widthBtns, undoBtn, clearBtn),
        el('div', { style: { textAlign: 'center' } }, budgetText)
      )
    );

    refresh();
    return {
      el: widget,
      getJson: () => serialize(),
      clear: () => { strokes.length = 0; refresh(); }
    };
  }

  /* ------------------------------------------------------------------ */
  /* 6. Slide Sabotage Geometric SVG Motif Generator                    */
  /* ------------------------------------------------------------------ */
  function buildMotifSvg(motif) {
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

  /* ------------------------------------------------------------------ */
  /* 7. Application State & Polling Engine                              */
  /* ------------------------------------------------------------------ */
  const app = {
    lang: 'en',
    room: '',
    session: null, // { room, player_id, token, name }
    state: null,   // Last full server state
    version: 0,
    lastScreenKey: '',
    lastPhaseEventKey: '',
    lastStingerKey: '',
    lastSceneryKey: '',
    lastCastKey: '',
    stingerTimer: null,
    lastCounts: { players: 0, submitted: 0, cheers: 0, groans: 0, selfish: 0 },
    lastTickSec: -1,
    lastUrgentSec: -1,
    wasTimerUrgent: false,
    prevTimerSecs: -1,
    lastTimerPhaseToken: '',
    firedTimerAlerts: Object.create(null),
    assetsReady: false,
    lastMusicKey: '',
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
    serverBase: ''
  };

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

  function dreamLocalFallbackPath(path) {
    const raw = asStr(path).trim();
    if (!raw || /^(https?:|data:|blob:|tauri:|file:)/i.test(raw)) return '';
    return `.${raw.startsWith('/') ? raw : `/${raw}`}`;
  }

  function buildDreamCardImg(rawPath, alt = '', cls = 'dream-card-img') {
    const src = assetUrl(rawPath);
    const localSrc = dreamLocalFallbackPath(rawPath);
    const img = el('img', {
      class: cls,
      src,
      alt,
      decoding: 'sync',
      draggable: 'false'
    });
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
    // Light-dismiss fallback for browsers lacking HTMLDialogElement.prototype.closedBy (e.g. Safari)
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

  function buildDreamMoonSvg(cls = 'dream-pill-icon') {
    return svgEl('svg', { viewBox: '0 0 24 24', class: cls, fill: 'currentColor', 'aria-hidden': 'true' },
      svgEl('path', { d: 'M14.5 2.5a9.5 9.5 0 1 0 7 15.9A8 8 0 0 1 14.5 2.5z' }));
  }

  function buildDreamSparkSvg(cls = 'dream-pill-icon') {
    return svgEl('svg', { viewBox: '0 0 24 24', class: cls, fill: 'currentColor', 'aria-hidden': 'true' },
      svgEl('path', { d: 'M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2z' }));
  }

  function buildDreamCrownMiniSvg(cls = 'dream-pill-icon') {
    return svgEl('svg', { viewBox: '0 0 24 24', class: cls, fill: 'currentColor', 'aria-hidden': 'true' },
      svgEl('path', { d: 'M3 18l1.6-10 4.6 4 2.8-5.5 2.8 5.5 4.6-4L21 18H3zm1 2h16v2H4v-2z' }));
  }

  function openDreamLightbox({ image, num, whisper, ownerLabel, isStoryteller, isPhantom, voteSummary }) {
    const dlg = ensureDreamLightbox();
    dlg.setAttribute('aria-label', num ? t('drmCardNum', { n: num }) : t('drmZoomCard'));
    const badges = [];
    if (num) badges.push(el('span', { class: 'pill pill-amber', text: `#${num}` }));
    if (isStoryteller) badges.push(el('span', { class: 'pill pill-amber' }, buildDreamCrownMiniSvg(), ` ${t('drmStoryteller')}`));
    if (isPhantom) badges.push(el('span', { class: 'pill pill-ghost', text: `👻 ${t('drmPhantom')}` }));
    if (ownerLabel && !isPhantom) badges.push(el('span', { class: 'pill pill-teal', text: ownerLabel }));
    if (voteSummary) badges.push(el('span', { class: 'pill pill-ghost', text: voteSummary }));

    const closeBtn = el('button', {
      type: 'submit',
      class: 'btn btn-secondary btn-chip dream-lightbox-close',
      autofocus: true,
      text: `✕ ${t('drmCloseZoom')}`
    });
    const header = el('form', { method: 'dialog', class: 'dream-lightbox-head' },
      el('div', { class: 'badge-row' }, badges),
      closeBtn
    );
    const frameCls = ['dream-lightbox-frame'];
    if (isStoryteller) frameCls.push('is-storyteller-win');
    if (isPhantom) frameCls.push('is-phantom');
    const body = el('div', { class: frameCls.join(' ') },
      buildDreamCardImg(image, whisper || (num ? t('drmCardNum', { n: num }) : ''), 'dream-lightbox-img')
    );
    const footer = whisper
      ? el('p', { class: 'dream-lightbox-whisper', text: `“${whisper}”` })
      : null;

    replaceChildrenSafe(dlg, header, body, footer);
    if (typeof dlg.showModal === 'function') {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute('open', '');
    }
  }

  function buildZoomIconSvg() {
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

  function buildDreamZoomBtn(cardInfo) {
    return el('button', {
      type: 'button',
      class: 'dream-zoom-btn',
      'aria-label': t('drmZoomCard'),
      title: t('drmZoomCard'),
      onClick: (e) => {
        e.preventDefault();
        e.stopPropagation();
        openDreamLightbox(cardInfo);
      }
    }, buildZoomIconSvg());
  }

  function buildDreamCrownSvg() {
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

  function applyBendLayout() {
    try {
      const raw = BendUI.layout_css_vars(ROLE === 'tv', window.innerWidth, window.innerHeight);
      const vars = JSON.parse(raw);
      const root = document.documentElement.style;
      for (const [k, v] of Object.entries(vars)) {
        root.setProperty(k, String(v));
      }
    } catch {}
    if (tvStage3D) {
      try { tvStage3D.resize(window.innerWidth, window.innerHeight); } catch {}
    }
  }

  async function bootStage3D() {
    if (ROLE !== 'tv') return;
    const canvas = document.getElementById('tv-3d-stage');
    if (!canvas) return;
    try {
      const mod = await import('./stage3d.js');
      if (mod && typeof mod.initStage3D === 'function') {
        tvStage3D = mod.initStage3D(canvas);
        tvStage3D.resize(window.innerWidth, window.innerHeight);
        if (app.rawStateJson) {
          tvStage3D.update(BendUI.scene3d_state(app.rawStateJson, window.innerWidth, window.innerHeight));
        }
      }
    } catch {
      tvStage3D = null;
    }
  }

  function t(key, vars) {
    const dict = I18N[app.lang] || I18N.en;
    let str = dict[key] || I18N.en[key] || key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll(`{${k}}`, String(v));
      }
    }
    return str;
  }

  function gameTitle(id) {
    const meta = GAME_META[id];
    if (!meta) return id;
    return app.lang === 'es' ? meta.title_es : meta.title_en;
  }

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
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (obj && obj.room && obj.player_id && obj.token) return obj;
    } catch {}
    return null;
  }

  function saveTvRoom(code) {
    try {
      if (code) sessionStorage.setItem(TV_ROOM_KEY, JSON.stringify({ room: code }));
      else sessionStorage.removeItem(TV_ROOM_KEY);
    } catch {}
  }

  function loadTvRoom() {
    try {
      const raw = sessionStorage.getItem(TV_ROOM_KEY);
      if (!raw) return '';
      const obj = JSON.parse(raw);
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

  function bindImeEnter(inputEl, onSubmit) {
    inputEl.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && (inputEl.tagName !== 'TEXTAREA' || !event.shiftKey)) {
        event.preventDefault();
        if (event.isComposing || event.keyCode === 229) return;
        onSubmit();
      }
    });
  }

  async function postJson(url, body) {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    let data = {};
    try { data = await resp.json(); } catch {}
    return { status: resp.status, ok: resp.ok && data.ok !== false, data };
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
    if (opts.btn) opts.btn.disabled = true;
    try {
      const res = await postJson(apiUrl('/api/action'), body);
      if (!res.ok) {
        const msg = res.data.message || res.data.error || 'Action failed';
        if (opts.onError) opts.onError(res.data, msg);
        else showToast(msg, 'error');
        if (res.data.error === 'TRUTH_REJECTED') {
          if (opts.shakeTarget) {
            opts.shakeTarget.classList.remove('is-shaking');
            void opts.shakeTarget.offsetWidth;
            opts.shakeTarget.classList.add('is-shaking');
          }
        }
        return res;
      }
      if (opts.successToast) showToast(opts.successToast, 'ok');
      if (ROLE === 'player' && opts.onSuccess) opts.onSuccess(res.data);
      // Immediately poll for updated state without stalling
      schedulePoll(40);
      return res;
    } catch {
      showToast(t('connectionLost'), 'error');
      return null;
    } finally {
      if (opts.btn && !opts.keepDisabled) opts.btn.disabled = false;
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

  function schedulePoll(ms = POLL_MS) {
    if (app.pollInFlight && ms < POLL_MS) {
      app.pollUrgent = true;
      return;
    }
    clearTimeout(app.pollTimer);
    app.pollTimer = setTimeout(pollOnce, ms);
  }

  async function pollOnce() {
    if (!app.room) return;
    if (ROLE === 'player' && !app.session) return;
    if (app.pollInFlight) {
      app.pollUrgent = true;
      return;
    }
    app.pollInFlight = true;
    app.pollUrgent = false;
    const pid = ROLE === 'tv' ? '' : app.session.player_id;
    const roleParam = ROLE === 'tv' ? 'tv' : 'player';
    const qs = new URLSearchParams({
      room: app.room,
      role: roleParam,
      ver: String(app.version || 0)
    });
    if (pid) qs.set('player', pid);

    let nextDelay = POLL_MS;
    let shouldReschedule = true;
    try {
      const resp = await fetch(apiUrl(`/api/state?${qs.toString()}`), { cache: 'no-store' });
      if (resp.status === 404) {
        shouldReschedule = false;
        if (ROLE === 'tv') {
          saveTvRoom('');
          app.room = '';
          app.state = null;
          createTvRoom();
          return;
        }
        saveSession(null);
        app.room = '';
        app.state = null;
        app.version = 0;
        app.lastScreenKey = '';
        app.joinError = t('roomExpired');
        renderPhoneJoin();
        return;
      }
      if (!resp.ok) {
        nextDelay = 900;
        return;
      }
      const rawText = await resp.text();
      let data = null;
      try { data = JSON.parse(rawText); } catch {
        nextDelay = 800;
        return;
      }
      if (!data || data.ok === false) {
        nextDelay = 800;
        return;
      }
      if (data.unchanged) {
        // ONLY update countdown progress bar & timer seconds in place!
        if (app.state) {
          app.state.timer_ms = asNum(data.timer_ms, app.state.timer_ms);
          app.state.timer_total_ms = asNum(data.timer_total_ms, app.state.timer_total_ms);
          updateTimerInPlace(app.state);
        }
        return;
      }
      app.version = asNum(data.version, app.version);
      app.lang = data.lang === 'es' ? 'es' : 'en';
      document.documentElement.lang = app.lang === 'es' ? 'es-MX' : 'en';
      const prevState = app.state;
      app.rawStateJson = rawText;
      app.state = data;
      updateTimerInPlace(data);
      if (ROLE === 'tv') {
        if (tvStage3D) {
          try {
            tvStage3D.update(BendUI.scene3d_state(rawText, window.innerWidth, window.innerHeight));
          } catch {}
        }
        handleTvSfxAndVoice(prevState, data);
        renderTV(data);
      } else {
        renderPhone(data);
      }
    } catch {
      // Quiet retry on transient LAN blip
    } finally {
      app.pollInFlight = false;
      if (shouldReschedule) {
        const urgent = Boolean(app.pollUrgent);
        app.pollUrgent = false;
        schedulePoll(urgent ? 30 : nextDelay);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* 8. Timer, SFX & Voice Transition Logic                             */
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
        if (ph === 'reveal') {
          if (v.is_sweep) return 'unanimous_win';
          if (isQuipClashTie(v)) return 'tie_vote';
          return 'reveal_time';
        }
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
          if (app.maratonRulesToken !== rTok) {
            app.maratonRulesToken = rTok;
            return 'maraton_rules';
          }
          return '';
        }
        if (ph === 'steal') return 'maraton_steal';
        if (ph === 'reveal') {
          return asStr(v.outcome) === 'ignorancia' ? 'maraton_ignorancia' : 'reveal_time';
        }
        break;
      default:
        break;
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

    if (ROLE === 'tv') {
      const fill = document.getElementById('tv-timer-fill');
      const txt = document.getElementById('tv-timer-text');
      const timerWrap = txt ? txt.closest('.topbar-timer') : document.querySelector('#tv-topbar .topbar-timer');
      if (timerWrap) {
        timerWrap.style.setProperty('--timer-pct', `${pct.toFixed(1)}%`);
        timerWrap.classList.toggle('is-urgent', isUrgent);
      }
      if (fill) {
        fill.style.inlineSize = `${pct}%`;
        fill.classList.toggle('is-urgent', isUrgent);
      }
      if (txt) {
        txt.textContent = total > 0 ? `${secs}s` : '—';
        applyTimerUrgentClass(txt, isUrgent, secs);
      }

      const v = st.view || {};
      const timerToken = `${asStr(st.game_id)}|${asStr(st.phase)}|${asNum(st.round)}|${asStr(v.turn)}|${asStr(v.cursor)}|${asStr(v.slide_num)}`;
      if (timerToken !== app.lastTimerPhaseToken) {
        app.lastTimerPhaseToken = timerToken;
        app.firedTimerAlerts = Object.create(null);
        app.lastTickSec = -1;
        app.prevTimerSecs = secs;
      }

      if (st.phase !== 'lobby' && st.phase !== 'gameover' && total > 0) {
        if (secs > 0 && secs <= 5 && secs !== app.lastTickSec) {
          app.lastTickSec = secs;
          SFX.play(secs <= 3 ? 'urgent' : 'tick');
        } else if (secs > 5) {
          app.lastTickSec = -1;
        }

        if (isTimedInteractivePhase(asStr(st.phase))) {
          if (total >= 40000 && secs <= 30 && secs >= 27 && !app.firedTimerAlerts.t30) {
            app.firedTimerAlerts.t30 = true;
            VOICE.playClip('timer_30s', `${timerToken}|timer_30s`, '', app.lang);
          } else if (total >= 18000 && secs <= 10 && secs >= 7 && !app.firedTimerAlerts.t10) {
            app.firedTimerAlerts.t10 = true;
            VOICE.playClip('timer_10s', `${timerToken}|timer_10s`, '', app.lang);
          } else if (ms === 0 && app.prevTimerSecs > 0 && !app.firedTimerAlerts.t0) {
            app.firedTimerAlerts.t0 = true;
            SFX.play('buzzer');
            VOICE.playClip('times_up', `${timerToken}|times_up`, '', app.lang);
          }
        }
      } else {
        app.lastTickSec = -1;
      }
      app.prevTimerSecs = secs;
    } else {
      const wrap = document.getElementById('phone-timer-wrap');
      const fill = document.getElementById('phone-timer-fill');
      const txt = document.getElementById('phone-timer-text');
      if (wrap) wrap.hidden = !(total > 0 && st.phase !== 'lobby' && st.phase !== 'gameover');
      if (fill) {
        fill.style.inlineSize = `${pct}%`;
        fill.classList.toggle('is-urgent', isUrgent);
      }
      if (txt) {
        txt.textContent = total > 0 ? `${secs}s` : '—';
        applyTimerUrgentClass(txt, isUrgent, secs);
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

    updateTvMusic(st);

    let bendCue = '';
    let playedStartSfx = false;
    let playedVoteSfx = false;
    if (prev) {
      const prevPh = asStr(prev.phase);
      const phaseChanged = prevPh !== ph || asStr(prev.game_id) !== gid;
      try {
        bendCue = asStr(BendUI.sfx_cue(prevPh, ph, app.lastCounts.players, playersCount));
      } catch {}

      if (phaseChanged && (prevPh === 'lobby' || asStr(prev.game_id) === 'lobby') && ph !== 'lobby' && gid !== 'lobby') {
        SFX.play('start');
        playedStartSfx = true;
      } else if (gid === 'maraton' && phaseChanged && ph === 'steal') {
        SFX.play('steal_alarm');
        playedVoteSfx = true;
      } else if (phaseChanged && (ph === 'vote' || ph === 'guess' || ph === 'awards')) {
        SFX.play('vote');
        playedVoteSfx = true;
      } else if (bendCue && !(gid === 'maraton' && ph === 'reveal')) {
        SFX.play(bendCue);
      } else if (submittedCount > app.lastCounts.submitted && ph !== 'lobby') {
        SFX.play((ph === 'vote' || ph === 'guess' || ph === 'awards') ? 'vote' : 'submit');
      }

      if (playersCount > app.lastCounts.players) {
        if (bendCue !== 'join' && !playedStartSfx && !playedVoteSfx) SFX.play('join');
        if (ph === 'lobby' || gid === 'lobby') {
          const joinIdx = ((playersCount - 1) % 3) + 1;
          VOICE.playClip(`player_joined_${joinIdx}`, `join|${app.room}|${playersCount}|${app.lang}`, '', app.lang);
        }
      }
      if (asNum(v.cheers) > app.lastCounts.cheers) SFX.play('cheer');
      if (asNum(v.groans) > app.lastCounts.groans) SFX.play('groan');
      if (asNum(v.selfish_count) > app.lastCounts.selfish && bendCue !== 'buzzer') SFX.play('buzzer');
    }

    const phaseKey = `${gid}|${ph}|${st.round}|${v.turn ?? ''}|${v.cursor ?? ''}|${v.slide_num ?? ''}|${asStr(v.outcome)}`;
    if (phaseKey !== app.lastPhaseEventKey) {
      app.lastPhaseEventKey = phaseKey;
      let speech = '';
      if (app.rawStateJson) {
        try { speech = asStr(BendUI.host_speech(app.rawStateJson)); } catch {}
      }
      const voiceKey = resolveVoiceKey(prev, st, true);
      const dedupToken = `${app.room}|${phaseKey}|${voiceKey}|${app.lang}`;

      if (ph === 'gameover') {
        app.lastVoiceGameIntro = '';
        app.maratonRulesToken = '';
        if (gid === 'maraton' && v.ignorancia_won) {
          SFX.play('buzzer');
          VOICE.playClip('maraton_ignorancia', dedupToken, t('maratonIgnoranciaWins'), app.lang);
        } else {
          if (bendCue !== 'fanfare') SFX.play('fanfare');
          const winner = asStr(v.winner_name);
          const fallback = speech || (winner ? t('winnerBanner', { name: winner }) : t('gameOverTitle'));
          VOICE.playClip(voiceKey || 'winner_fanfare', dedupToken, fallback, app.lang);
        }
      } else if (gid === 'maraton' && ph === 'reveal') {
        const out = asStr(v.outcome);
        if (out === 'ignorancia') {
          SFX.play('buzzer');
          VOICE.playClip('maraton_ignorancia', dedupToken, t('maratonOutIgnorancia'), app.lang);
        } else if (out === 'solo_hit' || out === 'choice_hit' || out === 'stolen') {
          SFX.play('chime_hit');
          VOICE.playClip(voiceKey || 'reveal_time', dedupToken, speech, app.lang);
        } else {
          SFX.play('reveal');
          VOICE.playClip(voiceKey || 'reveal_time', dedupToken, speech, app.lang);
        }
      } else if (ph === 'reveal' || ph === 'boomerang' || ph === 'day_summary') {
        if (bendCue !== 'reveal') SFX.play('reveal');
        const fallback = speech || asStr(v.prompt || v.title || v.secret_word || '');
        VOICE.playClip(voiceKey || 'reveal_time', dedupToken, fallback, app.lang);
      } else if (voiceKey) {
        const fallback = speech || asStr(v.prompt || v.title || '');
        VOICE.playClip(voiceKey, dedupToken, fallback, app.lang);
      } else if (speech) {
        VOICE.playClip('', dedupToken, speech, app.lang);
      } else if (ph === 'vote' || ph === 'guess') {
        VOICE.playClip('vote_now', dedupToken, asStr(v.prompt || v.title || t('watchTv')), app.lang);
      } else if (ph === 'write' && v.prompt) {
        VOICE.playClip('', dedupToken, asStr(v.prompt), app.lang);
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
  /* 9. Screen Key Computation (BendUI Anti-Reset Guarantee)            */
  /* ------------------------------------------------------------------ */
  function computeScreenKey(st) {
    const v = st.view || {};
    const me = getMe(st);
    const gid = asStr(st.game_id);
    const ph = asStr(st.phase);
    const myPid = app.session ? app.session.player_id : '';

    if (ph === 'lobby' || gid === 'lobby') {
      if (ROLE === 'tv') return `${app.lang}|tv|lobby`;
      return `${app.lang}|player|lobby|${me ? (me.is_vip ? 'vip' : 'mem') : 'unjoined'}`;
    }

    let baseKey = '';
    if (ROLE === 'player' && app.rawStateJson) {
      try {
        baseKey = asStr(BendUI.screen_key(app.rawStateJson, myPid));
      } catch {}
    }
    const parts = baseKey ? [baseKey, ROLE] : [app.lang, ROLE, gid, ph, st.round ?? 0];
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
      if (gid === 'quip_clash' && ph === 'write') {
        const slots = asArr(v.prompts).map((p) => p.slot).join(',');
        parts.push(`slots:${slots}`);
      }
      if (gid === 'sort_sprint' && ph === 'place') {
        parts.push(`cur:${asStr(v.current_item)}:${asArr(v.placed).length}`);
      }
      if (gid === 'dream_deck') {
        parts.push(`ist:${v.is_storyteller ? 1 : 0}`);
        if (ph === 'decoy') parts.push(`hs:${v.has_submitted ? 1 : 0}`, `ids:${v.is_decoy_submitter === false ? 0 : 1}`);
        if (ph === 'vote') parts.push(`hv:${v.has_voted ? 1 : 0}`, `tc:${asArr(v.table_cards).length}`);
        if (ph === 'clue') parts.push(`hn:${asArr(v.hand).length}`);
      }
      if (gid === 'maraton') {
        const myTried = myPid && asArr(v.thieves_tried).map(String).includes(String(myPid)) ? 1 : 0;
        parts.push(
          `tn:${v.turn ?? 0}`,
          `act:${v.is_active ? 1 : 0}`,
          `os:${v.options_shown ? 1 : 0}`,
          `el:${v.elim_idx ?? -1}`,
          `cs:${v.can_steal ? 1 : 0}`,
          `out:${asStr(v.outcome)}`,
          `ttm:${myTried}`
        );
      }
      // NOTE: Deliberately EXCLUDE live feeds from screen key:
      // clue_babble (clues, guesses), slide_sabotage (cheers, groans, current_slide),
      // chores_from_hell (family_score, selfish_count, selfish_alert, partner_clue, recent_feed),
      // dream_deck (submitted_count, votes_count, needed_count),
      // maraton (goal during turn 0 pick_cat, thieves_tried count on TV steal).
    } else {
      if (v.cursor !== undefined) parts.push(`c:${v.cursor}`);
      if (v.stage !== undefined) parts.push(`st:${v.stage}`);
      if (v.slide_num !== undefined) parts.push(`sl:${v.slide_num}`);
      if (gid === 'sort_sprint' && ph === 'place') {
        parts.push(`cur:${asStr(v.current_item)}:${asArr(v.placed).length}`);
      }
      if (gid === 'dream_deck' && ph === 'vote') {
        parts.push(`tc:${asArr(v.table_cards).length}`);
      }
      if (gid === 'maraton') {
        parts.push(
          `tn:${v.turn ?? 0}`,
          `os:${v.options_shown ? 1 : 0}`,
          `el:${v.elim_idx ?? -1}`,
          `out:${asStr(v.outcome)}`,
          `g:${v.goal ?? 42}`
        );
      }
    }
    return parts.join('|');
  }

  /* ------------------------------------------------------------------ */
  /* 10. Shared UI Components & Bespoke Bilingual Vector Lockups        */
  /* ------------------------------------------------------------------ */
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
    if (!isTv || list.length <= 8) {
      return { visible: list, overflow: 0, isCrowd: false };
    }
    if (list.length <= maxTv) {
      return { visible: list, overflow: 0, isCrowd: true };
    }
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

  function buildHubPlayerDock(players, newIds = null) {
    const list = asArr(players);
    const density = playerDensity(list.length);
    if (!list.length) {
      return el('div', { id: 'live-players-grid', class: 'hub-player-list', dataset: { density: 'empty' } },
        el('p', { class: 'hub-player-empty hub-empty-msg', text: t('hubEmptyMsg') })
      );
    }
    const isCompact = density === 'medium';
    const isCrowd = density === 'crowd';
    return el('div', { id: 'live-players-grid', class: 'hub-player-list', dataset: { density } },
      list.map((p) => {
        const pid = asStr(p.id || p.name);
        const cls = ['hub-player-chip'];
        if (p.is_vip) cls.push('is-vip');
        if (isCompact) cls.push('is-compact');
        if (isCrowd) cls.push('is-crowd');
        if (!newIds || newIds.has(pid)) cls.push('as-chip-in');
        const label = isCrowd ? shortName(p.name, 8) : asStr(p.name, '?');
        return el('div', { class: cls.join(' '), dataset: { playerId: pid }, title: asStr(p.name) },
          buildAvatarDot(p, 'hub-chip-avatar'),
          el('span', { class: 'hub-chip-name', text: label }),
          p.is_vip ? el('span', { class: 'hub-vip-crown', 'aria-label': t('vipBadge'), text: '👑' }) : null
        );
      })
    );
  }

  function buildPlayerChips(players, showSubmitted = false, showScore = false, isLobby = false, newIds = null) {
    const list = asArr(players);
    const density = playerDensity(list.length);
    const isCrowd = density === 'crowd';
    return el('div', { class: `players-grid ${density !== 'few' ? `is-${density}` : ''}`.trim(), id: 'live-players-grid', dataset: { density } },
      list.map((p) => {
        const cls = ['player-chip'];
        if (showSubmitted && p.submitted) cls.push('is-done');
        if (p.is_vip) cls.push('is-vip');
        if (isCrowd) cls.push('is-crowd');
        if (isLobby && (!newIds || newIds.has(asStr(p.id || p.name)))) cls.push('as-chip-in');
        return el('div', { class: cls.join(' '), dataset: { playerId: asStr(p.id || p.name) } },
          buildAvatarDot(p, '', { inlineSize: isCrowd ? '1.45rem' : '1.9rem', blockSize: isCrowd ? '1.45rem' : '1.9rem', fontSize: isCrowd ? '0.82rem' : '1rem' }),
          el('span', { text: isCrowd ? shortName(p.name, 8) : asStr(p.name, '?') }),
          p.is_vip && !isCrowd ? el('span', { class: 'pill pill-amber', style: { fontSize: '0.68rem', paddingInline: '0.45rem' }, text: t('vipBadge') }) : null,
          p.is_vip && isCrowd ? el('span', { 'aria-label': t('vipBadge'), text: '👑' }) : null,
          showSubmitted && p.submitted ? el('span', { 'aria-label': t('submitted'), text: '✅' }) : null,
          showScore ? el('span', { class: 'player-chip-score', text: String(asNum(p.score)) }) : null
        );
      })
    );
  }

  let logoSvgUid = 0;

  function buildPackCrestSvg(lang = app.lang) {
    const uid = ++logoSvgUid;
    const isEs = lang === 'es';
    const label = isEs ? 'FIESTA PACK BEND' : 'PARTY PACK BEND';
    const gradId = `crest-grad-${uid}`;
    return svgEl('svg', {
      viewBox: '0 0 280 56',
      width: 280,
      height: 56,
      class: 'pack-crest-svg',
      role: 'img',
      'aria-label': label
    },
      svgEl('defs', null,
        svgEl('linearGradient', { id: gradId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
          svgEl('stop', { offset: '0%', 'stop-color': '#fef08a' }),
          svgEl('stop', { offset: '55%', 'stop-color': '#f59e0b' }),
          svgEl('stop', { offset: '100%', 'stop-color': '#f04e23' })
        )
      ),
      svgEl('path', { d: 'M12,12 L268,8 L272,44 L8,48 Z', fill: '#1b0f2e', stroke: '#fde047', 'stroke-width': 2.8, 'stroke-linejoin': 'round' }),
      svgEl('polygon', { points: '18,28 24,22 30,28 24,34', fill: '#d4ff3f' }),
      svgEl('polygon', { points: '250,26 256,20 262,26 256,32', fill: '#ec4899' }),
      svgEl('text', {
        x: 140,
        y: 35,
        'text-anchor': 'middle',
        'font-family': "'Luckiest Guy', 'Fredoka', sans-serif",
        'font-size': isEs ? 22 : 23,
        'letter-spacing': 1.2,
        fill: '#070606',
        transform: 'translate(2.5 2.5)'
      }, label),
      svgEl('text', {
        x: 140,
        y: 35,
        'text-anchor': 'middle',
        'font-family': "'Luckiest Guy', 'Fredoka', sans-serif",
        'font-size': isEs ? 22 : 23,
        'letter-spacing': 1.2,
        fill: `url(#${gradId})`,
        stroke: '#070606',
        'stroke-width': 3.5,
        'paint-order': 'stroke',
        'stroke-linejoin': 'round'
      }, label)
    );
  }

  function buildGameLogoSvg(gid, lang = app.lang, compact = false) {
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
          svgEl('path', { d: 'M30,82 L106,14 M314,82 L390,14', stroke: '#f43f5e', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.72 })
        ]
      },
      vibe_scale: {
        en: 'VIBE SCALE', es: 'ESCALA DE VIBRA',
        font: "'Boogaloo', sans-serif", szEn: 56, szEs: 42, tilt: 0,
        c1: '#a7f3d0', c2: '#2dd4bf', c3: '#d4ff3f', ink: '#0f172a', shadow: '#042f2e',
        bg: () => [
          svgEl('path', { d: 'M46,78 A164,62 0 0 1 374,78', fill: '#0f2f36', stroke: '#0f172a', 'stroke-width': 5 }),
          svgEl('path', { d: 'M72,72 A138,48 0 0 1 178,28', fill: 'none', stroke: '#f04e23', 'stroke-width': 9 }),
          svgEl('path', { d: 'M182,27 A138,48 0 0 1 242,27', fill: 'none', stroke: '#facc15', 'stroke-width': 9 }),
          svgEl('path', { d: 'M246,28 A138,48 0 0 1 348,72', fill: 'none', stroke: '#22c55e', 'stroke-width': 9 })
        ]
      },
      slide_sabotage: {
        en: 'SLIDE SABOTAGE', es: 'SABOTAJE DIAPOS',
        font: "'Archivo Black', sans-serif", szEn: 36, szEs: 36, tilt: -1,
        c1: '#ffffff', c2: '#bae6fd', c3: '#38bdf8', ink: '#0f172a', shadow: '#1e293b',
        bg: () => [
          svgEl('polygon', { points: '24,18 398,10 388,82 14,88', fill: '#0f172a', stroke: '#38bdf8', 'stroke-width': 3.5 }),
          svgEl('rect', { x: 30, y: 12, width: 66, height: 18, rx: 4, fill: '#ef4444' }),
          svgEl('text', { x: 63, y: 25, 'text-anchor': 'middle', 'font-family': "'Space Mono', monospace", 'font-size': 10, 'font-weight': 700, fill: '#fff' }, isEs ? 'EN VIVO' : 'ON AIR'),
          svgEl('polygon', { points: '356,14 374,14 362,40 378,40 344,76 352,48 338,48', fill: '#facc15', opacity: 0.9 })
        ]
      },
      clue_babble: {
        en: 'CLUE BABBLE', es: 'CHARLA DE PISTAS',
        font: "'Patrick Hand', cursive", szEn: 52, szEs: 40, tilt: 1.5,
        c1: '#fffbeb', c2: '#fde68a', c3: '#fb923c', ink: '#292524', shadow: '#78350f',
        bg: () => [
          svgEl('rect', { x: 24, y: 16, width: 170, height: 64, rx: 8, fill: '#fef3c7', stroke: '#292524', 'stroke-width': 3.5, transform: 'rotate(-2 109 48)' }),
          svgEl('rect', { x: 198, y: 14, width: 196, height: 64, rx: 8, fill: '#ccfbf1', stroke: '#292524', 'stroke-width': 3.5, transform: 'rotate(1.8 296 46)' }),
          svgEl('circle', { cx: 44, cy: 26, r: 6, fill: '#ef4444', stroke: '#292524', 'stroke-width': 2 }),
          svgEl('circle', { cx: 374, cy: 24, r: 6, fill: '#f59e0b', stroke: '#292524', 'stroke-width': 2 })
        ]
      },
      flea_market: {
        en: 'FLEA MARKET', es: 'MERCADO LOCO',
        font: "'Rye', serif", szEn: 36, szEs: 36, tilt: 0,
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
        font: "'Emilys Candy', serif", szEn: 33, szEs: 36, tilt: -1,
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
        font: "'Cinzel Decorative', serif", szEn: 38, szEs: 29, tilt: 0,
        c1: '#fefce8', c2: '#f5d061', c3: '#d4a24c', ink: '#140b2e', shadow: '#090418',
        bg: () => [
          svgEl('ellipse', { cx: 210, cy: 48, rx: 188, ry: 36, fill: '#1e1042', stroke: '#e8b954', 'stroke-width': 3 }),
          svgEl('path', { d: 'M52,32 A16,16 0 1,0 52,64 A12,12 0 1,1 52,32 Z', fill: '#f5c96b' }),
          svgEl('path', { d: 'M370,34 L374,44 L384,48 L374,52 L370,62 L366,52 L356,48 L366,44 Z', fill: '#fde68a' })
        ]
      },
      maraton: {
        en: 'MARATÓN', es: 'MARATÓN',
        font: "'Luckiest Guy', sans-serif", szEn: 56, szEs: 56, tilt: -1,
        c1: '#fef08a', c2: '#f59e0b', c3: '#ec4899', ink: '#1b0f2e', shadow: '#0e061c',
        bg: () => {
          const flags = [];
          const cols = ['#ec4899', '#f59e0b', '#06b6d4', '#84cc16', '#f97316', '#a855f7'];
          for (let i = 0; i < 10; i++) {
            const x = 36 + i * 35;
            flags.push(svgEl('polygon', { points: `${x},8 ${x + 32},8 ${x + 16},32`, fill: cols[i % cols.length], stroke: '#1b0f2e', 'stroke-width': 2 }));
          }
          const checks = [];
          for (let i = 0; i < 14; i++) {
            checks.push(svgEl('rect', { x: 46 + i * 24, y: 74, width: 12, height: 8, fill: i % 2 === 0 ? '#fff' : '#1b0f2e' }));
            checks.push(svgEl('rect', { x: 58 + i * 24, y: 82, width: 12, height: 8, fill: i % 2 === 0 ? '#fff' : '#1b0f2e' }));
          }
          return [
            ...flags,
            svgEl('rect', { x: 30, y: 16, width: 360, height: 60, rx: 14, fill: '#2e1065', stroke: '#fde047', 'stroke-width': 4 }),
            ...checks
          ];
        }
      }
    };
    const spec = SPECS[gid] || SPECS.quip_clash;
    const label = isEs ? spec.es : spec.en;
    const fontSize = isEs ? spec.szEs : spec.szEn;
    const textY = gid === 'maraton' ? 62 : 63;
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
          'stroke-width': 5.5,
          'paint-order': 'stroke',
          'stroke-linejoin': 'round'
        }, label)
      )
    ];
    if (gid === 'maraton' && !compact) {
      nodes.push(svgEl('text', {
        x: 210,
        y: 94,
        'text-anchor': 'middle',
        'font-family': "'Space Mono', monospace",
        'font-size': 10,
        'font-weight': 700,
        'letter-spacing': 1.5,
        fill: '#fef08a'
      }, isEs ? 'CARRERA DE 42 KM' : '42 KM TRIVIA RACE'));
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

  function buildComicBurstSvg(label, variant = 'pow', extraCls = '') {
    const fills = {
      pow: { outer: '#facc15', inner: '#ef4444', ink: '#11100f', txt: '#ffffff' },
      ko: { outer: '#ef4444', inner: '#fde047', ink: '#11100f', txt: '#11100f' },
      zap: { outer: '#22d3ee', inner: '#facc15', ink: '#11100f', txt: '#11100f' },
      sweep: { outer: '#d4ff3f', inner: '#f97316', ink: '#11100f', txt: '#ffffff' }
    };
    const pal = fills[variant] || fills.pow;
    return svgEl('svg', {
      viewBox: '0 0 110 64',
      class: `comic-burst-svg is-${variant} ${extraCls}`.trim(),
      role: 'img',
      'aria-label': label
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
        'font-size': label.length > 6 ? 15 : 20,
        'letter-spacing': 0.8,
        fill: pal.txt,
        stroke: pal.ink,
        'stroke-width': 3.5,
        'paint-order': 'stroke'
      }, label)
    );
  }

  function buildBoomerangCrestSvg(lang = app.lang) {
    const label = lang === 'es' ? '¡BUMERÁN!' : 'BOOMERANG!';
    return svgEl('svg', {
      viewBox: '0 0 148 44',
      class: 'hc-boomerang-crest-svg',
      role: 'img',
      'aria-label': label
    },
      svgEl('path', { d: 'M12,30 Q30,4 74,10 Q118,16 136,6 Q116,28 74,26 Q34,24 12,30 Z', fill: '#fbbf24', stroke: '#1e1b4b', 'stroke-width': 3 }),
      svgEl('path', { d: 'M24,26 Q66,12 118,14', fill: 'none', stroke: '#fef9c3', 'stroke-width': 2.2, opacity: 0.9 }),
      svgEl('text', {
        x: 74,
        y: 40,
        'text-anchor': 'middle',
        'font-family': "'Righteous', sans-serif",
        'font-size': 13,
        'letter-spacing': 1.2,
        fill: '#fde047',
        stroke: '#1e1b4b',
        'stroke-width': 3,
        'paint-order': 'stroke'
      }, label)
    );
  }

  function buildSirenImpSvg(active = false) {
    return svgEl('svg', {
      viewBox: '0 0 28 28',
      class: `ch-siren-imp-svg ${active ? 'is-active' : ''}`.trim(),
      'aria-hidden': 'true'
    },
      svgEl('path', { d: 'M6,10 L3,3 L10,7 Z M22,10 L25,3 L18,7 Z', fill: active ? '#ef4444' : '#f97316', stroke: '#1c0605', 'stroke-width': 1.6 }),
      svgEl('path', { d: 'M6,22 A8,8 0 0 1 22,22 Z', fill: active ? '#dc2626' : '#f59e0b', stroke: '#1c0605', 'stroke-width': 1.8 }),
      svgEl('rect', { x: 4, y: 21, width: 20, height: 4, rx: 1.5, fill: '#290d0a' }),
      svgEl('circle', { cx: 11, cy: 16, r: 1.5, fill: '#fef08a' }),
      svgEl('circle', { cx: 17, cy: 16, r: 1.5, fill: '#fef08a' }),
      active ? svgEl('path', { d: 'M14,2 L14,6 M2,14 L5,14 M23,14 L26,14', stroke: '#fde047', 'stroke-width': 2, 'stroke-linecap': 'round' }) : null
    );
  }

  function gameIconSvg(id) {
    const base = { viewBox: '0 0 24 24', class: 'game-svg-icon', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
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

  function buildGameCards(games, selectedGame, onSelect, compactPhone = false) {
    const serverList = asArr(games);
    const seen = new Set(serverList.map((g) => asStr(g.id)));
    const list = serverList.length ? [...serverList] : [];
    GAME_ORDER.forEach((id) => {
      if (!seen.has(id)) {
        const m = GAME_META[id];
        list.push({ id, title_en: m.title_en, title_es: m.title_es, pack: m.pack, min_players: m.min });
      }
    });
    const gridCls = compactPhone ? 'games-grid games-grid-phone' : 'game-grid';
    return el('div', { class: gridCls, id: 'live-games-grid' },
      list.slice(0, 12).map((g, i) => {
        const id = asStr(g.id);
        const meta = GAME_META[id] || { icon: '•', desc_en: '', desc_es: '', pack: 'Party', min: 2 };
        const styleKey = GAME_STYLE_MAP[id] || 'cartoon';
        const isSel = id === selectedGame;
        const title = app.lang === 'es'
          ? asStr(GAME_META_ES[id]?.title || g.title_es, meta.title_es || id)
          : asStr(g.title_en, meta.title_en || id);
        const badgeText = id === 'maraton' ? t('newBadge') : genreTag(id);
        const num = String(i + 1).padStart(2, '0');
        const cardUrl = getGameCardArtUrl(id);
        const minP = minPlayersForGame(id);
        const descText = compactPhone ? `${app.lang === 'es' ? meta.desc_es : meta.desc_en} · ${minP}–${asNum(meta.max, 32)}` : '';
        const artImg = cardUrl
          ? el('img', {
            class: 'game-card-art',
            src: cardUrl,
            alt: '',
            decoding: 'sync',
            loading: 'eager'
          })
          : null;
        if (artImg && (id === 'dream_deck' || id === 'maraton')) {
          const localFallback = assetUrl(id === 'maraton' ? '/maraton_art/lobby_card.svg' : '/dream_cards/lobby_card.svg');
          artImg.addEventListener('error', () => {
            if (!artImg.dataset.fellBackLocal) {
              artImg.dataset.fellBackLocal = '1';
              artImg.setAttribute('src', localFallback);
            }
          }, { once: true });
        }
        if (cardUrl) {
          return el('button', {
            type: 'button',
            class: `game-card as-press has-art ${isSel ? 'selected is-selected' : ''}`.trim(),
            dataset: { gameId: id, game: id, style: styleKey },
            'aria-pressed': isSel ? 'true' : 'false',
            onClick: () => onSelect(id)
          },
            el('div', { class: 'game-card-media' },
              artImg,
              el('span', { class: 'game-index-tag game-index-overlay', dataset: { num }, text: isSel ? '● ' + num : num }),
              el('span', { class: `game-card-badge ${id === 'maraton' ? 'is-new' : ''}`.trim(), text: badgeText })
            ),
            el('div', { class: 'game-card-body' },
              el('div', { class: 'game-card-title', text: title }),
              compactPhone ? el('div', { class: 'game-card-desc', text: descText }) : null
            )
          );
        }
        return el('button', {
          type: 'button',
          class: `game-card as-press ${isSel ? 'selected is-selected' : ''}`.trim(),
          dataset: { gameId: id, game: id, style: styleKey },
          'aria-pressed': isSel ? 'true' : 'false',
          onClick: () => onSelect(id)
        },
          el('div', { class: 'game-card-head' },
            el('span', { class: 'game-card-icon-box', 'aria-hidden': 'true' }, gameIconSvg(id)),
            el('span', { class: `game-card-badge ${id === 'maraton' ? 'is-new' : ''}`.trim(), text: badgeText }),
            el('span', { class: 'game-index-tag', dataset: { num }, text: isSel ? '● ' + num : num })
          ),
          el('div', { class: 'game-card-body' },
            el('div', { class: 'game-card-title', text: title }),
            compactPhone ? el('div', { class: 'game-card-desc', text: descText }) : null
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

  /* ------------------------------------------------------------------ */
  /* 10b. Stage Juice Helpers (GPU-friendly, Reduced-Motion Safe)       */
  /* ------------------------------------------------------------------ */
  const PACK_TAGS = {
    quip_clash: 'CLASH',
    bluffalo: 'BLUFF',
    doodle_duel: 'DUEL',
    vibe_scale: 'LAB',
    slide_sabotage: 'KEYNOTE',
    clue_babble: 'CLUES',
    flea_market: 'AUCTION',
    housemate_chaos: 'REALITY',
    sort_sprint: 'SORT',
    chores_from_hell: 'CHORES',
    dream_deck: 'DREAMS',
    maraton: 'FIESTA'
  };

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
        pick_cat: ['Pick your best turf — or dare a ★★★ sprint!', 'La Ignorancia never stops jogging.'],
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
        pick_cat: ['¡Elige tu fuerte o arriésgate en ★★★!', 'La Ignorancia no se detiene nunca.'],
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
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      return false;
    }
  }

  function getHostQuip(gid, ph, round) {
    const langPack = HOST_QUIPS[app.lang === 'es' ? 'es' : 'en'];
    const gamePack = langPack[gid] || langPack.default;
    const list = asArr(gamePack[ph]).length
      ? gamePack[ph]
      : (asArr(gamePack.any).length ? gamePack.any : langPack.default.any);
    const seedKey = `${gid}|${ph}`;
    let h = 0;
    for (let i = 0; i < seedKey.length; i++) h = (h * 31 + seedKey.charCodeAt(i)) >>> 0;
    const idx = (h + Math.max(0, asNum(round, 1))) % list.length;
    return asStr(list[idx]);
  }

  function buildHostMicSvg() {
    return svgEl('svg', {
      viewBox: '0 0 24 24',
      width: 18,
      height: 18,
      class: 'host-quip-mic-svg',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true'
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
    const isReact = kind === 'cheer' || kind === 'groan';
    if (isReact) {
      const symbol = kind === 'cheer' ? '🎉' : '😬';
      const count = 4;
      const spawned = [];
      for (let i = 0; i < count; i++) {
        const leftPct = 18 + Math.random() * 64;
        const dx = Math.round((Math.random() - 0.5) * 56);
        const dur = 860 + Math.round(Math.random() * 260);
        const delay = i * 55;
        const node = el('span', {
          class: `fx-react-float ${kind === 'cheer' ? 'is-cheer' : 'is-groan'}`,
          'aria-hidden': 'true',
          style: {
            '--fx-x': `${leftPct.toFixed(1)}%`,
            '--fx-dx': `${dx}px`,
            '--fx-dur': `${dur}ms`,
            '--fx-delay': `${delay}ms`
          },
          text: symbol
        });
        layer.appendChild(node);
        spawned.push(node);
      }
      window.setTimeout(() => spawned.forEach((n) => n.remove()), 1200);
      return;
    }

    const palette = [
      { cls: 'is-gold', color: '#ffd23f' },
      { cls: 'is-coral', color: '#ff4f6d' },
      { cls: 'is-cyan', color: '#22d3ee' },
      { cls: 'is-lime', color: '#4ade80' },
      { cls: 'is-cream', color: '#fff8ea' }
    ];
    const count = (kind === 'gameover' || kind === 'sweep' || kind === 'underdog') ? 24 : 18;
    const spawned = [];
    for (let i = 0; i < count; i++) {
      const isRound = i % 4 === 0;
      const leftPct = 6 + (i / count) * 88 + (Math.random() - 0.5) * 6;
      const sizePx = isRound ? (10 + (i % 3) * 2) : (11 + (i % 4) * 2);
      const dx = Math.round((Math.random() - 0.5) * 180);
      const dy = 240 + Math.round(Math.random() * 260);
      const rot = Math.round((Math.random() - 0.5) * 540);
      const dur = 820 + Math.round(Math.random() * 320);
      const delay = Math.round(Math.random() * 180);
      const swatch = palette[i % palette.length];
      const node = el('span', {
        class: `fx-confetti ${swatch.cls} ${isRound ? 'is-round' : 'is-strip'}`,
        'aria-hidden': 'true',
        style: {
          '--fx-x': `${Math.max(4, Math.min(96, leftPct)).toFixed(1)}%`,
          '--fx-size': `${sizePx}px`,
          '--fx-color': swatch.color,
          '--fx-dx': `${dx}px`,
          '--fx-dy': `${dy}px`,
          '--fx-rot': `${rot}deg`,
          '--fx-dur': `${dur}ms`,
          '--fx-delay': `${delay}ms`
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

    if (ph === 'lobby' || gid === 'lobby') return;
    if (prefersReducedMotion()) return;

    const es = app.lang === 'es';
    let label = '';
    let variant = '';
    let burstKind = '';

    if (gid === 'maraton' && ph === 'steal') {
      label = es ? '¡ROBO ABIERTO!' : 'STEAL OPEN!';
      variant = 'is-vote';
    } else if (gid === 'maraton' && ph === 'reveal') {
      const out = asStr(v.outcome);
      if (out === 'solo_hit') {
        label = es ? '¡SOLO +2 km!' : 'SOLO +2 km!';
        variant = 'is-sweep';
        burstKind = 'sweep';
      } else if (out === 'choice_hit') {
        label = es ? '¡ACIERTO +1!' : 'CORRECT +1!';
        variant = 'is-sweet';
        burstKind = 'confetti';
      } else if (out === 'stolen') {
        label = es ? '¡ROBO +1!' : 'STOLEN +1!';
        variant = 'is-underdog';
        burstKind = 'underdog';
      } else {
        label = es ? '¡LA IGNORANCIA!' : 'IGNORANCIA!';
        variant = 'is-underdog';
      }
    } else if (gid === 'quip_clash' && ph === 'reveal' && v.is_sweep) {
      label = es ? '¡ARRASA!' : 'QUIP SWEEP!';
      variant = 'is-sweep';
      burstKind = 'sweep';
    } else if (gid === 'doodle_duel' && ph === 'reveal' && v.underdog_won) {
      label = es ? '¡BATACAZO!' : 'UNDERDOG!';
      variant = 'is-underdog';
      burstKind = 'underdog';
    } else if (gid === 'dream_deck' && ph === 'reveal' && asStr(v.outcome) === 'sweet') {
      label = es ? '¡EN EL CLAVO!' : 'SWEET SPOT!';
      variant = 'is-sweet';
      burstKind = 'confetti';
    } else if (ph === 'vote') {
      const voteLabels = {
        quip_clash: es ? '¡A VOTAR!' : 'VOTE NOW!',
        bluffalo: es ? '¡CAZA LA VERDAD!' : 'SPOT THE TRUTH!',
        doodle_duel: es ? '¡A PELEAR!' : 'DUEL TIME!',
        flea_market: es ? '¡A LA UNA!' : 'BID NOW!',
        housemate_chaos: es ? '¡VOTO DRAMA!' : 'CHAOS VOTE!',
        dream_deck: es ? '¿CUÁL SUEÑO?' : 'WHICH DREAM?'
      };
      label = voteLabels[gid] || (es ? '¡A VOTAR!' : 'VOTE NOW!');
      variant = 'is-vote';
    } else if (ph === 'reveal') {
      const revealLabels = {
        quip_clash: es ? '¡VEREDICTO!' : 'THE VERDICT!',
        bluffalo: es ? '¡LA VERDAD!' : 'TRUTH OUT!',
        doodle_duel: es ? '¡GANADOR!' : 'WINNER!',
        vibe_scale: es ? '¡DIANA!' : 'NEEDLE DROP!',
        clue_babble: es ? '¡REVELADO!' : 'SECRET OUT!',
        flea_market: es ? '¡VENDIDO!' : 'SOLD!',
        sort_sprint: es ? '¡A REVISAR!' : 'LINEUP CHECK!',
        dream_deck: es ? '¡REVELACIÓN!' : 'DREAM REVEAL!'
      };
      label = revealLabels[gid] || (es ? '¡REVELACIÓN!' : 'REVEAL!');
      variant = 'is-reveal';
      burstKind = 'confetti';
    } else if (ph === 'boomerang') {
      label = es ? '¡GIRO LOCO!' : 'PLOT TWIST!';
      variant = 'is-boomerang';
      burstKind = 'confetti';
    } else if (ph === 'day_summary') {
      label = v.survived ? (es ? '¡SOBREVIVIMOS!' : 'SURVIVED!') : (es ? '¡COLAPSO!' : 'MELTDOWN!');
      variant = v.survived ? 'is-sweet' : 'is-underdog';
      if (v.survived) burstKind = 'confetti';
    } else if (ph === 'awards') {
      label = es ? '¡PREMIOS!' : 'AWARDS!';
      variant = 'is-reveal';
      burstKind = 'confetti';
    } else if (ph === 'gameover') {
      label = (gid === 'maraton' && v.ignorancia_won)
        ? (es ? '¡LA IGNORANCIA!' : 'IGNORANCIA WINS!')
        : (es ? '¡CAMPEÓN!' : 'CHAMPION!');
      variant = (gid === 'maraton' && v.ignorancia_won) ? 'is-underdog' : 'is-gameover';
      burstKind = (gid === 'maraton' && v.ignorancia_won) ? '' : 'gameover';
    }

    if (!label) return;
    if (burstKind) spawnBurstParticles(burstKind, 'tv-fx-layer');

    const host = document.getElementById('tv-stage-stinger');
    if (!host) return;
    if (app.stingerTimer) {
      clearTimeout(app.stingerTimer);
      app.stingerTimer = null;
    }
    const banner = el('div', { class: `stinger-banner ${variant}`, dataset: { game: gid, phase: ph } },
      el('span', { class: 'stinger-text', text: label })
    );
    replaceChildrenSafe(host, banner);
    app.stingerTimer = window.setTimeout(() => {
      if (banner.parentNode === host) banner.remove();
      app.stingerTimer = null;
    }, 850);
  }

  function buildVsBoltSvg(label = 'VS') {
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
      }, label)
    );
  }

  function vibeAngle(val, minS, maxS) {
    const span = Math.max(1, maxS - minS);
    const clamped = Math.max(minS, Math.min(maxS, asNum(val, minS)));
    return -86 + ((clamped - minS) / span) * 172;
  }

  function updateVibeDialNeedle(svgNode, value, minS, maxS) {
    if (!svgNode) return;
    const angle = vibeAngle(value, minS, maxS);
    const needle = svgNode.querySelector('.vs-dial-needle');
    if (needle) {
      needle.setAttribute('transform', `rotate(${angle.toFixed(1)})`);
      needle.dataset.angle = angle.toFixed(1);
    }
  }

  function buildVibeDialSvg(value, minS, maxS, targetVal = null) {
    const r = 88;
    const cx = 120;
    const cy = 116;
    const polar = (deg) => {
      const rad = (deg - 90) * Math.PI / 180;
      return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
    };
    const arcPath = (d1, d2) => {
      const a = Math.max(-88, Math.min(88, d1));
      const b = Math.max(-88, Math.min(88, d2));
      if (b <= a) return '';
      const [x1, y1] = polar(a);
      const [x2, y2] = polar(b);
      const large = (b - a) > 180 ? 1 : 0;
      return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    };

    const hasTarget = targetVal !== null && targetVal !== undefined;
    const centerDeg = hasTarget ? vibeAngle(targetVal, minS, maxS) : 0;
    const zones = [
      { d1: -88, d2: 88, stroke: 'rgba(255,255,255,0.12)', w: 22 },
      { d1: centerDeg - 32, d2: centerDeg + 32, stroke: '#f04e23', w: 22 },
      { d1: centerDeg - 19, d2: centerDeg + 19, stroke: '#f7b731', w: 22 },
      { d1: centerDeg - 8, d2: centerDeg + 8, stroke: '#22c55e', w: 22 }
    ];

    const ticks = [];
    for (let i = 0; i <= 8; i++) {
      const deg = -86 + (i / 8) * 172;
      const rad = (deg - 90) * Math.PI / 180;
      const x1 = cx + 70 * Math.cos(rad);
      const y1 = cy + 70 * Math.sin(rad);
      const x2 = cx + 77 * Math.cos(rad);
      const y2 = cy + 77 * Math.sin(rad);
      ticks.push(svgEl('line', {
        x1: x1.toFixed(1),
        y1: y1.toFixed(1),
        x2: x2.toFixed(1),
        y2: y2.toFixed(1),
        stroke: 'rgba(246,241,231,0.55)',
        'stroke-width': i % 2 === 0 ? 2.5 : 1.5,
        'stroke-linecap': 'round'
      }));
    }

    const angle = vibeAngle(value, minS, maxS);
    const dialChildren = [
      svgEl('path', {
        d: `M ${cx - 104} ${cy} A 104 104 0 0 1 ${cx + 104} ${cy} Z`,
        fill: '#14191e',
        stroke: '#070606',
        'stroke-width': 4
      }),
      ...zones
        .map((z) => ({ ...z, d: arcPath(z.d1, z.d2) }))
        .filter((z) => z.d)
        .map((z) => svgEl('path', {
          d: z.d,
          fill: 'none',
          stroke: z.stroke,
          'stroke-width': z.w,
          'stroke-linecap': 'butt'
        })),
      svgEl('path', {
        d: arcPath(-88, 88),
        fill: 'none',
        stroke: '#070606',
        'stroke-width': 2.2
      }),
      ...ticks
    ];

    if (hasTarget) {
      const [tx, ty] = polar(centerDeg);
      dialChildren.push(svgEl('circle', {
        cx: tx.toFixed(1),
        cy: ty.toFixed(1),
        r: 7,
        fill: '#d4ff3f',
        stroke: '#070606',
        'stroke-width': 2.5
      }));
    }

    dialChildren.push(
      svgEl('g', { transform: `translate(${cx} ${cy})` },
        svgEl('g', {
          class: 'vs-dial-needle',
          transform: `rotate(${angle.toFixed(1)})`,
          'data-angle': angle.toFixed(1)
        },
          svgEl('polygon', {
            points: '-5,0 0,-82 5,0',
            fill: '#f04e23',
            stroke: '#070606',
            'stroke-width': 2.2,
            'stroke-linejoin': 'round'
          }),
          svgEl('circle', {
            cx: 0,
            cy: 0,
            r: 12,
            fill: '#f6f1e7',
            stroke: '#070606',
            'stroke-width': 3.5
          }),
          svgEl('circle', {
            cx: 0,
            cy: 0,
            r: 4.5,
            fill: '#070606'
          })
        )
      )
    );

    const label = hasTarget
      ? `Vibe dial targeting ${asNum(targetVal)} on scale ${minS} to ${maxS}`
      : `Vibe dial at ${asNum(value)} on scale ${minS} to ${maxS}`;

    return svgEl('svg', {
      viewBox: '0 0 240 132',
      class: 'vs-dial-svg',
      role: 'img',
      'aria-label': label
    }, ...dialChildren);
  }

  function formatBluffaloPromptNodes(text) {
    const raw = asStr(text);
    const parts = raw.split(/(_{2,})/g);
    const out = [];
    for (let i = 0; i < parts.length; i++) {
      const seg = parts[i];
      if (!seg) continue;
      if (/^_{2,}$/.test(seg)) {
        out.push(el('span', { class: 'bf-blank-slot', text: '_____' }));
      } else {
        out.push(seg);
      }
    }
    return out.length ? out : [''];
  }

  function animateScoreTick(node, val, prefix = '+') {
    if (!node) return;
    const target = Math.max(0, Math.round(asNum(val)));
    if (prefersReducedMotion() || target <= 0) {
      node.textContent = `${prefix}${target}`;
      return;
    }
    const duration = 380;
    const start = performance.now();
    const step = (now) => {
      const elapsed = now - start;
      if (elapsed > 16 && !node.isConnected) return;
      const p = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = Math.round(target * eased);
      node.textContent = `${prefix}${cur}`;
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
    const quip = qGid && qGid !== 'lobby' ? buildHostQuipBubble(qGid, qPh, qRound) : null;
    return el('section', { class: 'card card-accent center-stage' },
      el('div', { class: 'broadcast-stamp-wrap', 'aria-hidden': 'true' }, buildWaitingStampSvg()),
      el('h2', { class: 'stage-title', text: subtitleText }),
      el('div', { class: 'progress-bar-lg', role: 'progressbar', 'aria-valuenow': done, 'aria-valuemin': 0, 'aria-valuemax': total },
        el('div', { class: 'progress-bar-fill', id: 'live-wait-fill', style: { inlineSize: `${pct}%` } })
      ),
      el('div', { class: 'progress-stat', id: 'live-wait-text', text: t('progressCount', { done, total }) }),
      quip,
      buildPlayerChips(players, true, true)
    );
  }

  function buildScoreboard(st, isGameOver) {
    const v = st.view || {};
    const gid = asStr(st.game_id);
    const standings = asArr(v.standings).length
      ? asArr(v.standings)
      : [...asArr(st.players)].sort((a, b) => asNum(b.score) - asNum(a.score)).map((p, i) => ({ ...p, rank: i + 1 }));
    const title = asStr(v.title, isGameOver ? t('gameOverTitle') : t('scoreboardTitle'));
    const winnerName = asStr(v.winner_name, standings[0] ? standings[0].name : '');
    const extraNote = asStr(v.extra_note);
    const me = getMe(st);
    const ignoWon = gid === 'maraton' && isGameOver && Boolean(v.ignorancia_won);
    const unitFmt = (score) => (gid === 'maraton' ? `${asNum(score)} km` : t('pts', { n: asNum(score) }));

    // Podium order: 2nd, 1st, 3rd (only actual joined players, 1..3!)
    const podiumNodes = [];
    const podiumCount = Math.min(3, standings.length);
    if (podiumCount >= 1) {
      const order = podiumCount === 1
        ? [standings[0]]
        : (podiumCount === 2 ? [standings[1], standings[0]] : [standings[1], standings[0], standings[2]]);
      const ranks = podiumCount === 1 ? [1] : (podiumCount === 2 ? [2, 1] : [2, 1, 3]);
      order.forEach((p, idx) => {
        const rk = ranks[idx];
        podiumNodes.push(
          el('div', { class: `podium-col podium-${rk}` },
            buildAvatarDot(p, 'avatar-dot-lg'),
            el('div', { class: 'podium-name', text: asStr(p.name) }),
            el('div', { class: 'podium-score', text: gid === 'maraton' ? `${asNum(p.score)} km` : String(asNum(p.score)) }),
            el('div', { class: `podium-pillar as-podium-rise as-podium-${rk}`, 'aria-label': t('rankNum', { r: rk }) },
              buildPodiumEmblemSvg(rk)
            )
          )
        );
      });
    }

    const runnerCap = 7;
    const runners = ROLE === 'tv' ? standings.slice(podiumCount, podiumCount + runnerCap) : [];
    const overflowCount = Math.max(0, standings.length - (podiumCount + runnerCap));

    const actions = [];
    if (ROLE === 'player' && me && me.is_vip && isGameOver) {
      actions.push(
        el('div', { class: 'btn-row', style: { inlineSize: '100%', maxInlineSize: '460px' } },
          el('button', { type: 'button', class: 'btn btn-primary btn-xl', text: t('playAgain'), onClick: () => sendAction('start_game', { game: st.game_id }) }),
          el('button', { type: 'button', class: 'btn btn-secondary btn-xl', text: t('backToLobby'), onClick: () => sendAction('back_to_lobby', {}) })
        )
      );
    } else if (ROLE === 'player' && me && me.is_vip && !isGameOver) {
      actions.push(el('button', { type: 'button', class: 'btn btn-amber', text: `${t('skip')} ▶`, onClick: () => sendAction('skip_timer', {}) }));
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
      ? (runners.length
        ? el('div', { class: 'podium-runners' },
          runners.map((p, i) =>
            el('div', { class: 'podium-runner-chip' },
              el('span', { class: 'runner-rank standing-rank', text: t('rankNum', { r: asNum(p.rank, podiumCount + i + 1) }) }),
              buildAvatarDot(p),
              el('span', { class: 'standing-name', text: asStr(p.name) }),
              el('span', { class: 'runner-score standing-score', text: unitFmt(p.score) })
            )
          ),
          overflowCount > 0
            ? el('span', { class: 'podium-more-pill', text: t('podiumMore', { n: overflowCount }) })
            : null
        )
        : null)
      : el('ol', { class: 'standings-list' },
        standings.map((p, i) =>
          el('li', { class: 'standing-row' },
            el('span', { class: 'standing-rank', text: t('rankNum', { r: asNum(p.rank, i + 1) }) }),
            buildAvatarDot(p),
            el('span', { class: 'standing-name', text: asStr(p.name) }),
            el('span', { class: 'standing-score', text: unitFmt(p.score) })
          )
        )
      );

    return el('section', { class: `card scoreboard-card ${ignoWon ? 'card-coral as-stamp is-gameover' : (isGameOver ? 'card-amber as-stamp is-gameover' : 'card-accent as-card-rise')} center-stage` },
      isGameOver && !ignoWon ? buildCornerBurstSvg('is-top-left', '#d4ff3f', '#f04e23') : null,
      isGameOver && !ignoWon ? buildCornerBurstSvg('is-top-right', '#f7b731', '#f6f1e7') : null,
      isGameOver && !ignoWon ? buildSplashBanner('splash_05_champion') : null,
      ignoBanner,
      el('div', { class: 'badge-row' },
        el('span', { class: `pill ${ignoWon ? 'pill-coral' : 'pill-amber'}`, text: isGameOver ? t('finaleBadge') : '📊 ' + t('scoreboardTitle') })
      ),
      el('h1', { class: 'stage-title', text: title }),
      isGameOver && !ignoWon && winnerName ? el('p', { class: 'prompt-headline', style: { color: '#d4ff3f' }, text: t('winnerBanner', { name: winnerName }) }) : null,
      extraNote ? el('p', { class: 'subtitle', text: extraNote }) : null,
      podiumNodes.length ? el('div', { class: 'podium-wrap' }, podiumNodes) : null,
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
  /* 11. In-Place Live Patchers (Never Touch Inputs / Canvas!)          */
  /* ------------------------------------------------------------------ */
  function patchLiveAreas(st) {
    const v = st.view || {};
    const gid = asStr(st.game_id);
    const ph = asStr(st.phase);

    // Lobby players + game selection + dynamic hub spotlight + VIP start button
    if (ph === 'lobby' || gid === 'lobby') {
      const players = asArr(st.players);
      const density = playerDensity(players.length);
      const selGid = GAME_META[st.selected_game] ? st.selected_game : 'quip_clash';
      const minNeeded = minPlayersForGame(selGid);
      const canStart = players.length >= minNeeded;

      if (ROLE === 'tv') {
        document.body.dataset.hubFocus = selGid;
        const dock = document.getElementById('live-players-dock');
        if (dock) dock.dataset.density = density;
        const pGrid = document.getElementById('live-players-grid');
        if (pGrid) {
          const existingIds = new Set();
          pGrid.querySelectorAll('.hub-player-chip[data-player-id], .player-chip[data-player-id]').forEach((node) => {
            existingIds.add(node.dataset.playerId);
          });
          const newIds = new Set();
          players.forEach((p) => {
            const pid = asStr(p.id || p.name);
            if (!existingIds.has(pid)) newIds.add(pid);
          });
          pGrid.replaceWith(buildHubPlayerDock(players, newIds));
        }
        const spot = document.getElementById('hub-spotlight');
        if (spot) {
          const prevSpotGame = spot.dataset.game;
          const prevSpotLang = spot.dataset.lang || app.lang;
          spot.dataset.lang = app.lang;
          if (prevSpotGame !== selGid || prevSpotLang !== app.lang) {
            spot.replaceWith(buildHubSpotlight(selGid, st));
          } else {
            const cta = document.getElementById('hub-spot-cta');
            if (cta) {
              cta.classList.toggle('is-ready', canStart);
              cta.textContent = canStart ? t('hubStartCue') : t('hubNeedPlayers', { n: minNeeded });
            }
          }
        }
      } else {
        const dock = document.querySelector('.hub-player-dock');
        if (dock) dock.dataset.density = density;
        const pGrid = document.getElementById('live-players-grid');
        if (pGrid) {
          const existingIds = new Set();
          pGrid.querySelectorAll('.player-chip[data-player-id]').forEach((node) => {
            existingIds.add(node.dataset.playerId);
          });
          const newIds = new Set();
          players.forEach((p) => {
            const pid = asStr(p.id || p.name);
            if (!existingIds.has(pid)) newIds.add(pid);
          });
          pGrid.replaceWith(buildPlayerChips(players, false, false, true, newIds));
        }
      }

      const pCount = document.getElementById('live-player-count');
      if (pCount) pCount.textContent = `${t('playersJoined')} (${players.length} / 32)`;
      const gGrid = document.getElementById('live-games-grid');
      if (gGrid) {
        gGrid.querySelectorAll('.game-card').forEach((btn) => {
          const isSel = btn.dataset.gameId === selGid;
          btn.classList.toggle('is-selected', isSel);
          btn.classList.toggle('selected', isSel);
          btn.setAttribute('aria-pressed', isSel ? 'true' : 'false');
          const idxTag = btn.querySelector('.game-index-tag');
          if (idxTag && idxTag.dataset.num) {
            idxTag.textContent = isSel ? `● ${idxTag.dataset.num}` : idxTag.dataset.num;
          }
        });
      }
      const waitVip = document.getElementById('live-wait-vip');
      if (waitVip) {
        const vip = getVip(st);
        waitVip.textContent = t('waitForVip', { vip: vip ? vip.name : 'VIP', game: gameTitle(selGid) });
      }
      const startBtn = document.getElementById('phone-start-btn');
      if (startBtn) {
        startBtn.disabled = !canStart;
        startBtn.textContent = canStart ? `${t('startGame')} · ${gameTitle(selGid)}` : t('needMinPlayers', { n: minNeeded });
      }
      return;
    }

    // TV waiting progress bars
    const waitFill = document.getElementById('live-wait-fill');
    const waitText = document.getElementById('live-wait-text');
    if (waitFill && waitText) {
      const done = v.submitted_count !== undefined ? asNum(v.submitted_count) : asNum(v.done_count, asArr(st.players).filter((p) => p.submitted).length);
      const total = v.total_expected !== undefined ? asNum(v.total_expected) : asNum(v.total_count, asArr(st.players).length);
      const pct = total > 0 ? Math.max(0, Math.min(100, (done / total) * 100)) : 0;
      waitFill.style.inlineSize = `${pct}%`;
      waitText.textContent = t('progressCount', { done, total });
      const pGrid = document.getElementById('live-players-grid');
      if (pGrid) pGrid.replaceWith(buildPlayerChips(st.players, true, true));
    }

    // Clue Babble live clues & guesses
    if (gid === 'clue_babble' && ph === 'describe') {
      const cList = document.getElementById('cb-clues-list');
      if (cList) {
        const clues = asArr(v.clues);
        replaceChildrenSafe(cList, clues.length
          ? clues.map((c) => el('li', { class: 'feed-item cb-magnet-clue', text: asStr(c) }))
          : el('li', { class: 'muted', text: t('cbNoCluesYet') }));
      }
      const gList = document.getElementById('cb-guesses-list');
      if (gList) {
        const guesses = asArr(v.guesses);
        replaceChildrenSafe(gList, guesses.length
          ? guesses.map((g) => el('li', { class: 'feed-item feed-item-guess cb-sticky-guess', text: `${asStr(g.player_name)}: ${asStr(g.text)}` }))
          : el('li', { class: 'muted', text: t('cbNoGuessesYet') }));
      }
    }

    // Slide Sabotage live slide art, caption, motif & cheer/groan counters
    if (gid === 'slide_sabotage' && ph === 'present') {
      const cs = v.current_slide || {};
      const activeVisualIdx = resolveSlideVisualIdx(v);
      const slideCard = getSlideCardForChoice(st, v, activeVisualIdx);
      const artFrame = document.getElementById('ss-slide-art-frame');
      const artImg = document.getElementById('ss-slide-art');
      const emo = document.getElementById('ss-slide-emoji');
      if (artImg) {
        if (slideCard && slideCard.url) {
          if (artImg.getAttribute('src') !== slideCard.url) {
            artImg.setAttribute('src', slideCard.url);
          }
          artImg.alt = app.lang === 'es' ? asStr(slideCard.caption_es) : asStr(slideCard.caption_en);
          artImg.hidden = false;
          if (artFrame) artFrame.hidden = false;
          if (emo) emo.hidden = true;
        } else {
          artImg.hidden = true;
          if (artFrame) artFrame.hidden = true;
          if (emo) emo.hidden = false;
        }
      }
      if (emo && cs.emoji !== undefined) emo.textContent = asStr(cs.emoji, '📊');
      const cap = document.getElementById('ss-slide-caption');
      if (cap && cs.caption !== undefined) cap.textContent = asStr(cs.caption);
      const motifWrap = document.getElementById('ss-slide-motif');
      if (motifWrap && cs.motif !== undefined) {
        replaceChildrenSafe(motifWrap, buildMotifSvg(cs.motif));
      }
      const vcWrap = document.getElementById('ss-visual-choices');
      if (vcWrap) {
        vcWrap.querySelectorAll('.slide-choice-card').forEach((btn) => {
          const isSel = Number(btn.dataset.visualIdx) === activeVisualIdx;
          btn.classList.toggle('is-selected', isSel);
          btn.setAttribute('aria-pressed', isSel ? 'true' : 'false');
        });
      }
      const fxTarget = ROLE === 'tv' ? 'tv-fx-layer' : 'phone-fx-layer';
      const ch = document.getElementById('ss-cheers');
      if (ch) {
        const nextCheers = asNum(v.cheers);
        const prevCheers = ch.dataset.count !== undefined ? asNum(ch.dataset.count) : nextCheers;
        ch.textContent = `🎉 ${nextCheers}`;
        ch.dataset.count = String(nextCheers);
        if (nextCheers > prevCheers) spawnBurstParticles('cheer', fxTarget);
      }
      const gr = document.getElementById('ss-groans');
      if (gr) {
        const nextGroans = asNum(v.groans);
        const prevGroans = gr.dataset.count !== undefined ? asNum(gr.dataset.count) : nextGroans;
        gr.textContent = `😬 ${nextGroans}`;
        gr.dataset.count = String(nextGroans);
        if (nextGroans > prevGroans) spawnBurstParticles('groan', fxTarget);
      }
    }

    // Chores from Hell live family meter, selfish alert, partner clue & recent feed
    if (gid === 'chores_from_hell' && ph === 'day') {
      const fScore = asNum(v.family_score);
      const fGoal = Math.max(1, asNum(v.family_goal, 100));
      const pct = Math.max(0, Math.min(100, (fScore / fGoal) * 100));
      const meter = document.getElementById('ch-family-meter');
      if (meter) { meter.value = fScore; meter.max = fGoal; }
      const bar = document.getElementById('ch-family-fill');
      if (bar) {
        bar.style.inlineSize = `${pct}%`;
        bar.classList.toggle('is-success', pct >= 100);
      }
      const txt = document.getElementById('ch-family-text');
      if (txt) txt.textContent = `${fScore} / ${fGoal}`;
      const sc = document.getElementById('ch-selfish-count');
      if (sc) sc.textContent = t('cfSelfishCount', { n: asNum(v.selfish_count) });
      const banner = document.getElementById('ch-selfish-banner');
      if (banner) banner.hidden = !Boolean(v.selfish_alert);
      const thermo = document.getElementById('ch-thermo-wrap');
      if (thermo) thermo.classList.toggle('ch-alarm-active', Boolean(v.selfish_alert));
      const clueBox = document.getElementById('ch-partner-clue-box');
      if (clueBox && v.partner_clue && v.partner_clue.code) {
        clueBox.hidden = false;
        const clueText = document.getElementById('ch-partner-clue-text');
        if (clueText) clueText.textContent = `${t('cfPartnerClue', { name: asStr(v.partner_clue.from_name, '?') })} ${asStr(v.partner_clue.code)}`;
      }
      const feed = document.getElementById('ch-recent-feed');
      if (feed) {
        const items = asArr(v.recent_feed);
        replaceChildrenSafe(feed, items.length
          ? items.map((it) => {
            const str = typeof it === 'string' ? it : asStr(it && (it.text || `${asStr(it.name)} ${asStr(it.kind)}`));
            return el('li', { class: 'feed-item feed-item-warn', text: str });
          })
          : el('li', { class: 'muted', text: t('cfNoFeed') }));
      }
    }

    // Dream Deck live decoy/vote progress counters
    if (gid === 'dream_deck' && (ph === 'decoy' || ph === 'vote')) {
      const done = ph === 'decoy' ? asNum(v.submitted_count) : asNum(v.votes_count);
      const total = Math.max(1, asNum(v.needed_count, 1));
      const pct = Math.max(0, Math.min(100, (done / total) * 100));
      const txt = document.getElementById('dd-progress-text');
      if (txt) {
        txt.textContent = t(ph === 'decoy' ? 'drmProgressSubmitted' : 'drmProgressVotes', { done, total: asNum(v.needed_count) });
      }
      const fill = document.getElementById('dd-progress-fill');
      if (fill) {
        fill.style.inlineSize = `${pct}%`;
        fill.classList.toggle('is-success', done >= asNum(v.needed_count) && asNum(v.needed_count) > 0);
      }
      const bar = document.getElementById('dd-progress-bar');
      if (bar) {
        bar.setAttribute('aria-valuenow', String(done));
        bar.setAttribute('aria-valuemax', String(asNum(v.needed_count)));
      }
      const pGrid = document.getElementById('live-players-grid');
      if (pGrid) pGrid.replaceWith(buildPlayerChips(st.players, true, true));
    }

    // Maratón live goal selector & thieves counter
    if (gid === 'maraton') {
      const gp = document.getElementById('maraton-goal-pill');
      if (gp && v.goal !== undefined) gp.textContent = `${asNum(v.goal, 42)} km`;
      document.querySelectorAll('.maraton-goal-btn').forEach((btn) => {
        const match = Number(btn.dataset.goal) === asNum(v.goal, 42);
        btn.classList.toggle('is-selected', match);
        btn.classList.toggle('btn-teal', match);
        btn.classList.toggle('btn-secondary', !match);
        btn.setAttribute('aria-pressed', match ? 'true' : 'false');
      });
      const tc = document.getElementById('maraton-thieves-count');
      if (tc) tc.textContent = t('maratonThievesCount', { n: asArr(v.thieves_tried).length });
    }
    if (ROLE === 'tv') updateTvCastBar(st);
  }

  /* ------------------------------------------------------------------ */
  /* 12. All 11 Games Renderers (TV & Phone)                            */
  /* ------------------------------------------------------------------ */
  function renderGameView(st, isTv) {
    const gid = asStr(st.game_id);
    const ph = asStr(st.phase);
    const v = st.view || {};
    const me = getMe(st);
    if (ph === 'scoreboard') return buildScoreboard(st, false);
    if (ph === 'gameover') return buildScoreboard(st, true);

    /* ---- 1. QUIP CLASH ---- */
    if (gid === 'quip_clash') {
      const mult = asNum(v.round_mult, Math.min(3, asNum(st.round, 1)));
      const isFinalRound = asNum(st.total_rounds) >= 2 && asNum(st.round) === asNum(st.total_rounds);
      if (ph === 'write') {
        if (isTv) {
          const waitCard = buildWaitingProgress(asNum(v.submitted_count), asNum(v.total_expected, asArr(st.players).length), `${t('qcWriteTitle')} · ${t('qcMultBadge', { m: mult })}`, st.players, { gid, ph, round: st.round });
          return el('div', { class: 'form-stack qc-arena' },
            isFinalRound ? buildSplashBanner('splash_04_final_round') : null,
            waitCard
          );
        }
        const prompts = asArr(v.prompts);
        if ((me && me.submitted) || !prompts.length) return buildPhoneSubmittedCard();
        return el('section', { class: 'form-stack' },
          el('div', { class: 'badge-row' }, el('span', { class: 'pill pill-amber', text: t('qcMultBadge', { m: mult }) })),
          el('h1', { class: 'stage-title', text: t('qcWriteTitle') }),
          ...prompts.map((p) => {
            const dk = `qc_${st.round}_${p.slot}`;
            const input = el('input', {
              type: 'text',
              id: `qc-in-${p.slot}`,
              maxlength: 120,
              autocomplete: 'off',
              value: app.drafts[dk] || '',
              placeholder: t('qcWriteHint'),
              onInput: (e) => { app.drafts[dk] = e.target.value; }
            });
            const btn = el('button', { type: 'submit', class: 'btn btn-primary btn-block', text: t('submit') });
            const err = el('p', { class: 'field-error', hidden: true });
            const submit = () => {
              const val = input.value.trim();
              if (!val) { err.hidden = false; err.textContent = t('qcWriteHint'); input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
              err.hidden = true;
              input.removeAttribute('aria-invalid');
              sendAction('submit', { slot: p.slot, text: val }, {
                btn,
                onSuccess: () => { delete app.drafts[dk]; }
              });
            };
            bindImeEnter(input, submit);
            const form = el('form', { class: 'card form-stack qc-phone-bubble', onSubmit: (e) => { e.preventDefault(); submit(); } },
              el('label', { for: `qc-in-${p.slot}`, class: 'phone-prompt', text: asStr(p.text) }),
              input,
              err,
              btn
            );
            return form;
          })
        );
      }
      if (ph === 'vote') {
        const opts = asArr(v.options);
        if (isTv) {
          const isDuel = opts.length === 2;
          const qcCap = capCrowdGrid(opts, true, 12);
          const cards = qcCap.visible.map((o) => el('div', { class: 'option-card qc-placard' },
            el('p', { class: 'option-text', text: asStr(o.text) }),
            o.text2 ? el('p', { class: 'muted', text: asStr(o.text2) }) : null
          ));
          if (isDuel) cards.splice(1, 0, buildVsBoltSvg('VS'));
          if (qcCap.overflow > 0) cards.push(el('span', { class: 'crowd-more-pill', text: `+${qcCap.overflow}` }));
          return el('section', { class: 'card card-accent qc-arena' },
            isFinalRound ? buildSplashBanner('splash_04_final_round') : null,
            el('div', { class: 'badge-row' },
              el('span', { class: `pill ${mult >= 3 ? 'pill-coral qc-thriplash-ribbon' : 'pill-amber'}`, text: mult >= 3 ? t('qcThriplash') : t('qcMultBadge', { m: mult }) })
            ),
            el('h1', { class: 'prompt-headline qc-prompt-banner', text: asStr(v.prompt) }),
            el('div', { class: `${isDuel ? 'options-grid qc-duel-row' : 'options-grid'} ${qcCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: qcCap.isCrowd ? 'true' : undefined } }, cards),
            buildHostQuipBubble(gid, ph, st.round)
          );
        }
        if (me && me.submitted) return buildPhoneSubmittedCard();
        if (v.can_vote === false) return el('section', { class: 'card center-stage qc-phone-bubble' }, el('div', { class: 'big-emoji', text: '👀' }), el('h2', { class: 'phone-prompt', text: t('qcNoVote') }));
        return el('section', { class: 'card qc-phone-bubble' },
          el('span', { class: `pill ${mult >= 3 ? 'pill-coral qc-thriplash-ribbon' : 'pill-amber'}`, text: mult >= 3 ? t('qcThriplash') : t('qcMultBadge', { m: mult }) }),
          el('h1', { class: 'phone-prompt', text: asStr(v.prompt, t('qcVotePrompt')) }),
          el('div', { class: 'options-stack' },
            opts.map((o) => el('button', {
              type: 'button',
              class: 'btn btn-peri btn-xl btn-block',
              onClick: (e) => sendAction('vote', { choice: o.id }, { btn: e.currentTarget })
            }, asStr(o.text) + (o.text2 ? ` — ${asStr(o.text2)}` : '')))
          )
        );
      }
      if (ph === 'reveal') {
        const opts = asArr(v.options);
        const isDuel = opts.length === 2;
        const maxVotes = Math.max(0, ...opts.map((o) => asNum(o.votes)));
        const totalVotes = Math.max(1, opts.reduce((acc, o) => acc + asNum(o.votes), 0));
        const isTie = !v.is_sweep && isQuipClashTie(v);
        const qcSplash = isTv
          ? (v.is_sweep ? buildSplashBanner('splash_01_unanimous') : (isTie ? buildSplashBanner('splash_02_tie_breaker') : null))
          : null;
        const qcRevCap = capCrowdGrid(opts, isTv, 12, (o) => asNum(o.votes) === maxVotes && maxVotes > 0);
        const cards = qcRevCap.visible.map((o) => {
          const votes = asNum(o.votes);
          const isWin = votes === maxVotes && maxVotes > 0;
          const pct = Math.round((votes / totalVotes) * 100);
          const ptsPill = el('span', { class: 'pill pill-amber', text: `+${asNum(o.points)}` });
          if (isTv && asNum(o.points) > 0) animateScoreTick(ptsPill, asNum(o.points), '+');
          return el('div', { class: `option-card qc-placard ${isWin ? 'is-winner' : ''}` },
            v.is_sweep && isWin ? el('span', { class: 'qc-sweep-stamp', text: app.lang === 'es' ? '¡ARRASA!' : 'SWEEP!' }) : null,
            el('p', { class: 'option-text', text: asStr(o.text) }),
            o.text2 ? el('p', { class: 'muted', text: asStr(o.text2) }) : null,
            el('div', { class: 'gs-meter-bar qc-vote-bar', 'aria-label': `${pct}%` },
              el('div', { class: `gs-meter-fill qc-vote-fill ${isWin ? 'is-win' : ''}`, style: { inlineSize: `${pct}%`, '--meter-pct': `${pct}%` } }),
              el('span', { class: 'gs-meter-label qc-vote-pct', text: `${pct}%` })
            ),
            el('div', { class: 'badge-row' },
              el('span', { class: 'pill pill-teal', text: t('qcBy', { name: asStr(o.owner_name, '?') }) }),
              el('span', { class: 'pill pill-ghost', text: votes === 1 ? t('voteSingle') : t('votesCount', { n: votes }) }),
              ptsPill
            )
          );
        });
        if (isDuel) cards.splice(1, 0, buildVsBoltSvg('VS'));
        if (qcRevCap.overflow > 0) cards.push(el('span', { class: 'crowd-more-pill', text: `+${qcRevCap.overflow}` }));
        return el('section', { class: 'card card-amber qc-arena' },
          qcSplash,
          el('div', { class: 'badge-row' },
            el('span', { class: `pill ${mult >= 3 ? 'pill-coral qc-thriplash-ribbon' : 'pill-amber'}`, text: mult >= 3 ? t('qcThriplash') : t('qcMultBadge', { m: mult }) }),
            v.is_sweep ? buildComicBurstSvg(app.lang === 'es' ? '¡ARRASA!' : 'SWEEP!', 'sweep') : null,
            v.is_sweep ? el('span', { class: 'pill pill-accent', text: `🔥 ${t('qcSweep')}` }) : null
          ),
          el('h1', { class: 'prompt-headline qc-prompt-banner', text: asStr(v.prompt) }),
          el('div', { class: `${isDuel ? 'options-grid qc-duel-row' : 'options-grid'} ${qcRevCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: qcRevCap.isCrowd ? 'true' : undefined } }, cards),
          isTv ? buildHostQuipBubble(gid, ph, st.round) : null
        );
      }
    }

    /* ---- 2. BLUFFALO ---- */
    if (gid === 'bluffalo') {
      const isFinalRound = asNum(st.total_rounds) >= 2 && asNum(st.round) === asNum(st.total_rounds);
      if (ph === 'write') {
        if (isTv) {
          return el('section', { class: 'card card-accent center-stage bf-studio' },
            isFinalRound ? buildSplashBanner('splash_04_final_round') : null,
            v.is_double ? el('span', { class: 'pill pill-accent', text: t('bfDouble') }) : null,
            el('div', { class: 'bf-monitor' },
              el('h1', { class: 'prompt-headline' }, ...formatBluffaloPromptNodes(asStr(v.prompt, t('bfWriteTitle'))))
            ),
            buildWaitingProgress(asArr(st.players).filter((p) => p.submitted).length, asArr(st.players).length, t('bfWriteTitle'), st.players, { gid, ph, round: st.round })
          );
        }
        if (me && me.submitted) return buildPhoneSubmittedCard();
        const dk1 = `bf1_${st.round}`;
        const dk2 = `bf2_${st.round}`;
        const in1 = el('input', {
          type: 'text',
          id: 'bf-in-1',
          maxlength: 80,
          autocomplete: 'off',
          value: app.drafts[dk1] || '',
          placeholder: t('bfBlank1'),
          onInput: (e) => { app.drafts[dk1] = e.target.value; in1.removeAttribute('aria-invalid'); errBox.hidden = true; }
        });
        const in2 = v.is_double ? el('input', {
          type: 'text',
          id: 'bf-in-2',
          maxlength: 80,
          autocomplete: 'off',
          value: app.drafts[dk2] || '',
          placeholder: t('bfBlank2'),
          onInput: (e) => { app.drafts[dk2] = e.target.value; in2.removeAttribute('aria-invalid'); errBox.hidden = true; }
        }) : null;
        const errBox = el('div', { id: 'bluff-error', class: 'field-error', role: 'alert', hidden: !v.rejected_hint, text: asStr(v.rejected_hint) });
        const btn = el('button', { type: 'submit', class: 'btn btn-primary btn-xl btn-block', text: t('submit') });
        const form = el('form', { class: 'card form-stack bf-phone-card' },
          v.is_double ? el('span', { class: 'pill pill-accent', text: t('bfDouble') }) : null,
          el('h1', { class: 'phone-prompt' }, ...formatBluffaloPromptNodes(asStr(v.prompt))),
          v.prompt_after ? el('p', { class: 'muted', text: asStr(v.prompt_after) }) : null,
          el('div', { class: 'field' }, el('label', { for: 'bf-in-1', text: t('bfBlank1') }), in1),
          in2 ? el('div', { class: 'field' }, el('label', { for: 'bf-in-2', text: t('bfBlank2') }), in2) : null,
          errBox,
          btn
        );
        const submit = () => {
          const text = in1.value.trim();
          const text2 = in2 ? in2.value.trim() : '';
          if (!text || (in2 && !text2)) {
            errBox.hidden = false;
            errBox.textContent = t('bfWriteTitle');
            (text ? in2 : in1).setAttribute('aria-invalid', 'true');
            (text ? in2 : in1).focus();
            return;
          }
          sendAction('submit', { text, text2 }, {
            btn,
            shakeTarget: form,
            onError: (data, msg) => {
              errBox.hidden = false;
              errBox.textContent = data.error === 'TRUTH_REJECTED' ? (msg || t('bfTruthRejected')) : msg;
              in1.setAttribute('aria-invalid', 'true');
              in1.focus();
            },
            onSuccess: () => { delete app.drafts[dk1]; delete app.drafts[dk2]; }
          });
        };
        bindImeEnter(in1, submit);
        if (in2) bindImeEnter(in2, submit);
        form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
        return form;
      }
      if (ph === 'vote') {
        const opts = asArr(v.options);
        const balancedCls = (opts.length === 5 || opts.length === 3) ? 'options-grid options-grid-balanced' : 'options-grid';
        if (isTv) {
          const bfCap = capCrowdGrid(opts, true, 12);
          return el('section', { class: 'card card-accent bf-studio' },
            isFinalRound ? buildSplashBanner('splash_04_final_round') : null,
            v.is_double ? el('span', { class: 'pill pill-accent', text: t('bfDouble') }) : null,
            el('div', { class: 'bf-monitor' },
              el('h1', { class: 'prompt-headline' }, ...formatBluffaloPromptNodes(asStr(v.prompt)))
            ),
            el('div', { class: `${balancedCls} bf-tiles-grid gs-stagger ${bfCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: bfCap.isCrowd ? 'true' : undefined } },
              bfCap.visible.map((o, idx) => el('div', { class: 'option-card bf-tile' },
                el('span', { class: 'bf-tile-letter', 'aria-hidden': 'true', text: String.fromCharCode(65 + (idx % 26)) }),
                el('p', { class: 'option-text', text: asStr(o.text) + (o.text2 ? ` / ${asStr(o.text2)}` : '') })
              )),
              bfCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${bfCap.overflow}` }) : null
            ),
            buildHostQuipBubble(gid, ph, st.round)
          );
        }
        if (me && me.submitted) return buildPhoneSubmittedCard();
        return el('section', { class: 'card bf-phone-card' },
          el('h1', { class: 'phone-prompt' }, ...formatBluffaloPromptNodes(asStr(v.prompt, t('bfVotePrompt')))),
          el('div', { class: 'options-stack' },
            opts.map((o, idx) => {
              const isMine = v.my_entry_id && o.id === v.my_entry_id;
              const liked = Boolean(app.likedIds[o.id]);
              const letter = String.fromCharCode(65 + (idx % 26));
              return el('div', { class: 'option-vote-row' },
                el('button', {
                  type: 'button',
                  class: 'btn btn-peri btn-vote-main',
                  disabled: Boolean(isMine || v.can_vote === false),
                  onClick: (e) => sendAction('vote', { choice: o.id }, { btn: e.currentTarget })
                },
                  el('span', { class: 'bf-tile-letter is-inline', 'aria-hidden': 'true', text: letter }),
                  asStr(o.text) + (o.text2 ? ` / ${asStr(o.text2)}` : '')
                ),
                el('button', {
                  type: 'button',
                  class: `btn ${liked ? 'btn-coral' : 'btn-ghost'} option-like-btn`,
                  disabled: Boolean(isMine || liked),
                  'aria-label': t('bfLike'),
                  text: liked ? '💖' : '🤍',
                  onClick: (e) => {
                    app.likedIds[o.id] = true;
                    e.currentTarget.className = 'btn btn-coral option-like-btn';
                    e.currentTarget.textContent = '💖';
                    e.currentTarget.disabled = true;
                    sendAction('like', { choice: o.id });
                  }
                })
              );
            })
          ),
          v.my_entry_id ? el('p', { class: 'small-note', text: t('bfNoVoteSelf') }) : null
        );
      }
      if (ph === 'reveal') {
        const opts = asArr(v.options);
        const balancedCls = (opts.length === 5 || opts.length === 3) ? 'options-grid options-grid-balanced' : 'options-grid';
        const bfRevCap = capCrowdGrid(opts, isTv, 12, (o) => Boolean(o.is_truth) || asArr(o.fooled_names).length > 0);
        return el('section', { class: 'card card-teal bf-studio' },
          el('div', { class: 'bf-monitor' },
            el('h1', { class: 'prompt-headline' }, ...formatBluffaloPromptNodes(asStr(v.prompt)))
          ),
          el('div', { class: 'badge-row' },
            el('span', { class: 'pill pill-lime bf-truth-ribbon', text: `${t('bfTruthBadge')}: ${asStr(v.truth_text)}${v.truth_text2 ? ' / ' + asStr(v.truth_text2) : ''}` })
          ),
          el('div', { class: `${balancedCls} bf-tiles-grid gs-stagger ${bfRevCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: bfRevCap.isCrowd ? 'true' : undefined } },
            bfRevCap.visible.map((o, idx) => {
              const fooledCount = asArr(o.fooled_names).length;
              const ptsPill = el('span', { class: 'pill pill-amber', text: `+${asNum(o.points)}` });
              if (isTv && asNum(o.points) > 0) animateScoreTick(ptsPill, asNum(o.points), '+');
              return el('div', { class: `option-card bf-tile ${o.is_truth ? 'is-truth gs-tile-flip as-stamp' : 'as-card-rise'}` },
                el('span', { class: 'bf-tile-letter', 'aria-hidden': 'true', text: String.fromCharCode(65 + (idx % 26)) }),
                !o.is_truth && fooledCount > 0 ? el('span', { class: 'bf-fooled-stamp', text: app.lang === 'es' ? '¡ENGAÑÓ!' : 'FOOLED!' }) : null,
                el('p', { class: 'option-text', text: asStr(o.text) + (o.text2 ? ` / ${asStr(o.text2)}` : '') }),
                el('div', { class: 'badge-row' },
                  o.is_truth
                    ? el('span', { class: 'pill pill-lime bf-truth-ribbon', text: t('bfTruthBadge') })
                    : el('span', { class: 'pill pill-accent', text: asStr(o.owner_name, 'House') }),
                  asNum(o.likes) > 0 ? el('span', { class: 'pill pill-ghost bf-heart-tag', text: `♥ ${asNum(o.likes)}` }) : null,
                  ptsPill
                ),
                fooledCount
                  ? el('p', { class: 'small-note bf-meta-note', text: t(o.is_truth ? 'bfFoundBy' : 'bfFooled', { names: asArr(o.fooled_names).join(', ') }) })
                  : null
              );
            }),
            bfRevCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${bfRevCap.overflow}` }) : null
          ),
          isTv ? buildHostQuipBubble(gid, ph, st.round) : null
        );
      }
    }

    /* ---- 3. DOODLE DUEL ---- */
    if (gid === 'doodle_duel') {
      if (ph === 'draw_champ' || ph === 'draw_challenger') {
        if (isTv) {
          const msg = v.stage === 'challenger' || ph === 'draw_challenger' ? t('ddStageChallenger') : t('ddStageChamp');
          return el('div', { class: 'dd-ring' },
            buildWaitingProgress(asNum(v.done_count), asNum(v.total_count, asArr(st.players).length), msg, st.players, { gid, ph, round: st.round })
          );
        }
        if (me && me.submitted) return buildPhoneSubmittedCard();
        const isCh = ph === 'draw_challenger' || v.role === 'challenger';
        const dk = `dd_${st.round}_${ph}_${v.swapped ? 1 : 0}`;
        const draw = createDrawingWidget(dk);
        const nameKey = `ddname_${st.round}_${ph}`;
        const nameIn = el('input', {
          type: 'text',
          id: 'dd-name-in',
          maxlength: 40,
          autocomplete: 'off',
          value: app.drafts[nameKey] || '',
          placeholder: t('ddFighterPlaceholder'),
          onInput: (e) => { app.drafts[nameKey] = e.target.value; }
        });
        const btn = el('button', { type: 'submit', class: 'btn btn-primary btn-xl btn-block', text: t('submit') });
        const form = el('form', { class: 'card form-stack dd-ring' },
          el('div', { class: 'badge-row' },
            el('span', { class: `pill ${isCh ? 'pill-coral' : 'pill-teal'} dd-corner-tag`, text: (isCh ? t('ddChallengerRole') : t('ddChampRole')).toUpperCase() }),
            v.swapped ? el('span', { class: 'pill pill-amber', text: t('ddSwapped') }) : null
          ),
          el('h1', { class: 'phone-prompt', text: asStr(v.title, t('ddDrawTitle')) }),
          v.subtitle ? el('p', { class: 'muted', text: asStr(v.subtitle) }) : null,
          isCh && v.can_swap && !v.swapped
            ? el('button', {
              type: 'button',
              class: 'btn btn-amber btn-chip',
              text: `🔄 ${t('ddSwapBtn')}`,
              onClick: (e) => sendAction('swap', {}, { btn: e.currentTarget })
            })
            : null,
          draw.el,
          el('div', { class: 'field' }, el('label', { for: 'dd-name-in', text: t('ddFighterName') }), nameIn),
          btn
        );
        const submit = () => {
          sendAction('submit', { name: nameIn.value.trim() || t('ddFighterPlaceholder'), drawing: draw.getJson() }, {
            btn,
            onSuccess: () => { delete app.drafts[nameKey]; delete app.drawingDrafts[dk]; }
          });
        };
        bindImeEnter(nameIn, submit);
        form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
        return form;
      }
      if (ph === 'vote') {
        const ch = v.champ || {};
        const cr = v.challenger || {};
        if (!isTv && me && me.submitted) return buildPhoneSubmittedCard();
        if (!isTv && v.can_vote === false) return el('section', { class: 'card center-stage dd-ring' }, el('div', { class: 'big-emoji', text: '⚔️' }), el('h2', { class: 'phone-prompt', text: t('qcNoVote') }));
        return el('section', { class: 'card card-accent dd-ring' },
          el('div', { class: 'badge-row', style: { justifyContent: 'center' } },
            buildComicBurstSvg(app.lang === 'es' ? '¡PUM!' : 'POW!', 'pow'),
            el('span', { class: 'pill pill-amber', text: app.lang === 'es' ? 'ARENA CÓMIC' : 'COMIC ARENA' }),
            buildComicBurstSvg(app.lang === 'es' ? '¡ZAS!' : 'ZAP!', 'zap')
          ),
          el('h1', { class: 'prompt-headline dd-title-banner', text: asStr(v.title, t('ddVotePrompt')) }),
          el('div', { class: 'duel-grid dd-matchup' },
            el('div', { class: 'option-card dd-corner-champ' },
              el('span', { class: 'pill pill-teal dd-corner-tag', text: app.lang === 'es' ? 'CAMPEÓN' : 'CHAMPION' }),
              el('h2', { class: 'section-title', text: asStr(ch.name, 'Champ') }),
              renderDrawingCanvas(ch.drawing, asStr(ch.name)),
              !isTv ? el('button', { type: 'button', class: 'btn btn-teal btn-xl btn-block', text: t('voteFor', { name: asStr(ch.name, t('ddChampRole')) }), onClick: (e) => sendAction('vote', { choice: 'champ' }, { btn: e.currentTarget }) }) : null
            ),
            buildVsBoltSvg('VS'),
            el('div', { class: 'option-card dd-corner-challenger' },
              el('span', { class: 'pill pill-coral dd-corner-tag', text: app.lang === 'es' ? 'RETADOR' : 'CHALLENGER' }),
              el('h2', { class: 'section-title', text: asStr(cr.name, 'Challenger') }),
              renderDrawingCanvas(cr.drawing, asStr(cr.name)),
              !isTv ? el('button', { type: 'button', class: 'btn btn-coral btn-xl btn-block', text: t('voteFor', { name: asStr(cr.name, t('ddChallengerRole')) }), onClick: (e) => sendAction('vote', { choice: 'challenger' }, { btn: e.currentTarget }) }) : null
            )
          ),
          isTv ? buildHostQuipBubble(gid, ph, st.round) : null
        );
      }
      if (ph === 'reveal') {
        const ch = v.champ || {};
        const cr = v.challenger || {};
        const cVotes = asNum(ch.votes);
        const crVotes = asNum(cr.votes);
        const totalVotes = Math.max(1, cVotes + crVotes);
        const cPct = Math.round((cVotes / totalVotes) * 100);
        const crPct = Math.round((crVotes / totalVotes) * 100);
        const cWin = cVotes >= crVotes;
        const isTie = isDoodleDuelTie(v);
        const ddSplash = isTv
          ? (v.underdog_won ? buildSplashBanner('splash_03_plot_twist') : (isTie ? buildSplashBanner('splash_02_tie_breaker') : null))
          : null;
        const cPts = el('span', { class: 'pill pill-teal dd-corner-tag', text: `${app.lang === 'es' ? 'CAMPEÓN' : 'CHAMPION'} · +${asNum(ch.points)}` });
        const crPts = el('span', { class: 'pill pill-coral dd-corner-tag', text: `${app.lang === 'es' ? 'RETADOR' : 'CHALLENGER'} · +${asNum(cr.points)}` });
        if (isTv && asNum(ch.points) > 0) animateScoreTick(cPts, asNum(ch.points), `${app.lang === 'es' ? 'CAMPEÓN' : 'CHAMPION'} · +`);
        if (isTv && asNum(cr.points) > 0) animateScoreTick(crPts, asNum(cr.points), `${app.lang === 'es' ? 'RETADOR' : 'CHALLENGER'} · +`);
        return el('section', { class: 'card card-amber dd-ring' },
          ddSplash,
          el('div', { class: 'badge-row', style: { justifyContent: 'center' } },
            !isTie ? buildComicBurstSvg(app.lang === 'es' ? '¡KO!' : 'KO!', 'ko') : buildComicBurstSvg(app.lang === 'es' ? '¡ZAS!' : 'ZAP!', 'zap'),
            v.underdog_won ? el('span', { class: 'pill pill-coral dd-underdog-stamp', text: app.lang === 'es' ? '¡NUEVO CAMPEÓN!' : 'NEW CHAMP!' }) : null,
            v.underdog_won ? el('span', { class: 'pill pill-amber', text: `🔥 ${t('ddUnderdog')}` }) : null
          ),
          el('h1', { class: 'prompt-headline dd-title-banner', text: asStr(v.title) }),
          el('div', { class: 'duel-grid dd-matchup' },
            el('div', { class: `option-card dd-corner-champ ${cWin ? 'is-winner' : ''}` },
              cWin && !isTie ? buildComicBurstSvg(app.lang === 'es' ? '¡PUM!' : 'POW!', 'pow', 'dd-card-burst') : null,
              cPts,
              el('h2', { class: 'section-title', text: asStr(ch.name) }),
              renderDrawingCanvas(ch.drawing, asStr(ch.name)),
              el('div', { class: 'gs-meter-bar dd-vote-bar', 'aria-label': `${cPct}%` },
                el('div', { class: `gs-meter-fill dd-vote-fill ${cWin ? 'is-win' : ''}`, style: { inlineSize: `${cPct}%`, '--meter-pct': `${cPct}%` } }),
                el('span', { class: 'gs-meter-label qc-vote-pct', text: `${cPct}%` })
              ),
              el('p', { class: 'subtitle', text: `${t('ddArtist', { name: asStr(ch.artist, '?') })} · ${cVotes === 1 ? t('voteSingle') : t('votesCount', { n: cVotes })}` })
            ),
            buildVsBoltSvg('VS'),
            el('div', { class: `option-card dd-corner-challenger ${!cWin ? 'is-winner' : ''}` },
              !cWin && !isTie ? buildComicBurstSvg(app.lang === 'es' ? '¡KO!' : 'KO!', 'ko', 'dd-card-burst') : null,
              crPts,
              el('h2', { class: 'section-title', text: asStr(cr.name) }),
              renderDrawingCanvas(cr.drawing, asStr(cr.name)),
              el('div', { class: 'gs-meter-bar dd-vote-bar', 'aria-label': `${crPct}%` },
                el('div', { class: `gs-meter-fill dd-vote-fill ${!cWin ? 'is-win' : ''}`, style: { inlineSize: `${crPct}%`, '--meter-pct': `${crPct}%` } }),
                el('span', { class: 'gs-meter-label qc-vote-pct', text: `${crPct}%` })
              ),
              el('p', { class: 'subtitle', text: `${t('ddArtist', { name: asStr(cr.artist, '?') })} · ${crVotes === 1 ? t('voteSingle') : t('votesCount', { n: crVotes })}` })
            )
          ),
          isTv ? buildHostQuipBubble(gid, ph, st.round) : null
        );
      }
    }

    /* ---- 4. VIBE SCALE ---- */
    if (gid === 'vibe_scale') {
      const maxS = asNum(v.max_scale, 10);
      const minS = maxS === 100 ? 0 : 1;
      if (ph === 'create') {
        if (isTv) {
          return el('div', { class: 'vs-lab' },
            buildWaitingProgress(asArr(st.players).filter((p) => p.submitted).length, asArr(st.players).length, t('vsWriteClue'), st.players, { gid, ph, round: st.round })
          );
        }
        if (me && me.submitted) return buildPhoneSubmittedCard();
        const isDraw = v.mode === 'draw';
        const dk = `vs_${st.round}`;
        const draw = isDraw ? createDrawingWidget(dk) : null;
        const textIn = !isDraw ? el('input', {
          type: 'text',
          id: 'vs-clue-in',
          maxlength: 100,
          autocomplete: 'off',
          value: app.drafts[dk] || '',
          placeholder: t('vsClueLabel'),
          onInput: (e) => { app.drafts[dk] = e.target.value; }
        }) : null;
        const btn = el('button', { type: 'submit', class: 'btn btn-primary btn-xl btn-block', text: t('submit') });
        const targetVal = asNum(v.target);
        const form = el('form', { class: 'card form-stack vs-lab vs-clipboard' },
          el('div', { class: 'vs-dial-wrap' },
            buildVibeDialSvg(targetVal, minS, maxS),
            el('div', { class: 'target-dial vs-meter-target' },
              el('span', { class: 'pill pill-amber', text: t('vsSecretTarget') }),
              el('div', { class: 'target-dial-num', text: `${targetVal}${maxS === 100 ? '%' : ` / ${maxS}`}` })
            )
          ),
          el('h1', { class: 'phone-prompt', text: asStr(v.prompt) }),
          el('div', { class: 'vibe-ends' }, el('span', { text: `◀\u00A0${asStr(v.low_label)}` }), el('span', { text: `${asStr(v.high_label)}\u00A0▶` })),
          isDraw ? draw.el : el('div', { class: 'field' }, el('label', { for: 'vs-clue-in', text: t('vsWriteClue') }), textIn),
          btn
        );
        const submit = () => {
          sendAction('submit', { text: textIn ? textIn.value.trim() : '', drawing: draw ? draw.getJson() : '' }, {
            btn,
            onSuccess: () => { delete app.drafts[dk]; delete app.drawingDrafts[dk]; }
          });
        };
        if (textIn) bindImeEnter(textIn, submit);
        form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
        return form;
      }
      if (ph === 'guess') {
        const clueNode = v.mode === 'draw'
          ? el('div', { class: 'vs-specimen' }, renderDrawingCanvas(v.clue_drawing, asStr(v.prompt)))
          : el('div', { class: 'option-card card-teal vs-specimen', style: { textAlign: 'center' } }, el('p', { class: 'prompt-headline', text: asStr(v.clue_text) }));
        const mid = Math.round((minS + maxS) / 2);
        if (isTv) {
          return el('section', { class: 'card card-accent vs-lab vs-clipboard' },
            el('span', { class: 'pill pill-teal', text: t('vsAuthorBy', { name: asStr(v.author_name, '?') }) }),
            el('h1', { class: 'prompt-headline', text: asStr(v.prompt) }),
            clueNode,
            el('div', { class: 'vs-dial-wrap' }, buildVibeDialSvg(mid, minS, maxS)),
            el('div', { class: 'vibe-ends' }, el('span', { text: `◀\u00A0${asStr(v.low_label)} (${minS})` }), el('span', { text: `${asStr(v.high_label)} (${maxS})\u00A0▶` })),
            buildHostQuipBubble(gid, ph, st.round)
          );
        }
        if (me && me.submitted) return buildPhoneSubmittedCard();
        if (v.is_author) return el('section', { class: 'card center-stage vs-lab vs-clipboard' }, el('div', { class: 'big-emoji', text: '🤫' }), el('h2', { class: 'phone-prompt', text: t('vsAuthorWait') }), clueNode);
        const sk = `vsg_${st.round}_${v.cursor ?? 0}`;
        const initVal = app.drafts[sk] !== undefined ? Number(app.drafts[sk]) : mid;
        const readout = el('div', { class: 'vibe-slider-readout', text: `${initVal}${maxS === 100 ? '%' : ''}` });
        const dialSvg = buildVibeDialSvg(initVal, minS, maxS);
        const slider = el('input', {
          type: 'range',
          id: 'vs-slider',
          class: 'vibe-slider',
          min: minS,
          max: maxS,
          value: initVal,
          onInput: (e) => {
            app.drafts[sk] = e.target.value;
            readout.textContent = `${e.target.value}${maxS === 100 ? '%' : ''}`;
            updateVibeDialNeedle(dialSvg, Number(e.target.value), minS, maxS);
          }
        });
        return el('section', { class: 'card form-stack vs-lab vs-clipboard' },
          el('h1', { class: 'phone-prompt', text: asStr(v.prompt) }),
          clueNode,
          el('label', { for: 'vs-slider', class: 'field-label', text: t('vsGuessTitle') }),
          el('div', { class: 'vs-dial-wrap' }, dialSvg, readout),
          slider,
          el('div', { class: 'vibe-ends' }, el('span', { text: `${minS}: ${asStr(v.low_label)}` }), el('span', { text: `${maxS}: ${asStr(v.high_label)}` })),
          el('button', {
            type: 'button',
            class: 'btn btn-teal btn-xl btn-block',
            text: t('vsLockGuess'),
            onClick: (e) => sendAction('guess', { value: Number(slider.value) }, { btn: e.currentTarget, onSuccess: () => { delete app.drafts[sk]; } })
          })
        );
      }
      if (ph === 'reveal') {
        const span = Math.max(1, maxS - minS);
        const toPct = (val) => 4 + (Math.max(minS, Math.min(maxS, val)) - minS) / span * 92;
        const guesses = asArr(v.guesses);
        const targetVal = asNum(v.target);
        const targetPct = toPct(targetVal);
        const targetEdge = targetPct <= 14 ? ' pin-edge-left' : (targetPct >= 86 ? ' pin-edge-right' : '');
        const minGap = isTv ? 20 : 34;
        const rowLastPct = [];
        const placedGuesses = guesses
          .map((g) => ({ g, pct: toPct(asNum(g.value)) }))
          .sort((a, b) => a.pct - b.pct)
          .map(({ g, pct }) => {
            let row = rowLastPct.findIndex((last) => pct - last >= minGap);
            if (row === -1) {
              row = rowLastPct.length;
              rowLastPct.push(pct);
            } else {
              rowLastPct[row] = pct;
            }
            const edgeCls = pct <= 14 ? ' pin-edge-left' : (pct >= 86 ? ' pin-edge-right' : '');
            return { g, pct, row, edgeCls };
          });
        const rowCount = Math.max(1, rowLastPct.length);
        const vsSorted = [...guesses].sort((a, b) => asNum(b.points) - asNum(a.points));
        const vsCap = capCrowdGrid(vsSorted, isTv, 12);
        return el('section', { class: 'card card-amber vs-lab vs-clipboard' },
          el('div', { class: 'badge-row' },
            el('span', { class: 'pill pill-amber', text: t('vsTargetWas', { n: `${targetVal}${maxS === 100 ? '%' : ''}` }) }),
            el('span', { class: 'pill pill-teal', text: t('vsAuthorBonus', { n: asNum(v.author_bonus) }) })
          ),
          el('h1', { class: 'prompt-headline', text: asStr(v.prompt) }),
          el('div', { class: 'vs-dial-wrap' }, buildVibeDialSvg(targetVal, minS, maxS, targetVal)),
          el('div', { class: 'vs-specimen' },
            v.mode === 'draw' ? renderDrawingCanvas(v.clue_drawing, asStr(v.prompt)) : el('p', { class: 'section-title', text: `“${asStr(v.clue_text)}”` })
          ),
          el('div', { class: 'spectrum-wrap', style: { paddingBlockEnd: `${2.4 + Math.min(rowCount, 4) * 2.15}rem` } },
            el('div', { class: 'spectrum-track' },
              el('div', { class: `spectrum-pin spectrum-pin-target${targetEdge}`, style: { insetInlineStart: `${targetPct}%` } },
                el('span', { class: 'pin-tag', text: `★ ${targetVal}` }),
                el('span', { class: 'pin-dot' })
              ),
              ...placedGuesses.slice(0, isTv && guesses.length > 8 ? 12 : placedGuesses.length).map(({ g, pct, row, edgeCls }) =>
                el('div', { class: `spectrum-pin spectrum-pin-guess${edgeCls}`, style: { insetInlineStart: `${pct}%` } },
                  el('span', { class: 'pin-dot' }),
                  el('span', { class: 'pin-tag', style: { transform: `translateY(${2.05 + (isTv && guesses.length > 8 ? row % 4 : row) * 2.15}rem)` }, text: `${asStr(g.player_name)} (${asNum(g.value)})` })
                )
              )
            )
          ),
          el('div', { class: 'vibe-ends' }, el('span', { text: asStr(v.low_label) }), el('span', { text: asStr(v.high_label) })),
          el('ol', { class: `standings-list ${vsCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: vsCap.isCrowd ? 'true' : undefined } },
            vsCap.visible.map((g) => el('li', { class: 'standing-row' },
              el('span', { class: 'standing-name', text: `${asStr(g.player_name)} → ${asNum(g.value)}` }),
              el('span', { class: 'standing-score', text: `+${asNum(g.points)}` })
            )),
            vsCap.overflow > 0 ? el('li', { class: 'crowd-more-pill', text: `+${vsCap.overflow}` }) : null
          ),
          isTv ? buildHostQuipBubble(gid, ph, st.round) : null
        );
      }
    }

    /* ---- 5. SLIDE SABOTAGE ---- */
    if (gid === 'slide_sabotage') {
      if (ph === 'pick_title') {
        const titles = asArr(v.titles);
        if (isTv || !v.is_presenter) {
          return el('section', { class: 'card card-accent center-stage ss-projector' },
            el('div', { class: 'big-emoji', text: '🎤' }),
            el('h1', { class: 'stage-title', text: t('ssWaitTitle', { name: asStr(v.presenter_name, '?') }) }),
            isTv ? buildHostQuipBubble(gid, ph, st.round) : null
          );
        }
        return el('section', { class: 'card ss-booth-card' },
          el('span', { class: 'pill pill-amber', text: t('ssPresenterRole') }),
          el('h1', { class: 'phone-prompt', text: t('ssPickTitle') }),
          el('div', { class: 'options-stack' },
            titles.map((ttl, i) => el('button', {
              type: 'button',
              class: 'btn btn-peri btn-xl btn-block',
              text: asStr(ttl),
              onClick: (e) => sendAction('pick_title', { title_idx: i }, { btn: e.currentTarget })
            }))
          )
        );
      }
      if (ph === 'present') {
        const cs = v.current_slide || {};
        preloadSlideChoices(st, v);
        const activeVisualIdx = resolveSlideVisualIdx(v);
        const activeSlideCard = getSlideCardForChoice(st, v, activeVisualIdx);
        const hasSlideImg = Boolean(activeSlideCard && activeSlideCard.url);
        const slideAlt = activeSlideCard
          ? (app.lang === 'es' ? asStr(activeSlideCard.caption_es) : asStr(activeSlideCard.caption_en))
          : '';
        const cheersNum = asNum(v.cheers);
        const groansNum = asNum(v.groans);
        const deckCard = el('div', { class: `slide-deck ss-projector ${hasSlideImg ? 'has-slide-art' : ''}` },
          el('div', { id: 'ss-slide-motif', style: { position: 'absolute', inset: '0' } }, buildMotifSvg(cs.motif)),
          el('span', { class: 'ss-laser-dot', 'aria-hidden': 'true' }),
          el('div', { class: 'badge-row', style: { position: 'relative', zIndex: '1', justifyContent: 'space-between' } },
            el('span', { class: 'pill pill-amber pill-wrap', text: asStr(v.talk_title) }),
            el('span', { class: 'pill pill-ghost', text: t('ssSlideNum', { n: asNum(v.slide_num, 1), t: asNum(v.total_slides, 3) }) })
          ),
          el('div', { class: 'slide-content' },
            el('div', { class: 'slide-art-frame', id: 'ss-slide-art-frame', hidden: !hasSlideImg },
              el('img', {
                id: 'ss-slide-art',
                class: 'slide-art-img',
                src: hasSlideImg ? activeSlideCard.url : false,
                alt: slideAlt,
                fetchpriority: 'high',
                decoding: 'sync',
                hidden: !hasSlideImg
              })
            ),
            el('div', { class: 'slide-emoji', id: 'ss-slide-emoji', hidden: hasSlideImg, text: asStr(cs.emoji, '📊') }),
            el('div', { class: 'slide-caption', id: 'ss-slide-caption', text: asStr(cs.caption) })
          ),
          el('div', { class: 'ss-slide-footer', style: { position: 'relative', zIndex: '1' } },
            el('div', { class: 'reaction-strip' },
              el('span', { class: 'reaction-pill', id: 'ss-cheers', dataset: { count: String(cheersNum) }, text: `🎉 ${cheersNum}` }),
              el('span', { class: 'reaction-pill', id: 'ss-groans', dataset: { count: String(groansNum) }, text: `😬 ${groansNum}` })
            )
          )
        );

        if (isTv) {
          return el('section', { class: 'form-stack' },
            deckCard,
            el('div', { class: 'badge-row', style: { justifyContent: 'center' } },
              el('span', { class: 'pill pill-teal', text: `🎤 ${asStr(v.presenter_name)}` }),
              el('span', { class: 'pill pill-coral', text: `😈 ${asStr(v.assistant_name)}` })
            ),
            buildHostQuipBubble(gid, ph, st.round)
          );
        }
        if (v.is_assistant) {
          return el('section', { class: 'form-stack' },
            el('span', { class: 'pill pill-coral', text: t('ssAssistantRole') }),
            deckCard,
            el('div', { class: 'card ss-booth-card' },
              el('h2', { class: 'section-title', text: t('ssNextSlideTitle') }),
              el('div', { class: 'options-stack' },
                asArr(v.slide_choices).map((sc) => el('button', {
                  type: 'button',
                  class: 'btn btn-secondary btn-block',
                  text: asStr(sc.caption),
                  onClick: () => sendAction('pick_slide', { idx: sc.idx })
                }))
              ),
              el('h2', { class: 'section-title', text: t('ssNextVisual') }),
              el('div', { class: 'slide-choices-grid', id: 'ss-visual-choices' },
                asArr(v.visual_choices).map((vc, idxPos) => {
                  const choiceIdx = vc.idx !== undefined ? asNum(vc.idx, idxPos) : idxPos;
                  const card = getSlideCardForChoice(st, v, choiceIdx);
                  const isSel = choiceIdx === activeVisualIdx;
                  const labelText = card
                    ? (app.lang === 'es' ? asStr(card.caption_es, asStr(vc.label)) : asStr(card.caption_en, asStr(vc.label)))
                    : asStr(vc.label);
                  return el('button', {
                    type: 'button',
                    class: `slide-choice-card as-press ${isSel ? 'is-selected' : ''}`,
                    dataset: { visualIdx: String(choiceIdx) },
                    'aria-pressed': isSel ? 'true' : 'false',
                    onClick: () => sendAction('pick_visual', { idx: choiceIdx })
                  },
                    card && card.url
                      ? el('img', { class: 'slide-choice-thumb', src: card.url, alt: '', decoding: 'sync' })
                      : el('span', { class: 'slide-choice-emoji', 'aria-hidden': 'true', text: asStr(vc.emoji, '🖼️') }),
                    el('span', { class: 'slide-choice-label', text: `${asStr(vc.emoji)} ${labelText}`.trim() })
                  );
                })
              ),
              el('button', { type: 'button', class: 'btn btn-amber btn-xl btn-block', text: t('ssNextSlideBtn'), onClick: (e) => sendAction('next_slide', {}, { btn: e.currentTarget }) })
            )
          );
        }
        if (v.is_presenter) {
          return el('section', { class: 'form-stack' },
            el('span', { class: 'pill pill-teal', text: t('ssPresenterRole') }),
            deckCard,
            el('p', { class: 'card center-stage phone-prompt ss-booth-card', text: t('ssPresenterCue') })
          );
        }
        return el('section', { class: 'form-stack' },
          el('span', { class: 'pill pill-peri', text: t('ssAudienceRole') }),
          deckCard,
          el('div', { class: 'btn-row ss-audience-paddles' },
            el('button', { type: 'button', class: 'btn btn-teal btn-xl', text: `🎉 ${t('ssCheer')}`, onClick: () => sendAction('react', { kind: 'cheer' }) }),
            el('button', { type: 'button', class: 'btn btn-coral btn-xl', text: `😬 ${t('ssGroan')}`, onClick: () => sendAction('react', { kind: 'groan' }) })
          )
        );
      }
      if (ph === 'awards') {
        if (!isTv && me && me.submitted) return buildPhoneSubmittedCard();
        return el('section', { class: 'card card-amber center-stage ss-projector' },
          el('h1', { class: 'prompt-headline', text: asStr(v.talk_title) }),
          el('div', { class: 'reaction-strip' },
            el('span', { class: 'reaction-pill', text: `🎉 ${asNum(v.cheers)}` }),
            el('span', { class: 'reaction-pill', text: `😬 ${asNum(v.groans)}` })
          ),
          el('h2', { class: 'section-title', text: t('ssAwardPrompt') }),
          !isTv && v.can_vote !== false ? el('div', { class: 'btn-row ss-audience-paddles', style: { inlineSize: '100%' } },
            el('button', { type: 'button', class: 'btn btn-teal btn-xl', text: t('ssVotePresenter', { name: asStr(v.presenter_name, '?') }), onClick: (e) => sendAction('vote_award', { choice: 'presenter' }, { btn: e.currentTarget }) }),
            el('button', { type: 'button', class: 'btn btn-coral btn-xl', text: t('ssVoteAssistant', { name: asStr(v.assistant_name, '?') }), onClick: (e) => sendAction('vote_award', { choice: 'assistant' }, { btn: e.currentTarget }) })
          ) : null,
          isTv ? buildHostQuipBubble(gid, ph, st.round) : null
        );
      }
    }

    /* ---- 6. CLUE BABBLE ---- */
    if (gid === 'clue_babble') {
      if (ph === 'describe') {
        const cluesList = el('ul', { class: 'clue-feed', id: 'cb-clues-list' },
          asArr(v.clues).length
            ? asArr(v.clues).map((c) => el('li', { class: 'feed-item cb-magnet-clue', text: asStr(c) }))
            : el('li', { class: 'muted', text: t('cbNoCluesYet') })
        );
        const guessesList = el('ul', { class: 'guess-feed', id: 'cb-guesses-list' },
          asArr(v.guesses).length
            ? asArr(v.guesses).map((g) => el('li', { class: 'feed-item feed-item-guess cb-sticky-guess', text: `${asStr(g.player_name)}: ${asStr(g.text)}` }))
            : el('li', { class: 'muted', text: t('cbNoGuessesYet') })
        );
        if (isTv) {
          return el('section', { class: 'card card-accent cb-board' },
            el('div', { class: 'badge-row' },
              el('span', { class: 'pill pill-teal', text: t('cbCategory', { cat: asStr(v.category) }) }),
              el('span', { class: 'pill pill-peri', text: `🎤 ${asStr(v.presenter_name)}` })
            ),
            el('div', { class: 'duel-grid' },
              el('div', { class: 'card' }, el('h2', { class: 'section-title', text: t('cbCluesTitle') }), cluesList),
              el('div', { class: 'card' }, el('h2', { class: 'section-title', text: t('cbGuessesTitle') }), guessesList)
            ),
            buildHostQuipBubble(gid, ph, st.round)
          );
        }
        if (v.is_presenter) {
          const preview = el('div', { class: 'secret-code-box', style: { fontSize: '1.1rem', letterSpacing: '0.02em' }, text: app.cbDraft || '…' });
          const updateDraft = (val) => { app.cbDraft = val.trim(); preview.textContent = app.cbDraft || '…'; };
          const insertPiece = (piece, isTpl) => {
            if (isTpl) {
              updateDraft(app.cbDraft ? `${app.cbDraft} ${piece}` : piece);
            } else if (/_{2,}/.test(app.cbDraft)) {
              updateDraft(app.cbDraft.replace(/_{2,}/, piece));
            } else {
              updateDraft(app.cbDraft ? `${app.cbDraft} ${piece}` : piece);
            }
          };
          return el('section', { class: 'form-stack cb-board' },
            el('div', { class: 'card card-amber center-stage cb-secret-card' },
              el('span', { class: 'pill pill-amber', text: t('cbSecretWord') }),
              el('h1', { class: 'stage-title', text: asStr(v.secret_word) }),
              el('p', { class: 'small-note', text: t('cbPresenterNote') })
            ),
            el('div', { class: 'card' },
              el('span', { class: 'field-label', text: t('cbPreview') }),
              preview,
              el('div', { class: 'btn-row' },
                el('button', {
                  type: 'button',
                  class: 'btn btn-teal',
                  text: t('cbSendClue'),
                  onClick: (e) => {
                    if (!app.cbDraft) return;
                    sendAction('add_clue', { text: app.cbDraft }, { btn: e.currentTarget, onSuccess: () => updateDraft('') });
                  }
                }),
                el('button', { type: 'button', class: 'btn btn-ghost', text: t('cbClearDraft'), onClick: () => updateDraft('') })
              ),
              el('span', { class: 'field-label', text: t('cbTemplates') }),
              el('div', { class: 'pill-picker' }, asArr(v.templates).map((tp) => el('button', { type: 'button', class: 'word-pill is-template', text: asStr(tp), onClick: () => insertPiece(asStr(tp), true) }))),
              el('span', { class: 'field-label', text: t('cbWordBank') }),
              el('div', { class: 'pill-picker cb-phone-magnets' }, asArr(v.word_bank).map((wb) => el('button', { type: 'button', class: 'word-pill', text: asStr(wb), onClick: () => insertPiece(asStr(wb), false) })))
            ),
            el('div', { class: 'card' }, el('h2', { class: 'section-title', text: t('cbCluesTitle') }), cluesList),
            el('div', { class: 'card' }, el('h2', { class: 'section-title', text: t('cbGuessesTitle') }), guessesList)
          );
        }
        // Guesser phone (NEVER displays secret_word)
        const dk = `cbg_${st.round}`;
        const guessIn = el('input', {
          type: 'text',
          id: 'cb-guess-in',
          maxlength: 60,
          autocomplete: 'off',
          value: app.drafts[dk] || '',
          placeholder: t('cbGuessLabel'),
          onInput: (e) => { app.drafts[dk] = e.target.value; }
        });
        const btn = el('button', { type: 'submit', class: 'btn btn-coral btn-xl btn-block', text: t('cbGuessBtn') });
        const submit = () => {
          const val = guessIn.value.trim();
          if (!val) return;
          sendAction('guess', { text: val }, { btn, onSuccess: () => { app.drafts[dk] = ''; guessIn.value = ''; } });
        };
        bindImeEnter(guessIn, submit);
        const form = el('form', { class: 'card form-stack', onSubmit: (e) => { e.preventDefault(); submit(); } },
          el('label', { for: 'cb-guess-in', class: 'field-label', text: t('cbGuessLabel') }),
          guessIn,
          btn
        );
        return el('section', { class: 'form-stack cb-board' },
          el('div', { class: 'card card-teal' },
            el('span', { class: 'pill pill-teal', text: t('cbCategory', { cat: asStr(v.category) }) }),
            el('h2', { class: 'section-title', text: t('cbCluesTitle') }),
            cluesList
          ),
          form,
          el('div', { class: 'card' }, el('h2', { class: 'section-title', text: t('cbGuessesTitle') }), guessesList)
        );
      }
      if (ph === 'reveal') {
        return el('section', { class: 'card card-amber center-stage cb-board' },
          el('span', { class: 'pill pill-amber', text: t('cbSecretWord') }),
          el('h1', { class: 'brand-display', text: asStr(v.secret_word) }),
          el('p', { class: 'prompt-headline', text: v.winner_name ? t('cbWinnerIs', { name: asStr(v.winner_name) }) : t('cbNoWinner') }),
          el('ul', { class: 'clue-feed', style: { inlineSize: '100%', maxInlineSize: '540px' } }, asArr(v.clues).map((c) => el('li', { class: 'feed-item cb-magnet-clue', text: asStr(c) }))),
          isTv ? buildHostQuipBubble(gid, ph, st.round) : null
        );
      }
    }

    /* ---- 7. FLEA MARKET ---- */
    if (gid === 'flea_market') {
      const lotLabel = (idx) => `${app.lang === 'es' ? 'LOTE' : 'LOT'} #${idx + 1}`;
      if (ph === 'shop') {
        if (isTv) {
          return el('div', { class: 'fm-auction' },
            buildWaitingProgress(asNum(v.done_count), asNum(v.total_count, asArr(st.players).length), t('fmShopStage'), st.players, { gid, ph, round: st.round })
          );
        }
        if (me && me.submitted) return buildPhoneSubmittedCard();
        return el('section', { class: 'form-stack fm-auction' },
          el('div', { class: 'badge-row' },
            el('span', { class: 'pill pill-amber', text: t('fmCash', { n: asNum(v.cash) }) }),
            v.haggled ? el('span', { class: 'pill pill-lime', text: t('fmHaggled') }) : null
          ),
          el('div', { class: 'market-grid' },
            asArr(v.items).map((it, i) => el('div', { class: 'market-card fm-lot-card' },
              el('span', { class: 'fm-lot-badge', text: lotLabel(i) }),
              buildFleaItemArt(it),
              el('p', { class: 'phone-prompt', text: asStr(it.desc) }),
              el('span', { class: `price-tag fm-tag ${v.haggled ? 'is-haggled' : ''}`, text: `$${asNum(it.price)}` }),
              el('div', { class: 'btn-row' },
                !v.haggled ? el('button', { type: 'button', class: 'btn btn-amber', text: t('fmHaggle'), onClick: (e) => sendAction('haggle', { idx: it.idx }, { btn: e.currentTarget }) }) : null,
                el('button', { type: 'button', class: 'btn btn-teal', text: t('fmBuy'), onClick: (e) => sendAction('buy', { idx: it.idx }, { btn: e.currentTarget }) })
              )
            ))
          )
        );
      }
      if (ph === 'pitch') {
        if (isTv) {
          return el('div', { class: 'fm-auction' },
            buildWaitingProgress(asNum(v.done_count), asNum(v.total_count, asArr(st.players).length), t('fmPitchStage'), st.players, { gid, ph, round: st.round })
          );
        }
        if (me && me.submitted) return buildPhoneSubmittedCard();
        const mi = v.my_item || {};
        const dkN = 'fm_n'; const dk1 = 'fm_1'; const dk2 = 'fm_2';
        const inN = el('input', { type: 'text', id: 'fm-name', maxlength: 50, value: app.drafts[dkN] || '', onInput: (e) => { app.drafts[dkN] = e.target.value; } });
        const in1 = el('input', { type: 'text', id: 'fm-f1', maxlength: 90, value: app.drafts[dk1] || '', onInput: (e) => { app.drafts[dk1] = e.target.value; } });
        const in2 = el('input', { type: 'text', id: 'fm-f2', maxlength: 90, value: app.drafts[dk2] || '', onInput: (e) => { app.drafts[dk2] = e.target.value; } });
        const btn = el('button', { type: 'submit', class: 'btn btn-primary btn-xl btn-block', text: t('submit') });
        const form = el('form', { class: 'card form-stack fm-auction', onSubmit: (e) => {
          e.preventDefault();
          sendAction('submit', { name: inN.value.trim(), fact1: in1.value.trim(), fact2: in2.value.trim() }, {
            btn, onSuccess: () => { delete app.drafts[dkN]; delete app.drafts[dk1]; delete app.drafts[dk2]; }
          });
        } },
          el('div', { class: 'market-card market-card-inline fm-lot-card' },
            el('span', { class: 'fm-lot-badge', text: lotLabel(0) }),
            buildFleaItemArt(mi, 'market-art-sm'),
            el('div', { class: 'market-card-meta' },
              el('p', { class: 'phone-prompt', text: asStr(mi.desc) }),
              el('span', { class: `price-tag fm-tag ${v.haggled ? 'is-haggled' : ''}`, text: `$${asNum(mi.price)}` })
            )
          ),
          el('h1', { class: 'section-title', text: t('fmPitchTitle') }),
          el('div', { class: 'field' }, el('label', { for: 'fm-name', text: t('fmItemName') }), inN),
          el('div', { class: 'field' }, el('label', { for: 'fm-f1', text: asStr(mi.q1, t('fmFact1')) }), in1),
          el('div', { class: 'field' }, el('label', { for: 'fm-f2', text: asStr(mi.q2, t('fmFact2')) }), in2),
          btn
        );
        return form;
      }
      if (ph === 'vote') {
        if (!isTv && me && me.submitted) return buildPhoneSubmittedCard();
        const fmVoteCap = capCrowdGrid(asArr(v.items), isTv, 12);
        return el('section', { class: 'card card-accent fm-auction' },
          el('div', { class: 'badge-row', style: { justifyContent: 'center' } },
            el('span', { class: 'pill pill-amber fm-awning-ribbon', text: `🎪 ${t('fmAwningUpTo')}` })
          ),
          el('h1', { class: 'prompt-headline', text: t('fmVotePrompt') }),
          el('div', { class: `market-grid ${fmVoteCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: fmVoteCap.isCrowd ? 'true' : undefined } },
            fmVoteCap.visible.map((it, i) => {
              const isMine = v.my_entry_id && it.id === v.my_entry_id;
              return el('div', { class: 'market-card fm-lot-card' },
                el('span', { class: 'fm-lot-badge', text: lotLabel(i) }),
                buildFleaItemArt(it),
                el('h2', { class: 'section-title', text: asStr(it.name) }),
                el('p', { class: 'small-note', text: asStr(it.desc) }),
                it.fact1 ? el('p', { class: 'feed-item', text: asStr(it.fact1) }) : null,
                it.fact2 ? el('p', { class: 'feed-item', text: asStr(it.fact2) }) : null,
                el('span', { class: `price-tag fm-tag ${it.haggled || v.haggled ? 'is-haggled' : ''}`, text: `$${asNum(it.price)}` }),
                !isTv ? el('button', {
                  type: 'button',
                  class: 'btn btn-teal btn-block',
                  disabled: Boolean(isMine || v.can_vote === false),
                  text: t('voteBtn'),
                  onClick: (e) => sendAction('vote', { choice: it.id }, { btn: e.currentTarget })
                }) : null
              );
            }),
            fmVoteCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${fmVoteCap.overflow}` }) : null
          ),
          isTv ? buildHostQuipBubble(gid, ph, st.round) : null
        );
      }
      if (ph === 'reveal') {
        const fmRevCap = capCrowdGrid(asArr(v.items), isTv, 12);
        return el('section', { class: 'card card-amber fm-auction' },
          el('h1', { class: 'prompt-headline', text: t('fmRevealTitle') }),
          el('div', { class: `market-grid ${fmRevCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: fmRevCap.isCrowd ? 'true' : undefined } },
            fmRevCap.visible.map((it, i) => {
              const votes = asNum(it.votes);
              const multVal = asNum(it.mult, votes >= 3 ? 3 : (votes >= 1 ? 2 : 1));
              return el('div', { class: 'market-card fm-lot-card is-sold' },
                el('span', { class: 'fm-lot-badge', text: lotLabel(i) }),
                el('span', { class: `fm-multiplier-badge fm-mult-ribbon is-x${Math.min(3, Math.max(1, multVal))}`, text: `×${multVal}` }),
                el('span', { class: 'fm-sold-stamp', text: app.lang === 'es' ? '¡VENDIDO!' : 'SOLD!' }),
                buildFleaItemArt(it),
                el('h2', { class: 'section-title', text: asStr(it.name) }),
                el('span', { class: 'pill pill-teal', text: asStr(it.owner_name, '?') }),
                el('p', { class: 'small-note', text: `${t('fmBasePrice', { n: asNum(it.base_price) })} → ${t('fmValue', { n: asNum(it.final_value) })}` }),
                el('span', { class: `price-tag fm-tag ${it.haggled || v.haggled ? 'is-haggled' : ''}`, text: t('fmProfit', { n: `${asNum(it.profit) >= 0 ? '+' : ''}${asNum(it.profit)}` }) }),
                el('span', { class: 'pill pill-ghost', text: votes === 1 ? t('voteSingle') : t('votesCount', { n: votes }) })
              );
            }),
            fmRevCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${fmRevCap.overflow}` }) : null
          ),
          isTv ? buildHostQuipBubble(gid, ph, st.round) : null
        );
      }
    }

    /* ---- 8. HOUSEMATE CHAOS ---- */
    if (gid === 'housemate_chaos') {
      const buildHcRecBar = (ep) => el('div', { class: 'hc-rec-bar', 'aria-hidden': 'true' },
        el('span', { class: 'hc-rec-live' },
          el('span', { class: 'hc-rec-dot' }),
          ' REC'
        ),
        el('span', { class: 'hc-rec-ep', text: `${app.lang === 'es' ? 'EPISODIO' : 'EPISODE'} ${asNum(ep, 1)}` })
      );
      if (ph === 'write') {
        if (isTv) {
          return el('section', { class: 'card card-coral center-stage hc-cam' },
            buildHcRecBar(v.episode),
            el('span', { class: 'pill pill-coral', text: t('hcEpisode', { e: asNum(v.episode, 1) }) }),
            el('h1', { class: 'prompt-headline', text: asStr(v.prompt) }),
            buildWaitingProgress(asNum(v.done_count), asNum(v.total_count, asArr(st.players).length), t('hcEpisode', { e: asNum(v.episode, 1) }), st.players, { gid, ph, round: v.episode ?? st.round })
          );
        }
        if (me && me.submitted) return buildPhoneSubmittedCard();
        const dk = `hc_${v.episode ?? st.round}`;
        const ta = el('textarea', { id: 'hc-text', maxlength: 220, value: app.drafts[dk] || '', onInput: (e) => { app.drafts[dk] = e.target.value; } });
        const btn = el('button', { type: 'submit', class: 'btn btn-coral btn-xl btn-block', text: t('submit') });
        const submit = () => {
          const val = ta.value.trim();
          if (!val) return;
          sendAction('submit', { text: val }, { btn, onSuccess: () => { delete app.drafts[dk]; } });
        };
        bindImeEnter(ta, submit);
        const hmIdentity = me || (app.session && app.session.player_id);
        const hmPortrait = buildHousematePortrait(hmIdentity);
        const hmMeta = getHousemateMeta(hmIdentity);
        return el('form', { class: 'card form-stack hc-cam hc-confessional', onSubmit: (e) => { e.preventDefault(); submit(); } },
          buildHcRecBar(v.episode),
          el('div', { class: 'housemate-trait-card' },
            hmPortrait,
            el('div', { class: 'housemate-trait-info' },
              el('div', { class: 'badge-row' },
                el('span', { class: 'pill pill-coral', text: t('hcEpisode', { e: asNum(v.episode, 1) }) }),
                hmMeta ? el('span', { class: 'pill pill-ghost pill-wrap', text: app.lang === 'es' ? asStr(hmMeta.role_es) : asStr(hmMeta.role_en) }) : null
              ),
              el('span', { class: 'pill pill-amber pill-wrap', text: `${t('hcYourTrait')}: ${asStr(v.my_trait)}` }),
              v.my_trait_rule ? el('p', { class: 'feed-item feed-item-warn', text: asStr(v.my_trait_rule) }) : null,
              v.my_comeback ? el('p', { class: 'small-note', text: `${t('hcComeback')}: ${asStr(v.my_comeback)}` }) : null
            )
          ),
          el('h1', { class: 'phone-prompt', text: asStr(v.prompt) }),
          el('label', { for: 'hc-text', text: t('hcWriteLabel') }),
          ta,
          btn
        );
      }
      if (ph === 'vote') {
        if (!isTv && me && me.submitted) return buildPhoneSubmittedCard();
        const hcCap = capCrowdGrid(asArr(v.entries), isTv, 12);
        return el('section', { class: 'card card-coral hc-cam' },
          buildHcRecBar(v.episode),
          el('span', { class: 'pill pill-coral', text: t('hcEpisode', { e: asNum(v.episode, 1) }) }),
          el('h1', { class: 'prompt-headline', text: asStr(v.prompt) }),
          el('div', { class: `options-grid ${hcCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: hcCap.isCrowd ? 'true' : undefined } },
            hcCap.visible.map((e) => {
              const isSelf = app.session && e.player_id === app.session.player_id;
              const entryPortrait = buildHousematePortrait(e.player_id || e.player_name, 'housemate-art-sm');
              return el('div', { class: 'option-card hc-confessional' },
                el('div', { class: 'housemate-entry-head' },
                  entryPortrait,
                  el('span', { class: 'pill pill-peri', text: asStr(e.player_name) })
                ),
                el('p', { class: 'option-text', text: asStr(e.text) }),
                e.comeback ? el('p', { class: 'small-note', text: `“${asStr(e.comeback)}”` }) : null,
                !isTv && !isSelf ? el('div', { class: 'btn-row' },
                  el('button', { type: 'button', class: 'btn btn-coral hc-voteout-btn', disabled: v.can_vote === false, text: t('hcVoteOut'), onClick: (ev) => sendAction('vote', { choice: e.player_id }, { btn: ev.currentTarget }) }),
                  el('button', { type: 'button', class: 'btn btn-amber hc-bravo-btn', text: t('hcBravo'), onClick: (ev) => sendAction('bravo', { choice: e.player_id }, { btn: ev.currentTarget }) })
                ) : null
              );
            }),
            hcCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${hcCap.overflow}` }) : null
          ),
          isTv ? buildHostQuipBubble(gid, ph, v.episode ?? st.round) : null
        );
      }
      if (ph === 'boomerang') {
        const elimName = asStr(v.eliminated_name, '?');
        const elimPlayer = asArr(st.players).find((p) => asStr(p.name) === elimName);
        const elimPortrait = elimName && elimName !== '—' && elimName !== '?'
          ? buildHousematePortrait(elimPlayer || elimName, 'housemate-art-lg')
          : null;
        const hcRevCap = capCrowdGrid(asArr(v.entries), isTv, 12);
        return el('section', { class: 'card card-coral center-stage hc-cam hc-boomerang-card as-boomerang' },
          buildHcRecBar(v.episode),
          isTv ? buildSplashBanner('splash_03_plot_twist') : null,
          el('div', { class: 'badge-row', style: { justifyContent: 'center' } },
            buildBoomerangCrestSvg(app.lang),
            el('span', { class: 'pill pill-amber', text: t('hcEpisode', { e: asNum(v.episode, 1) }) })
          ),
          elimPortrait ? el('div', { class: 'housemate-spotlight as-stamp' }, elimPortrait) : null,
          el('h1', { class: 'prompt-headline', text: t('hcEliminated', { name: elimName }) }),
          el('p', { class: 'subtitle', text: `${asStr(v.eliminated_trait)} · ${asStr(v.comeback_title)}` }),
          v.bravo_winner ? el('span', { class: 'pill pill-lime', text: `★ ${t('hcBravoWinner', { name: asStr(v.bravo_winner) })}` }) : null,
          el('ol', { class: `${ROLE === 'tv' ? 'standings-strip' : 'standings-list'} ${hcRevCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: hcRevCap.isCrowd ? 'true' : undefined } },
            hcRevCap.visible.map((e) => el('li', { class: 'standing-row' },
              el('span', { class: 'standing-name', text: asStr(e.player_name) }),
              el('span', { class: 'pill pill-coral', text: asNum(e.votes) === 1 ? t('voteSingle') : t('hcVotesOut', { n: asNum(e.votes) }) }),
              el('span', { class: 'pill pill-amber', text: `★ ${asNum(e.bravos)}` })
            )),
            hcRevCap.overflow > 0 ? el('li', { class: 'crowd-more-pill', text: `+${hcRevCap.overflow}` }) : null
          ),
          isTv ? buildHostQuipBubble(gid, ph, v.episode ?? st.round) : null
        );
      }
    }

    /* ---- 9. SORT SPRINT ---- */
    if (gid === 'sort_sprint') {
      const buildHazardBar = () => el('div', { class: 'sp-hazard-bar', 'aria-hidden': 'true' });
      const liveStreak = asNum(v.streak, asNum(v.longest_streak, 0));
      if (ph === 'place') {
        const placed = asArr(v.placed);
        const canPlace = !isTv && Boolean(v.is_my_turn);
        const trackChildren = [];
        for (let i = 0; i <= placed.length; i++) {
          if (canPlace) {
            trackChildren.push(el('button', {
              type: 'button',
              class: 'sort-insert-btn sp-drop-btn',
              text: t('ssPlaceHere'),
              onClick: (e) => sendAction('place', { pos: i }, { btn: e.currentTarget })
            }));
          }
          if (i < placed.length) {
            trackChildren.push(el('div', { class: 'sort-item sp-crate' }, el('span', { text: `${i + 1}. ${asStr(placed[i].text)}` })));
          }
        }
        return el('section', { class: 'card card-teal sp-factory' },
          buildHazardBar(),
          el('div', { class: 'badge-row' },
            el('span', { class: 'pill pill-teal', text: t('ssActiveTeam', { team: asStr(v.active_team_name, '?') }) }),
            el('span', { class: 'pill pill-ghost', text: t('ssRemaining', { n: asNum(v.remaining_count) }) }),
            liveStreak >= 3 ? el('span', { class: 'pill pill-coral sp-streak-badge sp-streak-fire', text: `🔥 ${t('ssStreakFire', { n: liveStreak })}` }) : null
          ),
          el('h1', { class: 'prompt-headline', text: asStr(v.category) }),
          el('div', { class: 'card card-amber center-stage sp-crane-card', style: { paddingBlock: '0.9rem' } },
            el('span', { class: 'pill pill-amber', text: t('ssCurrentItem') }),
            el('p', { class: 'phone-prompt', text: asStr(v.current_item) })
          ),
          !isTv ? el('p', { class: 'subtitle', style: { textAlign: 'center' }, text: canPlace ? t('ssYourTurn') : t('ssWatchTeam', { team: asStr(v.active_team_name, '?') }) }) : null,
          el('div', { class: 'muted', text: `▲ ${asStr(v.low_label)}` }),
          el('div', { class: 'sort-track sp-belt' }, trackChildren),
          el('div', { class: 'muted', text: `▼ ${asStr(v.high_label)}` }),
          isTv ? buildHostQuipBubble(gid, ph, st.round) : null
        );
      }
      if (ph === 'reveal') {
        const revStreak = asNum(v.longest_streak, 0);
        return el('section', { class: 'card card-amber sp-factory' },
          buildHazardBar(),
          el('div', { class: 'badge-row' },
            el('span', { class: 'pill pill-teal', text: asStr(v.active_team_name) }),
            el('span', { class: 'pill pill-lime', text: t('ssStreak', { n: revStreak }) }),
            revStreak >= 3 ? el('span', { class: 'pill pill-coral sp-streak-badge sp-streak-fire', text: `🔥 ${t('ssStreakFire', { n: revStreak })}` }) : null,
            el('span', { class: 'pill pill-amber', text: t('ssTeamPoints', { n: asNum(v.team_points) }) })
          ),
          el('h1', { class: 'prompt-headline', text: asStr(v.category) }),
          el('div', { class: 'sort-track sp-belt' },
            asArr(v.placed).map((it) => el('div', { class: `sort-item sp-crate ${it.in_order ? 'is-good' : 'is-bad'}` },
              el('span', { text: `${it.in_order ? '✅' : '❌'} ${asStr(it.text)}` }),
              el('span', { class: 'pill pill-ghost', text: `#${asNum(it.true_rank)}` })
            ))
          ),
          isTv ? buildHostQuipBubble(gid, ph, st.round) : null
        );
      }
    }

    /* ---- 10. CHORES FROM HELL ---- */
    if (gid === 'chores_from_hell') {
      const fScore = asNum(v.family_score);
      const fGoal = Math.max(1, asNum(v.family_goal, 100));
      const pct = Math.max(0, Math.min(100, (fScore / fGoal) * 100));
      const alarmActive = ph === 'day' && Boolean(v.selfish_alert);
      const buildCheckerBar = () => el('div', { class: 'ch-checker-bar', 'aria-hidden': 'true' });
      const meterBlock = el('div', { id: 'ch-thermo-wrap', class: `chore-meter-wrap ch-thermo-wrap ${alarmActive ? 'ch-alarm-active' : ''}` },
        el('div', { class: 'badge-row', style: { justifyContent: 'space-between' } },
          el('span', { class: 'pill pill-lime', text: t('cfFamilyMeter') }),
          el('strong', { id: 'ch-family-text', class: 'progress-stat', style: { fontSize: '1.2rem' }, text: `${fScore} / ${fGoal}` }),
          el('span', { class: 'ch-siren-badge-wrap' },
            buildSirenImpSvg(alarmActive),
            el('span', { id: 'ch-selfish-count', class: 'pill pill-coral', text: t('cfSelfishCount', { n: asNum(v.selfish_count) }) })
          )
        ),
        el('progress', { id: 'ch-family-meter', class: 'native-meter visually-hidden', value: fScore, max: fGoal }),
        el('div', { class: 'progress-bar-lg', style: { maxInlineSize: '100%' } },
          el('div', { id: 'ch-family-fill', class: `progress-bar-fill ${pct >= 100 ? 'is-success' : 'is-warn'}`, style: { inlineSize: `${pct}%` } })
        ),
        el('div', { id: 'ch-selfish-banner', class: 'selfish-banner', role: 'alert', hidden: !alarmActive },
          buildSirenImpSvg(true),
          ` ${t('cfSelfishAlert')}`
        )
      );

      if (ph === 'day') {
        if (isTv) {
          const feedItems = asArr(v.recent_feed);
          const choreTvArt = buildChoreArt(String(asNum(v.day_num, 1)), 'chore-art-tv');
          return el('section', { class: 'card card-accent ch-fridge' },
            buildCheckerBar(),
            el('div', { class: 'chore-day-header' },
              el('div', { class: 'chore-day-meta' },
                el('div', { class: 'badge-row' }, el('span', { class: 'pill pill-amber', text: t('cfDay', { d: asNum(v.day_num, 1) }) })),
                el('h1', { class: 'stage-title', text: gameTitle(gid) })
              ),
              choreTvArt
            ),
            meterBlock,
            el('h2', { class: 'section-title', text: t('cfRecentFeed') }),
            el('ul', { id: 'ch-recent-feed', class: 'clue-feed' },
              feedItems.length
                ? feedItems.map((it) => el('li', { class: 'feed-item feed-item-warn', text: typeof it === 'string' ? it : asStr(it && (it.text || `${asStr(it.name)} ${asStr(it.kind)}`)) }))
                : el('li', { class: 'muted', text: t('cfNoFeed') })
            ),
            buildHostQuipBubble(gid, ph, v.day_num ?? st.round)
          );
        }
        const task = v.my_task || {};
        const stask = v.selfish_task || null;
        const pclue = v.partner_clue || null;

        let taskWidget = el('p', { class: 'muted', text: t('waitingOthers') });
        if (task.id) {
          if (task.kind === 'tap_seq') {
            const rawSeq = Array.isArray(task.seq) ? task.seq : asStr(task.seq).split(/[,|]+/).map((s) => s.trim()).filter(Boolean);
            const expected = rawSeq.map(String);
            // Display shuffled deterministically once per task id
            if (!app.choreSeqProgress[task.id]) {
              const display = [...expected];
              if (display.length > 1) {
                let h = 0;
                const tid = asStr(task.id);
                for (let i = 0; i < tid.length; i++) h = (h * 31 + tid.charCodeAt(i)) >>> 0;
                for (let i = display.length - 1; i > 0; i--) {
                  h = (h * 1664525 + 1013904223) >>> 0;
                  const j = h % (i + 1);
                  const tmp = display[i]; display[i] = display[j]; display[j] = tmp;
                }
                if (display.every((x, i) => x === expected[i])) {
                  display.push(display.shift());
                }
              }
              app.choreSeqProgress[task.id] = { step: 0, display };
            }
            const prog = app.choreSeqProgress[task.id];
            const statusLine = el('p', { class: 'small-note', text: t('cfSeqHint', { done: prog.step, total: expected.length }) });
            const btns = [];
            const seqWrap = el('div', { class: 'seq-grid' });
            prog.display.forEach((lbl) => {
              const b = el('button', {
                type: 'button',
                class: `btn btn-peri seq-btn ${expected.slice(0, prog.step).includes(lbl) ? 'is-hit' : ''}`,
                text: lbl,
                onClick: () => {
                  if (lbl === expected[prog.step]) {
                    prog.step++;
                    b.classList.add('is-hit');
                    statusLine.textContent = t('cfSeqHint', { done: prog.step, total: expected.length });
                    if (prog.step >= expected.length) {
                      sendAction('complete_task', { task_id: task.id, code: '' }, { onSuccess: () => delete app.choreSeqProgress[task.id] });
                    }
                  } else {
                    prog.step = 0;
                    btns.forEach((x) => x.classList.remove('is-hit'));
                    statusLine.textContent = t('cfWrongStep');
                    seqWrap.classList.remove('is-shaking');
                    void seqWrap.offsetWidth;
                    seqWrap.classList.add('is-shaking');
                  }
                }
              });
              btns.push(b);
              seqWrap.appendChild(b);
            });
            taskWidget = el('div', { class: 'form-stack' }, statusLine, seqWrap);
          } else {
            // word_code or partner_handoff
            const dk = `ch_${task.id}`;
            const codeIn = el('input', {
              type: 'text',
              id: 'ch-code-in',
              maxlength: 30,
              autocomplete: 'off',
              value: app.drafts[dk] || '',
              placeholder: t('cfCodeInput'),
              onInput: (e) => { app.drafts[dk] = e.target.value; }
            });
            const btn = el('button', { type: 'submit', class: 'btn btn-teal btn-xl btn-block', text: t('cfComplete') });
            const submit = () => {
              sendAction('complete_task', { task_id: task.id, code: codeIn.value.trim() }, { btn, onSuccess: () => { delete app.drafts[dk]; } });
            };
            bindImeEnter(codeIn, submit);
            taskWidget = el('form', { class: 'form-stack', onSubmit: (e) => { e.preventDefault(); submit(); } },
              task.kind === 'partner_handoff' && task.target_name
                ? el('div', { class: 'feed-item feed-item-warn' }, el('strong', { text: t('cfRelayHint', { name: asStr(task.target_name) }) }))
                : null,
              task.kind === 'word_code' && task.code ? el('div', { class: 'secret-code-box', text: asStr(task.code) }) : null,
              task.hint ? el('p', { class: 'small-note', text: asStr(task.hint) }) : null,
              el('label', { for: 'ch-code-in', text: t('cfCodeInput') }),
              codeIn,
              btn
            );
          }
        }

        const clueBox = el('div', { id: 'ch-partner-clue-box', class: 'feed-item', hidden: !(pclue && pclue.code) },
          el('strong', { id: 'ch-partner-clue-text', text: pclue && pclue.code ? `${t('cfPartnerClue', { name: asStr(pclue.from_name, '?') })} ${asStr(pclue.code)}` : '' })
        );
        const chorePhoneArt = buildChoreArt(asStr(task.id || task.title || asNum(v.day_num, 1)), 'chore-art-phone');

        return el('section', { class: 'form-stack ch-fridge' },
          el('div', { class: 'card' },
            buildCheckerBar(),
            el('span', { class: 'pill pill-amber', text: t('cfDay', { d: asNum(v.day_num, 1) }) }),
            meterBlock
          ),
          el('div', { class: 'card card-teal ch-sticky-chore' },
            el('span', { class: 'pill pill-teal', text: t('cfYourChore') }),
            chorePhoneArt,
            el('h1', { class: 'phone-prompt', text: asStr(task.title, t('waitingOthers')) }),
            clueBox,
            taskWidget
          ),
          stask && stask.id ? el('div', { class: 'card card-coral ch-devil-slip' },
            el('span', { class: 'pill pill-coral ch-siren-badge-wrap' }, buildSirenImpSvg(true), ` ${t('cfSelfishOffer')}`),
            el('p', { class: 'subtitle', text: asStr(stask.title) }),
            el('button', {
              type: 'button',
              class: 'btn btn-coral btn-xl btn-block',
              text: t('cfDoSelfish', { n: asNum(stask.reward, 300) }),
              onClick: (e) => sendAction('do_selfish', { task_id: stask.id }, { btn: e.currentTarget })
            })
          ) : null
        );
      }
      if (ph === 'day_summary') {
        return el('section', { class: `card ${v.survived ? 'card-teal' : 'card-coral'} center-stage ch-fridge` },
          buildCheckerBar(),
          el('div', { class: 'big-emoji', text: v.survived ? '🎉' : '💥' }),
          el('span', { class: 'pill pill-amber', text: t('cfDay', { d: asNum(v.day_num, 1) }) }),
          el('h1', { class: 'stage-title', text: v.survived ? t('cfSurvived') : t('cfFailed') }),
          meterBlock,
          el('div', { class: 'badge-row' },
            v.mvp_name ? el('span', { class: 'pill pill-lime', text: t('cfMvp', { name: asStr(v.mvp_name) }) }) : null,
            v.selfish_name ? el('span', { class: 'pill pill-coral', text: t('cfMostSelfish', { name: asStr(v.selfish_name) }) }) : null
          ),
          isTv ? buildHostQuipBubble(gid, ph, v.day_num ?? st.round) : null
        );
      }
    }

    /* ---- 11. DREAM DECK (Baraja de Sueños) ---- */
    if (gid === 'dream_deck') {
      const roundNum = asNum(st.round, 1);
      const buildClueBanner = (clueText, storytellerName, rightMeta = null) =>
        el('div', { class: 'dream-clue-banner' },
          el('div', { class: 'dream-clue-meta' },
            el('span', { class: 'pill pill-amber' }, buildDreamMoonSvg(), ` ${t('drmStoryteller')}: ${asStr(storytellerName, '?')}`),
            rightMeta
          ),
          el('p', { class: 'dream-clue-text', text: `“${asStr(clueText)}”` })
        );

      const buildProgressInline = (done, total, i18nKey, compact = false) => {
        const safeTotal = Math.max(1, asNum(total, 1));
        const pct = Math.max(0, Math.min(100, (asNum(done) / safeTotal) * 100));
        return el('div', { class: `dream-progress-wrap ${compact ? 'is-compact' : ''}` },
          el('div', {
            id: 'dd-progress-bar',
            class: `progress-bar-lg ${compact ? 'dream-progress-bar-sm' : ''}`,
            role: 'progressbar',
            'aria-valuenow': asNum(done),
            'aria-valuemin': 0,
            'aria-valuemax': asNum(total)
          },
            el('div', {
              id: 'dd-progress-fill',
              class: `progress-bar-fill ${asNum(done) >= asNum(total) && asNum(total) > 0 ? 'is-success' : ''}`,
              style: { inlineSize: `${pct}%` }
            })
          ),
          el('span', {
            id: 'dd-progress-text',
            class: compact ? 'pill pill-teal dream-progress-pill' : 'progress-stat',
            'aria-live': 'polite',
            text: t(i18nKey, { done: asNum(done), total: asNum(total) })
          })
        );
      };

      const buildHandGrid = (hand, interactive, selectedIdx, onPick) =>
        el('div', { class: 'dream-hand-grid gs-stagger', role: interactive ? 'group' : undefined },
          asArr(hand).map((card) => {
            const idx = asNum(card.idx);
            const isPicked = interactive && selectedIdx !== null && Number(selectedIdx) === idx;
            const whisper = asStr(card.whisper);
            const cardInfo = { image: asStr(card.image), whisper, num: null };
            const inner = [
              el('div', { class: 'dream-card-art-wrap' },
                buildDreamCardImg(card.image, whisper || t('drmCardNum', { n: idx + 1 }), 'dream-card-img'),
                isPicked ? el('span', { class: 'dream-picked-badge', 'aria-hidden': 'true', text: '✓' }) : null
              ),
              whisper ? el('span', { class: 'dream-card-whisper', text: whisper }) : null
            ];
            return el('div', { class: `dream-hand-slot ${isPicked ? 'is-picked' : ''}`, dataset: { cardIdx: String(idx) } },
              interactive
                ? el('button', {
                  type: 'button',
                  class: 'dream-hand-card',
                  'aria-pressed': isPicked ? 'true' : 'false',
                  onClick: () => onPick(idx, card)
                }, inner)
                : el('div', { class: 'dream-hand-card is-readonly' }, inner),
              buildDreamZoomBtn(cardInfo)
            );
          })
        );

      const syncHandSelection = (gridEl, pickedIdx, previewEl, pickedCard) => {
        gridEl.querySelectorAll('.dream-hand-slot').forEach((slot) => {
          const match = Number(slot.dataset.cardIdx) === Number(pickedIdx);
          slot.classList.toggle('is-picked', match);
          const btn = slot.querySelector('.dream-hand-card');
          if (btn) btn.setAttribute('aria-pressed', match ? 'true' : 'false');
          const wrap = slot.querySelector('.dream-card-art-wrap');
          const oldBadge = wrap ? wrap.querySelector('.dream-picked-badge') : null;
          if (match && wrap && !oldBadge) {
            wrap.appendChild(el('span', { class: 'dream-picked-badge', 'aria-hidden': 'true', text: '✓' }));
          } else if (!match && oldBadge) {
            oldBadge.remove();
          }
        });
        if (previewEl) {
          const w = pickedCard ? asStr(pickedCard.whisper) : '';
          previewEl.textContent = w ? `“${w}”` : '';
          previewEl.hidden = !w;
        }
      };

      const buildDecorativeFan = () =>
        el('div', { class: 'dream-fan-stage', 'aria-hidden': 'true' },
          el('div', { class: 'dream-fan-card is-left' },
            svgEl('svg', { viewBox: '0 0 120 166', class: 'dream-back-svg' },
              svgEl('rect', { x: 4, y: 4, width: 112, height: 158, rx: 6, fill: '#1b1917', stroke: '#f7b731', 'stroke-width': 3 }),
              svgEl('rect', { x: 12, y: 12, width: 96, height: 142, rx: 3, fill: 'none', stroke: 'rgba(246,241,231,0.35)', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }),
              svgEl('circle', { cx: 60, cy: 83, r: 22, fill: 'none', stroke: '#d4ff3f', 'stroke-width': 2 }),
              svgEl('path', { d: 'M60 51l6 20 20 6-20 6-6 20-6-20-20-6 20-6z', fill: '#f7b731' })
            )
          ),
          el('div', { class: 'dream-fan-card is-center' },
            svgEl('svg', { viewBox: '0 0 120 166', class: 'dream-back-svg' },
              svgEl('rect', { x: 4, y: 4, width: 112, height: 158, rx: 6, fill: '#221f1c', stroke: '#d4ff3f', 'stroke-width': 3.5 }),
              svgEl('rect', { x: 12, y: 12, width: 96, height: 142, rx: 3, fill: 'none', stroke: '#f7b731', 'stroke-width': 1.8 }),
              svgEl('path', { d: 'M72 56a28 28 0 1 0 0 54 22 22 0 1 1 0-54z', fill: '#f7b731', stroke: '#070606', 'stroke-width': 2 }),
              svgEl('circle', { cx: 78, cy: 52, r: 4, fill: '#d4ff3f' }),
              svgEl('circle', { cx: 88, cy: 70, r: 2.6, fill: '#f6f1e7' }),
              svgEl('circle', { cx: 38, cy: 118, r: 3, fill: '#f04e23' })
            )
          ),
          el('div', { class: 'dream-fan-card is-right' },
            svgEl('svg', { viewBox: '0 0 120 166', class: 'dream-back-svg' },
              svgEl('rect', { x: 4, y: 4, width: 112, height: 158, rx: 6, fill: '#1b1917', stroke: '#f04e23', 'stroke-width': 3 }),
              svgEl('rect', { x: 12, y: 12, width: 96, height: 142, rx: 3, fill: 'none', stroke: 'rgba(246,241,231,0.35)', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }),
              svgEl('polygon', { points: '60,44 82,83 60,122 38,83', fill: 'none', stroke: '#f04e23', 'stroke-width': 2.5 }),
              svgEl('circle', { cx: 60, cy: 83, r: 10, fill: '#f6f1e7' })
            )
          )
        );

      if (ph === 'clue') {
        const deckPill = el('span', { class: 'pill pill-ghost', text: t('drmDeckCount', { n: asNum(v.deck_count) }) });
        if (isTv) {
          return el('section', { class: 'card card-amber dream-stage-card drm-velvet-stage center-stage' },
            el('div', { class: 'badge-row', style: { justifyContent: 'center' } },
              el('span', { class: 'pill pill-amber' }, buildDreamMoonSvg(), ` ${t('drmStoryteller')}`),
              deckPill
            ),
            buildDecorativeFan(),
            el('h1', { class: 'prompt-headline', text: t('drmWaitClue', { name: asStr(v.storyteller_name, '?') }) }),
            buildHostQuipBubble(gid, ph, roundNum),
            buildPlayerChips(st.players, false, true)
          );
        }
        const hand = asArr(v.hand);
        if (!v.is_storyteller) {
          return el('section', { class: 'form-stack dream-phone-shell drm-velvet-stage' },
            el('div', { class: 'card card-accent center-stage dream-compact-card' },
              el('div', { class: 'badge-row', style: { justifyContent: 'center' } },
                el('span', { class: 'pill pill-amber' }, buildDreamMoonSvg(), ` ${asStr(v.storyteller_name, '?')}`),
                deckPill
              ),
              el('h1', { class: 'phone-prompt', text: t('drmWaitClue', { name: asStr(v.storyteller_name, '?') }) }),
              el('p', { class: 'small-note', text: t('drmWaitClueSub') })
            ),
            hand.length ? buildHandGrid(hand, false, null, null) : null
          );
        }
        const cardDraftKey = `dd_card_${roundNum}`;
        const clueDraftKey = `dd_clue_${roundNum}`;
        let selectedIdx = app.drafts[cardDraftKey] !== undefined ? Number(app.drafts[cardDraftKey]) : null;
        if (selectedIdx !== null && !hand.some((c) => asNum(c.idx) === selectedIdx)) selectedIdx = null;
        const pickedInit = selectedIdx !== null ? hand.find((c) => asNum(c.idx) === selectedIdx) : null;
        const previewEl = el('p', {
          class: 'dream-picked-whisper',
          hidden: !(pickedInit && pickedInit.whisper),
          text: pickedInit && pickedInit.whisper ? `“${asStr(pickedInit.whisper)}”` : ''
        });
        const errBox = el('div', { class: 'field-error', role: 'alert', hidden: true });
        const clueIn = el('input', {
          type: 'text',
          id: 'dd-clue-input',
          maxlength: 100,
          autocomplete: 'off',
          value: asStr(app.drafts[clueDraftKey]),
          placeholder: t('drmCluePlaceholder'),
          onInput: (e) => {
            app.drafts[clueDraftKey] = e.target.value;
            clueIn.removeAttribute('aria-invalid');
            errBox.hidden = true;
          }
        });
        const submitBtn = el('button', { type: 'submit', class: 'btn btn-primary btn-xl btn-block', text: t('drmSendClue') });
        const handGrid = buildHandGrid(hand, true, selectedIdx, (idx, card) => {
          selectedIdx = idx;
          app.drafts[cardDraftKey] = idx;
          errBox.hidden = true;
          syncHandSelection(handGrid, idx, previewEl, card);
        });
        const doSubmit = () => {
          const clue = clueIn.value.trim();
          if (selectedIdx === null) {
            errBox.hidden = false;
            errBox.textContent = t('drmNeedCard');
            return;
          }
          if (!clue) {
            errBox.hidden = false;
            errBox.textContent = t('drmNeedClue');
            clueIn.setAttribute('aria-invalid', 'true');
            clueIn.focus();
            return;
          }
          errBox.hidden = true;
          clueIn.removeAttribute('aria-invalid');
          sendAction('submit_clue', { card_idx: Number(selectedIdx), clue }, {
            btn: submitBtn,
            onSuccess: () => {
              delete app.drafts[cardDraftKey];
              delete app.drafts[clueDraftKey];
            }
          });
        };
        bindImeEnter(clueIn, doSubmit);
        const form = el('form', { class: 'card form-stack dream-clue-form', onSubmit: (e) => { e.preventDefault(); doSubmit(); } },
          previewEl,
          el('div', { class: 'field' },
            el('label', { for: 'dd-clue-input', text: t('drmClueLabel') }),
            clueIn
          ),
          errBox,
          submitBtn
        );
        return el('section', { class: 'form-stack dream-phone-shell drm-velvet-stage' },
          el('div', { class: 'badge-row', style: { justifyContent: 'space-between' } },
            el('span', { class: 'pill pill-amber' }, buildDreamMoonSvg(), ` ${t('drmStorytellerYou')}`),
            deckPill
          ),
          el('h1', { class: 'phone-prompt', text: t('drmPickCardClue') }),
          handGrid,
          form
        );
      }

      if (ph === 'decoy') {
        const subCount = asNum(v.submitted_count);
        const needCount = asNum(v.needed_count);
        if (isTv) {
          return el('section', { class: 'card card-accent dream-stage-card drm-velvet-stage center-stage' },
            buildClueBanner(v.clue, v.storyteller_name),
            el('h1', { class: 'section-title', text: t('drmWaitDecoys') }),
            buildProgressInline(subCount, needCount, 'drmProgressSubmitted', false),
            buildHostQuipBubble(gid, ph, roundNum),
            buildPlayerChips(st.players, true, true)
          );
        }
        if (v.is_storyteller) {
          return el('section', { class: 'card card-amber drm-velvet-stage center-stage form-stack' },
            buildClueBanner(v.clue, v.storyteller_name),
            el('p', { class: 'phone-prompt', text: t('drmWaitDecoys') }),
            buildProgressInline(subCount, needCount, 'drmProgressSubmitted', false)
          );
        }
        if (v.has_submitted) {
          return el('section', { class: 'card card-teal drm-velvet-stage center-stage form-stack' },
            el('div', { class: 'broadcast-stamp-wrap as-stamp', 'aria-hidden': 'true' }, buildSubmittedStampSvg()),
            el('h1', { class: 'stage-title', text: t('drmDecoySent') }),
            buildClueBanner(v.clue, v.storyteller_name),
            buildProgressInline(subCount, needCount, 'drmProgressSubmitted', false)
          );
        }
        if (v.is_decoy_submitter === false) {
          return el('section', { class: 'card card-amber drm-velvet-stage center-stage form-stack' },
            el('div', { class: 'big-emoji', text: '🌙' }),
            buildClueBanner(v.clue, v.storyteller_name),
            el('h1', { class: 'phone-prompt', text: t('drmCircleWait') }),
            buildProgressInline(subCount, needCount, 'drmProgressSubmitted', false)
          );
        }
        const hand = asArr(v.hand);
        const decoyDraftKey = `dd_decoy_${roundNum}`;
        let selectedIdx = app.drafts[decoyDraftKey] !== undefined ? Number(app.drafts[decoyDraftKey]) : null;
        if (selectedIdx !== null && !hand.some((c) => asNum(c.idx) === selectedIdx)) selectedIdx = null;
        const pickedInit = selectedIdx !== null ? hand.find((c) => asNum(c.idx) === selectedIdx) : null;
        const previewEl = el('p', {
          class: 'dream-picked-whisper',
          hidden: !(pickedInit && pickedInit.whisper),
          text: pickedInit && pickedInit.whisper ? `“${asStr(pickedInit.whisper)}”` : ''
        });
        const errBox = el('div', { class: 'field-error', role: 'alert', hidden: true });
        const playBtn = el('button', {
          type: 'button',
          class: 'btn btn-primary btn-xl btn-block',
          text: t('drmPlayDecoy'),
          onClick: () => {
            if (selectedIdx === null) {
              errBox.hidden = false;
              errBox.textContent = t('drmNeedCard');
              return;
            }
            errBox.hidden = true;
            sendAction('submit_decoy', { card_idx: Number(selectedIdx) }, {
              btn: playBtn,
              onSuccess: () => { delete app.drafts[decoyDraftKey]; }
            });
          }
        });
        const handGrid = buildHandGrid(hand, true, selectedIdx, (idx, card) => {
          selectedIdx = idx;
          app.drafts[decoyDraftKey] = idx;
          errBox.hidden = true;
          syncHandSelection(handGrid, idx, previewEl, card);
        });
        return el('section', { class: 'form-stack dream-phone-shell drm-velvet-stage' },
          buildClueBanner(v.clue, v.storyteller_name, buildProgressInline(subCount, needCount, 'drmProgressSubmitted', true)),
          el('h1', { class: 'phone-prompt', text: t('drmPickDecoy') }),
          handGrid,
          el('div', { class: 'card form-stack dream-action-bar' },
            previewEl,
            errBox,
            playBtn
          )
        );
      }

      if (ph === 'vote') {
        const tableCards = asArr(v.table_cards);
        const voteCap = capCrowdGrid(tableCards, isTv, 12);
        const shownVoteCards = voteCap.visible;
        const voteCount = asNum(v.votes_count);
        const needCount = asNum(v.needed_count);
        const canVote = !isTv && !v.is_storyteller && !v.has_voted;
        const gallery = el('div', {
          class: `dream-gallery gs-stagger ${isTv ? 'dream-gallery-tv' : 'dream-gallery-phone'} ${voteCap.isCrowd ? 'crowd-grid' : ''}`.trim(),
          dataset: { count: String(shownVoteCards.length), crowd: voteCap.isCrowd ? 'true' : undefined }
        },
          shownVoteCards.map((card, idx) => {
            const num = idx + 1;
            const isMine = !isTv && Boolean(card.is_mine);
            const cardInfo = {
              image: asStr(card.image),
              num,
              whisper: '',
              ownerLabel: isMine ? t('drmYourCard') : ''
            };
            const frameCls = ['dream-card-frame'];
            if (isMine) frameCls.push('is-mine');
            return el('div', { class: 'dream-table-slot' },
              el('div', { class: frameCls.join(' ') },
                buildDreamCardImg(card.image, t('drmCardNum', { n: num }), 'dream-card-img'),
                el('span', { class: 'dream-num-stamp', text: `#${num}` }),
                isMine ? el('span', { class: 'dream-mine-stamp', text: t('drmYourCard') }) : null,
                buildDreamZoomBtn(cardInfo)
              ),
              canVote
                ? el('button', {
                  type: 'button',
                  class: isMine ? 'btn btn-ghost btn-block dream-vote-btn' : 'btn btn-peri btn-block dream-vote-btn',
                  disabled: isMine,
                  text: isMine ? t('drmYourCard') : t('drmVoteBtn', { n: num }),
                  onClick: (e) => sendAction('vote', { choice: card.id }, { btn: e.currentTarget })
                })
                : null
            );
          }),
          voteCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${voteCap.overflow}` }) : null
        );
        if (isTv) {
          return el('section', { class: 'card card-accent dream-stage-card dream-tv-board drm-velvet-stage' },
            buildClueBanner(v.clue, v.storyteller_name, buildProgressInline(voteCount, needCount, 'drmProgressVotes', true)),
            gallery
          );
        }
        return el('section', { class: 'form-stack dream-phone-shell drm-velvet-stage' },
          buildClueBanner(v.clue, v.storyteller_name, buildProgressInline(voteCount, needCount, 'drmProgressVotes', true)),
          v.is_storyteller
            ? el('p', { class: 'pill pill-amber pill-wrap dream-status-pill' }, buildDreamMoonSvg(), ` ${t('drmStorytellerWaitVote')}`)
            : v.has_voted
              ? el('p', { class: 'pill pill-lime pill-wrap dream-status-pill', text: `✓ ${t('drmVoted')}` })
              : el('h1', { class: 'phone-prompt', text: t('drmVotePrompt') }),
          gallery
        );
      }

      if (ph === 'reveal') {
        const tableCards = asArr(v.table_cards);
        const revCap = capCrowdGrid(tableCards, isTv, 12, (c) => Boolean(c.is_storyteller));
        const shownRevCards = revCap.visible;
        const deltas = asArr(v.round_deltas);
        const outcomeMap = {
          sweet: { cls: 'is-sweet', svgIcon: buildDreamSparkSvg, label: t('drmOutcomeSweet') },
          all: { cls: 'is-miss', icon: '😅', label: t('drmOutcomeAll') },
          none: { cls: 'is-miss', icon: '🌫️', label: t('drmOutcomeNone') },
          duo_hit: { cls: 'is-sweet', svgIcon: buildDreamSparkSvg, label: t('drmOutcomeDuoHit') },
          duo_miss: { cls: 'is-miss', icon: '🌑', label: t('drmOutcomeDuoMiss') }
        };
        const out = outcomeMap[asStr(v.outcome)] || outcomeMap.sweet;
        const gallery = el('div', {
          class: `dream-gallery dream-gallery-reveal gs-stagger ${isTv ? 'dream-gallery-tv' : 'dream-gallery-phone'} ${revCap.isCrowd ? 'crowd-grid' : ''}`.trim(),
          dataset: { count: String(shownRevCards.length), crowd: revCap.isCrowd ? 'true' : undefined }
        },
          shownRevCards.map((card, idx) => {
            const num = idx + 1;
            const isSt = Boolean(card.is_storyteller);
            const isPh = Boolean(card.is_phantom);
            const votes = asArr(card.votes);
            const vc = asNum(card.vote_count, votes.length);
            const ownerText = isPh ? t('drmPhantom') : asStr(card.owner_name, '?');
            const voteText = vc === 0 ? t('drmNoVotes') : (vc === 1 ? t('voteSingle') : t('votesCount', { n: vc }));
            const frameCls = ['dream-card-frame'];
            if (isSt) frameCls.push('is-storyteller-win', 'as-stamp');
            if (isPh) frameCls.push('is-phantom');
            const cardInfo = {
              image: asStr(card.image),
              num,
              whisper: '',
              ownerLabel: ownerText,
              isStoryteller: isSt,
              isPhantom: isPh,
              voteSummary: voteText
            };
            return el('div', { class: 'dream-table-slot dream-reveal-slot' },
              el('div', { class: frameCls.join(' ') },
                buildDreamCardImg(card.image, t('drmCardNum', { n: num }), 'dream-card-img'),
                el('span', { class: 'dream-num-stamp', text: `#${num}` }),
                isSt ? el('span', { class: 'dream-crown-badge', title: t('drmStoryteller') }, buildDreamCrownSvg()) : null,
                isPh ? el('span', { class: 'dream-phantom-stamp', text: `👻 ${t('drmPhantom')}` }) : null,
                buildDreamZoomBtn(cardInfo)
              ),
              el('div', { class: 'dream-reveal-meta' },
                isSt
                  ? el('span', { class: 'pill pill-amber dream-owner-pill' }, buildDreamCrownMiniSvg(), ` ${ownerText}`)
                  : el('span', { class: `pill ${isPh ? 'pill-ghost' : 'pill-teal'} dream-owner-pill`, text: ownerText }),
                el('div', { class: 'dream-voters-strip' },
                  votes.length
                    ? votes.slice(0, isTv && revCap.isCrowd ? 4 : votes.length).map((vp) => el('span', { class: 'dream-voter-pill', title: asStr(vp.name) },
                      buildAvatarDot(vp, 'dream-voter-avatar'),
                      el('span', { class: 'dream-voter-name', text: asStr(vp.name) })
                    ))
                    : el('span', { class: 'dream-no-votes', text: t('drmNoVotes') }),
                  isTv && revCap.isCrowd && votes.length > 4 ? el('span', { class: 'crowd-more-pill is-mini', text: `+${votes.length - 4}` }) : null
                )
              )
            );
          }),
          revCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${revCap.overflow}` }) : null
        );
        const deltasCap = capCrowdGrid(deltas, isTv, 12);
        const deltasRow = deltas.length
          ? el('div', { class: `dream-deltas-row ${deltasCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: deltasCap.isCrowd ? 'true' : undefined }, 'aria-label': t('drmRoundPts') },
            deltasCap.visible.map((d) => {
              const dv = asNum(d.delta);
              const valNode = el('strong', { class: 'dream-delta-val', text: dv > 0 ? `+${dv}` : String(dv) });
              if (isTv && dv > 0) animateScoreTick(valNode, dv, '+');
              return el('div', { class: `dream-delta-pill ${dv > 0 ? 'is-plus' : ''}` },
                buildAvatarDot(d, 'dream-delta-avatar'),
                el('span', { class: 'dream-delta-name', text: asStr(d.name) }),
                valNode
              );
            }),
            deltasCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${deltasCap.overflow}` }) : null
          )
          : null;
        return el('section', { class: `card ${out.cls === 'is-sweet' ? 'card-amber' : 'card-coral'} dream-stage-card dream-tv-board drm-velvet-stage` },
          el('div', { class: 'dream-reveal-head' },
            buildClueBanner(v.clue, v.storyteller_name),
            el('div', { class: `dream-outcome-banner ${out.cls}` },
              out.svgIcon ? out.svgIcon() : el('span', { 'aria-hidden': 'true', text: out.icon }),
              el('span', { text: out.label })
            )
          ),
          gallery,
          deltasRow
        );
      }
    }

    /* ---- 12. MARATÓN ---- */
    if (gid === 'maraton') {
      return isTv ? renderTvMaraton(st) : renderPhoneMaraton(st);
    }

    /* Fallback generic view if a phase name is unexpected */
    return el('section', { class: 'card center-stage' },
      el('h1', { class: 'stage-title', text: asStr(st.game_title, gameTitle(gid)) }),
      el('p', { class: 'subtitle', text: ph || t('watchTv') })
    );
  }

  /* ------------------------------------------------------------------ */
  /* 12b. Game 12: Maratón (Bilingual 42-km Trivia Race)                */
  /* ------------------------------------------------------------------ */
  const MARATON_CATS = [
    { id: 'history',        en: 'History',          es: 'Historia',        art: '/maraton_art/cat_history.svg',        color: '#f59e0b' },
    { id: 'geography',      en: 'Geography',        es: 'Geografía',       art: '/maraton_art/cat_geography.svg',      color: '#0ea5e9' },
    { id: 'science',        en: 'Science & Tech',   es: 'Ciencia y Tec.',  art: '/maraton_art/cat_science.svg',        color: '#10b981' },
    { id: 'arts_sports',    en: 'Arts & Sports',    es: 'Artes y Deportes',art: '/maraton_art/cat_arts_sports.svg',    color: '#ec4899' },
    { id: 'general_nature', en: 'Culture & Nature', es: 'Cultura y Nat.',  art: '/maraton_art/cat_general_nature.svg', color: '#84cc16' },
    { id: 'mexico_latam',   en: 'Mexico & LatAm',   es: 'México y LatAm',  art: '/maraton_art/cat_mexico_latam.svg',   color: '#f97316' }
  ];

  function maratonCatMeta(catId) {
    return MARATON_CATS.find((c) => c.id === catId) || MARATON_CATS[0];
  }

  function maratonCatLabel(catId) {
    const c = maratonCatMeta(catId);
    return app.lang === 'es' ? c.es : c.en;
  }

  function maratonText(enVal, esVal) {
    return app.lang === 'es' ? asStr(esVal || enVal) : asStr(enVal || esVal);
  }

  function maratonArtUrl(artKey, catId) {
    const raw = asStr(artKey).trim();
    if (raw) {
      if (raw.startsWith('/')) return assetUrl(raw.endsWith('.svg') ? raw : `${raw}.svg`);
      const clean = raw.replace(/\.svg$/i, '').replace(/^maraton_art\//, '');
      return assetUrl(`/maraton_art/${clean}.svg`);
    }
    return assetUrl(maratonCatMeta(catId).art);
  }

  function maratonDifficultyStars(level) {
    const lv = Math.max(1, Math.min(3, asNum(level, 1)));
    return '★'.repeat(lv) + '☆'.repeat(3 - lv);
  }

  function maratonDifficultyLabel(level) {
    const lv = Math.max(1, Math.min(3, asNum(level, 1)));
    if (lv === 1) return t('maratonDiff1');
    if (lv === 2) return t('maratonDiff2');
    return t('maratonDiff3');
  }

  function formatMaratonCitation(raw) {
    const s = asStr(raw).trim();
    if (!s) return '';
    const cleaned = s.replace(/^(Source|Fuente)\s*:\s*/i, '');
    return `📚 ${t('maratonSourcePrefix')}: ${cleaned}`;
  }

  function buildMaratonArtImg(artKey, catId, cls = 'maraton-art-img', alt = '') {
    const fallbackUrl = assetUrl(maratonCatMeta(catId).art);
    const img = el('img', {
      class: cls,
      src: maratonArtUrl(artKey, catId),
      alt,
      decoding: 'sync',
      loading: 'eager'
    });
    img.addEventListener('error', () => {
      if (!img.dataset.fellBackCat) {
        img.dataset.fellBackCat = '1';
        img.setAttribute('src', fallbackUrl);
      }
    }, { once: true });
    return img;
  }

  function buildMaratonTrackSvg(players, ignorancia, goal, activePid, lang) {
    const safeGoal = Math.max(1, asNum(goal, 42));
    const W = 920;
    const H = 148;
    const xStart = 58;
    const xEnd = 862;
    const span = xEnd - xStart;
    // Winding stadium S-curve centerline: player lane above, La Ignorancia lane below
    const trackPoint = (ratio) => {
      const r = Math.max(0, Math.min(1, ratio));
      const x = xStart + r * span;
      const y = 62 - Math.sin(r * Math.PI * 2) * 18;
      return [x, y];
    };
    const pathPts = [];
    const igPts = [];
    for (let i = 0; i <= 48; i++) {
      const u = i / 48;
      const [px, py] = trackPoint(u);
      pathPts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`);
      igPts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${(py + 38).toFixed(1)}`);
    }
    const mainPath = pathPts.join(' ');
    const igPath = igPts.join(' ');

    const checks = (cx, cy, h) => {
      const items = [];
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 2; col++) {
          items.push(svgEl('rect', {
            x: (cx - 5 + col * 5).toFixed(1),
            y: (cy - h / 2 + row * (h / 4)).toFixed(1),
            width: 5,
            height: (h / 4).toFixed(1),
            fill: (row + col) % 2 === 0 ? '#ffffff' : '#181330'
          }));
        }
      }
      return items;
    };

    const [sx, sy] = trackPoint(0);
    const [mx, my] = trackPoint(0.5);
    const [fx, fy] = trackPoint(1);

    const children = [
      // Stadium turf strip backdrop
      svgEl('rect', { x: 8, y: 10, width: W - 16, height: H - 20, rx: 22, fill: 'rgba(24, 14, 48, 0.72)', stroke: 'rgba(253, 230, 138, 0.28)', 'stroke-width': 2 }),
      // Main runner road
      svgEl('path', { d: mainPath, fill: 'none', stroke: '#120b24', 'stroke-width': 32, 'stroke-linecap': 'round' }),
      svgEl('path', { d: mainPath, fill: 'none', stroke: '#f97316', 'stroke-width': 24, 'stroke-linecap': 'round', opacity: 0.92 }),
      svgEl('path', { d: mainPath, fill: 'none', stroke: '#fff8d6', 'stroke-width': 2, 'stroke-dasharray': '10 10', opacity: 0.65 }),
      // Lower La Ignorancia shadow lane
      svgEl('path', { d: igPath, fill: 'none', stroke: '#1a0a2e', 'stroke-width': 18, 'stroke-linecap': 'round' }),
      svgEl('path', { d: igPath, fill: 'none', stroke: '#7e22ce', 'stroke-width': 11, 'stroke-linecap': 'round', opacity: 0.68 }),
      // Checkered start & finish gates
      ...checks(sx, sy, 32),
      ...checks(fx, fy, 36),
      // Distance markers
      svgEl('text', { x: sx, y: 31, fill: '#fef3c7', 'font-size': 12, 'font-weight': 800, 'text-anchor': 'middle', 'font-family': 'Space Mono, monospace' }, '0'),
      svgEl('circle', { cx: mx, cy: my, r: 4, fill: '#fff8d6' }),
      svgEl('text', { x: mx, y: my - 20, fill: '#fef3c7', 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle', 'font-family': 'Space Mono, monospace' }, `${Math.round(safeGoal / 2)} km`),
      svgEl('text', { x: fx, y: 30, fill: '#fde047', 'font-size': 13, 'font-weight': 800, 'text-anchor': 'middle', 'font-family': 'Space Mono, monospace' }, `${safeGoal} km`)
    ];

    // Group actual joined players by km bucket so 32p crowds cluster cleanly
    const pList = asArr(players);
    const isCrowd = pList.length > 8;
    const buckets = new Map();
    const leaderScore = pList.reduce((acc, p) => Math.max(acc, asNum(p.score)), -1);
    pList.forEach((p, idx) => {
      const km = Math.max(0, Math.min(safeGoal, Math.round(asNum(p.score))));
      if (!buckets.has(km)) buckets.set(km, []);
      buckets.get(km).push({ p, idx });
    });

    const highlightPins = [];
    buckets.forEach((entries, km) => {
      const [bx, by] = trackPoint(km / safeGoal);
      if (isCrowd && entries.length >= 3) {
        const hasActive = entries.some(({ p }) => activePid && asStr(p.id) === activePid);
        children.push(svgEl('g', { transform: `translate(${bx.toFixed(1)} ${by.toFixed(1)})` },
          svgEl('circle', { cx: 0, cy: 0, r: 14, fill: hasActive ? '#f59e0b' : '#06b6d4', stroke: '#ffffff', 'stroke-width': 2.5 }),
          svgEl('text', { x: 0, y: 4.5, fill: '#11100f', 'font-size': 12, 'font-weight': 800, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif' }, String(entries.length))
        ));
        // Still float active player pin on top of cluster
        entries.forEach(({ p }) => {
          const isAct = activePid && asStr(p.id) === activePid;
          if (isAct) {
            highlightPins.push({ x: bx, y: by - 18, p, isAct: true, isLeader: asNum(p.score) === leaderScore && leaderScore > 0 });
          }
        });
      } else {
        entries.forEach(({ p }, k) => {
          const offset = (k - (entries.length - 1) / 2) * 12;
          const isAct = Boolean(activePid && asStr(p.id) === activePid);
          const isLeader = asNum(p.score) === leaderScore && leaderScore > 0;
          if (isAct) {
            highlightPins.push({ x: bx + offset, y: by - 6, p, isAct: true, isLeader });
          } else {
            const col = asStr(p.color, '#22d3ee');
            const initial = asStr(p.name, '?').trim().charAt(0).toUpperCase();
            children.push(svgEl('g', { transform: `translate(${(bx + offset).toFixed(1)} ${by.toFixed(1)})` },
              svgEl('circle', { cx: 0, cy: 0, r: isLeader ? 10.5 : 8.5, fill: col, stroke: isLeader ? '#fde047' : '#ffffff', 'stroke-width': 2 }),
              svgEl('text', { x: 0, y: 3.5, fill: '#11100f', 'font-size': 9.5, 'font-weight': 800, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif' }, initial)
            ));
          }
        });
      }
    });

    // Paint active player pins last so they always stand out on top
    highlightPins.forEach(({ x, y, p }) => {
      const col = asStr(p.color, '#f59e0b');
      const initial = asStr(p.name, '?').trim().charAt(0).toUpperCase();
      children.push(svgEl('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`, class: 'maraton-active-pin' },
        svgEl('circle', { cx: 0, cy: 0, r: 16, fill: 'none', stroke: '#fde047', 'stroke-width': 2.5, opacity: 0.85 }),
        svgEl('circle', { cx: 0, cy: 0, r: 11.5, fill: col, stroke: '#ffffff', 'stroke-width': 2.8 }),
        svgEl('text', { x: 0, y: 4, fill: '#11100f', 'font-size': 11, 'font-weight': 800, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif' }, initial),
        svgEl('polygon', { points: '-5,-16 5,-16 0,-23', fill: '#fde047', stroke: '#181330', 'stroke-width': 1.2 })
      ));
    });

    // La Ignorancia silhouette pin along lower lane
    const igKm = Math.max(0, Math.min(safeGoal, asNum(ignorancia)));
    const [ix, iyBase] = trackPoint(igKm / safeGoal);
    const iy = iyBase + 38;
    children.push(svgEl('g', { transform: `translate(${ix.toFixed(1)} ${iy.toFixed(1)})`, class: 'maraton-ignorancia-pin' },
      svgEl('circle', { cx: 0, cy: 0, r: 19, fill: 'none', stroke: '#fbbf24', 'stroke-width': 2.2, opacity: 0.72, class: 'maraton-ignorancia-ring' }),
      svgEl('circle', { cx: 0, cy: 0, r: 15, fill: '#581c87', stroke: '#fbbf24', 'stroke-width': 2.4 }),
      svgEl('path', { d: 'M-8,-5 L-2,-2 L-8,0 Z M8,-5 L2,-2 L8,0 Z', fill: '#fbbf24' }),
      svgEl('path', { d: 'M-5,5 Q0,9 5,5', fill: 'none', stroke: '#fbbf24', 'stroke-width': 2, 'stroke-linecap': 'round' })
    ));
    children.push(svgEl('text', {
      x: 58,
      y: 132,
      fill: '#e9d5ff',
      'font-size': 11,
      'font-weight': 700,
      'font-family': 'Space Mono, monospace'
    }, lang === 'es' ? `La Ignorancia: ${igKm} / ${safeGoal} km` : `La Ignorancia: ${igKm} / ${safeGoal} km`));

    return svgEl('svg', {
      viewBox: `0 0 ${W} ${H}`,
      class: 'maraton-track-svg',
      role: 'img',
      'aria-label': lang === 'es'
        ? `Pista de Maratón ${safeGoal} km, La Ignorancia en ${igKm} km`
        : `Maratón ${safeGoal} km race track, La Ignorancia at ${igKm} km`
    }, ...children);
  }

  function renderTvMaraton(st) {
    const v = st.view || {};
    const ph = asStr(st.phase);
    const goal = asNum(v.goal, 42);
    const igno = asNum(v.ignorancia, 0);
    const activePid = asStr(v.active_pid);
    const activeName = asStr(v.active_name, '?');
    const turn = asNum(v.turn, 0);
    const players = asArr(st.players);
    const catId = asStr(v.cat, 'history');
    const catMeta = maratonCatMeta(catId);
    const level = asNum(v.level, 1);
    const track = el('div', { class: 'maraton-track-wrap' }, buildMaratonTrackSvg(players, igno, goal, activePid, app.lang));
    const goalPill = el('span', { id: 'maraton-goal-pill', class: 'pill pill-amber', text: `${goal} km` });
    const ignoPill = el('span', { class: 'pill pill-coral maraton-igno-pill', text: `😈 ${t('maratonIgnorancia')}: ${igno} km` });

    if (ph === 'pick_cat') {
      return el('section', { class: 'card maraton-stage maraton-pick-stage' },
        el('div', { class: 'maraton-head-bar' },
          el('div', { class: 'badge-row' },
            el('span', { class: 'pill pill-teal', text: t('maratonTurn', { n: turn + 1 }) }),
            goalPill,
            ignoPill
          ),
          el('div', { class: 'maraton-active-chip' },
            el('span', { class: 'pill pill-amber', text: `🏃 ${t('maratonPickingCat', { name: activeName })}` })
          )
        ),
        el('div', { class: 'maraton-cat-grid' },
          MARATON_CATS.map((c) => el('div', {
            class: 'maraton-cat-card',
            style: { '--cat-accent': c.color }
          },
            el('img', {
              class: 'maraton-cat-icon maraton-cat-img',
              src: assetUrl(c.art),
              alt: '',
              decoding: 'sync',
              loading: 'eager'
            }),
            el('span', { class: 'maraton-cat-label maraton-cat-title', text: app.lang === 'es' ? c.es : c.en })
          ))
        ),
        el('div', { class: 'maraton-lvl-row maraton-diff-row' },
          [1, 2, 3].map((lv) => el('span', { class: `pill pill-ghost maraton-lvl-btn is-lvl-${lv} maraton-diff-pill`, dataset: { level: String(lv) }, text: `${maratonDifficultyStars(lv)} ${maratonDifficultyLabel(lv)}` }))
        ),
        track
      );
    }

    const qText = maratonText(v.question_en, v.question_es);
    const opts = app.lang === 'es'
      ? (asArr(v.options_es).length ? asArr(v.options_es) : asArr(v.options_en))
      : (asArr(v.options_en).length ? asArr(v.options_en) : asArr(v.options_es));
    const elimIdx = v.elim_idx !== undefined && v.elim_idx !== null ? asNum(v.elim_idx, -1) : -1;
    const thievesTried = asArr(v.thieves_tried);

    if (ph === 'answer') {
      const optsShown = Boolean(v.options_shown);
      return el('section', { class: 'card maraton-stage maraton-qa-stage' },
        el('div', { class: 'maraton-qa-split has-art' },
          el('div', { class: 'maraton-art-col' },
            el('div', { class: 'maraton-art-card maraton-art-frame', style: { '--cat-accent': catMeta.color } },
              buildMaratonArtImg(v.art, catId, 'maraton-art-img', maratonCatLabel(catId)),
              el('span', { class: 'maraton-cat-medallion', style: { backgroundColor: catMeta.color }, text: maratonCatLabel(catId) })
            ),
            el('div', { class: 'badge-row' },
              el('span', { class: 'pill pill-ghost', text: `${maratonDifficultyStars(level)} ${maratonDifficultyLabel(level)}` }),
              el('span', { class: `pill maraton-pts-pill ${optsShown ? 'is-opts' : 'is-solo'}`, text: optsShown ? t('maratonPtsOptions') : t('maratonPtsSolo') })
            )
          ),
          el('div', { class: 'maraton-question-card maraton-q-col' },
            el('div', { class: 'badge-row' },
              el('span', { class: 'pill pill-amber', text: `🏃 ${activeName}` }),
              goalPill,
              ignoPill
            ),
            el('h1', { class: 'maraton-question-text maraton-q-text', text: qText }),
            optsShown && opts.length
              ? el('div', { class: 'maraton-opts-grid' },
                opts.map((opt, idx) => el('div', { class: 'maraton-opt-tile maraton-opt-btn is-readonly' },
                  el('span', { class: 'opt-letter maraton-opt-letter', text: String.fromCharCode(65 + idx) }),
                  el('span', { class: 'maraton-opt-label', text: asStr(opt) })
                ))
              )
              : el('div', { class: 'maraton-status-pill' },
                el('span', { class: 'as-live-dot', 'aria-hidden': 'true' }),
                t('maratonAnsweringSolo', { name: activeName })
              )
          )
        ),
        track
      );
    }

    if (ph === 'steal') {
      return el('section', { class: 'card maraton-stage maraton-steal-stage' },
        el('div', { class: 'maraton-steal-banner' },
          el('span', { class: 'maraton-steal-text', text: t('maratonStealOpen') }),
          el('span', { id: 'maraton-thieves-count', class: 'pill pill-amber', text: t('maratonThievesCount', { n: thievesTried.length }) })
        ),
        el('div', { class: 'maraton-qa-split has-art' },
          el('div', { class: 'maraton-art-col' },
            el('div', { class: 'maraton-art-card maraton-art-frame is-compact', style: { '--cat-accent': catMeta.color } },
              buildMaratonArtImg(v.art, catId, 'maraton-art-img', maratonCatLabel(catId))
            ),
            el('span', { class: 'pill pill-teal', text: maratonCatLabel(catId) })
          ),
          el('div', { class: 'maraton-question-card maraton-q-col' },
            el('h1', { class: 'maraton-question-text maraton-q-text', text: qText }),
            el('div', { class: 'maraton-opts-grid' },
              opts.map((opt, idx) => {
                const isElim = idx === elimIdx;
                return el('div', { class: `maraton-opt-tile maraton-opt-btn is-readonly ${isElim ? 'is-elim' : ''}`.trim() },
                  el('span', { class: 'opt-letter maraton-opt-letter', text: String.fromCharCode(65 + idx) }),
                  el('span', { class: 'maraton-opt-label', text: asStr(opt) })
                );
              })
            )
          )
        ),
        track
      );
    }

    if (ph === 'reveal') {
      const outcome = asStr(v.outcome, 'ignorancia');
      const isIgno = outcome === 'ignorancia';
      const outcomeCls = outcome === 'solo_hit' ? 'is-solo' : (outcome === 'choice_hit' ? 'is-choice' : (outcome === 'stolen' ? 'is-steal' : 'is-ignorancia'));
      const winnerName = asStr(v.winner_name);
      const pts = asNum(v.points_awarded, 0);
      const outcomeTitle = outcome === 'solo_hit'
        ? t('maratonOutSolo', { name: winnerName || activeName, pts: pts || 2 })
        : (outcome === 'choice_hit'
          ? t('maratonOutChoice', { name: winnerName || activeName, pts: pts || 1 })
          : (outcome === 'stolen'
            ? t('maratonOutSteal', { name: winnerName, pts: pts || 1 })
            : t('maratonOutIgnorancia')));
      const ansText = maratonText(v.answer_en, v.answer_es) || (opts[asNum(v.correct_idx, -1)] ? asStr(opts[asNum(v.correct_idx)]) : '');
      const citRaw = maratonText(v.citation_en, v.citation_es);
      return el('section', { class: 'card maraton-stage maraton-reveal-stage' },
        el('div', { class: `maraton-outcome-banner ${outcomeCls}` },
          isIgno
            ? el('img', { class: 'maraton-igno-mini', src: assetUrl('/maraton_art/ignorancia.svg'), alt: '', decoding: 'sync' })
            : null,
          el('span', { class: 'maraton-outcome-text', text: outcomeTitle })
        ),
        el('div', { class: 'maraton-reveal-body' },
          el('p', { class: 'maraton-reveal-q', text: qText }),
          el('div', { class: 'maraton-answer-card' },
            el('span', { class: 'pill pill-lime', text: t('maratonCorrectAnswer') }),
            el('strong', { class: 'maraton-answer-text', text: ansText })
          ),
          citRaw ? el('div', { class: 'maraton-citation-plaque', text: formatMaratonCitation(citRaw) }) : null
        ),
        track
      );
    }

    return el('section', { class: 'card maraton-stage center-stage' },
      el('h1', { class: 'stage-title', text: gameTitle('maraton') }),
      track
    );
  }

  function renderPhoneMaraton(st) {
    const v = st.view || {};
    const ph = asStr(st.phase);
    const me = getMe(st);
    const myPid = app.session ? asStr(app.session.player_id) : '';
    const isActive = Boolean(v.is_active || (myPid && asStr(v.active_pid) === myPid));
    const goal = asNum(v.goal, 42);
    const igno = asNum(v.ignorancia, 0);
    const turn = asNum(v.turn, 0);
    const myKm = me ? asNum(me.score) : 0;
    const catId = asStr(v.cat, 'history');
    const catMeta = maratonCatMeta(catId);
    const level = asNum(v.level, 1);

    const raceMini = el('div', { class: 'maraton-phone-race-mini' },
      el('span', { class: 'pill pill-teal', text: `${t('maratonYourKm')}: ${myKm} / ${goal} km` }),
      el('span', { class: 'pill pill-coral', text: `😈 ${igno} km` })
    );

    if (ph === 'pick_cat') {
      if (!isActive) {
        return el('section', { class: 'card center-stage form-stack maraton-phone-shell' },
          el('div', { class: 'big-emoji', text: '🏁' }),
          el('h1', { class: 'phone-prompt', text: t('maratonPickingCat', { name: asStr(v.active_name, '?') }) }),
          raceMini,
          el('p', { class: 'small-note', text: t('maratonWatchTurn') })
        );
      }
      let selLevel = asNum(app.drafts.maratonLevel, 1);
      if (selLevel < 1 || selLevel > 3) selLevel = 1;
      const diffBtns = [];
      const diffRow = el('div', { class: 'maraton-lvl-row maraton-diff-picker', role: 'group', 'aria-label': t('maratonDifficulty') },
        [1, 2, 3].map((lv) => {
          const b = el('button', {
            type: 'button',
            class: `maraton-lvl-btn is-lvl-${lv} btn btn-chip maraton-diff-btn ${selLevel === lv ? 'is-selected btn-amber' : 'btn-secondary'}`,
            dataset: { level: String(lv) },
            'aria-pressed': selLevel === lv ? 'true' : 'false',
            text: `${maratonDifficultyStars(lv)} ${maratonDifficultyLabel(lv)}`,
            onClick: () => {
              selLevel = lv;
              app.drafts.maratonLevel = lv;
              diffBtns.forEach((btnNode, idx) => {
                const on = idx + 1 === lv;
                btnNode.classList.toggle('is-selected', on);
                btnNode.classList.toggle('btn-amber', on);
                btnNode.classList.toggle('btn-secondary', !on);
                btnNode.setAttribute('aria-pressed', on ? 'true' : 'false');
              });
            }
          });
          diffBtns.push(b);
          return b;
        })
      );
      const goalRow = (turn === 0 && me && me.is_vip)
        ? el('div', { class: 'maraton-goal-picker', role: 'group', 'aria-label': t('maratonGoalLabel') },
          el('span', { class: 'field-label', text: t('maratonGoalLabel') }),
          el('div', { class: 'maraton-goal-row btn-row' },
            [10, 21, 42].map((gVal) => el('button', {
              type: 'button',
              class: `btn btn-chip maraton-goal-btn ${goal === gVal ? 'is-selected btn-teal' : 'btn-secondary'}`,
              dataset: { goal: String(gVal) },
              'aria-pressed': goal === gVal ? 'true' : 'false',
              text: `${gVal} km`,
              onClick: (e) => sendAction('set_goal', { goal: gVal }, { btn: e.currentTarget })
            }))
          )
        )
        : null;

      return el('section', { class: 'card form-stack maraton-phone-shell' },
        el('div', { class: 'badge-row', style: { justifyContent: 'space-between' } },
          el('span', { class: 'pill pill-amber', text: t('maratonYourTurn') }),
          el('span', { id: 'maraton-goal-pill', class: 'pill pill-teal', text: `${goal} km` })
        ),
        goalRow,
        el('span', { class: 'field-label', text: t('maratonDifficulty') }),
        diffRow,
        el('h1', { class: 'phone-prompt', text: t('maratonPickCategory') }),
        el('div', { class: 'maraton-cat-grid is-phone' },
          MARATON_CATS.map((c) => el('button', {
            type: 'button',
            class: 'maraton-cat-card maraton-cat-btn as-press',
            style: { '--cat-accent': c.color },
            onClick: (e) => sendAction('pick_cat', { cat: c.id, level: selLevel }, { btn: e.currentTarget })
          },
            el('img', {
              class: 'maraton-cat-icon maraton-cat-img',
              src: assetUrl(c.art),
              alt: '',
              decoding: 'sync'
            }),
            el('span', { class: 'maraton-cat-label maraton-cat-title', text: app.lang === 'es' ? c.es : c.en })
          ))
        )
      );
    }

    const qText = maratonText(v.question_en, v.question_es);
    const opts = app.lang === 'es'
      ? (asArr(v.options_es).length ? asArr(v.options_es) : asArr(v.options_en))
      : (asArr(v.options_en).length ? asArr(v.options_en) : asArr(v.options_es));
    const elimIdx = v.elim_idx !== undefined && v.elim_idx !== null ? asNum(v.elim_idx, -1) : -1;
    const thievesTried = asArr(v.thieves_tried).map(String);

    if (ph === 'answer') {
      if (!isActive) {
        return el('section', { class: 'card center-stage form-stack maraton-phone-shell' },
          el('div', { class: 'big-emoji', text: '⚡' }),
          el('h1', { class: 'phone-prompt', text: t('maratonReadySteal') }),
          el('p', { class: 'subtitle', text: t('maratonAnsweringSolo', { name: asStr(v.active_name, '?') }) }),
          raceMini
        );
      }
      const optsShown = Boolean(v.options_shown);
      const artThumb = el('div', { class: 'maraton-art-card maraton-art-frame is-phone', style: { '--cat-accent': catMeta.color } },
        buildMaratonArtImg(v.art, catId, 'maraton-art-img', maratonCatLabel(catId))
      );
      if (!optsShown) {
        const dk = `m_solo_${turn}`;
        const soloIn = el('input', {
          type: 'text',
          id: 'maraton-solo-in',
          class: 'maraton-solo-input',
          maxlength: 80,
          autocomplete: 'off',
          value: app.drafts[dk] || '',
          placeholder: t('maratonSoloPlaceholder'),
          onInput: (e) => { app.drafts[dk] = e.target.value; soloIn.removeAttribute('aria-invalid'); errBox.hidden = true; }
        });
        const errBox = el('p', { class: 'field-error', role: 'alert', hidden: true });
        const submitBtn = el('button', { type: 'submit', class: 'btn btn-primary btn-xl btn-block', text: t('maratonSubmitSolo') });
        const doSolo = () => {
          const txt = soloIn.value.trim();
          if (!txt) {
            errBox.hidden = false;
            errBox.textContent = t('maratonSoloPlaceholder');
            soloIn.setAttribute('aria-invalid', 'true');
            soloIn.focus();
            return;
          }
          sendAction('submit_solo', { text: txt }, {
            btn: submitBtn,
            onSuccess: () => { delete app.drafts[dk]; }
          });
        };
        bindImeEnter(soloIn, doSolo);
        return el('section', { class: 'card form-stack maraton-phone-shell' },
          el('div', { class: 'badge-row', style: { justifyContent: 'space-between' } },
            el('span', { class: 'pill pill-teal', text: `${maratonCatLabel(catId)} · ${maratonDifficultyStars(level)}` }),
            el('span', { class: 'pill maraton-pts-pill is-solo', text: t('maratonPtsSolo') })
          ),
          artThumb,
          el('h1', { class: 'phone-prompt', text: qText }),
          el('form', { class: 'maraton-solo-form form-stack', onSubmit: (e) => { e.preventDefault(); doSolo(); } },
            el('label', { for: 'maraton-solo-in', class: 'visually-hidden', text: t('maratonSoloPlaceholder') }),
            soloIn,
            errBox,
            submitBtn
          ),
          el('div', { class: 'maraton-action-row btn-row' },
            el('button', {
              type: 'button',
              class: 'btn btn-amber maraton-btn-options',
              text: t('maratonShowOptions'),
              onClick: (e) => sendAction('show_options', {}, { btn: e.currentTarget })
            }),
            el('button', {
              type: 'button',
              class: 'btn btn-ghost maraton-btn-pass',
              text: t('maratonPass'),
              onClick: (e) => sendAction('pass', {}, { btn: e.currentTarget })
            })
          )
        );
      }
      return el('section', { class: 'card form-stack maraton-phone-shell' },
        el('div', { class: 'badge-row', style: { justifyContent: 'space-between' } },
          el('span', { class: 'pill pill-teal', text: `${maratonCatLabel(catId)} · ${maratonDifficultyStars(level)}` }),
          el('span', { class: 'pill maraton-pts-pill is-opts', text: t('maratonPtsOptions') })
        ),
        artThumb,
        el('h1', { class: 'phone-prompt', text: qText }),
        el('div', { class: 'maraton-opts-stack' },
          opts.map((opt, idx) => el('button', {
            type: 'button',
            class: 'maraton-opt-btn as-press',
            onClick: (e) => sendAction('submit_choice', { idx }, { btn: e.currentTarget })
          },
            el('span', { class: 'opt-letter maraton-opt-letter', text: String.fromCharCode(65 + idx) }),
            el('span', { class: 'maraton-opt-label', text: asStr(opt) })
          ))
        ),
        el('button', {
          type: 'button',
          class: 'btn btn-ghost maraton-btn-pass',
          text: t('maratonPass'),
          onClick: (e) => sendAction('pass', {}, { btn: e.currentTarget })
        })
      );
    }

    if (ph === 'steal') {
      if (isActive) {
        return el('section', { class: 'card center-stage form-stack maraton-phone-shell' },
          el('div', { class: 'big-emoji', text: '😬' }),
          el('h1', { class: 'phone-prompt', text: t('maratonOopsSteal') }),
          raceMini
        );
      }
      const alreadyTried = myPid && thievesTried.includes(myPid);
      if (alreadyTried) {
        return el('section', { class: 'card center-stage form-stack maraton-phone-shell' },
          el('div', { class: 'big-emoji', text: '⌛' }),
          el('h1', { class: 'phone-prompt', text: t('maratonMissedWait') }),
          raceMini
        );
      }
      if (!v.can_steal) {
        return el('section', { class: 'card center-stage form-stack maraton-phone-shell' },
          el('div', { class: 'big-emoji', text: '👀' }),
          el('h1', { class: 'phone-prompt', text: t('maratonStealOpen') }),
          raceMini
        );
      }
      return el('section', { class: 'card form-stack maraton-phone-shell maraton-steal-stage' },
        el('div', { class: 'maraton-steal-banner is-phone' },
          el('span', { class: 'maraton-steal-text', text: t('maratonStealCta') })
        ),
        el('h1', { class: 'phone-prompt', text: qText }),
        el('div', { class: 'maraton-opts-stack' },
          opts.map((opt, idx) => {
            const isElim = idx === elimIdx;
            return el('button', {
              type: 'button',
              class: `maraton-opt-btn as-press ${isElim ? 'is-elim' : ''}`.trim(),
              disabled: isElim,
              onClick: (e) => sendAction('steal', { idx }, { btn: e.currentTarget })
            },
              el('span', { class: 'opt-letter maraton-opt-letter', text: String.fromCharCode(65 + idx) }),
              el('span', { class: 'maraton-opt-label', text: asStr(opt) })
            );
          })
        )
      );
    }

    if (ph === 'reveal') {
      const outcome = asStr(v.outcome, 'ignorancia');
      const isIgno = outcome === 'ignorancia';
      const outcomeCls = outcome === 'solo_hit' ? 'is-solo' : (outcome === 'choice_hit' ? 'is-choice' : (outcome === 'stolen' ? 'is-steal' : 'is-ignorancia'));
      const winnerName = asStr(v.winner_name);
      const pts = asNum(v.points_awarded, 0);
      const outcomeTitle = outcome === 'solo_hit'
        ? t('maratonOutSolo', { name: winnerName || asStr(v.active_name), pts: pts || 2 })
        : (outcome === 'choice_hit'
          ? t('maratonOutChoice', { name: winnerName || asStr(v.active_name), pts: pts || 1 })
          : (outcome === 'stolen'
            ? t('maratonOutSteal', { name: winnerName, pts: pts || 1 })
            : t('maratonOutIgnorancia')));
      const ansText = maratonText(v.answer_en, v.answer_es) || (opts[asNum(v.correct_idx, -1)] ? asStr(opts[asNum(v.correct_idx)]) : '');
      const citRaw = maratonText(v.citation_en, v.citation_es);
      return el('section', { class: 'card form-stack maraton-phone-shell maraton-reveal-stage' },
        el('div', { class: `maraton-outcome-banner is-phone ${outcomeCls}` },
          isIgno
            ? el('img', { class: 'maraton-igno-mini', src: assetUrl('/maraton_art/ignorancia.svg'), alt: '', decoding: 'sync' })
            : null,
          el('span', { class: 'maraton-outcome-text', text: outcomeTitle })
        ),
        el('div', { class: 'maraton-answer-card' },
          el('span', { class: 'pill pill-lime', text: t('maratonCorrectAnswer') }),
          el('strong', { class: 'maraton-answer-text', text: ansText })
        ),
        citRaw ? el('div', { class: 'maraton-citation-plaque', text: formatMaratonCitation(citRaw) }) : null,
        raceMini
      );
    }

    return el('section', { class: 'card center-stage maraton-phone-shell' },
      el('h1', { class: 'phone-prompt', text: gameTitle('maraton') }),
      raceMini
    );
  }

  /* ------------------------------------------------------------------ */
  /* 13. TV Stage Renderer                                              */
  /* ------------------------------------------------------------------ */
  function updateTvTopbarControls() {
    const langBtn = document.getElementById('tv-lang-btn');
    if (langBtn) langBtn.textContent = t('switchLang');
    const audioBtn = document.getElementById('tv-audio-btn');
    if (audioBtn) {
      audioBtn.textContent = SFX.muted ? '🔇' : '🔊';
      audioBtn.setAttribute('aria-pressed', SFX.muted ? 'false' : 'true');
      audioBtn.setAttribute('aria-label', SFX.muted ? t('audioOff') : t('audioOn'));
    }
    const voiceBtn = document.getElementById('tv-voice-btn');
    if (voiceBtn) {
      voiceBtn.textContent = VOICE.enabled ? '🎙️' : '🔕';
      voiceBtn.setAttribute('aria-pressed', VOICE.enabled ? 'true' : 'false');
      voiceBtn.setAttribute('aria-label', VOICE.enabled ? t('hostVoiceOn') : t('hostVoiceOff'));
    }
    const lobbyAudioBtn = document.getElementById('tv-lobby-audio-btn');
    if (lobbyAudioBtn) {
      lobbyAudioBtn.textContent = SFX.muted ? `🔇 ${t('audioOff')}` : `🔊 ${t('audioOn')}`;
      lobbyAudioBtn.setAttribute('aria-pressed', SFX.muted ? 'false' : 'true');
    }
    const lobbyVoiceBtn = document.getElementById('tv-lobby-voice-btn');
    if (lobbyVoiceBtn) {
      lobbyVoiceBtn.textContent = VOICE.enabled ? `🎙️ ${t('hostVoiceOn')}` : `🔕 ${t('hostVoiceOff')}`;
      lobbyVoiceBtn.setAttribute('aria-pressed', VOICE.enabled ? 'true' : 'false');
    }
    const skipBtn = document.getElementById('tv-skip-btn');
    if (skipBtn) {
      skipBtn.textContent = t('skip');
      skipBtn.hidden = Boolean(app.state && app.state.phase === 'gameover');
    }
    const lobbyBtn = document.getElementById('tv-lobby-btn');
    if (lobbyBtn) lobbyBtn.textContent = t('lobby');
  }

  function toggleTvAudio() {
    SFX.unlock();
    SFX.muted = !SFX.muted;
    try { localStorage.setItem(AUDIO_MUTE_KEY, SFX.muted ? '1' : '0'); } catch {}
    if (hasPartyAssets()) {
      try {
        window.PartyAssets.setMuted(SFX.muted);
        if (!SFX.muted) updateTvMusic(app.state);
      } catch {}
    }
    if (SFX.muted) {
      VOICE.stop();
    }
    updateTvTopbarControls();
    if (!SFX.muted) SFX.play('join');
  }

  function toggleTvVoice() {
    SFX.unlock();
    VOICE.enabled = !VOICE.enabled;
    if (!VOICE.enabled) {
      VOICE.stop();
    } else if (!SFX.muted) {
      const st = app.state;
      const isLobby = !st || st.phase === 'lobby' || st.game_id === 'lobby';
      if (isLobby) {
        const fallback = `${t('appTitle')}. ${t('roomCode')} ${app.room.split('').join(' ')}`;
        VOICE.playClip('lobby_welcome', `toggle|lobby|${app.lang}|${Date.now()}`, fallback, app.lang);
      } else {
        const voiceKey = resolveVoiceKey(null, st, false);
        let speech = '';
        if (app.rawStateJson) {
          try { speech = asStr(BendUI.host_speech(app.rawStateJson)); } catch {}
        }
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
        ...rays,
        // Sweeping cyan & magenta crossed arena spotlights
        svgEl('g', { class: 'scenery-spot-l', style: 'transform-origin: 110px 0px;' },
          svgEl('polygon', { points: '50,-20 170,-20 690,740 310,740', fill: '#38bdf8', opacity: 0.14 })
        ),
        svgEl('g', { class: 'scenery-spot-r', style: 'transform-origin: 1170px 0px;' },
          svgEl('polygon', { points: '1110,-20 1230,-20 970,740 590,740', fill: '#fb7185', opacity: 0.15 })
        ),
        // Wrestling ring turnbuckle ropes along left & right edges
        svgEl('line', { x1: 0, y1: 180, x2: 1280, y2: 180, stroke: '#ffffff', 'stroke-width': 3, opacity: 0.16 }),
        svgEl('line', { x1: 0, y1: 310, x2: 1280, y2: 310, stroke: '#ff2d6f', 'stroke-width': 3, opacity: 0.18 }),
        svgEl('line', { x1: 0, y1: 440, x2: 1280, y2: 440, stroke: '#38bdf8', 'stroke-width': 3, opacity: 0.18 }),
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
    const svg = buildWorldScenerySvg(gid, ph);
    replaceChildrenSafe(host, svg);
  }

  function getActivePlayerId(st) {
    const v = (st && st.view) || {};
    if (v.active_pid) return asStr(v.active_pid);
    if (v.storyteller_id) return asStr(v.storyteller_id);
    if (v.presenter_id) return asStr(v.presenter_id);
    if (v.active_player_id) return asStr(v.active_player_id);
    return '';
  }

  function selectCastBarPlayers(players, activePid) {
    const list = asArr(players);
    const n = list.length;
    if (n <= 8) return { density: 'few', shown: list, overflow: 0 };
    const ranked = [...list].sort((a, b) => asNum(b.score) - asNum(a.score));
    const cap = n <= 16 ? 10 : 8;
    const topCount = n <= 16 ? Math.min(cap, n) : 6;
    const chosen = [];
    const seen = new Set();
    const pushIfNew = (p) => {
      if (!p) return;
      const pid = asStr(p.id || p.name);
      if (seen.has(pid) || chosen.length >= cap) return;
      seen.add(pid);
      chosen.push(p);
    };
    if (activePid) {
      pushIfNew(list.find((p) => asStr(p.id) === activePid || asStr(p.name) === activePid));
    }
    ranked.slice(0, topCount).forEach(pushIfNew);
    list.forEach((p) => {
      if (chosen.length < cap && (p.is_active || p.is_presenter)) pushIfNew(p);
    });
    ranked.forEach((p) => {
      if (chosen.length < cap) pushIfNew(p);
    });
    return {
      density: n <= 16 ? 'medium' : 'crowd',
      shown: chosen,
      overflow: Math.max(0, n - chosen.length)
    };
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
    if (hide) {
      delete bar.dataset.density;
      app.lastCastKey = '';
      replaceChildrenSafe(bar, null);
      return;
    }
    const activePid = getActivePlayerId(st);
    const key = `${activePid}|` + players.map((p) => `${asStr(p.id || p.name)}:${asNum(p.score)}:${p.submitted ? 1 : 0}`).join('|');
    if (key === app.lastCastKey) return;
    app.lastCastKey = key;
    const { density, shown, overflow } = selectCastBarPlayers(players, activePid);
    bar.dataset.density = density;
    const nodes = shown.map((p) => {
      const pid = asStr(p.id || p.name);
      const isAct = Boolean(activePid && (pid === activePid || asStr(p.id) === activePid));
      return el('div', {
        class: `cast-pod ${p.submitted ? 'is-done' : ''} ${isAct ? 'is-active' : ''}`.trim()
      },
        buildAvatarDot(p, 'cast-avatar'),
        el('span', { class: 'cast-name', text: density === 'crowd' ? shortName(p.name, 9) : asStr(p.name) }),
        el('span', { class: 'cast-score', text: String(asNum(p.score)) }),
        p.submitted ? el('span', { class: 'cast-check', 'aria-label': t('submitted'), text: '✓' }) : null
      );
    });
    if (overflow > 0) {
      nodes.push(el('span', { class: 'cast-more-pill', text: `+${overflow}` }));
    }
    replaceChildrenSafe(bar, nodes);
  }

  function buildHubSpotlight(selGid, st) {
    const meta = GAME_META[selGid] || GAME_META.quip_clash;
    const styleKey = GAME_STYLE_MAP[selGid] || 'cartoon';
    const artUrl = getGameCardArtUrl(selGid);
    const minP = minPlayersForGame(selGid);
    const maxP = asNum(meta.max, 32);
    const pCount = asArr(st && st.players).length;
    const canStart = pCount >= minP;
    const spotImg = artUrl
      ? el('img', {
        id: 'hub-spot-art',
        class: 'hub-spot-art',
        src: artUrl,
        alt: '',
        decoding: 'sync',
        loading: 'eager'
      })
      : null;
    if (spotImg && selGid === 'maraton') {
      spotImg.addEventListener('error', () => {
        if (!spotImg.dataset.fellBackLocal) {
          spotImg.dataset.fellBackLocal = '1';
          spotImg.setAttribute('src', assetUrl('/maraton_art/lobby_card.svg'));
        }
      }, { once: true });
    }
    return el('section', {
      id: 'hub-spotlight',
      class: 'hub-spotlight',
      dataset: { game: selGid, style: styleKey, lang: app.lang }
    },
      spotImg,
      el('div', { class: 'hub-spot-scrim', 'aria-hidden': 'true' }),
      el('div', { class: 'hub-spot-content' },
        el('div', { class: 'hub-spot-logo', id: 'hub-spot-logo' }, buildGameLogoSvg(selGid, app.lang)),
        el('div', { class: 'hub-spot-meta', id: 'hub-spot-meta' },
          selGid === 'maraton' ? el('span', { class: 'pill pill-amber hub-new-pill', text: t('newBadge') }) : null,
          el('span', { class: 'pill pill-teal', text: genreTag(selGid) }),
          el('span', { class: 'pill pill-ghost', text: `${minP}–${maxP} ${t('playersShort')}` })
        ),
        el('p', { class: 'hub-spot-desc', id: 'hub-spot-desc', text: gameHook(selGid) }),
        el('div', {
          class: `hub-spot-cta ${canStart ? 'is-ready' : ''}`.trim(),
          id: 'hub-spot-cta',
          text: canStart ? t('hubStartCue') : t('hubNeedPlayers', { n: minP })
        })
      )
    );
  }

  function renderTV(st) {
    const topbar = document.getElementById('tv-topbar');
    const main = document.getElementById('stage-main');
    if (!main) return;
    updateTvBackdrop(st);
    const gid = asStr(st.game_id);
    const ph = asStr(st.phase);
    const isLobby = ph === 'lobby' || gid === 'lobby';
    const selGid = GAME_META[st.selected_game] ? st.selected_game : 'quip_clash';
    document.body.dataset.game = isLobby ? 'lobby' : gid;
    document.body.dataset.phase = isLobby ? 'lobby' : ph;
    if (isLobby) {
      document.body.dataset.hubFocus = selGid;
    } else {
      delete document.body.dataset.hubFocus;
    }
    updateTvWorldScenery(isLobby ? 'lobby' : gid, isLobby ? 'lobby' : ph);
    updateTvCastBar(st);
    if (topbar) topbar.hidden = isLobby;
    if (!isLobby) {
      const bb = document.getElementById('tv-brand-badge');
      if (bb && bb.dataset.gameId !== gid) {
        bb.dataset.gameId = gid;
        replaceChildrenSafe(bb, gameIconSvg(gid), el('span', { class: 'brand-pack-tag', text: PACK_TAGS[gid] || 'PARTY' }));
      }
      const gt = document.getElementById('tv-game-title');
      if (gt && (gt.dataset.logoGame !== gid || gt.dataset.logoLang !== app.lang)) {
        gt.dataset.logoGame = gid;
        gt.dataset.logoLang = app.lang;
        replaceChildrenSafe(gt, buildGameLogoSvg(gid, app.lang, true));
      }
      const rb = document.getElementById('tv-round-badge');
      if (rb) {
        rb.textContent = gid === 'maraton'
          ? `${t('maratonTurn', { n: asNum(st.view && st.view.turn, 0) + 1 })} · ${asNum(st.view && st.view.goal, 42)} km`
          : (asNum(st.total_rounds) > 0
            ? t('roundLabel', { r: asNum(st.round, 1), t: asNum(st.total_rounds) })
            : t('roundSingle', { r: asNum(st.round, 1) }));
      }
      const rm = document.getElementById('tv-room-mini');
      if (rm) rm.textContent = app.room;
      updateTvTopbarControls();
    }
    triggerStageStinger(gid, ph, st);

    const key = computeScreenKey(st);
    if (key === app.lastScreenKey) {
      patchLiveAreas(st);
      return;
    }
    app.lastScreenKey = key;

    if (isLobby) {
      const params = new URLSearchParams(window.location.search);
      const publicBase = sanitizeServerBase(params.get('public'));
      const proto = window.location.protocol === 'https:' ? 'https:' : 'http:';
      const joinUrl = publicBase
        ? `${publicBase}/?room=${app.room}`
        : `${proto}//${window.location.host}/?room=${app.room}`;
      const joinUrlDisplay = publicBase
        ? `${publicBase.replace(/^https?:\/\//, '')}/?room=${app.room}`
        : `${window.location.host}/?room=${app.room}`;
      const qr = buildQrSvg(joinUrl, `${t('scanToJoin')} ${joinUrl}`);
      const langBtn = el('button', {
        type: 'button',
        id: 'tv-lobby-lang-btn',
        class: 'btn btn-chip btn-secondary',
        text: app.lang === 'es' ? '🇺🇸 EN' : '🇲🇽 ES-MX',
        onClick: () => sendAction('set_lang', { lang: app.lang === 'es' ? 'en' : 'es' })
      });
      const audioBtn = el('button', {
        type: 'button',
        id: 'tv-lobby-audio-btn',
        class: 'btn btn-chip btn-secondary',
        'aria-pressed': SFX.muted ? 'false' : 'true',
        text: SFX.muted ? `🔇 ${t('audioOff')}` : `🔊 ${t('audioOn')}`,
        onClick: toggleTvAudio
      });
      const voiceBtn = el('button', {
        type: 'button',
        id: 'tv-lobby-voice-btn',
        class: 'btn btn-chip btn-secondary',
        'aria-pressed': VOICE.enabled ? 'true' : 'false',
        text: VOICE.enabled ? `🎙️ ${t('hostVoiceOn')}` : `🔕 ${t('hostVoiceOff')}`,
        onClick: toggleTvVoice
      });
      const players = asArr(st.players);
      const density = playerDensity(players.length);

      const content = el('div', { class: 'hub-shell has-header' },
        el('div', { class: 'hub-header' },
          el('div', { class: 'hub-brand-cluster' },
            el('div', { class: 'hub-pack-crest' }, buildPackCrestSvg(app.lang)),
            el('span', { class: 'on-air-badge' },
              el('span', { class: 'as-live-dot', 'aria-hidden': 'true' }),
              t('onAir')
            ),
            el('p', { class: 'hub-tagline', text: t('lobbyTag') })
          ),
          el('div', { class: 'tv-lobby-actions' }, langBtn, audioBtn, voiceBtn)
        ),
        el('div', { class: 'lobby-hero-grid' },
          buildHubSpotlight(selGid, st),
          el('aside', { class: 'hub-join-ticket' },
            el('div', { class: 'hub-ticket-top' },
              el('div', { class: 'hub-ticket-code-col hub-ticket-code' },
                el('span', { class: 'pill pill-teal', text: t('roomCode') }),
                el('div', { class: 'room-code-giant', text: app.room }),
                el('p', { class: 'small-note', text: t('scanToJoin') }),
                el('p', { class: 'join-url-hint', text: joinUrlDisplay })
              ),
              el('div', { class: 'qr-frame' }, qr)
            ),
            el('div', {
              id: 'live-players-dock',
              class: 'hub-player-dock',
              dataset: { density }
            },
              el('div', { class: 'hub-dock-head' },
                el('span', {
                  class: 'hub-dock-title',
                  id: 'live-player-count',
                  text: `${t('playersJoined')} (${players.length} / 32)`
                })
              ),
              buildHubPlayerDock(players)
            )
          )
        ),
        buildGameCards(st.view && st.view.games, selGid, (id) => sendAction('select_game', { game: id }), false)
      );
      replaceChildrenSafe(main, content);
      return;
    }

    const stageNode = renderGameView(st, true);
    if (stageNode && stageNode.classList && !stageNode.classList.contains('as-stamp') && !stageNode.classList.contains('as-card-rise')) {
      stageNode.classList.add('as-stage-enter');
    }
    replaceChildrenSafe(main, stageNode);
  }

  /* ------------------------------------------------------------------ */
  /* 14. Phone Controller Renderer                                      */
  /* ------------------------------------------------------------------ */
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
        if (!existingImg || existingImg.getAttribute('src') !== avatarUrl) {
          replaceChildrenSafe(av, el('img', { class: 'avatar-img', src: avatarUrl, alt: '', decoding: 'async' }));
        }
      } else {
        av.classList.remove('has-avatar-img');
        av.textContent = asStr(me.avatar, '😀');
      }
    }
    const nm = document.getElementById('phone-player-name');
    if (nm && me) nm.textContent = asStr(me.name);
    const mt = document.getElementById('phone-player-meta');
    if (mt) mt.textContent = `${app.room} · ${me && me.is_vip ? t('vipBadge') + ' · ' : ''}${gameTitle(st.game_id)}`;
    const sc = document.getElementById('phone-score-badge');
    if (sc && me) sc.textContent = String(asNum(me.score));
  }

  function renderPhoneJoin() {
    document.body.dataset.game = 'join';
    document.body.dataset.phase = 'join';
    const topbar = document.getElementById('phone-topbar');
    if (topbar) topbar.hidden = true;
    const main = document.getElementById('phone-main');
    if (!main) return;

    const params = new URLSearchParams(window.location.search);
    const urlRoom = (params.get('room') || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
    const roomIn = el('input', {
      type: 'text',
      id: 'room-input',
      name: 'room',
      class: 'room-code-input',
      maxlength: 4,
      required: true,
      autocomplete: 'off',
      autocorrect: 'off',
      autocapitalize: 'characters',
      spellcheck: 'false',
      enterkeyhint: 'next',
      placeholder: t('roomPlaceholder'),
      value: urlRoom || app.drafts.joinRoom || '',
      onInput: (e) => {
        const up = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
        e.target.value = up;
        app.drafts.joinRoom = up;
        roomIn.removeAttribute('aria-invalid');
        errBox.hidden = true;
      }
    });
    const nameIn = el('input', {
      type: 'text',
      id: 'name-input',
      name: 'name',
      maxlength: 16,
      required: true,
      autocomplete: 'nickname',
      enterkeyhint: 'go',
      placeholder: t('namePlaceholder'),
      value: app.drafts.joinName || '',
      onInput: (e) => {
        app.drafts.joinName = e.target.value;
        nameIn.removeAttribute('aria-invalid');
        errBox.hidden = true;
      }
    });
    const errBox = el('div', { class: 'field-error', role: 'alert', hidden: !app.joinError, text: app.joinError });
    const joinBtn = el('button', { type: 'submit', id: 'join-btn', class: 'btn btn-primary btn-xl btn-block', text: t('joinBtn') });

    const doJoin = async () => {
      const code = roomIn.value.trim().toUpperCase();
      const name = nameIn.value.trim();
      if (code.length !== 4) {
        errBox.hidden = false; errBox.textContent = t('invalidRoom');
        roomIn.setAttribute('aria-invalid', 'true'); roomIn.focus();
        return;
      }
      if (!name) {
        errBox.hidden = false; errBox.textContent = t('invalidName');
        nameIn.setAttribute('aria-invalid', 'true'); nameIn.focus();
        return;
      }
      joinBtn.disabled = true;
      joinBtn.textContent = t('joining');
      try {
        const res = await postJson(apiUrl('/api/room/join'), { room: code, name });
        if (!res.ok) {
          errBox.hidden = false;
          errBox.textContent = res.data.message || res.data.error || t('roomExpired');
          joinBtn.disabled = false;
          joinBtn.textContent = t('joinBtn');
          return;
        }
        const sess = {
          room: asStr(res.data.room_code, code).toUpperCase(),
          player_id: asStr(res.data.player_id),
          token: asStr(res.data.token),
          name: asStr(res.data.name, name)
        };
        saveSession(sess);
        app.room = sess.room;
        app.version = 0;
        app.lastScreenKey = '';
        app.joinError = '';
        delete app.drafts.joinRoom;
        schedulePoll(10);
      } catch {
        errBox.hidden = false;
        errBox.textContent = t('connectionLost');
        joinBtn.disabled = false;
        joinBtn.textContent = t('joinBtn');
      }
    };

    bindImeEnter(nameIn, doJoin);
    const form = el('form', { class: 'card form-stack', onSubmit: (e) => { e.preventDefault(); doJoin(); } },
      el('div', { style: { textAlign: 'center' } },
        el('h1', { class: 'brand-display brand-display-sm', text: t('appTitle') }),
        el('p', { class: 'subtitle', text: t('joinSubtitle') })
      ),
      el('div', { class: 'field' }, el('label', { for: 'room-input', text: t('roomLabel') }), roomIn),
      el('div', { class: 'field' }, el('label', { for: 'name-input', text: t('nameLabel') }), nameIn),
      errBox,
      joinBtn
    );

    let serverBox = null;
    if (IS_TAURI || Boolean(app.serverBase)) {
      const serverIn = el('input', {
        type: 'text',
        id: 'server-url-input',
        name: 'server_url',
        autocomplete: 'off',
        autocorrect: 'off',
        autocapitalize: 'none',
        spellcheck: 'false',
        placeholder: t('serverUrlPlaceholder'),
        value: app.serverBase || ''
      });
      const serverStatus = el('p', { class: 'small-note', text: app.serverBase ? `→ ${app.serverBase}` : '' });
      const serverForm = el('form', {
        class: 'form-stack',
        onSubmit: (e) => {
          e.preventDefault();
          const raw = serverIn.value.trim();
          if (!raw) {
            saveServerBase('');
            serverStatus.textContent = '';
            showToast(t('serverSaved'), 'ok');
            initPartyAssets();
            return;
          }
          const cleaned = saveServerBase(raw);
          if (!cleaned) {
            serverStatus.textContent = t('serverUrlPlaceholder');
            serverIn.setAttribute('aria-invalid', 'true');
            return;
          }
          serverIn.removeAttribute('aria-invalid');
          serverIn.value = cleaned;
          serverStatus.textContent = `→ ${cleaned}`;
          showToast(t('serverSaved'), 'ok');
          initPartyAssets();
        }
      },
        el('div', { class: 'field' }, el('label', { for: 'server-url-input', text: t('serverUrlLabel') }), serverIn),
        el('button', { type: 'submit', class: 'btn btn-secondary btn-block', text: t('serverSave') }),
        serverStatus
      );
      serverBox = el('details', { class: 'server-details', open: true },
        el('summary', { text: t('serverSettings') }),
        serverForm
      );
    }

    const langToggle = el('button', {
      type: 'button',
      class: 'btn btn-ghost btn-chip',
      style: { alignSelf: 'center' },
      text: app.lang === 'es' ? '🇺🇸 English' : '🇲🇽 Español (MX)',
      onClick: () => { app.lang = app.lang === 'es' ? 'en' : 'es'; document.documentElement.lang = app.lang === 'es' ? 'es-MX' : 'en'; renderPhoneJoin(); }
    });
    replaceChildrenSafe(main, form, serverBox, langToggle);
  }

  function renderPhone(st) {
    const main = document.getElementById('phone-main');
    if (!main) return;
    const gid = asStr(st.game_id);
    const ph = asStr(st.phase);
    const isLobby = ph === 'lobby' || gid === 'lobby';
    document.body.dataset.game = isLobby ? 'lobby' : gid;
    document.body.dataset.phase = isLobby ? 'lobby' : ph;
    const me = getMe(st);
    updatePhoneTopbar(st);

    const key = computeScreenKey(st);
    if (key === app.lastScreenKey) {
      patchLiveAreas(st);
      return;
    }
    app.lastScreenKey = key;
    try { window.scrollTo(0, 0); } catch {}

    if (isLobby) {
      const vip = getVip(st);
      const isVip = Boolean(me && me.is_vip);
      const selGid = asStr(st.selected_game, 'quip_clash');
      const minNeeded = minPlayersForGame(selGid);
      const pCount = asArr(st.players).length;
      const canStart = pCount >= minNeeded;
      const density = playerDensity(pCount);
      if (isVip) {
        replaceChildrenSafe(main,
          el('section', { class: 'card card-amber phone-vip-card' },
            el('div', { class: 'badge-row', style: { justifyContent: 'space-between' } },
              el('span', { class: 'pill pill-amber', text: `👑 ${t('youAreVip')}` }),
              el('button', {
                type: 'button',
                class: 'btn btn-chip btn-secondary',
                text: app.lang === 'es' ? '🇺🇸 EN' : '🇲🇽 ES',
                onClick: () => sendAction('set_lang', { lang: app.lang === 'es' ? 'en' : 'es' })
              })
            ),
            el('button', {
              type: 'button',
              id: 'phone-start-btn',
              class: 'btn btn-primary btn-xl btn-block',
              disabled: !canStart,
              text: canStart ? `${t('startGame')} · ${gameTitle(selGid)}` : t('needMinPlayers', { n: minNeeded }),
              onClick: (e) => sendAction('start_game', { game: selGid }, { btn: e.currentTarget })
            })
          ),
          el('section', { class: 'card hub-player-dock', dataset: { density } },
            el('h2', { class: 'section-title', id: 'live-player-count', text: `${t('playersJoined')} (${pCount} / 32)` }),
            buildPlayerChips(st.players, false, false, true)
          ),
          el('section', { class: 'card' },
            el('h2', { class: 'section-title', text: t('chooseGame') }),
            buildGameCards(st.view && st.view.games, selGid, (id) => sendAction('select_game', { game: id }), true)
          )
        );
      } else {
        const selMeta = GAME_META[selGid] || {};
        replaceChildrenSafe(main,
          el('section', { class: 'card card-accent center-stage phone-wait-card', dataset: { style: GAME_STYLE_MAP[selGid] || 'cartoon' } },
            el('div', { class: 'big-emoji', text: selMeta.icon || '🎉' }),
            el('div', { class: 'phone-wait-logo' }, buildGameLogoSvg(selGid, app.lang)),
            el('span', { class: 'pill pill-teal', text: genreTag(selGid) }),
            el('p', { class: 'subtitle', id: 'live-wait-vip', text: t('waitForVip', { vip: vip ? vip.name : 'VIP', game: gameTitle(selGid) }) })
          ),
          el('section', { class: 'card hub-player-dock', dataset: { density } },
            el('h2', { class: 'section-title', id: 'live-player-count', text: `${t('playersJoined')} (${pCount} / 32)` }),
            buildPlayerChips(st.players, false, false, true)
          )
        );
      }
      return;
    }

    const stageNode = renderGameView(st, false);
    if (stageNode && stageNode.classList && !stageNode.classList.contains('as-stamp') && !stageNode.classList.contains('as-card-rise')) {
      stageNode.classList.add('as-stage-enter');
    }
    replaceChildrenSafe(main, stageNode);
  }

  /* ------------------------------------------------------------------ */
  /* 15. Boot, Asset Manifest Loader & Host Controls Wiring             */
  /* ------------------------------------------------------------------ */
  async function initPartyAssets() {
    if (!window.PartyAssets || typeof window.PartyAssets.init !== 'function') return;
    try {
      await window.PartyAssets.init(apiUrl('/assets'));
      app.assetsReady = true;
      if (ROLE === 'tv') {
        try { window.PartyAssets.setMuted(SFX.muted); } catch {}
        updateTvBackdrop(app.state);
        updateTvMusic(app.state);
        if (app.state) {
          app.lastScreenKey = '';
          renderTV(app.state);
        }
      } else {
        if (app.state) {
          updatePhoneTopbar(app.state);
          const isLobby = app.state.phase === 'lobby' || app.state.game_id === 'lobby';
          if (isLobby) {
            app.lastScreenKey = '';
            renderPhone(app.state);
          }
        } else if (!app.session) {
          const activeTag = document.activeElement ? document.activeElement.tagName : '';
          if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
            renderPhoneJoin();
          }
        }
      }
    } catch {
      app.assetsReady = false;
    }
  }

  function initTv() {
    const langBtn = document.getElementById('tv-lang-btn');
    if (langBtn) langBtn.addEventListener('click', () => sendAction('set_lang', { lang: app.lang === 'es' ? 'en' : 'es' }));
    const audioBtn = document.getElementById('tv-audio-btn');
    if (audioBtn) audioBtn.addEventListener('click', toggleTvAudio);
    const voiceBtn = document.getElementById('tv-voice-btn');
    if (voiceBtn) voiceBtn.addEventListener('click', toggleTvVoice);
    const skipBtn = document.getElementById('tv-skip-btn');
    if (skipBtn) skipBtn.addEventListener('click', () => sendAction('skip_timer', {}));
    const lobbyBtn = document.getElementById('tv-lobby-btn');
    if (lobbyBtn) lobbyBtn.addEventListener('click', () => sendAction('back_to_lobby', {}));

    const params = new URLSearchParams(window.location.search);
    const paramRoom = (params.get('room') || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
    const saved = paramRoom || loadTvRoom();
    if (saved) {
      app.room = saved;
      saveTvRoom(saved);
      schedulePoll(10);
    } else {
      createTvRoom();
    }
  }

  function initPhone() {
    const leaveBtn = document.getElementById('phone-leave-btn');
    const dialog = document.getElementById('leave-dialog');
    const cancelBtn = document.getElementById('leave-cancel-btn');
    const confirmBtn = document.getElementById('leave-confirm-btn');
    if (leaveBtn && dialog) {
      leaveBtn.addEventListener('click', () => {
        document.getElementById('leave-dialog-title').textContent = t('leaveTitle');
        document.getElementById('leave-dialog-body').textContent = t('leaveBody');
        cancelBtn.textContent = t('stay');
        confirmBtn.textContent = t('leave');
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else { saveSession(null); app.room = ''; app.state = null; app.lastScreenKey = ''; renderPhoneJoin(); }
      });
    }
    if (cancelBtn && dialog) cancelBtn.addEventListener('click', () => dialog.close());
    if (confirmBtn && dialog) confirmBtn.addEventListener('click', () => {
      dialog.close();
      clearTimeout(app.pollTimer);
      saveSession(null);
      app.room = '';
      app.state = null;
      app.version = 0;
      app.lastScreenKey = '';
      app.joinError = '';
      renderPhoneJoin();
    });

    const saved = loadSession();
    const params = new URLSearchParams(window.location.search);
    const urlRoom = (params.get('room') || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4);
    if (saved && (!urlRoom || urlRoom === saved.room)) {
      app.session = saved;
      app.room = saved.room;
      schedulePoll(10);
    } else {
      renderPhoneJoin();
    }
  }

  app.serverBase = loadServerBase();
  applyBendLayout();
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(applyBendLayout);
  }, { passive: true });

  initPartyAssets();

  if (ROLE === 'tv') {
    bootStage3D();
    initTv();
  } else {
    initPhone();
  }
})();
