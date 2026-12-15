# A.R.M.O.R. BOT 2.0 - Sync local dashboard/server files
# Run this from the PowerShell window in C:\ARMOR-BOT-Server.

$ErrorActionPreference = 'Stop'
$repoRaw = 'https://raw.githubusercontent.com/kyleee333333/A.R.M.O.R.-BOT-2.0/main'
$files = @('server.js', 'script.js')

if (-not (Test-Path -LiteralPath (Join-Path (Get-Location) 'index.html'))) {
  throw 'index.html was not found in the current folder. First run: cd C:\ARMOR-BOT-Server'
}

$backupFolder = Join-Path (Get-Location) ('.armor-backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $backupFolder | Out-Null

foreach ($file in $files) {
  $target = Join-Path (Get-Location) $file
  if (Test-Path -LiteralPath $target) {
    Copy-Item -LiteralPath $target -Destination (Join-Path $backupFolder $file)
  }
  Invoke-WebRequest -Uri "$repoRaw/$file" -OutFile $target
  if (-not (Test-Path -LiteralPath $target) -or (Get-Item -LiteralPath $target).Length -lt 100) {
    throw "Download verification failed for $file"
  }
  Write-Host "Updated $file"
}

Write-Host ''
Write-Host 'Sync complete. Backup saved at:' $backupFolder
Write-Host 'Stop the old server with Ctrl+C, then run: node server.js'
Write-Host 'Open the dashboard at: http://localhost:3000/'
