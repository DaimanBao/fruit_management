# Nginx Load Balancer Demo

Run these three commands from the repository root in the same PowerShell session. The first opens two PowerShell windows for the Gateway instances; make sure backend services are running first.

1. Start Gateway instances on ports 3010 and 3011:

```powershell
$gatewayPath = (Resolve-Path .\backend\api-gateway).Path; $command3010 = "`$env:PORT='3010'; Set-Location '$gatewayPath'; npm run dev"; $command3011 = "`$env:PORT='3011'; Set-Location '$gatewayPath'; npm run dev"; Start-Process powershell.exe -ArgumentList @('-NoExit', '-Command', $command3010); Start-Process powershell.exe -ArgumentList @('-NoExit', '-Command', $command3011); docker compose up -d nginx-lb
```

2. Send health requests and inspect the Nginx access log's `upstream=` field to see both Gateway addresses:

```powershell
1..20 | ForEach-Object { (Invoke-WebRequest http://localhost:8080/health -TimeoutSec 10).StatusCode }; docker compose logs --tail 20 nginx-lb
```

3. Stop the Gateway process listening on port 3010, then verify requests continue through the remaining instance:

```powershell
Get-NetTCPConnection -LocalPort 3010 -State Listen | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ }; 1..10 | ForEach-Object { (Invoke-WebRequest http://localhost:8080/health -TimeoutSec 10).StatusCode }
```
