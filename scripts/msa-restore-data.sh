#!/usr/bin/env bash
# migrate-data 의 pg_dump / 미디어를 msa-blog 네임스페이스에 복원한다.
# 사용 전: kubectl apply -k WebServer/MSABlog/k8s/platform 와 Secret/msa-env
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MIGRATE="${ROOT}/WebServer/MSABlog/migrate-data"
NS=msa-blog

need() {
  [[ -f "$1" ]] || { echo "없음: $1" >&2; exit 1; }
}

need "${MIGRATE}/mk_auth.dump"
need "${MIGRATE}/mk_user.dump"
need "${MIGRATE}/mk_post.dump"
need "${MIGRATE}/mk_search.dump"

for pair in "db-auth:mk_auth" "db-user:mk_user" "db-post:mk_post" "db-search:mk_search"; do
  app="${pair%%:*}"
  db="${pair##*:}"
  kubectl -n "${NS}" rollout status "deployment/${app}" --timeout=180s
  pod="$(kubectl -n "${NS}" get pod -l "app=${app}" -o jsonpath='{.items[0].metadata.name}')"
  echo "restore ${db} -> ${pod}"
  kubectl -n "${NS}" cp "${MIGRATE}/${db}.dump" "${pod}:/tmp/${db}.dump"
  kubectl -n "${NS}" exec "${pod}" -- \
    pg_restore -U postgres -d "${db}" --clean --if-exists --no-owner "/tmp/${db}.dump" || true
done

echo "DB 복원 완료. 앱/PVC 적용 후 미디어를 넣으려면 GUIDE.md 4.3 을 따른다."
