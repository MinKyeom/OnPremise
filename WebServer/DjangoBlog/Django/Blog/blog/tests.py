from django.test import Client, TestCase

from blog.models import IT_Diary, Post, Tag, Update_note, code_review
from blog.utils import filter_by_keyword, normalize_search_keyword, tokenize_keyword


class SearchUtilsTests(TestCase):
    def test_normalize_strips_and_collapses_spaces(self):
        self.assertEqual(normalize_search_keyword("  python   list  "), "python list")
        self.assertIsNone(normalize_search_keyword("   "))
        self.assertIsNone(normalize_search_keyword(None))

    def test_tokenize_splits_words(self):
        self.assertEqual(tokenize_keyword("python list"), ["python", "list"])

    def test_filter_matches_title_or_content(self):
        Post.objects.create(title="Django Guide", content="ORM tutorial")
        Post.objects.create(title="Other", content="unrelated")

        qs = filter_by_keyword(Post.objects.all(), "django", "title", "content")
        self.assertEqual(qs.count(), 1)

        qs = filter_by_keyword(Post.objects.all(), "orm", "title", "content")
        self.assertEqual(qs.count(), 1)

    def test_multi_word_requires_all_tokens(self):
        Post.objects.create(title="Python list comprehension", content="basics")
        Post.objects.create(title="Python only", content="arrays and maps")

        qs = filter_by_keyword(Post.objects.all(), "python list", "title", "content")
        self.assertEqual(qs.count(), 1)
        self.assertEqual(qs.first().title, "Python list comprehension")

    def test_tag_search_for_diary(self):
        tag = Tag.objects.create(name="docker", slug="docker")
        diary = IT_Diary.objects.create(title="Deploy note", content="server setup")
        diary.tags.add(tag)
        IT_Diary.objects.create(title="Other", content="nothing")

        qs = filter_by_keyword(
            IT_Diary.objects.all(),
            "docker",
            "title",
            "content",
            related_fields=("tags__name",),
        )
        self.assertEqual(qs.count(), 1)


class ViewSmokeTests(TestCase):
    def setUp(self):
        self.client = Client()
        Post.objects.create(title="Test Post", content="sample content")
        Update_note.objects.create(title="Test Update", content="update content")
        IT_Diary.objects.create(title="Test Diary", content="diary content")
        code_review.objects.create(title="Test Code", content="code content")

    def test_index_returns_200(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)

    def test_index_search_returns_matching_posts(self):
        response = self.client.get("/", {"search": "Test Post"})
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Test Post")

    def test_post_list_search_returns_200(self):
        response = self.client.get("/posts/", {"search": "Test"})
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Test Post")

    def test_itdiary_search_returns_200(self):
        response = self.client.get("/itdiary/", {"search": "Test"})
        self.assertEqual(response.status_code, 200)

    def test_codereview_search_returns_200(self):
        response = self.client.get("/codereview/", {"search": "Test"})
        self.assertEqual(response.status_code, 200)

    def test_invalid_post_returns_404(self):
        response = self.client.get("/posts/99999/")
        self.assertEqual(response.status_code, 404)

    def test_health_endpoint_returns_db_info(self):
        response = self.client.get("/health/")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["status"], "ok")
        self.assertGreaterEqual(payload["posts"], 1)
