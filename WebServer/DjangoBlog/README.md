# Django Blog

`mikysdailylife.com` 워크로드다. 이 폴더에 [Django_Blog](https://github.com/MinKyeom/Django_Blog) 루트를 넣으면 `Django/docker/Dockerfile` 이 생기고, `main` 푸시 때 `.github/workflows/django-blog.yml` 이 이미지를 만들어 배포한다.

```text
WebServer/DjangoBlog/Django/docker/Dockerfile
WebServer/DjangoBlog/k8s/
```

`k8s/` 는 배포 매니페스트다. 앱 소스를 복사할 때 이 디렉터리를 지우지 않는다.

이미지는 `ghcr.io/minkyeom/onpremise/django-blog` 다. 런타임 값은 클러스터 Secret `django-env` 에만 둔다. 예시 키는 `k8s/secret.example.yaml` 이다.

데이터 이관은 [../../docs/GUIDE.md](../../docs/GUIDE.md) 를 따른다. 첫 복원이 끝나기 전에는 빈 SQLite 로 파드가 올라가지 않게, 소스를 넣은 첫 푸시 전에 Secret 과 데이터 순서를 확인한다.
