#!/bin/bash
# 메모리/디스크 임계치 감시 → 정리 → Docker 서비스 자동 재시작
# cron/systemd timer로 2~5분마다 실행 권장
#
# 환경변수(선택):
#   DEPLOY_PATH, LOG_DIR
#   MEM_THRESHOLD_PCT (기본 88)
#   DISK_THRESHOLD_PCT (기본 85)
#   MEM_AVAILABLE_MIN_MB (기본 40)
#   HEALTH_FAIL_RESTART (기본 1)

set -uo pipefail

DEPLOY_PATH="${DEPLOY_PATH:-/home/ubuntu/Django_Blog/Django_Blog_Back}"
LOG_DIR="${LOG_DIR:-/var/log/miky-blog}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.server.yml}"
MEM_THRESHOLD_PCT="${MEM_THRESHOLD_PCT:-88}"
DISK_THRESHOLD_PCT="${DISK_THRESHOLD_PCT:-85}"
MEM_AVAILABLE_MIN_MB="${MEM_AVAILABLE_MIN_MB:-40}"
HEALTH_FAIL_RESTART="${HEALTH_FAIL_RESTART:-1}"
LOCK_FILE="/tmp/miky-blog-watchdog.lock"

mkdir -p "$LOG_DIR" 2>/dev/null || {
  LOG_DIR="/tmp/miky-blog"
  mkdir -p "$LOG_DIR"
}
LOG_FILE="$LOG_DIR/watchdog.log"

log() {
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" | tee -a "$LOG_FILE"
}

# 동시 실행 방지
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  log "SKIP: another watchdog is running"
  exit 0
fi

MEM_TOTAL_KB=$(awk '/MemTotal/ {print $2}' /proc/meminfo)
MEM_AVAIL_KB=$(awk '/MemAvailable/ {print $2}' /proc/meminfo)
MEM_USED_PCT=$(( (MEM_TOTAL_KB - MEM_AVAIL_KB) * 100 / MEM_TOTAL_KB ))
MEM_AVAIL_MB=$(( MEM_AVAIL_KB / 1024 ))

DISK_USED_PCT=$(df -P / | awk 'NR==2 {gsub(/%/,"",$5); print $5}')

HEALTH_OK=0
if curl -fsS --max-time 5 http://127.0.0.1/health/ >/dev/null 2>&1 \
  || curl -fsS --max-time 5 http://127.0.0.1:8000/health/ >/dev/null 2>&1; then
  HEALTH_OK=1
fi

NEED_CLEAN_MEM=0
NEED_CLEAN_DISK=0
NEED_RESTART=0
REASON=""

if [ "$MEM_USED_PCT" -ge "$MEM_THRESHOLD_PCT" ] || [ "$MEM_AVAIL_MB" -le "$MEM_AVAILABLE_MIN_MB" ]; then
  NEED_CLEAN_MEM=1
  NEED_RESTART=1
  REASON="${REASON}memory "
fi

if [ "$DISK_USED_PCT" -ge "$DISK_THRESHOLD_PCT" ]; then
  NEED_CLEAN_DISK=1
  NEED_RESTART=1
  REASON="${REASON}disk "
fi

if [ "$HEALTH_OK" -eq 0 ] && [ "$HEALTH_FAIL_RESTART" = "1" ]; then
  NEED_RESTART=1
  REASON="${REASON}health_fail "
fi

log "CHECK mem=${MEM_USED_PCT}% avail=${MEM_AVAIL_MB}MB disk=${DISK_USED_PCT}% health=${HEALTH_OK}"

if [ "$NEED_CLEAN_MEM" -eq 0 ] && [ "$NEED_CLEAN_DISK" -eq 0 ] && [ "$NEED_RESTART" -eq 0 ]; then
  log "OK: thresholds healthy"
  exit 0
fi

log "ACTION start reason=[${REASON}]"

cleanup_memory() {
  log "CLEAN memory: drop caches + docker prune (dangling)"
  # page cache만 비움 (프로세스 메모리 강제 종료 아님)
  sync
  if [ -w /proc/sys/vm/drop_caches ]; then
    echo 1 > /proc/sys/vm/drop_caches 2>/dev/null || true
  else
    sudo sh -c 'echo 1 > /proc/sys/vm/drop_caches' 2>/dev/null || true
  fi
  docker container prune -f >/dev/null 2>&1 || true
  docker image prune -f >/dev/null 2>&1 || true
}

cleanup_disk() {
  log "CLEAN disk: docker/system/journal logs"
  docker system prune -af --volumes=false >/dev/null 2>&1 || true
  docker builder prune -af >/dev/null 2>&1 || true

  # journal 로그 축소 (최근 100MB 유지)
  if command -v journalctl >/dev/null 2>&1; then
    sudo journalctl --vacuum-size=100M >/dev/null 2>&1 || true
  fi

  # apt 캐시
  sudo apt-get clean >/dev/null 2>&1 || true

  # 오래된 docker 로그 (호스트 json-file)
  sudo find /var/lib/docker/containers -name '*-json.log' -size +50M -delete 2>/dev/null || true

  # 프로젝트 임시/pycache
  if [ -d "$DEPLOY_PATH" ]; then
    find "$DEPLOY_PATH" -type d -name '__pycache__' -prune -exec rm -rf {} + 2>/dev/null || true
    find "$DEPLOY_PATH" -name '*.pyc' -delete 2>/dev/null || true
  fi
}

restart_stack() {
  if [ ! -d "$DEPLOY_PATH" ]; then
    log "ERROR: DEPLOY_PATH missing: $DEPLOY_PATH"
    return 1
  fi
  cd "$DEPLOY_PATH"
  if [ ! -f "$COMPOSE_FILE" ]; then
    log "ERROR: compose file missing: $COMPOSE_FILE"
    return 1
  fi

  log "RESTART: docker compose -f $COMPOSE_FILE"
  # 이미지만 있으면 up, 없으면 build 없이 재기동 시도
  docker compose -f "$COMPOSE_FILE" up -d --no-build --remove-orphans 2>>"$LOG_FILE" \
    || docker compose -f "$COMPOSE_FILE" up -d --remove-orphans 2>>"$LOG_FILE" \
    || true

  # unhealthy면 force recreate
  sleep 5
  if ! curl -fsS --max-time 8 http://127.0.0.1/health/ >/dev/null 2>&1 \
    && ! curl -fsS --max-time 8 http://127.0.0.1:8000/health/ >/dev/null 2>&1; then
    log "RESTART: force recreate"
    docker compose -f "$COMPOSE_FILE" up -d --force-recreate --no-build --remove-orphans 2>>"$LOG_FILE" || true
  fi
}

if [ "$NEED_CLEAN_DISK" -eq 1 ]; then
  cleanup_disk
fi

if [ "$NEED_CLEAN_MEM" -eq 1 ]; then
  cleanup_memory
fi

if [ "$NEED_RESTART" -eq 1 ]; then
  restart_stack
fi

# 결과 재측정
MEM_AVAIL_KB=$(awk '/MemAvailable/ {print $2}' /proc/meminfo)
MEM_AVAIL_MB=$(( MEM_AVAIL_KB / 1024 ))
MEM_USED_PCT=$(( (MEM_TOTAL_KB - MEM_AVAIL_KB) * 100 / MEM_TOTAL_KB ))
DISK_USED_PCT=$(df -P / | awk 'NR==2 {gsub(/%/,"",$5); print $5}')
HEALTH_OK=0
if curl -fsS --max-time 8 http://127.0.0.1/health/ >/dev/null 2>&1 \
  || curl -fsS --max-time 8 http://127.0.0.1:8000/health/ >/dev/null 2>&1; then
  HEALTH_OK=1
fi

log "DONE mem=${MEM_USED_PCT}% avail=${MEM_AVAIL_MB}MB disk=${DISK_USED_PCT}% health=${HEALTH_OK} reason=[${REASON}]"
echo "$(date '+%Y-%m-%d %H:%M:%S') reason=${REASON} mem=${MEM_USED_PCT} disk=${DISK_USED_PCT} health=${HEALTH_OK}" >> "$LOG_DIR/actions.log"
