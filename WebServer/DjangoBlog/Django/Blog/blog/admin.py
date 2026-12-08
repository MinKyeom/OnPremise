from django.contrib import admin
from blog.models import Post, Comment,Blog_User,Update_note,IT_Diary,Category,Tag,itdiary_Comment,code_review,code_review_comment

# 새로 추가
from django.contrib.auth.admin import UserAdmin
from blog.models import Blog_User

#마크 다운 추가 2_22
from markdownx.admin import MarkdownxModelAdmin

# 카테고리 추가
class CategoryAdmin(admin.ModelAdmin):
    prepopulated_fields = {'slug':('name',)}
admin.site.register(Category,CategoryAdmin)

# 태그 추가
class TagAdmin(admin.ModelAdmin):
    prepopulated_fields = {'slug':('name',)}
admin.site.register(Tag,TagAdmin)

@admin.register(Post)
class PostAdmin(admin.ModelAdmin):
    list_display = ["title","thumbnail"]

@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    pass
# Register your models here.

# 로그인 모델 새로 추가
@admin.register(Blog_User)
class CustomUserAdmin(admin.ModelAdmin):
    pass

# 업데이트 노트
@admin.register(Update_note)
class UpdatenoteAdmin(admin.ModelAdmin):
    pass

# IT_Diaty 모델 markdownx 필드 생성
admin.site.register(IT_Diary, MarkdownxModelAdmin)

#id_diary_comment
admin.site.register(itdiary_Comment)

#code_review 모델 페이지 생성
admin.site.register(code_review, MarkdownxModelAdmin)

#code_review_comment
admin.site.register(code_review_comment)