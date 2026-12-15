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

# msa-search 와 msa-frontend 는 GHCR 에 없다. 태그를 SHA 로 바꾸면 파드가 이미지를 받지 못한다.
python3 - "${TAG}" <<'PY'
import pathlib, sys
tag = sys.argv[1]
path = pathlib.Path("kustomization.yaml")
lines = path.read_text().splitlines(keepends=True)
out = []
hold_search = False
for line in lines:
    stripped = line.strip()
    if stripped.startswith("- name:"):
        hold_search = stripped.endswith("msa-search") or stripped.endswith("msa-frontend")
    if stripped.startswith("newTag:") and not hold_search:
        indent = line[: len(line) - len(line.lstrip(" "))]
        newline = "\n" if line.endswith("\n") else ""
        out.append(f"{indent}newTag: {tag}{newline}")
    else:
        out.append(line)
path.write_text("".join(out))
PY
kubectl apply -k .

failed=0
while read -r deploy; do
  [[ -z "${deploy}" ]] && continue
  if kubectl -n "${NS}" rollout status "${deploy}" --timeout=600s; then
    continue
  fi
  strategy="$(kubectl -n "${NS}" get "${deploy}" -o jsonpath='{.spec.strategy.type}')"
  if [[ "${strategy}" == "Recreate" ]]; then
    echo "롤아웃 실패: ${deploy}. 데이터 파드는 자동으로 되돌리지 않습니다." >&2
    failed=1
    continue
  fi
  echo "롤아웃 실패. 이전 리비전으로 되돌립니다: ${deploy}" >&2
  kubectl -n "${NS}" rollout undo "${deploy}"
  kubectl -n "${NS}" rollout status "${deploy}" --timeout=600s || true
  failed=1
done < <(kubectl -n "${NS}" get deploy -o name)
exit "${failed}"
