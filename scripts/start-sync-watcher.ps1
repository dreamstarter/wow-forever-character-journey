[CmdletBinding()]
param(
  [string]$WowDir,
  [string]$Token,
  [string]$ApiUrl,
  [switch]$Once,
  [switch]$DryRun,
  [switch]$NoScreenshots
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$env:PATH = "$env:APPDATA\npm;$env:PATH"

$ArgsList = @()

if ($WowDir) {
  $ArgsList += @("--wow-dir", $WowDir)
}
if ($Token) {
  $ArgsList += @("--token", $Token)
}
if ($ApiUrl) {
  $ArgsList += @("--api-url", $ApiUrl)
}
if ($Once) {
  $ArgsList += "--once"
}
if ($DryRun) {
  $ArgsList += "--dry-run"
}
if ($NoScreenshots) {
  $ArgsList += "--no-screenshots"
}

Push-Location $RepoRoot
try {
  pnpm --filter @hearth-and-trail/sync-watcher start -- @ArgsList
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
}
finally {
  Pop-Location
}
