param(
  [Parameter(Mandatory = $true)]
  [string]$BackupDir
)

$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$fullBackup = if ([System.IO.Path]::IsPathRooted($BackupDir)) { $BackupDir } else { Join-Path $root $BackupDir }

if (-not (Test-Path $fullBackup)) {
  Write-Error "Folder backup tidak ditemukan: $fullBackup"
  exit 1
}

$files = Get-ChildItem -Path $fullBackup -Recurse -File | Where-Object { $_.Name -ne "MANIFEST.md" }
$restored = 0

foreach ($f in $files) {
  $rel = $f.FullName.Substring($fullBackup.Length).TrimStart('\', '/')
  $target = Join-Path $root $rel
  $targetDir = Split-Path -Parent $target
  New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
  Copy-Item -Force $f.FullName $target
  Write-Output "Restored: $rel"
  $restored++
}

Write-Output "RESTORE_COMPLETE=$restored file(s)"
