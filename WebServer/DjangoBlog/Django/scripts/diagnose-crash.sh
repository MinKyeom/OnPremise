#!/bin/bash
# 서버 중단 원인 진단: 메모리(OOM) vs 디스크 용량
# 사용: bash scripts/diagnose-crash.sh

set -uo pipefail

LOG_DIR="${LOG_DIR:-/var/log/miky-blog}"
DEPLOY_PATH="${DEPLOY_PATH:-/home/ubuntu/Django_Blog/Django_Blog_Back}"
mkdir -p "$LOG_DIR" 2>/dev/null || LOG_DIR="/tmp/miky-blog"
mkdir -p "$LOG_DIR"

echo "=========================================="
echo " Miky Blog Crash Diagnosis"
echo " $(date '+%Y-%m-%d %H:%M:%S')"
echo "=========================================="

# --- Memory ---
echo ""
echo "=== [1] Memory ==="
free -h
MEM_TOTAL_KB=$(awk '/MemTotal/ {print $2}' /proc/meminfo)
MEM_AVAIL_KB=$(awk '/MemAvailable/ {print $2}' /proc/meminfo)
MEM_USED_PCT=$(( (MEM_TOTAL_KB - MEM_AVAIL_KB) * 100 / MEM_TOTAL_KB ))
SWAP_TOTAL_KB=$(awk '/SwapTotal/ {print $2}' /proc/meminfo)
SWAP_FREE_KB=$(awk '/SwapFree/ {print $2}' /proc/meminfo)
echo "Mem used: ${MEM_USED_PCT}%"
echo "MemAvailable: $((MEM_AVAIL_KB / 1024))MB / $((MEM_TOTAL_KB / 1024))MB"
if [ "$SWAP_TOTAL_KB" -gt 0 ]; then
  SWAP_USED_PCT=$(( (SWAP_TOTAL_KB - SWAP_FREE_KB) * 100 / SWAP_TOTAL_KB ))
  echo "Swap used: ${SWAP_USED_PCT}% ($(( (SWAP_TOTAL_KB - SWAP_FREE_KB) / 1024 ))MB / $(( SWAP_TOTAL_KB / 1024 ))MB)"
else
  echo "Swap: NOT configured (위험: OOM 시 프로세스 즉시 종료)"
  SWAP_USED_PCT=0
fi

# --- Disk ---
echo ""
echo "=== [2] Disk ==="
df -h /
DISK_USED_PCT=$(df -P / | awk 'NR==2 {gsub(/%/,"",$5); print $5}')
DISK_AVAIL=$(df -h / | awk 'NR==2 {print $4}')
echo "Root disk used: ${DISK_USED_PCT}% (available: ${DISK_AVAIL})"
if [ -d "$DEPLOY_PATH" ]; then
  echo "Project size:"
  du -sh "$DEPLOY_PATH" 2>/dev/null || true
  du -sh "$DEPLOY_PATH/mkblog-db.sqlite3" 2>/dev/null || true
  du -sh "$DEPLOY_PATH/mkblog-media" 2>/dev/null || true
fi
echo "Docker disk usage:"
docker system df 2>/dev/null || echo "docker not available"

# --- OOM history ---
echo ""
echo "=== [3] OOM Killer history (memory) ==="
OOM_HITS=0
if command -v journalctl >/dev/null 2>&1; then
  OOM_LINES=$(journalctl -k --since "7 days ago" 2>/dev/null | grep -iE 'Out of memory|Killed process|oom-kill' || true)
else
  OOM_LINES=$(dmesg -T 2>/dev/null | grep -iE 'Out of memory|Killed process|oom-kill' | tail -50 || true)
fi
if [ -n "$OOM_LINES" ]; then
  OOM_HITS=$(echo "$OOM_LINES" | wc -l)
  echo "Found ${OOM_HITS} OOM-related log line(s):"
  echo "$OOM_LINES" | tail -20
else
  echo "No OOM killer logs in recent kernel journal."
fi

# --- Disk full history ---
echo ""
echo "=== [4] Disk-full history ==="
DISK_HITS=0
DISK_LINES=$(journalctl --since "7 days ago" 2>/dev/null | grep -iE 'No space left|ENOSPC|disk full' || true)
if [ -z "$DISK_LINES" ]; then
  DISK_LINES=$(dmesg -T 2>/dev/null | grep -iE 'No space left|ENOSPC' | tail -20 || true)
fi
if [ -n "$DISK_LINES" ]; then
  DISK_HITS=$(echo "$DISK_LINES" | wc -l)
  echo "Found ${DISK_HITS} disk-full related line(s):"
  echo "$DISK_LINES" | tail -20
else
  echo "No disk-full logs found recently."
fi

# --- Docker / health ---
echo ""
echo "=== [5] Docker / App health ==="
if [ -d "$DEPLOY_PATH" ]; then
  cd "$DEPLOY_PATH"
  docker compose -f docker-compose.server.yml ps 2>/dev/null || true
fi
HEALTH_OK=0
if curl -fsS --max-time 5 http://127.0.0.1/health/ >/dev/null 2>&1; then
  HEALTH_OK=1
  echo "Health: OK (via nginx :80)"
  curl -fsS http://127.0.0.1/health/ || true
elif curl -fsS --max-time 5 http://127.0.0.1:8000/health/ >/dev/null 2>&1; then
  HEALTH_OK=1
  echo "Health: OK (via web :8000)"
else
  echo "Health: FAILED (app not responding)"
fi

# --- Verdict ---
echo ""
echo "=========================================="
echo " VERDICT"
echo "=========================================="

CAUSE="unknown"
if [ "$OOM_HITS" -gt 0 ] || [ "$MEM_USED_PCT" -ge 90 ] || { [ "$SWAP_TOTAL_KB" -gt 0 ] && [ "$SWAP_USED_PCT" -ge 90 ]; }; then
  CAUSE="memory"
fi
if [ "$DISK_HITS" -gt 0 ] || [ "$DISK_USED_PCT" -ge 90 ]; then
  if [ "$CAUSE" = "memory" ]; then
    CAUSE="memory+disk"
  else
    CAUSE="disk"
  fi
fi

case "$CAUSE" in
  memory)
    echo "결론: 메모리(OOM) 가능성이 높습니다."
    echo "  - 512MB Lightsail에서 Docker+Gunicorn 동시 실행 시 OOM Killer가 프로세스를 죽입니다."
    echo "  - 해결: Swap 1GB, Gunicorn workers=1, watchdog 자동 정리/재시작"
    ;;
  disk)
    echo "결론: 디스크 용량 부족 가능성이 높습니다."
    echo "  - Docker 이미지/로그/저널이 root 파티션을 채우면 SQLite/컨테이너가 중단됩니다."
    echo "  - 해결: docker system prune, journal vacuum, watchdog 자동 정리"
    ;;
  memory+disk)
    echo "결론: 메모리와 디스크 둘 다 위험합니다."
    ;;
  *)
    if [ "$HEALTH_OK" -eq 0 ]; then
      echo "결론: OOM/디스크 로그는 약하지만 앱이 응답하지 않습니다."
      echo "  - Gunicorn hang, SQLite lock, nginx/upstream 오류를 확인하세요."
    else
      echo "결론: 현재는 정상으로 보입니다. (과거 중단은 일시적 스파이크일 수 있음)"
    fi
    ;;
esac

echo ""
echo "현재 스냅샷: mem=${MEM_USED_PCT}% disk=${DISK_USED_PCT}% oom_logs=${OOM_HITS} disk_logs=${DISK_HITS} health=${HEALTH_OK}"
echo "$CAUSE" > "$LOG_DIR/last-cause.txt"
echo "Diagnosis saved hint: $LOG_DIR/last-cause.txt"
