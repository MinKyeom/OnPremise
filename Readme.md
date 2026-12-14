# OnPremise

집 Mini PC 쿠버네티스에서 두 블로그를 운영하는 레포다. 보안 공부와 서버 구성을 같이 남긴다.

외부에는 포트를 열지 않는다. Cloudflare가 HTTPS를 끝내고, 클러스터 안의 커넥터가 아웃바운드로 붙어 Ingress로 넘긴다. SSH용 연결과 웹용 연결은 서로 다른 터널이다. 터널 토큰은 git에 두지 않는다.

| 공개 호스트 | 워크로드 |
| --- | --- |
| `mikysdailylife.com`, `www.mikysdailylife.com` | Django (`django-blog`) |
| `minkowskim.com`, `www.minkowskim.com` | MSA (`msa-blog`) |

`dev.minkowskim.com`과 `observe.minkowskim.com`은 이 클러스터로 들어오지 않는다.

전체 구조는 [docs/SYSTEM.md](docs/SYSTEM.md), 클러스터를 만드는 절차는 [docs/GUIDE.md](docs/GUIDE.md), 구성도는 [docs/MINI-PC.md](docs/MINI-PC.md), 푸시 이후 배포는 [docs/CICD.md](docs/CICD.md) 다.

```mermaid
flowchart LR
  browser[브라우저]
  cf[Cloudflare HTTPS]
  tunnel[cloudflared]
  ingress[ingress-nginx]
  django[django-blog]
  msa[msa-blog]

  browser --> cf
  cf --> tunnel
  tunnel --> ingress
  ingress -->|mikysdailylife.com| django
  ingress -->|minkowskim.com| msa
```

```mermaid
flowchart TB
  subgraph node [Mini PC]
    ingress[ingress-nginx]
    subgraph django [django-blog]
      ngx[nginx 80]
      web[Gunicorn 8000]
      pvc[(SQLite 미디어)]
      ngx --> web
      web --> pvc
    end
    subgraph msa [msa-blog]
      fe[frontend 3000]
      gw[api-gateway 8085]
      apps[auth user post mail ai search]
      data[(Postgres 4 Redis Kafka)]
      fe --> gw
      gw --> apps
      apps --> data
    end
    ingress --> ngx
    ingress --> fe
    ingress --> gw
  end
```

| 경로 | 푸시하면 |
| --- | --- |
| `cluster/` | Mini PC에 플랫폼(Calico, Ingress, 스토리지, cloudflared)을 적용 |
| `WebServer/DjangoBlog/` | Django 이미지를 만들어 `mikysdailylife.com` 워크로드에 적용 |
| `WebServer/MSABlog/` | MSA 이미지를 만들어 `minkowskim.com` 워크로드에 적용 |

앱 소스는 각 폴더의 `k8s/` 옆에 둔다. Django는 `WebServer/DjangoBlog/Django/docker/Dockerfile`, MSA는 `WebServer/MSABlog/backend/...` 와 `frontend/nextjs-app` 이 있는 형태다.

MSA 이관 메모: 소스는 `beforeMSA`, DB 덤프·커버는 `migrate-data/`(git 무시)·시크릿은 루트 `msa.env`(git 무시). 복원은 `scripts/msa-restore-data.sh` 와 `docs/GUIDE.md` 4.3.

원본 저장소:

- https://github.com/MinKyeom/Django_Blog
- https://github.com/MinKyeom/MSA-Standard-Template
