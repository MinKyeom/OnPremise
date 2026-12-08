from django.http import JsonResponse
from django.db import connection

from blog.models import Post


def health_check(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        post_count = Post.objects.count()
        return JsonResponse(
            {
                "status": "ok",
                "database": str(connection.settings_dict["NAME"]),
                "posts": post_count,
            }
        )
    except Exception as exc:
        return JsonResponse({"status": "error", "detail": str(exc)}, status=503)
