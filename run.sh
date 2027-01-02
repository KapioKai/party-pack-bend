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

usage() {
  cat <<EOF
Usage: $0 [options] [port]

Options:
  --port <N>, --port=<N>              Port to listen on (default: 8080, range: 1..65535)
  --public-url <URL>, --public-url=<URL>
  --tunnel <URL>, --tunnel=<URL>      Public/tunnel base URL for TV QR codes (or env PARTY_PUBLIC_URL)
  --open                              Open the TV URL in your browser once the server responds
  -h, --help                          Show this help message

Examples:
  $0                                  # Start on LAN port 8080
  $0 9000                             # Start on LAN port 9000
  $0 --open                           # Start and open TV stage in browser
  $0 --public-url https://pablo-party.nimblr.me --open
EOF
}

validate_port() {
  local p="$1"
  if ! [[ "$p" =~ ^[0-9]+$ ]]; then
    echo "Error: invalid port '${p}' (must be an integer between 1 and 65535)." >&2
    exit 1
  fi
  if [ "$p" -lt 1 ] || [ "$p" -gt 65535 ]; then
    echo "Error: port '${p}' is out of range (must be between 1 and 65535)." >&2
    exit 1
  fi
}

strip_trailing_slashes() {
  local url="$1"
  # Trim leading/trailing whitespace
  url="${url#"${url%%[![:space:]]*}"}"
  url="${url%"${url##*[![:space:]]}"}"
  while [ -n "$url" ] && [ "${url%/}" != "$url" ]; do
    url="${url%/}"
  done
  printf '%s' "$url"
}

PORT="8080"
PORT_SET=0
PUBLIC_URL="${PARTY_PUBLIC_URL:-}"
OPEN_BROWSER=0

while [ $# -gt 0 ]; do
  case "$1" in
    --port)
      if [ $# -lt 2 ]; then
        echo "Error: --port requires a port number." >&2
        exit 1
      fi
      PORT="$2"
      PORT_SET=1
      shift 2
      ;;
    --port=*)
      PORT="${1#--port=}"
      PORT_SET=1
      shift
      ;;
    --public-url|--tunnel)
      if [ $# -lt 2 ]; then
        echo "Error: $1 requires a URL argument." >&2
        exit 1
      fi
      PUBLIC_URL="$2"
      shift 2
      ;;
    --public-url=*)
      PUBLIC_URL="${1#--public-url=}"
      shift
      ;;
    --tunnel=*)
      PUBLIC_URL="${1#--tunnel=}"
      shift
      ;;
    --open)
      OPEN_BROWSER=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    --)
      shift
      while [ $# -gt 0 ]; do
        if [ "$PORT_SET" -eq 1 ]; then
          echo "Error: unexpected extra argument '$1'." >&2
          exit 1
        fi
        PORT="$1"
        PORT_SET=1
        shift
      done
      ;;
    -*)
      echo "Error: unknown option '$1'." >&2
      echo "Run '$0 --help' for usage." >&2
      exit 1
      ;;
    *)
      if [ "$PORT_SET" -eq 1 ]; then
        echo "Error: unexpected extra argument '$1'." >&2
        exit 1
      fi
      PORT="$1"
      PORT_SET=1
      shift
      ;;
  esac
done

validate_port "$PORT"
PUBLIC_URL="$(strip_trailing_slashes "$PUBLIC_URL")"

BIN="$SCRIPT_DIR/party-server"
UI_MJS="$SCRIPT_DIR/web/ui_bend.mjs"

need_ui_build=0
if [ -f "$SCRIPT_DIR/src/ui_client.bend" ]; then
  if [ ! -f "$UI_MJS" ]; then
    need_ui_build=1
  else
    for dep in "$SCRIPT_DIR/src"/ui_*.bend "$SCRIPT_DIR/src/custom_packs.bend" "$SCRIPT_DIR/src/json.bend" "$SCRIPT_DIR/src/types.bend" "$SCRIPT_DIR/src/util.bend"; do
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
    echo "Run ./install-ubuntu.sh or install Bend 2.0.40 first." >&2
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
    echo "Run ./install-ubuntu.sh or install Bend 2.0.40 first." >&2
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
LOCAL_TV_URL="http://127.0.0.1:${PORT}/tv"
if [ -n "$PUBLIC_URL" ]; then
  LOCAL_TV_URL="${LOCAL_TV_URL}?public=${PUBLIC_URL}"
fi

echo "============================================================"
echo "  Party Pack Bend"
echo "  TV stage URL:    http://${LAN_IP}:${PORT}/tv"
echo "  Phone join URL:  http://${LAN_IP}:${PORT}/"
echo "  Localhost TV:    ${LOCAL_TV_URL}"
if [ -n "$PUBLIC_URL" ]; then
  echo "  Tunnel TV URL:   ${PUBLIC_URL}/tv"
  echo "  Tunnel Phone:    ${PUBLIC_URL}/"
fi
echo "  Firewall hint:   sudo ufw allow ${PORT}/tcp"
echo "============================================================"

if [ "$OPEN_BROWSER" -eq 1 ]; then
  if command -v xdg-open >/dev/null 2>&1 && { [ -n "${DISPLAY:-}" ] || [ -n "${WAYLAND_DISPLAY:-}" ]; }; then
    (
      attempt=0
      ready=0
      while [ "$attempt" -lt 60 ]; do
        if command -v curl >/dev/null 2>&1; then
          if curl -fsS --max-time 1 "http://127.0.0.1:${PORT}/" >/dev/null 2>&1; then
            ready=1
            break
          fi
        elif (exec 3<>"/dev/tcp/127.0.0.1/${PORT}") 2>/dev/null; then
          exec 3>&-
          ready=1
          break
        fi
        attempt=$((attempt + 1))
        sleep 0.25
      done
      if [ "$ready" -eq 1 ]; then
        xdg-open "$LOCAL_TV_URL" >/dev/null 2>&1 || true
      fi
    ) </dev/null >/dev/null 2>&1 &
  fi
fi

mkdir -p "$SCRIPT_DIR/custom_packs/media" "$SCRIPT_DIR/data"
if [ ! -f "$SCRIPT_DIR/custom_packs/packs.json" ]; then
  printf '[]\n' > "$SCRIPT_DIR/custom_packs/packs.json"
fi

exec "$BIN" "$PORT"
