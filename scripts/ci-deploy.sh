#!/usr/bin/env bash
# self-hosted runner 에서 kubectl apply -k 를 실행한다.
# 사용: scripts/ci-deploy.sh <namespace> <secret-name> <kustomize-dir> <image-tag>
set -euo pipefail

NS="${1:?namespace}"
SECRET="${2:?app secret name}"
DIR="${3:?kustomize dir}"
TAG="${4:?image tag}"

if ! kubectl cluster-info >/dev/null 2>&1; then
  echo "이 러너의 kubectl 이 클러스터에 붙지 않습니다. KUBECONFIG 를 확인하세요." >&2
  exit 1
fi

if ! kubectl get namespace "${NS}" >/dev/null 2>&1; then
  kubectl create namespace "${NS}"
fi

if ! kubectl -n "${NS}" get secret ghcr >/dev/null 2>&1; then
  if [[ -z "${GHCR_PULL_TOKEN:-}" ]]; then
    echo "네임스페이스 ${NS} 에 ghcr pull secret 이 없고 GHCR_PULL_TOKEN 도 비어 있습니다." >&2
    exit 1
  fi
  kubectl -n "${NS}" create secret docker-registry ghcr \
    --docker-server=ghcr.io \
    --docker-username="$(echo "${GHCR_USER:?GHCR_USER 가 필요합니다}" | tr '[:upper:]' '[:lower:]')" \
    --docker-password="${GHCR_PULL_TOKEN}" \
    --dry-run=client -o yaml | kubectl apply -f -
fi

if ! kubectl -n "${NS}" get secret "${SECRET}" >/dev/null 2>&1; then
  echo "네임스페이스 ${NS} 에 Secret/${SECRET} 이 없습니다. 값은 클러스터에만 두고 git 에 넣지 않습니다." >&2
  exit 1
fi

cd "${DIR}"
backup="$(mktemp)"
cp kustomization.yaml "${backup}"
restore() {
  cp "${backup}" kustomization.yaml
  rm -f "${backup}"
}
trap restore EXIT

sed -i "s/^    newTag:.*/    newTag: ${TAG}/" kustomization.yaml
kubectl apply -k .

while read -r deploy; do
  [[ -z "${deploy}" ]] && continue
  kubectl -n "${NS}" rollout status "${deploy}" --timeout=600s
done < <(kubectl -n "${NS}" get deploy -o name)
