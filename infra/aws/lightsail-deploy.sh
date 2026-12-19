#!/usr/bin/env bash
set -euo pipefail

# Fog Mode 2.0 — Lightsail / EC2 Express Backend Deploy Script
# Usage: bash infra/aws/lightsail-deploy.sh

APP_DIR="/opt/fogmode"
SERVER_DIR="$APP_DIR/server"

echo "[Deploy] Installing server production dependencies..."
cd "$SERVER_DIR"
npm ci --omit=dev

if [ ! -f "$SERVER_DIR/.env" ]; then
  echo "[Deploy] WARNING: $SERVER_DIR/.env not found. Copy server/.env.example and fill MONGODB_URI + AWS_* values."
  exit 1
fi

echo "[Deploy] Reloading Express backend with PM2..."
if pm2 describe fogmode-server >/dev/null 2>&1; then
  pm2 reload "$APP_DIR/infra/aws/ecosystem.config.cjs" --update-env
else
  pm2 start "$APP_DIR/infra/aws/ecosystem.config.cjs"
fi
pm2 save

echo "[Deploy] Checking local health endpoint..."
sleep 2
curl -fsS http://localhost:5000/api/health
echo ""
echo "[Deploy] Done."
