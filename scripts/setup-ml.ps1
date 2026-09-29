$ErrorActionPreference = "Stop"
$ProjectRoot = "D:\CurrencyAI"
$VenvPath = "D:\CurrencyAI.venv"
$TempPath = "D:\CurrencyAI.tmp"
$PipCachePath = "D:\CurrencyAI.pip-cache"

New-Item -ItemType Directory -Force -Path $TempPath, $PipCachePath | Out-Null
$env:TEMP = $TempPath
$env:TMP = $TempPath
$env:PIP_CACHE_DIR = $PipCachePath

if (-not (Test-Path $VenvPath)) { py -m venv $VenvPath }
& "$VenvPath\Scripts\Activate.ps1"
python -m pip install --upgrade pip
python -m pip install -r "$ProjectRoot\ml\requirements.txt"
Write-Host "ML environment ready at $VenvPath. TEMP/TMP changes applied only to this PowerShell process."
