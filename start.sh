#!/usr/bin/env bash
# Installs what is missing, builds the dashboard and starts it on http://localhost:8000
set -euo pipefail
cd "$(dirname "$0")"
PORT="${PORT:-8000}"

command -v npm >/dev/null || { echo "Node.js 22.22 or newer is needed: https://nodejs.org"; exit 1; }
command -v python3 >/dev/null || { echo "Python 3.11 or newer is needed: https://python.org"; exit 1; }

if [ ! -x backend/.venv/bin/python ]; then
  echo "Setting up Python..."
  python3 -m venv backend/.venv
fi
if ! cmp -s backend/requirements.txt backend/.venv/installed.txt; then
  backend/.venv/bin/python -m pip install -q -r backend/requirements.txt
  cp backend/requirements.txt backend/.venv/installed.txt
fi

if [ ! -d frontend/node_modules ] || [ frontend/package-lock.json -nt frontend/node_modules ]; then
  echo "Installing the dashboard..."
  npm --prefix frontend ci --no-audit --no-fund
fi
npm --prefix frontend run build --silent

echo
echo "Open http://localhost:$PORT   (Ctrl+C stops it)"
cd backend
exec .venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port "$PORT" --log-level warning
