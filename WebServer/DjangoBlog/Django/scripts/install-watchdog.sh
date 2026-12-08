#!/bin/bash
# watchdog를 systemd timer로 설치 (2분마다)
# 사용: sudo bash scripts/install-watchdog.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DEPLOY_PATH="${DEPLOY_PATH:-$PROJECT_DIR}"
LOG_DIR="${LOG_DIR:-/var/log/miky-blog}"

mkdir -p "$LOG_DIR"
chmod +x "$SCRIPT_DIR/watchdog.sh" "$SCRIPT_DIR/diagnose-crash.sh" "$SCRIPT_DIR/server-check.sh"

# 진단/워치독 스크립트를 고정 경로에 링크 (DEPLOY_PATH 변경에도 안정)
INSTALL_BIN="/usr/local/bin"
cp "$SCRIPT_DIR/watchdog.sh" "$INSTALL_BIN/miky-blog-watchdog"
cp "$SCRIPT_DIR/diagnose-crash.sh" "$INSTALL_BIN/miky-blog-diagnose"
chmod +x "$INSTALL_BIN/miky-blog-watchdog" "$INSTALL_BIN/miky-blog-diagnose"

cat > /etc/systemd/system/miky-blog-watchdog.service <<EOF
[Unit]
Description=Miky Blog memory/disk watchdog and auto-restart
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
Environment=DEPLOY_PATH=$DEPLOY_PATH
Environment=LOG_DIR=$LOG_DIR
Environment=COMPOSE_FILE=docker-compose.server.yml
Environment=MEM_THRESHOLD_PCT=88
Environment=DISK_THRESHOLD_PCT=85
Environment=MEM_AVAILABLE_MIN_MB=40
Environment=HEALTH_FAIL_RESTART=1
ExecStart=$INSTALL_BIN/miky-blog-watchdog
Nice=10
IOSchedulingClass=best-effort
IOSchedulingPriority=7
EOF

cat > /etc/systemd/system/miky-blog-watchdog.timer <<EOF
[Unit]
Description=Run Miky Blog watchdog every 2 minutes

[Timer]
OnBootSec=2min
OnUnitActiveSec=2min
AccuracySec=30s
Unit=miky-blog-watchdog.service

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable --now miky-blog-watchdog.timer
systemctl start miky-blog-watchdog.service || true

echo "Installed."
echo "  timer status : systemctl status miky-blog-watchdog.timer"
echo "  run now      : systemctl start miky-blog-watchdog.service"
echo "  diagnose     : miky-blog-diagnose"
echo "  logs         : tail -f $LOG_DIR/watchdog.log"
systemctl list-timers | grep miky-blog || true
