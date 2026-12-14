#!/usr/bin/env bash
# Mini PC 클러스터(Kaniko)로 MSA 이미지를 빌드해 containerd 에 넣는다.
# 호스트 Docker / GHCR / sudo 불필요.
#   bash scripts/local-build-msa.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="${ROOT}/WebServer/MSABlog"
OUT_HOST="${ROOT}/.local-images"
NS=msa-build
TAG="${IMAGE_TAG:-local}"
PREFIX="${IMAGE_PREFIX:-ghcr.io/minkyeom/onpremise}"
LAN_IP="${LAN_IP:-$(hostname -I | awk '{print $1}')}"
KANIKO_IMAGE="${KANIKO_IMAGE:-gcr.io/kaniko-project/executor:v1.23.2}"

: "${NEXT_PUBLIC_SITE_URL:=http://${LAN_IP}:30080}"
: "${NEXT_PUBLIC_API_URL:=http://${LAN_IP}:30085}"
: "${NEXT_PUBLIC_AUTH_API_URL:=${NEXT_PUBLIC_API_URL}}"
: "${NEXT_PUBLIC_USER_API_URL:=${NEXT_PUBLIC_API_URL}}"
: "${NEXT_PUBLIC_POST_API_URL:=${NEXT_PUBLIC_API_URL}}"
: "${NEXT_PUBLIC_CHATBOT_API_URL:=${NEXT_PUBLIC_API_URL}/chat}"
: "${NEXT_PUBLIC_MONITOR_URL:=}"

if [[ ! -f "${APP}/backend/gateway-service/Dockerfile" ]]; then
  echo "MSA 소스 없음: ${APP}/backend/gateway-service/Dockerfile" >&2
  exit 2
fi

mkdir -p "${OUT_HOST}"
chmod 777 "${OUT_HOST}" || true
kubectl get ns "${NS}" >/dev/null 2>&1 || kubectl create ns "${NS}"

echo "PREFIX=${PREFIX} TAG=${TAG}"
echo "front=${NEXT_PUBLIC_SITE_URL}"
echo "api=${NEXT_PUBLIC_API_URL}"

CTX_HOST="${OUT_HOST}/context"
rm -rf "${CTX_HOST}"
mkdir -p "${CTX_HOST}"
rsync -a --exclude node_modules --exclude target --exclude .next --exclude .git \
  "${APP}/backend" "${APP}/frontend" "${CTX_HOST}/"
chmod -R a+rX "${CTX_HOST}"

build_one() {
  local name="$1"
  local rel="$2"
  shift 2
  local dest="${PREFIX}/msa-${name}:${TAG}"
  local tarname="msa-${name}-${TAG}.tar"
  local job="kaniko-${name}"
  local import_pod="import-${name}"

  echo "=== build ${dest} ==="
  kubectl -n "${NS}" delete job "${job}" --ignore-not-found --wait=true >/dev/null 2>&1 || true
  kubectl -n "${NS}" delete pod "${import_pod}" --ignore-not-found --wait=true >/dev/null 2>&1 || true
  rm -f "${OUT_HOST}/${tarname}"

  local args=(
    "--context=dir:///workspace/${rel}"
    "--dockerfile=/workspace/${rel}/Dockerfile"
    "--destination=${dest}"
    "--tar-path=/out/${tarname}"
    "--no-push"
  )
  args+=("$@")

  ARGS_JSON="$(printf '%s\n' "${args[@]}" | python3 -c 'import sys,json; print(json.dumps([l.rstrip("\n") for l in sys.stdin]))')"

  python3 - <<PY | kubectl apply -f -
import json
args = json.loads('''${ARGS_JSON}''')
print(json.dumps({
  "apiVersion": "batch/v1",
  "kind": "Job",
  "metadata": {"name": "${job}", "namespace": "${NS}"},
  "spec": {
    "backoffLimit": 1,
    "ttlSecondsAfterFinished": 1800,
    "template": {
      "spec": {
        "restartPolicy": "Never",
        "containers": [{
          "name": "kaniko",
          "image": "${KANIKO_IMAGE}",
          "args": args,
          "volumeMounts": [
            {"name": "workspace", "mountPath": "/workspace"},
            {"name": "out", "mountPath": "/out"}
          ],
          "resources": {
            "requests": {"cpu": "250m", "memory": "1Gi"},
            "limits": {"memory": "5Gi"}
          }
        }],
        "volumes": [
          {"name": "workspace", "hostPath": {"path": "${CTX_HOST}", "type": "Directory"}},
          {"name": "out", "hostPath": {"path": "${OUT_HOST}", "type": "Directory"}}
        ]
      }
    }
  }
}))
PY

  if ! kubectl -n "${NS}" wait --for=condition=complete "job/${job}" --timeout=2400s; then
    echo "빌드 실패: ${job}" >&2
    kubectl -n "${NS}" logs "job/${job}" --tail=100 >&2 || true
    exit 1
  fi
  test -f "${OUT_HOST}/${tarname}" || { echo "tar 없음: ${OUT_HOST}/${tarname}" >&2; exit 1; }

  echo "=== import ${tarname} ==="
  cat <<EOF | kubectl apply -f -
apiVersion: v1
kind: Pod
metadata:
  name: ${import_pod}
  namespace: ${NS}
spec:
  hostPID: true
  restartPolicy: Never
  containers:
    - name: import
      image: busybox:1.36
      securityContext:
        privileged: true
      command:
        - nsenter
        - --target=1
        - --mount
        - --uts
        - --ipc
        - --net
        - --pid
        - --
        - bash
        - -lc
        - |
          set -euo pipefail
          ctr -n k8s.io images import "${OUT_HOST}/${tarname}"
          src=\$(ctr -n k8s.io images ls -q | grep -F "${PREFIX}/msa-${name}:${TAG}" | head -1 || true)
          if [ -n "\${src}" ]; then
            ctr -n k8s.io images tag "\${src}" "${PREFIX}/msa-${name}:latest" || true
          fi
          ctr -n k8s.io images ls | grep -F "msa-${name}" || true
EOF

  for _ in $(seq 1 90); do
    phase=$(kubectl -n "${NS}" get pod "${import_pod}" -o jsonpath='{.status.phase}' 2>/dev/null || echo Missing)
    case "${phase}" in
      Succeeded) break ;;
      Failed)
        kubectl -n "${NS}" logs "${import_pod}" >&2 || true
        exit 1
        ;;
    esac
    sleep 2
  done
  kubectl -n "${NS}" logs "${import_pod}" || true
  kubectl -n "${NS}" delete pod "${import_pod}" --wait=false >/dev/null 2>&1 || true
}

# 인자 없이 실행하면 전부 빌드한다. 예: bash scripts/local-build-msa.sh ai search frontend
TARGETS=("$@")
should_build() {
  local name="$1"
  if [[ ${#TARGETS[@]} -eq 0 ]]; then
    return 0
  fi
  local t
  for t in "${TARGETS[@]}"; do
    if [[ "${t}" == "${name}" ]]; then
      return 0
    fi
  done
  return 1
}

if should_build gateway; then
  build_one gateway backend/gateway-service
fi
if should_build auth; then
  build_one auth backend/auth-service
fi
if should_build user; then
  build_one user backend/user-service
fi
if should_build post; then
  build_one post backend/post-service
fi
if should_build mail; then
  build_one mail backend/smtp-service
fi
if should_build ai; then
  build_one ai backend/fastapi-ai
fi
if should_build search; then
  build_one search backend/search-service
fi
if should_build frontend; then
  build_one frontend frontend/nextjs-app \
    --build-arg=NEXT_PUBLIC_SITE_URL="${NEXT_PUBLIC_SITE_URL}" \
    --build-arg=NEXT_PUBLIC_MONITOR_URL="${NEXT_PUBLIC_MONITOR_URL}" \
    --build-arg=NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL}" \
    --build-arg=NEXT_PUBLIC_AUTH_API_URL="${NEXT_PUBLIC_AUTH_API_URL}" \
    --build-arg=NEXT_PUBLIC_USER_API_URL="${NEXT_PUBLIC_USER_API_URL}" \
    --build-arg=NEXT_PUBLIC_POST_API_URL="${NEXT_PUBLIC_POST_API_URL}" \
    --build-arg=NEXT_PUBLIC_CHATBOT_API_URL="${NEXT_PUBLIC_CHATBOT_API_URL}"
fi

echo
echo "완료. 기동: bash scripts/local-run-msa.sh"
