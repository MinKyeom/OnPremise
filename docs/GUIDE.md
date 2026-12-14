# Mini PC 업스트림 쿠버네티스 이관 가이드

기준일: 2026-12-03. 대상은 Ubuntu Mini PC 1대이고, 방식은 관리형 클러스터나 배포판 쿠버네티스가 아니라 `kubeadm` + `containerd` + CNCF 업스트림 컴포넌트다. Kubespray 는 노드가 여러 대일 때 Ansible 재고 관리가 이득이다. 지금은 호스트가 하나이므로 kubeadm 이 맞고, 나중에 워커는 `kubeadm join` 으로 붙인다.

이 문서를 실행하는 곳은 Mini PC다. 이 레포를 편집 중인 워크스테이션이 Mini PC가 아니면, 레포를 Mini PC로 클론한 뒤 거기서 명령한다.

`mikysdailylife.com`, `www.mikysdailylife.com`, `minkowskim.com`, `www.minkowskim.com`은 Mini PC에서 열려 있다. 6절은 그때의 이전 절차와 롤백 기록이다. `dev.minkowskim.com`과 `observe.minkowskim.com`은 이 클러스터에 없다.

## 0. 이미 확인된 운영 형태

코드와 Compose 기준으로 옮길 대상은 두 개다.

| | Django Blog | MSA Blog |
| --- | --- | --- |
| 저장소 | [MinKyeom/Django_Blog](https://github.com/MinKyeom/Django_Blog) | [MinKyeom/MSA-Standard-Template](https://github.com/MinKyeom/MSA-Standard-Template) |
| 도메인 | `mikysdailylife.com`, `www` | `minkowskim.com`, `www` |
| 런타임 | Gunicorn 1프로세스, 메모리 한도 384Mi + Nginx 64Mi | Java 5 + FastAPI 2 + Next.js + Gateway |
| 데이터 | SQLite 1파일, 미디어 디렉터리 | Postgres 4개 (search 는 pgvector), 커버 이미지, 챗봇 파일 |
| 휘발 | 없음 | Redis, Kafka(KRaft 1대). Compose 에도 볼륨이 없다 |
| 이미지 | `ghcr.io/minkyeom/onpremise/django-blog` | `ghcr.io/minkyeom/onpremise/msa-<서비스>` |
| 배포 | GitHub Actions 가 GHCR 푸시 후 Lightsail 에 SSH | 같음. 서버에서는 빌드하지 않고 pull 만 한다 |
| 진입 | 호스트 Nginx TLS → `127.0.0.1:8080` | Compose `reverse-proxy` 가 호스트 80/443 과 `/etc/letsencrypt` |

이번 컷오버에 넣지 않는 것:

- `dev.minkowskim.com` — 개발용 DNS 는 Lightsail 에 둔다.
- `observe.minkowskim.com` — 원격 Loki/Grafana 호스트다. Mini PC 에 Prometheus 전체 스택을 올리지 않는다.
- MSA 의 Kafka UI, autoheal, node-exporter, Fluent Bit, 내장 Nginx 컨테이너.

워크스테이션에 받아 둔 `beforeaws/` 복사본에는 Postgres 데이터 디렉터리가 없다. Django sqlite 도 약 1MB 참고본이다. 컷오버 데이터는 당일 Lightsail 에서 덤프한다.

## 0.1 착수 전에 Mini PC에서 답을 적을 것

각 단계로 넘어가기 전에 아래가 비어 있으면 멈추고 채운다.

1. `nproc`, `free -h`, `df -h /`, `lsb_release -a`, `ip -4 addr`, `ip -4 route`
2. LAN IP 가 DHCP 인지, 공유기에서 예약했는지. init 이후에는 IP 를 바꾸지 않는다.
3. 메모리 분기
   - 16GB 미만: Django 만 올리고 MSA 는 Lightsail 에 둔다. MSA 한도 합만 약 3.8GB 이고, 컨트롤 플레인까지 더하면 8GB 장비에서는 OOM 이 난다.
   - 16GB 이상: 두 스택을 순서로 올린다. 모니터링 풀세트는 아직 올리지 않는다.
   - 32GB 이상: 컷오버가 안정된 뒤에만 kube-prometheus-stack 또는 Argo CD 를 검토한다.
4. 디스크 128GB 미만이면 이미지 정리 정책을 먼저 정한다. MSA Java 이미지 여러 장과 로컬 볼륨이 `/var/lib/containerd`, `/opt/local-path-provisioner` 에 쌓인다.
5. 현재 원격 접속이 `cloudflared` 터널인지, `autossh` 같은 SSH 역방향 터널인지. HTTP 용 터널은 SSH 터널과 토큰을 분리한다.
6. Cloudflare 에서 두 도메인의 현재 레코드 종류(A/CNAME), 프록시(주황 구름), SSL 모드, TTL.
7. GHCR 패키지가 private 인지. private 이면 `read:packages` 토큰으로 `imagePullSecret` 이 필요하다.
8. Lightsail 두 인스턴스에 아직 SSH 가 되는지. 롤백은 DNS 를 그 인스턴스로 되돌리는 것이므로 인스턴스를 먼저 지우면 안 된다.

홈 네트워크가 `192.168.0.0/16` 이면 Calico 예전 기본 CIDR 과 겹친다. 이 레포의 Pod CIDR 은 `10.244.0.0/16`, Service CIDR 은 `10.96.0.0/12` 다. `ip route` 에 `10.244` 나 `10.96` 이 있으면 `cluster/kubeadm-config.yaml` 을 먼저 고친다.

## 1. 단일 노드에서 고른 스택

클라우드가 주던 계층을 아래 오픈소스로 바꾼다. 한 대에서 무거운 선택지는 일부러 빼 두었다.

| 계층 | 선택 | 빼 둔 것 | 이유 |
| --- | --- | --- | --- |
| 설치 | kubeadm + containerd | Kubespray, k3s, Docker CRI | 업스트림 구성 요소를 그대로 두고, 나중에 노드를 join 한다. kubelet 은 containerd 소켓을 쓴다. |
| 스케줄 | control-plane taint 제거 | 마스터 전용 노드 | 노드가 하나다. taint 를 남겨 두면 앱 파드가 Pending 이다. |
| CNI | Calico v3.33.1 매니페스트 | Cilium, Calico eBPF 번들 | NetworkPolicy 가 되고 RAM 이 수백 MB 로 끝난다. Cilium 은 Hubble 까지 켜면 같은 역할에 메모리를 더 쓴다. 32GB 가 되고 eBPF 가 필요해지면 그때 옮긴다. |
| 외부 트래픽 | cloudflared → ingress-nginx ClusterIP | MetalLB, 호스트 80/443 | 공인 IP 와 포트포워딩이 없다. LAN VIP 는 터널 경로에서 쓰이지 않는다. |
| TLS | Cloudflare 엣지 | cert-manager, 오리진 Let's Encrypt | 터널 구간은 Cloudflare 가 암호화한다. 오리진은 클러스터 내부 HTTP 다. 앱은 이미 `X-Forwarded-Proto` 를 본다. Django `server.py` 의 `SECURE_PROXY_SSL_HEADER`, Spring `forward-headers-strategy: native`. |
| CSI | Rancher local-path | Longhorn, Rook-Ceph, NFS | 디스크가 노드에 하나뿐이면 복제 스토리지는 복제가 아니다. RAM 과 디스크만 더 쓴다. |
| 배포 | 이 레포 GitHub Actions. 빌드는 호스티드 러너, `kubectl apply` 는 Mini PC self-hosted 러너 | Argo CD | 아웃바운드만 열려 있으므로 클라우드 러너가 API 로 들어오게 하지 않는다. 절차는 `docs/CICD.md` 다. |
| 관측 | metrics-server, `kubectl logs` | Prometheus+Grafana+Loki 동시 설치 | `observe.minkowskim.com` 이 이미 있다. |

트래픽은 이렇게 흐른다.

```
브라우저
  → Cloudflare (HTTPS, 프록시)
  → cloudflared 파드 (아웃바운드)
  → ingress-nginx-controller.ingress-nginx.svc:80
  → Ingress 호스트/경로
  → ClusterIP Service
  → 파드
```

기존 SSH 접속용 cloudflared 또는 autossh 는 그대로 둔다. HTTP 터널을 새로 만들어 토큰을 분리하면, HTTP 커넥터를 잘못 지워도 SSH 가 따라 죽지 않는다. kube-apiserver 6443 을 터널로 공개하지 않는다.

컨트롤 플레인과 Calico, CoreDNS, Ingress, cloudflared, metrics-server 를 합치면 대략 2GB 를 본다. Django 한도는 448Mi. MSA 는 데이터 계층을 포함해 한도 합이 약 4GB 다. 16GB 장비에서 요청(request) 합은 스케줄 가능하고, 한도까지 동시에 차면 6~7GB 수준이다.

로컬 볼륨은 그 노드 디스크에 고정된다. 워커를 추가해도 SQLite 와 Postgres 는 자동으로 이사하지 않는다. 두 번째 노드가 필요해지고 데이터도 옮겨야 하면, 그때 백업 복원이나 Longhorn 을 별도 과제로 잡는다. 그 전에는 이 구성이 맞다.

## 2. 1단계 — OS 와 클러스터

### 2.1 패키지와 커널

`cluster/bootstrap-node.sh` 가 스왑 해제, `overlay`/`br_netfilter`, `ip_forward`, containerd `SystemdCgroup`, kubeadm 1.37 저장소를 처리한다. kubeadm init 은 하지 않는다.

```bash
cd ~/OnPremise
bash cluster/bootstrap-node.sh
```

Verification:

- `swapon --show` 출력이 없다.
- `systemctl is-active containerd` 가 `active`.
- `lsmod | grep -E 'overlay|br_netfilter'` 에 둘 다 있다.
- `sysctl net.ipv4.ip_forward` 가 `1`.
- `kubeadm version -o short` 가 `v1.37` 계열이다.

### 2.2 init

`cluster/kubeadm-config.yaml` 의 `192.168.0.10` 세 곳을 Mini PC LAN IP 로 바꾼다.

```bash
sudo kubeadm config validate --config cluster/kubeadm-config.yaml
sudo kubeadm init --config cluster/kubeadm-config.yaml
mkdir -p "$HOME/.kube"
sudo cp /etc/kubernetes/admin.conf "$HOME/.kube/config"
sudo chown "$(id -u):$(id -g)" "$HOME/.kube/config"
```

`kubeadm init` 이 출력하는 `kubeadm join` 명령은 비밀번호 관리자에 적는다. 이 레포에 붙이지 않는다.

Verification:

- `kubectl get nodes` 에 노드가 보인다. CNI 전에는 `NotReady` 일 수 있다.
- `kubectl cluster-info` 가 API 주소로 응답한다.

### 2.3 CNI, 스토리지, Ingress, taint

```bash
bash cluster/install-platform.sh
```

이 스크립트는 Calico를 적용하고, `local-path` 를 기본 StorageClass 로 만들고, ingress-nginx 를 설치한 뒤 Service 를 ClusterIP 로 바꾼다. `use-forwarded-headers=true` 라서 Cloudflare 가 넣은 `X-Forwarded-Proto: https` 가 앱까지 간다. metrics-server 에는 kubeadm 자체 서명 kubelet 인증서 때문에 `--kubelet-insecure-tls` 를 붙인다. 이 플래그는 노드 안에서 kubelet 을 긁기 위한 것이고, API 를 인터넷에 여는 설정이 아니다.

Verification:

- `kubectl get nodes` 가 `Ready`.
- `kubectl get pods -n kube-system` 과 `-n calico-system` 또는 calico-node 가 Running. Calico 매니페스트는 `kube-system` 에 둔다.
- `kubectl get pods -n ingress-nginx` 가 Running.
- `kubectl -n ingress-nginx get svc ingress-nginx-controller` 의 TYPE 이 `ClusterIP`.
- `kubectl get storageclass` 에 `local-path (default)`.
- 1~2분 뒤 `kubectl top nodes` 가 숫자를 반환한다.

여기까지가 플랫폼이다. 앱을 올리기 전에 `kubectl top nodes` 의 여유 메모리를 기록한다.

## 3. 2단계 — Lightsail 점검 체크리스트

Django 와 MSA 는 다른 인스턴스다. 각각 SSH 로 확인한다. 비밀 값은 이 레포에 붙여 넣지 말고, 항목만 체크한다.

공통:

- [ ] `git remote -v`, 브랜치, 마지막 배포 커밋 SHA
- [ ] GHCR 이미지 이름과 현재 컨테이너가 쓰는 태그 (`docker inspect --format '{{.Config.Image}}'`)
- [ ] GitHub Actions 가 아직 SSH 배포 중인지. 컷오버 당일에는 자동 배포가 옛 서버와 새 클러스터를 동시에 건드리지 않게 `workflow_dispatch` 만 남기거나 환경 보호 규칙으로 멈춘다.
- [ ] Cloudflare 레코드, TTL, SSL 모드
- [ ] OAuth 리디렉션 URI 가 운영 도메인과 일치하는지. 도메인을 유지하면 콘솔 수정은 필요 없다.

Django (`docker-compose.server.yml` 경로, 보통 `~/Django_Blog/Django`):

- [ ] `.env.server` 의 `SECRET_KEY`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `GOOGLE_CLIENT_*`, `SITE_DOMAIN`
- [ ] `DATABASE_PATH` 의 sqlite 와 `-wal`, `-shm` 동반 파일
- [ ] `MEDIA_ROOT` 용량 (`du -sh`)
- [ ] 호스트 Nginx 가 443 을 받고 Docker 는 `127.0.0.1:8080` 만 여는지
- [ ] `curl -fsS http://127.0.0.1:8080/health/`

MSA (배포 경로의 `docker-compose.yml`):

- [ ] `.env` 의 `JWT_SECRET`, `POSTGRES_PASSWORD`, OAuth, `MAIL_*`, `GROQ_API_KEY`, `FRONTEND_URL`, `OAUTH2_REDIRECT_BASE`, `COOKIE_DOMAIN`, `CORS_ALLOWED_ORIGINS`
- [ ] `COMPOSE_PROFILES=edge` 와 컨테이너 `msa-nginx` 가 80/443 을 잡는지
- [ ] 데이터 디렉터리: `data/auth_db`, `data/user_db`, `data/post_db`, `data/search_db`, `data/post-covers`, `data/chatbot`
- [ ] 포트: user 5432, post 5433, auth 5434, search 5435 (호스트 기준, 전부 `127.0.0.1`)
- [ ] `curl -fsS http://127.0.0.1/actuator/health` 또는 공개 `https://minkowskim.com/actuator/health`

행 수 기록 (복원 후 비교):

```bash
psql "host=127.0.0.1 port=5434 user=postgres dbname=mk_auth" -c '\dt'
psql "host=127.0.0.1 port=5432 user=postgres dbname=mk_user" -c '\dt'
psql "host=127.0.0.1 port=5433 user=postgres dbname=mk_post" -c '\dt'
psql "host=127.0.0.1 port=5435 user=postgres dbname=mk_search" -c '\dt'
```

## 4. 3단계 — 이미지와 매니페스트

애플리케이션 소스는 이 레포 폴더에 두고, GitHub Actions 가 GHCR 로 빌드한다. Mini PC 에서는 Maven/npm 빌드를 하지 않는다. 배포 경로는 [CICD.md](CICD.md) 다.

소스와 매니페스트:

- `WebServer/DjangoBlog/Django/` → 앱, `WebServer/DjangoBlog/k8s` → 네임스페이스 `django-blog`
- `WebServer/MSABlog/backend`, `frontend` → 앱, `WebServer/MSABlog/k8s/platform` → Postgres, Redis, Kafka
- `WebServer/MSABlog/k8s/apps` → 애플리케이션과 Ingress

Django 는 SQLite 때문에 Deployment `strategy: Recreate` 다. Nginx 와 Gunicorn 은 한 파드에서 네트워크를 공유하고, 정적 파일은 emptyDir, sqlite 와 미디어는 PVC `django-data` 다.

MSA Ingress 는 기존 `nginx/templates/10-main.conf.template` 과 같이 `/`, `/api/gateway-proxy` 는 프론트, `/api/`, `/auth/`, `/user/`, `/chat`, `/actuator` 는 게이트웨이로 보낸다. `/metrics/node` 는 공개하지 않는다.

### 4.1 이미지 풀 시크릿

배포 매니페스트는 `imagePullSecrets: ghcr` 를 이미 붙인다. 저장소 Secret `GHCR_PULL_TOKEN` 이 있으면 self-hosted 러너가 첫 배포 때 시크릿을 만든다. 토큰 없이 먼저 만들려면:

```bash
kubectl create namespace django-blog --dry-run=client -o yaml | kubectl apply -f -
kubectl create namespace msa-blog --dry-run=client -o yaml | kubectl apply -f -
kubectl -n django-blog create secret docker-registry ghcr \
  --docker-server=ghcr.io --docker-username=MinKyeom --docker-password="$GHCR_TOKEN"
kubectl -n msa-blog create secret docker-registry ghcr \
  --docker-server=ghcr.io --docker-username=MinKyeom --docker-password="$GHCR_TOKEN"
```

### 4.2 Django 데이터 후 기동

Lightsail 에서 쓰기 중지 직후:

```bash
cd /path/to/Django
sqlite3 mkblog-db.sqlite3 "PRAGMA wal_checkpoint(TRUNCATE);"
# mkblog-db.sqlite3 와 mkblog-media/ 를 Mini PC 로 복사한다. scp/rsync.
```

Mini PC:

```bash
# django.env 는 Lightsail .env.server 를 복사한 파일. git 에 넣지 않는다.
kubectl apply -f WebServer/DjangoBlog/k8s/namespace.yaml
kubectl -n django-blog create secret generic django-env --from-env-file=django.env
kubectl apply -k WebServer/DjangoBlog/k8s

# 빈 PVC 에 파일을 넣을 때는 앱을 잠시 내린다.
kubectl -n django-blog scale deployment/django-blog --replicas=0
kubectl apply -f WebServer/DjangoBlog/k8s/data-loader.yaml
kubectl -n django-blog wait --for=condition=Ready pod/django-data-loader --timeout=60s
kubectl -n django-blog exec django-data-loader -- mkdir -p /data/project/mkblog-media
kubectl -n django-blog cp ./mkblog-db.sqlite3 django-data-loader:/data/project/mkblog-db.sqlite3
kubectl -n django-blog cp ./mkblog-media django-data-loader:/data/project/mkblog-media
kubectl -n django-blog delete pod django-data-loader
kubectl -n django-blog scale deployment/django-blog --replicas=1
kubectl -n django-blog rollout status deployment/django-blog
```

PVC 가 생기기 전에 scale 하면 실패한다. `kubectl apply -k` 로 PVC 를 만든 뒤 scale 0 으로 가는 순서를 지킨다. 파드가 먼저 떠서 빈 DB 에 migrate 했다면, scale 0 후 파일을 덮어쓰고 다시 올린다. 덮어쓰기 전에 그 빈 파일은 필요 없다.

클러스터 내부 확인:

```bash
kubectl -n django-blog port-forward svc/django-blog 18080:80
curl -fsS http://127.0.0.1:18080/health/
```

Verification: HTTP 200, 로그에 `Database exists: True`, 글 개수가 Lightsail 과 같다.

### 4.3 MSA 데이터 후 기동

Lightsail 에서, 앱 컨테이너를 멈추기 직전 또는 점검 모드에서:

```bash
export PGPASSWORD='운영 비밀번호'
for spec in "5434 mk_auth" "5432 mk_user" "5433 mk_post" "5435 mk_search"; do
  set -- $spec
  pg_dump -h 127.0.0.1 -p "$1" -U postgres -d "$2" -Fc -f "${2}.dump"
done
tar -C data -czf post-covers.tgz post-covers
tar -C data -czf chatbot.tgz chatbot
```

Mini PC 에서는 앱보다 데이터 계층을 먼저 띄운다. 이미지 태그는 CI 가 커밋 SHA 로 맞춘다. 수동 적용은 `k8s/kustomization.yaml` 의 `newTag` 를 그 SHA 로 바꾼 뒤 apply 한다.

```bash
kubectl -n msa-blog create secret generic msa-env --from-env-file=msa.env
kubectl apply -k WebServer/MSABlog/k8s/platform
kubectl -n msa-blog rollout status deployment/db-auth
kubectl -n msa-blog rollout status deployment/db-user
kubectl -n msa-blog rollout status deployment/db-post
kubectl -n msa-blog rollout status deployment/db-search
kubectl -n msa-blog rollout status deployment/msa-kafka
```

복원:

```bash
kubectl -n msa-blog cp mk_auth.dump "$(kubectl -n msa-blog get pod -l app=db-auth -o jsonpath='{.items[0].metadata.name}')":/tmp/mk_auth.dump
kubectl -n msa-blog exec deploy/db-auth -- pg_restore -U postgres -d mk_auth --clean --if-exists --no-owner /tmp/mk_auth.dump
```

user, post, search 도 같은 방식이다. search 이미지는 `pgvector/pgvector:pg15` 라 확장 복원이 가능하다. `--clean` 은 대상 DB 안 객체만 지운다. Lightsail 원본은 건드리지 않는다.

커버와 챗봇 파일은 앱 PVC 가 `kubectl apply -k WebServer/MSABlog/k8s` 로 만들어진 뒤에, 해당 파드로 `kubectl cp` 한다. 순서가 꼬이면 빈 디렉터리 위에 앱이 먼저 기동할 수 있으니, 파일 복사 후 `kubectl -n msa-blog rollout restart deployment/post-service deployment/fastapi-ai` 한다.

Verification:

- 네 DB 모두 `\dt` 와 주요 테이블 `count(*)` 가 Lightsail 메모와 같다.
- `kubectl -n msa-blog get pods` 가 Running 이고 CrashLoop 가 없다.
- `kubectl -n msa-blog port-forward svc/api-gateway 18085:8085` 후 `curl -fsS localhost:18085/actuator/health`.
- `kubectl -n msa-blog port-forward svc/frontend 13000:3000` 후 브라우저 HTML 이 온다.

프론트 이미지는 빌드 시 `https://minkowskim.com` 이 들어가 있다. port-forward 로 연 화면의 API 호출은 아직 운영 도메인으로 나간다. 로그인까지 보려면 5단계의 실제 도메인이 필요하다. 프리뷰 호스트만으로는 HTML 생존만 확인된다.

### 4.4 Git 과의 관계

- 서버 플랫폼은 `cluster/` 를 푸시하면 Mini PC 러너가 적용한다. `kubeadm init` 은 워크플로에 넣지 않는다.
- Django 소스는 `WebServer/DjangoBlog/` 에, MSA 소스는 `WebServer/MSABlog/` 에 둔다. 해당 폴더 푸시가 빌드와 배포다.
- 기존 두 저장소의 Lightsail SSH 배포는 컷오버 전에 수동 실행으로 바꾼다. 새 워크플로와 동시에 운영 서버를 덮어쓰면 안 된다.
- 클라우드 러너는 이미지를 GHCR 까지 푸시한다. `kubectl` 은 Mini PC self-hosted 러너만 실행한다.
- 앱 Secret 과 터널 토큰은 클러스터에만 둔다.

## 5. 플랫폼 터널

`cluster/cloudflared/README.md` 대로 HTTP 전용 터널 토큰 시크릿을 만들고 커넥터를 띄운다.

대시보드 Public hostname 의 서비스 URL:

```text
http://ingress-nginx-controller.ingress-nginx.svc.cluster.local:80
```

호스트 헤더는 공개 호스트와 같게 둔다. `mikysdailylife.com`, `www.mikysdailylife.com`, `minkowskim.com`, `www.minkowskim.com`.

Verification: `kubectl -n cloudflare logs deployment/cloudflared` 에 `Registered tunnel connection`. 대시보드 커넥터가 Healthy.

DNS 를 바꾸기 전에는 운영 트래픽이 여기로 오지 않는다. 그것이 정상이다.

## 6. DNS 컷오버와 롤백

Lightsail 을 끄기 전에 DNS 만 옮긴다. 인스턴스 삭제는 48시간 관찰 뒤다.

### 6.1 TTL

컷오버 24시간 전, 옮길 레코드 TTL 을 60초로 내린다.

- `mikysdailylife.com`, `www.mikysdailylife.com`
- `minkowskim.com`, `www.minkowskim.com`

`dev`, `observe` 는 그대로 둔다.

### 6.2 순서

Django 를 먼저 옮긴다. MSA 는 데이터가 맞게 복원된 다음 별도 창으로 옮긴다. 둘을 한 창에 묶지 않는다.

1. Lightsail Django 에 점검 배너 또는 컨테이너 stop 으로 쓰기를 멈춘다.
2. sqlite WAL 체크포인트 후 파일 복사, 4.2 의 복원, `/health/` 확인.
3. Cloudflare 에서 해당 이름의 A 레코드를 지우고, 터널 CNAME(`<tunnel-id>.cfargotunnel.com`, 프록시 켬)으로 바꾼다. 대시보드에 Public hostname 을 이미 만들었으면 CNAME 은 자동으로 붙는 경우가 있다. 기존 A 레코드가 남으면 A 가 우선할 수 있으니 A 를 지운다.
4. SSL 모드는 Full 을 유지한다. Flexible 로 바꾸지 않는다. 터널 오리진이 HTTP 여도 브라우저까지는 HTTPS 다.
5. 외부 망에서 확인한다.

Django Verification:

- `curl -fsS https://mikysdailylife.com/health/`
- 글 목록, 미디어 이미지, 관리자 로그인, Google 로그인 리다이렉트
- 응답 헤더 `server` 또는 `cf-ray` 로 Cloudflare 경유 확인
- Mini PC `kubectl logs` 에 같은 요청이 찍힌다

MSA 도 같은 순서로, 덤프 시각과 DNS 변경 시각을 적는다.

MSA Verification:

- `https://minkowskim.com/actuator/health`
- 메인 HTML, 로그인, OAuth 한 공급자, 글 조회, 검색, 챗봇 한 턴
- DB `count(*)` 가 덤프 직전 값과 같다
- `Set-Cookie` 의 Domain 이 `.minkowskim.com` 이고 Secure 다

### 6.3 롤백

조건 중 하나면 DNS 를 되돌린다. 디버깅하면서 사용자를 새 클러스터에 붙잡아 두지 않는다.

- 헬스체크가 5분 안에 복구되지 않음
- 로그인 또는 OAuth 가 실패
- 글/사용자 수가 덤프보다 적음
- 미디어 또는 커버 이미지가 깨짐
- Mini PC 가용 메모리가 500Mi 미만으로 떨어지고 OOMKilled 가 반복됨

롤백 절차:

1. Cloudflare 에서 터널 CNAME 을 제거하고 Lightsail 공인 IP 의 A 레코드(프록시 켬)를 복구한다.
2. Lightsail 컨테이너가 stop 상태면 `docker compose up -d` 로 다시 띄운다. Django 는 `docker-compose.server.yml`, MSA 는 `COMPOSE_PROFILES=edge`.
3. `curl` 헬스와 로그인으로 Lightsail 복귀를 확인한다.
4. Mini PC 에 쌓인 쓰기는 롤백 이후 운영 데이터가 아니다. 다음 시도 때 Lightsail 에서 덤프를 다시 뜬다.

롤백이 성립하려면 Lightsail 디스크의 DB 를 컷오버 전에 지우면 안 된다. DNS TTL 60초여도 캐시가 더 길 수 있으니, 실패 판단은 외부 LTE 와 집선 두 곳에서 한다.

### 6.4 초기 운영 점검

컷오버 후 24시간:

- `kubectl get pods -A` 에 Restart 가 늘지 않는지
- `kubectl top nodes`
- `df -h /` 와 `du -sh /opt/local-path-provisioner /var/lib/containerd`
- Django 는 sqlite 파일을 다른 곳으로 한 번 더 복사해 둔다. 단일 디스크가 유일한 복사본이다.
- MSA 는 `pg_dump -Fc` 를 Mini PC 밖으로 한 부 더 둔다.
- GitHub Actions 자동 SSH 배포가 Lightsail 을 다시 덮어쓰지 않는지. 롤백 가능성을 위해 Lightsail 배포를 바로 삭제하지는 말고, 트리거만 수동으로 바꾼다.
- OOMKilled, `Evicted` 가 있으면 MSA Java `-Xmx` 를 더 줄이기 전에 여유 RAM 을 먼저 확인한다. 스왑을 다시 켜는 방식으로 숨기지 않는다.

## 7. 노드를 더할 때

두 번째 Ubuntu 에 같은 버전의 containerd 와 kubeadm 을 설치하고, init 때 저장해 둔 `kubeadm join` 을 실행한다. Calico 와 ingress-nginx, cloudflared 는 매니페스트가 이미 클러스터에 있으므로 새 노드에 필요한 에이전트만 붙는다.

데이터 PVC 는 첫 노드에 남는다. 앱 파드가 다른 노드로 가면 볼륨이 따라가지 않아 Pending 이 된다. 그 상태가 보이면 파드를 첫 노드에 두거나, 백업에서 복원하는 이전 작업을 따로 한다. MetalLB 는 LAN 에서 터널 없이 80 포트를 열고 싶을 때 추가한다. 터널만 쓸 거면 계속 필요 없다.

## 8. 일부러 하지 않은 일

- cert-manager 로 오리진 인증서를 발급하지 않는다. 포트포워딩이 없고 브라우저 TLS 는 Cloudflare 에 있다.
- 4개의 Postgres 를 인스턴스 하나로 합치지 않는다. 컷오버와 스키마 병합을 한 번에 하면 롤백이 어려워진다.
- Argo CD, Prometheus, Grafana, Loki 를 1일차에 같이 띄우지 않는다.
- `observe` 와 `dev` 도메인을 이 클러스터 Ingress 에 넣지 않는다.
