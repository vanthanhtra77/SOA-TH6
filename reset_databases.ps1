# ==============================================================================
# SOA TH6 - Reset sạch dữ liệu mẫu cho TH3, TH4, TH5 trước khi demo/bảo vệ
# ==============================================================================

function Resolve-PhpBinary {
    $cmd = Get-Command php -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    $candidates = @(
        "$env:USERPROFILE\.config\herd-lite\bin\php.exe",
        "$env:USERPROFILE\.config\herd\bin\php.exe",
        "C:\xampp\php\php.exe",
        "C:\php\php.exe"
    )
    foreach ($p in $candidates) {
        if (Test-Path $p) { return $p }
    }
    throw "Khong tim thay php.exe."
}

$phpExe = Resolve-PhpBinary
Write-Host "Su dung PHP: $phpExe" -ForegroundColor Gray

foreach ($dir in @("D:\SOA\TH3", "D:\SOA\TH4", "D:\SOA\TH5")) {
    Write-Host "`n[>>] Dang migrate:fresh --seed tai $dir ..." -ForegroundColor Cyan
    Push-Location $dir
    & $phpExe artisan migrate:fresh --seed --force
    Pop-Location
}

Write-Host "`n[OK] Da reset sach du lieu mau cho TH3, TH4, TH5!" -ForegroundColor Green
