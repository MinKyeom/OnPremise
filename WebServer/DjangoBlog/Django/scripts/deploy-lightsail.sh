#!/bin/bash
# Lightsail에서 프로젝트 디렉터리에서 바로 실행
# 사용: bash scripts/deploy-lightsail.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOY_PATH="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$DEPLOY_PATH"

echo "=== Deploy path: $DEPLOY_PATH ==="
echo "=== Domain: https://mikysdailylife.com/  IP: 3.37.248.157 ==="

# 1) env
if [ ! -f .env.server ]; then
  cp .env.server.example .env.server
  # SECRET_KEY 자동 생성
  NEW_KEY=$(python3 - <<'PY'
import secrets
print(secrets.token_urlsafe(50))
PY
)
  sed -i "s|change-me-production-secret-key|${NEW_KEY}|" .env.server
  echo "Created .env.server (SECRET_KEY auto-generated)"
else
  echo ".env.server already exists"
fi

# 2) DB / media 확인
if [ ! -f mkblog-db.sqlite3 ]; then
  echo "WARNING: mkblog-db.sqlite3 없음. 로컬에서 scp로 업로드하세요."
fi
mkdir -p mkblog-media

# 3) Docker 기동 (서버에서 직접 빌드)
echo "=== docker compose up --build ==="
docker compose -f docker-compose.server.yml up -d --build

# 4) watchdog
if [ -f scripts/install-watchdog.sh ]; then
  sudo DEPLOY_PATH="$DEPLOY_PATH" bash scripts/install-watchdog.sh || true
fi

# 5) 확인
sleep 5
echo "=== status ==="
docker compose -f docker-compose.server.yml ps
echo ""
echo "=== health ==="
curl -fsS http://127.0.0.1/health/ || curl -fsS http://127.0.0.1:8000/health/ || true
echo ""
echo "=== done ==="
echo "HTTP : http://3.37.248.157/"
echo "HTTPS: https://mikysdailylife.com/"
echo "Health: http://3.37.248.157/health/"
