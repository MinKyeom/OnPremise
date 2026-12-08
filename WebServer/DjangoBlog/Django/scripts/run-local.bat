@echo off
setlocal
cd /d "%~dp0.."

set "DJANGO_SETTINGS_MODULE=config.settings.local"
set "DJANGO_ENV=local"
set "SECRET_KEY=local-dev-secret-key"
set "DEBUG=True"
set "ALLOWED_HOSTS=localhost,127.0.0.1,testserver"
set "DATABASE_PATH=%CD%\mkblog-db.sqlite3"
set "MEDIA_ROOT=%CD%\mkblog-media"
set "DATA_DIR=%CD%"
set "CSRF_TRUSTED_ORIGINS=http://localhost:8000,http://127.0.0.1:8000"

echo DB     : %DATABASE_PATH%
echo MEDIA  : %MEDIA_ROOT%
echo URL    : http://127.0.0.1:8000/
echo Health : http://127.0.0.1:8000/health/
echo.

cd Blog
python manage.py migrate --noinput
python manage.py runserver 0.0.0.0:8000