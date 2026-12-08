from django.db.models import Q


def normalize_search_keyword(raw_keyword):
    """GET 파라미터를 정리한다. 빈 문자열은 검색 없음으로 처리."""
    if raw_keyword is None:
        return None
    keyword = " ".join(str(raw_keyword).split())
    return keyword or None


def tokenize_keyword(keyword):
    """공백 기준 토큰 분리. 'python list' -> ['python', 'list']"""
    keyword = normalize_search_keyword(keyword)
    if not keyword:
        return []
    return keyword.split()


def build_search_q(tokens, fields, related_fields=None):
    """
    정석 블로그 검색 조건:
    - 토큰마다 (필드1 OR 필드2 OR 태그...) 가 만족해야 함 (AND)
    - 한 토큰은 여러 필드 중 하나라도 포함하면 매칭 (OR)
    """
    related_fields = related_fields or []
    query = Q()

    for token in tokens:
        token_q = Q()
        for field in fields:
            token_q |= Q(**{f"{field}__icontains": token})
        for related_field in related_fields:
            token_q |= Q(**{f"{related_field}__icontains": token})
        query &= token_q

    return query


def filter_by_keyword(queryset, keyword, *fields, related_fields=None):
    """
    Django ORM 기반 부분일치 검색.
    SQLite에서도 동작하는 icontains를 사용한다.
    related_fields 예: ('tags__name',)
    """
    tokens = tokenize_keyword(keyword)
    if not tokens:
        return queryset

    filtered = queryset.filter(
        build_search_q(tokens, fields, related_fields=related_fields)
    )

    if related_fields:
        filtered = filtered.distinct()

    return filtered
