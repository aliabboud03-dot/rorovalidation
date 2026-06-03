$ErrorActionPreference = "Stop"

Write-Host "Accordia install: BL tools from Codex" -ForegroundColor Cyan
$ProjectRoot = (Get-Location).Path
Write-Host "Project root: $ProjectRoot" -ForegroundColor Cyan

if (!(Test-Path (Join-Path $ProjectRoot "package.json"))) {
  throw "Run this from the Accordia project root: C:\Users\AliAbboud\Desktop\AccordiaDev\accordia-os"
}

$PatchRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$Source = Join-Path $PatchRoot "files\bl_tools_vscode"
$DestRoot = Join-Path $ProjectRoot "tools"
$Dest = Join-Path $DestRoot "bl_tools_vscode"

if (!(Test-Path $Source)) {
  throw "Patch source not found: $Source"
}

New-Item -ItemType Directory -Path $DestRoot -Force | Out-Null

if (Test-Path $Dest) {
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $backup = Join-Path $ProjectRoot ".backups\bl-tools-vscode-$stamp"
  New-Item -ItemType Directory -Path (Split-Path -Parent $backup) -Force | Out-Null
  Move-Item -LiteralPath $Dest -Destination $backup -Force
  Write-Host "Existing tools backed up to: $backup" -ForegroundColor Yellow
}

Copy-Item -LiteralPath $Source -Destination $Dest -Recurse -Force
Write-Host "Copied BL tools to: $Dest" -ForegroundColor Green

# Find Python
$pythonCmd = $null
if (Get-Command py -ErrorAction SilentlyContinue) {
  $pythonCmd = "py"
  $pythonArgs = @("-3")
} elseif (Get-Command python -ErrorAction SilentlyContinue) {
  $pythonCmd = "python"
  $pythonArgs = @()
} else {
  Write-Host "Python was not found on PATH. Files were copied, but dependencies were not installed." -ForegroundColor Yellow
  Write-Host "Install Python 3, then run: python -m pip install -r tools\bl_tools_vscode\requirements.txt" -ForegroundColor Yellow
  exit 0
}

$VenvDir = Join-Path $ProjectRoot ".venv-bl-tools"
Write-Host "Creating/updating Python virtual environment: $VenvDir" -ForegroundColor Cyan
& $pythonCmd @pythonArgs -m venv $VenvDir

$VenvPython = Join-Path $VenvDir "Scripts\python.exe"
if (!(Test-Path $VenvPython)) {
  throw "Venv python not found: $VenvPython"
}

Write-Host "Installing Python dependencies..." -ForegroundColor Cyan
& $VenvPython -m pip install --upgrade pip
& $VenvPython -m pip install -r (Join-Path $Dest "requirements.txt")

Write-Host "Running BL tools sample generation..." -ForegroundColor Cyan
& $VenvPython (Join-Path $Dest "examples\generate_sample_bl.py")

$Sample = Join-Path $Dest "examples\out\sample_bl_original.pdf"
if (Test-Path $Sample) {
  Write-Host "Sample BLs generated (one per type) in:" -ForegroundColor Green
  Write-Host (Join-Path $Dest "examples\out") -ForegroundColor Green
} else {
  Write-Host "Install completed, but sample PDF was not found." -ForegroundColor Yellow
}

Write-Host "Done." -ForegroundColor Green
Write-Host "Next manual test command:" -ForegroundColor Cyan
Write-Host ".\.venv-bl-tools\Scripts\python.exe tools\bl_tools_vscode\examples\generate_sample_bl.py"
