"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/4.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import path,include
from config.views import index
from config.health import health_check
from blog.views import post_list,post_detail,post_add,check,update_list,update_detail,ITDiary_add,ITDiary_detail,itdiary_list,code_review_page,codereview_list #post_search_list

urlpatterns = [
    path("health/", health_check),
    path("admin/", admin.site.urls),
    path("users/" ,include("blog.urls")),
    path("",index),
    path("posts/",post_list),
    path("posts/<int:post_id>/",post_detail),
    path("posts/add/",post_add),
    path("codereview/", codereview_list),
    path("codereview/<int:code_review_id>/", code_review_page),
    path("update/",update_list),
    path("update/<int:update_id>/",update_detail),
    path("check/",check),
    path('markdownx/', include('markdownx.urls')),
    path("itdiary/",itdiary_list),
    path("itdiary/add/", ITDiary_add),
    path("itdiary/<int:itdiary_id>/", ITDiary_detail),
    # 이메일 통한 회원가입
    path('accounts/', include('allauth.urls')),
    # 사용안하게된 리서치 페이지
    #path("posts/search/",post_search_list),
]

urlpatterns+=static(
    prefix=settings.MEDIA_URL,
    document_root=settings.MEDIA_ROOT,

)