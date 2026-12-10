#!/usr/bin/env bash
# Start everything for the pitch on the local network:
#   passport API (FastAPI, port 8000, only reachable from this computer; Next forwards /api/* to it)
#   web app over HTTPS on port 3000 (phones need HTTPS for the camera)
# Usage: scripts/start_demo.sh        then open https://<this-computer-ip>:3000/m on the phone
set -euo pipefail
cd "$(dirname "$0")/.."

# Keys and model come from .env.local (git ignores it). Haiku with low effort keeps it quick and cheap.
if [ -f .env.local ]; then set -a; source .env.local; set +a; fi
export AI_MODEL="${AI_MODEL:-claude-haiku-5-5}"
export POC_MODEL="${POC_MODEL:-$AI_MODEL}"
export POC_EFFORT="${POC_EFFORT:-low}"

if [ ! -x .venv/bin/uvicorn ]; then
  python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt
fi
[ -d node_modules ] || npm install

IP="$(ipconfig getifaddr en0 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}')"
echo "Phone: https://${IP}:3000/m   (accept the certificate warning once)"
echo "Laptop: https://localhost:3000/m"

.venv/bin/uvicorn api.main:app --host 127.0.0.1 --port 8000 &
API_PID=$!
trap 'kill $API_PID 2>/dev/null' EXIT
# Fill the demo battery with simulated BMS readings once the API is up (live data on the passport).
( for _ in $(seq 1 30); do curl -sf http://127.0.0.1:8000/catalogue >/dev/null && break; sleep 0.5; done
  .venv/bin/python scripts/simulate_bms.py --count 30 >/dev/null 2>&1 || true ) &

# Self-signed certificate for this computer's IP (no password, no system CA install).
# Phones show a warning once; accept it and the camera works.
mkdir -p certificates
if [ ! -f certificates/dev.pem ] || ! openssl x509 -in certificates/dev.pem -noout -text | grep -q "IP Address:${IP}"; then
  openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=battery-passport-dev" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1,IP:${IP}" \
    -keyout certificates/dev-key.pem -out certificates/dev.pem 2>/dev/null
fi

npx next dev -H 0.0.0.0 --experimental-https --experimental-https-key certificates/dev-key.pem --experimental-https-cert certificates/dev.pem
