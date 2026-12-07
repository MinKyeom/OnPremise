# WebServer

쿠버네티스 네임스페이스와 애플리케이션 소스를 폴더로 나눈다. `main` 에 푸시하면 바뀐 폴더의 워크플로만 실행된다. 자세한 러너 설치는 [../docs/CICD.md](../docs/CICD.md) 다.

| 디렉터리 | 네임스페이스 | 소스 위치 | 매니페스트 |
| --- | --- | --- | --- |
| `DjangoBlog/` | `django-blog` | `Django/docker/Dockerfile` | `k8s/` |
| `MSABlog/` | `msa-blog` | `backend/`, `frontend/nextjs-app/` | `k8s/` |
