Set-Location (Split-Path $PSScriptRoot -Parent)
foreach ($name in 'api','worker','web') {
 $path="data/$name.pid"
 if(Test-Path $path) {
 $idNumber=[int](Get-Content $path)
 $p=Get-CimInstance Win32_Process -Filter "ProcessId=$idNumber"
 if ($p -and $p.CommandLine -match 'apps.api.main:app|apps.worker.main|node_modules/next/dist/bin/next start') {
 Get-CimInstance Win32_Process -Filter "ParentProcessId=$idNumber" | Where-Object {$_.Name -eq 'python.exe' -and $_.CommandLine -match 'apps.api.main:app|apps.worker.main'} | ForEach-Object {Stop-Process -Id $_.ProcessId}
 Stop-Process -Id $idNumber -ErrorAction SilentlyContinue
 }
 }
}
.venv/Scripts/python scripts/postgres.py stop
