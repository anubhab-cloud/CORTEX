param([string]$Image = 'cortex-api:phase8-local')

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$suffix = [Guid]::NewGuid().ToString('N').Substring(0, 10)
$networkName = "cortex-smoke-$suffix"
$databaseName = "cortex-db-$suffix"
$apiName = "cortex-api-$suffix"
$networkCreated = $false
$databaseCreated = $false
$apiCreated = $false

function Wait-CortexSmokeCheck {
    param([scriptblock]$Check)
    for ($attempt=0; $attempt -lt 30; $attempt++) {
        try { & $Check; return } catch { Start-Sleep -Seconds 1 }
    }
    throw 'Local container smoke check timed out.'
}

try {
    docker network create --internal $networkName | Out-Null
    $networkCreated = $true
    docker run -d --name $databaseName --network $networkName --tmpfs '/var/lib/postgresql:rw,size=256m' -e POSTGRES_DB=cortex -e POSTGRES_USER=cortex -e POSTGRES_PASSWORD=synthetic-smoke-only postgres:19.0 | Out-Null
    $databaseCreated = $true
    Wait-CortexSmokeCheck { docker exec $databaseName pg_isready -h 127.0.0.1 -U cortex -d cortex | Out-Null }
    $dsn = "postgresql+psycopg://cortex:synthetic-smoke-only@${databaseName}:5432/cortex"
    $apiEnv = @('--network',$networkName,'--read-only','--tmpfs','/tmp:rw,noexec,nosuid,size=64m','--cap-drop','ALL','--security-opt','no-new-privileges:true',
        '-e','APP_ENV=production','-e','CORS_ALLOWED_ORIGINS=https://demo.example.test','-e',"DATABASE_URL=$dsn")
    docker run --rm @apiEnv $Image /app/.venv/bin/alembic upgrade head
    docker run -d --name $apiName @apiEnv $Image | Out-Null
    $apiCreated = $true
    Wait-CortexSmokeCheck { docker exec $apiName python -c @'
from urllib.error import URLError
from urllib.request import urlopen
try:
    with urlopen("http://127.0.0.1:8000/api/v1/ready", timeout=2) as response:
        raise SystemExit(0 if response.status == 200 else 1)
except (URLError, TimeoutError):
    raise SystemExit(1) from None
'@ }
    docker exec $apiName python -c @'
from os import geteuid
from urllib.error import HTTPError
from urllib.request import Request, urlopen
root = "http://127.0.0.1:8000"
assert geteuid() == 10001
assert urlopen(root + "/health").status == 200
request = Request(root + "/api/v1/ready", headers={"Origin": "https://demo.example.test"})
with urlopen(request) as response:
    assert response.headers["Access-Control-Allow-Origin"] == "https://demo.example.test"
    assert response.headers["X-Content-Type-Options"] == "nosniff"
try:
    urlopen(root + "/openapi.json")
except HTTPError as exc:
    assert exc.code == 404
else:
    raise AssertionError("OpenAPI must be closed in production")
print("Container smoke passed: non-root, PostgreSQL readiness, HTTPS-origin CORS, closed schema.")
'@
} finally {
    $PSNativeCommandUseErrorActionPreference = $false
    if ($apiCreated) { docker rm -f $apiName | Out-Null }
    if ($databaseCreated) { docker rm -f $databaseName | Out-Null }
    if ($networkCreated) { docker network rm $networkName | Out-Null }
}
