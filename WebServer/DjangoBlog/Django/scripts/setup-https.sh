#!/bin/bash
# 호스트 nginx(HTTPS) → Docker 127.0.0.1:8080 연결
# 사용: sudo bash scripts/setup-https.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOY_PATH="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$DEPLOY_PATH"

DOMAIN="mikysdailylife.com"
CERT_DIR="/etc/letsencrypt/live/${DOMAIN}"

echo "=== 1) Docker 스택 확인 (8080) ==="
docker compose -f docker-compose.server.yml up -d
sleep 3
curl -fsS http://127.0.0.1:8080/health/ || {
  echo "ERROR: Docker 8080 health 실패. 먼저 compose 를 고치세요."
  docker compose -f docker-compose.server.yml ps
  exit 1
}
echo ""

echo "=== 2) 인증서 확인 ==="
if [ ! -f "${CERT_DIR}/fullchain.pem" ]; then
  echo "인증서 없음: ${CERT_DIR}"
  echo "아래 중 하나로 발급하세요:"
  echo "  sudo certbot certonly --standalone -d ${DOMAIN} -d www.${DOMAIN}"
  echo "  (standalone 시 잠깐 80 포트 비워야 함)"
  echo ""
  echo "임시로 HTTP만 외부 공개하려면 docker-compose.server.yml ports 를 '80:80' 으로 바꾸세요."
  exit 1
fi
ls -l "${CERT_DIR}/fullchain.pem" "${CERT_DIR}/privkey.pem"

echo "=== 3) 호스트 nginx 설정 ==="
apt-get install -y -qq nginx >/dev/null 2>&1 || true
cp "$DEPLOY_PATH/docker/nginx/host-ssl.conf" /etc/nginx/sites-available/miky-blog
ln -sf /etc/nginx/sites-available/miky-blog /etc/nginx/sites-enabled/miky-blog
rm -f /etc/nginx/sites-enabled/default
rm -f /etc/nginx/sites-enabled/Blog
rm -f /etc/nginx/sites-enabled/Blgo

nginx -t
systemctl enable nginx
systemctl restart nginx

echo "=== 4) 확인 ==="
ss -lntp | grep -E ':80|:443' || true
curl -fsS http://127.0.0.1:8080/health/ || true
curl -sk https://127.0.0.1/health/ -H "Host: ${DOMAIN}" || true
echo ""
echo "브라우저: https://${DOMAIN}/"
echo "Health  : https://${DOMAIN}/health/"
