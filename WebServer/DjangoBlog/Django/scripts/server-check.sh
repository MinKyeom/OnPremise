#!/bin/bash
# 서버에서 DB/미디어/헬스/메모리/디스크를 한 번에 확인
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOY_PATH="${1:-${DEPLOY_PATH:-/home/ubuntu/Django_Blog/Django_Blog_Back}}"
cd "$DEPLOY_PATH"

echo "=== Diagnosis (memory vs disk) ==="
bash "$SCRIPT_DIR/diagnose-crash.sh" || true

echo ""
echo "=== Files ==="
ls -lh mkblog-db.sqlite3 2>/dev/null || echo "DB missing"
du -sh mkblog-media 2>/dev/null || echo "mkblog-media missing"

echo ""
echo "=== Docker ==="
docker compose -f docker-compose.server.yml ps

echo ""
echo "=== Health ==="
curl -fsS http://127.0.0.1/health/ | python3 -m json.tool 2>/dev/null \
  || curl -fsS http://127.0.0.1:8000/health/ | python3 -m json.tool 2>/dev/null \
  || echo "health endpoint failed"

echo ""
echo "=== Recent app logs ==="
docker compose -f docker-compose.server.yml logs --tail=30 web 2>/dev/null || true

echo ""
echo "=== Watchdog recent actions ==="
tail -n 20 /var/log/miky-blog/watchdog.log 2>/dev/null || tail -n 20 /tmp/miky-blog/watchdog.log 2>/dev/null || echo "no watchdog log yet"
