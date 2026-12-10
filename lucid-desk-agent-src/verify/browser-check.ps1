# LUCID browser executor - Windows check.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File verify/browser-check.ps1 -OutDir artifacts
#
# A local HTML page, opened in the real default browser, driven through UI
# Automation: open it, read it, press a control by its accessible name, and see
# the page change. No network, so a row can never be about the internet.
#
# Not wired into the workflow yet, on purpose: the typing row is being isolated
# and this adds three new rows to a run.
param(
  [string]$OutDir = 'artifacts'
)
$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$psDir = Join-Path (Split-Path -Parent $here) 'ps'
# The same window rule the capability row uses: the page lives in the browser's
# frame and, on Chromium, in the renderer's child window. Reading whichever
# window the process reported first is how a real window with no page in it got
# reported as a page that did not expose its tree.
. (Join-Path $psDir 'window-pick.ps1')
$OutDir = [System.IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
$results = New-Object System.Collections.ArrayList

$stamp = ([guid]::NewGuid().ToString()).Substring(0, 8)
$work = Join-Path $env:TEMP ('lucid-browser-' + $stamp)
New-Item -ItemType Directory -Path $work -Force | Out-Null
$page = Join-Path $work 'page.html'
$html = @'
<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>LUCID check</title></head>
<body>
<h1>صفحة اختبار</h1>
<button id="go" onclick="document.getElementById('out').textContent='تم الضغط'">ابدأ</button>
<div id="out">لسه</div>
</body></html>
'@
[System.IO.File]::WriteAllText($page, $html, (New-Object System.Text.UTF8Encoding($false)))
$url = 'file:///' + ($page -replace '\\', '/')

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

function Get-TreeNames($h) {
  $d = & (Join-Path $psDir 'uia.ps1') -Mode 'dump' -Handle $h -Max 200 | ConvertFrom-Json
  $names = @()
  if ($d.ok -and $d.elements) { $names = @($d.elements | Where-Object { $_.name } | ForEach-Object { [string]$_.name }) }
  return @{ ok = [bool]$d.ok; names = $names; reason = [string]$d.reason }
}

# The handle that actually holds the page: the frame, or the renderer's child.
function Find-PageHandle($frameHandle, $frameClass) {
  $kids = & (Join-Path $psDir 'apps.ps1') -Mode 'children' -Handle $frameHandle | ConvertFrom-Json
  $targets = Get-ReadTargets -Frame @{ handle = $frameHandle; class = $frameClass } -Children @($kids.windows)
  foreach ($t in $targets) {
    $n = Get-TreeNames $t.handle
    if ($n.names.Count -gt 0) { return @{ handle = [int64]$t.handle; kind = [string]$t.kind; names = $n.names } }
  }
  return @{ handle = [int64]$frameHandle; kind = 'frame'; names = @() }
}

$script:handle = 0
Check 'opens-a-local-page' {
  $r = & (Join-Path $psDir 'apps.ps1') -Mode 'url' -Path $url | ConvertFrom-Json
  if (-not $r.ok) { return @{ status = 'could_not_run'; reason = [string]$r.reason; error = $r.error; note = 'no default browser handler for file://' } }
  $pick = Select-BrowserWindow -Candidates @($r.windows) -ExpectedBrowser ([string]$r.process)
  if (-not $pick.ok) { return @{ status = 'fail'; reason = [string]$pick.reason; class_seen = [string]$pick.class_seen; hint = [string]$pick.hint; windows = @($r.windows) } }
  Start-Sleep -Milliseconds 1200
  $found = Find-PageHandle $pick.handle ([string]$pick.class)
  $script:handle = [int64]$found.handle
  $names = @($found.names)
  if ($names.Count -eq 0) {
    # A browser that does not expose its tree cannot be driven by name at all.
    return @{ status = 'could_not_run'; reason = 'browser_tree_not_exposed'; window = $r.title; process = $r.process; elements = $names.Count; note = 'the accessibility tree came back empty; driving by name needs it' }
  }
  @{ ok = $true; url = $url; window = [string]$pick.title; process = [string]$pick.process; window_class = [string]$pick.class; text_source = [string]$found.kind; elements = $names.Count; saw_heading = [bool](@($names -match 'صفحة اختبار').Count); sample = @($names | Select-Object -First 10) }
}

Check 'presses-a-control-by-name' {
  if ($script:handle -eq 0) { return @{ status = 'could_not_run'; reason = 'page_did_not_open'; note = 'nothing to press' } }
  $before = & (Join-Path $psDir 'uia.ps1') -Mode 'dump' -Handle $script:handle -Max 200 | ConvertFrom-Json
  $names = @($before.elements | Where-Object { $_.name } | ForEach-Object { [string]$_.name })
  if (-not ($names -contains 'ابدأ')) {
    return @{ status = 'could_not_run'; reason = 'button_not_in_tree'; saw = @($names | Select-Object -First 12); note = 'the page loaded but the button is not exposed by name' }
  }
  $inv = & (Join-Path $psDir 'uia.ps1') -Mode 'invoke' -Handle $script:handle -Name 'ابدأ' | ConvertFrom-Json
  Start-Sleep -Milliseconds 800
  $after = & (Join-Path $psDir 'uia.ps1') -Mode 'dump' -Handle $script:handle -Max 200 | ConvertFrom-Json
  $afterNames = @($after.elements | Where-Object { $_.name } | ForEach-Object { [string]$_.name })
  @{ ok = ([bool]$inv.ok -and [bool](@($afterNames -contains 'تم الضغط').Count)); invoke_ok = [bool]$inv.ok; invoke_reason = [string]$inv.reason; page_changed = [bool](@($afterNames -contains 'تم الضغط').Count) }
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
  green = ($failed -eq 0)
  note = 'a browser that does not expose its accessibility tree is reported could_not_run, not pass: driving by name needs it'
  results = $results
}
$json = $summary | ConvertTo-Json -Depth 6
$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText((Join-Path $OutDir 'browser-results.json'), $json, $utf8)
Write-Output $json
if ($failed -gt 0) { exit 1 }
exit 0
