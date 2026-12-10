<#
LUCID presses the control it names, in Arabic, and refuses when the control at that index is not the
one it recorded.

The claim this row makes, in the words of its notice: on this machine, given a window with
Arabic-named controls, ps/uia.ps1 finds a control by its exact Arabic name, presses it in the host the
product uses, the press has the effect the control was made to have, and each of the three ways it can
be wrong stops without pressing anything:

  not_found           the name is not on the window          nothing is pressed
  index_out_of_range  the index is past the end              nothing is pressed
  tree_changed        the index points at another control    nothing is pressed

Why this row exists. src/executors.js reads the accessibility tree, chooses an element by name, and
presses by name and index a moment later. Until this row, nothing on Windows pressed a control at
all, and ps/uia.ps1 clamped an index past the end onto the last element and reported success - a wrong
press that reads exactly like a right one. The planted case below presses nothing but would leave a
visible "غلط" on the window if the guard were absent, so the row proves the guard rather than the
green.

Entry point: ps/uia.ps1 -Mode invoke and -Mode dump, run by powershell.exe 5.1 through the same file
src/win/uia.js runs through src/win/ps.js, in the host the product uses. The window is drawn by this
row, so there is no question about what happened to be in front.

Exit: 0 passed, 1 failed, 3 not measured (this machine could not draw a window to press on).
#>
[CmdletBinding()]
param([string]$OutDir = 'artifacts')

$ErrorActionPreference = 'Stop'

$psDir = Join-Path (Split-Path -Parent $PSScriptRoot) 'ps'
$uiaPs1 = Join-Path $psDir 'uia.ps1'
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'

$state = 'not measured'
$why = ''
$drawn = $false
$cases = [ordered]@{}
$form = $null
$label = $null

# The child is the product host, and the parent pumps its own message loop while the child runs:
# UIA marshals a press onto the window's thread, so a parent that sat blocked waiting would deadlock
# the very press it asked for.
# How many presses this row made, and how many of them carried the rectangle. A press checked by name, index,
# automation id and control type alone is a weaker check than one that also compares where the control was, and
# the verdict says the number rather than leaving the difference invisible.
$script:presses = 0
$script:pressesNoRect = 0
# What the row actually saw, for the notice. A reader without a login sees the annotations and nothing
# else: the artifact and the log are behind authentication, so a verdict that says "passed" and no more
# asks the reader to take the row's word for the three things it was written to prove.
#
# Every field starts as "the case did not run", and a case that ran but produced nothing says that
# instead. A field that could only ever be filled in by a pass would be decoration, and a blank would
# read as a value.
$script:ev = [ordered]@{
  pressed = '(the case did not run)'
  element = '(the case did not run)'
  automationId = '(the case did not run)'
  label = '(the case did not run)'
  effect_visible = '(the case did not run)'
  not_found = '(the case did not run)'
  past_end = '(the case did not run)'
  stale = '(the case did not run)'
  would_have_read = '(the case did not run)'
  menu = '(the case did not run)'
}
$script:evBroken = $false
# Which fields broke and how. One boolean is enough to red the row, but not enough to say why: run
# 48477175844's row failed with element and automationId empty and its summary sentence said "passed
# unparenthesised", which is a different cause. A red that names the wrong reason is the same family as a
# row named for a path it did not take, so the reason is collected where it happens.
$script:evBrokenWhy = @()
function Set-Ev($key, $value) {
  $s = [string]$value
  # A cast written without its own parentheses is not a cast in argument position: "Set-Ev 'x' [string]$o.p"
  # hands the function the word [string], the object's own text and the member name as literal text. That is
  # what run 48472791922 printed into the notice, so it is refused here and the row goes red: a field that
  # reads like a value but is the shape of an expression is worse than a missing one.
  if ($s -match '^\[[A-Za-z]+\]' -or $s -match '@\{') {
    $script:evBroken = $true
    $script:evBrokenWhy += ($key + ': passed unparenthesised, so it is the text of an expression')
    $s = '(BUG: this field was passed unparenthesised, so it is not a value)'
  }
  # An empty value is not a value either. The case ran and produced nothing, which means the thing this field
  # exists to report did not happen, so the row goes red rather than printing a sentence that reads like a
  # finding.
  if ([string]::IsNullOrEmpty($s)) {
    $script:evBroken = $true
    $script:evBrokenWhy += ($key + ': the case ran and produced nothing, so the field it reports on did not happen')
    $s = '(BUG: the case ran and produced nothing for this field)'
  }
  $script:ev[$key] = $s
}

function Invoke-Uia {
  param([hashtable]$Params)
  if ($Params['Mode'] -eq 'invoke') {
    $script:presses++
    if (-not $Params.ContainsKey('ExpectRect')) { $script:pressesNoRect++ }
  }
  $out = Join-Path $env:TEMP ('uia-press-' + [guid]::NewGuid().ToString('N') + '.json')
  $argList = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $uiaPs1)
  foreach ($k in $Params.Keys) { $argList += @("-$k", [string]$Params[$k]) }
  $p = Start-Process -FilePath $powershell -ArgumentList $argList -RedirectStandardOutput $out -NoNewWindow -PassThru
  $deadline = (Get-Date).AddSeconds(45)
  while (-not $p.HasExited) {
    [System.Windows.Forms.Application]::DoEvents()
    if ((Get-Date) -gt $deadline) { try { $p.Kill() } catch { }; break }
    Start-Sleep -Milliseconds 40
  }
  [System.Windows.Forms.Application]::DoEvents()
  $raw = ''
  try { $raw = Get-Content -Path $out -Raw -Encoding UTF8 } catch { }
  Remove-Item $out -Force -ErrorAction SilentlyContinue
  if (-not $raw) { return [pscustomobject]@{ ok = $false; reason = 'no_output' } }
  try { return ($raw | ConvertFrom-Json) } catch { return [pscustomobject]@{ ok = $false; reason = 'bad_json'; raw = $raw } }
}

function Note($name, $ok, $detail) {
  $script:cases[$name] = [pscustomobject]@{ ok = [bool]$ok; detail = $detail }
}

try {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing

  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'lucid-uia-press'
  $form.Width = 560
  $form.Height = 340
  $form.StartPosition = 'CenterScreen'

  $label = New-Object System.Windows.Forms.Label
  $label.Name = 'statusLabel'
  $label.Text = 'ولا حاجة'
  $label.AutoSize = $true
  $label.Location = New-Object System.Drawing.Point(24, 60)

  # Two controls with the same Arabic name on purpose: that is the case where an index is the only
  # thing telling them apart, so it is the case a stale index can get wrong.
  $good = New-Object System.Windows.Forms.Button
  $good.Name = 'saveGood'
  $good.Text = 'احفظ'
  $good.Location = New-Object System.Drawing.Point(24, 110)
  $good.Add_Click({ $label.Text = 'اتحفظ' })

  $decoy = New-Object System.Windows.Forms.Button
  $decoy.Name = 'saveDecoy'
  $decoy.Text = 'احفظ'
  $decoy.Location = New-Object System.Drawing.Point(160, 110)
  $decoy.Add_Click({ $label.Text = 'غلط' })

  $menu = New-Object System.Windows.Forms.MenuStrip
  $fileItem = New-Object System.Windows.Forms.ToolStripMenuItem
  $fileItem.Name = 'menuFile'
  $fileItem.Text = 'ملف'
  $exitItem = New-Object System.Windows.Forms.ToolStripMenuItem
  $exitItem.Name = 'menuExit'
  $exitItem.Text = 'خروج'
  [void]$fileItem.DropDownItems.Add($exitItem)
  [void]$menu.Items.Add($fileItem)
  $form.MainMenuStrip = $menu

  [void]$form.Controls.Add($menu)
  [void]$form.Controls.Add($label)
  [void]$form.Controls.Add($good)
  [void]$form.Controls.Add($decoy)

  $form.Show()
  [System.Windows.Forms.Application]::DoEvents()
  $form.Activate()
  [System.Windows.Forms.Application]::DoEvents()
  $h = $form.Handle
  $drawn = $true
} catch {
  $why = 'this machine could not draw a window to press on: ' + $_.Exception.Message
}

if ($drawn) {
  try {
    # 1. The tree has names in it. A row named for names that passes on a nameless tree is the
    #    defect this half of the row was written for.
    $dump = Invoke-Uia @{ Mode = 'dump'; Handle = $h; Max = 200 }
    $named = @($dump.elements | Where-Object { $_.name })
    $names = @($named | ForEach-Object { $_.name })
    Note 'names-in-the-tree' (($dump.ok -eq $true) -and ($named.Count -gt 0) -and ($names -contains 'احفظ')) ([pscustomobject]@{
      count = @($dump.elements).Count
      named = $named.Count
      names = $names
    })

    # 2. Press by the exact Arabic name, through the product's own call, and the control does its job.
    #    This press carries the rectangle too, taken from the dump the case above just made. Without it the
    #    row only ever compared a rectangle on the planted case, where the answer it wants is "refuse" - so a
    #    guard that refused every rectangle would have kept the row green. The counts in the notice say how
    #    many presses went without one, and this is the press that makes the other answer possible.
    $before = $label.Text
    $goodNow = $dump.elements | Where-Object { $_.automationId -eq 'saveGood' } | Select-Object -First 1
    $goodRect = ''
    if ($goodNow) { $goodRect = "$($goodNow.x),$($goodNow.y),$($goodNow.width),$($goodNow.height)" }
    $pressParams = @{ Mode = 'invoke'; Handle = $h; Name = 'احفظ'; Index = 0; ExpectAutomationId = 'saveGood' }
    if ($goodRect) { $pressParams['ExpectRect'] = $goodRect }
    $press = Invoke-Uia $pressParams
    $after = $label.Text
    $dump2 = Invoke-Uia @{ Mode = 'dump'; Handle = $h; Max = 200 }
    $effectSeen = @($dump2.elements | Where-Object { $_.name -eq 'اتحفظ' }).Count -gt 0
    Set-Ev 'pressed' ([string]$press.pressed)
    # The press result is the flat object ps/uia.ps1 writes: the Describe block plus ok, pressed and
    # reason. There is no .element member, so reading $press.element.name left both of these fields
    # empty in every run - run 48476810248 printed "the case ran and produced nothing for this" for
    # both, which is the notice telling the truth about a field that could never be filled.
    Set-Ev 'element' ([string]$press.name)
    Set-Ev 'automationId' ([string]$press.automationId)
    Set-Ev 'label' (([string]$before) + ' -> ' + ([string]$after))
    Set-Ev 'effect_visible' ([string]$effectSeen)
    Note 'press-by-its-arabic-name' (($press.ok -eq $true) -and ($press.pressed -eq 'invoke') -and ($after -eq 'اتحفظ') -and $effectSeen) ([pscustomobject]@{
      before = $before
      after = $after
      pressed = $press.pressed
      effect_visible_in_the_tree = $effectSeen
      element = $press.element.name
      automationId = $press.element.automationId
    })

    # 3. A name that is not there presses nothing.
    $miss = Invoke-Uia @{ Mode = 'invoke'; Handle = $h; Name = 'zz-لا-يوجد' }
    Set-Ev 'not_found' ([string]$miss.reason)
    Note 'a-name-that-is-not-there' ((($miss.ok -ne $true) -and ($miss.reason -eq 'not_found')) -and ($label.Text -eq 'اتحفظ')) ([pscustomobject]@{
      reason = $miss.reason
      label_after = $label.Text
    })

    # 4. An index past the end presses nothing. It used to press the last element and call that success.
    $past = Invoke-Uia @{ Mode = 'invoke'; Handle = $h; Name = 'احفظ'; Index = 9 }
    Set-Ev 'past_end' (([string]$past.reason) + ' count=' + ([string]$past.count))
    Note 'an-index-past-the-end' ((($past.ok -ne $true) -and ($past.reason -eq 'index_out_of_range') -and ($past.count -eq 2)) -and ($label.Text -eq 'اتحفظ')) ([pscustomobject]@{
      reason = $past.reason
      index = $past.index
      count = $past.count
      label_after = $label.Text
    })

    # 5. The planted race: the caller recorded the first button and asks for the second by index. The
    #    guard must refuse. Without it the window would read "غلط" - a wrong press reported as done.
    $goodEl = $dump2.elements | Where-Object { $_.automationId -eq 'saveGood' } | Select-Object -First 1
    $rect = "$($goodEl.x),$($goodEl.y),$($goodEl.width),$($goodEl.height)"
    $race = Invoke-Uia @{ Mode = 'invoke'; Handle = $h; Name = 'احفظ'; Index = 1; ExpectAutomationId = 'saveGood'; ExpectRect = $rect }
    Set-Ev 'stale' (([string]$race.reason) + ' differs=' + ((@($race.differs)) -join ','))
    Set-Ev 'would_have_read' 'غلط'
    Note 'a-stale-index-is-refused' ((($race.ok -ne $true) -and ($race.reason -eq 'tree_changed')) -and ($label.Text -eq 'اتحفظ')) ([pscustomobject]@{
      reason = $race.reason
      differs = $race.differs
      found = $race.found
      label_after = $label.Text
      would_have_read = 'غلط'
    })

    # 6. A menu is opened by its name - and this case says only that. On run 48467727786 it passed with
    #    pressed = "invoke": ps/uia.ps1 tries Invoke first and a ToolStripMenuItem answers it, so
    #    ExpandCollapsePattern's own path was never exercised. A case named for a path it did not take is a
    #    row named for a thing it does not check, so the case keeps the name it earns - a menu opens by its
    #    Arabic name, which is a real capability - and the detail says which pattern did it. The pattern
    #    itself needs a control with no InvokePattern, which this window does not have; that case is not
    #    written yet and nothing here may be read as covering it.
    $open = Invoke-Uia @{ Mode = 'invoke'; Handle = $h; Name = 'ملف' }
    $dump3 = Invoke-Uia @{ Mode = 'dump'; Handle = $h; Max = 200 }
    $fileNow = $dump3.elements | Where-Object { $_.name -eq 'ملف' } | Select-Object -First 1
    Set-Ev 'menu' (([string]$open.pressed) + ' expand=' + ([string]$fileNow.expandState))
    Note 'a-menu-opened-by-its-name' (($open.ok -eq $true) -and ($fileNow.expandState -eq 'Expanded')) ([pscustomobject]@{
      pressed = $open.pressed
      expandState = $fileNow.expandState
      covers = 'a menu opens by its Arabic name; the press went through ' + [string]$open.pressed + ', so this case does not cover ExpandCollapsePattern'
    })
  } catch {
    Note 'the-row-itself' $false ([pscustomobject]@{ error = $_.Exception.Message })
  }
}

$failed = @($cases.Keys | Where-Object { -not $cases[$_].ok })
if ($script:evBroken) {
  $state = 'failed'
  $why = 'a notice field is not a value - ' + ($script:evBrokenWhy -join '; ') + '; the cases themselves are ' + $(if ($failed.Count -eq 0) { 'all green, which is why this has to fail loudly' } else { 'not all green either' })
} elseif ($drawn -and $failed.Count -eq 0 -and $cases.Count -eq 6) {
  $state = 'passed'
  $why = 'six cases: the tree has names, the Arabic name was pressed and did what it does, and the three ways to be wrong - a missing name, an index past the end, a stale index pointing at another control - each refused without pressing. A menu opens by its Arabic name too; that case presses through Invoke, so ExpandCollapsePattern is not covered by this row'
} elseif ($drawn) {
  $state = 'failed'
  $why = 'failed case(s): ' + ($failed -join ', ')
  if ($failed.Count -eq 0) { $why = 'the row did not run all six cases (ran ' + $cases.Count + ')' }
}

$dir = Join-Path (Split-Path -Parent $PSScriptRoot) $OutDir
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$json = [pscustomobject]@{
  state = $state
  why = $why
  presses = $script:presses
  presses_without_rect = $script:pressesNoRect
  drawn = $drawn
  host = (Get-Command $powershell -ErrorAction SilentlyContinue).Source
  cases = $cases
}
$json | ConvertTo-Json -Depth 6 | Set-Content -Path (Join-Path $dir 'uia-press.json') -Encoding utf8

$md = @('### LUCID presses the control it names, in Arabic', '', "state: **$state** - $why", '')
foreach ($k in $cases.Keys) {
  $c = $cases[$k]
  $md += ('- ' + $(if ($c.ok) { 'pass' } else { 'FAIL' }) + ' `' + $k + '` ' + ($c.detail | ConvertTo-Json -Compress -Depth 4))
}
Write-Output ($md -join "`n")
$evidence = @()
foreach ($k in $script:ev.Keys) { $evidence += ($k + '=' + [string]$script:ev[$k]) }
Write-Output ('::notice title=VERDICT:uia-press::' + $state + ' | ' + $why + ' | ' + ($evidence -join ' | ') + ' | presses=' + $script:presses + ' without_rect=' + $script:pressesNoRect)

$verdictRoot = $env:RUNNER_TEMP
if (-not $verdictRoot) { $verdictRoot = $env:TEMP }
$verdictDir = Join-Path $verdictRoot 'verdicts'
New-Item -ItemType Directory -Force -Path $verdictDir | Out-Null
$verdictLine = switch ($state) {
  'passed' { 'passed' }
  'failed' { 'failed: ' + $why }
  default  { 'not measured: ' + $why }
}
Set-Content -Path (Join-Path $verdictDir 'uia-press.txt') -Value $verdictLine -Encoding utf8

try { if ($form) { $form.Close() } } catch { }

if ($state -eq 'failed') { exit 1 }
if ($state -ne 'passed') { exit 3 }
exit 0
