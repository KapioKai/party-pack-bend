/* Party Pack Bend — Renderers for Classic Games (1–5) */
import { el, svgEl, asStr, asNum, asArr, bindImeEnter, replaceChildrenSafe } from './dom.js';
import { buildComicBurstSvg, buildVsBoltSvg, buildMotifSvg } from './svg_art.js';
import { createDrawingWidget, renderDrawingCanvas } from './canvas_studio.js';
import { iconSvg, iconLabel, buildAvatarFallbackSvg } from './icons.js';
import { buildRomanColumnWidget, buildReactionGraphCard } from './roman_column.js';

function makeVsBolt(label = 'VS') {
  const bolt = buildVsBoltSvg(label);
  if (bolt && bolt.classList) bolt.classList.add('as-enter-vs');
  return bolt;
}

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

function splitQuipLines(o) {
  const lines = [];
  const t1 = asStr(o && o.text).trim();
  const t2 = asStr(o && o.text2).trim();
  const t3 = asStr(o && o.text3).trim();
  if (t1) lines.push(t1);
  if (t2) {
    if (t2.includes(' / ') && !t3) {
      t2.split(' / ').map((s) => s.trim()).filter(Boolean).forEach((s) => lines.push(s));
    } else {
      lines.push(t2);
    }
  }
  if (t3) lines.push(t3);
  return lines.length ? lines : ['—'];
}

function renderQuipTextBlock(o, cls = 'option-text') {
  const lines = splitQuipLines(o);
  if (lines.length === 1) return el('p', { class: cls, text: lines[0] });
  return el('div', { class: 'qc-stacked-lines' },
    lines.map((ln, idx) => el('p', { class: idx === 0 ? cls : `${cls} qc-sub-line`, text: ln }))
  );
}

function safeCreateDrawing(draftKey, ctx, extraOpts = {}) {
  const { app, getBendUI, t, playSfx } = ctx;
  return createDrawingWidget({
    draftKey,
    draftsMap: app.drawingDrafts,
    t,
    getBendUI,
    onSfx: playSfx,
    ...extraOpts
  });
}

function safeRenderDrawing(drawingJson, label, ctx, extraOpts = {}) {
  return renderDrawingCanvas(drawingJson, label, ctx.t, ctx.getBendUI, extraOpts);
}

function readAudioMuted(ctx) {
  if (ctx && typeof ctx.isAudioMuted === 'function') {
    try { return Boolean(ctx.isAudioMuted()); } catch {}
  }
  const phoneAudio = typeof document !== 'undefined' ? document.getElementById('phone-audio-btn') : null;
  if (phoneAudio && phoneAudio.hasAttribute('aria-pressed')) {
    return phoneAudio.getAttribute('aria-pressed') === 'false';
  }
  return false;
}

function buildFsTopbarControls(st, ctx, tr, extraRightNode = null) {
  const t = ctx.t;
  const timerVal = asNum(st && st.timer_left);
  const timerEl = el('span', {
    id: 'draw-fs-timer',
    class: `draw-fs-timer${timerVal > 0 && timerVal <= 10 ? ' is-urgent' : ''}`,
    role: 'timer',
    'aria-live': 'off',
    text: timerVal > 0 ? `${Math.ceil(timerVal)}s` : '--'
  });

  const syncAudioIcon = (btn) => {
    const muted = readAudioMuted(ctx);
    btn.setAttribute('aria-pressed', muted ? 'false' : 'true');
    btn.setAttribute('aria-label', muted ? t('audioOff') : t('audioOn'));
    replaceChildrenSafe(btn, iconSvg(muted ? 'sound_off' : 'sound_on', { size: 16 }));
  };

  const audioBtn = el('button', {
    type: 'button',
    id: 'draw-fs-audio-btn',
    class: 'draw-fs-icon-btn',
    'aria-label': t('audioOn'),
    onClick: (e) => {
      if (typeof ctx.toggleAudio === 'function') {
        ctx.toggleAudio(e);
      } else {
        const fallback = document.getElementById('phone-audio-btn');
        if (fallback) fallback.click();
      }
      syncAudioIcon(e.currentTarget);
    }
  });
  syncAudioIcon(audioBtn);

  const leaveBtn = el('button', {
    type: 'button',
    id: 'draw-fs-leave-btn',
    class: 'draw-fs-icon-btn is-leave',
    'aria-label': tr('leave', 'Leave', 'Salir'),
    onClick: (e) => {
      if (typeof ctx.openLeaveDialog === 'function') {
        ctx.openLeaveDialog(e);
      } else {
        const fallback = document.getElementById('phone-leave-btn');
        if (fallback) fallback.click();
      }
    }
  }, iconSvg('close', { size: 16 }));

  return { timerEl, extraRightNode, audioBtn, leaveBtn };
}

function buildFsPromptToggle(shortTitle, popoverChildren, { hasDot = false, ariaLabel = 'Prompt details' } = {}) {
  const popover = el('div', { class: 'draw-fs-prompt-popover', role: 'dialog', hidden: true });
  const promptBtn = el('button', {
    type: 'button',
    class: 'draw-fs-prompt-btn',
    'aria-expanded': 'false',
    'aria-label': ariaLabel
  },
    el('span', { class: 'draw-fs-prompt-text', text: shortTitle }),
    hasDot ? el('span', { class: 'draw-fs-tagin-dot', 'aria-hidden': 'true' }) : null,
    iconSvg('info', { size: 15, className: 'draw-fs-prompt-ico' })
  );

  const setOpen = (open) => {
    popover.hidden = !open;
    popover.classList.toggle('is-open', open);
    promptBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  promptBtn.addEventListener('click', () => {
    setOpen(popover.hidden);
  });

  const closeBtn = el('button', {
    type: 'button',
    class: 'draw-fs-popover-close',
    'aria-label': 'Close',
    onClick: () => setOpen(false)
  }, iconSvg('close', { size: 14 }));

  popover.appendChild(closeBtn);
  popoverChildren.forEach((child) => {
    if (child) popover.appendChild(child);
  });

  return { promptBtn, popover, setOpen };
}

function triggerSfx(ctx, name) {
  try {
    if (ctx && typeof ctx.playSfx === 'function') ctx.playSfx(name);
    else if (ctx && ctx.audio && typeof ctx.audio.playSfx === 'function') ctx.audio.playSfx(name);
    else if (ctx && typeof ctx.onSfx === 'function') ctx.onSfx(name);
  } catch {}
}

function launchQuipLetterOverlay(ctx, me, lang) {
  if (typeof document === 'undefined' || !document.body) return;
  triggerSfx(ctx, 'letter_fold');
  setTimeout(() => triggerSfx(ctx, 'wax_seal'), 220);
  setTimeout(() => triggerSfx(ctx, 'letter_whoosh'), 420);

  const reduced = typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;

  const existing = document.querySelector('.qc-letter-overlay');
  if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

  const sealedText = lang === 'es' ? '¡SELLADA!' : 'SEALED!';
  const avatarNode = (ctx && typeof ctx.buildAvatarDot === 'function' && me)
    ? ctx.buildAvatarDot(me, 'qc-letter-avatar-dot')
    : buildAvatarFallbackSvg(me && me.avatar, (me && me.color) || '#f59e0b');

  const envelopeSvg = svgEl('svg', {
    class: 'qc-letter-envelope-svg',
    viewBox: '0 0 220 148',
    role: 'img',
    'aria-label': sealedText
  },
    svgEl('rect', {
      x: 10, y: 18, width: 200, height: 120, rx: 10,
      fill: '#fff7e0', stroke: '#181330', 'stroke-width': 5, 'stroke-linejoin': 'round'
    }),
    svgEl('path', {
      d: 'M14 134 L110 74 L206 134',
      fill: '#f5e7c2', stroke: '#181330', 'stroke-width': 4, 'stroke-linejoin': 'round'
    }),
    svgEl('path', {
      d: 'M14 24 L92 84 L14 132 Z',
      fill: '#faeecd', stroke: '#181330', 'stroke-width': 3.5, 'stroke-linejoin': 'round'
    }),
    svgEl('path', {
      d: 'M206 24 L128 84 L206 132 Z',
      fill: '#faeecd', stroke: '#181330', 'stroke-width': 3.5, 'stroke-linejoin': 'round'
    })
  );

  const flapSvg = svgEl('svg', {
    class: 'qc-letter-flap',
    viewBox: '0 0 220 92',
    'aria-hidden': 'true'
  },
    svgEl('path', {
      d: 'M12 6 L110 82 L208 6 Z',
      fill: '#fde68a', stroke: '#181330', 'stroke-width': 5, 'stroke-linejoin': 'round'
    })
  );

  const speedLinesSvg = svgEl('svg', {
    class: 'qc-letter-speedlines',
    viewBox: '0 0 180 90',
    'aria-hidden': 'true'
  },
    svgEl('line', { x1: 30, y1: 12, x2: 30, y2: 78, stroke: '#fde047', 'stroke-width': 5, 'stroke-linecap': 'round' }),
    svgEl('line', { x1: 68, y1: 4, x2: 68, y2: 86, stroke: '#ff3e6c', 'stroke-width': 4, 'stroke-linecap': 'round' }),
    svgEl('line', { x1: 112, y1: 4, x2: 112, y2: 86, stroke: '#22d3ee', 'stroke-width': 4, 'stroke-linecap': 'round' }),
    svgEl('line', { x1: 150, y1: 12, x2: 150, y2: 78, stroke: '#fde047', 'stroke-width': 5, 'stroke-linecap': 'round' })
  );

  const sealNode = el('div', { class: 'qc-letter-seal', 'aria-hidden': 'true' },
    el('span', { class: 'qc-letter-seal-text', text: sealedText })
  );

  const envelope = el('div', { class: 'qc-letter-envelope' },
    envelopeSvg,
    flapSvg,
    sealNode
  );

  const avatarCarrier = el('div', { class: 'qc-letter-avatar' },
    avatarNode
  );

  const overlay = el('div', {
    class: 'qc-letter-overlay',
    'aria-live': 'polite',
    'aria-label': lang === 'es' ? '¡Enviando tu respuesta!' : 'Sending your quip!'
  },
    speedLinesSvg,
    el('div', { class: 'qc-letter-stage' },
      envelope,
      avatarCarrier
    )
  );

  document.body.appendChild(overlay);
  setTimeout(() => overlay.classList.add('is-sealed'), 220);
  setTimeout(() => overlay.classList.add('is-launch'), 420);
  setTimeout(() => {
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
  }, 820);
}

function createFsHudController(tr, promptUi) {
  let fsRoot = null;
  let topbarEl = null;
  let dockEl = null;
  let hudHidden = false;

  const hideLabel = tr('drawHideTools', 'Hide', 'Ocultar');
  const showLabel = tr('drawShowTools', 'Tools', 'Herr.');

  const hudToggleBtn = el('button', {
    type: 'button',
    class: 'draw-fs-icon-btn draw-fs-hud-toggle',
    'aria-label': tr('drawHideToolsAria', 'Hide tools', 'Ocultar herramientas'),
    title: tr('drawHideToolsAria', 'Hide tools', 'Ocultar herramientas'),
    'aria-pressed': 'false',
    onClick: () => setHidden(!hudHidden)
  }, iconSvg('eye', { size: 16 }));

  const restorePill = el('button', {
    type: 'button',
    class: 'draw-fs-hud-toggle draw-fs-restore-pill',
    hidden: true,
    'aria-label': tr('drawShowToolsAria', 'Show tools', 'Mostrar herramientas'),
    'aria-pressed': 'true',
    onClick: () => setHidden(false)
  }, iconSvg('palette', { size: 16 }), el('span', { text: showLabel }));

  const setHidden = (next) => {
    hudHidden = Boolean(next);
    if (fsRoot) fsRoot.classList.toggle('is-hud-hidden', hudHidden);
    if (topbarEl) topbarEl.hidden = hudHidden;
    if (dockEl) dockEl.hidden = hudHidden;
    restorePill.hidden = !hudHidden;
    hudToggleBtn.setAttribute('aria-pressed', hudHidden ? 'true' : 'false');
    hudToggleBtn.setAttribute('aria-label', hudHidden ? showLabel : hideLabel);
    if (hudHidden && promptUi) promptUi.setOpen(false);
  };

  return {
    hudToggleBtn,
    restorePill,
    attach: (root, topbar, dock) => {
      fsRoot = root;
      topbarEl = topbar;
      dockEl = dock;
    },
    setHidden,
    isHidden: () => hudHidden
  };
}

function findPlayerMatch(players, id, name) {
  const list = asArr(players);
  const pid = asStr(id).trim();
  const pname = asStr(name).trim().toLowerCase();
  if (pid) {
    const byId = list.find((p) => asStr(p.id) === pid);
    if (byId) return byId;
  }
  if (pname && pname !== '?' && pname !== 'house') {
    const byName = list.find((p) => asStr(p.name).trim().toLowerCase() === pname);
    if (byName) return byName;
  }
  return null;
}

function makeChompRow(opts, ctx) {
  const { buildRevealChompWidget, buildAvatarDot } = ctx;
  if (typeof buildRevealChompWidget !== 'function') return null;
  const player = opts.player || null;
  const avatarEl = player && typeof buildAvatarDot === 'function' ? buildAvatarDot(player, 'chomp-avatar') : null;
  const row = buildRevealChompWidget({
    player,
    name: opts.name,
    points: opts.points,
    votes: opts.votes,
    isWinner: opts.isWinner,
    isJinx: opts.isJinx,
    lang: opts.lang,
    avatarEl
  });
  if (row && opts.delaySec > 0 && row.style) {
    row.style.setProperty('--chomp-delay', `${opts.delaySec.toFixed(2)}s`);
  }
  return row;
}

export function renderClassicGame(ctx) {
  const {
    st, isTv, gid, ph, v, me, app, t, assetUrl, sendAction, getBendUI,
    capCrowdGrid, buildAvatarDot, buildWaitingProgress, buildHostQuipBubble, buildPhoneSubmittedCard,
    buildSplashBanner, animateScoreTick, formatBluffaloPromptNodes,
    isQuipClashTie, isDoodleDuelTie, buildVibeDialSvg, updateVibeDialNeedle,
    preloadSlideChoices, resolveSlideVisualIdx, getSlideCardForChoice,
    buildRevealChompWidget, playRevealChompOnce
  } = ctx;
  void buildAvatarDot;
  void buildRevealChompWidget;
  const lang = app.lang;
  const tr = (key, en, es, vars) => tf(t, lang, key, en, es, vars);
  const bend = typeof getBendUI === 'function' ? getBendUI() : null;

  /* ---- 1. QUIP CLASH ---- */
  if (gid === 'quip_clash') {
    const mult = asNum(v.round_mult, Math.min(3, asNum(st.round, 1)));
    const isFinalRound = asNum(st.total_rounds) >= 2 && asNum(st.round) === asNum(st.total_rounds);
    const isLastLash = asStr(v.finale_mode) === 'last_lash';
    const isDuet = Boolean(v.is_duet);

    if (ph === 'write') {
      if (isTv) {
        const waitCard = buildWaitingProgress(
          asNum(v.submitted_count),
          asNum(v.total_expected, asArr(st.players).length),
          `${t('qcWriteTitle')} · ${isLastLash ? 'LAST LASH' : t('qcMultBadge', { m: mult })}`,
          st.players,
          { gid, ph, round: st.round }
        );
        return el('div', { class: 'form-stack qc-arena' },
          isFinalRound ? buildSplashBanner('splash_04_final_round') : null,
          isDuet ? el('div', { class: 'badge-row', style: { justifyContent: 'center' } },
            el('span', { class: 'pill pill-peri party-mode-badge is-duet' },
              iconLabel('bot', tr('qcDuetBotNote', 'Duet 1v1 vs House Bot', 'Dúo 1v1 vs Bot de la Casa'))
            )
          ) : null,
          waitCard
        );
      }
      const prompts = asArr(v.prompts);
      const pendingPrompts = prompts.filter((p) => !p.submitted);
      if ((me && me.submitted) || !pendingPrompts.length) return buildPhoneSubmittedCard();
      const doneIndices = prompts
        .map((p, idx) => (p.submitted ? idx + 1 : 0))
        .filter((n) => n > 0);
      const activeIdx = prompts.findIndex((p) => !p.submitted);
      const activePrompts = [pendingPrompts[0]];
      let lastQuillAt = 0;
      const playQuill = () => {
        const now = (typeof performance !== 'undefined' && typeof performance.now === 'function')
          ? performance.now()
          : Date.now();
        if (now - lastQuillAt < 120) return;
        lastQuillAt = now;
        triggerSfx(ctx, 'quill_scratch');
      };
      return el('section', { class: 'form-stack' },
        el('div', { class: 'badge-row' },
          isLastLash
            ? el('span', { class: 'pill pill-amber' }, iconLabel('medal_gold', 'LAST LASH'))
            : el('span', { class: 'pill pill-amber', text: t('qcMultBadge', { m: mult }) }),
          prompts.length > 1
            ? el('span', { class: 'pill pill-teal qc-prompt-step', text: tr('qcPromptStep', 'Prompt {cur} / {total}', 'Pregunta {cur} / {total}', { cur: activeIdx + 1, total: prompts.length }) })
            : null,
          isDuet ? el('span', { class: 'pill pill-peri party-mode-badge is-duet' },
            iconLabel('bot', tr('qcDuetBotNote', 'Duet 1v1 vs Bot', 'Dúo 1v1 vs Bot'))
          ) : null
        ),
        doneIndices.length
          ? el('div', { class: 'badge-row qc-sent-row', role: 'status' },
              ...doneIndices.map((n) => el('span', { class: 'pill pill-teal qc-sent-chip' },
                iconLabel('check', tr('qcPromptDone', 'Prompt #{n} sent!', '¡Pregunta #{n} enviada!', { n }))
              ))
            )
          : null,
        el('h1', { class: 'stage-title', text: t('qcWriteTitle') }),
        ...activePrompts.map((p) => {
          const isTriple = Boolean(p.is_triple || (!isLastLash && mult >= 3));
          const err = el('p', { class: 'field-error', hidden: true });
          const btn = el('button', { type: 'submit', class: 'btn btn-primary btn-block', text: t('submit') });
          const safetyBtn = el('button', {
            type: 'button',
            class: 'btn btn-amber btn-safety',
            onClick: (e) => {
              sendAction('safety_quip', { slot: p.slot }, { btn: e.currentTarget });
            }
          }, iconLabel('bolt', tr('qcSafetyQuip', 'Safety Quip', 'Respuesta rápida')));

          if (isTriple) {
            const dk1 = `qc_${st.round}_${p.slot}_1`;
            const dk2 = `qc_${st.round}_${p.slot}_2`;
            const dk3 = `qc_${st.round}_${p.slot}_3`;
            const in1 = el('input', {
              type: 'text',
              id: `qc-in-${p.slot}-1`,
              maxlength: 80,
              autocomplete: 'off',
              value: app.drafts[dk1] || '',
              placeholder: `${tr('qcTripleItem', 'Quip #{n}', 'Remate #{n}', { n: 1 })}…`,
              onInput: (e) => { app.drafts[dk1] = e.target.value; playQuill(); }
            });
            const in2 = el('input', {
              type: 'text',
              id: `qc-in-${p.slot}-2`,
              maxlength: 80,
              autocomplete: 'off',
              value: app.drafts[dk2] || '',
              placeholder: `${tr('qcTripleItem', 'Quip #{n}', 'Remate #{n}', { n: 2 })}…`,
              onInput: (e) => { app.drafts[dk2] = e.target.value; playQuill(); }
            });
            const in3 = el('input', {
              type: 'text',
              id: `qc-in-${p.slot}-3`,
              maxlength: 80,
              autocomplete: 'off',
              value: app.drafts[dk3] || '',
              placeholder: `${tr('qcTripleItem', 'Quip #{n}', 'Remate #{n}', { n: 3 })}…`,
              onInput: (e) => { app.drafts[dk3] = e.target.value; playQuill(); }
            });
            const submitTriple = () => {
              const v1 = in1.value.trim();
              const v2 = in2.value.trim();
              const v3 = in3.value.trim();
              if (!v1 || !v2 || !v3) {
                err.hidden = false;
                err.textContent = tr('qcTripleReq', 'Fill all 3 punchlines (or tap Safety Quip!).', '¡Llena los 3 remates (o toca Respuesta rápida)!');
                const miss = !v1 ? in1 : (!v2 ? in2 : in3);
                miss.setAttribute('aria-invalid', 'true');
                miss.focus();
                return;
              }
              err.hidden = true;
              [in1, in2, in3].forEach((n) => n.removeAttribute('aria-invalid'));
              sendAction('submit', { slot: p.slot, text: v1, text2: v2, text3: v3 }, {
                btn,
                onSuccess: () => {
                  launchQuipLetterOverlay(ctx, me, lang);
                  delete app.drafts[dk1]; delete app.drafts[dk2]; delete app.drafts[dk3];
                }
              });
            };
            bindImeEnter(in1, () => in2.focus());
            bindImeEnter(in2, () => in3.focus());
            bindImeEnter(in3, submitTriple);
            return el('form', { class: 'card form-stack qc-phone-bubble', onSubmit: (e) => { e.preventDefault(); submitTriple(); } },
              el('span', { class: 'pill pill-coral qc-thriplash-ribbon', text: t('qcThriplash') }),
              el('p', { class: 'phone-prompt', text: asStr(p.text) }),
              el('div', { class: 'qc-triple-grid' },
                el('label', { for: `qc-in-${p.slot}-1`, class: 'qc-triple-field' },
                  el('span', { class: 'qc-triple-num', text: '#1' }),
                  in1
                ),
                el('label', { for: `qc-in-${p.slot}-2`, class: 'qc-triple-field' },
                  el('span', { class: 'qc-triple-num', text: '#2' }),
                  in2
                ),
                el('label', { for: `qc-in-${p.slot}-3`, class: 'qc-triple-field' },
                  el('span', { class: 'qc-triple-num', text: '#3' }),
                  in3
                )
              ),
              err,
              el('div', { class: 'btn-row qc-write-actions' }, safetyBtn, btn)
            );
          }

          const dk = `qc_${st.round}_${p.slot}`;
          const initTxt = app.drafts[dk] || '';
          const charCount = el('span', {
            class: 'small-note qc-char-count',
            hidden: initTxt.length < 85,
            text: `${initTxt.length}/120`
          });
          const input = el('input', {
            type: 'text',
            id: `qc-in-${p.slot}`,
            maxlength: 120,
            autocomplete: 'off',
            value: initTxt,
            placeholder: t('qcWriteHint'),
            onInput: (e) => {
              const valStr = e.target.value;
              app.drafts[dk] = valStr;
              charCount.hidden = valStr.length < 85;
              charCount.textContent = `${valStr.length}/120`;
              playQuill();
            }
          });
          const submit = () => {
            const val = input.value.trim();
            if (!val) { err.hidden = false; err.textContent = t('qcWriteHint'); input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
            err.hidden = true;
            input.removeAttribute('aria-invalid');
            sendAction('submit', { slot: p.slot, text: val }, {
              btn,
              onSuccess: () => {
                launchQuipLetterOverlay(ctx, me, lang);
                delete app.drafts[dk];
              }
            });
          };
          bindImeEnter(input, submit);
          return el('form', { class: 'card form-stack qc-phone-bubble', onSubmit: (e) => { e.preventDefault(); submit(); } },
            el('label', { for: `qc-in-${p.slot}`, class: 'phone-prompt', text: asStr(p.text) }),
            input,
            charCount,
            err,
            el('div', { class: 'btn-row qc-write-actions' }, safetyBtn, btn)
          );
        })
      );
    }

    if (ph === 'vote') {
      const opts = asArr(v.options);
      if (isTv) {
        const isDuel = opts.length === 2;
        const qcCap = capCrowdGrid(opts, true, 12);
        const cards = qcCap.visible.map((o, idx) => el('div', {
          class: 'option-card qc-placard as-enter-placard',
          style: { '--sibling-index': String(idx) }
        },
          o.is_safety ? el('span', { class: 'pill pill-ghost qc-safety-pill' },
            iconLabel('bolt', tr('qcSafetyBadge', 'Safety Quip', 'Rápida'))
          ) : null,
          renderQuipTextBlock(o, 'option-text')
        ));
        if (isDuel) cards.splice(1, 0, makeVsBolt('VS'));
        if (qcCap.overflow > 0) cards.push(el('span', { class: 'crowd-more-pill', text: `+${qcCap.overflow}` }));
        const quipNode = buildHostQuipBubble(gid, ph, st.round);
        if (quipNode && quipNode.classList) quipNode.classList.add('as-enter-quip');
        return el('section', { class: 'card card-accent qc-arena' },
          isFinalRound ? buildSplashBanner('splash_04_final_round') : null,
          el('div', { class: 'badge-row as-enter-banner' },
            isLastLash
              ? el('span', { class: 'pill pill-coral qc-thriplash-ribbon' },
                iconLabel('medal_gold', tr('qcLastLashBadge', 'LAST LASH FINALE', 'FINAL LAST LASH'))
              )
              : el('span', {
                class: `pill ${mult >= 3 ? 'pill-coral qc-thriplash-ribbon' : 'pill-amber'}`,
                text: mult >= 3 ? t('qcThriplash') : t('qcMultBadge', { m: mult })
              }),
            isDuet ? el('span', { class: 'pill pill-peri party-mode-badge is-duet' },
              iconLabel('bot', tr('qcDuetBotNote', 'Duet 1v1', 'Dúo 1v1'))
            ) : null
          ),
          el('h1', { class: 'prompt-headline qc-prompt-banner as-enter-banner', text: asStr(v.prompt) }),
          v.is_jinx ? el('div', { class: 'qc-jinx-stamp as-enter-stamp', role: 'status' },
            iconLabel('bolt', tr('qcJinxStamp', 'JINX! — Same answer, 0 pts', '¡JINX! — Misma respuesta, 0 pts'))
          ) : null,
          el('div', { class: `${isDuel ? 'options-grid qc-duel-row' : 'options-grid'} ${qcCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: qcCap.isCrowd ? 'true' : undefined } }, cards),
          quipNode
        );
      }

      if (me && me.submitted) return buildPhoneSubmittedCard();
      if (v.can_vote === false) {
        return el('section', { class: 'card center-stage qc-phone-bubble' },
          el('div', { class: 'big-emoji' }, iconSvg('eye', { size: 52, className: 'big-svg-icon' })),
          el('h2', { class: 'phone-prompt', text: t('qcNoVote') })
        );
      }

      // Last Lash Gold / Silver / Bronze Ranked Ballot!
      if (isLastLash && opts.length >= 2) {
        const myEntryId = asStr(v.my_entry_id);
        const maxMedals = Math.min(3, opts.filter((o) => !myEntryId || o.id !== myEntryId).length);
        const picks = { gold: '', silver: '', bronze: '' };
        const submitBtn = el('button', {
          type: 'button',
          class: 'btn btn-primary btn-xl btn-block',
          disabled: true,
          text: tr('qcLlSubmit', 'Submit Medals', 'Enviar Medallas'),
          onClick: () => {
            sendAction('vote', { gold: picks.gold, silver: picks.silver, bronze: picks.bronze }, { btn: submitBtn });
          }
        });
        const statusLine = el('p', { class: 'small-note ll-status-line' },
          iconLabel('medal_gold', tr('qcLlPickGold', 'Tap your #1 Gold favorite first!', '¡Toca primero tu favorito #1 Oro!'))
        );
        const cardBtns = new Map();

        const medalFor = (oid) => {
          if (picks.gold === oid) return 'gold';
          if (picks.silver === oid) return 'silver';
          if (picks.bronze === oid) return 'bronze';
          return '';
        };

        const syncBallot = () => {
          let valid = Boolean(picks.gold);
          if (bend && typeof bend.validate_last_lash_ballot === 'function') {
            try { valid = Boolean(bend.validate_last_lash_ballot(picks.gold, picks.silver, picks.bronze, maxMedals)); } catch {}
          }
          submitBtn.disabled = !valid;
          cardBtns.forEach((btnNode, oid) => {
            const m = medalFor(oid);
            btnNode.classList.toggle('is-gold', m === 'gold');
            btnNode.classList.toggle('is-silver', m === 'silver');
            btnNode.classList.toggle('is-bronze', m === 'bronze');
            const badge = btnNode.querySelector('.ll-rank-badge');
            if (badge) {
              if (m === 'gold') replaceChildrenSafe(badge, iconLabel('medal_gold', '1st'));
              else if (m === 'silver') replaceChildrenSafe(badge, iconLabel('medal_silver', '2nd'));
              else if (m === 'bronze') replaceChildrenSafe(badge, iconLabel('medal_bronze', '3rd'));
              else replaceChildrenSafe(badge);
              badge.hidden = !m;
            }
          });
          if (!picks.gold) {
            replaceChildrenSafe(statusLine, iconLabel('medal_gold', tr('qcLlPickGold', 'Tap your #1 Gold favorite!', '¡Toca tu #1 Oro!')));
          } else if (maxMedals >= 2 && !picks.silver) {
            replaceChildrenSafe(statusLine, iconLabel('medal_silver', tr('qcLlPickSilver', 'Now tap #2 Silver (or submit)!', '¡Ahora toca #2 Plata (o envía)!')));
          } else if (maxMedals >= 3 && !picks.bronze) {
            replaceChildrenSafe(statusLine, iconLabel('medal_bronze', tr('qcLlPickBronze', 'Now tap #3 Bronze (or submit)!', '¡Ahora toca #3 Bronce (o envía)!')));
          } else {
            replaceChildrenSafe(statusLine, iconLabel('check', tr('qcLlReady', 'Podium locked! Hit Submit Medals!', '¡Podio listo! ¡Envía tus medallas!')));
          }
        };

        const togglePick = (oid) => {
          if (myEntryId && oid === myEntryId) return;
          if (picks.gold === oid) { picks.gold = ''; syncBallot(); return; }
          if (picks.silver === oid) { picks.silver = ''; syncBallot(); return; }
          if (picks.bronze === oid) { picks.bronze = ''; syncBallot(); return; }
          if (!picks.gold) picks.gold = oid;
          else if (maxMedals >= 2 && !picks.silver) picks.silver = oid;
          else if (maxMedals >= 3 && !picks.bronze) picks.bronze = oid;
          else picks.gold = oid;
          syncBallot();
        };

        const resetBtn = el('button', {
          type: 'button',
          class: 'btn btn-ghost btn-chip',
          onClick: () => { picks.gold = ''; picks.silver = ''; picks.bronze = ''; syncBallot(); }
        }, iconLabel('refresh', tr('clear', 'Clear', 'Limpiar')));

        return el('section', { class: 'card qc-phone-bubble ll-ballot-card' },
          el('div', { class: 'badge-row', style: { justifyContent: 'space-between' } },
            el('span', { class: 'pill pill-coral qc-thriplash-ribbon' },
              iconLabel('medal_gold', tr('qcLastLashBadge', 'LAST LASH', 'LAST LASH'))
            ),
            resetBtn
          ),
          el('h1', { class: 'phone-prompt', text: asStr(v.prompt, t('qcVotePrompt')) }),
          statusLine,
          el('div', { class: 'options-stack ll-ballot-list' },
            opts.map((o) => {
              const oid = asStr(o.id);
              const isMine = Boolean(myEntryId && oid === myEntryId);
              const b = el('button', {
                type: 'button',
                class: `btn btn-peri btn-block ll-medal-btn${isMine ? ' is-mine' : ''}`,
                disabled: isMine,
                onClick: () => togglePick(oid)
              },
                isMine
                  ? el('span', { class: 'pill pill-ghost ll-self-tag', text: tr('qcYours', 'YOURS', 'TUYA') })
                  : el('span', { class: 'll-rank-badge', hidden: true }),
                renderQuipTextBlock(o, 'll-opt-text')
              );
              if (!isMine) cardBtns.set(oid, b);
              return b;
            })
          ),
          submitBtn
        );
      }

      return el('section', { class: 'card qc-phone-bubble' },
        el('span', { class: `pill ${mult >= 3 ? 'pill-coral qc-thriplash-ribbon' : 'pill-amber'}`, text: mult >= 3 ? t('qcThriplash') : t('qcMultBadge', { m: mult }) }),
        el('h1', { class: 'phone-prompt', text: asStr(v.prompt, t('qcVotePrompt')) }),
        el('div', { class: 'options-stack' },
          opts.map((o) => el('button', {
            type: 'button',
            class: 'btn btn-peri btn-xl btn-block',
            onClick: (e) => sendAction('vote', { choice: o.id }, { btn: e.currentTarget })
          }, splitQuipLines(o).join(' — ')))
        )
      );
    }

    if (ph === 'reveal') {
      const opts = asArr(v.options);
      const isDuel = opts.length === 2;
      const maxVotes = Math.max(0, ...opts.map((o) => asNum(o.votes)));
      const totalVotes = Math.max(1, opts.reduce((acc, o) => acc + asNum(o.votes), 0));
      const isTie = !v.is_sweep && isQuipClashTie(v);
      const qcSplash = isTv && isTie ? buildSplashBanner('splash_02_tie_breaker') : null;
      const qcRevCap = capCrowdGrid(opts, isTv, 12, (o) => asNum(o.votes) === maxVotes && maxVotes > 0);
      const showMedals = isLastLash || opts.some((o) => asNum(o.gold_votes) + asNum(o.silver_votes) + asNum(o.bronze_votes) > 0);

      const qcAnyHappy = opts.some((o) => asNum(o.points) > 0 && !v.is_jinx);
      if (isTv && typeof playRevealChompOnce === 'function') {
        playRevealChompOnce(`qc:${st.round}:${asStr(v.prompt).slice(0, 24)}:${opts.length}`, qcAnyHappy ? 'happy' : 'sad', 220);
      }

      const cards = qcRevCap.visible.map((o, idx) => {
        const votes = asNum(o.votes);
        const isWin = votes === maxVotes && maxVotes > 0;
        const pct = Math.round((votes / totalVotes) * 100);
        const ptsPill = el('span', { class: 'pill pill-amber', text: `+${asNum(o.points)}` });
        if (isTv && asNum(o.points) > 0) animateScoreTick(ptsPill, asNum(o.points), '+');
        const gV = asNum(o.gold_votes);
        const sV = asNum(o.silver_votes);
        const bV = asNum(o.bronze_votes);
        const chompRow = isTv
          ? makeChompRow({
            player: findPlayerMatch(st.players, o.owner_id, o.owner_name),
            name: asStr(o.owner_name, '?'),
            points: asNum(o.points),
            votes,
            isWinner: isWin,
            isJinx: Boolean(v.is_jinx),
            lang,
            delaySec: idx * 0.22
          }, ctx)
          : null;
        return el('div', {
          class: `option-card qc-placard ${isWin ? 'is-winner as-enter-stamp' : 'as-enter-placard'}`,
          style: { '--sibling-index': String(idx) }
        },
          v.is_sweep && isWin ? el('span', { class: 'qc-sweep-stamp as-enter-stamp', text: lang === 'es' ? '¡ARRASA!' : 'SWEEP!' }) : null,
          v.upset_bonus && isWin ? el('span', { class: 'qc-upset-badge as-enter-stamp' },
            iconLabel('trophy', tr('qcUpsetBadge', 'UPSET +250', 'BATACAZO +250'))
          ) : null,
          o.is_safety ? el('span', { class: 'pill pill-ghost qc-safety-pill' },
            iconLabel('bolt', tr('qcSafetyBadge', 'Safety Quip', 'Rápida'))
          ) : null,
          renderQuipTextBlock(o, 'option-text'),
          showMedals
            ? el('div', { class: 'll-medal-pills' },
              el('span', { class: 'pill ll-pill-gold' }, iconLabel('medal_gold', String(gV))),
              el('span', { class: 'pill ll-pill-silver' }, iconLabel('medal_silver', String(sV))),
              el('span', { class: 'pill ll-pill-bronze' }, iconLabel('medal_bronze', String(bV)))
            )
            : null,
          el('div', { class: 'gs-meter-bar qc-vote-bar', 'aria-label': `${pct}%` },
            el('div', { class: `gs-meter-fill qc-vote-fill ${isWin ? 'is-win' : ''}`, style: { inlineSize: `${pct}%`, '--meter-pct': `${pct}%` } }),
            el('span', { class: 'gs-meter-label qc-vote-pct', text: `${pct}%` })
          ),
          chompRow || el('div', { class: 'badge-row' },
            el('span', { class: 'pill pill-teal', text: t('qcBy', { name: asStr(o.owner_name, '?') }) }),
            el('span', { class: 'pill pill-ghost', text: votes === 1 ? t('voteSingle') : t('votesCount', { n: votes }) }),
            ptsPill
          )
        );
      });
      if (isDuel) cards.splice(1, 0, makeVsBolt('VS'));
      if (qcRevCap.overflow > 0) cards.push(el('span', { class: 'crowd-more-pill', text: `+${qcRevCap.overflow}` }));
      const qcQuip = isTv ? buildHostQuipBubble(gid, ph, st.round) : null;
      if (qcQuip && qcQuip.classList) qcQuip.classList.add('as-enter-quip');
      return el('section', { class: 'card card-amber qc-arena' },
        qcSplash,
        el('div', { class: 'badge-row as-enter-banner' },
          isLastLash
            ? el('span', { class: 'pill pill-coral qc-thriplash-ribbon' }, iconLabel('medal_gold', 'LAST LASH'))
            : el('span', { class: `pill ${mult >= 3 ? 'pill-coral qc-thriplash-ribbon' : 'pill-amber'}`, text: mult >= 3 ? t('qcThriplash') : t('qcMultBadge', { m: mult }) }),
          v.is_sweep ? buildComicBurstSvg(lang === 'es' ? '¡ARRASA!' : 'SWEEP!', 'sweep') : null
        ),
        el('h1', { class: 'prompt-headline qc-prompt-banner as-enter-banner', text: asStr(v.prompt) }),
        v.is_jinx ? el('div', { class: 'qc-jinx-stamp as-enter-stamp', role: 'status' },
          iconLabel('bolt', tr('qcJinxStamp', 'JINX! — Same answer, 0 pts', '¡JINX! — Misma respuesta, 0 pts'))
        ) : null,
        el('div', { class: `${isDuel ? 'options-grid qc-duel-row' : 'options-grid'} ${qcRevCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: qcRevCap.isCrowd ? 'true' : undefined } }, cards),
        qcQuip
      );
    }
  }

  /* ---- 2. BLUFFALO ---- */
  if (gid === 'bluffalo') {
    const isFinalRound = asNum(st.total_rounds) >= 2 && asNum(st.round) === asNum(st.total_rounds);
    const customImgUrl = asStr(v.image).trim() ? assetUrl(v.image) : '';
    const photoFrame = customImgUrl
      ? el('div', { class: 'bf-custom-photo-wrap' },
        el('img', { class: 'bf-custom-photo', src: customImgUrl, alt: asStr(v.prompt, 'Trivia photo'), decoding: 'async' })
      )
      : null;

    if (ph === 'write') {
      if (isTv) {
        return el('section', { class: 'card card-accent center-stage bf-studio' },
          isFinalRound ? buildSplashBanner('splash_04_final_round') : null,
          v.is_double ? el('span', { class: 'pill pill-accent', text: t('bfDouble') }) : null,
          photoFrame,
          el('div', { class: 'bf-monitor as-enter-banner' },
            el('h1', { class: 'prompt-headline' }, ...formatBluffaloPromptNodes(asStr(v.prompt, t('bfWriteTitle'))))
          ),
          buildWaitingProgress(asArr(st.players).filter((p) => p.submitted).length, asArr(st.players).length, t('bfWriteTitle'), st.players, { gid, ph, round: st.round })
        );
      }
      if (me && me.submitted) return buildPhoneSubmittedCard();
      const dk1 = `bf1_${st.round}`;
      const dk2 = `bf2_${st.round}`;
      const errBox = el('div', { id: 'bluff-error', class: 'field-error', role: 'alert', hidden: !v.rejected_hint, text: asStr(v.rejected_hint) });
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
      const btn = el('button', { type: 'submit', class: 'btn btn-primary btn-xl btn-block', text: t('submit') });
      const lieBtn = el('button', {
        type: 'button',
        class: 'btn btn-amber btn-lie-for-me',
        onClick: (e) => sendAction('lie_for_me', {}, { btn: e.currentTarget })
      }, iconLabel('dice', tr('bfLieForMe', 'Lie for Me', 'Miente por mí')));
      const form = el('form', { class: 'card form-stack bf-phone-card' },
        v.is_double ? el('span', { class: 'pill pill-accent', text: t('bfDouble') }) : null,
        photoFrame,
        el('h1', { class: 'phone-prompt' }, ...formatBluffaloPromptNodes(asStr(v.prompt))),
        v.prompt_after ? el('p', { class: 'muted', text: asStr(v.prompt_after) }) : null,
        el('div', { class: 'field' }, el('label', { for: 'bf-in-1', text: t('bfBlank1') }), in1),
        in2 ? el('div', { class: 'field' }, el('label', { for: 'bf-in-2', text: t('bfBlank2') }), in2) : null,
        errBox,
        el('div', { class: 'btn-row bf-write-actions' }, lieBtn, btn)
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
      bindImeEnter(in1, in2 ? () => in2.focus() : submit);
      if (in2) bindImeEnter(in2, submit);
      form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
      return form;
    }

    if (ph === 'vote') {
      const opts = asArr(v.options);
      const balancedCls = (opts.length === 5 || opts.length === 3) ? 'options-grid options-grid-balanced' : 'options-grid';
      if (isTv) {
        const bfCap = capCrowdGrid(opts, true, 12);
        const bfQuip = buildHostQuipBubble(gid, ph, st.round);
        if (bfQuip && bfQuip.classList) bfQuip.classList.add('as-enter-quip');
        return el('section', { class: 'card card-accent bf-studio' },
          isFinalRound ? buildSplashBanner('splash_04_final_round') : null,
          v.is_double ? el('span', { class: 'pill pill-accent as-enter-banner', text: t('bfDouble') }) : null,
          photoFrame,
          el('div', { class: 'bf-monitor as-enter-banner' },
            el('h1', { class: 'prompt-headline' }, ...formatBluffaloPromptNodes(asStr(v.prompt)))
          ),
          el('div', { class: `${balancedCls} bf-tiles-grid gs-stagger ${bfCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: bfCap.isCrowd ? 'true' : undefined } },
            bfCap.visible.map((o, idx) => el('div', {
              class: 'option-card bf-tile as-enter-placard',
              style: { '--sibling-index': String(idx) }
            },
              el('span', { class: 'bf-tile-letter', 'aria-hidden': 'true', text: String.fromCharCode(65 + (idx % 26)) }),
              el('p', { class: 'option-text', text: asStr(o.text) + (o.text2 ? ` / ${asStr(o.text2)}` : '') })
            )),
            bfCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${bfCap.overflow}` }) : null
          ),
          bfQuip
        );
      }
      if (me && me.submitted) return buildPhoneSubmittedCard();
      const serverLiked = asArr(v.my_liked_ids);
      return el('section', { class: 'card bf-phone-card' },
        photoFrame,
        el('h1', { class: 'phone-prompt' }, ...formatBluffaloPromptNodes(asStr(v.prompt, t('bfVotePrompt')))),
        el('div', { class: 'options-stack' },
          opts.map((o, idx) => {
            const isMine = v.my_entry_id && o.id === v.my_entry_id;
            const liked = Boolean(app.likedIds[o.id] || serverLiked.includes(o.id));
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
                onClick: (e) => {
                  app.likedIds[o.id] = true;
                  e.currentTarget.className = 'btn btn-coral option-like-btn';
                  replaceChildrenSafe(e.currentTarget, iconSvg('heart', { size: 18 }));
                  e.currentTarget.disabled = true;
                  sendAction('like', { choice: o.id });
                }
              }, iconSvg(liked ? 'heart' : 'heart_empty', { size: 18 }))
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
      const bfRevQuip = isTv ? buildHostQuipBubble(gid, ph, st.round) : null;
      if (bfRevQuip && bfRevQuip.classList) bfRevQuip.classList.add('as-enter-quip');
      const bfAnyHappy = opts.some((o) => !o.is_truth && asNum(o.points) > 0);
      if (isTv && typeof playRevealChompOnce === 'function') {
        playRevealChompOnce(`bf:${st.round}:${asStr(v.truth_text)}`, bfAnyHappy ? 'happy' : 'sad', 240);
      }
      return el('section', { class: 'card card-teal bf-studio' },
        photoFrame,
        el('div', { class: 'bf-monitor as-enter-banner' },
          el('h1', { class: 'prompt-headline' }, ...formatBluffaloPromptNodes(asStr(v.prompt)))
        ),
        v.all_fooled
          ? el('div', { class: 'badge-row as-enter-banner' },
            el('span', { class: 'pill pill-coral bf-all-fooled-pill as-enter-stamp', text: lang === 'es' ? '¡TODOS CAYERON!' : 'EVERYONE WAS FOOLED!' })
          )
          : null,
        el('div', { class: `${balancedCls} bf-tiles-grid gs-stagger ${bfRevCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: bfRevCap.isCrowd ? 'true' : undefined } },
          bfRevCap.visible.map((o, idx) => {
            const fooledCount = asArr(o.fooled_names).length;
            const ptsPill = el('span', { class: 'pill pill-amber', text: `+${asNum(o.points)}` });
            if (isTv && asNum(o.points) > 0) animateScoreTick(ptsPill, asNum(o.points), '+');
            const bfChomp = isTv && !o.is_truth
              ? makeChompRow({
                player: findPlayerMatch(st.players, o.owner_id, o.owner_name),
                name: asStr(o.owner_name, lang === 'es' ? 'Casa' : 'House'),
                points: asNum(o.points),
                votes: fooledCount,
                isWinner: fooledCount > 0,
                isJinx: false,
                lang,
                delaySec: idx * 0.16
              }, ctx)
              : null;
            return el('div', {
              class: `option-card bf-tile ${o.is_truth ? 'is-truth gs-tile-flip as-stamp as-enter-stamp' : 'as-card-rise as-enter-placard'}`,
              style: { '--sibling-index': String(idx) }
            },
              el('span', { class: 'bf-tile-letter', 'aria-hidden': 'true', text: String.fromCharCode(65 + (idx % 26)) }),
              !o.is_truth && fooledCount > 0 ? el('span', { class: 'bf-fooled-stamp as-enter-stamp', text: lang === 'es' ? `¡ENGAÑÓ ×${fooledCount}!` : `FOOLED ×${fooledCount}!` }) : null,
              el('p', { class: 'option-text', text: asStr(o.text) + (o.text2 ? ` / ${asStr(o.text2)}` : '') }),
              bfChomp
                ? el('div', { class: 'bf-chomp-block' },
                  (o.is_house_assist || asNum(o.likes) > 0)
                    ? el('div', { class: 'badge-row' },
                      o.is_house_assist ? el('span', { class: 'pill pill-ghost bf-assist-pill' },
                        iconLabel('dice', tr('bfHouseAssist', 'House Lie', 'Mentira Casa'))
                      ) : null,
                      asNum(o.likes) > 0 ? el('span', { class: 'pill pill-ghost bf-heart-tag' },
                        iconLabel('heart', String(asNum(o.likes)))
                      ) : null
                    )
                    : null,
                  bfChomp
                )
                : el('div', { class: 'badge-row' },
                  o.is_truth
                    ? el('span', { class: 'pill pill-lime bf-truth-ribbon', text: t('bfTruthBadge') })
                    : el('span', { class: 'pill pill-accent', text: asStr(o.owner_name, 'House') }),
                  o.is_house_assist ? el('span', { class: 'pill pill-ghost bf-assist-pill' },
                    iconLabel('dice', tr('bfHouseAssist', 'House Lie', 'Mentira Casa'))
                  ) : null,
                  asNum(o.likes) > 0 ? el('span', { class: 'pill pill-ghost bf-heart-tag' },
                    iconLabel('heart', String(asNum(o.likes)))
                  ) : null,
                  ptsPill
                ),
              fooledCount
                ? el('p', { class: 'small-note bf-meta-note', text: t(o.is_truth ? 'bfFoundBy' : 'bfFooled', { names: asArr(o.fooled_names).join(', ') }) })
                : null
            );
          }),
          bfRevCap.overflow > 0 ? el('span', { class: 'crowd-more-pill', text: `+${bfRevCap.overflow}` }) : null
        ),
        bfRevQuip
      );
    }
  }

  /* ---- 3. DOODLE DUEL ---- */
  if (gid === 'doodle_duel') {
    const isDuet = Boolean(v.is_duet);
    const DD_RANDOM_NAMES_EN = [
      'Captain Toast', 'Señor Wobbles', 'Turbo Potato', 'El Pancakes',
      'Sir Socks', 'Mega Noodle', 'Disco Taco', 'Doctor Fluff',
      'Baron Pretzel', 'Ninja Waffles', 'Count Pickles', 'Professor Zap'
    ];
    const DD_RANDOM_NAMES_ES = [
      'Capitán Bolillo', 'El Chanclazo', 'Taco Turbo', 'Doña Chilaquil',
      'Señor Calcetín', 'Súper Nopal', 'Barón Tamal', 'Conde Aguacate',
      'Ninja Mazapán', 'Doctor Frijol', 'Príncipe Elote', 'Mega Churro'
    ];
    const buildFighterStage = (drawingJson, label, side, outcomeCls = '', showKo = false) => {
      const spriteId = side === 'champ' ? 'dd-sprite-champ' : 'dd-sprite-chall';
      const stageId = side === 'champ' ? 'dd-stage-champ' : 'dd-stage-chall';
      const sideCls = side === 'champ' ? 'is-champ' : 'is-chall';
      return el('div', { id: stageId, class: `dd-fighter-stage ${sideCls} ${outcomeCls}`.trim() },
        el('div', { class: 'dd-fighter-spotlight', 'aria-hidden': 'true' }),
        el('div', { class: 'dd-fighter-shadow', 'aria-hidden': 'true' }),
        el('div', { id: spriteId, class: `dd-fighter-sprite is-hero ${sideCls} ${outcomeCls}`.trim() },
          safeRenderDrawing(drawingJson, label, ctx, { transparent: true })
        ),
        showKo ? el('span', { class: 'dd-ko-label', 'aria-hidden': 'true', text: 'K.O.!' }) : null
      );
    };

    if (ph === 'draw_champ' || ph === 'draw_challenger') {
      if (isTv) {
        const msg = v.stage === 'challenger' || ph === 'draw_challenger' ? t('ddStageChallenger') : t('ddStageChamp');
        return el('div', { class: 'dd-ring' },
          isDuet ? el('div', { class: 'badge-row', style: { justifyContent: 'center' } },
            el('span', { class: 'pill pill-peri party-mode-badge is-duet' },
              iconLabel('sword', tr('ddDuetBanner', 'Duet 1v1 Showdown', 'Duelo 1v1'))
            )
          ) : null,
          buildWaitingProgress(asNum(v.done_count), asNum(v.total_count, asArr(st.players).length), msg, st.players, { gid, ph, round: st.round })
        );
      }
      if (me && me.submitted) return buildPhoneSubmittedCard();
      if (v.assigned === false) {
        return el('section', { class: 'card center-stage dd-ring' },
          el('div', { class: 'big-emoji' }, iconSvg('eye', { size: 52, className: 'big-svg-icon' })),
          el('h2', { class: 'phone-prompt', text: tr('ddSitOut', 'Sitting out this bracket — get ready to vote!', 'Descansas en este duelo — ¡prepárate para votar!') })
        );
      }
      const isCh = ph === 'draw_challenger' || v.role === 'challenger';
      const dk = `dd_${st.round}_${ph}_${v.swapped ? 1 : 0}`;
      const draw = safeCreateDrawing(dk, ctx, { transparent: true, fullscreen: true });
      const nameKey = `ddname_${st.round}_${ph}`;
      const promptTitle = asStr(v.title, t('ddDrawTitle'));
      const roleLabel = (isCh ? t('ddChallengerRole') : t('ddChampRole')).toUpperCase();

      const tagInCard = (!isCh && v.can_tag_in)
        ? el('div', { class: 'dd-tagin-card' },
          v.prev_champ_drawing ? el('div', { class: 'dd-tagin-thumb' }, safeRenderDrawing(v.prev_champ_drawing, tr('ddTagInTitle', 'Defending Champ', 'Campeón Defensor'), ctx, { transparent: true })) : null,
          el('div', { class: 'dd-tagin-copy' },
            el('strong', null, iconLabel('trophy', tr('ddTagInTitle', 'Defending Champ Ready!', '¡Campeón Defensor Listo!'))),
            el('p', { class: 'small-note', text: tr('ddTagInDesc', 'Reuse last round’s winner with the belt!', '¡Reutiliza al campeón de la ronda anterior!') }),
            el('button', {
              type: 'button',
              class: 'btn btn-amber btn-chip',
              onClick: (e) => sendAction('tag_in', {}, { btn: e.currentTarget })
            }, iconLabel('trophy', tr('ddTagInBtn', 'Tag In Champ', 'Meter al Campeón')))
          )
        )
        : null;

      const swapBtn = (isCh && v.can_swap && !v.swapped)
        ? el('button', {
          type: 'button',
          class: 'draw-fs-icon-btn draw-fs-swap-btn',
          'aria-label': t('ddSwapBtn'),
          title: t('ddSwapBtn'),
          onClick: (e) => sendAction('swap', {}, { btn: e.currentTarget })
        }, iconSvg('refresh', { size: 16 }))
        : null;

      const promptUi = buildFsPromptToggle(
        promptTitle,
        [
          el('div', { class: 'badge-row' },
            el('span', { class: `pill ${isCh ? 'pill-coral' : 'pill-teal'}`, text: roleLabel }),
            v.swapped ? el('span', { class: 'pill pill-amber', text: t('ddSwapped') }) : null,
            isDuet ? el('span', { class: 'pill pill-peri party-mode-badge is-duet' },
              iconLabel('sword', tr('ddDuetBanner', 'Duet 1v1', 'Dúo 1v1'))
            ) : null
          ),
          el('h2', { class: 'draw-fs-popover-title', text: promptTitle }),
          v.subtitle ? el('p', { class: 'small-note', text: asStr(v.subtitle) }) : null,
          tagInCard
        ],
        { hasDot: Boolean(tagInCard), ariaLabel: promptTitle }
      );

      const topControls = buildFsTopbarControls(st, ctx, tr, swapBtn);

      const stage1BudgetText = draw.controls.budgetText;
      stage1BudgetText.classList.add('visually-hidden');

      const nameErr = el('p', { id: 'dd-name-err', class: 'field-error', role: 'alert', hidden: true });
      const nameIn = el('input', {
        type: 'text',
        id: 'dd-name-in',
        maxlength: 40,
        required: true,
        autocomplete: 'off',
        value: app.drafts[nameKey] || '',
        placeholder: t('ddFighterPlaceholder'),
        onInput: (e) => {
          app.drafts[nameKey] = e.target.value;
          nameIn.removeAttribute('aria-invalid');
          nameErr.hidden = true;
        }
      });
      let lastRandIdx = -1;
      const randBtn = el('button', {
        type: 'button',
        class: 'btn btn-chip dd-rand-name-btn',
        onClick: () => {
          const pool = lang === 'es' ? DD_RANDOM_NAMES_ES : DD_RANDOM_NAMES_EN;
          let idx = Math.floor(Math.random() * pool.length);
          if (idx === lastRandIdx) idx = (idx + 1) % pool.length;
          lastRandIdx = idx;
          nameIn.value = pool[idx];
          app.drafts[nameKey] = pool[idx];
          nameIn.removeAttribute('aria-invalid');
          nameErr.hidden = true;
          if (typeof ctx.playSfx === 'function') ctx.playSfx('brush_pop');
        }
      }, iconLabel('dice', tr('ddRandomNameBtn', 'Random', 'Al azar')));

      const nameCard = el('div', { class: 'dd-name-card' },
        el('label', { class: 'dd-name-label', for: 'dd-name-in' },
          iconLabel('tag', tr('ddNameStepTitle', 'Name Your Fighter!', '¡Ponle Nombre a tu Luchador!'))
        ),
        el('div', { class: 'dd-name-row' }, nameIn, randBtn),
        nameErr
      );

      const previewCanvas = el('canvas', {
        class: 'dd-name-preview',
        width: 320,
        height: 320,
        role: 'img',
        'aria-label': tr('ddFighterPreview', 'Fighter cutout preview', 'Vista previa del luchador')
      });

      const lockBtn = el('button', {
        type: 'submit',
        class: 'btn btn-primary btn-xl dd-lock-btn'
      }, iconLabel('check', tr('ddLockFighter', 'LOCK IN FIGHTER!', '¡FIJAR LUCHADOR!')));

      const hudCtrl = createFsHudController(tr, promptUi);

      const warnBlank = () => {
        blankErr.textContent = tr('ddBlankWarn', 'Sketch your fighter first!', '¡Dibuja a tu luchador primero!');
        blankErr.hidden = false;
        setTimeout(() => { blankErr.hidden = true; }, 2600);
        if (typeof ctx.playSfx === 'function') ctx.playSfx('error_bonk');
      };

      const blankErr = el('p', { id: 'dd-blank-err', class: 'pill pill-coral draw-fs-blank-err', role: 'alert', hidden: true });

      const openNameSheet = () => {
        if (draw.isEmpty()) {
          warnBlank();
          return;
        }
        blankErr.hidden = true;
        promptUi.setOpen(false);
        draw.paintPreview(previewCanvas);
        nameSheet.hidden = false;
        nameSheet.classList.add('is-open');
        fsRoot.classList.add('is-name-step');
        stageEl.hidden = true;
        topbarEl.hidden = true;
        dockEl.hidden = true;
        hudCtrl.restorePill.hidden = true;
        try {
          if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => { try { nameIn.focus(); } catch {} });
          } else {
            nameIn.focus();
          }
        } catch {}
      };

      const closeNameSheet = () => {
        nameSheet.classList.remove('is-open');
        nameSheet.hidden = true;
        fsRoot.classList.remove('is-name-step');
        stageEl.hidden = false;
        hudCtrl.setHidden(hudCtrl.isHidden());
      };

      const nextNameBtn = el('button', {
        type: 'button',
        class: 'btn btn-primary dd-next-name-btn',
        onClick: openNameSheet
      },
        el('span', { text: tr('ddNextName', 'Next: Name', 'Sig: Nombre') }),
        iconSvg('next', { size: 17 })
      );

      const backDrawBtn = el('button', {
        type: 'button',
        class: 'btn btn-secondary dd-back-draw-btn',
        onClick: closeNameSheet
      }, iconLabel('back', tr('ddBackToDraw', 'Edit Drawing', 'Editar Dibujo')));

      const topbarEl = el('header', { class: 'draw-fs-top draw-fs-topbar' },
        el('div', { class: 'draw-fs-top-left' },
          el('span', { class: `pill ${isCh ? 'pill-coral' : 'pill-teal'} dd-corner-tag draw-fs-role-pill`, text: roleLabel }),
          promptUi.promptBtn
        ),
        el('div', { class: 'draw-fs-top-right' },
          topControls.timerEl,
          hudCtrl.hudToggleBtn,
          topControls.extraRightNode,
          draw.controls.clearLayerBtn,
          draw.controls.clearAllBtn,
          topControls.audioBtn,
          topControls.leaveBtn
        ),
        promptUi.popover
      );

      const stageEl = el('div', { class: 'draw-fs-stage' },
        draw.canvasWrap,
        blankErr,
        el('div', { class: 'draw-fs-budget-pin' }, draw.controls.budgetBar, stage1BudgetText)
      );

      const dockEl = el('footer', { class: 'draw-fs-dock' },
        draw.controls.swatchRow,
        el('div', { class: 'draw-fs-tools' },
          draw.controls.layerRow,
          el('div', { class: 'draw-fs-widths', role: 'group', 'aria-label': t('canvasBrushSize') }, draw.controls.widthBtns),
          draw.controls.undoBtn,
          draw.controls.eraserBtn,
          draw.controls.flipBtn
        ),
        el('div', { class: 'draw-fs-cta-row' }, nextNameBtn)
      );

      const nameSheet = el('form', { class: 'dd-name-sheet', hidden: true, novalidate: true },
        el('div', { class: 'dd-name-sheet-head' },
          el('div', { class: 'badge-row', style: { justifyContent: 'center' } },
            el('span', { class: 'pill pill-amber', text: tr('ddWeighInTitle', 'WEIGH-IN', 'PESAJE') }),
            el('span', { class: `pill ${isCh ? 'pill-coral' : 'pill-teal'} dd-corner-tag`, text: roleLabel })
          ),
          el('h1', { class: 'phone-prompt', text: promptTitle })
        ),
        el('div', { class: 'dd-name-preview-stage' }, previewCanvas),
        nameCard,
        el('div', { class: 'dd-name-actions' }, backDrawBtn, lockBtn)
      );

      const submit = () => {
        if (draw.isEmpty()) {
          closeNameSheet();
          warnBlank();
          return;
        }
        const fighterName = nameIn.value.trim();
        if (!fighterName) {
          nameErr.textContent = tr('ddNameRequired', 'Give your fighter a bold name first!', '¡Ponle un buen nombre a tu luchador primero!');
          nameErr.hidden = false;
          nameIn.setAttribute('aria-invalid', 'true');
          nameCard.classList.remove('is-shaking');
          void nameCard.offsetWidth;
          nameCard.classList.add('is-shaking');
          nameIn.focus();
          return;
        }
        sendAction('submit', { name: fighterName, drawing: draw.getValue() }, {
          btn: lockBtn,
          onSuccess: () => { delete app.drafts[nameKey]; delete app.drawingDrafts[dk]; }
        });
      };
      app.activeDrawAutoSubmit = () => {
        if (draw.isEmpty()) return;
        const fallbackName = nameIn.value.trim() || (isCh ? (lang === 'es' ? 'Retador' : 'Challenger') : (lang === 'es' ? 'Campeón' : 'Champion'));
        sendAction('submit', { name: fallbackName, drawing: draw.getValue() }, {
          silent: true,
          onSuccess: () => { delete app.drafts[nameKey]; delete app.drawingDrafts[dk]; }
        });
      };
      bindImeEnter(nameIn, submit);
      nameSheet.addEventListener('submit', (e) => { e.preventDefault(); submit(); });

      const fsRoot = el('div', { class: 'draw-fs-root dd-fs-root draw-fs-shell dd-ring' },
        stageEl,
        topbarEl,
        dockEl,
        hudCtrl.restorePill,
        nameSheet
      );
      hudCtrl.attach(fsRoot, topbarEl, dockEl);
      return fsRoot;
    }

    if (ph === 'vote') {
      const ch = v.champ || {};
      const cr = v.challenger || {};
      if (!isTv && me && me.submitted) return buildPhoneSubmittedCard();
      if (!isTv && v.can_vote === false) {
        return el('section', { class: 'card center-stage dd-ring' },
          el('div', { class: 'big-emoji' }, iconSvg('sword', { size: 52, className: 'big-svg-icon' })),
          el('h2', { class: 'phone-prompt', text: t('qcNoVote') })
        );
      }
      const liveCh = asNum(v.live_champ_votes);
      const liveCr = asNum(v.live_chall_votes);
      const liveTotal = liveCh + liveCr;
      const chPct = liveTotal > 0 ? Math.round((liveCh / liveTotal) * 100) : 50;
      const crPct = 100 - chPct;
      const tugBar = isTv
        ? el('div', { id: 'dd-tug-bar', class: 'dd-tug-bar', 'aria-label': tr('ddTugLabel', 'Live voting momentum', 'Impulso de votos en vivo') },
          el('span', { id: 'dd-tug-label-champ', class: 'dd-tug-num is-champ', text: `${liveCh}` }),
          el('div', { class: 'dd-tug-track' },
            el('div', { id: 'dd-tug-fill-champ', class: 'dd-tug-fill is-champ', style: { inlineSize: `${chPct}%` } }),
            el('div', { id: 'dd-tug-fill-chall', class: 'dd-tug-fill is-chall', style: { inlineSize: `${crPct}%` } })
          ),
          el('span', { id: 'dd-tug-label-chall', class: 'dd-tug-num is-chall', text: `${liveCr}` })
        )
        : null;

      const ddVoteQuip = isTv ? buildHostQuipBubble(gid, ph, st.round) : null;
      if (ddVoteQuip && ddVoteQuip.classList) ddVoteQuip.classList.add('as-enter-quip');
      return el('section', { class: 'card card-accent dd-ring' },
        el('div', { class: 'badge-row as-enter-banner', style: { justifyContent: 'center' } },
          buildComicBurstSvg(lang === 'es' ? '¡PUM!' : 'POW!', 'pow'),
          el('span', { class: 'pill pill-amber', text: lang === 'es' ? 'ARENA CÓMIC' : 'COMIC ARENA' }),
          isDuet ? el('span', { class: 'pill pill-peri party-mode-badge is-duet' },
            iconLabel('sword', tr('ddDuetBanner', 'Duet 1v1', 'Dúo 1v1'))
          ) : null,
          v.champ_tagged_in ? el('span', { class: 'pill pill-lime dd-belt-badge' },
            iconLabel('trophy', tr('ddBeltDefend', 'DEFENDING BELT', 'CINTURÓN EN JUEGO'))
          ) : null,
          buildComicBurstSvg(lang === 'es' ? '¡ZAS!' : 'ZAP!', 'zap')
        ),
        el('h1', { class: 'prompt-headline dd-title-banner as-enter-banner', text: asStr(v.title, t('ddVotePrompt')) }),
        tugBar,
        el('div', { class: 'duel-grid dd-matchup' },
          el('div', { class: 'option-card dd-corner-champ as-enter-fighter-l' },
            el('span', { class: 'pill pill-teal dd-corner-tag' },
              v.champ_tagged_in
                ? iconLabel('trophy', lang === 'es' ? 'CAMPEÓN' : 'CHAMPION')
                : (lang === 'es' ? 'CAMPEÓN' : 'CHAMPION')
            ),
            buildFighterStage(ch.drawing, asStr(ch.name), 'champ'),
            el('h2', { class: 'section-title dd-fighter-nameplate', text: asStr(ch.name, 'Champ') }),
            !isTv ? el('button', { type: 'button', class: 'btn btn-teal btn-xl btn-block', text: t('voteFor', { name: asStr(ch.name, t('ddChampRole')) }), onClick: (e) => sendAction('vote', { choice: 'champ' }, { btn: e.currentTarget }) }) : null
          ),
          makeVsBolt('VS'),
          el('div', { class: 'option-card dd-corner-challenger as-enter-fighter-r' },
            el('span', { class: 'pill pill-coral dd-corner-tag', text: lang === 'es' ? 'RETADOR' : 'CHALLENGER' }),
            buildFighterStage(cr.drawing, asStr(cr.name), 'chall'),
            el('h2', { class: 'section-title dd-fighter-nameplate', text: asStr(cr.name, 'Challenger') }),
            !isTv ? el('button', { type: 'button', class: 'btn btn-coral btn-xl btn-block', text: t('voteFor', { name: asStr(cr.name, t('ddChallengerRole')) }), onClick: (e) => sendAction('vote', { choice: 'challenger' }, { btn: e.currentTarget }) }) : null
          )
        ),
        ddVoteQuip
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
      const cPts = el('span', { class: 'pill pill-teal dd-corner-tag', text: `${lang === 'es' ? 'CAMPEÓN' : 'CHAMPION'} · +${asNum(ch.points)}` });
      const crPts = el('span', { class: 'pill pill-coral dd-corner-tag', text: `${lang === 'es' ? 'RETADOR' : 'CHALLENGER'} · +${asNum(cr.points)}` });
      if (isTv && asNum(ch.points) > 0) animateScoreTick(cPts, asNum(ch.points), `${lang === 'es' ? 'CAMPEÓN' : 'CHAMPION'} · +`);
      if (isTv && asNum(cr.points) > 0) animateScoreTick(crPts, asNum(cr.points), `${lang === 'es' ? 'RETADOR' : 'CHALLENGER'} · +`);
      const cOutcome = isTie ? '' : (cWin ? 'is-winner' : 'is-loser');
      const rOutcome = isTie ? '' : (!cWin ? 'is-winner' : 'is-loser');
      const ddRevQuip = isTv ? buildHostQuipBubble(gid, ph, st.round) : null;
      if (ddRevQuip && ddRevQuip.classList) ddRevQuip.classList.add('as-enter-quip');
      if (isTv && typeof playRevealChompOnce === 'function') {
        playRevealChompOnce(`dd:${st.round}:${asStr(v.title)}`, (asNum(ch.points) > 0 || asNum(cr.points) > 0) ? 'happy' : 'sad', 240);
      }
      const chChomp = isTv
        ? makeChompRow({
          player: findPlayerMatch(st.players, ch.artist_id, ch.artist),
          name: asStr(ch.artist, '?'),
          points: asNum(ch.points),
          votes: cVotes,
          isWinner: cWin && !isTie,
          isJinx: false,
          lang,
          delaySec: 0.15
        }, ctx)
        : null;
      const crChomp = isTv
        ? makeChompRow({
          player: findPlayerMatch(st.players, cr.artist_id, cr.artist),
          name: asStr(cr.artist, '?'),
          points: asNum(cr.points),
          votes: crVotes,
          isWinner: !cWin && !isTie,
          isJinx: false,
          lang,
          delaySec: 0.45
        }, ctx)
        : null;
      return el('section', { class: 'card card-amber dd-ring' },
        ddSplash,
        el('div', { class: 'badge-row as-enter-banner', style: { justifyContent: 'center' } },
          !isTie ? buildComicBurstSvg(lang === 'es' ? '¡KO!' : 'KO!', 'ko') : buildComicBurstSvg(lang === 'es' ? '¡ZAS!' : 'ZAP!', 'zap'),
          v.champ_tagged_in ? el('span', { class: 'pill pill-lime dd-belt-badge' },
            iconLabel('trophy', tr('ddBeltDefend', 'DEFENDING BELT', 'CINTURÓN'))
          ) : null,
          v.underdog_won ? el('span', { class: 'pill pill-coral dd-underdog-stamp as-enter-stamp' },
            iconLabel('fire', lang === 'es' ? '¡BATACAZO +300!' : 'UNDERDOG UPSET +300!')
          ) : null
        ),
        el('h1', { class: 'prompt-headline dd-title-banner as-enter-banner', text: asStr(v.title) }),
        el('div', { class: 'duel-grid dd-matchup' },
          el('div', { class: `option-card dd-corner-champ as-enter-fighter-l ${cWin && !isTie ? 'is-winner' : ''}` },
            cWin && !isTie ? buildComicBurstSvg(lang === 'es' ? '¡PUM!' : 'POW!', 'pow', 'dd-card-burst') : null,
            cPts,
            buildFighterStage(ch.drawing, asStr(ch.name), 'champ', cOutcome, !cWin && !isTie),
            el('h2', { class: 'section-title dd-fighter-nameplate', text: asStr(ch.name) }),
            el('div', { class: 'gs-meter-bar dd-vote-bar', 'aria-label': `${cPct}%` },
              el('div', { class: `gs-meter-fill dd-vote-fill ${cWin && !isTie ? 'is-win' : ''}`, style: { inlineSize: `${cPct}%`, '--meter-pct': `${cPct}%` } }),
              el('span', { class: 'gs-meter-label qc-vote-pct', text: `${cPct}%` })
            ),
            chChomp || el('p', { class: 'subtitle', text: `${t('ddArtist', { name: asStr(ch.artist, '?') })} · ${cVotes === 1 ? t('voteSingle') : t('votesCount', { n: cVotes })}` })
          ),
          makeVsBolt('VS'),
          el('div', { class: `option-card dd-corner-challenger as-enter-fighter-r ${!cWin && !isTie ? 'is-winner' : ''}` },
            !cWin && !isTie ? buildComicBurstSvg(lang === 'es' ? '¡KO!' : 'KO!', 'ko', 'dd-card-burst') : null,
            crPts,
            buildFighterStage(cr.drawing, asStr(cr.name), 'chall', rOutcome, cWin && !isTie),
            el('h2', { class: 'section-title dd-fighter-nameplate', text: asStr(cr.name) }),
            el('div', { class: 'gs-meter-bar dd-vote-bar', 'aria-label': `${crPct}%` },
              el('div', { class: `gs-meter-fill dd-vote-fill ${!cWin && !isTie ? 'is-win' : ''}`, style: { inlineSize: `${crPct}%`, '--meter-pct': `${crPct}%` } }),
              el('span', { class: 'gs-meter-label qc-vote-pct', text: `${crPct}%` })
            ),
            crChomp || el('p', { class: 'subtitle', text: `${t('ddArtist', { name: asStr(cr.artist, '?') })} · ${crVotes === 1 ? t('voteSingle') : t('votesCount', { n: crVotes })}` })
          )
        ),
        ddRevQuip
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
      if (v.assigned === false) {
        return el('section', { class: 'card center-stage vs-lab vs-clipboard' },
          el('div', { class: 'big-emoji' }, iconSvg('eye', { size: 52, className: 'big-svg-icon' })),
          el('h2', { class: 'phone-prompt', text: tr('vsSitOut', 'Sitting out clue creation — get ready to guess!', 'Descansas esta ronda — ¡prepárate para adivinar!') })
        );
      }
      const isDraw = v.mode === 'draw';
      const dk = `vs_${st.round}`;
      const targetVal = asNum(v.target);
      const targetLabel = `${targetVal}${maxS === 100 ? '%' : ` / ${maxS}`}`;

      if (isDraw) {
        const draw = safeCreateDrawing(dk, ctx, { transparent: false, fullscreen: true });
        draw.controls.budgetText.classList.add('visually-hidden');
        const blankErr = el('p', { id: 'vs-blank-err', class: 'pill pill-coral draw-fs-blank-err', role: 'alert', hidden: true });
        const submitBtn = el('button', {
          type: 'submit',
          class: 'btn btn-primary vs-fs-submit-btn'
        }, iconLabel('check', t('submit')));
        const promptTitle = asStr(v.prompt);
        const promptUi = buildFsPromptToggle(
          promptTitle,
          [
            el('div', { class: 'vs-dial-wrap vs-dial-compact' },
              buildVibeDialSvg(targetVal, minS, maxS),
              el('span', { class: 'pill pill-amber', text: `${t('vsSecretTarget')}: ${targetLabel}` })
            ),
            el('h2', { class: 'draw-fs-popover-title', text: promptTitle }),
            el('div', { class: 'vibe-ends' },
              el('span', null, iconLabel('back', asStr(v.low_label))),
              el('span', null, el('span', { text: asStr(v.high_label) }), ' ', iconSvg('next', { size: 12 }))
            )
          ],
          { ariaLabel: promptTitle }
        );
        const topControls = buildFsTopbarControls(st, ctx, tr);
        const hudCtrl = createFsHudController(tr, promptUi);
        const scaleRibbon = el('div', { class: 'vs-fs-scale-ribbon', 'aria-label': `${asStr(v.low_label)} to ${asStr(v.high_label)}` },
          el('span', { class: 'vs-ribbon-end', text: `${minS}: ${asStr(v.low_label)}` }),
          el('span', { class: 'vs-ribbon-target', text: targetLabel }),
          el('span', { class: 'vs-ribbon-end', text: `${maxS}: ${asStr(v.high_label)}` })
        );
        const topbarEl = el('header', { class: 'draw-fs-top draw-fs-topbar' },
          el('div', { class: 'draw-fs-top-left' },
            el('span', { class: 'pill pill-amber draw-fs-role-pill vs-target-pill' },
              iconLabel('sparkle', targetLabel)
            ),
            promptUi.promptBtn
          ),
          el('div', { class: 'draw-fs-top-right' },
            topControls.timerEl,
            hudCtrl.hudToggleBtn,
            draw.controls.clearLayerBtn,
            draw.controls.clearAllBtn,
            topControls.audioBtn,
            topControls.leaveBtn
          ),
          promptUi.popover,
          scaleRibbon
        );
        const stageEl = el('div', { class: 'draw-fs-stage' },
          draw.canvasWrap,
          blankErr,
          el('div', { class: 'draw-fs-budget-pin' }, draw.controls.budgetBar, draw.controls.budgetText)
        );
        const dockEl = el('footer', { class: 'draw-fs-dock' },
          draw.controls.swatchRow,
          el('div', { class: 'draw-fs-tools' },
            draw.controls.layerRow,
            el('div', { class: 'draw-fs-widths', role: 'group', 'aria-label': t('canvasBrushSize') }, draw.controls.widthBtns),
            draw.controls.undoBtn,
            draw.controls.eraserBtn,
            draw.controls.flipBtn
          ),
          el('div', { class: 'draw-fs-cta-row' }, submitBtn)
        );
        const form = el('form', { class: 'draw-fs-root draw-fs-shell vs-fs-root vs-lab', novalidate: true },
          stageEl,
          topbarEl,
          dockEl,
          hudCtrl.restorePill
        );
        hudCtrl.attach(form, topbarEl, dockEl);
        app.activeDrawAutoSubmit = () => {
          if (draw.isEmpty()) return;
          sendAction('submit', { text: '', drawing: draw.getValue() }, {
            silent: true,
            onSuccess: () => { delete app.drafts[dk]; delete app.drawingDrafts[dk]; }
          });
        };
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          if (draw.isEmpty()) {
            blankErr.textContent = tr('vsBlankWarn', 'Draw a clue first!', '¡Dibuja una pista primero!');
            blankErr.hidden = false;
            setTimeout(() => { blankErr.hidden = true; }, 2600);
            if (typeof ctx.playSfx === 'function') ctx.playSfx('error_bonk');
            return;
          }
          sendAction('submit', { text: '', drawing: draw.getValue() }, {
            btn: submitBtn,
            onSuccess: () => { delete app.drafts[dk]; delete app.drawingDrafts[dk]; }
          });
        });
        return form;
      }

      const textIn = el('input', {
        type: 'text',
        id: 'vs-clue-in',
        maxlength: 100,
        autocomplete: 'off',
        value: app.drafts[dk] || '',
        placeholder: t('vsClueLabel'),
        onInput: (e) => { app.drafts[dk] = e.target.value; }
      });
      const btn = el('button', { type: 'submit', class: 'btn btn-primary btn-xl btn-block', text: t('submit') });
      const form = el('form', { class: 'card form-stack vs-lab vs-clipboard' },
        el('div', { class: 'vs-dial-wrap' },
          buildVibeDialSvg(targetVal, minS, maxS),
          el('div', { class: 'target-dial vs-meter-target' },
            el('span', { class: 'pill pill-amber', text: t('vsSecretTarget') }),
            el('div', { class: 'target-dial-num', text: targetLabel })
          )
        ),
        el('h1', { class: 'phone-prompt', text: asStr(v.prompt) }),
        el('div', { class: 'vibe-ends' },
          el('span', null, iconLabel('back', asStr(v.low_label))),
          el('span', null, el('span', { text: asStr(v.high_label) }), ' ', iconSvg('next', { size: 12 }))
        ),
        el('div', { class: 'field' }, el('label', { for: 'vs-clue-in', text: t('vsWriteClue') }), textIn),
        btn
      );
      const submit = () => {
        sendAction('submit', { text: textIn.value.trim(), drawing: '' }, {
          btn,
          onSuccess: () => { delete app.drafts[dk]; delete app.drawingDrafts[dk]; }
        });
      };
      bindImeEnter(textIn, submit);
      form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
      return form;
    }

    if (ph === 'guess') {
      const clueNode = v.mode === 'draw'
        ? el('div', { class: `vs-specimen${isTv ? ' as-enter-pin' : ''}` }, safeRenderDrawing(v.clue_drawing, asStr(v.prompt), ctx))
        : el('div', { class: `option-card card-teal vs-specimen${isTv ? ' as-enter-pin' : ''}`, style: { textAlign: 'center' } }, el('p', { class: 'prompt-headline', text: asStr(v.clue_text) }));
      const exactMid = (minS + maxS) / 2;
      const mid = Math.round(exactMid);
      if (isTv) {
        const vsGuessQuip = buildHostQuipBubble(gid, ph, st.round);
        if (vsGuessQuip && vsGuessQuip.classList) vsGuessQuip.classList.add('as-enter-quip');
        return el('section', { class: 'card card-accent vs-lab vs-clipboard' },
          el('span', { class: 'pill pill-teal as-enter-banner', text: t('vsAuthorBy', { name: asStr(v.author_name, '?') }) }),
          el('h1', { class: 'prompt-headline as-enter-chalk', text: asStr(v.prompt) }),
          clueNode,
          el('div', { class: 'vs-dial-wrap vs-dial-floating as-enter-dial' }, buildVibeDialSvg(exactMid, minS, maxS, null, { floating: true, phase: ph })),
          el('div', { class: 'vibe-ends as-enter-ends' },
            el('span', null, iconLabel('back', `${asStr(v.low_label)} (${minS})`)),
            el('span', null, el('span', { text: `${asStr(v.high_label)} (${maxS})` }), ' ', iconSvg('next', { size: 12 }))
          ),
          vsGuessQuip
        );
      }
      if (me && me.submitted) return buildPhoneSubmittedCard();
      if (v.is_author) {
        const gc = asNum(v.guess_count, 0);
        const ev = asNum(v.eligible_voters, Math.max(0, asArr(st.players).length - 1));
        return el('section', { class: 'card center-stage vs-lab vs-clipboard' },
          el('div', { class: 'big-emoji' }, iconSvg('quiet', { size: 52, className: 'big-svg-icon' })),
          el('h2', { class: 'phone-prompt', text: t('vsAuthorWait') }),
          el('span', { id: 'vs-author-guess-count', class: 'pill pill-amber', text: `${gc} / ${ev}` }),
          clueNode
        );
      }
      const sk = `vsg_${st.round}_${v.cursor ?? 0}`;
      const rawInit = app.drafts[sk] !== undefined ? Number(app.drafts[sk]) : mid;
      const initVal = Number.isFinite(rawInit) ? Math.max(minS, Math.min(maxS, Math.round(rawInit))) : mid;
      const readout = el('div', { class: 'vibe-slider-readout', text: `${initVal}${maxS === 100 ? '%' : ''}` });
      const dialSvg = buildVibeDialSvg(initVal, minS, maxS);
      let lastTickAt = 0;
      let lastTickVal = initVal;
      const syncSlider = (raw) => {
        const val = Math.max(minS, Math.min(maxS, Math.round(Number(raw))));
        app.drafts[sk] = String(val);
        slider.value = String(val);
        readout.textContent = `${val}${maxS === 100 ? '%' : ''}`;
        if (typeof updateVibeDialNeedle === 'function') {
          updateVibeDialNeedle(dialSvg, val, minS, maxS);
        }
        const now = Date.now();
        if (val !== lastTickVal && now - lastTickAt >= 80) {
          lastTickVal = val;
          lastTickAt = now;
          if (typeof ctx.playSfx === 'function') ctx.playSfx('ui_tick');
        }
      };
      const slider = el('input', {
        type: 'range',
        id: 'vs-slider',
        class: 'vibe-slider',
        min: String(minS),
        max: String(maxS),
        step: '1',
        value: String(initVal),
        onInput: (e) => syncSlider(e.target.value),
        onChange: (e) => syncSlider(e.target.value)
      });
      slider.min = String(minS);
      slider.max = String(maxS);
      slider.step = '1';
      slider.value = String(initVal);
      const clampedInit = Number(slider.value);
      readout.textContent = `${clampedInit}${maxS === 100 ? '%' : ''}`;
      if (typeof updateVibeDialNeedle === 'function') {
        updateVibeDialNeedle(dialSvg, clampedInit, minS, maxS);
      }
      const stepAmt = maxS === 100 ? 5 : 1;
      const minusBtn = el('button', {
        type: 'button',
        class: 'btn btn-secondary vs-step-btn',
        'aria-label': tr('vsDecrease', 'Decrease guess', 'Bajar número'),
        text: '−',
        onClick: () => syncSlider(Number(slider.value) - stepAmt)
      });
      const plusBtn = el('button', {
        type: 'button',
        class: 'btn btn-secondary vs-step-btn',
        'aria-label': tr('vsIncrease', 'Increase guess', 'Subir número'),
        text: '+',
        onClick: () => syncSlider(Number(slider.value) + stepAmt)
      });
      return el('section', { class: 'card form-stack vs-lab vs-clipboard' },
        el('h1', { class: 'phone-prompt', text: asStr(v.prompt) }),
        clueNode,
        el('label', { for: 'vs-slider', class: 'field-label', text: t('vsGuessTitle') }),
        el('div', { class: 'vs-dial-wrap' }, dialSvg, readout),
        el('div', { class: 'vs-slider-row' }, minusBtn, slider, plusBtn),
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
          if (row === -1) { row = rowLastPct.length; rowLastPct.push(pct); }
          else { rowLastPct[row] = pct; }
          const edgeCls = pct <= 14 ? ' pin-edge-left' : (pct >= 86 ? ' pin-edge-right' : '');
          return { g, pct, row, edgeCls };
        });
      const rowCount = Math.max(1, rowLastPct.length);
      const vsSorted = [...guesses].sort((a, b) => asNum(b.points) - asNum(a.points));
      const vsCap = capCrowdGrid(vsSorted, isTv, 12);
      const vsRevQuip = isTv ? buildHostQuipBubble(gid, ph, st.round) : null;
      if (vsRevQuip && vsRevQuip.classList) vsRevQuip.classList.add('as-enter-quip');
      const useVsChomp = isTv && vsCap.visible.length > 0 && vsCap.visible.length <= 6 && typeof buildRevealChompWidget === 'function';
      if (isTv && typeof playRevealChompOnce === 'function') {
        playRevealChompOnce(`vs:${st.round}:${targetVal}`, guesses.some((g) => asNum(g.points) > 0) ? 'happy' : 'sad', 220);
      }
      return el('section', { class: 'card card-amber vs-lab vs-clipboard' },
        el('div', { class: `badge-row${isTv ? ' as-enter-banner' : ''}` },
          el('span', { class: 'pill pill-amber', text: t('vsTargetWas', { n: `${targetVal}${maxS === 100 ? '%' : ''}` }) }),
          el('span', { class: 'pill pill-teal', text: t('vsAuthorBonus', { n: asNum(v.author_bonus) }) })
        ),
        el('h1', { class: `prompt-headline${isTv ? ' as-enter-chalk' : ''}`, text: asStr(v.prompt) }),
        el('div', { class: `vs-dial-wrap${isTv ? ' vs-dial-floating as-enter-dial' : ''}` }, buildVibeDialSvg(targetVal, minS, maxS, targetVal, { floating: isTv, phase: ph, guesses })),
        el('div', { class: `vs-specimen${isTv ? ' as-enter-pin' : ''}` },
          v.mode === 'draw' ? safeRenderDrawing(v.clue_drawing, asStr(v.prompt), ctx) : el('p', { class: 'section-title', text: `“${asStr(v.clue_text)}”` })
        ),
        el('div', { class: `spectrum-wrap${isTv ? ' as-enter-dial' : ''}`, style: { paddingBlockEnd: `${2.4 + Math.min(rowCount, 4) * 2.15}rem` } },
          el('div', { class: 'spectrum-track' },
            el('div', { class: `spectrum-pin spectrum-pin-target${targetEdge}`, style: { insetInlineStart: `${targetPct}%` } },
              el('span', { class: 'pin-tag' }, iconLabel('star', String(targetVal))),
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
        el('div', { class: `vibe-ends${isTv ? ' as-enter-ends' : ''}` }, el('span', { text: asStr(v.low_label) }), el('span', { text: asStr(v.high_label) })),
        useVsChomp
          ? el('div', { class: 'vs-chomp-grid' },
            vsCap.visible.map((g, idx) => makeChompRow({
              player: findPlayerMatch(st.players, g.player_id, g.player_name),
              name: asStr(g.player_name),
              points: asNum(g.points),
              isWinner: idx === 0 && asNum(g.points) > 0,
              isJinx: false,
              lang,
              delaySec: idx * 0.16
            }, ctx))
          )
          : el('ol', { class: `standings-list ${vsCap.isCrowd ? 'crowd-grid' : ''}`.trim(), dataset: { crowd: vsCap.isCrowd ? 'true' : undefined } },
            vsCap.visible.map((g, idx) => el('li', { class: 'standing-row as-enter-placard', style: { '--sibling-index': String(idx) } },
              el('span', { class: 'standing-name', text: `${asStr(g.player_name)} → ${asNum(g.value)}` }),
              el('span', { class: 'standing-score', text: `+${asNum(g.points)}` })
            )),
            vsCap.overflow > 0 ? el('li', { class: 'crowd-more-pill', text: `+${vsCap.overflow}` }) : null
          ),
        vsRevQuip
      );
    }
  }

  /* ---- 5. SLIDE SABOTAGE ---- */
  if (gid === 'slide_sabotage') {
    const ssSfx = (name) => {
      if (typeof ctx.playSfx === 'function') ctx.playSfx(name);
    };
    if (ph === 'pick_title') {
      const titles = asArr(v.titles);
      if (isTv || !v.is_presenter) {
        return el('section', { class: 'card card-accent center-stage ss-projector' },
          el('div', { class: 'big-emoji' }, iconSvg('mic_on', { size: 52, className: 'big-svg-icon' })),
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
            onClick: (e) => { ssSfx('ui_tap'); sendAction('pick_title', { title_idx: i }, { btn: e.currentTarget }); }
          }))
        )
      );
    }

    if (ph === 'present') {
      const cs = v.current_slide || {};
      preloadSlideChoices(st, v);
      const activeVisualIdx = resolveSlideVisualIdx(v);
      const activeSlideCard = getSlideCardForChoice(st, v, activeVisualIdx);
      const customSlideUrl = asStr(cs.image).trim() ? assetUrl(cs.image) : '';
      const slideImgUrl = customSlideUrl || (activeSlideCard && activeSlideCard.url ? activeSlideCard.url : '');
      const hasSlideImg = Boolean(slideImgUrl);
      const slideAlt = customSlideUrl
        ? asStr(cs.caption, 'Custom slide')
        : (activeSlideCard ? (lang === 'es' ? asStr(activeSlideCard.caption_es) : asStr(activeSlideCard.caption_en)) : '');
      const cheersNum = asNum(v.cheers);
      const groansNum = asNum(v.groans);
      const tplKey = asStr(v.slide_template, 'keynote');
      const deckCard = el('div', { class: `slide-deck ss-projector is-tpl-${tplKey} ${hasSlideImg ? 'has-slide-art' : ''}`.trim() },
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
              src: hasSlideImg ? slideImgUrl : false,
              alt: slideAlt,
              fetchpriority: 'high',
              decoding: 'sync',
              hidden: !hasSlideImg
            })
          ),
          el('div', { class: 'slide-emoji', id: 'ss-slide-emoji', hidden: hasSlideImg },
            iconSvg('slide_deck', { size: 48, className: 'slide-deck-svg-icon' })
          ),
          el('div', { class: 'slide-caption', id: 'ss-slide-caption', text: asStr(cs.caption) })
        ),
        !isTv ? el('div', { class: 'ss-slide-footer', style: { position: 'relative', zIndex: '1' } },
          el('div', { class: 'reaction-strip' },
            el('span', { class: 'reaction-pill', id: 'ss-cheers', dataset: { count: String(cheersNum) } },
              iconLabel('cheer', String(cheersNum))
            ),
            el('span', { class: 'reaction-pill', id: 'ss-groans', dataset: { count: String(groansNum) } },
              iconLabel('groan', String(groansNum))
            )
          )
        ) : null
      );

      if (isTv) {
        deckCard.classList.add('as-enter-placard');
        const pName = asStr(v.presenter_name).trim();
        const pId = asStr(v.presenter_id).trim();
        const presenterPlayer = asArr(st.players).find((p) =>
          (pId && asStr(p.id) === pId) || (pName && asStr(p.name) === pName)
        );
        const presenterAvatarNode = (typeof ctx.buildAvatarDot === 'function' && presenterPlayer)
          ? ctx.buildAvatarDot(presenterPlayer, 'ss-col-avatar-dot')
          : (presenterPlayer ? buildAvatarFallbackSvg(presenterPlayer.avatar, presenterPlayer.color || '#f59e0b') : null);
        const colWidget = buildRomanColumnWidget(v, t, {
          presenterName: pName || (presenterPlayer ? asStr(presenterPlayer.name) : ''),
          presenterAvatarNode
        });
        if (colWidget && colWidget.classList) colWidget.classList.add('as-enter-dial');
        const ssQuip = buildHostQuipBubble(gid, ph, st.round);
        if (ssQuip && ssQuip.classList) ssQuip.classList.add('as-enter-quip');
        return el('section', { class: 'form-stack ss-present-shell' },
          el('div', { class: 'ss-present-stage' },
            deckCard,
            colWidget
          ),
          el('div', { class: 'badge-row as-enter-banner', style: { justifyContent: 'center' } },
            el('span', { class: 'pill pill-teal' }, iconLabel('mic_on', `${t('ssPresenterTag')}: ${asStr(v.presenter_name)}`)),
            el('span', { class: 'pill pill-coral' }, iconLabel('mask', `${t('ssAssistantTag')}: ${asStr(v.assistant_name)}`))
          ),
          ssQuip
        );
      }

      if (v.is_assistant) {
        const nextPrev = asStr(v.next_slide_preview).trim();
        return el('section', { class: 'form-stack' },
          el('span', { class: 'pill pill-coral', text: t('ssAssistantRole') }),
          deckCard,
          nextPrev ? el('div', { class: 'ss-next-preview-strip' },
            iconLabel('next', t('ssUpNext', { text: nextPrev }))
          ) : null,
          el('div', { class: 'card ss-booth-card' },
            el('h2', { class: 'section-title', text: t('ssNextSlideTitle') }),
            el('div', { class: 'options-stack' },
              asArr(v.slide_choices).map((sc) => el('button', {
                type: 'button',
                class: 'btn btn-secondary btn-block',
                text: asStr(sc.caption),
                onClick: () => { ssSfx('projector_click'); sendAction('pick_slide', { idx: sc.idx }); }
              }))
            ),
            el('h2', { class: 'section-title', text: t('ssNextVisual') }),
            el('div', { class: 'slide-choices-grid', id: 'ss-visual-choices' },
              asArr(v.visual_choices).map((vc, idxPos) => {
                const choiceIdx = vc.idx !== undefined ? asNum(vc.idx, idxPos) : idxPos;
                const vcCustomUrl = asStr(vc.image).trim() ? assetUrl(vc.image) : '';
                const card = vcCustomUrl ? null : getSlideCardForChoice(st, v, choiceIdx);
                const thumbUrl = vcCustomUrl || (card && card.url ? card.url : '');
                const isSel = choiceIdx === activeVisualIdx;
                const labelText = card
                  ? (lang === 'es' ? asStr(card.caption_es, asStr(vc.label)) : asStr(card.caption_en, asStr(vc.label)))
                  : asStr(vc.label);
                return el('button', {
                  type: 'button',
                  class: `slide-choice-card as-press ${isSel ? 'is-selected' : ''}`,
                  dataset: { visualIdx: String(choiceIdx) },
                  'aria-pressed': isSel ? 'true' : 'false',
                  onClick: () => { ssSfx('projector_click'); sendAction('pick_visual', { idx: choiceIdx }); }
                },
                  thumbUrl
                    ? el('img', { class: 'slide-choice-thumb', src: thumbUrl, alt: '', decoding: 'sync' })
                    : el('span', { class: 'slide-choice-emoji', 'aria-hidden': 'true' },
                      iconSvg('slide_deck', { size: 22 })
                    ),
                  el('span', { class: 'slide-choice-label', text: labelText.trim() })
                );
              })
            ),
            el('button', { type: 'button', class: 'btn btn-amber btn-xl btn-block', text: t('ssNextSlideBtn'), onClick: (e) => { ssSfx('projector_click'); sendAction('next_slide', {}, { btn: e.currentTarget }); } })
          )
        );
      }

      if (v.is_presenter) {
        return el('section', { class: 'form-stack' },
          el('span', { class: 'pill pill-teal', text: t('ssPresenterRole') }),
          deckCard,
          el('div', { class: 'card center-stage form-stack ss-booth-card ss-presenter-clicker' },
            el('p', { class: 'phone-prompt', text: t('ssPresenterCue') }),
            el('button', {
              type: 'button',
              class: 'btn btn-amber btn-xl btn-block ss-clicker-btn',
              onClick: (e) => { ssSfx('projector_click'); sendAction('next_slide', {}, { btn: e.currentTarget }); }
            }, iconLabel('next', tr('ssNextSlideBtn', 'Next Slide', 'Siguiente diapositiva')))
          )
        );
      }

      return el('section', { class: 'form-stack' },
        el('span', { class: 'pill pill-peri', text: t('ssAudienceRole') }),
        deckCard,
        el('div', { class: 'btn-row ss-audience-paddles' },
          el('button', { type: 'button', class: 'btn btn-teal btn-xl', onClick: () => { ssSfx('ui_tap'); sendAction('react', { kind: 'cheer' }); } },
            iconLabel('cheer', t('ssCheer'))
          ),
          el('button', { type: 'button', class: 'btn btn-coral btn-xl', onClick: () => { ssSfx('ui_tap'); sendAction('react', { kind: 'groan' }); } },
            iconLabel('groan', t('ssGroan'))
          )
        )
      );
    }

    if (ph === 'awards') {
      if (!isTv && me && me.submitted) return buildPhoneSubmittedCard();
      const ssAwardsQuip = isTv ? buildHostQuipBubble(gid, ph, st.round) : null;
      if (ssAwardsQuip && ssAwardsQuip.classList) ssAwardsQuip.classList.add('as-enter-quip');
      return el('section', { class: 'card card-amber center-stage ss-projector ss-awards-stage' },
        el('h1', { class: 'prompt-headline as-enter-banner', text: asStr(v.talk_title) }),
        el('div', { class: 'reaction-strip as-enter-banner' },
          el('span', { class: 'reaction-pill' }, iconLabel('cheer', String(asNum(v.cheers)))),
          el('span', { class: 'reaction-pill' }, iconLabel('groan', String(asNum(v.groans))))
        ),
        isTv ? buildReactionGraphCard(v, t, {
          presenterName: asStr(v.presenter_name),
          assistantName: asStr(v.assistant_name)
        }) : null,
        el('h2', { class: 'section-title as-enter-banner', text: t('ssAwardPrompt') }),
        !isTv && v.can_vote !== false ? el('div', { class: 'btn-row ss-audience-paddles', style: { inlineSize: '100%' } },
          el('button', { type: 'button', class: 'btn btn-teal btn-xl', text: t('ssVotePresenter', { name: asStr(v.presenter_name, '?') }), onClick: (e) => { ssSfx('vote_pop'); sendAction('vote_award', { choice: 'presenter' }, { btn: e.currentTarget }); } }),
          el('button', { type: 'button', class: 'btn btn-coral btn-xl', text: t('ssVoteAssistant', { name: asStr(v.assistant_name, '?') }), onClick: (e) => { ssSfx('vote_pop'); sendAction('vote_award', { choice: 'assistant' }, { btn: e.currentTarget }); } })
        ) : (!isTv ? el('p', { class: 'small-note', text: t('watchTv') }) : null),
        ssAwardsQuip
      );
    }
  }

  return null;
}
