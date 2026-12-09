# MSA Blog

`minkowskim.com` 워크로드다. AWS Lightsail Compose 스택을 Mini PC 쿠버네티스로 옮긴 구성이다.

## 레이아웃

```text
WebServer/MSABlog/
  backend/          # gateway, auth, user, post, mail, search, fastapi-ai
  frontend/         # nextjs-app
  k8s/
    platform/       # Postgres×4, Redis, Kafka, NetworkPolicy
    apps/           # 서비스 Deployment + Ingress
    secret.example.yaml
  migrate-data/     # 로컬 전용 덤프·미디어 (git 무시)
```

원본:

- 앱 소스: `beforeMSA/MSA/my-msa-project-new`
- 운영 env·커버 미디어: `beforeaws/msa/MSA-Standard-Template`
- Postgres 볼륨 덤프: `beforeMSA` 의 `data/*_db` → `migrate-data/*.dump`

## 시크릿

```bash
# 레포 루트 msa.env (git 무시). 키 목록은 k8s/secret.example.yaml
kubectl -n msa-blog create secret generic msa-env --from-env-file=msa.env
kubectl -n msa-blog create secret docker-registry ghcr \
  --docker-server=ghcr.io \
  --docker-username=<github-user> \
  --docker-password=<read:packages PAT>
```

## 데이터 계층 → 복원 → 앱

```bash
kubectl apply -k WebServer/MSABlog/k8s/platform
# db / redis / kafka Ready 확인 후
for db in mk_auth mk_user mk_post mk_search; do
  app=${db/mk_/db-}
  pod=$(kubectl -n msa-blog get pod -l app=$app -o jsonpath='{.items[0].metadata.name}')
  kubectl -n msa-blog cp WebServer/MSABlog/migrate-data/${db}.dump $pod:/tmp/${db}.dump
  kubectl -n msa-blog exec $pod -- pg_restore -U postgres -d $db --clean --if-exists --no-owner /tmp/${db}.dump
done

kubectl apply -k WebServer/MSABlog/k8s
# post-covers / chatbot PVC 시드는 GUIDE.md 4.3 또는 아래
kubectl -n msa-blog run msa-data-loader --image=busybox:1.36 --restart=Never \
  --overrides='{"spec":{"containers":[{"name":"loader","image":"busybox:1.36","command":["sleep","3600"],"volumeMounts":[{"name":"c","mountPath":"/covers"},{"name":"b","mountPath":"/chatbot"}]}],"volumes":[{"name":"c","persistentVolumeClaim":{"claimName":"post-covers"}},{"name":"b","persistentVolumeClaim":{"claimName":"chatbot-data"}}]}}'
```

자세한 컷오버는 [../../docs/GUIDE.md](../../docs/GUIDE.md) 4.3 절이다.

## 이미지

`ghcr.io/minkyeom/onpremise/msa-<서비스>` 이며 태그는 커밋 SHA 다.  
`main` 에 `WebServer/MSABlog/**` 를 푸시하면 `.github/workflows/msa-blog.yml` 이 빌드·배포한다.  
호스트 Nginx 이미지는 빌드하지 않는다. Ingress + cloudflared 가 대신한다.

## 로컬에서 올리면 안 되는 것

`msa.env`, `*.dump`, `migrate-data/`, `data/*_db/`, `*.pem`, `post-covers.tgz`, `chatbot.tgz` 는 루트 `.gitignore` 대상이다.
