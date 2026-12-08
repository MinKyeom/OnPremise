from django.shortcuts import render

from blog.models import Post, Update_note
from blog.utils import normalize_search_keyword, filter_by_keyword


def index(request):
    keyword = normalize_search_keyword(request.GET.get("search"))
    login_check = request.user.is_authenticated

    posts = Post.objects.all().order_by("-id")
    updates = Update_note.objects.all().order_by("-id")

    if keyword is None:
        latest_post = posts.first()
        latest_update = updates.first()
        return render(
            request,
            "index.html",
            {
                "posts": [latest_post] if latest_post else [],
                "update": [latest_update] if latest_update else [],
                "check": None,
                "keyword": None,
                "user": login_check,
            },
        )

    filtered_posts = filter_by_keyword(posts, keyword, "title", "content")
    filtered_updates = filter_by_keyword(updates, keyword, "title", "content")

    return render(
        request,
        "index.html",
        {
            "posts": filtered_posts,
            "update": filtered_updates,
            "check": keyword,
            "keyword": keyword,
            "user": login_check,
        },
    )
