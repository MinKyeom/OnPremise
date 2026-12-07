#!/usr/bin/env bash
# WebServer/DjangoBlog 에 Django_Blog 루트가 들어온 뒤 실행한다.
# 기대 경로: WebServer/DjangoBlog/Django/docker/Dockerfile
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DOCKERFILE="${ROOT}/WebServer/DjangoBlog/Django/docker/Dockerfile"
PREFIX="${IMAGE_PREFIX:?IMAGE_PREFIX 가 필요합니다}"
TAG="${IMAGE_TAG:?IMAGE_TAG 가 필요합니다}"

if [[ ! -f "${DOCKERFILE}" ]]; then
  echo "Django 소스가 없습니다. WebServer/DjangoBlog/Django/docker/Dockerfile 이 있어야 합니다." >&2
  exit 2
fi

IMAGE="${PREFIX}/django-blog"
docker build \
  -f "${DOCKERFILE}" \
  -t "${IMAGE}:${TAG}" \
  -t "${IMAGE}:latest" \
  "${ROOT}/WebServer/DjangoBlog/Django"
docker push "${IMAGE}:${TAG}"
docker push "${IMAGE}:latest"
