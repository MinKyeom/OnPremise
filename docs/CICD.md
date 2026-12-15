# CI/CD

`main` 에 푸시하면 바뀐 폴더만 배포한다. 이미지 빌드는 GitHub 호스티드 러너가 하고, 클러스터 적용은 Mini PC의 self-hosted 러너가 한다. API 서버 포트는 인터넷에 열지 않는다.

| 워크플로 | 트리거 | 빌드 | 적용 |
| --- | --- | --- | --- |
| `.github/workflows/cluster.yml` | `cluster/**` | 없음 | `cluster/install-platform.sh`, cloudflared |
| `.github/workflows/django-blog.yml` | `WebServer/DjangoBlog/**` | `ghcr.io/minkyeom/onpremise/django-blog` | `WebServer/DjangoBlog/k8s` |
| `.github/workflows/msa-blog.yml` | `WebServer/MSABlog/**` | `ghcr.io/minkyeom/onpremise/msa-*` | `WebServer/MSABlog/k8s` |

`kubeadm init` 과 `bootstrap-node.sh` 는 서버를 처음 만들 때 한 번만 실행한다. 이후 플랫폼 변경은 `cluster/` 를 푸시해서 올린다.

## 폴더에 소스를 넣는 위치

매니페스트는 `k8s/` 에 있다. 앱 소스는 그 옆이다. `k8s/` 를 앱 저장소 파일로 덮어쓰지 않는다. 중첩된 `.git` 도 넣지 않는다.

Django는 [Django_Blog](https://github.com/MinKyeom/Django_Blog) 루트 기준이다.

```text
WebServer/DjangoBlog/Django/docker/Dockerfile
WebServer/DjangoBlog/k8s/
```

MSA는 [MSA-Standard-Template](https://github.com/MinKyeom/MSA-Standard-Template) 루트 기준이다.

```text
WebServer/MSABlog/backend/gateway-service/Dockerfile
WebServer/MSABlog/frontend/nextjs-app/Dockerfile
WebServer/MSABlog/k8s/
```

Dockerfile 이 없으면 해당 워크플로는 빌드와 배포를 건너뛴다. `k8s/` 만 바뀌면 이미지를 다시 빌드하지 않고, 마지막으로 푸시된 `latest` 를 적용한다. 애플리케이션 파일이 바뀌거나 수동 실행하면 그 커밋 SHA 로 빌드한 뒤 그 태그를 배포한다.

`msa-search` 는 torch 와 임베딩 모델 때문에 압축 약 900MB 다. GHCR 에 푸시하면 레이어는 올라가고 manifest 에서 `error from registry: denied` 가 난다. 이 이미지는 호스티드 러너가 푸시하지 않고, 검색 소스가 바뀌거나 워크플로를 수동 실행할 때 Mini PC 가 containerd 에 `latest` 로 넣는다. 배포 태그를 SHA 로 바꿀 때도 검색 이미지 태그는 `latest` 로 둔다.

## Mini PC 러너

클러스터가 뜨고 `kubectl` 이 되는 사용자로 설치한다.

1. GitHub 저장소 → Settings → Actions → Runners → New self-hosted runner
2. 라벨에 `onpremise` 를 추가한다. 기본 라벨 `self-hosted` 는 그대로 둔다.
3. 서비스로 등록할 때 그 사용자의 `KUBECONFIG` 가 보여야 한다. 단위 파일에 `Environment=KUBECONFIG=/home/<user>/.kube/config` 를 넣는다.

러너가 없으면 빌드는 클라우드에서 끝날 수 있지만, deploy 잡은 대기한다.

## GitHub Secrets

| 이름 | 용도 |
| --- | --- |
| `GHCR_PULL_TOKEN` | `read:packages` PAT. 클러스터가 private 이미지를 받을 때 쓴다. 없으면 네임스페이스에 `ghcr` 시크릿이 이미 있어야 한다. |

앱 환경변수(`django-env`, `msa-env`)와 Cloudflare 터널 토큰은 클러스터 Secret 으로만 둔다. Actions Secret 으로 복사해 배포 때마다 덮어쓰지 않는다.

첫 배포 전에 Mini PC에서 한 번 만든다.

```bash
kubectl apply -f WebServer/DjangoBlog/k8s/namespace.yaml
kubectl -n django-blog create secret generic django-env --from-env-file=django.env
kubectl apply -f WebServer/MSABlog/k8s/platform/namespace.yaml
kubectl -n msa-blog create secret generic msa-env --from-env-file=msa.env
```

`django.env` 와 `msa.env` 는 `.gitignore` 에 있다.

## 확인

- Actions 에서 해당 워크플로가 초록색이다.
- `kubectl -n django-blog get deploy django-blog -o jsonpath='{.spec.template.spec.containers[0].image}'`
- `kubectl -n msa-blog get pods`
- 이미지 태그가 방금 푸시한 커밋 SHA 이거나, 매니페스트만 바꾼 경우에는 `latest` 다.
