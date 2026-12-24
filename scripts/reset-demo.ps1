Set-Location (Split-Path $PSScriptRoot -Parent)
$port=(Get-Content .env | Where-Object {$_ -match '^APP_PORT='}).Split('=')[1]
$base="http://127.0.0.1:$port/api"
if ((Read-Host 'Type RESET to clear synthetic decisions, reports and simulations') -ne 'RESET') {return}
Invoke-RestMethod "$base/login" -Method Post -Body '{}' -ContentType application/json -Headers @{'x-suite'='local'} -SessionVariable demoSession
$user=Invoke-RestMethod "$base/session" -WebSession $demoSession
if ($user.scope -ne 'demo') {throw 'No demo session'}
Invoke-RestMethod "$base/reset" -Method Post -Body '{"id":"RESET"}' -ContentType application/json -Headers @{'x-csrf'=$user.csrf} -WebSession $demoSession
