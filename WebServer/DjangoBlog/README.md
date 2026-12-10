# Django Blog

`mikysdailylife.com` 워크로드다. Lightsail 에서 쓰던 Django 블로그를 Mini PC 쿠버네티스 `django-blog` 네임스페이스로 옮긴 구성이다.

원본 저장소: https://github.com/MinKyeom/Django_Blog

## 레이아웃

```text
WebServer/DjangoBlog/
  Django/                 # 앱 소스, Docker, Lightsail 스크립트
    docker/Dockerfile
    Blog/                 # Django 프로젝트
  k8s/
    namespace.yaml
    pvc.yaml              # django-data (SQLite + 미디어)
    configmap-nginx.yaml
    deployment.yaml       # nginx + gunicorn
    service.yaml
    ingress.yaml
    data-loader.yaml      # PVC 에 DB/미디어를 넣을 때
    secret.example.yaml
    kustomization.yaml
```

`k8s/` 는 배포 매니페스트다. 앱 소스를 넣을 때 이 디렉터리를 지우지 않는다.

## 구성

- 파드 안: Nginx `:80` → Gunicorn `:8000`
- PVC `django-data`: `/data/project/mkblog-db.sqlite3`, `mkblog-media/`
- Service `django-blog` ClusterIP `:80`
- Ingress 호스트: `mikysdailylife.com`, `www.mikysdailylife.com`
- 이미지: `ghcr.io/minkyeom/onpremise/django-blog`

런타임 값은 Secret `django-env` 에만 둔다. 키 목록은 `k8s/secret.example.yaml` 이다.

## 최초 기동

```bash
cd /path/to/OnPremise

kubectl apply -f WebServer/DjangoBlog/k8s/namespace.yaml
kubectl -n django-blog create secret generic django-env --from-env-file=django.env
kubectl apply -k WebServer/DjangoBlog/k8s
```

SQLite 와 미디어를 PVC 에 넣는 순서는 [../../docs/GUIDE.md](../../docs/GUIDE.md) 4.2 절이다. 앱을 잠시 0 으로 내린 뒤 `data-loader` 파드로 복사한다.

```bash
kubectl -n django-blog scale deployment/django-blog --replicas=0
kubectl apply -f WebServer/DjangoBlog/k8s/data-loader.yaml
kubectl -n django-blog wait --for=condition=Ready pod/django-data-loader --timeout=60s
kubectl -n django-blog exec django-data-loader -- mkdir -p /data/project/mkblog-media
kubectl -n django-blog cp ./mkblog-db.sqlite3 django-data-loader:/data/project/mkblog-db.sqlite3
kubectl -n django-blog cp ./mkblog-media django-data-loader:/data/project/mkblog-media
kubectl -n django-blog delete pod django-data-loader
kubectl -n django-blog scale deployment/django-blog --replicas=1
kubectl -n django-blog rollout status deployment/django-blog
```

## 확인

```bash
kubectl -n django-blog get pods,svc,ingress,pvc
kubectl -n django-blog port-forward svc/django-blog 18080:80
curl -fsS http://127.0.0.1:18080/health/
```

`/health/` 는 DB 경로와 글 개수를 반환한다.

## CI/CD

`main` 에 `WebServer/DjangoBlog/**` 를 푸시하면 `.github/workflows/django-blog.yml` 이 이미지를 빌드하고 Mini PC 러너가 적용한다. `k8s/` 만 바뀌면 마지막 `latest` 를 다시 적용한다.

## git 에 올리면 안 되는 것

`django.env`, `Django/.env.server`, `Django/.env.local`, `Blog/Blog.env`, `django.pem`, `*.sqlite3`, `mkblog-media/` 는 커밋하지 않는다. 예시만 둔다: `.env.server.example`, `.env.local.example`, `secret.example.yaml`.

앱 자체(로컬 Docker, Lightsail) 설명은 [Django/README.md](Django/README.md) 에 있다.
