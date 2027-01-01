#!/usr/bin/env python3
"""Anti-slop writing guardrail for Party Pack Bend.

Scans player-facing copy in web/js/i18n.js and web/prompts/*.json for:
  1. Banned English AI/Claudish filler words and phrases.
  2. Banned Spanish AI/Claudish filler words and phrases.
  3. Overused AI comedy-crutch caps (max 3 hits per non-Maraton deck).
  4. Structural slop: triple exclamation spam (!!!), double em-dashes in short
     UI strings (< 120 chars), and any Unicode emoji.
  5. Exact I18N.en vs I18N.es key and {placeholder} parity in web/js/i18n.js.

Optional --check-js flag also reports tr(...) / tf(...) inline fallback hits in
web/app.js and web/js/*.js (non-blocking by default unless --strict-js is set).

Zero external Python dependencies. Uses `node` to load web/js/i18n.js cleanly.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
I18N_PATH = ROOT / "web" / "js" / "i18n.js"
PROMPTS_DIR = ROOT / "web" / "prompts"
WEB_DIR = ROOT / "web"

# ---------------------------------------------------------------------------
# 1. Banned English AI / Claudish vocabulary & phrases
# ---------------------------------------------------------------------------
BANNED_EN_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    (label, re.compile(pattern, re.IGNORECASE))
    for label, pattern in [
        ("delve", r"\bdelv(?:e|es|ed|ing)\b"),
        ("tapestry", r"\btapestr(?:y|ies)\b"),
        ("testament", r"\btestament\b"),
        ("beacon", r"\bbeacons?\b"),
        ("unleash", r"\bunleash(?:es|ed|ing)?\b"),
        ("elevate", r"\belevat(?:e|es|ed|ing)\b"),
        ("seamless", r"\bseamless(?:ly)?\b"),
        ("embark", r"\bembark(?:s|ed|ing)?\b"),
        ("vibrant", r"\bvibrant\b"),
        ("symphony", r"\bsymphon(?:y|ies)\b"),
        ("realm", r"\brealms?\b"),
        ("whimsical", r"\bwhimsical\b"),
        ("buckle up", r"\bbuckle up\b"),
        ("chaos ensues", r"\bchaos ensues\b"),
        ("unhinged", r"\bunhinged\b"),
        ("fever dream", r"\bfever dreams?\b"),
        ("chef's kiss", r"\bchef['’]s kiss\b"),
        ("no cap", r"\bno cap\b"),
        ("game-changer", r"\bgame[- ]changer\b"),
        ("dive in", r"\bdive in\b"),
        ("dive into", r"\bdive into\b"),
        ("at its core", r"\bat its core\b"),
        ("when it comes to", r"\bwhen it comes to\b"),
        ("not just ... but", r"\bnot just\b[^.!?\n]{1,100}\bbut\b"),
        ("it's not just", r"\bit['’]s not just\b"),
        ("whether you're", r"\bwhether you['’]re\b"),
        ("take it to the next level", r"\btake it to the next level\b"),
        ("unlock the power", r"\bunlock the power\b"),
        ("supercharge", r"\bsupercharg(?:e|es|ed|ing)\b"),
        ("move the needle", r"\bmove the needle\b"),
        ("in today's", r"\bin today['’]s\b"),
        ("without further ado", r"\bwithout further ado\b"),
        ("hilarious", r"\bhilarious(?:ly)?\b"),
        ("zany", r"\bzany\b"),
        ("quirky", r"\bquirky\b"),
        ("chaotic energy", r"\bchaotic energy\b"),
        ("epic", r"\bepic\b"),
        ("masterpiece", r"\bmasterpieces?\b"),
    ]
]

# ---------------------------------------------------------------------------
# 2. Banned Spanish AI / Claudish vocabulary & phrases
# ---------------------------------------------------------------------------
BANNED_ES_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    (label, re.compile(pattern, re.IGNORECASE))
    for label, pattern in [
        ("adéntrate", r"(?<!\w)adéntrate(?!\w)"),
        ("tapiz", r"(?<!\w)tap(?:iz|ices)(?!\w)"),
        ("desata", r"(?<!\w)desat(?:a|an|ar|ando)(?!\w)"),
        ("sumérgete", r"(?<!\w)sumérgete(?!\w)"),
        ("eleva tu", r"(?<!\w)eleva tu(?!\w)"),
        ("al siguiente nivel", r"(?<!\w)al siguiente nivel(?!\w)"),
        ("en el mundo de", r"(?<!\w)en el mundo de(?!\w)"),
        ("sin más preámbulos", r"(?<!\w)sin más preámbulos(?!\w)"),
        ("caos absoluto", r"(?<!\w)caos absoluto(?!\w)"),
        ("energía caótica", r"(?<!\w)energía caótica(?!\w)"),
        ("disparatado", r"(?<!\w)disparatad[oa]s?(?!\w)"),
        ("alocado", r"(?<!\w)alocad[oa]s?(?!\w)"),
        ("abróchate el cinturón", r"(?<!\w)abróchate el cinturón(?!\w)"),
        ("no es solo ... sino", r"(?<!\w)no es solo\b[^.!?\n]{1,100}\bsino(?!\w)"),
        ("obra maestra", r"(?<!\w)obras? maestras?(?!\w)"),
    ]
]

# ---------------------------------------------------------------------------
# 3. Lazy AI comedy crutches (max 3 per non-Maraton deck)
# ---------------------------------------------------------------------------
CRUTCH_MAX_PER_DECK = 3
COMEDY_CRUTCHES: list[tuple[str, re.Pattern[str], str]] = [
    # (label, regex, lang_scope: 'en', 'es', or 'both')
    ("raccoon", re.compile(r"\braccoons?\b", re.IGNORECASE), "en"),
    ("taco", re.compile(r"\btacos?\b", re.IGNORECASE), "both"),
    ("wi-fi", re.compile(r"\bwi-?fi\b", re.IGNORECASE), "both"),
    ("salsa", re.compile(r"\bsalsas?\b", re.IGNORECASE), "both"),
    ("pigeon", re.compile(r"\bpigeons?\b", re.IGNORECASE), "en"),
    ("llama", re.compile(r"\bllamas?\b", re.IGNORECASE), "en"),
    ("banana", re.compile(r"\bbananas?\b", re.IGNORECASE), "both"),
    ("toaster", re.compile(r"\btoasters?\b", re.IGNORECASE), "en"),
    ("pickle", re.compile(r"\bpickles?\b", re.IGNORECASE), "en"),
    ("mapache", re.compile(r"(?<!\w)mapaches?(?!\w)", re.IGNORECASE), "es"),
    ("paloma", re.compile(r"(?<!\w)palomas?(?!\w)", re.IGNORECASE), "es"),
]

# ---------------------------------------------------------------------------
# 4. Narrow factual allowlist (literal nouns / proper titles only).
#    Every entry MUST be documented in docs/ANTISLOP_WRITING_RULES.md.
# ---------------------------------------------------------------------------
FACTUAL_ALLOWLIST: dict[tuple[str, str], str] = {
    ("bf_12", "tapiz"): "Literal Mexican Spanish term 'papel tapiz' (wallpaper)",
    ("m_arts_1_045", "epic"): "Literal literary genre: ancient Greek epic poem by Homer",
    ("m_arts_1_052", "symphony"): "Literal musical ensemble: symphony orchestra",
    ("m_arts_3_041", "symphony"): "Proper work title: Symphony No. 7 ('Leningrad')",
    ("m_arts_3_044", "symphony"): "Proper organization name: Mexico Symphony Orchestra",
    ("m_arts_3_073", "epic"): "Literal literary genre: Persian epic 'Shahnameh'",
    ("m_hist_2_075", "epic"): "Proper historical titles: Epic of Gilgamesh / Epic of Atrahasis",
}

# Structural patterns
TRIPLE_EXCL_RE = re.compile(r"!{3,}")
DOUBLE_EM_DASH_RE = re.compile(r"—.*—")
PLAYER_COUNT_NOISE_RE = re.compile(r"\b2\s*[–-]\s*32\s+(?:players|jugadores)\b", re.IGNORECASE)
PLACEHOLDER_RE = re.compile(r"\{(\w+)\}")

# Comprehensive Unicode emoji range check (excludes typographic symbols like ×, —, …, ·, ¡, ¿)
EMOJI_RE = re.compile(
    "["
    "\U0001F1E6-\U0001F1FF"  # Regional indicator flags
    "\U0001F300-\U0001F5FF"  # Misc Symbols and Pictographs
    "\U0001F600-\U0001F64F"  # Emoticons
    "\U0001F680-\U0001F6FF"  # Transport and Map
    "\U0001F700-\U0001F77F"  # Alchemical Symbols
    "\U0001F780-\U0001F7FF"  # Geometric Shapes Extended
    "\U0001F800-\U0001F8FF"  # Supplemental Arrows-C
    "\U0001F900-\U0001F9FF"  # Supplemental Symbols and Pictographs
    "\U0001FA00-\U0001FA6F"  # Chess Symbols
    "\U0001FA70-\U0001FAFF"  # Symbols and Pictographs Extended-A
    "\U00002600-\U000026FF"  # Misc symbols (sun, star, warning, etc.)
    "\U00002700-\U000027BF"  # Dingbats
    "\U0000231A-\U0000231B"  # Watch, hourglass
    "\U000023E9-\U000023F3"  # Media/clock emoji
    "\U000023F8-\U000023FA"  # Media controls
    "\U00002B50"             # Star
    "\U00002B55"             # Circle
    "\U0000FE0F"             # Variation Selector-16
    "\U0000200D"             # Zero-Width Joiner
    "]"
)

# Inline tr()/tf() fallback scanner for --check-js
INLINE_TR_RE = re.compile(
    r"""\b(?:tf|tr)\(\s*(?:[^,]+,\s*){0,1}['"][^'"]+['"]\s*,\s*(['"`])((?:\\.|(?!\1).)*)\1\s*,\s*(['"`])((?:\\.|(?!\3).)*)\3""",
    re.DOTALL,
)


def strip_source_suffix(text: str) -> str:
    """Drop factual citations after ' || Source:' or ' || Fuente:'."""
    for marker in (" || Source:", " || Fuente:"):
        if marker in text:
            text = text.split(marker, 1)[0]
    return text


def load_i18n_dump() -> dict[str, Any]:
    """Import web/js/i18n.js via Node.js and return structured strings."""
    node_script = """
import { pathToFileURL } from 'node:url';
const mod = await import(pathToFileURL(process.argv[1]).href);
const trEn = mod.createTranslator(() => 'en');
const trEs = mod.createTranslator(() => 'es');
const genreEn = {};
const genreEs = {};
const hooksEn = {};
const hooksEs = {};
for (const id of mod.GAME_ORDER || []) {
  genreEn[id] = trEn.genreTag(id);
  genreEs[id] = trEs.genreTag(id);
  hooksEn[id] = trEn.gameHook(id);
  hooksEs[id] = trEs.gameHook(id);
}
console.log(JSON.stringify({
  I18N: mod.I18N,
  GAME_META: mod.GAME_META,
  PACK_TAGS: mod.PACK_TAGS,
  MARATON_CATS: mod.MARATON_CATS,
  GENRE_TAGS: { en: genreEn, es: genreEs },
  GAME_HOOKS: { en: hooksEn, es: hooksEs }
}));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", node_script, str(I18N_PATH)],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Failed to load {I18N_PATH} with node:\n{proc.stderr.strip()}")
    return json.loads(proc.stdout)


def check_text(
    text: str,
    lang: str,
    file_label: str,
    key_label: str,
    *,
    is_short_ui: bool = True,
    is_maraton: bool = False,
    item_id: str = "",
    allowlist: dict[tuple[str, str], str] | None = None,
    check_player_noise: bool = False,
) -> list[str]:
    issues: list[str] = []
    if not text:
        return issues

    scan = strip_source_suffix(text) if is_maraton else text

    # Banned words/phrases
    patterns = BANNED_EN_PATTERNS if lang == "en" else BANNED_ES_PATTERNS
    for label, rx in patterns:
        m = rx.search(scan)
        if m:
            if allowlist and (item_id, label) in allowlist:
                continue
            issues.append(
                f"{file_label} [{key_label}] ({lang}) banned '{label}' matched {m.group(0)!r} in: {scan!r}"
            )

    # Structural: triple exclamation spam
    if TRIPLE_EXCL_RE.search(scan):
        issues.append(f"{file_label} [{key_label}] ({lang}) triple exclamation spam '!!!' in: {scan!r}")

    # Structural: double em-dash in short UI strings
    if is_short_ui and len(scan) < 120 and DOUBLE_EM_DASH_RE.search(scan):
        issues.append(f"{file_label} [{key_label}] ({lang}) double em-dash in short string: {scan!r}")

    # Structural: zero Unicode emojis
    em = EMOJI_RE.search(text)
    if em:
        issues.append(
            f"{file_label} [{key_label}] ({lang}) unicode emoji U+{ord(em.group(0)):04X} ({em.group(0)!r}) in: {text!r}"
        )

    # Redundant player-count noise in UI copy
    if check_player_noise:
        pm = PLAYER_COUNT_NOISE_RE.search(scan)
        if pm:
            issues.append(
                f"{file_label} [{key_label}] ({lang}) redundant player-count noise {pm.group(0)!r} in: {scan!r}"
            )

    return issues


def scan_i18n(use_allowlist: bool = True) -> tuple[list[str], dict[str, Any]]:
    data = load_i18n_dump()
    issues: list[str] = []
    rel = str(I18N_PATH.relative_to(ROOT))

    i18n = data["I18N"]
    en_map: dict[str, str] = i18n["en"]
    es_map: dict[str, str] = i18n["es"]

    # Bilingual key parity
    en_keys = set(en_map.keys())
    es_keys = set(es_map.keys())
    for k in sorted(en_keys - es_keys):
        issues.append(f"{rel} [I18N.es.{k}] missing Spanish translation key")
    for k in sorted(es_keys - en_keys):
        issues.append(f"{rel} [I18N.en.{k}] missing English translation key")

    # Placeholder parity
    for k in sorted(en_keys & es_keys):
        ph_en = set(PLACEHOLDER_RE.findall(str(en_map[k])))
        ph_es = set(PLACEHOLDER_RE.findall(str(es_map[k])))
        if ph_en != ph_es:
            issues.append(
                f"{rel} [I18N.{k}] placeholder mismatch: en={sorted(ph_en)} vs es={sorted(ph_es)}"
            )

    # Scan I18N.en / I18N.es
    for lang in ("en", "es"):
        for k, val in i18n[lang].items():
            issues.extend(
                check_text(
                    str(val),
                    lang,
                    rel,
                    f"I18N.{lang}.{k}",
                    is_short_ui=True,
                    check_player_noise=True,
                )
            )

    # Scan GAME_META
    for gid, meta in data.get("GAME_META", {}).items():
        for field, lang in (
            ("title_en", "en"),
            ("title_es", "es"),
            ("desc_en", "en"),
            ("desc_es", "es"),
        ):
            if field in meta:
                issues.extend(
                    check_text(
                        str(meta[field]),
                        lang,
                        rel,
                        f"GAME_META.{gid}.{field}",
                        is_short_ui=True,
                        check_player_noise=True,
                    )
                )

    # Scan GENRE_TAGS & GAME_HOOKS
    for section in ("GENRE_TAGS", "GAME_HOOKS"):
        sec = data.get(section, {})
        for lang in ("en", "es"):
            for gid, val in sec.get(lang, {}).items():
                issues.extend(
                    check_text(
                        str(val),
                        lang,
                        rel,
                        f"{section}.{lang}.{gid}",
                        is_short_ui=(section == "GENRE_TAGS"),
                        check_player_noise=True,
                    )
                )

    # Scan PACK_TAGS & MARATON_CATS
    for gid, val in data.get("PACK_TAGS", {}).items():
        issues.extend(check_text(str(val), "en", rel, f"PACK_TAGS.{gid}", is_short_ui=True))
    for cat in data.get("MARATON_CATS", []):
        cid = cat.get("id", "?")
        for lang in ("en", "es"):
            if lang in cat:
                issues.extend(
                    check_text(str(cat[lang]), lang, rel, f"MARATON_CATS.{cid}.{lang}", is_short_ui=True)
                )

    stats = {
        "en_keys": len(en_keys),
        "es_keys": len(es_keys),
        "game_count": len(data.get("GAME_META", {})),
    }
    return issues, stats


def scan_prompts(use_allowlist: bool = True) -> tuple[list[str], dict[str, Any]]:
    issues: list[str] = []
    allowlist = FACTUAL_ALLOWLIST if use_allowlist else {}
    deck_count = 0
    item_count = 0

    for path in sorted(PROMPTS_DIR.glob("*.json")):
        deck_count += 1
        rel = str(path.relative_to(ROOT))
        is_maraton = path.name.startswith("maraton_")
        items = json.loads(path.read_text(encoding="utf-8"))
        crutch_hits: dict[str, list[str]] = defaultdict(list)

        for idx, item in enumerate(items):
            item_count += 1
            item_id = str(item.get("id", f"idx_{idx}"))
            for field, lang in (
                ("en", "en"),
                ("sub_en", "en"),
                ("extra_en", "en"),
                ("es", "es"),
                ("sub_es", "es"),
                ("extra_es", "es"),
                ("tag", "en"),
            ):
                val = item.get(field)
                if not isinstance(val, str) or not val:
                    continue
                issues.extend(
                    check_text(
                        val,
                        lang,
                        rel,
                        f"{item_id}.{field}",
                        is_short_ui=False,
                        is_maraton=is_maraton,
                        item_id=item_id,
                        allowlist=allowlist,
                    )
                )

                # Comedy crutch tracking for non-Maraton decks (count once per item per trope)
                if not is_maraton:
                    for label, rx, scope in COMEDY_CRUTCHES:
                        if scope != "both" and scope != lang:
                            continue
                        if rx.search(val):
                            marker = f"{item_id}.{field}"
                            if not any(h.startswith(item_id + ".") for h in crutch_hits[label]):
                                crutch_hits[label].append(marker)

        if not is_maraton:
            for label, hits in sorted(crutch_hits.items()):
                if len(hits) > CRUTCH_MAX_PER_DECK:
                    issues.append(
                        f"{rel} [CRUTCH:{label}] appears {len(hits)} times (max {CRUTCH_MAX_PER_DECK}): {', '.join(hits)}"
                    )

    stats = {"decks": deck_count, "items": item_count}
    return issues, stats


def scan_js_fallbacks() -> list[str]:
    issues: list[str] = []
    js_files: list[Path] = []
    app_js = WEB_DIR / "app.js"
    if app_js.exists():
        js_files.append(app_js)
    js_dir = WEB_DIR / "js"
    if js_dir.exists():
        for p in sorted(js_dir.glob("*.js")):
            if p.resolve() == I18N_PATH.resolve():
                continue
            js_files.append(p)

    for path in js_files:
        rel = str(path.relative_to(ROOT))
        src = path.read_text(encoding="utf-8")
        for m in INLINE_TR_RE.finditer(src):
            line = src.count("\n", 0, m.start()) + 1
            en_val = m.group(2)
            es_val = m.group(4)
            # Only inspect plain literal strings (skip template expressions with ${...})
            if "${" not in en_val:
                issues.extend(check_text(en_val, "en", rel, f"L{line}:en", is_short_ui=True, check_player_noise=True))
            if "${" not in es_val:
                issues.extend(check_text(es_val, "es", rel, f"L{line}:es", is_short_ui=True, check_player_noise=True))

    return issues


def main() -> int:
    parser = argparse.ArgumentParser(description="Party Pack Bend anti-slop writing guardrail")
    parser.add_argument("--check-js", action="store_true", help="Also scan tr()/tf() fallbacks in web/app.js and web/js/*.js")
    parser.add_argument("--strict-js", action="store_true", help="Exit 1 if --check-js finds hits (default: report only)")
    parser.add_argument("--no-allowlist", action="store_true", help="Ignore narrow factual Maraton allowlist")
    parser.add_argument("--summary-only", action="store_true", help="Print violation counts grouped by rule/file")
    args = parser.parse_args()

    use_allowlist = not args.no_allowlist
    i18n_issues, i18n_stats = scan_i18n(use_allowlist=use_allowlist)
    prompt_issues, prompt_stats = scan_prompts(use_allowlist=use_allowlist)
    core_issues = i18n_issues + prompt_issues

    js_issues: list[str] = []
    if args.check_js or args.strict_js:
        js_issues = scan_js_fallbacks()

    if args.summary_only:
        by_file: dict[str, int] = defaultdict(int)
        for iss in core_issues:
            by_file[iss.split(" ", 1)[0]] += 1
        print(f"Core violations: {len(core_issues)} (i18n={len(i18n_issues)}, prompts={len(prompt_issues)})")
        for f, cnt in sorted(by_file.items()):
            print(f"  {f:45s} {cnt}")
    else:
        for iss in core_issues:
            print(f"[VIOLATION] {iss}")

    if js_issues:
        header = "[JS-VIOLATION]" if args.strict_js else "[JS-REPORT]"
        for iss in js_issues:
            print(f"{header} {iss}")

    print(
        f"\nScanned i18n ({i18n_stats['en_keys']} EN / {i18n_stats['es_keys']} ES keys, "
        f"{i18n_stats['game_count']} games) + {prompt_stats['decks']} prompt decks "
        f"({prompt_stats['items']} items)."
    )
    print(f"Core violations: {len(core_issues)}")
    if args.check_js or args.strict_js:
        print(f"JS fallback hits: {len(js_issues)}")

    if core_issues or (args.strict_js and js_issues):
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
