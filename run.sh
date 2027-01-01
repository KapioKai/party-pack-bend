#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

if [ -d "$HOME/.bend/bin" ]; then
  PATH="$HOME/.bend/bin:$PATH"
fi
if [ -d "$HOME/.local/bin" ]; then
  PATH="$HOME/.local/bin:$PATH"
fi
export PATH

PORT="${1:-8080}"
BIN="$SCRIPT_DIR/party-server"
UI_MJS="$SCRIPT_DIR/web/ui_bend.mjs"

need_ui_build=0
if [ -f "$SCRIPT_DIR/src/ui_client.bend" ]; then
  if [ ! -f "$UI_MJS" ]; then
    need_ui_build=1
  else
    for dep in "$SCRIPT_DIR/src"/ui_*.bend "$SCRIPT_DIR/src/json.bend" "$SCRIPT_DIR/src/types.bend" "$SCRIPT_DIR/src/util.bend"; do
      if [ -f "$dep" ] && [ "$dep" -nt "$UI_MJS" ]; then
        need_ui_build=1
        break
      fi
    done
  fi
fi

if [ "$need_ui_build" -eq 1 ]; then
  if ! command -v bend >/dev/null 2>&1; then
    echo "Error: 'bend' not found in PATH and '$UI_MJS' needs to be built." >&2
    echo "Run ./install-linux.sh or install Bend 2.0.40 first." >&2
    exit 1
  fi
  echo "Building web/ui_bend.mjs with Bend..."
  BEND_NO_TELEMETRY=1 bend src/ui_client.bend -o "$UI_MJS"
fi

need_build=0
if [ ! -x "$BIN" ]; then
  need_build=1
elif [ -n "$(find "$SCRIPT_DIR/src" -name '*.bend' -newer "$BIN" -print -quit 2>/dev/null || true)" ]; then
  need_build=1
fi

if [ "$need_build" -eq 1 ]; then
  if ! command -v bend >/dev/null 2>&1; then
    echo "Error: 'bend' not found in PATH and '$BIN' needs to be built." >&2
    echo "Run ./install-linux.sh or install Bend 2.0.40 first." >&2
    exit 1
  fi
  echo "Building party-server with Bend..."
  BEND_NO_TELEMETRY=1 bend src/main.bend -o "$BIN"
fi

detect_lan_ip() {
  local ip=""
  if command -v ip >/dev/null 2>&1; then
    ip="$(ip route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src"){print $(i+1); exit}}' || true)"
  fi
  if [ -z "$ip" ] && command -v hostname >/dev/null 2>&1; then
    ip="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
  fi
  if [ -z "$ip" ]; then
    ip="127.0.0.1"
  fi
  printf '%s' "$ip"
}

LAN_IP="$(detect_lan_ip)"

echo "============================================================"
echo "  Party Pack Bend"
echo "  TV stage URL:    http://${LAN_IP}:${PORT}/tv"
echo "  Phone join URL:  http://${LAN_IP}:${PORT}/"
echo "  Localhost TV:    http://127.0.0.1:${PORT}/tv"
echo "  Firewall hint:   sudo ufw allow ${PORT}/tcp"
echo "============================================================"

exec "$BIN" "$PORT"
