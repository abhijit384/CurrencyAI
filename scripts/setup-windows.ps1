$ErrorActionPreference = "Stop"
$ProjectRoot = "D:\CurrencyAI"
$NpmCache = "D:\CurrencyAI.npm-cache"
$TempPath = "D:\CurrencyAI.tmp"
New-Item -ItemType Directory -Force -Path $NpmCache, $TempPath | Out-Null
$env:npm_config_cache = $NpmCache
$env:TEMP = $TempPath
$env:TMP = $TempPath

foreach ($Project in @("SERVER", "web")) {
  Set-Location "$ProjectRoot\$Project"
  npm install
}

Set-Location "$ProjectRoot\mobile"
flutter pub get
Write-Host "Backend, website, and Flutter dependencies installed. Cache/TEMP changes apply only to this PowerShell process."