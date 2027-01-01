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

OS="$(uname -s)"
if [ "$OS" != "Linux" ]; then
  echo "Error: install-linux.sh supports Linux only (detected: ${OS})." >&2
  exit 1
fi

ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|amd64)
    ARCH_TAG="x64"
    EXPECTED_SHA="c9ff8d67bd903fb6ad9a26b43d8a62c01021de82a44d55ce4a3dcd4732113d6b"
    ;;
  aarch64|arm64)
    ARCH_TAG="arm64"
    EXPECTED_SHA="2f42a6fa34ecdaa71ae105e5fa734f9a07e129d333e45448ab6d2ff03a837570"
    ;;
  *)
    echo "Error: unsupported architecture '${ARCH}' (expected x86_64 or arm64)." >&2
    exit 1
    ;;
esac

if [ ! -d "$SCRIPT_DIR/web" ]; then
  echo "Error: missing '$SCRIPT_DIR/web/' directory. Run this script from the repository root." >&2
  exit 1
fi

ensure_system_deps() {
  local missing_pkgs=()
  if ! command -v clang >/dev/null 2>&1; then
    missing_pkgs+=("clang")
  fi
  if ! command -v curl >/dev/null 2>&1; then
    missing_pkgs+=("curl")
  fi
  if ! command -v tar >/dev/null 2>&1; then
    missing_pkgs+=("tar")
  fi
  if ! command -v gzip >/dev/null 2>&1; then
    missing_pkgs+=("gzip")
  fi
  if [ ! -s /etc/ssl/certs/ca-certificates.crt ]; then
    missing_pkgs+=("ca-certificates")
  fi

  if [ "${#missing_pkgs[@]}" -eq 0 ]; then
    return 0
  fi

  if command -v apt-get >/dev/null 2>&1; then
    echo "Installing missing system packages: ${missing_pkgs[*]}..."
    if [ "$(id -u)" -eq 0 ]; then
      DEBIAN_FRONTEND=noninteractive apt-get update -qq
      DEBIAN_FRONTEND=noninteractive apt-get install -y "${missing_pkgs[@]}"
    elif command -v sudo >/dev/null 2>&1; then
      sudo apt-get update -qq
      sudo apt-get install -y "${missing_pkgs[@]}"
    else
      echo "Error: missing required packages (${missing_pkgs[*]}) and 'sudo' is not available." >&2
      echo "Run as root or install them manually:" >&2
      echo "  apt-get update && apt-get install -y clang curl ca-certificates tar gzip" >&2
      exit 1
    fi
  elif ! command -v clang >/dev/null 2>&1; then
    echo "Error: 'clang' is required to compile Bend binaries to native code." >&2
    echo "Install it via your package manager (e.g., sudo apt-get install -y clang) and re-run." >&2
    exit 1
  fi
}

ensure_system_deps

if ! command -v clang >/dev/null 2>&1; then
  echo "Error: 'clang' is required to compile Bend binaries to native code." >&2
  echo "Install it via your package manager (e.g., sudo apt-get install -y clang) and re-run." >&2
  exit 1
fi

install_bend() {
  local version="2.0.40"
  local url="https://github.com/bendlang/bend/releases/download/v${version}/bend-${version}-linux-${ARCH_TAG}.tar.gz"
  local workdir
  workdir="$(mktemp -d)"
  trap 'rm -rf "$workdir"' RETURN

  if ! command -v curl >/dev/null 2>&1; then
    echo "Error: 'curl' is required to download Bend ${version}." >&2
    exit 1
  fi
  if ! command -v sha256sum >/dev/null 2>&1; then
    echo "Error: 'sha256sum' is required to verify the Bend archive." >&2
    exit 1
  fi

  local archive="${workdir}/bend-${version}-linux-${ARCH_TAG}.tar.gz"
  echo "Downloading Bend ${version} (${ARCH_TAG})..."
  curl -fsSL "$url" -o "$archive"

  local actual_sha
  actual_sha="$(sha256sum "$archive" | awk '{print $1}')"
  if [ "$actual_sha" != "$EXPECTED_SHA" ]; then
    echo "Error: SHA-256 mismatch for ${archive}" >&2
    echo "  Expected: ${EXPECTED_SHA}" >&2
    echo "  Actual:   ${actual_sha}" >&2
    exit 1
  fi

  mkdir -p "$HOME/.bend"
  local extract_dir="${workdir}/extract"
  mkdir -p "$extract_dir"
  tar -xzf "$archive" -C "$extract_dir"

  if [ -d "$extract_dir/bin" ]; then
    cp -a "$extract_dir/." "$HOME/.bend/"
  else
    local first_dir
    first_dir="$(find "$extract_dir" -mindepth 1 -maxdepth 1 -type d | head -n 1 || true)"
    if [ -n "$first_dir" ] && [ -d "$first_dir/bin" ]; then
      cp -a "$first_dir/." "$HOME/.bend/"
    elif [ -f "$extract_dir/bend" ]; then
      mkdir -p "$HOME/.bend/bin"
      cp -a "$extract_dir/bend" "$HOME/.bend/bin/bend"
    else
      echo "Error: unexpected Bend archive layout." >&2
      exit 1
    fi
  fi

  chmod +x "$HOME/.bend/bin/bend"
  PATH="$HOME/.bend/bin:$PATH"
  export PATH
  echo "Installed Bend ${version} into $HOME/.bend/bin/bend"
}

if ! command -v bend >/dev/null 2>&1; then
  install_bend
else
  echo "Found bend at: $(command -v bend)"
fi

if [ -x "$HOME/.bend/bin/bend" ]; then
  mkdir -p "$HOME/.local/bin"
  ln -sf "$HOME/.bend/bin/bend" "$HOME/.local/bin/bend"
fi

if [ -f "$SCRIPT_DIR/src/ui_client.bend" ]; then
  UI_MJS="$SCRIPT_DIR/web/ui_bend.mjs"
  need_ui=0
  if [ ! -f "$UI_MJS" ]; then
    need_ui=1
  else
    for dep in "$SCRIPT_DIR/src"/ui_*.bend "$SCRIPT_DIR/src/json.bend" "$SCRIPT_DIR/src/types.bend" "$SCRIPT_DIR/src/util.bend"; do
      if [ -f "$dep" ] && [ "$dep" -nt "$UI_MJS" ]; then
        need_ui=1
        break
      fi
    done
  fi
  if [ "$need_ui" -eq 1 ]; then
    echo "Compiling web/ui_bend.mjs..."
    BEND_NO_TELEMETRY=1 bend src/ui_client.bend -o "$UI_MJS"
  fi
fi

need_server=0
if [ ! -x "$SCRIPT_DIR/party-server" ]; then
  need_server=1
elif [ -n "$(find "$SCRIPT_DIR/src" -name '*.bend' -newer "$SCRIPT_DIR/party-server" -print -quit 2>/dev/null || true)" ]; then
  need_server=1
fi

if [ "$need_server" -eq 1 ]; then
  echo "Compiling party-server..."
  BEND_NO_TELEMETRY=1 bend src/main.bend -o "$SCRIPT_DIR/party-server"
fi

if [ -f "$SCRIPT_DIR/PROOF.bend" ]; then
  echo "Checking formal proofs (bend PROOF.bend)..."
  if BEND_NO_TELEMETRY=1 bend PROOF.bend; then
    echo "Formal proofs verified!"
  else
    echo "Warning: bend PROOF.bend reported an issue (continuing setup)." >&2
  fi
fi

mkdir -p "$HOME/.local/bin"
LAUNCHER="$HOME/.local/bin/party-pack-bend"
{
  printf '#!/usr/bin/env bash\n'
  printf 'exec %q "$@"\n' "$SCRIPT_DIR/run.sh"
} > "$LAUNCHER"
chmod +x "$LAUNCHER"

APPS_DIR="$HOME/.local/share/applications"
if mkdir -p "$APPS_DIR" 2>/dev/null; then
  DESKTOP_EXEC_PATH="${SCRIPT_DIR//\\/\\\\}"
  DESKTOP_EXEC_PATH="${DESKTOP_EXEC_PATH//\"/\\\"}"
  DESKTOP_EXEC_PATH="${DESKTOP_EXEC_PATH//\$/\\\$}"
  DESKTOP_EXEC_PATH="${DESKTOP_EXEC_PATH//\`/\\\`}"
  cat > "$APPS_DIR/party-pack-bend.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Party Pack Bend
Comment=Self-hosted bilingual party game pack (TV + phones)
Exec="${DESKTOP_EXEC_PATH}/run.sh" --open
Terminal=true
Categories=Game;
EOF
fi

echo ""
echo "============================================================"
echo "  Party Pack Bend install complete!"
echo "============================================================"
echo "  CLI launcher:    $LAUNCHER"
echo "  Desktop entry:   $APPS_DIR/party-pack-bend.desktop"
echo ""
echo "  Next steps on Ubuntu:"
echo "    ./run.sh                                          # LAN server (port 8080)"
echo "    ./run.sh --open                                   # Start & open TV browser"
echo "    ./run.sh --public-url https://pablo-party.nimblr.me  # Link TV QR to HTTPS tunnel"
echo "    sudo ufw allow 8080/tcp                           # Allow phones on home Wi-Fi"
echo ""
echo "  Open /tv on your TV and / on each phone."
echo "============================================================"
