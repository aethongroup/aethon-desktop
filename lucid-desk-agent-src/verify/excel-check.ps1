# What this machine can do with spreadsheets, asked of Excel itself.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File verify/excel-check.ps1 -OutDir artifacts
#
# Three rows, and a could_not_run on the first is an answer: it says the
# generated-file path is the one that will run here, not the COM path. Nothing
# here decides a run's verdict on its own.
param(
  [string]$OutDir = 'artifacts'
)
$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $here
$psDir = Join-Path $root 'ps'
$OutDir = [System.IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
$results = New-Object System.Collections.ArrayList
# Rows to the step summary as well, so the run page shows what this run measured.
. (Join-Path $here 'step-summary.ps1')

function Check($name, $body) {
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $detail = $null
  $status = 'fail'
  try {
    $detail = & $body
    if ($detail -is [hashtable] -and $detail.ContainsKey('status')) { $status = $detail.status }
    elseif ($detail -is [hashtable] -and $detail.ok) { $status = 'pass' }
  } catch { $detail = @{ error = $_.Exception.Message } }
  $row = [ordered]@{ check = $name; status = $status; ms = $sw.ElapsedMilliseconds; detail = $detail }
  [void]$results.Add($row)
  Write-Output (($row | ConvertTo-Json -Depth 6 -Compress))
}

function Open-Book($path) {
  $excel = New-Object -ComObject Excel.Application
  $excel.Visible = $false
  $excel.DisplayAlerts = $false
  $wb = $excel.Workbooks.Open([System.IO.Path]::GetFullPath($path), 0, $true)
  @{ excel = $excel; wb = $wb }
}

function Close-Book($handles) {
  if ($handles) {
    try { $handles.wb.Close($false) } catch { }
    try { $handles.excel.Quit() } catch { }
  }
  [GC]::Collect()
}

$probe = $null
Check 'excel-com' {
  $probe = & (Join-Path $psDir 'excel.ps1') -Mode 'probe' | ConvertFrom-Json
  if (-not $probe.ok) { return @{ status = 'could_not_run'; reason = [string]$probe.reason; error = [string]$probe.error } }
  if (-not $probe.available) {
    return @{ status = 'could_not_run'; reason = 'no_excel'; error = [string]$probe.error; note = 'Excel is not installed here, so the generated-file path is the one that runs' }
  }
  @{ ok = $true; version = [string]$probe.version }
}

$comPath = Join-Path $OutDir 'excel-com.xlsx'
Check 'com-write-read-back' {
  if (-not $probe -or -not $probe.available) { return @{ status = 'could_not_run'; reason = 'no_excel'; note = 'nothing to write with' } }
  $payload = @{
    path = $comPath
    sheetName = 'المصاريف'
    header = @('الشهر', 'المصاريف')
    rows = @(@('يناير', 1200), @('فبراير', 980), @('مارس', 1500))
    chart = @{ title = 'المصاريف بالشهر'; categoryCol = 0; valueCol = 1 }
    rtl = $true
  }
  $payloadPath = Join-Path $OutDir 'excel-payload.json'
  $utf8 = New-Object System.Text.UTF8Encoding($true)
  [System.IO.File]::WriteAllText($payloadPath, ($payload | ConvertTo-Json -Depth 6), $utf8)
  $w = & (Join-Path $psDir 'excel.ps1') -Mode 'write' -PayloadPath $payloadPath | ConvertFrom-Json
  if (-not $w.ok) { return @{ status = 'fail'; reason = [string]$w.reason; error = [string]$w.error } }
  if (-not (Test-Path -LiteralPath $comPath)) { return @{ status = 'fail'; reason = 'file_missing' } }
  $h = Open-Book $comPath
  try {
    $ws = $h.wb.Worksheets.Item(1)
    @{
      ok = $true
      file_bytes = (Get-Item -LiteralPath $comPath).Length
      sheet = [string]$ws.Name
      a1 = [string]$ws.Cells.Item(1, 1).Value2
      b1 = [string]$ws.Cells.Item(1, 2).Value2
      b2 = [double]$ws.Cells.Item(2, 2).Value2
      charts = [int]$ws.ChartObjects().Count
      rtl = [bool]$ws.DisplayRightToLeft
    }
  } finally { Close-Book $h }
}

$genPath = Join-Path $OutDir 'generated.xlsx'
Check 'generated-file-opens-in-excel' {
  if (-not $probe -or -not $probe.available) { return @{ status = 'could_not_run'; reason = 'no_excel'; note = 'Excel is what has to open it, and it is not here' } }
  $script = @"
const fs = require('fs');
const xlsx = require(process.argv[2] + '/src/xlsx.js');
const buf = xlsx.build({ sheetName: 'المصاريف', rtl: true, header: ['الشهر','المصاريف'],
  rows: [['يناير',1200],['فبراير',980],['مارس',1500]], chart: { title: 'المصاريف بالشهر', categoryCol: 0, valueCol: 1 } });
fs.writeFileSync(process.argv[3], buf);
console.log(buf.length);
"@
  $jsPath = Join-Path $OutDir 'build-generated.js'
  [System.IO.File]::WriteAllText($jsPath, $script, (New-Object System.Text.UTF8Encoding($false)))
  $bytes = & node $jsPath $root $genPath
  if (-not (Test-Path -LiteralPath $genPath)) { return @{ status = 'fail'; reason = 'generated_file_missing'; node = [string]$bytes } }
  $h = Open-Book $genPath
  try {
    $ws = $h.wb.Worksheets.Item(1)
    @{
      ok = $true
      file_bytes = (Get-Item -LiteralPath $genPath).Length
      sheet = [string]$ws.Name
      a2 = [string]$ws.Cells.Item(2, 1).Value2
      b2 = [double]$ws.Cells.Item(2, 2).Value2
      charts = [int]$ws.ChartObjects().Count
      note = 'Excel opened a workbook that LUCID wrote itself, so the generated-file path is not a fake xlsx'
    }
  } finally { Close-Book $h }
}

$passed = @($results | Where-Object { $_.status -eq 'pass' }).Count
$failed = @($results | Where-Object { $_.status -eq 'fail' }).Count
$cnr = @($results | Where-Object { $_.status -eq 'could_not_run' }).Count
$summary = [ordered]@{
  machine = $env:COMPUTERNAME
  commit = $env:GITHUB_SHA
  when = (Get-Date).ToString('s')
  passed = $passed
  failed = $failed
  could_not_run = $cnr
  green = ($failed -eq 0 -and $cnr -eq 0)
  results = $results
}
$json = $summary | ConvertTo-Json -Depth 6
[System.IO.File]::WriteAllText((Join-Path $OutDir 'excel-results.json'), $json, (New-Object System.Text.UTF8Encoding($false)))
Write-Output $json
Write-StepSummary -Title 'excel-check' -Summary $summary -Note 'Exit 0 all pass, 1 at least one fail, 2 at least one could_not_run (the machine could not run it, so nothing was measured).'
if ($failed -gt 0) { exit 1 }
if ($cnr -gt 0) { exit 2 }
exit 0
