param(
  [Parameter(Mandatory = $true)]
  [string]$Label,

  [Parameter(Mandatory = $true)]
  [string[]]$Files
)

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$safeLabel = ($Label -replace '[^a-zA-Z0-9_-]', '-').Trim('-')
if (-not $safeLabel) { $safeLabel = "backup" }

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupRel = "_backups\${timestamp}_${safeLabel}"
$backupDir = Join-Path $root $backupRel

New-Item -ItemType Directory -Force -Path $backupDir | Out-Null

$copied = @()
foreach ($file in $Files) {
  $cleanRel = $file -replace '^[.\\/]+', ''
  $srcPath = Join-Path $root $cleanRel
  if (-not (Test-Path $srcPath)) {
    Write-Warning "File tidak ditemukan (dilewati): $cleanRel"
    continue
  }

  $dstPath = Join-Path $backupDir $cleanRel
  $dstParent = Split-Path -Parent $dstPath
  New-Item -ItemType Directory -Force -Path $dstParent | Out-Null
  Copy-Item -Force $srcPath $dstPath
  $copied += $cleanRel
}

$bt = [char]96
$fence = "$bt$bt$bt"
$nowStr = Get-Date -Format "yyyy-MM-dd HH:mm:ss"

$manifestLines = @(
  "# Backup Manifest - $safeLabel",
  "",
  "- **Waktu:** $nowStr",
  "- **Folder:** $bt$backupRel$bt",
  "- **Jumlah File:** $($copied.Count)",
  "",
  "## Daftar File yang Di-backup",
  ""
)
foreach ($c in $copied) {
  $manifestLines += "- $bt$c$bt"
}
$manifestLines += @(
  "",
  "## Cara Restore Cepat",
  "${fence}powershell",
  "powershell -ExecutionPolicy Bypass -File .\scripts\restore-backup.ps1 -BackupDir `"$backupRel`"",
  "${fence}"
)

Set-Content -Path (Join-Path $backupDir "MANIFEST.md") -Value ($manifestLines -join "`r`n") -Encoding UTF8

Write-Output "BACKUP_CREATED=$backupRel"
Write-Output "FILES_COUNT=$($copied.Count)"
