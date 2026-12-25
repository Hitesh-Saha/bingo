#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MODE="${1:-app}"

usage() {
  cat <<EOF
Usage: ./start.sh [mode]

Modes:
  app      Start backend server + Expo dev server (default)
  web      Start backend server + Expo Web (great for 2-tab testing)
  ios      Start backend server + iOS Simulator
  android  Start backend server + Android Emulator
  server   Start backend server only
  -h, --help  Show this help message
EOF
}

if [[ "$MODE" == "-h" || "$MODE" == "--help" ]]; then
  usage
  exit 0
fi

case "$MODE" in
  app|web|ios|android|server) ;;
  *)
    echo "Unknown mode: $MODE"
    echo
    usage
    exit 1
    ;;
esac

# Ensure dependencies are installed in each standalone package
if [[ ! -d "$ROOT_DIR/contracts/node_modules" ]]; then
  echo "[setup] Installing contracts dependencies..."
  npm install --prefix "$ROOT_DIR/contracts"
fi

if [[ ! -d "$ROOT_DIR/contracts/dist" ]]; then
  echo "[setup] Building @bingo/contracts..."
  npm run build --prefix "$ROOT_DIR/contracts"
fi

if [[ ! -d "$ROOT_DIR/server/node_modules" ]]; then
  echo "[setup] Installing server dependencies..."
  npm install --prefix "$ROOT_DIR/server"
fi

if [[ "$MODE" != "server" && ! -d "$ROOT_DIR/app/node_modules" ]]; then
  echo "[setup] Installing app dependencies..."
  npm install --prefix "$ROOT_DIR/app"
fi

if [[ "$MODE" == "server" ]]; then
  echo "[start] Starting BINGO server..."
  exec npm run dev --prefix "$ROOT_DIR/server"
fi

# Start backend server in background and clean it up on exit / Ctrl+C
SERVER_PID=""
cleanup() {
  if [[ -n "$SERVER_PID" ]] && kill -0 "$SERVER_PID" 2>/dev/null; then
    echo ""
    echo "[stop] Shutting down BINGO server (PID $SERVER_PID)..."
    kill "$SERVER_PID" 2>/dev/null || true
    pkill -P "$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

echo "[start] Starting BINGO backend server..."
(cd "$ROOT_DIR/server" && exec ./node_modules/.bin/tsx watch src/index.ts) &
SERVER_PID=$!

# Give the server a moment to bind before launching Expo
sleep 1

echo "[start] Starting Expo app (mode: $MODE)..."
case "$MODE" in
  app)     npm run start --prefix "$ROOT_DIR/app" ;;
  web)     npm run web --prefix "$ROOT_DIR/app" ;;
  ios)     npm run ios --prefix "$ROOT_DIR/app" ;;
  android) npm run android --prefix "$ROOT_DIR/app" ;;
esac
