# Convert a document to PDF. Word first (what he actually has), LibreOffice
# second, and an honest failure if neither is installed.
param([Parameter(Mandatory=$true)][string]$Path, [string]$To = 'pdf', [string]$OutDir = '')
$ErrorActionPreference = 'Stop'
try {
  if (-not (Test-Path $Path)) { @{ ok = $false; reason = 'path_not_found'; path = $Path } | ConvertTo-Json -Compress; exit 0 }
  if (-not $OutDir) { $OutDir = Split-Path -Parent $Path }
  $src = (Resolve-Path $Path).Path
  $expected = Join-Path $OutDir ([System.IO.Path]::GetFileNameWithoutExtension($src) + '.' + $To)

  # 1. Word COM
  $word = $null
  try {
    $word = New-Object -ComObject Word.Application
    $word.Visible = $false
    $word.DisplayAlerts = 0
    $doc = $word.Documents.Open($src, $false, $true)
    $doc.SaveAs([ref]$expected, [ref]17)
    $doc.Close($false)
    $word.Quit()
    @{ ok = $true; via = 'word'; out = $expected } | ConvertTo-Json -Compress
    exit 0
  } catch {
    if ($word) { try { $word.Quit() } catch { } }
  }

  # 2. LibreOffice
  $soffice = $null
  foreach ($c in @("$env:ProgramFiles\LibreOffice\program\soffice.exe", "${env:ProgramFiles(x86)}\LibreOffice\program\soffice.exe")) {
    if (Test-Path $c) { $soffice = $c; break }
  }
  if (-not $soffice) {
    $cmd = Get-Command soffice.exe -ErrorAction SilentlyContinue
    if ($cmd) { $soffice = $cmd.Source }
  }
  if ($soffice) {
    & $soffice --headless --convert-to $To --outdir $OutDir $src | Out-Null
    if (Test-Path $expected) { @{ ok = $true; via = 'libreoffice'; out = $expected } | ConvertTo-Json -Compress; exit 0 }
  }

  @{ ok = $false; reason = 'no_converter'; detail = 'Neither Word nor LibreOffice is installed' } | ConvertTo-Json -Compress
} catch {
  @{ ok = $false; reason = 'convert_failed'; error = $_.Exception.Message } | ConvertTo-Json -Compress
  exit 1
}
