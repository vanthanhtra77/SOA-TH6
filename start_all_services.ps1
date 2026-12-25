# ==============================================================================
# SOA TH6 - Khởi chạy toàn bộ 5 dịch vụ trong Hệ Sinh Thái SOA
#   1. Auth Service      (TH2): http://127.0.0.1:8000
#   2. Product Service   (TH3): http://127.0.0.1:8001
#   3. Order Service     (TH4): http://127.0.0.1:8002
#   4. Reporting Service (TH5): http://127.0.0.1:8003
#   5. Sales Client + Swagger (TH6): http://127.0.0.1:8004
# ==============================================================================

Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "  KHOI CHAY HE SINH THAI SOA - BAI THUC HANH SO 6 (5 SERVICES)   " -ForegroundColor Green
Write-Host "=================================================================" -ForegroundColor Cyan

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
    throw "Khong tim thay php.exe. Hay them PHP vao PATH hoac cai Herd/XAMPP."
}

function Check-Port ($port) {
    $conn = Test-NetConnection -ComputerName 127.0.0.1 -Port $port -WarningAction SilentlyContinue
    return $conn.TcpTestSucceeded
}

$phpExe = Resolve-PhpBinary
Write-Host "[INFO] Su dung PHP: $phpExe" -ForegroundColor Gray

$services = @(
    @{ Name = "AUTH SERVICE (TH2)";      Port = 8000; Dir = "D:\SOA\th2\SOATh2-main\SOATh2-main"; Color = "Green" },
    @{ Name = "PRODUCT SERVICE (TH3)";   Port = 8001; Dir = "D:\SOA\TH3";                         Color = "Cyan" },
    @{ Name = "ORDER SERVICE (TH4)";     Port = 8002; Dir = "D:\SOA\TH4";                         Color = "Magenta" },
    @{ Name = "REPORTING SERVICE (TH5)"; Port = 8003; Dir = "D:\SOA\TH5";                         Color = "Blue" },
    @{ Name = "SALES CLIENT (TH6)";      Port = 8004; Dir = "D:\SOA\TH6";                         Color = "Yellow" }
)

foreach ($svc in $services) {
    if (Check-Port $svc.Port) {
        Write-Host "[OK] Port $($svc.Port) ($($svc.Name)) da dang chay." -ForegroundColor Green
    } else {
        Write-Host "[>>] Dang khoi dong $($svc.Name) tren port $($svc.Port)..." -ForegroundColor Yellow
        $cmdLine = "Set-Location '$($svc.Dir)'; Write-Host '=== $($svc.Name) (PORT $($svc.Port)) ===' -ForegroundColor $($svc.Color); & '$phpExe' -S 127.0.0.1:$($svc.Port) -t public"
        Start-Process powershell -ArgumentList "-NoExit", "-Command", $cmdLine
        Start-Sleep -Seconds 1
    }
}

Write-Host "`n--- KIEM TRA KET NOI TOAN HE THONG ---" -ForegroundColor Cyan
Start-Sleep -Seconds 2

foreach ($svc in $services) {
    if (Check-Port $svc.Port) {
        Write-Host "  -> Port $($svc.Port) ($($svc.Name)): [HOAT DONG]" -ForegroundColor Green
    } else {
        Write-Host "  -> Port $($svc.Port) ($($svc.Name)): [CHUA SAN SANG]" -ForegroundColor Red
    }
}

Write-Host "`n=== SAN SANG KIEM THU BAI THUC HANH SO 6 ===" -ForegroundColor Green
Write-Host "  Web Client TH6:  http://127.0.0.1:8004" -ForegroundColor Yellow
Write-Host "  Swagger UI TH6:  http://127.0.0.1:8004/swagger.html" -ForegroundColor Yellow
Write-Host "  Postman E2E:     D:\SOA\TH6\postman\SOA-TH6-Workflow.postman_collection.json" -ForegroundColor Gray
Write-Host "  Tai khoan mau:   student / 123456" -ForegroundColor Gray
