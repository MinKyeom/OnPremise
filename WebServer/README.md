# WebServer

쿠버네티스 네임스페이스 단위로 Lightsail 웹 서버를 나눈다.

| 디렉터리 | 네임스페이스 | 원본 |
| --- | --- | --- |
| `DjangoBlog/` | `django-blog` | https://github.com/MinKyeom/Django_Blog |
| `MSABlog/` | `msa-blog` | https://github.com/MinKyeom/MSA-Standard-Template |

클러스터 설치와 컷오버는 [../docs/GUIDE.md](../docs/GUIDE.md)가 기준 문서다. 앱 저장소의 GitHub Actions 는 계속 GHCR 로 이미지를 만들고, 이 디렉터리가 그 이미지를 어떤 파드에 올릴지 정한다.
