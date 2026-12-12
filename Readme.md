# OnPremise

# 12월 12일 > 클라우드 플레어에 도메인 2개 NS서버 등록 완료

AWS Lightsail 에서 운영 중인 웹 서버를 개인 Mini PC 로 옮기기 위한 레포다. 보안 공부와 서버 구성을 같이 남긴다.

현재 집 쪽은 Cloudflare 아웃바운드만 열려 있고, Mini PC 접속은 연결되어 있다. 공인 IP 포트포워딩은 쓰지 않는다.

전체 구조는 [docs/SYSTEM.md](docs/SYSTEM.md), 클러스터를 만드는 절차는 [docs/GUIDE.md](docs/GUIDE.md), 구성도는 [docs/MINI-PC.md](docs/MINI-PC.md), 푸시 이후 배포는 [docs/CICD.md](docs/CICD.md) 다. 점선은 아직 연결하지 않은 경로다. DNS는 Lightsail을 가리키고, `cloudflared` 파드는 없다.

```mermaid
flowchart LR
  browser[브라우저]
  cf[Cloudflare HTTPS]
  lightsail[Lightsail]
  tunnel[cloudflared]
  ingress[ingress-nginx ClusterIP 80]
  django[django-blog]
  msa[msa-blog]

  browser --> cf
  cf -.-> lightsail
  cf -.-> tunnel
  tunnel --> ingress
  ingress -->|mikysdailylife.com| django
  ingress -->|minkowskim.com| msa
```

```mermaid
flowchart TB
  subgraph node [Mini PC kmk 192.168.10.4]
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
