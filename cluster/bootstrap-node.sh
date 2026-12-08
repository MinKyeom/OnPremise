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
# Ubuntu 26의 findmnt -t swap 은 스왑이 꺼져 있어도 종료 코드 0을 반환한다.
# 재부팅 때 다시 켜지지 않도록 fstab 항목을 주석 처리하고 systemd 스왑 유닛을 끈다.
sudo sed -i.bak '/^[^#].*[[:space:]]swap[[:space:]]/s/^/#/' /etc/fstab
while read -r unit _; do
  [[ -z "${unit}" || "${unit}" == UNIT ]] && continue
  sudo systemctl disable --now "${unit}" >/dev/null 2>&1 || true
done < <(systemctl list-units --type=swap --all --no-legend --no-pager)
if [[ -n "$(swapon --show --noheadings)" ]]; then
  echo "스왑이 아직 켜져 있습니다." >&2
  swapon --show >&2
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
