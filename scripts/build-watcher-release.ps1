[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$WatcherDir = Join-Path $RepoRoot "apps\sync-watcher"
$WatcherDist = Join-Path $WatcherDir "dist"
$AddonSource = Join-Path $RepoRoot "addon\HearthAndTrail"
$ReleaseRoot = Join-Path $RepoRoot "dist\watcher-release\HearthAndTrail-SyncWatcher"
$ReleaseZip = Join-Path $RepoRoot "dist\HearthAndTrail-SyncWatcher-win64.zip"

$env:PATH = "$env:APPDATA\npm;$env:PATH"

if (-not (Test-Path (Join-Path $AddonSource "HearthAndTrail.toc"))) {
  throw "Could not find HearthAndTrail.toc at $AddonSource"
}

Write-Host "1/5 Bundling @hearth-and-trail/sync-watcher..."
New-Item -ItemType Directory -Path $WatcherDist -Force | Out-Null
Push-Location $RepoRoot
try {
  pnpm --filter @hearth-and-trail/sync-watcher bundle
  if ($LASTEXITCODE -ne 0) {
    throw "esbuild bundle failed with exit code $LASTEXITCODE"
  }
}
finally {
  Pop-Location
}

Write-Host "2/5 Building Node Single Executable Application (SEA) blob..."
$SeaConfigPath = Join-Path $WatcherDist "sea-config.json"
$SeaConfigJson = @{
  main = "watcher.cjs"
  output = "sea-prep.blob"
  disableExperimentalSEAWarning = $true
  useCodeCache = $false
} | ConvertTo-Json -Depth 3

Set-Content -Path $SeaConfigPath -Value $SeaConfigJson -Encoding UTF8

Push-Location $WatcherDist
try {
  node --experimental-sea-config $SeaConfigPath
  if ($LASTEXITCODE -ne 0) {
    throw "node --experimental-sea-config failed with exit code $LASTEXITCODE"
  }
}
finally {
  Pop-Location
}

$NodeExe = (Get-Command node).Source
if (-not $NodeExe -or -not (Test-Path $NodeExe)) {
  throw "Could not locate node.exe"
}

Write-Host "3/5 Preparing standalone HearthAndTrail-SyncWatcher.exe..."
if (Test-Path $ReleaseRoot) {
  Remove-Item -Path $ReleaseRoot -Recurse -Force
}
New-Item -ItemType Directory -Path $ReleaseRoot -Force | Out-Null

$OutExe = Join-Path $ReleaseRoot "HearthAndTrail-SyncWatcher.exe"
Copy-Item -Path $NodeExe -Destination $OutExe -Force

$SeaBlob = Join-Path $WatcherDist "sea-prep.blob"
$PostjectBin = Join-Path $RepoRoot "node_modules\.bin\postject.cmd"
if (-not (Test-Path $PostjectBin)) {
  $PostjectBin = Join-Path $WatcherDir "node_modules\.bin\postject.cmd"
}

if (Test-Path $PostjectBin) {
  & $PostjectBin $OutExe NODE_SEA_BLOB $SeaBlob --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2 --overwrite
} else {
  npx --yes postject $OutExe NODE_SEA_BLOB $SeaBlob --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2 --overwrite
}

if ($LASTEXITCODE -ne 0) {
  throw "postject injection failed with exit code $LASTEXITCODE"
}

Write-Host "4/5 Bundling HearthAndTrail WoW addon and player helpers..."
$OutAddonDir = Join-Path $ReleaseRoot "HearthAndTrail"
New-Item -ItemType Directory -Path $OutAddonDir -Force | Out-Null
Get-ChildItem -Path $AddonSource -Recurse -File | Where-Object {
  $_.Extension -eq ".toc" -or $_.Extension -eq ".lua"
} | ForEach-Object {
  $RelativePath = $_.FullName.Substring($AddonSource.Length).TrimStart('\', '/')
  $DestPath = Join-Path $OutAddonDir $RelativePath
  $DestParent = Split-Path -Path $DestPath -Parent
  if (-not (Test-Path $DestParent)) {
    New-Item -ItemType Directory -Path $DestParent -Force | Out-Null
  }
  Copy-Item -Path $_.FullName -Destination $DestPath -Force
}

$ConfigureBat = @"
@echo off
"%~dp0HearthAndTrail-SyncWatcher.exe" --setup
pause
"@
Set-Content -Path (Join-Path $ReleaseRoot "Configure-Watcher.bat") -Value $ConfigureBat -Encoding ASCII

$InstallAddonBat = @"
@echo off
"%~dp0HearthAndTrail-SyncWatcher.exe" --install-addon
pause
"@
Set-Content -Path (Join-Path $ReleaseRoot "Install-Addon.bat") -Value $InstallAddonBat -Encoding ASCII

$RestoreBackupBat = @"
@echo off
"%~dp0HearthAndTrail-SyncWatcher.exe" --restore-latest
pause
"@
Set-Content -Path (Join-Path $ReleaseRoot "Restore-Latest-Backup.bat") -Value $RestoreBackupBat -Encoding ASCII

$ReadmeTxt = @"
Hearth and Trail — Windows Background Sync Watcher (Standalone)
===============================================================

No Node.js, Git, or developer tools required.

Quick Start (3 Steps):
1. Extract this entire folder somewhere permanent (for example:
   Documents\HearthAndTrail-SyncWatcher).
2. Double-click HearthAndTrail-SyncWatcher.exe.
   On first run, the Setup Wizard lets you:
   - Pick your World of Warcraft (_forever_) folder on any drive
   - Choose where to keep 10 rolling .bak SavedVariables backups
   - Paste your Personal Sync Token (from https://hearth-and-trail.vercel.app/settings)
   - Automatically install the bundled HearthAndTrail WoW addon
   - Optionally start automatically when Windows starts
3. Leave HearthAndTrail-SyncWatcher running while you play WoW: Forever.
   Every /reload or logout automatically backs up and uploads your progress.

Re-run Setup anytime:
  Double-click Configure-Watcher.bat

Update only the WoW Addon anytime:
  Double-click Install-Addon.bat

Recover from a SavedVariables cold-start reset:
  Close WoW: Forever first, then double-click Restore-Latest-Backup.bat
  (or in PowerShell run: .\HearthAndTrail-SyncWatcher.exe --restore-latest)
"@
Set-Content -Path (Join-Path $ReleaseRoot "README.txt") -Value $ReadmeTxt -Encoding UTF8

Write-Host "5/5 Creating release archive $ReleaseZip..."
if (Test-Path $ReleaseZip) {
  Remove-Item -Path $ReleaseZip -Force
}
Compress-Archive -Path $ReleaseRoot -DestinationPath $ReleaseZip -CompressionLevel Optimal
Write-Host "Built standalone release package: $ReleaseZip ($((Get-Item $ReleaseZip).Length) bytes)"
