# LUCID verify - put every check row where a person can read it.
#
# The rows only lived in results.json inside an artifact, which needs a login to
# download. A check whose result cannot be read is one step away from no check at
# all, so each row is also written to the run page's step summary.
#
# Dot-source it, then call Write-StepSummary with the same object the script
# writes to results.json:
#
#   . (Join-Path $here 'step-summary.ps1')
#   Write-StepSummary -Title 'windows-check' -Summary $summary
#
# It appends; it never decides the exit code and it never throws. A summary that
# cannot be written says so on stdout and leaves the check's own result alone.
# Windows PowerShell 5.1 compatible on purpose: no ternary, no ??, no PS7 cmdlets.

function ConvertTo-MdCell {
  param([string]$Text, [int]$Max = 220)
  $t = [string]$Text
  if (-not $t) { return '' }
  $t = $t -replace "`r`n", ' ' -replace "`n", ' ' -replace "`r", ' '
  $t = $t -replace '\|', '\|'
  $t = $t -replace '`', "'"
  # A reason is a code token, not HTML: a stray < must not swallow the cell.
  $t = $t -replace '<', '&lt;' -replace '>', '&gt;'
  if ($t.Length -gt $Max) { $t = $t.Substring(0, $Max) + '...' }
  return $t.Trim()
}

function ConvertTo-MdPre {
  param([string]$Text, [int]$Max = 12000)
  $t = [string]$Text
  if (-not $t) { return '' }
  $t = $t -replace '&', '&amp;' -replace '<', '&lt;' -replace '>', '&gt;'
  if ($t.Length -gt $Max) { $t = $t.Substring(0, $Max) + "`n... truncated, full text in results.json" }
  return $t
}

# The one line that says why a row is not a pass. A pass needs no explanation; a
# fail or a could_not_run that does not say why is the ambiguity this whole
# check exists to remove.
function Get-RowWhy {
  param($Row)
  $d = $Row.detail
  if (-not $d) { return '' }
  foreach ($k in @('reason', 'error', 'why', 'note')) {
    $v = $null
    if ($d -is [System.Collections.IDictionary]) { if ($d.Contains($k)) { $v = $d[$k] } }
    else { $v = $d.$k }
    if ($v) { return [string]$v }
  }
  if ($Row.status -eq 'pass') { return '' }
  return ''
}

function Format-CheckSummary {
  param([string]$Title, $Summary, [string]$Note = '')

  $rows = @()
  if ($Summary -and $Summary.results) { $rows = @($Summary.results) }
  $passed = 0; $failed = 0; $cnr = 0
  foreach ($r in $rows) {
    if ($r.status -eq 'pass') { $passed++ }
    elseif ($r.status -eq 'could_not_run') { $cnr++ }
    else { $failed++ }
  }
  if ($Summary -and ($Summary.PSObject.Properties.Name -contains 'passed')) { $passed = [int]$Summary.passed }
  if ($Summary -and ($Summary.PSObject.Properties.Name -contains 'failed')) { $failed = [int]$Summary.failed }
  if ($Summary -and ($Summary.PSObject.Properties.Name -contains 'could_not_run')) { $cnr = [int]$Summary.could_not_run }

  $sb = New-Object System.Text.StringBuilder
  [void]$sb.AppendLine('## ' + $Title)
  [void]$sb.AppendLine('')
  $where = @()
  if ($Summary -and $Summary.machine) { $where += ('machine `' + [string]$Summary.machine + '`') }
  if ($Summary -and $Summary.commit) { $where += ('commit `' + [string]$Summary.commit + '`') }
  if ($Summary -and $Summary.when) { $where += ('at ' + [string]$Summary.when) }
  if ($where.Count -gt 0) { [void]$sb.AppendLine(([string]::Join(' · ', $where))) ; [void]$sb.AppendLine('') }

  # Three verdicts, because there are three facts. A could_not_run is not a
  # pass and it is not a failure: it is a row this machine could not measure.
  # Saying "not green" over zero failing rows hides which of the two happened,
  # and a step whose colour follows failing rows has to say so in words.
  $verdict = '**Not green.**'
  if ($failed -eq 0 -and $cnr -eq 0) { $verdict = '**Green.**' }
  elseif ($failed -eq 0) { $verdict = '**Nothing failed.**' }
  [void]$sb.AppendLine($verdict + ' ' + $passed + ' pass, ' + $failed + ' fail, ' + $cnr + ' could_not_run.')
  if ($cnr -gt 0) { [void]$sb.AppendLine('') ; [void]$sb.AppendLine('A could_not_run is not a pass: the machine could not run the check, so nothing was measured.') }
  if ($Note) { [void]$sb.AppendLine('') ; [void]$sb.AppendLine($Note) }
  [void]$sb.AppendLine('')

  [void]$sb.AppendLine('| # | check | status | ms | why |')
  [void]$sb.AppendLine('| --- | --- | --- | --- | --- |')
  $i = 0
  foreach ($r in $rows) {
    $i++
    $status = [string]$r.status
    if ($status -eq 'fail') { $status = '**FAIL**' }
    elseif ($status -eq 'could_not_run') { $status = '**could_not_run**' }
    $why = ConvertTo-MdCell (Get-RowWhy $r)
    if (-not $why) { if ($r.status -eq 'pass') { $why = '-' } else { $why = '**(no reason given)**' } }
    $line = '| ' + $i + ' | `' + (ConvertTo-MdCell ([string]$r.check) 90) + '` | ' + $status + ' | ' + [string]$r.ms + ' | ' + $why + ' |'
    [void]$sb.AppendLine($line)
  }
  [void]$sb.AppendLine('')

  # Every row, including the passes: a pass is the row whose evidence matters
  # most. The step that carries these rows can go red while a row inside it
  # passed, and then the proof lives in that row's detail, not in the step.
  [void]$sb.AppendLine('### Every row, with what it saw')
  [void]$sb.AppendLine('')
  foreach ($r in $rows) {
    $body = ''
    if ($r.detail) {
      try { $body = ($r.detail | ConvertTo-Json -Depth 8) } catch { $body = [string]$r.detail }
    }
    if (-not $body) { $body = '(no detail)' }
    # A row that is not a pass is open, so the reason is on the page without a
    # click. A pass stays closed: its evidence is there, it is just not shouting.
    $open = ''
    if ($r.status -ne 'pass') { $open = ' open' }
    [void]$sb.AppendLine('<details' + $open + '><summary>' + (ConvertTo-MdCell ([string]$r.check) 90) + ' - ' + [string]$r.status + '</summary>')
    [void]$sb.AppendLine('')
    [void]$sb.AppendLine('<pre>')
    [void]$sb.AppendLine((ConvertTo-MdPre $body))
    [void]$sb.AppendLine('</pre>')
    [void]$sb.AppendLine('')
    [void]$sb.AppendLine('</details>')
    [void]$sb.AppendLine('')
  }
  return $sb.ToString()
}

function Write-StepSummary {
  param([string]$Title, $Summary, [string]$Note = '', [string]$Path = $env:GITHUB_STEP_SUMMARY)

  $md = ''
  try { $md = Format-CheckSummary -Title $Title -Summary $Summary -Note $Note }
  catch {
    Write-Output ('[summary] could not format: ' + $_.Exception.Message)
    return
  }
  # The same text on stdout, so a local run shows what the run page will show.
  Write-Output ('[summary] ' + $Title)
  Write-Output $md
  if (-not $Path) { Write-Output '[summary] not written: no GITHUB_STEP_SUMMARY in this environment'; return }
  try {
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::AppendAllText($Path, $md, $utf8)
    Write-Output ('[summary] written to ' + $Path + ' (' + $md.Length + ' chars)')
  } catch {
    Write-Output ('[summary] could not write: ' + $_.Exception.Message)
  }
}
