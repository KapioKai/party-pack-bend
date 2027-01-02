#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

if [ -d "$HOME/.bend/bin" ]; then
  PATH="$HOME/.bend/bin:$PATH"
fi
if [ -d "$HOME/.local/bin" ]; then
  PATH="$HOME/.local/bin:$PATH"
fi
export PATH

UI_MJS="$ROOT_DIR/web/ui_bend.mjs"
if [ -f "$ROOT_DIR/src/ui_client.bend" ]; then
  need_ui=0
  if [ ! -f "$UI_MJS" ]; then
    need_ui=1
  else
    for dep in "$ROOT_DIR/src"/ui_*.bend "$ROOT_DIR/src/custom_packs.bend" "$ROOT_DIR/src/json.bend" "$ROOT_DIR/src/types.bend" "$ROOT_DIR/src/util.bend"; do
      if [ -f "$dep" ] && [ "$dep" -nt "$UI_MJS" ]; then
        need_ui=1
        break
      fi
    done
  fi
  if [ "$need_ui" -eq 1 ]; then
    if ! command -v bend >/dev/null 2>&1; then
      echo "Error: 'bend' not found and '$UI_MJS' needs building." >&2
      exit 1
    fi
    echo "Building web/ui_bend.mjs..."
    BEND_NO_TELEMETRY=1 bend src/ui_client.bend -o "$UI_MJS"
  fi
fi

BIN="$ROOT_DIR/party-server"
need_build=0
if [ ! -x "$BIN" ]; then
  need_build=1
elif [ -n "$(find "$ROOT_DIR/src" -name '*.bend' -newer "$BIN" -print -quit 2>/dev/null || true)" ]; then
  need_build=1
fi

if [ "$need_build" -eq 1 ]; then
  if ! command -v bend >/dev/null 2>&1; then
    echo "Error: 'bend' not found and '$BIN' needs building." >&2
    exit 1
  fi
  echo "Building party-server..."
  BEND_NO_TELEMETRY=1 bend src/main.bend -o "$BIN"
fi

DIST_DIR="$ROOT_DIR/dist"
mkdir -p "$DIST_DIR"

TARBALL="$DIST_DIR/party-pack-bend-linux-x64.tar.gz"
INSTALLER="$DIST_DIR/party-pack-bend-linux-x64-installer.sh"

STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "$STAGE_DIR"' EXIT

PKG_DIR="$STAGE_DIR/party-pack-bend"
mkdir -p "$PKG_DIR"

cp -a "$BIN" "$PKG_DIR/party-server"
cp -a "$ROOT_DIR/src" "$PKG_DIR/src"
cp -a "$ROOT_DIR/web" "$PKG_DIR/web"
mkdir -p "$PKG_DIR/custom_packs/media" "$PKG_DIR/data"
touch "$PKG_DIR/custom_packs/media/.gitkeep"
if [ -f "$ROOT_DIR/custom_packs/packs.json" ]; then
  cp -a "$ROOT_DIR/custom_packs/packs.json" "$PKG_DIR/custom_packs/packs.json"
else
  printf '[]\n' > "$PKG_DIR/custom_packs/packs.json"
fi
if [ -d "$ROOT_DIR/tests" ]; then
  tar -cf - --exclude='tests/__pycache__' --exclude='*.pyc' -C "$ROOT_DIR" tests | tar -xf - -C "$PKG_DIR"
fi
if [ -f "$ROOT_DIR/LAWS.bend" ]; then
  cp -a "$ROOT_DIR/LAWS.bend" "$PKG_DIR/LAWS.bend"
fi
if [ -f "$ROOT_DIR/PROOF.bend" ]; then
  cp -a "$ROOT_DIR/PROOF.bend" "$PKG_DIR/PROOF.bend"
fi
if [ -d "$ROOT_DIR/mobile-tauri" ]; then
  tar -cf - \
    --exclude='mobile-tauri/node_modules' \
    --exclude='mobile-tauri/build-out' \
    --exclude='mobile-tauri/src-tauri/target' \
    --exclude='mobile-tauri/src-tauri/gen' \
    -C "$ROOT_DIR" mobile-tauri | tar -xf - -C "$PKG_DIR"
fi
cp -a "$ROOT_DIR/run.sh" "$PKG_DIR/run.sh"
cp -a "$ROOT_DIR/install-linux.sh" "$PKG_DIR/install-linux.sh"
cp -a "$ROOT_DIR/install-ubuntu.sh" "$PKG_DIR/install-ubuntu.sh"
cp -a "$ROOT_DIR/README.md" "$PKG_DIR/README.md"
if [ -f "$ROOT_DIR/releases/party-pack-bend.apk" ]; then
  mkdir -p "$PKG_DIR/releases"
  cp -a "$ROOT_DIR/releases/party-pack-bend.apk" "$PKG_DIR/releases/party-pack-bend.apk"
fi

chmod +x "$PKG_DIR/party-server" "$PKG_DIR/run.sh" "$PKG_DIR/install-linux.sh" "$PKG_DIR/install-ubuntu.sh"

echo "Creating $TARBALL..."
tar -czf "$TARBALL" -C "$STAGE_DIR" party-pack-bend

echo "Creating $INSTALLER..."
cat > "$INSTALLER" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail

AUTO_RUN=0
TARGET_PARENT="$(pwd)"

while [ $# -gt 0 ]; do
  case "$1" in
    --run)
      AUTO_RUN=1
      shift
      ;;
    --dir)
      if [ $# -lt 2 ]; then
        echo "Error: --dir requires a path argument." >&2
        exit 1
      fi
      TARGET_PARENT="$2"
      shift 2
      ;;
    -h|--help)
      echo "Usage: $0 [--run] [--dir <parent-dir>]"
      echo "Extracts Party Pack Bend into <parent-dir>/party-pack-bend/."
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

mkdir -p "$TARGET_PARENT"
ARCHIVE_LINE="$(awk '/^__ARCHIVE_BELOW__$/{print NR + 1; exit 0;}' "$0")"
if [ -z "$ARCHIVE_LINE" ]; then
  echo "Error: installer archive payload marker not found." >&2
  exit 1
fi

echo "Extracting Party Pack Bend into ${TARGET_PARENT}/party-pack-bend ..."
tail -n +"$ARCHIVE_LINE" "$0" | tar -xzf - -C "$TARGET_PARENT"

DEST="${TARGET_PARENT}/party-pack-bend"
mkdir -p "$DEST/custom_packs/media" "$DEST/data"
chmod +x "$DEST/party-server" "$DEST/run.sh" "$DEST/install-linux.sh" "$DEST/install-ubuntu.sh"

if command -v ldd >/dev/null 2>&1; then
  if ldd "$DEST/party-server" 2>&1 | grep -q "not found"; then
    echo "Warning: some shared libraries required by party-server were not found:" >&2
    ldd "$DEST/party-server" | grep "not found" >&2 || true
    echo "You can rebuild locally via: cd \"$DEST\" && ./install-ubuntu.sh" >&2
  fi
fi

echo "Party Pack Bend is ready at: $DEST"
echo "Start the server with: cd \"$DEST\" && ./run.sh"

if [ "$AUTO_RUN" -eq 1 ]; then
  exec "$DEST/run.sh"
fi

exit 0
__ARCHIVE_BELOW__
EOF

cat "$TARBALL" >> "$INSTALLER"
chmod +x "$INSTALLER"

echo "Built:"
echo "  $TARBALL"
echo "  $INSTALLER"
