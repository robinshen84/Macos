param(
    [int]$ApiPort = 8000,
    [int]$WebPort = 5173
)

Write-Host "[1/3] Setup backend venv & dependencies" -ForegroundColor Cyan
Push-Location "$PSScriptRoot\backend"
if (-not (Test-Path .\venv)) {
    python -m venv venv
}
./venv/Scripts/python -m pip install -U pip | Out-Null
./venv/Scripts/python -m pip install -r requirements.txt | Out-Null

Write-Host "[2/3] Start backend API on port $ApiPort" -ForegroundColor Cyan
Start-Process -FilePath ./venv/Scripts/python -ArgumentList "-m","uvicorn","app.main:app","--host","0.0.0.0","--port","$ApiPort","--reload" -WindowStyle Minimized
Pop-Location

Write-Host "[3/3] Start frontend dev server on port $WebPort" -ForegroundColor Cyan
Push-Location "$PSScriptRoot\frontend"
if (-not (Test-Path .\node_modules)) {
    npm install | Out-Null
}
npm run dev
Pop-Location


