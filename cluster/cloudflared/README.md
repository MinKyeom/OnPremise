# cloudflared

퍼블릭 호스트네임은 Zero Trust 대시보드에서 관리한다. 커넥터만 클러스터 안에서 아웃바운드로 붙는다.

오리진은 노드 IP나 NodePort가 아니라 Ingress Service DNS다.

| Public hostname | Service | HTTP Host header |
| --- | --- | --- |
| `mikysdailylife.com` | `http://ingress-nginx-controller.ingress-nginx.svc.cluster.local:80` | `mikysdailylife.com` |
| `www.mikysdailylife.com` | 같은 주소 | `www.mikysdailylife.com` |
| `minkowskim.com` | 같은 주소 | `minkowskim.com` |
| `www.minkowskim.com` | 같은 주소 | `www.minkowskim.com` |

`dev.minkowskim.com` 과 `observe.minkowskim.com` 은 이 터널에 넣지 않는다. 기존 Lightsail DNS를 유지한다.

```bash
cp secret.example.yaml secret.yaml
# secret.yaml 의 token 치환 후
kubectl apply -f secret.yaml
kubectl apply -k .
kubectl -n cloudflare rollout status deployment/cloudflared
kubectl -n cloudflare logs deployment/cloudflared | tail
```

`Registered tunnel connection` 이 보이면 커넥터는 붙은 것이다. 대시보드의 Public hostname 이 비어 있으면 사이트는 아직 안 열린다.
