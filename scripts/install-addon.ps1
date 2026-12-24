[CmdletBinding()]
param(
  [string]$WowPath,
  [string]$AddOnsPath,
  [switch]$Zip
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$AddonSource = Join-Path $RepoRoot "addon\HearthAndTrail"

if (-not (Test-Path (Join-Path $AddonSource "HearthAndTrail.toc"))) {
  throw "Could not find HearthAndTrail.toc at $AddonSource"
}

$AddonFiles = Get-ChildItem -Path $AddonSource -Recurse -File | Where-Object {
  ($_.Extension -eq ".toc" -or $_.Extension -eq ".lua" -or $_.Extension -eq ".xml") -and
  $_.Name -ne "README.md"
}

if ($Zip) {
  $DistDir = Join-Path $RepoRoot "dist"
  $ZipPath = Join-Path $DistDir "HearthAndTrail.zip"
  $StageRoot = Join-Path $env:TEMP ("hearth-and-trail-stage-" + [Guid]::NewGuid().ToString("N"))
  $StageAddonDir = Join-Path $StageRoot "HearthAndTrail"

  try {
    New-Item -ItemType Directory -Path $DistDir -Force | Out-Null
    New-Item -ItemType Directory -Path $StageAddonDir -Force | Out-Null

    foreach ($file in $AddonFiles) {
      $relPath = $file.FullName.Substring($AddonSource.Length).TrimStart('\', '/')
      $destPath = Join-Path $StageAddonDir $relPath
      $destDir = Split-Path -Parent $destPath
      if (-not (Test-Path -LiteralPath $destDir)) {
        New-Item -ItemType Directory -Path $destDir -Force | Out-Null
      }
      Copy-Item -Path $file.FullName -Destination $destPath -Force
    }

    $LicensePath = Join-Path $RepoRoot "LICENSE"
    if (Test-Path -LiteralPath $LicensePath) {
      Copy-Item -Path $LicensePath -Destination (Join-Path $StageAddonDir "LICENSE") -Force
    }

    if (Test-Path $ZipPath) {
      Remove-Item -Path $ZipPath -Force
    }

    Compress-Archive -Path $StageAddonDir -DestinationPath $ZipPath -CompressionLevel Optimal
    Write-Host "Packaged HearthAndTrail addon zip to: $ZipPath"

    $WebPublicDownloads = Join-Path $RepoRoot "apps\web\public\downloads"
    if (Test-Path (Join-Path $RepoRoot "apps\web\public")) {
      New-Item -ItemType Directory -Path $WebPublicDownloads -Force | Out-Null
      $WebZipPath = Join-Path $WebPublicDownloads "HearthAndTrail.zip"
      Copy-Item -Path $ZipPath -Destination $WebZipPath -Force
      Write-Host "Synced web download archive to: $WebZipPath"
    }
  }
  finally {
    if (Test-Path $StageRoot) {
      Remove-Item -Path $StageRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
  }
  return
}

$TargetAddOnsDir = $null

if ($AddOnsPath) {
  $TargetAddOnsDir = $AddOnsPath
} elseif ($WowPath) {
  $ForeverCandidate = Join-Path $WowPath "_forever_\Interface\AddOns"
  if (Test-Path (Join-Path $WowPath "_forever_")) {
    $TargetAddOnsDir = $ForeverCandidate
  } else {
    $TargetAddOnsDir = Join-Path $WowPath "Interface\AddOns"
  }
} else {
  $CandidateRoots = @(
    "C:\Program Files (x86)\World of Warcraft",
    "C:\Program Files\World of Warcraft",
    "C:\World of Warcraft",
    "D:\World of Warcraft",
    "D:\Games\World of Warcraft",
    "E:\World of Warcraft",
    "E:\Games\World of Warcraft",
    "F:\World of Warcraft",
    "F:\Games\World of Warcraft",
    "G:\World of Warcraft",
    "G:\Games\World of Warcraft"
  )

  foreach ($root in $CandidateRoots) {
    $driveRoot = [System.IO.Path]::GetPathRoot($root)
    if (-not (Test-Path -LiteralPath $driveRoot)) {
      continue
    }
    $foreverDir = [System.IO.Path]::Combine($root, "_forever_")
    if (Test-Path -LiteralPath $foreverDir) {
      $TargetAddOnsDir = [System.IO.Path]::Combine($foreverDir, "Interface", "AddOns")
      break
    }
  }
}

if (-not $TargetAddOnsDir) {
  throw "Could not auto-detect a WoW _forever_ installation. Pass -WowPath '<path to World of Warcraft>' or -AddOnsPath '<path to AddOns>', or run with -Zip to build dist\HearthAndTrail.zip."
}

$InstallDest = Join-Path $TargetAddOnsDir "HearthAndTrail"
New-Item -ItemType Directory -Path $InstallDest -Force | Out-Null

foreach ($file in $AddonFiles) {
  $relPath = $file.FullName.Substring($AddonSource.Length).TrimStart('\', '/')
  $destPath = Join-Path $InstallDest $relPath
  $destDir = Split-Path -Parent $destPath
  if (-not (Test-Path -LiteralPath $destDir)) {
    New-Item -ItemType Directory -Path $destDir -Force | Out-Null
  }
  Copy-Item -Path $file.FullName -Destination $destPath -Force
}

Write-Host "Installed HearthAndTrail ($($AddonFiles.Count) files) to: $InstallDest"
