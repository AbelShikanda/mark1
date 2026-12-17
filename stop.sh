#!/usr/bin/env bash
# Marketing Bot stopper for Linux: kill the backend and anything serving the app port.
set -e
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_PORT="$(grep -E '^[[:space:]]*API_PORT[[:space:]]*=' "$ROOT/backend/.env" 2>/dev/null | tail -1 | cut -d= -f2 | tr -d '\r ' || true)"
APP_PORT="${APP_PORT:-8299}"

PIDS=$(pgrep -f "venv/bin/python main.py" || true)
if [ -n "$PIDS" ]; then
  echo "Stopping Marketing Bot: $PIDS"
  kill $PIDS 2>/dev/null || true
  sleep 1
  kill -9 $PIDS 2>/dev/null || true
else
  echo "No Marketing Bot backend process found."
fi

if command -v fuser >/dev/null; then
  fuser -k "$APP_PORT/tcp" 2>/dev/null || true
else
  PID_ON_PORT=$( (command -v ss >/dev/null && ss -lptn "sport = :$APP_PORT" 2>/dev/null) | grep -oP '(?<=pid=)\d+' | head -1 || true)
  [ -n "$PID_ON_PORT" ] && kill -9 "$PID_ON_PORT" 2>/dev/null || true
fi
echo "Stopped."
