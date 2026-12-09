# 전체 시스템 구조

기준: 2026-12-10. 이 문서는 Mini PC 한 대에 올려 둔 업스트림 쿠버네티스가 바깥 요청을 어디서 받아 어느 프로세스로 넘기는지 설명한다. 설치 순서는 [GUIDE.md](GUIDE.md), 그림만 보려면 [MINI-PC.md](MINI-PC.md), 나중에 깃 푸시로 배포하는 절차는 [CICD.md](CICD.md)다.

## 한 줄로

집 안의 Ubuntu Mini PC `kmk`(내부 주소 `192.168.10.4`)가 쿠버네티스 노드 하나다. 그 안에 Django 블로그와 MSA 블로그를 파드로 띄운다. 공인 IP로 포트를 열지 않는다. 도메인을 이 PC로 바꿀 때는 Cloudflare가 HTTPS를 끝내고, 아웃바운드 터널로 클러스터 Ingress에 넣는다. 그 터널은 아직 없다. 지금 도메인은 Lightsail을 가리킨다.

```mermaid
flowchart LR
  browser[브라우저]
  cf[Cloudflare HTTPS]
  lightsail[Lightsail 기존 서버]
  tunnel[cloudflared 아직 없음]
  ingress[ingress-nginx]
  django[Django 블로그]
  msa[MSA 블로그]

  browser --> cf
  cf -.-> lightsail
  cf -.-> tunnel
  tunnel --> ingress
  ingress -->|mikysdailylife.com| django
  ingress -->|minkowskim.com| msa
```

점선은 아직 연결하지 않은 경로다. `dev.minkowskim.com`과 `observe.minkowskim.com`은 이 클러스터로 가져오지 않는다.

## 호스트

| 항목 | 값 |
| --- | --- |
| 장비 | Mini PC 1대. CPU 4, 메모리 약 14Gi, 디스크 466GB |
| 주소 | Wi-Fi `wlp1s0`, DHCP `192.168.10.4/24`, 게이트웨이 `192.168.10.1` |
| 컨테이너 | containerd 2.2.2. Docker는 없다 |
| 쿠버네티스 | kubeadm v1.37.3, 단일 컨트롤 플레인. 파드 대역 `10.244.0.0/16`, 서비스 대역 `10.96.0.0/12` |
| API | `192.168.10.4:6443`. 인터넷에 공개하지 않는다 |

컨트롤 플레인 taint는 빼 두었다. 노드가 하나뿐이라 앱 파드도 이 노드에 스케줄된다. 스왑은 꺼져 있다. kubeadm은 스왑이 켜져 있으면 설치를 거절한다.

## 플랫폼 파드

쿠버네티스가 앱보다 먼저 띄우는 것들이다. 네임스페이스는 `kube-system`, `ingress-nginx`, `local-path-storage`다.

| 구성요소 | 하는 일 |
| --- | --- |
| etcd, kube-apiserver, controller-manager, scheduler | 클러스터 상태와 스케줄 |
| kube-proxy | 서비스 IP를 파드로 전달 |
| Calico | 파드 네트워크와 NetworkPolicy |
| CoreDNS | 클러스터 내부 이름. 예: `db-post.msa-blog.svc` |
| metrics-server | `kubectl top` |
| local-path | 이 노드 디스크에 볼륨을 만든다. 다른 노드로 자동 이사하지 않는다 |
| ingress-nginx | 호스트 이름으로 요청을 서비스에 나눈다. Service 타입은 ClusterIP라 집 밖 IP에 포트를 열지 않는다 |

cloudflared 매니페스트는 `cluster/cloudflared/`에 있다. 파드는 아직 없다. 터널 토큰은 클러스터 Secret으로만 두고 git에 넣지 않는다.

## Django 블로그

네임스페이스 `django-blog`. 도메인 예정은 `mikysdailylife.com`, `www.mikysdailylife.com`. 소스 위치는 `WebServer/DjangoBlog/Django`.

파드 1개 안에 컨테이너가 둘이다.

1. `web`: Gunicorn이 `8000`에서 Django를 연다. 설정은 `config.settings.server`.
2. `nginx`: `80`에서 앞을 맡는다. 페이지와 `/health/`는 Gunicorn으로 넘기고, `/static/`과 `/media/`는 디스크에서 직접 준다.

데이터는 PVC `django-data`(5Gi)다.

- SQLite: `/data/project/mkblog-db.sqlite3`
- 미디어: `/data/project/mkblog-media`

평소 레플리카는 1개다. 배포는 `RollingUpdate`이고 `maxUnavailable: 0`, `maxSurge: 1`이라 새 파드가 `/health/`에 응답한 뒤에만 기존 파드를 내린다. 노드가 하나라 두 파드가 같은 SQLite 볼륨을 잠시 같이 연다. 기동 스크립트가 WAL로 두고, 빠지기 직전 5초는 기존 연결을 끝낸다.

지금은 이 PC에서 만든 이미지 `ghcr.io/minkyeom/onpremise/django-blog:latest`를 containerd에 넣어 두었다. 레지스트리에서 받은 것이 아니다. `imagePullPolicy`는 `IfNotPresent`다. 확인은 이 PC에서 `kubectl -n django-blog port-forward svc/django-blog 8080:80` 뒤 `http://127.0.0.1:8080`이다. 다른 PC의 localhost는 이 주소가 아니다. 같은 집 네트워크에서는 `--address 0.0.0.0`으로 연 뒤 `http://192.168.10.4:8080`이다.

## MSA 블로그

네임스페이스 `msa-blog`. 도메인 예정은 `minkowskim.com`, `www.minkowskim.com`. 소스 위치는 `WebServer/MSABlog`.

Ingress가 경로를 나눈다.

| 경로 | 대상 |
| --- | --- |
| `/`, `/api/gateway-proxy` | frontend `3000` |
| `/api/`, `/user/`, `/auth/`, `/chat`, `/actuator` | api-gateway `8085` |

게이트웨이 뒤에 앱이 있다. auth, user, post, mail, ai, search. 데이터는 Postgres 4개다. auth, user, post는 `postgres:15-alpine`, search는 `pgvector/pgvector:pg15`. Redis와 Kafka는 휘발이다. 앱 코드를 다시 배포해도 이 DB 파드는 이미지 태그가 같으면 재시작하지 않는다.

앱 Deployment는 레플리카 1에 `RollingUpdate`(`maxUnavailable: 0`, `maxSurge: 1`)다. 새 파드가 프로브를 통과하기 전에는 기존 파드가 요청을 받는다. mail도 TCP 8083 프로브가 있다. post와 ai 볼륨은 이 노드에서만 열리므로, 배포 중 잠시 두 파드가 같은 디렉터리를 본다. Postgres, Redis, Kafka는 앱 배포 때 재시작하지 않고, Postgres와 Kafka 자체를 바꿀 때만 `Recreate`다.

## 이미지가 노드에 들어오는 길

이름 접두사는 모두 `ghcr.io/minkyeom/onpremise`다. 이름이 레지스트리 주소여도, 아래 둘은 다르다.

**지금 쓰는 길.** Mini PC에서 Kaniko로 빌드해 containerd에 넣는다. 태그는 `:local`이고 pull 정책은 `Never`라서 GHCR를 조회하지 않는다. 명령은 `scripts/local-build-msa.sh` 다음 `scripts/local-run-msa.sh`다. 2026-12-10에 이 둘을 `tmux` 세션 `msa-build`에서 돌리고 있다. 세션은 접속이 끊겨도 남는다. 같은 공유기에서 볼 주소는 프론트 `http://192.168.10.4:30080`, API `http://192.168.10.4:30085`다. 이 NodePort는 로컬 확인용이다.

**나중 길.** `main`에 푸시하면 GitHub Actions가 GHCR에 올리고, Mini PC의 self-hosted 러너가 `kubectl apply`를 한다. `kubeadm init`은 CI에 넣지 않는다. 2026-12-09 빌드는 `msa-gateway`와 `msa-auth`만 레지스트리에 올라갔고, `msa-user` 푸시에서 GHCR가 `denied`를 반환해 나머지가 빠졌다. `:latest`는 pull 정책이 `Always`라서, 레지스트리에 없는 여섯 파드는 `ImagePullBackOff`다. 깃 푸시 배포는 그 푸시가 고쳐진 뒤에 쓴다.

Secret `django-env`, `msa-env`와 터널 토큰은 클러스터에만 있다. `.env`, SQLite, 미디어, 키 파일은 git에 올리지 않는다.

## 배포할 때 요청이 끊기는지

메모리 약 14Gi 중 사용은 4Gi 안쪽이고, 남는 용량은 약 10Gi다. 그래서 평소 레플리카를 2로 두지 않고, 배포할 때만 파드를 하나 더 띄운다. 가장 큰 MSA 앱 한도의 추가분은 576Mi다.

| 대상 | 방식 | 결과 |
| --- | --- | --- |
| Django, MSA 앱 | `RollingUpdate`, `maxUnavailable: 0`, `maxSurge: 1` | 새 파드가 준비되기 전에는 기존 파드가 요청을 받는다 |
| Postgres, Kafka | `Recreate` | 앱 이미지만 바꾸면 재시작하지 않는다. 이 파드 자체를 바꾸면 잠시 끊긴다 |

## 지금 상태

플랫폼과 Django는 Running이다. Django SQLite에는 글 264개가 있다. MSA의 Postgres 4개, Redis, Kafka는 Running이다. GHCR `:latest` 기준으로는 api-gateway와 auth만 떠 있고, frontend, user, post, mail, ai, search는 이미지를 못 받아 `ImagePullBackOff`다. `msa-build` 세션이 로컬 이미지로 이 여섯을 포함해 다시 만드는 중이다.
