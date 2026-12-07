# MSA Blog

`minkowskim.com` 워크로드다. 이 폴더에 [MSA-Standard-Template](https://github.com/MinKyeom/MSA-Standard-Template) 루트를 넣으면 아래 경로가 생기고, `main` 푸시 때 `.github/workflows/msa-blog.yml` 이 서비스 이미지를 만들어 배포한다.

```text
WebServer/MSABlog/backend/gateway-service/Dockerfile
WebServer/MSABlog/frontend/nextjs-app/Dockerfile
WebServer/MSABlog/k8s/
```

`k8s/platform` 은 Postgres, Redis, Kafka 다. `k8s/apps` 는 애플리케이션과 Ingress 다. 호스트 Nginx 이미지는 빌드하지 않는다. `dev.minkowskim.com` 과 `observe.minkowskim.com` 은 이 워크플로에 없다.

이미지 이름은 `ghcr.io/minkyeom/onpremise/msa-<서비스>` 이고 태그는 커밋 SHA 다. `k8s/` 만 바꾸면 마지막 `latest` 를 다시 적용하고 이미지는 빌드하지 않는다.

런타임 값은 클러스터 Secret `msa-env` 에만 둔다. 예시 키는 `k8s/secret.example.yaml` 이다. 덤프 복원 순서는 [../../docs/GUIDE.md](../../docs/GUIDE.md) 에 있다.
