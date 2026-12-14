# WebServer

Mini PC 쿠버네티스에 올리는 웹 서버 모음이다. 네임스페이스와 애플리케이션 소스를 폴더로 나눈다.

| 디렉터리 | 네임스페이스 | 도메인 | 소스 | 매니페스트 |
| --- | --- | --- | --- | --- |
| [`DjangoBlog/`](DjangoBlog/README.md) | `django-blog` | `mikysdailylife.com` | `Django/` | `k8s/` |
| [`MSABlog/`](MSABlog/README.md) | `msa-blog` | `minkowskim.com` | `backend/`, `frontend/nextjs-app/` | `k8s/` |

앱 소스는 각 폴더의 `k8s/` 옆에 둔다. 소스를 복사할 때 `k8s/` 를 지우지 않는다. 중첩 `.git` 도 넣지 않는다.

## 배포

`main` 에 푸시하면 바뀐 폴더의 워크플로만 실행된다. 러너·Secret 은 [../docs/CICD.md](../docs/CICD.md), 이관 절차는 [../docs/GUIDE.md](../docs/GUIDE.md) 다.

| 워크플로 | 경로 | 이미지 |
| --- | --- | --- |
| `.github/workflows/django-blog.yml` | `WebServer/DjangoBlog/**` | `ghcr.io/minkyeom/onpremise/django-blog` |
| `.github/workflows/msa-blog.yml` | `WebServer/MSABlog/**` | `ghcr.io/minkyeom/onpremise/msa-*` |

GitHub Actions 가 아직이면 MSA 는 Mini PC 에서 `scripts/local-build-msa.sh` 로 이미지를 만든 뒤 `scripts/local-run-msa.sh` 로 올린다.

## 시크릿과 git

런타임 값은 클러스터 Secret 에만 둔다.

```bash
kubectl -n django-blog create secret generic django-env --from-env-file=django.env
kubectl -n msa-blog create secret generic msa-env --from-env-file=msa.env
```

`django.env`, `msa.env`, `*.pem`, `*.dump`, `migrate-data/`, `.env` 는 루트 `.gitignore` 대상이다. 예시 파일(`*.example`, `secret.example.yaml`)만 커밋한다.

## 상태 확인

```bash
kubectl -n django-blog get pods,svc,ingress,pvc
kubectl -n msa-blog get pods,svc,ingress,pvc
```

Ingress 는 `ingress-nginx` ClusterIP 다. 공개 도메인은 Cloudflare를 거쳐 이 Ingress로 들어온다. 클러스터 안에서 볼 때는 Host 헤더나 `kubectl port-forward` 를 쓴다.
