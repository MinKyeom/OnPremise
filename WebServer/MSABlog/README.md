# MSA Blog

Lightsail Compose(`COMPOSE_PROFILES=edge`, 메모리 한도 합계 약 4GB)를 같은 서비스 경계로 옮긴다. 호스트 Nginx 와 Let's Encrypt 마운트는 쓰지 않는다. 경로 분기는 `apps/ingress.yaml` 이 담당하고 TLS 는 Cloudflare Tunnel 이 담당한다.

| 항목 | 운영 값 |
| --- | --- |
| 저장소 | https://github.com/MinKyeom/MSA-Standard-Template |
| 이미지 | `ghcr.io/minkyeom/msa-standard-template/<서비스>:<커밋 SHA>` |
| 도메인 | `minkowskim.com`, `www.minkowskim.com` |
| 유지 | `dev.minkowskim.com`, `observe.minkowskim.com` 은 이번 컷오버에서 제외 |
| DB | `db-auth` mk_auth, `db-user` mk_user, `db-post` mk_post, `db-search` mk_search (pgvector) |
| 파일 | `post-covers`, 챗봇 데이터 PVC |

Kafka UI, autoheal, node-exporter, 내장 reverse-proxy, Fluent Bit 은 넣지 않았다. 로그를 원격 Loki 로 보내는 구성은 컷오버가 안정된 뒤에 별도로 붙인다.

적용 순서:

```bash
# 1. 시크릿. msa.env 는 Lightsail .env 에서 만들고 git 에 넣지 않는다.
kubectl create namespace msa-blog --dry-run=client -o yaml | kubectl apply -f -
kubectl -n msa-blog create secret generic msa-env --from-env-file=msa.env

# 2. 데이터 계층만. 앱보다 먼저 기동하고 덤프를 복원한다.
kubectl apply -k platform
kubectl -n msa-blog rollout status deployment/db-auth
kubectl -n msa-blog rollout status deployment/db-user
kubectl -n msa-blog rollout status deployment/db-post
kubectl -n msa-blog rollout status deployment/db-search

# 3. SHA 를 치환한 뒤에 앱
#    sed -i "s/REPLACE_WITH_SHA/${SHA}/g" apps/workloads.yaml
kubectl apply -k apps
```

GHCR 가 private 이면 `django-blog` 와 같이 `imagePullSecrets` 가 필요하다. 자세한 덤프·복원·롤백은 [../../docs/GUIDE.md](../../docs/GUIDE.md)에 있다.
