# GiroRápido — Execução local simplificada (Backend Python + SQLite + Frontend React)

$ErrorActionPreference = "Stop"
if (Test-Path "C:\Program Files\nodejs") {
    $env:PATH = "C:\Program Files\nodejs;" + $env:PATH
}
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $root "apps\backend"
$frontendDir = Join-Path $root "apps\frontend"

# Encontra Python 3.11+ funcional
$pythonExe = @(
    "C:\Users\deand\AppData\Local\Python\bin\python3.11.exe",
    "C:\Users\deand\AppData\Local\Python\bin\python3.14.exe",
    "python3",
    "python"
) | Where-Object { Test-Path $_ -ErrorAction SilentlyContinue } | Select-Object -First 1

if (-not $pythonExe) {
    $pythonExe = "python"
}

Write-Host "Iniciando Backend + Motor KDD/KNN/K-Means na porta 8080..." -ForegroundColor Green
$backendProc = Start-Process -FilePath $pythonExe -ArgumentList "server.py" -WorkingDirectory $backendDir -PassThru

try {
    $npmCmd = Get-Command npm -ErrorAction SilentlyContinue
    if ($npmCmd) {
        if (-not (Test-Path (Join-Path $frontendDir "node_modules"))) {
            Write-Host "Instalando dependências do Frontend (primeira vez)..." -ForegroundColor Yellow
            Push-Location $frontendDir
            npm install
            Pop-Location
        }
        Write-Host "Iniciando Frontend React/Vite em http://localhost:5173 ..." -ForegroundColor Green
        Push-Location $frontendDir
        npm run dev
        Pop-Location
    } else {
        Write-Host ""
        Write-Host "Backend rodando em http://localhost:8080" -ForegroundColor Cyan
        Write-Host "Node.js não encontrado no PATH. Instale o Node.js LTS e rode:" -ForegroundColor Yellow
        Write-Host "  cd apps\frontend; npm install; npm run dev"
        Write-Host "Pressione Ctrl+C para encerrar o backend."
        Wait-Process -Id $backendProc.Id
    }
} finally {
    if ($backendProc -and -not $backendProc.HasExited) {
        Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    }
}
