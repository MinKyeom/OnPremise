#!/usr/bin/env bash
# WebServer/MSABlog 에 MSA-Standard-Template 루트가 들어온 뒤 실행한다.
# nginx 이미지는 클러스터 Ingress 가 대신하므로 빌드하지 않는다.
set -euo pipefail
export DOCKER_BUILDKIT=1

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="${ROOT}/WebServer/MSABlog"
PREFIX="${IMAGE_PREFIX:?IMAGE_PREFIX 가 필요합니다}"
TAG="${IMAGE_TAG:?IMAGE_TAG 가 필요합니다}"

if [[ ! -f "${APP}/backend/gateway-service/Dockerfile" ]]; then
  echo "MSA 소스가 없습니다. WebServer/MSABlog/backend/gateway-service/Dockerfile 이 있어야 합니다." >&2
  exit 2
fi

: "${NEXT_PUBLIC_SITE_URL:=https://minkowskim.com}"
: "${NEXT_PUBLIC_API_URL:=https://minkowskim.com}"
: "${NEXT_PUBLIC_AUTH_API_URL:=${NEXT_PUBLIC_API_URL}}"
: "${NEXT_PUBLIC_USER_API_URL:=${NEXT_PUBLIC_API_URL}}"
: "${NEXT_PUBLIC_POST_API_URL:=${NEXT_PUBLIC_API_URL}}"
: "${NEXT_PUBLIC_CHATBOT_API_URL:=${NEXT_PUBLIC_API_URL}/chat}"
: "${NEXT_PUBLIC_MONITOR_URL:=}"

# 직전 버전만 남긴다. 검색 이미지(약 900MB)를 뺀 뒤에도 옛 SHA 가 쌓이면
# 다음 푸시가 같은 denied 로 막힐 수 있다.
prune_ghcr() {
  local token="${GITHUB_TOKEN:-}"
  local owner
  owner="$(echo "${GITHUB_REPOSITORY_OWNER:-}" | tr '[:upper:]' '[:lower:]')"
  if [[ -z "${token}" || -z "${owner}" ]]; then
    return 0
  fi
  python3 - "${token}" "${owner}" <<'PY'
import json, sys, urllib.error, urllib.request
token, owner = sys.argv[1], sys.argv[2]
names = [
    "msa-gateway", "msa-auth", "msa-user", "msa-post",
    "msa-mail", "msa-ai", "msa-frontend", "msa-search",
]
keep = 2

def call(method, url):
    req = urllib.request.Request(
        url,
        method=method,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "onpremise-ci",
        },
    )
    try:
        with urllib.request.urlopen(req) as resp:
            raw = resp.read().decode()
            return resp.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as exc:
        return exc.code, None

for name in names:
    pkg = "onpremise%2F" + name
    base = f"https://api.github.com/users/{owner}/packages/container/{pkg}"
    status, versions = call("GET", base + "/versions?per_page=100")
    if status != 200 or not isinstance(versions, list):
        print(f"prune skip {name}: HTTP {status}")
        continue
    versions.sort(key=lambda item: item.get("created_at") or "", reverse=True)
    for version in versions[keep:]:
        vid = version.get("id")
        code, _ = call("DELETE", f"{base}/versions/{vid}")
        print(f"prune {name} {vid}: HTTP {code}")
PY
}

prune_ghcr

build() {
  local name="$1"
  local context="$2"
  shift 2
  local image="${PREFIX}/msa-${name}"
  docker build "$@" \
    -t "${image}:${TAG}" \
    -t "${image}:latest" \
    "${context}"
  docker push "${image}:${TAG}"
  docker push "${image}:latest"
}

build gateway "${APP}/backend/gateway-service"
build auth "${APP}/backend/auth-service"
build user "${APP}/backend/user-service"
build post "${APP}/backend/post-service"
build mail "${APP}/backend/smtp-service"
build ai "${APP}/backend/fastapi-ai"
# torch 와 multilingual-e5-small 이 들어 압축 약 900MB 다.
# GHCR private 용량을 넘기면 레이어 업로드 뒤 manifest 가
# "error from registry: denied" 로 거절된다. 노드의 containerd 에 직접 넣는다.
echo "msa-search 는 GHCR 에 푸시하지 않습니다."
build frontend "${APP}/frontend/nextjs-app" \
  --build-arg "NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL}" \
  --build-arg "NEXT_PUBLIC_MONITOR_URL=${NEXT_PUBLIC_MONITOR_URL}" \
  --build-arg "NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}" \
  --build-arg "NEXT_PUBLIC_AUTH_API_URL=${NEXT_PUBLIC_AUTH_API_URL}" \
  --build-arg "NEXT_PUBLIC_USER_API_URL=${NEXT_PUBLIC_USER_API_URL}" \
  --build-arg "NEXT_PUBLIC_POST_API_URL=${NEXT_PUBLIC_POST_API_URL}" \
  --build-arg "NEXT_PUBLIC_CHATBOT_API_URL=${NEXT_PUBLIC_CHATBOT_API_URL}"
