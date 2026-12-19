#!/bin/sh
# Serve the game locally. Usage: ./serve.sh [port]
cd "$(dirname "$0")"
PORT="${1:-8123}"
echo "Octane GP running at http://localhost:$PORT"
exec python3 -m http.server --bind 127.0.0.1 "$PORT"
