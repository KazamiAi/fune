$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $projectRoot

$port = 8091
$server = Join-Path $projectRoot "build-simple\mass_navigation_simple_server.exe"
$buildDir = Join-Path $projectRoot "build-simple"

$env:MASS_DB_HOST = "127.0.0.1"
$env:MASS_DB_PORT = "3306"
$env:MASS_DB_NAME = "mass_navigation"
$env:MASS_DB_USER = "root"
$env:MASS_MYSQL_LIB = "D:\mysql\MySQL Server 8.0\lib\libmysql.dll"
$env:PATH = "D:\mysql\MySQL Server 8.0\bin;D:\mysql\MySQL Server 8.0\lib;$env:PATH"

if (-not (Test-Path $server)) {
    Write-Host "未找到服务程序，正在尝试自动构建..." -ForegroundColor Yellow
    try {
        if (-not (Test-Path $buildDir)) {
            & cmake -S $projectRoot -B $buildDir -G "MinGW Makefiles"
            if ($LASTEXITCODE -ne 0) {
                throw "CMake 配置失败。"
            }
        }

        & cmake --build $buildDir
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path $server)) {
            throw "CMake 构建失败。"
        }
    } catch {
        Write-Host "自动构建失败：$($_.Exception.Message)" -ForegroundColor Red
        Write-Host "请先在项目根目录执行：" -ForegroundColor Yellow
        Write-Host "  cmake -S . -B build-simple -G `"MinGW Makefiles`"" -ForegroundColor Yellow
        Write-Host "  cmake --build build-simple" -ForegroundColor Yellow
        pause
        exit 1
    }
}

$listening = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if (-not $listening) {
    Start-Process -FilePath $server -ArgumentList "$port" -WorkingDirectory $projectRoot -WindowStyle Hidden
    Start-Sleep -Seconds 1
}

$url = "http://localhost:$port/"
Start-Process $url

Write-Host "智能船舶航行态势系统已启动：" -ForegroundColor Green
Write-Host $url
Write-Host ""
Write-Host "演示账号："
Write-Host "  值班驾驶员：oow / 123456"
Write-Host "  船长：captain / 123456"
Write-Host "  航海技术员：tech / 123456"
Write-Host ""
Write-Host "关闭此窗口不会关闭后台服务。如需停止，可在任务管理器结束 mass_navigation_simple_server.exe。"
pause
