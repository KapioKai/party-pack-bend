#!/usr/bin/env python3
"""Validator for Party Pack Bend Game 12 (Maraton) bilingual cited question decks."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROMPTS_DIR = ROOT / "web" / "prompts"
ART_DIR = ROOT / "web" / "maraton_art"

CATEGORIES: dict[str, tuple[str, list[str]]] = {
    "history": ("m_hist", ["art_ancient", "art_modern_hist", "art_war_peace"]),
    "geography": ("m_geo", ["art_maps_earth", "art_oceans_peaks", "art_capitals"]),
    "science": ("m_sci", ["art_space", "art_lab_bio", "art_tech"]),
    "arts_sports": ("m_arts", ["art_cinema_music", "art_sports", "art_painting_lit"]),
    "general_nature": ("m_gen", ["art_wildlife", "art_food_culture", "art_inventions"]),
    "mexico_latam": ("m_mx", ["art_aztec_maya", "art_mx_icons", "art_latam_wonders"]),
}

REQUIRED_KEYS = {"id", "en", "es", "sub_en", "sub_es", "extra_en", "extra_es", "tag"}


def validate_category(cat: str, prefix: str, allowed_arts: list[str], check_art_files: bool) -> list[str]:
    errs: list[str] = []
    path = PROMPTS_DIR / f"maraton_{cat}.json"
    if not path.exists():
        return [f"{cat}: missing file {path}"]
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        return [f"{cat}: invalid JSON ({exc})"]

    if not isinstance(data, list):
        return [f"{cat}: root must be a JSON array"]
    if len(data) != 300:
        errs.append(f"{cat}: expected 300 questions, got {len(data)}")

    seen_ids: set[str] = set()
    seen_en: set[str] = set()
    seen_es: set[str] = set()
    lvl_counts = {"l1": 0, "l2": 0, "l3": 0}
    art_counts = {a: 0 for a in allowed_arts}

    for i, item in enumerate(data):
        if not isinstance(item, dict):
            errs.append(f"{cat}[{i}]: entry is not an object")
            continue
        missing = REQUIRED_KEYS - set(item.keys())
        if missing:
            errs.append(f"{cat}[{i}]: missing keys {sorted(missing)}")
            continue
        qid = str(item["id"]).strip()
        en = str(item["en"]).strip()
        es = str(item["es"]).strip()
        sub_en = str(item["sub_en"]).strip()
        sub_es = str(item["sub_es"]).strip()
        extra_en = str(item["extra_en"]).strip()
        extra_es = str(item["extra_es"]).strip()
        tag = str(item["tag"]).strip()

        if not qid.startswith(prefix + "_"):
            errs.append(f"{cat}[{i}]: id {qid!r} does not start with {prefix + '_'!r}")
        if qid in seen_ids:
            errs.append(f"{cat}[{i}]: duplicate id {qid!r}")
        seen_ids.add(qid)

        if not en or not es:
            errs.append(f"{cat}[{i}] ({qid}): empty en or es question")
        if en.lower() in seen_en:
            errs.append(f"{cat}[{i}] ({qid}): duplicate en question: {en!r}")
        if es.lower() in seen_es:
            errs.append(f"{cat}[{i}] ({qid}): duplicate es question: {es!r}")
        seen_en.add(en.lower())
        seen_es.add(es.lower())

        opts_en = [o.strip() for o in sub_en.split("|")]
        opts_es = [o.strip() for o in sub_es.split("|")]
        if len(opts_en) != 4 or any(not o for o in opts_en):
            errs.append(f"{cat}[{i}] ({qid}): sub_en must have 4 non-empty options, got {opts_en}")
        elif len({o.lower() for o in opts_en}) != 4:
            errs.append(f"{cat}[{i}] ({qid}): sub_en has duplicate options: {opts_en}")

        if len(opts_es) != 4 or any(not o for o in opts_es):
            errs.append(f"{cat}[{i}] ({qid}): sub_es must have 4 non-empty options, got {opts_es}")
        elif len({o.lower() for o in opts_es}) != 4:
            errs.append(f"{cat}[{i}] ({qid}): sub_es has duplicate options: {opts_es}")

        if " || Source:" not in extra_en or len(extra_en.split(" || Source:", 1)[1].strip()) < 5:
            errs.append(f"{cat}[{i}] ({qid}): extra_en missing ' || Source: ...': {extra_en!r}")
        if " || Fuente:" not in extra_es or len(extra_es.split(" || Fuente:", 1)[1].strip()) < 5:
            errs.append(f"{cat}[{i}] ({qid}): extra_es missing ' || Fuente: ...': {extra_es!r}")

        if ":" not in tag:
            errs.append(f"{cat}[{i}] ({qid}): tag missing ':' separator: {tag!r}")
        else:
            lvl, art = tag.split(":", 1)
            if lvl not in lvl_counts:
                errs.append(f"{cat}[{i}] ({qid}): invalid level {lvl!r}")
            else:
                lvl_counts[lvl] += 1
            if art not in allowed_arts:
                errs.append(f"{cat}[{i}] ({qid}): invalid art slug {art!r} (expected one of {allowed_arts})")
            else:
                art_counts[art] += 1

    for lvl, cnt in lvl_counts.items():
        if cnt != 100:
            errs.append(f"{cat}: level {lvl} expected 100, got {cnt}")

    if check_art_files:
        for art in allowed_arts:
            svg_p = ART_DIR / f"{art}.svg"
            if not svg_p.exists() or svg_p.stat().st_size < 200:
                errs.append(f"{cat}: missing or tiny SVG art {svg_p}")

    if not errs:
        print(f"OK {cat:15s}: 300 questions (l1={lvl_counts['l1']}, l2={lvl_counts['l2']}, l3={lvl_counts['l3']}) arts={art_counts}")
    return errs


def main() -> int:
    check_art = "--skip-art" not in sys.argv
    all_errs: list[str] = []
    for cat, (prefix, arts) in CATEGORIES.items():
        all_errs.extend(validate_category(cat, prefix, arts, check_art))

    if check_art:
        required_svgs = [
            "lobby_card.svg", "stage_bg.svg", "ignorancia.svg",
            "cat_history.svg", "cat_geography.svg", "cat_science.svg",
            "cat_arts_sports.svg", "cat_general_nature.svg", "cat_mexico_latam.svg",
        ]
        for _, arts in CATEGORIES.values():
            required_svgs.extend(f"{a}.svg" for a in arts)
        for fname in required_svgs:
            p = ART_DIR / fname
            if not p.exists() or p.stat().st_size < 200:
                all_errs.append(f"art: missing or tiny {p}")

    if all_errs:
        print(f"FAIL: {len(all_errs)} errors found:")
        for e in all_errs[:50]:
            print(f"  - {e}")
        if len(all_errs) > 50:
            print(f"  ... and {len(all_errs) - 50} more")
        return 1
    print("ALL MARATON DECKS VALID: 6 categories x 300 = 1,800 bilingual cited questions (600/600/600 by level)!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
