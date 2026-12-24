param([switch]$BackendOnly,[switch]$Build)
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)
function Invoke-SuiteStep {
 param([string]$Program,[string[]]$Arguments)
 & $Program @Arguments
 if ($LASTEXITCODE -ne 0) { throw "Step failed: $Program" }
}
if (!(Test-Path .venv/Scripts/python.exe)) { Invoke-SuiteStep python @('-m','venv','.venv') }
$python = (Resolve-Path .venv/Scripts/python.exe).Path
if (!(Test-Path .venv/Lib/site-packages/langgraph)) {Invoke-SuiteStep $python @('-m','pip','install','-r','requirements-dev.txt')}
Invoke-SuiteStep $python @('scripts/configure.py','--native')
if (!(Test-Path apps/web/node_modules/next/package.json)) {Invoke-SuiteStep npm.cmd @('--prefix','apps/web','ci','--no-audit')}
Invoke-SuiteStep $python @('scripts/postgres.py')
Invoke-SuiteStep $python @('-m','alembic','upgrade','head')
$env:NEXT_TELEMETRY_DISABLED='1'
$apiPort=(Get-Content .env | Where-Object {$_ -match '^API_PORT='}).Split('=')[1]
$webPort=(Get-Content .env | Where-Object {$_ -match '^APP_PORT='}).Split('=')[1]
$env:API_ORIGIN="http://127.0.0.1:$apiPort"
if (!(Test-Path data/empty.txt)) { New-Item -ItemType File data/empty.txt | Out-Null }
function Start-SuiteProcess($Name,$Path,$Arguments,$Folder) {
 $pidFile="data/$Name.pid"
 if ((Test-Path $pidFile) -and (Get-Process -Id (Get-Content $pidFile) -ErrorAction SilentlyContinue)) {return}
 $process=Start-Process -FilePath $Path -ArgumentList $Arguments -WindowStyle Hidden -WorkingDirectory $Folder -RedirectStandardInput "data/empty.txt" -RedirectStandardOutput "data/$Name.log" -RedirectStandardError "data/$Name.err.log" -PassThru
 $process.Id | Set-Content $pidFile
}
Start-SuiteProcess 'api' $python "-m uvicorn apps.api.main:app --host 127.0.0.1 --port $apiPort" $PWD.Path
Start-SuiteProcess 'worker' $python '-m apps.worker.main' $PWD.Path
function Wait-SuiteReady([string]$Origin) {
 for ($attempt=0; $attempt -lt 180; $attempt++) {
  try {
   $ready=Invoke-RestMethod "$Origin/api/ready" -TimeoutSec 3
   if ($ready.worker -and $ready.database) {return}
  } catch {}
  Start-Sleep -Seconds 1
 }
 throw "Services did not become ready. Check data/*.err.log."
}
Wait-SuiteReady $env:API_ORIGIN
if (!$BackendOnly) {
 if ($Build -or !(Test-Path apps/web/.suite-build/BUILD_ID)) {Invoke-SuiteStep npm.cmd @('--prefix','apps/web','run','build')}
 Start-SuiteProcess 'web' (Get-Command node.exe).Source "node_modules/next/dist/bin/next start -H 127.0.0.1 -p $webPort" (Resolve-Path apps/web).Path
 Wait-SuiteReady "http://127.0.0.1:$webPort"
 Write-Output "Open http://127.0.0.1:$webPort/dashboard"
}
