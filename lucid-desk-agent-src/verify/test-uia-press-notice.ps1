<#
The press row's notice fields, run rather than described.

Why this file exists: run 48472791922 printed
  pressed=[string]@{focused=True; ...}.pressed
into the notice, because a cast written without its own parentheses is not a cast in argument position. The
harness that existed at the time composed the notice itself, with values of its own, so it never ran the code
that composes the notice and stayed green through it. This runs the row's real Set-Ev call sites, extracted
from verify/uia-press.ps1 rather than retyped, against a stub object - so the thing that was tested is the
thing that runs.

It also proves it can fail: the unparenthesised form of the same line is planted, and an empty value is
planted, and both must mark the row broken.

No Windows APIs, no UI Automation: this runs on any machine with PowerShell.
Exit 0 when every check passes, 1 when any fails.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$rowPath = Join-Path $PSScriptRoot 'uia-press.ps1'
$row = Get-Content -Path $rowPath -Raw -Encoding UTF8

$failures = @()
function Fail($what) { $script:failures += $what; Write-Output ('FAIL: ' + $what) }
function Pass($what) { Write-Output ('pass: ' + $what) }

# The seed, the guard, and the call sites, taken from the row as it stands.
$seedStart = $row.IndexOf('$script:ev = [ordered]@{')
$invokeStart = $row.IndexOf('function Invoke-Uia')
if ($seedStart -lt 0 -or $invokeStart -lt 0) { Write-Output 'FAIL: the row no longer has the notice seed or the Invoke-Uia function where this test expects them'; exit 1 }
$seed = $row.Substring($seedStart, $invokeStart - $seedStart)

$callSites = @()
foreach ($line in ($row -split "`n")) {
  if ($line -match "^\s*Set-Ev\s+'[A-Za-z_]+'") { $callSites += $line.TrimEnd() }
}
if ($callSites.Count -lt 10) { Write-Output ('FAIL: found only ' + $callSites.Count + ' Set-Ev call sites in the row; this test would prove almost nothing'); exit 1 }

# Stubs shaped like what the cases hand these lines. One value per field, all distinct, so a mixed-up key shows.
function Run-CallSites($sites) {
  $code = $seed + "`n" + ($sites -join "`n") + "`n" + '$out = [ordered]@{ ev = $script:ev; broken = $script:evBroken }; $out | ConvertTo-Json -Compress -Depth 4'
  $sb = [scriptblock]::Create($code)
  $press = [pscustomobject]@{ ok = $true; pressed = 'invoke'; element = [pscustomobject]@{ name = 'احفظ'; automationId = 'saveGood' } }
  $before = 'ولا حاجة'; $after = 'اتحفظ'; $effectSeen = $true
  $miss = [pscustomobject]@{ ok = $false; reason = 'not_found' }
  $past = [pscustomobject]@{ ok = $false; reason = 'index_out_of_range'; count = 2 }
  $race = [pscustomobject]@{ ok = $false; reason = 'tree_changed'; differs = @('automationId', 'rect') }
  $open = [pscustomobject]@{ ok = $true; pressed = 'invoke' }
  $fileNow = [pscustomobject]@{ expandState = 'Expanded' }
  $comboPress = [pscustomobject]@{ ok = $true; pressed = 'expand' }
  $comboEl = [pscustomobject]@{ expandState = 'Expanded' }
  $listItemSeen = $true
  $json = & $sb
  return ($json | ConvertFrom-Json)
}

$result = Run-CallSites $callSites
$expected = [ordered]@{
  pressed = 'invoke'
  element = 'احفظ'
  automationId = 'saveGood'
  label = 'ولا حاجة -> اتحفظ'
  effect_visible = 'True'
  not_found = 'not_found'
  past_end = 'index_out_of_range count=2'
  stale = 'tree_changed differs=automationId,rect'
  would_have_read = 'غلط'
  menu = 'invoke expand=Expanded'
}

foreach ($k in $expected.Keys) {
  $got = [string]$result.ev.$k
  if ($got -ne $expected[$k]) { Fail ("field '$k' is '" + $got + "' and should be '" + $expected[$k] + "'") }
}
if ($result.broken -ne $false) { Fail 'the guard fired on correct call sites, so it would red the row on a good run' }
foreach ($k in $result.ev.Keys) {
  $v = [string]$result.ev.$k
  if ($v -match '@\{' -or $v -match '^\[[A-Za-z]+\]') { Fail ("field '$k' carries the text of an expression: " + $v) }
  if ([string]::IsNullOrEmpty($v)) { Fail ("field '$k' is empty, which prints as nothing at all") }
}
if ($failures.Count -eq 0) { Pass ('all ' + $expected.Count + ' notice fields carry the value the case produced, from the row''s own call sites') }

# Planted fault 1: the exact line the run printed. It must be refused and it must red the row.
$buggy = @()
foreach ($line in $callSites) {
  if ($line -match "^\s*Set-Ev\s+'pressed'") { $buggy += "    Set-Ev 'pressed' [string]`$press.pressed" } else { $buggy += $line }
}
$bad = Run-CallSites $buggy
if ($bad.broken -ne $true) { Fail 'an unparenthesised cast did not mark the row broken' }
elseif ([string]$bad.ev.pressed -notmatch 'BUG') { Fail 'an unparenthesised cast was not replaced in the notice' }
else { Pass 'the unparenthesised cast that run 48472791922 printed is refused, replaced, and reds the row' }

# Planted fault 2: a case that ran and produced nothing. Also refused, also red.
$emptyRun = {
  param($sites, $emptyKey)
  $code = $seed + "`n" + ($sites -join "`n") + "`n" + '$out = [ordered]@{ ev = $script:ev; broken = $script:evBroken }; $out | ConvertTo-Json -Compress -Depth 4'
  $sb = [scriptblock]::Create($code)
  $press = [pscustomobject]@{ ok = $true; pressed = ''; element = [pscustomobject]@{ name = 'احفظ'; automationId = 'saveGood' } }
  $before = 'x'; $after = 'y'; $effectSeen = $true
  $miss = [pscustomobject]@{ ok = $false; reason = 'not_found' }
  $past = [pscustomobject]@{ ok = $false; reason = 'index_out_of_range'; count = 2 }
  $race = [pscustomobject]@{ ok = $false; reason = 'tree_changed'; differs = @('automationId') }
  $open = [pscustomobject]@{ ok = $true; pressed = 'invoke' }
  $fileNow = [pscustomobject]@{ expandState = 'Expanded' }
  $comboPress = [pscustomobject]@{ ok = $true; pressed = 'expand' }
  $comboEl = [pscustomobject]@{ expandState = 'Expanded' }
  $listItemSeen = $true
  (& $sb) | ConvertFrom-Json
}
$empty = & $emptyRun $callSites 'pressed'
if ($empty.broken -ne $true) { Fail 'a value that came back empty did not mark the row broken' }
else { Pass 'a case that ran and produced nothing is refused and reds the row, instead of printing a sentence that reads like a finding' }

if ($failures.Count -gt 0) {
  Write-Output ('FAIL: ' + $failures.Count + ' check(s) failed')
  exit 1
}
Write-Output 'PASS: the press row''s notice fields are values, and the test fails when they are not'
exit 0
