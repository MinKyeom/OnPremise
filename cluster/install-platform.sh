#!/usr/bin/env bash
# kubeadm init 과 kubectl 설정이 끝난 Mini PC에서 실행한다.
# Calico, local-path, ingress-nginx(ClusterIP), metrics-server 만 설치한다.
# MetalLB, Longhorn, Rook, Prometheus 스택은 일부러 넣지 않는다.
set -euo pipefail

if ! kubectl cluster-info >/dev/null 2>&1; then
  echo "kubectl 이 클러스터에 붙지 않습니다. kubeadm init 과 kubeconfig 를 먼저 끝내세요." >&2
  exit 1
fi

CALICO_VERSION="${CALICO_VERSION:-v3.33.1}"
INGRESS_VERSION="${INGRESS_VERSION:-controller-v1.15.1}"
LOCAL_PATH_VERSION="${LOCAL_PATH_VERSION:-v0.0.32}"
METRICS_SERVER_VERSION="${METRICS_SERVER_VERSION:-v0.8.0}"

echo "==> Calico ${CALICO_VERSION}"
kubectl apply -f "https://raw.githubusercontent.com/projectcalico/calico/${CALICO_VERSION}/manifests/calico.yaml"

echo "==> 단일 노드 스케줄링"
# Ingress와 local-path는 control-plane taint를 허용하지 않는다. 노드가 하나면 설치 대기 전에 제거한다.
kubectl taint nodes --all node-role.kubernetes.io/control-plane:NoSchedule- || true

echo "==> local-path-provisioner ${LOCAL_PATH_VERSION}"
kubectl apply -f "https://raw.githubusercontent.com/rancher/local-path-provisioner/${LOCAL_PATH_VERSION}/deploy/local-path-storage.yaml"
kubectl patch storageclass local-path -p '{"metadata":{"annotations":{"storageclass.kubernetes.io/is-default-class":"true"}}}'

echo "==> ingress-nginx ${INGRESS_VERSION} (bare metal 매니페스트 후 ClusterIP 로 변경)"
kubectl apply -f "https://raw.githubusercontent.com/kubernetes/ingress-nginx/${INGRESS_VERSION}/deploy/static/provider/baremetal/deploy.yaml"
kubectl -n ingress-nginx rollout status deployment/ingress-nginx-controller --timeout=180s
# 외부 포트포워딩이 없다. cloudflared 가 클러스터 내부 DNS 로만 붙는다.
kubectl -n ingress-nginx patch svc ingress-nginx-controller -p '{"spec":{"type":"ClusterIP"}}'
kubectl -n ingress-nginx patch configmap ingress-nginx-controller --type merge -p \
  '{"data":{"use-forwarded-headers":"true","compute-full-forwarded-for":"true","proxy-body-size":"32m","proxy-read-timeout":"600","proxy-send-timeout":"600","allow-snippet-annotations":"false"}}'
kubectl -n ingress-nginx rollout restart deployment/ingress-nginx-controller
kubectl -n ingress-nginx rollout status deployment/ingress-nginx-controller --timeout=180s

echo "==> metrics-server ${METRICS_SERVER_VERSION}"
kubectl apply -f "https://github.com/kubernetes-sigs/metrics-server/releases/download/${METRICS_SERVER_VERSION}/components.yaml"
# kubeadm 이 만든 kubelet 인증서는 노드 IP SAN 이 없어 metrics-server 가 거부한다.
kubectl -n kube-system patch deployment metrics-server --type='json' \
  -p='[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]'

echo
echo "Verification:"
kubectl get nodes -o wide
kubectl get pods -A
kubectl get storageclass
kubectl -n ingress-nginx get svc ingress-nginx-controller
echo "노드가 Ready 이고 ingress Service TYPE 이 ClusterIP 이면 플랫폼 설치는 끝난 상태입니다."
echo "cloudflared 는 cluster/cloudflared/README.md 를 따른다. 토큰을 git 에 넣지 마세요."
