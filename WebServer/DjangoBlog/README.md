# Django Blog

Lightsail `docker-compose.server.yml` 의 `web` + `nginx` 를 한 파드로 옮긴다. TLS 는 Cloudflare 가 끝내고, 파드는 HTTP 만 받는다.

| 항목 | 운영 값 |
| --- | --- |
| 저장소 | https://github.com/MinKyeom/Django_Blog |
| 이미지 | `ghcr.io/minkyeom/django_blog/miky-blog` (`latest` 와 git SHA) |
| 도메인 | `mikysdailylife.com`, `www.mikysdailylife.com` |
| 데이터 | SQLite `/data/project/mkblog-db.sqlite3`, 미디어 `/data/project/mkblog-media` |
| 헬스 | `GET /health/` |
| 설정 | `DJANGO_SETTINGS_MODULE=config.settings.server` (`SECURE_PROXY_SSL_HEADER` 사용 중) |

GHCR 패키지가 private 이면 네임스페이스에 `ghcr` imagePullSecret 을 만들고 Deployment 에 `imagePullSecrets` 를 추가한다.

```bash
kubectl -n django-blog create secret docker-registry ghcr \
  --docker-server=ghcr.io \
  --docker-username=MinKyeom \
  --docker-password="$GHCR_TOKEN"
```

데이터 이관과 컷오버 순서는 [../../docs/GUIDE.md](../../docs/GUIDE.md) 4단계와 5단계다. 이 워크스페이스의 `beforeaws/django/mkblog-db.sqlite3` 는 참고 복사본이다. 컷오버 시점의 파일은 Lightsail 에서 다시 받아야 한다.
