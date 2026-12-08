#!/bin/bash
# AWS Lightsail 512MB 초기 설정 스크립트 (Ubuntu 20.04 Focal 포함)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOY_PATH="${DEPLOY_PATH:-$SCRIPT_DIR/..}"
DEPLOY_PATH="$(cd "$DEPLOY_PATH" && pwd)"

echo "=== 1. Swap 메모리 추가 (512MB RAM OOM 방지) ==="
if [ ! -f /swapfile ]; then
  sudo fallocate -l 1G /swapfile || sudo dd if=/dev/zero of=/swapfile bs=1M count=1024
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
  echo "Swap enabled: 1GB"
else
  sudo swapon /swapfile 2>/dev/null || true
  echo "Swap already exists"
fi
free -h

echo "=== 2. Docker 설치 (Ubuntu Focal 호환: docker-model-plugin 제외) ==="
if ! command -v docker >/dev/null 2>&1; then
  sudo apt-get update -qq
  sudo apt-get install -y -qq ca-certificates curl gnupg lsb-release

  sudo install -m 0755 -d /etc/apt/keyrings
  if [ ! -f /etc/apt/keyrings/docker.asc ]; then
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo tee /etc/apt/keyrings/docker.asc >/dev/null
    sudo chmod a+r /etc/apt/keyrings/docker.asc
  fi

  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null

  sudo apt-get update -qq

  # Focal 등 EOL에서는 docker-model-plugin 이 없어 get.docker.com 이 실패함
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
    docker-ce \
    docker-ce-cli \
    containerd.io \
    docker-compose-plugin \
    docker-buildx-plugin \
    docker-ce-rootless-extras || \
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
    docker-ce \
    docker-ce-cli \
    containerd.io \
    docker-compose-plugin

  sudo systemctl enable --now docker
  sudo usermod -aG docker "${SUDO_USER:-$USER}"
  echo "Docker installed. Re-login (or newgrp docker) required for group changes."
else
  echo "Docker already installed: $(docker --version)"
fi

echo "=== 3. Docker 로그 로테이션 (디스크 용량 방지) ==="
sudo mkdir -p /etc/docker
if [ ! -f /etc/docker/daemon.json ]; then
  sudo tee /etc/docker/daemon.json >/dev/null <<'EOF'
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
EOF
  sudo systemctl restart docker || true
  echo "Docker log rotation configured (10MB x 3)"
else
  echo "daemon.json already exists - check log-opts manually"
fi

echo "=== 4. Docker Compose plugin 확인 ==="
sudo docker compose version

echo "=== 5. 방화벽 ==="
sudo ufw allow 22 || true
sudo ufw allow 80 || true
sudo ufw allow 443 || true

echo "=== 6. Watchdog 설치 (메모리/디스크 감시 + 자동 재시작) ==="
chmod +x "$SCRIPT_DIR"/*.sh
export DEPLOY_PATH
sudo DEPLOY_PATH="$DEPLOY_PATH" bash "$SCRIPT_DIR/install-watchdog.sh"

echo "=== 7. 현재 원인 진단 ==="
sudo DEPLOY_PATH="$DEPLOY_PATH" bash "$SCRIPT_DIR/diagnose-crash.sh" || true

cat <<EOF

=== 완료 ===
다음 단계:
  cd $DEPLOY_PATH
  cp -n .env.server.example .env.server
  nano .env.server
  sudo docker compose -f docker-compose.server.yml up -d --build

또는:
  bash scripts/deploy-lightsail.sh

진단:   miky-blog-diagnose
감시:   systemctl status miky-blog-watchdog.timer
로그:   tail -f /var/log/miky-blog/watchdog.log

EOF
