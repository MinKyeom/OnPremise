"""이 블로그 search-service 에서만 연관 글을 가져온다."""
import json
import os
import urllib.error
import urllib.parse
import urllib.request


def _base_url() -> str:
    return (os.getenv("SEARCH_SERVICE_URL") or "http://search-service:8010").rstrip("/")


def _min_score() -> float:
    try:
        return float(os.getenv("RELATED_POST_MIN_SCORE", "0.32"))
    except ValueError:
        return 0.32


def _limit() -> int:
    try:
        n = int(os.getenv("RELATED_POST_LIMIT", "3"))
    except ValueError:
        n = 3
    return max(1, min(n, 5))


def search_query(message: str, history: list[str] | None) -> str:
    """짧은 후속 질문이면 직전 사용자 문장과 합쳐 같은 글을 다시 찾는다."""
    msg = (message or "").strip()
    if not msg:
        return msg
    follow = len(msg) < 24 or msg.lower().startswith(
        ("그", "더", "이 글", "그 글", "그것", "이것", "that", "this", "it ")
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
            "limit": str(_limit()),
            "min_score": str(_min_score()),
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
    return posts


def format_blog_context(posts: list[dict]) -> str:
    if not posts:
        return (
            "없음. 이 블로그 인덱스에서 질문과 가까운 글을 찾지 못했다. "
            "외부 사이트나 일반 지식으로 답을 만들지 말 것."
        )
    lines = []
    for index, post in enumerate(posts, start=1):
        excerpt = post["snippet"] or "(발췌 없음)"
        lines.append(
            f"{index}. 제목: {post['title']} (글 번호 {post['postId']}, 유사도 {post['score']})\n"
            f"   발췌: {excerpt}"
        )
    return "\n".join(lines)
