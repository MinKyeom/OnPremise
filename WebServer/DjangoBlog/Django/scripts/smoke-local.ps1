# 로컬 스모크 테스트 (서버가 떠 있는 상태에서 실행)
# 사용: .\scripts\smoke-local.ps1

$Base = if ($args[0]) { $args[0] } else { "http://127.0.0.1:8000" }

$urls = @(
    "/",
    "/health/",
    "/posts/",
    "/posts/?search=python",
    "/itdiary/?search=test",
    "/codereview/?search=test",
    "/update/",
    "/posts/99999/"
)

Write-Host "Smoke test against $Base"
Write-Host ""

foreach ($path in $urls) {
    $url = "$Base$path"
    try {
        $res = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 15
        Write-Host ("{0,-40} {1}" -f $path, $res.StatusCode)
    } catch {
        $code = $_.Exception.Response.StatusCode.value__
        if ($code) {
            Write-Host ("{0,-40} {1}" -f $path, $code)
        } else {
            Write-Host ("{0,-40} ERROR {1}" -f $path, $_.Exception.Message)
        }
    }
}

Write-Host ""
Write-Host "Health payload:"
try {
    (Invoke-RestMethod -Uri "$Base/health/" -TimeoutSec 10) | ConvertTo-Json
} catch {
    Write-Host "health failed: $($_.Exception.Message)"
}
