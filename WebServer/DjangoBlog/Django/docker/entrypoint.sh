#!/bin/bash
set -e

cd /app

echo "=== migrate ==="
python manage.py migrate --noinput

echo "=== db check ==="
python manage.py shell <<'PY'
from django.db import connection
from pathlib import Path
from blog.models import Post, IT_Diary, code_review, Update_note

db_path = Path(connection.settings_dict["NAME"])
print(f"Database path: {db_path}")
print(f"Database exists: {db_path.exists()}")
print(f"Database size (bytes): {db_path.stat().st_size if db_path.exists() else 0}")

with connection.cursor() as cursor:
    cursor.execute("PRAGMA journal_mode=WAL;")
    print(f"SQLite journal_mode: {cursor.fetchone()[0]}")

print(f"Posts: {Post.objects.count()}")
print(f"IT_Diary: {IT_Diary.objects.count()}")
print(f"code_review: {code_review.objects.count()}")
print(f"Update_note: {Update_note.objects.count()}")
PY

STATIC_SENTINEL="/app/staticfiles/.collectstatic-done"
if [ "${COLLECT_STATIC:-true}" = "true" ] && [ ! -f "$STATIC_SENTINEL" ]; then
  echo "=== collectstatic ==="
  python manage.py collectstatic --noinput
  touch "$STATIC_SENTINEL"
fi

if [ "$#" -eq 0 ]; then
  set -- gunicorn config.wsgi:application \
    --bind 0.0.0.0:8000 \
    --workers "${GUNICORN_WORKERS:-1}" \
    --threads "${GUNICORN_THREADS:-2}" \
    --timeout "${GUNICORN_TIMEOUT:-120}" \
    --max-requests "${GUNICORN_MAX_REQUESTS:-500}" \
    --max-requests-jitter 50 \
    --worker-tmp-dir /tmp \
    --access-logfile - \
    --error-logfile -
fi

echo "=== starting: $* ==="
exec "$@"
