#!/usr/bin/env bash
# Marketing Bot launcher for Linux (Kali/Debian/Ubuntu). Builds the frontend,
# starts the single server and opens the browser. API_PORT in backend/.env
# overrides the default port (8299), matching backend/config.py.
set -e
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG="$ROOT/run.log"

APP_PORT="$(grep -E '^[[:space:]]*API_PORT[[:space:]]*=' "$ROOT/backend/.env" 2>/dev/null | tail -1 | cut -d= -f2 | tr -d '\r ' || true)"
APP_PORT="${APP_PORT:-8299}"
APP_URL="http://127.0.0.1:$APP_PORT"

echo "Marketing Bot starting on $APP_URL (logs: $LOG)"

cd "$ROOT/frontend"
if ! npm run build >> "$LOG" 2>&1; then
  echo "Frontend build failed - see $LOG" >&2
  exit 1
fi
cd "$ROOT/backend"

command -v ./venv/bin/python >/dev/null || { echo "backend/venv missing - create it with: python3 -m venv venv && ./venv/bin/pip install -r requirements.txt" >&2; exit 1; }
command -v pgrep >/dev/null || echo "warning: pgrep not found (install procps)"

nohup ./venv/bin/python main.py >> "$ROOT/backend.log" 2>&1 &
SERVER_PID=$!

for i in $(seq 1 120); do
  if curl -sf "$APP_URL/health" >/dev/null 2>&1; then
    echo "Server is up (pid $SERVER_PID); opening browser..."
    command -v xdg-open >/dev/null && xdg-open "$APP_URL" >/dev/null 2>&1 || true
    exit 0
  fi
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then
    echo "Server process exited - see $ROOT/backend.log" >&2
    exit 1
  fi
  sleep 1
done
echo "Server did not become healthy in 120s - see $ROOT/backend.log" >&2
exit 1
