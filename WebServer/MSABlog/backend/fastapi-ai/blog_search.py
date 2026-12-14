"""이 블로그 search-service 에서만 연관 글을 가져온다."""
import json
import os
import urllib.error
import urllib.parse
import urllib.request


def _base_url() -> str:
    return (os.getenv("SEARCH_SERVICE_URL") or "http://search-service:8010").rstrip("/")


def _min_score() -> float:
    # multilingual-e5 는 무관한 글도 0.82 근처에 모인다. 그보다 분명한 글만 붙인다.
    try:
        return float(os.getenv("RELATED_POST_MIN_SCORE", "0.85"))
    except ValueError:
        return 0.85


def _min_gap() -> float:
    """1위와 이 값보다 벌어진 글은 같은 묶음으로 보지 않는다."""
    try:
        return float(os.getenv("RELATED_POST_MIN_GAP", "0.008"))
    except ValueError:
        return 0.008


def _limit() -> int:
    try:
        n = int(os.getenv("RELATED_POST_LIMIT", "2"))
    except ValueError:
        n = 2
    return max(1, min(n, 5))


def search_query(message: str, history: list[str] | None) -> str:
    """'그 글', '더 알려줘'처럼 직전 질문을 가리킬 때만 이어서 찾는다."""
    msg = (message or "").strip()
    if not msg:
        return msg
    follow = msg.lower().startswith(
        ("그거", "그게", "그 글", "그 포스트", "이 글", "그것", "이것", "더 알려", "더 설명", "that ", "this ", "it ")
    )
    if not follow or not history:
        return msg[:500]
    prev = ""
    for line in reversed(history):
        if line.startswith("User:"):
            prev = line.split(":", 1)[1].strip()
            break
    if prev and prev != msg:
        return f"{prev} {msg}"[:500]
    return msg[:500]


def fetch_related_posts(query: str) -> list[dict]:
    q = (query or "").strip()
    if not q:
        return []
    params = urllib.parse.urlencode(
        {
            "q": q,
            "limit": "8",
            "min_score": "0",
            "snippet_len": "500",
        }
    )
    url = f"{_base_url()}/api/search?{params}"
    req = urllib.request.Request(url, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=4) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as exc:
        print(f"blog search failed: {exc}")
        return []

    rows = payload.get("results") if isinstance(payload, dict) else None
    if not isinstance(rows, list):
        return []

    posts = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        raw_id = row.get("postId")
        try:
            post_id = int(raw_id)
        except (TypeError, ValueError):
            continue
        try:
            score = round(float(row.get("score") or 0), 4)
        except (TypeError, ValueError):
            score = 0.0
        posts.append(
            {
                "postId": post_id,
                "title": (row.get("title") or "").strip() or f"글 #{post_id}",
                "snippet": (row.get("snippet") or "").strip(),
                "score": score,
            }
        )
    return select_posts(posts)


def select_posts(posts: list[dict]) -> list[dict]:
    """유사도가 낮거나 상위 결과가 서로 붙어 있으면 글을 보여 주지 않는다."""
    ranked = sorted(posts, key=lambda post: post.get("score") or 0, reverse=True)
    if not ranked:
        return []
    floor = _min_score()
    gap = _min_gap()
    top = float(ranked[0]["score"])
    if top < floor:
        return []
    kept = []
    for post in ranked:
        score = float(post["score"])
        if score < floor:
            break
        if kept and (top - score) > gap:
            break
        kept.append(post)
        if len(kept) >= _limit():
            break
    return kept


def format_blog_context(posts: list[dict]) -> str:
    if not posts:
        return (
            "없음. 이 질문과 충분히 가까운 글은 없다. "
            "블로그에 글이 없다고 사과하지 말고, 질문 자체에 일반적인 답변을 할 것."
        )
    lines = []
    for index, post in enumerate(posts, start=1):
        excerpt = post["snippet"] or "(발췌 없음)"
        lines.append(
            f"{index}. 제목: {post['title']} (글 번호 {post['postId']}, 유사도 {post['score']})\n"
            f"   발췌: {excerpt}"
        )
    return "\n".join(lines)
