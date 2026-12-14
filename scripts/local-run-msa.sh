#!/usr/bin/env bash
# 로컬에 넣은 MSA 이미지로 클러스터 앱을 기동한다. (GHCR pull 없음)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
NS=msa-blog
TAG="${IMAGE_TAG:-local}"
PREFIX="${IMAGE_PREFIX:-ghcr.io/minkyeom/onpremise}"
LAN_IP="${LAN_IP:-$(hostname -I | awk '{print $1}')}"

DEPLOYS=(api-gateway auth-service user-service post-service mail-service fastapi-ai search-service frontend)

# 매니페스트 이미지 태그를 local 로 맞춘다
cd "${ROOT}/WebServer/MSABlog/k8s"
cp kustomization.yaml kustomization.yaml.bak.local
trap 'cp kustomization.yaml.bak.local kustomization.yaml; rm -f kustomization.yaml.bak.local' EXIT
sed -i "s/^    newTag:.*/    newTag: ${TAG}/" kustomization.yaml
kubectl apply -k .

# 로컬 이미지 강제 사용
for d in "${DEPLOYS[@]}"; do
  kubectl -n "${NS}" patch deploy "${d}" --type='json' -p='[
    {"op":"add","path":"/spec/template/spec/containers/0/imagePullPolicy","value":"Never"}
  ]' 2>/dev/null || \
  kubectl -n "${NS}" patch deploy "${d}" --type='json' -p='[
    {"op":"replace","path":"/spec/template/spec/containers/0/imagePullPolicy","value":"Never"}
  ]'
done

kubectl -n "${NS}" scale deploy/api-gateway deploy/auth-service deploy/user-service \
  deploy/post-service deploy/mail-service deploy/fastapi-ai deploy/search-service deploy/frontend \
  --replicas=1

# 같은 공유기용 NodePort (프론트 3000, 게이트웨이 8085 호스트 포트)
kubectl -n "${NS}" patch svc frontend --type='json' -p='[
  {"op":"replace","path":"/spec/type","value":"NodePort"},
  {"op":"add","path":"/spec/ports/0/nodePort","value":30080}
]' 2>/dev/null || true

# frontend may already be NodePort - set explicit ports via apply snippet
kubectl -n "${NS}" apply -f - <<EOF
apiVersion: v1
kind: Service
metadata:
  name: frontend
  namespace: ${NS}
spec:
  type: NodePort
  selector:
    app: frontend
  ports:
    - port: 3000
      targetPort: 3000
      nodePort: 30080
---
apiVersion: v1
kind: Service
metadata:
  name: api-gateway
  namespace: ${NS}
spec:
  type: NodePort
  selector:
    app: api-gateway
  ports:
    - port: 8085
      targetPort: 8085
      nodePort: 30085
EOF

echo "롤아웃 대기..."
failed=0
for d in "${DEPLOYS[@]}"; do
  if kubectl -n "${NS}" rollout status "deploy/${d}" --timeout=300s; then
    continue
  fi
  echo "롤아웃 실패. 이전 리비전으로 되돌립니다: ${d}" >&2
  kubectl -n "${NS}" rollout undo "deploy/${d}"
  kubectl -n "${NS}" rollout status "deploy/${d}" --timeout=300s || true
  failed=1
done
if [[ "${failed}" -ne 0 ]]; then
  exit 1
fi

kubectl -n "${NS}" get pods,svc
echo
echo "같은 WiFi 브라우저:"
echo "  프론트  http://${LAN_IP}:30080"
echo "  API     http://${LAN_IP}:30085"
echo
echo "빌드 시 NEXT_PUBLIC_* 를 http://${LAN_IP}:30080 / :30085 로 맞췄다면 위 주소로 연다."
echo "도메인으로 빌드했다면 Host 헤더/공유기 hosts 가 필요하다."
