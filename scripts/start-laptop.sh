#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

echo "Starting Meetiour from this laptop ($HOSTNAME)..."
if [ ! -d ".next" ]; then
  echo "No production build found — building Meetiour first..."
  npm run build
fi

echo ""
echo "Tip: To let friends outside your Wi-Fi join for \$0, run in a second terminal:"
echo "  cloudflared tunnel --url http://localhost:${PORT:-3000}"
echo ""

NODE_ENV=production node server/laptop-server.mjs
