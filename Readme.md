# OnPremise

AWS Lightsail 에서 운영 중인 웹 서버를 개인 Mini PC 로 옮기기 위한 레포다. 보안 공부와 서버 구성을 같이 남긴다.

현재 집 쪽은 Cloudflare 아웃바운드만 열려 있고, Mini PC 접속은 연결되어 있다. 공인 IP 포트포워딩은 쓰지 않는다.

클러스터를 만드는 절차는 [docs/GUIDE.md](docs/GUIDE.md), 푸시 이후 배포는 [docs/CICD.md](docs/CICD.md) 다.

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
