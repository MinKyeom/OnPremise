# OnPremise

AWS Lightsail 에서 운영 중인 웹 서버를 개인 Mini PC 로 옮기기 위한 레포다. 보안 공부와 서버 구성을 같이 남긴다.

현재 집 쪽은 Cloudflare 아웃바운드만 열려 있고, Mini PC 접속은 연결되어 있다. 공인 IP 포트포워딩은 쓰지 않는다.

실행 기준은 [docs/GUIDE.md](docs/GUIDE.md) 다.

| 경로 | 내용 |
| --- | --- |
| `cluster/` | kubeadm, Calico, local-path, ingress-nginx, cloudflared |
| `WebServer/DjangoBlog/` | `mikysdailylife.com` — Django + SQLite |
| `WebServer/MSABlog/` | `minkowskim.com` — MSA. `dev`, `observe` 는 제외 |

앱 소스와 이미지 빌드는 기존 저장소에 둔다.

- https://github.com/MinKyeom/Django_Blog
- https://github.com/MinKyeom/MSA-Standard-Template

이 레포는 그 이미지를 단일 노드 쿠버네티스에 어떻게 올릴지만 관리한다.
