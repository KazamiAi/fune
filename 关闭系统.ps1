param(
    [int]$Port = 8091,
    [switch]$StopMySql,
    [string]$MySqlServiceName = "MySQL80",
    [switch]$NoPause
)

$ErrorActionPreference = "Continue"

$targetProcessName = "mass_navigation_simple_server"

Write-Host "正在关闭智能船舶航行态势系统..." -ForegroundColor Cyan

$stopped = New-Object System.Collections.Generic.List[int]

$listeners = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
foreach ($listener in $listeners) {
    $process = Get-Process -Id $listener.OwningProcess -ErrorAction SilentlyContinue
    if ($process -and $process.ProcessName -eq $targetProcessName) {
        Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
        $stopped.Add($process.Id) | Out-Null
        Write-Host "已停止端口 $Port 上的服务进程：PID $($process.Id)" -ForegroundColor Green
    } elseif ($process) {
        Write-Host "端口 $Port 被其他进程占用，未停止：$($process.ProcessName) / PID $($process.Id)" -ForegroundColor Yellow
    }
}

$remainingServerProcesses = Get-Process -Name $targetProcessName -ErrorAction SilentlyContinue
foreach ($process in $remainingServerProcesses) {
    if (-not $stopped.Contains($process.Id)) {
        Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
        $stopped.Add($process.Id) | Out-Null
        Write-Host "已停止系统服务进程：PID $($process.Id)" -ForegroundColor Green
    }
}

Start-Sleep -Milliseconds 500

$stillListening = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
$stillRunning = Get-Process -Name $targetProcessName -ErrorAction SilentlyContinue

if (-not $stillListening -and -not $stillRunning) {
    Write-Host "系统已关闭。" -ForegroundColor Green
} else {
    Write-Host "仍检测到相关进程或端口监听，请检查任务管理器。" -ForegroundColor Yellow
}

if ($StopMySql) {
    Write-Host ""
    Write-Host "正在关闭 MySQL 服务：$MySqlServiceName ..." -ForegroundColor Cyan
    $service = Get-Service -Name $MySqlServiceName -ErrorAction SilentlyContinue

    if (-not $service) {
        Write-Host "未找到 MySQL 服务：$MySqlServiceName" -ForegroundColor Yellow
    } elseif ($service.Status -eq "Stopped") {
        Write-Host "MySQL 服务已经是关闭状态。" -ForegroundColor Green
    } else {
        try {
            Stop-Service -Name $MySqlServiceName -Force -ErrorAction Stop
            $service.WaitForStatus("Stopped", "00:00:15")
            Write-Host "MySQL 服务已关闭。" -ForegroundColor Green
        } catch {
            Write-Host "MySQL 服务关闭失败，可能需要管理员权限。" -ForegroundColor Yellow
            Write-Host $_.Exception.Message -ForegroundColor Yellow
        }
    }
}

if (-not $NoPause) {
    Write-Host ""
    Read-Host "按 Enter 键退出"
}
