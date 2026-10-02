$ErrorActionPreference = "Stop"
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$webEnvironment = Join-Path $repositoryRoot "apps\web\.env.local"
$legacyEnvironment = Join-Path $repositoryRoot "services\correction-api\.env"

function Get-EnvFileValue {
  param([string]$Path, [string]$Name)
  if (-not (Test-Path -LiteralPath $Path)) { return $null }
  $line = Get-Content -LiteralPath $Path |
    Where-Object { $_ -match "^\s*$Name=" } |
    Select-Object -First 1
  if (-not $line) { return $null }
  return (($line -replace "^\s*$Name=", "").Trim().Trim('"').Trim("'"))
}

if (-not $env:OPENAI_API_KEY) {
  $env:OPENAI_API_KEY = Get-EnvFileValue -Path $webEnvironment -Name "OPENAI_API_KEY"
  if (-not $env:OPENAI_API_KEY) {
    # Keep the existing ignored key usable during transition without printing or copying it.
    $env:OPENAI_API_KEY = Get-EnvFileValue -Path $legacyEnvironment -Name "OPENAI_API_KEY"
  }
}
if (-not $env:OPENAI_MODEL) {
  $env:OPENAI_MODEL = Get-EnvFileValue -Path $webEnvironment -Name "OPENAI_MODEL"
  if (-not $env:OPENAI_MODEL) {
    $env:OPENAI_MODEL = Get-EnvFileValue -Path $legacyEnvironment -Name "OPENAI_MODEL"
  }
}

Push-Location $repositoryRoot
try {
  & pnpm --filter @corrige-plus/web dev
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
