# Anti-Slop Writing Rules (`Party Pack Bend`)

This guide sets the copy standard for every player-facing string in `web/js/i18n.js` and `web/prompts/*.json`. The automated guardrail lives at [antislop_text_guard.py](file:///home/antigravity/party-pack-bend/scripts/antislop_text_guard.py).

## 1. Methodology

Our rules adapt practical editorial checklists from open-source anti-slop writing guides (`anti-ai-slop-writing`, `avoid-ai-writing`, and `no-ai-slop`) for a bilingual living-room party game:

- **Concrete over inflated:** Describe what players actually do, win, or lose. Cut adjectives that only claim something is funny, wild, or intense.
- **Short beats padded:** On a 10-foot TV or a phone screen held during a timed round, every extra word costs comprehension. Tutorial steps stay at **12 words or fewer**.
- **Earned humor:** Oddball comedy should come from specific premises and sharp setups, not recycled filler props or hype punctuation.
- **Bilingual parity:** English (`en`) and Mexican Spanish (`es-MX`) carry identical keys, identical `{placeholder}` tokens, and equal comedic weight.

## 2. Banned English Words & Phrases

Matched case-insensitively on word boundaries across `web/js/i18n.js` and `web/prompts/*.json`:

| Category | Banned Terms |
| :--- | :--- |
| Hollow metaphors & SaaS fluff | `delve`, `tapestry`, `testament`, `beacon`, `unleash`, `elevate`, `seamless`, `embark`, `vibrant`, `symphony`, `realm`, `whimsical`, `game-changer`, `take it to the next level`, `unlock the power`, `supercharge`, `move the needle` |
| Synthetic hype & filler openers | `buckle up`, `chaos ensues`, `unhinged`, `fever dream`, `chef's kiss`, `no cap`, `dive in`, `dive into`, `at its core`, `when it comes to`, `in today's`, `without further ado`, `whether you're`, `it's not just`, `not just ... but` |
| Telling instead of showing | `hilarious`, `zany`, `quirky`, `chaotic energy`, `epic`, `masterpiece` |

## 3. Banned Spanish Words & Phrases

Matched case-insensitively on word boundaries in Spanish fields:

- `adéntrate`, `tapiz`, `desata`, `sumérgete`, `eleva tu`, `al siguiente nivel`, `en el mundo de`, `sin más preámbulos`, `caos absoluto`, `energía caótica`, `disparatado`, `alocado`, `abróchate el cinturón`, `no es solo ... sino`, `obra maestra`.

## 4. Lazy AI Comedy-Crutch Caps

In non-Maratón decks (`web/prompts/*.json` excluding `maraton_*.json`), each overused trope may appear at most **3 times per deck** (counted once per item across matching language fields):

- **English / shared:** `raccoon`, `taco`, `wi-fi` (including `wifi`), `salsa`, `pigeon`, `llama`, `banana`, `toaster`, `pickle`
- **Spanish:** `mapache`, `paloma`, plus shared terms `taco`, `wi-fi`, `salsa`, `banana`

Spanish verb forms of *llamar* (`se llama`, `cómo se llama`) are intentionally excluded by scoping `llama` to English fields.

## 5. Structural Slop Rules

1. **Zero Unicode emojis:** All icons, objects, and visual markers use bespoke SVGs or clean ASCII slugs. Never place emoji characters in `i18n.js` or `web/prompts/*.json`.
2. **No triple exclamation spam:** `!!!` (or longer runs) is blocked everywhere.
3. **No double em-dashes in short UI strings:** Strings under 120 characters may not contain `— ... —`. Rewrite with periods or split lines.
4. **No redundant player-count noise:** UI copy in `i18n.js` must not repeat boilerplate like `"2–32 players"` or `"2–32 jugadores"`; the lobby displays live player counts and badges separately.
5. **Exact bilingual parity:** `I18N.en` and `I18N.es` must contain identical key sets and identical `{placeholder}` sets per key.

## 6. Narrow Factual Allowlist

Citations after ` || Source:` or ` || Fuente:` in Maratón decks are skipped automatically so official titles and publishers stay verbatim.

Outside citations, only the following **7 literal/proper-noun entries** are allowlisted in `FACTUAL_ALLOWLIST`:

| File & ID | Flagged Term | Reason |
| :--- | :--- | :--- |
| `bluffalo.json` (`bf_12`) | `tapiz` | Literal Mexican Spanish noun `papel tapiz` ("wallpaper") |
| `maraton_arts_sports.json` (`m_arts_1_045`) | `epic` | Literal literary genre (Homer's ancient Greek epic poem) |
| `maraton_arts_sports.json` (`m_arts_1_052`) | `symphony` | Literal musical ensemble (`symphony orchestra`) |
| `maraton_arts_sports.json` (`m_arts_3_041`) | `symphony` | Proper musical work title (*Symphony No. 7 ('Leningrad')*) |
| `maraton_arts_sports.json` (`m_arts_3_044`) | `symphony` | Proper organization name (*Mexico Symphony Orchestra*) |
| `maraton_arts_sports.json` (`m_arts_3_073`) | `epic` | Literal literary genre (Persian epic *Shahnameh*) |
| `maraton_history.json` (`m_hist_2_075`) | `epic` | Proper historical text titles (*Epic of Gilgamesh*, *Epic of Atrahasis*) |

Any new allowlist entry requires an explicit literal/proper-noun justification added to both `scripts/antislop_text_guard.py` and this table.

## 7. Natural Mexican Spanish (`es-MX`) Voice Guide

- Prefer direct Mexican Spanish over literal translations: *celular* (not *teléfono móvil*), *diapo / diapositiva*, *sala*, *apodo*, *cháchara*, *regatear*, *bolillo*, *batacazo*, *revancha*.
- Use *tú* consistently in player prompts and *ustedes* for group instructions (*"Terminen tareas juntos"*). Never use *vosotros*.
- Keep button labels short (`1–3` words) so they fit mobile pills and TV ribbons without wrapping.
- When translating wordplay, match the joke structure and punch rather than translating idioms word for word.

## 8. Running the Guardrail

Run the default check before every commit touching copy, i18n keys, or prompt decks:

```bash
python3 scripts/antislop_text_guard.py
```

Useful flags:

- `--check-js`: Also scan inline `tr(...)` / `tf(...)` string fallbacks in `web/app.js` and `web/js/*.js` (report-only by default).
- `--strict-js`: Fail with exit code `1` if `--check-js` reports any inline fallback hits.
- `--summary-only`: Group core violation counts by file.
- `--no-allowlist`: Ignore `FACTUAL_ALLOWLIST` to re-audit every literal/proper-noun hit.

Always pair copy edits with the deck validators:

```bash
python3 tests/validate_maraton_decks.py
node --check web/js/i18n.js
```
