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
build search "${APP}/backend/search-service"
build frontend "${APP}/frontend/nextjs-app" \
  --build-arg "NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL}" \
  --build-arg "NEXT_PUBLIC_MONITOR_URL=${NEXT_PUBLIC_MONITOR_URL}" \
  --build-arg "NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}" \
  --build-arg "NEXT_PUBLIC_AUTH_API_URL=${NEXT_PUBLIC_AUTH_API_URL}" \
  --build-arg "NEXT_PUBLIC_USER_API_URL=${NEXT_PUBLIC_USER_API_URL}" \
  --build-arg "NEXT_PUBLIC_POST_API_URL=${NEXT_PUBLIC_POST_API_URL}" \
  --build-arg "NEXT_PUBLIC_CHATBOT_API_URL=${NEXT_PUBLIC_CHATBOT_API_URL}"
