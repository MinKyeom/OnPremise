# 로컬에서 Docker 없이 Django 서버 실행 (Windows PowerShell)
# 사용: .\scripts\run-local.ps1

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Blog = Join-Path $Root "Blog"
$Db = Join-Path $Root "mkblog-db.sqlite3"
$Media = Join-Path $Root "mkblog-media"

if (-not (Test-Path $Db)) {
    Write-Error "DB not found: $Db"
}

Set-Location $Blog

$env:DJANGO_SETTINGS_MODULE = "config.settings.local"
$env:DJANGO_ENV = "local"
$env:SECRET_KEY = if ($env:SECRET_KEY) { $env:SECRET_KEY } else { "local-dev-secret-key" }
$env:DEBUG = "True"
$env:ALLOWED_HOSTS = "localhost,127.0.0.1,testserver"
$env:DATABASE_PATH = $Db
$env:MEDIA_ROOT = $Media
$env:DATA_DIR = $Root
$env:CSRF_TRUSTED_ORIGINS = "http://localhost:8000,http://127.0.0.1:8000"

Write-Host "DB     : $env:DATABASE_PATH"
Write-Host "MEDIA  : $env:MEDIA_ROOT"
Write-Host "URL    : http://127.0.0.1:8000/"
Write-Host "Health : http://127.0.0.1:8000/health/"
Write-Host ""

python manage.py migrate --noinput
python manage.py runserver 0.0.0.0:8000
