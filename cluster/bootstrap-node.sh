#!/usr/bin/env bash
# Mini PC(Ubuntu)에서 1회 실행. 클러스터는 만들지 않는다.
# 사용: bash cluster/bootstrap-node.sh
# 이미 켜 둔 Cloudflare SSH 접속이 끊기지 않는지, 실행 전에 두 번째 세션으로 확인해 둔다.
set -euo pipefail

if [[ "${EUID}" -eq 0 ]]; then
  echo "root 가 아니라 sudo 가 되는 일반 사용자로 실행하세요." >&2
  exit 1
fi

K8S_MINOR="${K8S_MINOR:-v1.37}"

echo "==> OS 확인"
. /etc/os-release
echo "PRETTY_NAME=${PRETTY_NAME}"
echo "메모리:"
free -h
echo "디스크:"
df -h /
echo "CPU:"
nproc
echo "기본 경로 (pod CIDR 10.244.0.0/16, service CIDR 10.96.0.0/12 와 겹치면 init 전에 바꿔야 함):"
ip -4 route

echo "==> 스왑 끄기"
sudo swapoff -a
sudo sed -i.bak '/[[:space:]]swap[[:space:]]/s/^/#/' /etc/fstab
if findmnt -t swap >/dev/null; then
  echo "스왑이 아직 마운트되어 있습니다." >&2
  exit 1
fi

echo "==> 커널 모듈과 sysctl"
sudo tee /etc/modules-load.d/k8s.conf >/dev/null <<'EOF'
overlay
br_netfilter
EOF
sudo modprobe overlay
sudo modprobe br_netfilter

sudo tee /etc/sysctl.d/99-kubernetes.conf >/dev/null <<'EOF'
net.bridge.bridge-nf-call-iptables  = 1
net.bridge.bridge-nf-call-ip6tables = 1
net.ipv4.ip_forward                 = 1
EOF
sudo sysctl --system >/dev/null

echo "==> containerd"
sudo apt-get update
sudo apt-get install -y apt-transport-https ca-certificates curl gpg containerd socat conntrack ebtables ethtool
sudo mkdir -p /etc/containerd
if [[ ! -f /etc/containerd/config.toml ]]; then
  containerd config default | sudo tee /etc/containerd/config.toml >/dev/null
fi
sudo sed -i 's/SystemdCgroup = false/SystemdCgroup = true/' /etc/containerd/config.toml
sudo systemctl enable --now containerd
sudo systemctl restart containerd

echo "==> kubeadm ${K8S_MINOR}"
sudo mkdir -p -m 755 /etc/apt/keyrings
curl -fsSL "https://pkgs.k8s.io/core:/stable:/${K8S_MINOR}/deb/Release.key" \
  | sudo gpg --dearmor -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg
sudo chmod 644 /etc/apt/keyrings/kubernetes-apt-keyring.gpg
echo "deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/${K8S_MINOR}/deb/ /" \
  | sudo tee /etc/apt/sources.list.d/kubernetes.list >/dev/null
sudo apt-get update
sudo apt-get install -y kubelet kubeadm kubectl
sudo apt-mark hold kubelet kubeadm kubectl
sudo systemctl enable kubelet

echo
echo "패키지 설치까지 끝났습니다. kubeadm init 은 docs/GUIDE.md 2단계입니다."
kubeadm version -o short
kubectl version --client
echo "Verification: systemctl is-active containerd  => active"
systemctl is-active containerd
echo "Verification: swapon --show 는 출력이 없어야 합니다."
swapon --show || true
