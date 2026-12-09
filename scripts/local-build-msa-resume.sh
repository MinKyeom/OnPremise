#!/usr/bin/env bash
set -euo pipefail
ROOT=/home/kmk/OnPremise
OUT=$ROOT/.local-images
LOG=$OUT/build-resume.log
mkdir -p "$OUT"
exec >>"$LOG" 2>&1
echo "==== resume $(date -Is) ===="
# If full script still running, wait for it
if pgrep -f 'scripts/local-build-msa.sh' >/dev/null; then
  echo "main build still running; waiting..."
  while pgrep -f 'scripts/local-build-msa.sh' >/dev/null; do sleep 30; done
  echo "main build finished"
fi
need=()
for n in gateway auth user post mail ai search frontend; do
  if [[ ! -f "$OUT/msa-${n}-local.tar" ]]; then need+=("$n"); fi
done
if [[ ${#need[@]} -eq 0 ]]; then
  echo "all tars present"
  # ensure imported - run local-run if images exist
  exit 0
fi
echo "still need: ${need[*]}"
# Re-run full script; completed kaniko jobs/tars will be rebuilt only for missing
# Simpler: call build script but it rebuilds all - instead only build missing by sourcing functions
bash "$ROOT/scripts/local-build-msa.sh"
