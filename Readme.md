# OnPremise

집 안의 미니 PC 한 대가 블로그 두 곳을 연다.

[MinKowskiM](https://minkowskim.com)은 개발 일지다. 처음 들어가면 글 목록보다 먼저 책장 하나가 있다. 책등을 고르면 표지가 열리고, 손글씨 라틴어가 적힌 속지가 넘어간 뒤에 그 방으로 들어간다. 들어온 뒤에는 같은 글을 블로그 카드로 둘지, 책장 위의 책으로 둘지 정할 수 있다.

[Miky's Daily Life](https://mikysdailylife.com)는 그 옆방이다. 계절이 바뀌는 창가에 하루를 쌓아 둔다.

둘 다 로그인 없이 읽을 수 있다.

## 서고

다섯 권은 이 사이트의 방이다. Home, All Posts, About me, CS Notes, System Structure. 선반에는 한 줄이 적혀 있다. *A personal log across space and time.*

![첫 화면의 어두운 서고. 다섯 권의 책과 MinKowskiM](docs/media/shelf.png)

책 위에 커서를 올리면 그 권이 앞으로 빠지고, 그 방에 무엇이 있는지가 짧은 메모로 뜬다.

![앞으로 빠진 Home 책과 말풍선](docs/media/shelf-pulled.png)

한 번 더 누르면 책이 열린다. 넘어가는 페이지마다 문장이 다르고, 글씨는 필기체다.

![라틴어 필기체가 적힌 페이지가 넘어가는 장면](docs/media/page-turn.png)

## 같은 글, 두 가지로

서고를 나오면 평범한 블로그다. 최근 글이 카드로 놓이고, 제목 위에는 손글씨로 쓰는 이름이 천천히 그려진다. 오른쪽 아래의 Blog / Library 로 읽는 방식을 바꾼다.

![블로그 모드의 글 카드](docs/media/blog-feed.png)

Library 로 바꾸면 카드가 책등으로 선다. 선반 바닥에는 Recent Posts, Popular Posts 처럼 그 칸의 이름이 적힌다. 커서를 올리면 책이 살짝 들린다.

![도서관 모드. Recent Posts 선반 위의 책들](docs/media/library-shelf.png)

![커서를 올려 앞으로 들린 책](docs/media/library-lift.png)

홈에서만 그런 것이 아니다. 전체 글, 검색 결과, 글 안의 연관 글도 도서관 모드에서는 책이고, 누르면 같은 넘김을 거쳐 이동한다.

![도서관 모드에서 펼쳐진 글. 어두운 종이 위의 본문](docs/media/library-post.png)

글 옆에는 이 블로그의 글을 찾아 주는 챗봇이 있고, 마우스가 남기는 잉크 자국은 Effect On / Off 로 끈다. 밝은 테마와 어두운 테마도 있다.

## 창가의 다른 블로그

Miky's Daily Life 는 눈, 강, 커피, 밤처럼 계절과 하루의 영상 위로 일기를 올린다. 검색창에 단어를 넣으면 그 날들로 들어간다.

![눈 내리는 산장 위의 Miky 블로그](docs/media/daily.png)

## 짧은 시연

서고에서 책을 뽑고, 도서관 모드로 바꾼 뒤, 글 한 권을 여는 흐름이다.

![서고에서 도서관 모드까지 이어지는 시연](docs/media/tour.gif)

더 또렷한 영상은 [docs/media/tour.webm](docs/media/tour.webm) 이다.

## 이 컴퓨터 안에서

방문자는 Cloudflare 를 거쳐 들어온다. 집 공유기는 바깥으로 문을 열어 두지 않고, 미니 PC 안의 쿠버네티스가 요청을 두 블로그로 나눈다.

```mermaid
flowchart LR
  visitor[방문자]
  edge[Cloudflare]
  pc[미니 PC]
  minkowski[MinKowskiM]
  miky[Miky's Daily Life]

  visitor --> edge --> pc
  pc --> minkowski
  pc --> miky
```

| 주소 | 블로그 |
| --- | --- |
| [minkowskim.com](https://minkowskim.com) | 화면은 Next.js. 그 뒤에 글, 계정, 검색, 챗봇이 나뉘어 있다 |
| [mikysdailylife.com](https://mikysdailylife.com) | Django 로 쓰는 일상 |

폴더는 이렇게 나뉜다.

| 경로 | 들어 있는 것 |
| --- | --- |
| `cluster/` | 이 PC 의 쿠버네티스 플랫폼 |
| `WebServer/MSABlog/` | MinKowskiM. 화면과 글, 검색, 챗봇 |
| `WebServer/DjangoBlog/` | Miky's Daily Life |

해당하는 폴더를 고치면 그 블로그만 다시 올라간다.

집 안의 주소, 열쇠, 토큰, 내부 포트는 이 문서에 적지 않는다.

처음의 모양은 여기에서 왔다.

- [Django_Blog](https://github.com/MinKyeom/Django_Blog)
- [MSA-Standard-Template](https://github.com/MinKyeom/MSA-Standard-Template)
