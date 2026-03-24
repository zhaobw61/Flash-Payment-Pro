#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/flash-payment/Flash-Payment}"
BRANCH="${BRANCH:-main}"
PUBLIC_WEB_BASE_URL="${PUBLIC_WEB_BASE_URL:-http://43.160.196.242:8080}"

echo "[deploy] APP_DIR=$APP_DIR BRANCH=$BRANCH"
cd "$APP_DIR"

echo "[deploy] git pull"
git fetch --all --prune
git checkout "$BRANCH"
git pull --ff-only

echo "[deploy] ensure PUBLIC_WEB_BASE_URL in services/api/.env"
if [[ -f services/api/.env ]]; then
  if grep -q '^PUBLIC_WEB_BASE_URL=' services/api/.env; then
    sed -i "s#^PUBLIC_WEB_BASE_URL=.*#PUBLIC_WEB_BASE_URL=${PUBLIC_WEB_BASE_URL}#g" services/api/.env
  else
    echo "PUBLIC_WEB_BASE_URL=${PUBLIC_WEB_BASE_URL}" >> services/api/.env
  fi
fi

echo "[deploy] install api/web deps"
(cd services/api && npm install --workspaces=false --no-audit --no-fund)
(cd apps/web && npm install --workspaces=false --no-audit --no-fund)

echo "[deploy] install admin/merchant deps"
corepack pnpm -C apps/admin install --frozen-lockfile
corepack pnpm -C apps/merchant install --frozen-lockfile

echo "[deploy] build web/admin/merchant"
(cd apps/web && npm run build)
corepack pnpm -C apps/admin run build
corepack pnpm -C apps/merchant run build

echo "[deploy] restart services"
if pm2 status | grep -q 'flash-api'; then
  pm2 restart flash-api flash-scanner --update-env
else
  pm2 start ecosystem.config.cjs --env production
fi
pm2 save

echo "[deploy] reload nginx"
nginx -t
systemctl reload nginx

echo "[deploy] health checks"
curl -fsS --max-time 10 "http://127.0.0.1:3000/health" >/dev/null
curl -fsS --max-time 10 "http://127.0.0.1:8080/" >/dev/null
curl -fsS --max-time 10 "http://127.0.0.1:8081/" >/dev/null
curl -fsS --max-time 10 "http://127.0.0.1:8082/" >/dev/null

echo "[deploy] done"

