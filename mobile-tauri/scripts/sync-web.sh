#!/usr/bin/env bash
set -euo pipefail

# Resolve paths relative to this script (no hardcoded absolute paths).
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
WEB_DIR="$(cd "${APP_DIR}/../web" && pwd)"
DIST_DIR="${APP_DIR}/dist"

if [[ ! -f "${WEB_DIR}/phone.html" ]]; then
  echo "error: missing ${WEB_DIR}/phone.html" >&2
  exit 1
fi

rm -rf "${DIST_DIR}"
mkdir -p "${DIST_DIR}"

cp "${WEB_DIR}/phone.html" "${DIST_DIR}/index.html"
cp "${WEB_DIR}/fonts.css" "${DIST_DIR}/fonts.css"
cp "${WEB_DIR}/antislop-motion.css" "${DIST_DIR}/antislop-motion.css"
cp "${WEB_DIR}/style.css" "${DIST_DIR}/style.css"
cp "${WEB_DIR}/game-themes.css" "${DIST_DIR}/game-themes.css"
cp "${WEB_DIR}/app.js" "${DIST_DIR}/app.js"

if [[ -f "${WEB_DIR}/ui_bend.mjs" ]]; then
  cp "${WEB_DIR}/ui_bend.mjs" "${DIST_DIR}/ui_bend.mjs"
else
  echo "note: ${WEB_DIR}/ui_bend.mjs not present yet; run bend src/ui_client.bend -o web/ui_bend.mjs before bundling." >&2
fi

if [[ -f "${WEB_DIR}/assets/audio_helper.js" ]]; then
  mkdir -p "${DIST_DIR}/assets"
  cp "${WEB_DIR}/assets/audio_helper.js" "${DIST_DIR}/assets/audio_helper.js"
fi

if [[ -d "${WEB_DIR}/fonts" ]]; then
  rm -rf "${DIST_DIR}/fonts"
  cp -R "${WEB_DIR}/fonts" "${DIST_DIR}/fonts"
fi

if [[ -d "${WEB_DIR}/dream_cards" ]]; then
  rm -rf "${DIST_DIR}/dream_cards"
  cp -R "${WEB_DIR}/dream_cards" "${DIST_DIR}/dream_cards"
fi

echo "Synced phone web assets to ${DIST_DIR}:"
ls -1 "${DIST_DIR}"
