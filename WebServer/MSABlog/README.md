# MSA Blog

`minkowskim.com` 워크로드다. AWS Lightsail Compose 스택을 Mini PC 쿠버네티스 `msa-blog` 네임스페이스로 옮긴 구성이다.

원본 저장소: https://github.com/MinKyeom/MSA-Standard-Template

## 레이아웃

```text
WebServer/MSABlog/
  backend/
    gateway-service/    # :8085
    auth-service/       # :8084
    user-service/       # :8081
    post-service/       # :8082
    smtp-service/       # :8083  (이미지 이름 msa-mail)
    search-service/     # :8010
    fastapi-ai/         # :8000  (이미지 이름 msa-ai)
  frontend/nextjs-app/  # :3000
  k8s/
    platform/           # Postgres×4, Redis, Kafka, NetworkPolicy
    apps/               # Deployment, Service, Ingress, PVC
    secret.example.yaml
    kustomization.yaml
  migrate-data/         # 덤프·커버·챗봇 (git 무시)
```

호스트 Nginx 이미지는 빌드하지 않는다. Ingress + cloudflared 가 대신한다. `dev.minkowskim.com`, `observe.minkowskim.com` 은 이 워크로드에 없다.

## 데이터 계층

| 구성 | 역할 |
| --- | --- |
| `db-auth` | Postgres `mk_auth` |
| `db-user` | Postgres `mk_user` |
| `db-post` | Postgres `mk_post` |
| `db-search` | pgvector `mk_search` |
| `redis` | 세션·캐시 |
| `msa-kafka` | 메일·검색 이벤트 |
| PVC `post-covers` | 글 커버·첨부 |
| PVC `chatbot-data` | 챗봇 `user.db` |

## 시크릿

키 목록은 `k8s/secret.example.yaml` 이다. 실제 값은 레포 루트 `msa.env`(git 무시)로 만든다.

```bash
kubectl -n msa-blog create secret generic msa-env --from-env-file=msa.env
kubectl -n msa-blog create secret docker-registry ghcr \
  --docker-server=ghcr.io \
  --docker-username=<github-user> \
  --docker-password=<read:packages PAT>
```

## 데이터 복원

플랫폼을 먼저 띄운 뒤 덤프를 넣는다. 자세한 순서는 [../../docs/GUIDE.md](../../docs/GUIDE.md) 4.3 절이다.

```bash
kubectl apply -k WebServer/MSABlog/k8s/platform
bash scripts/msa-restore-data.sh
kubectl apply -k WebServer/MSABlog/k8s
```

커버와 챗봇 파일은 PVC 가 생긴 뒤 해당 볼륨으로 복사한다. 복사 후 `post-service`, `fastapi-ai` 를 재시작한다.

## 이미지

이름은 `ghcr.io/minkyeom/onpremise/msa-<서비스>` 다.

| 이름 | 컨텍스트 |
| --- | --- |
| `msa-gateway` | `backend/gateway-service` |
| `msa-auth` | `backend/auth-service` |
| `msa-user` | `backend/user-service` |
| `msa-post` | `backend/post-service` |
| `msa-mail` | `backend/smtp-service` |
| `msa-ai` | `backend/fastapi-ai` |
| `msa-search` | `backend/search-service` |
| `msa-frontend` | `frontend/nextjs-app` |

### GitHub Actions (나중에)

`main` 에 `WebServer/MSABlog/**` 를 푸시하면 `.github/workflows/msa-blog.yml` 이 빌드·배포한다. 태그는 커밋 SHA 다. `k8s/` 만 바뀌면 마지막 `latest` 를 다시 적용한다.

### Mini PC 수동 빌드 (지금)

호스트 Docker 없이 클러스터 Kaniko 로 빌드하고 containerd 에 넣는다.

```bash
cd /path/to/OnPremise
bash scripts/local-build-msa.sh
bash scripts/local-run-msa.sh
```

로컬 빌드 산출물은 `.local-images/` 에 두고 git 에 넣지 않는다. `local-run-msa.sh` 는 이미지 태그를 `local` 로 맞추고 `imagePullPolicy: Never` 로 올린다.

같은 공유기에서 볼 때:

```text
프론트  http://192.168.10.4:30080
API     http://192.168.10.4:30085
```

클러스터 안에서만 볼 때:

```bash
kubectl -n msa-blog port-forward svc/frontend 13000:3000
kubectl -n msa-blog port-forward svc/api-gateway 18085:8085
curl -fsS http://127.0.0.1:18085/actuator/health
```

## Ingress

호스트 `minkowskim.com`, `www.minkowskim.com`.

- `/`, `/api/gateway-proxy` → frontend `:3000`
- `/api/`, `/user/`, `/auth/`, `/chat`, `/actuator` → api-gateway `:8085`

## 상태 확인

```bash
kubectl -n msa-blog get pods,svc,ingress,pvc
kubectl -n msa-blog logs deploy/api-gateway --tail=50
```

## git 에 올리면 안 되는 것

`msa.env`, `.env`, `*.dump`, `migrate-data/`, `data/*_db/`, `*.pem`, `post-covers.tgz`, `chatbot.tgz`, `.local-images/` 는 커밋하지 않는다. `.env.example` 과 `secret.example.yaml` 만 둔다.

원본 Compose 문서: [README.ko.md](README.ko.md)
