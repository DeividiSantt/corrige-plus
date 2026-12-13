param(
  [string]$NodePath = "C:\Users\janaina\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
)

$ErrorActionPreference = "Stop"
$repositoryRoot = Split-Path -Parent $PSScriptRoot
$webDirectory = Join-Path $repositoryRoot "apps\web"
$webEnvPath = Join-Path $webDirectory ".env.local"
$legacyEnvPath = Join-Path $repositoryRoot "services\correction-api\.env"

function Get-EnvFileValue {
  param(
    [string]$Path,
    [string]$Name
  )

  if (-not (Test-Path -LiteralPath $Path)) {
    return $null
  }

  $line = Get-Content -LiteralPath $Path |
    Where-Object { $_ -match "^\s*$Name=" } |
    Select-Object -First 1

  if (-not $line) {
    return $null
  }

  return ($line -replace "^\s*$Name=", "").Trim()
}

$occupiedPorts = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
  Where-Object { $_.LocalPort -eq 3000 }
if ($occupiedPorts) {
  $ports = ($occupiedPorts.LocalPort | Sort-Object -Unique) -join ", "
  throw "As portas $ports ja estao em uso. Encerre os servidores anteriores antes de iniciar o ambiente completo."
}

$configuredOpenAIKey = Get-EnvFileValue -Path $webEnvPath -Name "OPENAI_API_KEY"
if (-not $configuredOpenAIKey) {
  # Transitional fallback for the existing ignored local file. Never print or copy its secret.
  $configuredOpenAIKey = Get-EnvFileValue -Path $legacyEnvPath -Name "OPENAI_API_KEY"
}
if ($configuredOpenAIKey) { $env:OPENAI_API_KEY = $configuredOpenAIKey }
$configuredModel = Get-EnvFileValue -Path $webEnvPath -Name "OPENAI_MODEL"
if (-not $configuredModel) { $configuredModel = Get-EnvFileValue -Path $legacyEnvPath -Name "OPENAI_MODEL" }
if ($configuredModel) { $env:OPENAI_MODEL = $configuredModel }

function Start-DetachedCommand {
  param(
    [string]$WorkingDirectory,
    [string]$CommandLine
  )

  Push-Location $WorkingDirectory
  try {
    & "C:\Windows\System32\cmd.exe" /c $CommandLine | Out-Null
  } finally {
    Pop-Location
  }
}

$webCommand = 'start "" /b "' + $NodePath + '" ".\node_modules\next\dist\bin\next" dev --hostname 127.0.0.1 --port 3000'

Start-DetachedCommand -WorkingDirectory $webDirectory -CommandLine $webCommand

Write-Output "CORRIGE+ iniciado."
Write-Output "Web: http://127.0.0.1:3000"
Write-Output "Leitor OpenAI executado pelo servidor Next.js."
