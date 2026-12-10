<#
The press row's notice fields, run rather than described.

Why this file exists: run 48472791922 printed
  pressed=[string]@{focused=True; ...}.pressed
into the notice, because a cast written without its own parentheses is not a cast in argument position. The
harness that existed at the time composed the notice itself, with values of its own, so it never ran the code
that composes the notice and stayed green through it. This runs the row's real Set-Ev call sites, extracted
from verify/uia-press.ps1 rather than retyped, against a stub - so the thing that is tested is the thing that
runs.

The second half of the same lesson is in this file too. Run 48476810248 printed
  element=(the case ran and produced nothing for this)
  automationId=(the case ran and produced nothing for this)
because the call sites read $press.element.name and the press result is a flat object with a name member and
no element member. A stub invented by the test can confirm a property path that the product never produces,
so the stub here is built from the keys ps/uia.ps1 actually returns, and a call site that reads a member the
result cannot have is a failure with its own message.

It also proves it can fail: the unparenthesised line, a value that comes back empty, and a member the press
result does not have are each planted, and each must be caught.

No Windows APIs, no UI Automation: this runs on any machine with PowerShell.
Exit 0 when every check passes, 1 when any fails.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$rowPath = Join-Path $PSScriptRoot 'uia-press.ps1'
$uiaPath = Join-Path (Split-Path $PSScriptRoot -Parent) 'ps/uia.ps1'
$row = Get-Content -Path $rowPath -Raw -Encoding UTF8
$uia = Get-Content -Path $uiaPath -Raw -Encoding UTF8

$failures = @()
function Fail($what) { $script:failures += $what; Write-Output ('FAIL: ' + $what) }
function Pass($what) { Write-Output ('pass: ' + $what) }

# What the press result can hold: the Describe block in ps/uia.ps1, plus the three members the invoke and
# refusal paths add. Taken from the file, not from memory.
$describeStart = $uia.IndexOf('function Describe($el)')
$describeEnd = $uia.IndexOf('if ($Mode -eq ', $describeStart)
if ($describeStart -lt 0 -or $describeEnd -lt 0) { Write-Output 'FAIL: ps/uia.ps1 no longer has the Describe block where this test expects it'; exit 1 }
$describeBlock = $uia.Substring($describeStart, $describeEnd - $describeStart)
$describeKeys = @()
foreach ($m in [regex]::Matches($describeBlock, '(?m)^\s{6}([A-Za-z_][A-Za-z0-9_]*)\s*=')) { $describeKeys += $m.Groups[1].Value }
if ($describeKeys.Count -lt 8) { Write-Output ('FAIL: read only ' + $describeKeys.Count + ' members out of Describe; the shape check would prove nothing'); exit 1 }
$pressMembers = $describeKeys + @('ok', 'pressed', 'reason', 'count', 'index', 'differs', 'found', 'names', 'selector', 'expected', 'truncated', 'window', 'elements')

# The seed, the guard, and the call sites, taken from the row as it stands.
$seedStart = $row.IndexOf('$script:ev = [ordered]@{')
$invokeStart = $row.IndexOf('function Invoke-Uia')
if ($seedStart -lt 0 -or $invokeStart -lt 0) { Write-Output 'FAIL: the row no longer has the notice seed or the Invoke-Uia function where this test expects them'; exit 1 }
$seed = $row.Substring($seedStart, $invokeStart - $seedStart)

$callSites = @()
foreach ($line in ($row -split "`n")) {
  if ($line -match "^\s*Set-Ev\s+'[A-Za-z_]+'") { $callSites += $line.TrimEnd() }
}

# The row's summary sentence, taken from the row. It prints only when a field breaks, so no green run
# exercises it: run 48477175844 failed with two empty fields and its sentence said "passed
# unparenthesised", which is a different cause. A sentence that has never been provoked is a sentence
# nobody has read, so the planted faults below assert its text as well as the fields.
$whyLine = $null
foreach ($line in ($row -split "`n")) {
  if ($line -match "^\s*\`$why = 'a notice field is not a value") { $whyLine = $line.TrimEnd() }
}
if (-not $whyLine) { Write-Output 'FAIL: the row no longer builds its summary sentence from $script:evBrokenWhy where this test expects it'; exit 1 }
if ($callSites.Count -lt 10) { Write-Output ('FAIL: found only ' + $callSites.Count + ' Set-Ev call sites in the row; this test would prove almost nothing'); exit 1 }

# A call site that reads $press.element.name reads a member the press result does not have, so the field
# can only ever be empty. This is the check that would have caught run 48476810248 before it shipped.
$pressLike = @('press', 'miss', 'past', 'race', 'open', 'comboPress')
$elementLike = @('fileNow', 'comboEl')
$badMembers = @()
foreach ($line in $callSites) {
  foreach ($m in [regex]::Matches($line, '\$([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)')) {
    $obj = $m.Groups[1].Value; $member = $m.Groups[2].Value
    if ($pressLike -contains $obj) {
      if ($pressMembers -notcontains $member) { $badMembers += ("$obj.$member (the press result has no '$member'; it has: " + (($describeKeys + @('ok','pressed','reason')) -join ', ') + ')') }
    } elseif ($elementLike -contains $obj) {
      if ($describeKeys -notcontains $member) { $badMembers += "$obj.$member (a dump element has no '$member')" }
    }
  }
}
if ($badMembers.Count -gt 0) { Fail ('a notice field reads a member the result cannot have, so it can only ever be empty: ' + ($badMembers -join '; ')) }
else { Pass ('every member the call sites read off a press result exists in what ps/uia.ps1 returns (' + $describeKeys.Count + ' Describe members)') }

# Stubs built from that shape, with one value per field, all distinct, so a mixed-up key shows.
function New-PressResult($name, $pressed) {
  $o = [ordered]@{}
  foreach ($k in $describeKeys) { $o[$k] = '' }
  $o['name'] = $name
  $o['automationId'] = 'saveGood'
  $o['controlType'] = 'Button'
  $o['expandState'] = 'Expanded'
  $o['ok'] = $true
  $o['pressed'] = $pressed
  # The members the invoke and refusal paths add on top of Describe, so a stub can be a refusal too.
  $o['reason'] = ''
  $o['count'] = 0
  $o['index'] = 0
  $o['differs'] = @()
  $o['found'] = $null
  [pscustomobject]$o
}
function New-Element($name) {
  $o = [ordered]@{}
  foreach ($k in $describeKeys) { $o[$k] = '' }
  $o['name'] = $name
  $o['automationId'] = 'comboGood'
  $o['expandState'] = 'Expanded'
  [pscustomobject]$o
}
function Run-CallSites($sites) {
  $code = $seed + "`n" + ($sites -join "`n") + "`n" + '$failed = @()' + "`n" + $whyLine + "`n" + '$out = [ordered]@{ ev = $script:ev; broken = $script:evBroken; why = $why }; $out | ConvertTo-Json -Compress -Depth 4'
  $sb = [scriptblock]::Create($code)
  $press = New-PressResult 'احفظ' 'invoke'
  $before = 'ولا حاجة'; $after = 'اتحفظ'; $effectSeen = $true
  $miss = New-PressResult '' ''; $miss.ok = $false; $miss.reason = 'not_found'
  $past = New-PressResult '' ''; $past.ok = $false; $past.reason = 'index_out_of_range'; $past.count = 2
  $race = New-PressResult '' ''; $race.ok = $false; $race.reason = 'tree_changed'; $race.differs = @('automationId', 'rect')
  $open = New-PressResult 'ملف' 'invoke'
  $fileNow = New-Element 'ملف'
  $comboPress = New-PressResult 'اللغة' 'expand'
  $comboEl = New-Element 'اللغة'
  $listItemSeen = $true
  (& $sb) | ConvertFrom-Json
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
if ($failures.Count -eq 0) { Pass ('all ' + $expected.Count + ' notice fields carry the value the case produced, from the row''s own call sites, against a result shaped like the product''s') }

# Planted fault 1: the exact line the run printed. It must be refused and it must red the row.
$buggy = @()
foreach ($line in $callSites) {
  if ($line -match "^\s*Set-Ev\s+'pressed'") { $buggy += "    Set-Ev 'pressed' [string]`$press.pressed" } else { $buggy += $line }
}
$bad = Run-CallSites $buggy
if ($bad.broken -ne $true) { Fail 'an unparenthesised cast did not mark the row broken' }
elseif ([string]$bad.ev.pressed -notmatch 'BUG') { Fail 'an unparenthesised cast was not replaced in the notice' }
elseif (([string]$bad.why) -notmatch 'pressed') { Fail ('the summary sentence did not name the field that broke: ' + [string]$bad.why) }
elseif (([string]$bad.why) -notmatch 'unparenthesised') { Fail ('the summary sentence did not name the cause: ' + [string]$bad.why) }
else { Pass 'the unparenthesised cast that run 48472791922 printed is refused, replaced, reds the row, and the sentence names the field and the cause' }

# Planted fault 2: a case that ran and produced nothing. Also refused, also red.
$emptySites = @()
foreach ($line in $callSites) {
  if ($line -match "^\s*Set-Ev\s+'label'") { $emptySites += "    Set-Ev 'label' ([string]`$nothing)" } else { $emptySites += $line }
}
$empty = Run-CallSites $emptySites
if ($empty.broken -ne $true) { Fail 'a value that came back empty did not mark the row broken' }
elseif ([string]$empty.ev.label -notmatch 'BUG') { Fail 'a value that came back empty was printed as a blank' }
elseif (([string]$empty.why) -notmatch 'label') { Fail ('the summary sentence did not name the field that produced nothing: ' + [string]$empty.why) }
elseif (([string]$empty.why) -notmatch 'produced nothing') { Fail ('the summary sentence did not say the field produced nothing: ' + [string]$empty.why) }
elseif (([string]$empty.why) -match 'unparenthesised') { Fail ('the summary sentence named the wrong cause for an empty value: ' + [string]$empty.why) }
else { Pass 'a case that ran and produced nothing is refused, reds the row, and the sentence says it produced nothing rather than naming the other cause' }

# Planted fault 3: the member run 48476810248 read. The shape check above must name it.
$memberSites = @()
foreach ($line in $callSites) {
  if ($line -match "^\s*Set-Ev\s+'element'") { $memberSites += "    Set-Ev 'element' ([string]`$press.element.name)" } else { $memberSites += $line }
}
$plantedBad = @()
foreach ($line in $memberSites) {
  foreach ($m in [regex]::Matches($line, '\$([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)')) {
    if (($pressLike -contains $m.Groups[1].Value) -and ($pressMembers -notcontains $m.Groups[2].Value)) { $plantedBad += $m.Value }
  }
}
if ($plantedBad.Count -eq 0) { Fail 'the shape check did not notice $press.element.name, which is the member run 48476810248 read and could never fill' }
else { Pass ('the shape check names the member run 48476810248 read (' + ($plantedBad -join ', ') + ')') }

if ($failures.Count -gt 0) {
  Write-Output ('FAIL: ' + $failures.Count + ' check(s) failed')
  exit 1
}
Write-Output 'PASS: the press row''s notice fields are values the product can produce, and the test fails when they are not'
exit 0
