from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth import authenticate, login, logout
from django.http import HttpResponse
from django.core.paginator import Paginator

from blog.models import (
    Post,
    Comment,
    Update_note,
    IT_Diary,
    itdiary_Comment,
    code_review,
    code_review_comment,
)
from blog.forms import LoginForm, MyForm
from blog.utils import normalize_search_keyword, filter_by_keyword


def _paginate(request, queryset, per_page=10):
    paginator = Paginator(queryset, per_page)
    page_list = paginator.get_page(request.GET.get("page", 1))
    return paginator, page_list


def _list_search_context(request, queryset, fields, related_fields=None):
    keyword = normalize_search_keyword(request.GET.get("search"))
    results = filter_by_keyword(
        queryset,
        keyword,
        *fields,
        related_fields=related_fields,
    )
    paginator, page_list = _paginate(request, results)
    return {
        "keyword": keyword,
        "page": paginator,
        "page_list": page_list,
        "user": request.user.is_authenticated,
    }


def post_list(request):
    context = _list_search_context(
        request,
        Post.objects.all().order_by("-id"),
        ("title", "content"),
    )
    context["posts"] = context["page_list"]
    return render(request, "post_list.html", context)


def post_detail(request, post_id):
    post = get_object_or_404(Post, id=post_id)

    if request.method == "POST":
        comment_content = request.POST.get("comment", "").strip()
        if comment_content:
            Comment.objects.create(
                post=post,
                content=comment_content,
                author=request.user if request.user.is_authenticated else None,
            )

    return render(request, "post_detail.html", {"post": post})


def post_add(request):
    user = request.user
    login_check = user.is_authenticated

    if not user.is_superuser:
        if login_check:
            return HttpResponse(
                "<script> alert('글쓰기 권한이 없습니다.\\n되돌아갑니다'); "
                "location.href='/posts/'; </script>"
            )
        return redirect("../../users/login")

    if request.method == "POST":
        title = request.POST["title"]
        content = request.POST["content"]

        if "thumbnail" in request.FILES:
            post = Post.objects.create(
                title=title,
                content=content,
                thumbnail=request.FILES["thumbnail"],
            )
        else:
            post = Post.objects.create(title=title, content=content)
        return redirect(f"/posts/{post.id}")

    return render(request, "post_add.html")


def login_view(request):
    if request.user.is_authenticated:
        return redirect("../../users/login/feeds")

    if request.method == "POST":
        form = LoginForm(data=request.POST)
        username = request.POST["username"]
        password = request.POST["password"]
        if form.is_valid():
            user = authenticate(username=username, password=password)
            if user:
                login(request, user)
                return redirect("../../")

        return render(request, "users/login.html", {"form": form})

    return render(request, "users/login.html", {"form": LoginForm()})


def login_feeds(request):
    if not request.user.is_authenticated:
        return redirect("../")
    return render(request, "users/feeds.html")


def loginout_view(request):
    logout(request)
    return redirect("../login")


def update_list(request):
    context = _list_search_context(
        request,
        Update_note.objects.all().order_by("-id"),
        ("title", "content"),
    )
    context["lists"] = context["page_list"]
    return render(request, "update_list.html", context)


def update_detail(request, update_id):
    update = get_object_or_404(Update_note, id=update_id)
    return render(request, "update_detail.html", {"lists": update})


def itdiary_list(request):
    context = _list_search_context(
        request,
        IT_Diary.objects.all().order_by("-id"),
        ("title", "content"),
        related_fields=("tags__name",),
    )
    context["posts"] = context["page_list"]
    return render(request, "ITDiary_list.html", context)


def ITDiary_add(request):
    if request.method == "POST":
        title = request.POST["title"]
        content = request.POST["content"]
        IT_Diary.objects.create(
            title=title,
            content=content,
            author=request.user if request.user.is_authenticated else None,
        )
        return redirect("../../")

    return render(request, "ITDiary_add.html", {"form": MyForm})


def ITDiary_detail(request, itdiary_id):
    diary = get_object_or_404(IT_Diary, id=itdiary_id)
    tags = diary.tags.all()
    user = request.user
    login_check = user.is_authenticated

    if request.method == "POST" and login_check:
        new_comment = request.POST.get("login_comment", "").strip()
        if new_comment:
            itdiary_Comment.objects.create(
                diary=diary,
                author=user,
                content=new_comment,
            )

    comments = [
        [comment.author, comment.content]
        for comment in itdiary_Comment.objects.filter(diary=diary).select_related("author")
    ]

    return render(
        request,
        "ITDiary_detail.html",
        {
            "diary": diary,
            "tags": tags,
            "comments": comments,
            "login_check": login_check,
            "user_name": user.username,
        },
    )


def code_review_page(request, code_review_id):
    code = get_object_or_404(code_review, id=code_review_id)
    tags = code.tags.all()
    user = request.user
    login_check = user.is_authenticated

    if request.method == "POST" and login_check:
        new_comment = request.POST.get("login_comment", "").strip()
        if new_comment:
            code_review_comment.objects.create(
                code_title=code,
                author=user,
                content=new_comment,
            )

    comments = [
        [comment.author, comment.content]
        for comment in code_review_comment.objects.filter(code_title=code).select_related("author")
    ]

    return render(
        request,
        "code_review_detail.html",
        {
            "diary": code,
            "tags": tags,
            "comments": comments,
            "login_check": login_check,
            "user_name": user.username,
        },
    )


def codereview_list(request):
    context = _list_search_context(
        request,
        code_review.objects.all().order_by("-id"),
        ("title", "content"),
        related_fields=("tags__name",),
    )
    context["posts"] = context["page_list"]
    return render(request, "codereview_list.html", context)


def check(request):
    if request.user.is_authenticated:
        return redirect("../../users/login/feeds")

    if request.method == "POST":
        form = LoginForm(data=request.POST)
        username = request.POST["username"]
        password = request.POST["password"]

        if form.is_valid():
            user = authenticate(username=username, password=password)
            if user:
                login(request, user)
                return redirect("../../")

        return render(request, "check.html", {"form": form})

    return render(request, "check.html", {"form": LoginForm()})
