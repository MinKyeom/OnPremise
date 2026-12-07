# 클러스터 플랫폼

단일 Mini PC용 업스트림 구성이다. 설치 순서는 [../docs/GUIDE.md](../docs/GUIDE.md)를 따른다.

| 파일 | 역할 |
| --- | --- |
| `bootstrap-node.sh` | 스왑, sysctl, containerd, kubeadm 패키지. `kubeadm init` 은 하지 않는다. |
| `kubeadm-config.yaml` | Pod CIDR `10.244.0.0/16`. LAN IP를 수정한 뒤 init 에 넘긴다. |
| `install-platform.sh` | Calico, local-path, ingress-nginx ClusterIP, metrics-server, control-plane taint 제거. |
| `cloudflared/` | HTTP 터널 커넥터. SSH 터널과 토큰을 분리한다. |

버전은 2026-12-03 기준으로 고정했다. Kubernetes 1.37.1, Calico v3.33.1, ingress-nginx controller-v1.15.1, local-path-provisioner v0.0.32, metrics-server v0.8.0.

`cluster/` 를 `main` 에 푸시하면 `.github/workflows/cluster.yml` 이 이 디렉터리의 플랫폼 스크립트를 Mini PC 에서 다시 적용한다. 노드 부트스트랩과 `kubeadm init` 은 그 워크플로 밖에 있다.
