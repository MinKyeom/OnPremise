# multilingual-e5-small (384차원). 질의와 글을 다른 접두어로 임베딩한다.
import re

from sentence_transformers import SentenceTransformer
from app.config import EMBEDDING_MODEL

_model = None

_TAG = re.compile(r"<[^>]+>")
_MD_IMAGE = re.compile(r"!\[[^\]]*\]\([^)]+\)")
_MD_LINK = re.compile(r"\[([^\]]+)\]\([^)]+\)")
_HEADING = re.compile(r"^#{1,6}\s*(.+)$", re.M)
_SUMMARY = re.compile(r"<summary>(.*?)</summary>", re.I | re.S)
_WS = re.compile(r"\s+")


def get_model():
    global _model
    if _model is None:
        _model = SentenceTransformer(EMBEDDING_MODEL)
    return _model


def clean_text(text: str) -> str:
    t = text or ""
    t = _MD_IMAGE.sub(" ", t)
    t = _MD_LINK.sub(r"\1", t)
    t = _TAG.sub(" ", t)
    t = t.replace("&nbsp;", " ").replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
    return _WS.sub(" ", t).strip()


def passage_text(title: str, content: str) -> str:
    """제목·소제목·요약 태그를 앞에 두고, 본문 앞부분을 붙인다.

    e5-small 은 512토큰만 보므로 글 맨 앞의 인사만 들어가면 주제가 빠진다.
    """
    raw = content or ""
    title_clean = clean_text(title)
    headings = [clean_text(h) for h in _HEADING.findall(raw)]
    summaries = [clean_text(s) for s in _SUMMARY.findall(raw)]
    topic = " ".join(part for part in [title_clean, title_clean, *headings, *summaries] if part)
    body = clean_text(raw)[:800]
    text = "\n".join(part for part in (topic, body) if part)
    return text[:1500] or title_clean or " "


def _encode(text: str) -> list:
    return get_model().encode(text, normalize_embeddings=True).tolist()


def embed_query(text: str) -> list:
    q = clean_text(text)[:500] or " "
    return _encode(f"query: {q}")


def embed_passage(title: str, content: str) -> list:
    return _encode(f"passage: {passage_text(title, content)}")


def embed(text: str) -> list:
    """질의 임베딩. 글 색인은 embed_passage 를 쓴다."""
    return embed_query(text)
