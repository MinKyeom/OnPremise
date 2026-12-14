# Mini PC 구성

기준: 2026-12-14. 설명은 [SYSTEM.md](SYSTEM.md)다. 호스트는 Ubuntu Mini PC `kmk` 한 대다. 설치는 kubeadm + containerd이고, 공인 IP 포트포워딩은 쓰지 않는다.

공개 블로그는 Cloudflare를 거쳐 클러스터 안 `cloudflared`로 들어온다.

## 트래픽

```mermaid
flowchart LR
  browser[브라우저]
  cf[Cloudflare HTTPS]
  tunnel[cloudflared]
  ingress[ingress-nginx ClusterIP 80]
  django[django-blog]
  msa[msa-blog]

  browser --> cf
  cf --> tunnel
  tunnel --> ingress
  ingress -->|mikysdailylife.com| django
  ingress -->|minkowskim.com| msa
```

Ingress 호스트는 `mikysdailylife.com`, `www.mikysdailylife.com`, `minkowskim.com`, `www.minkowskim.com`이다. `dev.minkowskim.com`과 `observe.minkowskim.com`은 이 클러스터에 넣지 않는다. 클러스터 안에서만 볼 때는 `kubectl port-forward`를 쓴다.

## 노드 안

```mermaid
flowchart TB
  subgraph node [Mini PC kmk]
    subgraph platform [kube-system 과 플랫폼]
      api[kube-apiserver]
      etcd[(etcd)]
      calico[Calico]
      dns[CoreDNS]
      proxy[kube-proxy]
      metrics[metrics-server]
      path[local-path]
      ingress[ingress-nginx]
    end

    subgraph django [django-blog 파드 1개]
      ngx[nginx 80]
      web[Gunicorn 8000]
      pvc[(django-data SQLite 미디어)]
      ngx --> web
      web --> pvc
      ngx --> pvc
    end

    subgraph msa [msa-blog]
      fe[frontend 3000]
      gw[api-gateway 8085]
      auth[auth]
      user[user]
      post[post]
      mail[mail]
      ai[ai]
      search[search]
      dbauth[(db-auth)]
      dbuser[(db-user)]
      dbpost[(db-post)]
      dbsearch[(db-search pgvector)]
      redis[(redis)]
      kafka[(kafka)]
      fe --> gw
      gw --> auth
      gw --> user
      gw --> post
      gw --> mail
      gw --> ai
      gw --> search
      auth --> dbauth
      user --> dbuser
      post --> dbpost
      search --> dbsearch
    end

    ingress --> ngx
    ingress --> fe
    ingress --> gw
  end
```

Ingress 경로: `/`와 `/api/gateway-proxy`는 frontend, `/api/` `/user/` `/auth/` `/chat` `/actuator`는 api-gateway다.

앱 이미지는 `ghcr.io/minkyeom/onpremise/...:latest`다. Postgres, Redis, Kafka, nginx는 공개 이미지다. SQLite와 Postgres 볼륨은 이 노드 디스크의 local-path라서 다른 노드로 따라가지 않는다.

## 2026-12-10에 실제로 떠 있는 것

| 구분 | 상태 |
| --- | --- |
| 플랫폼 | Calico, CoreDNS, Ingress, metrics-server, local-path Running |
| Django | 파드 2/2 Running. 글 264개, PVC에 SQLite와 미디어 |
| MSA 데이터 | Postgres 4, Redis, Kafka Running |
| MSA 앱 | api-gateway, auth만 Running |
| MSA 앱 | frontend, user, post, mail, ai, search는 ImagePullBackOff |
| cloudflared | 없음 |

여섯 개가 안 뜨는 이유는 이미지가 노드에 없어서가 아니라, GHCR에 `latest`가 없기 때문이다. 배포 태그가 `latest`라서 kubelet은 매번 레지스트리를 조회한다(`imagePullPolicy: Always`).

2026-12-09 Actions [MSA Blog run 48305915590](https://github.com/MinKyeom/OnPremise/actions/runs/48305915590)에서 `msa-gateway`와 `msa-auth` 푸시는 digest까지 끝났고, 다음인 `msa-user` 푸시에서 GHCR가 `error from registry: denied`를 반환했다. 빌드 잡이 거기서 실패해서 deploy는 건너뛰었고, post, mail, ai, search, frontend는 레지스트리에 올라가지 않았다.

같은 날 Mini PC의 Kaniko 빌드는 `msa-user`, `msa-post`, `msa-mail`, `msa-ai` tar까지 `.local-images/`에 남겼다. `msa-search`와 `msa-frontend` tar는 없다. tar가 있어도 `:latest` + Always 이면 GHCR에 태그가 없을 때 파드는 그 로컬 이미지를 쓰지 않는다.
