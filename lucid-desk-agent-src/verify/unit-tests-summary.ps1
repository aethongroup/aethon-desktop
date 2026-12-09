# LUCID verify - put the unit-test result on the run page.
#
# A failing test step used to be a step conclusion and nothing else: the names
# lived in a log that needs a login to read, so the first question after a red
# run was always "which test". This reads the TAP file the test step writes and
# puts the counts, the failing test names and the skipped names on the summary.
#
#   node --test --test-reporter=spec --test-reporter-destination=stdout `
#     --test-reporter=tap --test-reporter-destination=artifacts/unit-tests.tap "test/**/*.test.js"
#   pwsh -NoProfile -File verify/unit-tests-summary.ps1 -Tap artifacts/unit-tests.tap
#
# It always exits 0. The test step's own exit code decides the job; this only
# reports what that step saw.
param(
  [string]$Tap = 'artifacts/unit-tests.tap',
  # Where the test step sent node's stderr. A runner that dies before it writes any
  # TAP leaves the row with no reason unless that sentence is carried, and a row
  # that says only no_tap_file sends the reader to a log that needs a login.
  [string]$Stderr = ''
)

$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'step-summary.ps1')

$results = New-Object System.Collections.ArrayList

function Read-TapCount($lines, $name) {
  # The last match, not the first: a nested suite can print its own counters,
  # and the top-level totals come last.
  $found = -1
  foreach ($l in $lines) {
    $m = [regex]::Match($l, '^\s*#\s*' + $name + '\s+(\d+)\s*$')
    if ($m.Success) { $found = [int]$m.Groups[1].Value }
  }
  return $found
}

$status = 'could_not_run'
$detail = [ordered]@{ tap = $Tap }

if (-not (Test-Path -LiteralPath $Tap)) {
  $detail.reason = 'no_tap_file'
  $detail.note = 'the test step did not write TAP, so this run measured no tests'
  # What node printed on its way out, verbatim, trimmed to the tail: the sentence
  # that says why it died is the whole value of this row.
  if ($Stderr -and (Test-Path -LiteralPath $Stderr)) {
    $err = ''
    try { $err = ([System.IO.File]::ReadAllText($Stderr, [System.Text.Encoding]::UTF8)).Trim() } catch { $err = '' }
    if ($err) {
      $detail.stderr_path = $Stderr
      if ($err.Length -gt 4000) { $err = '...' + $err.Substring($err.Length - 4000) }
      $detail.stderr = $err
      $detail.stderr_note = 'what the test runner printed before it stopped'
    } else {
      $detail.stderr_note = 'nothing was written to the stderr file either'
    }
  }
} else {
  $raw = @(Get-Content -LiteralPath $Tap -Encoding UTF8)
  $detail.lines = $raw.Count
  $tests = Read-TapCount $raw 'tests'
  $passCount = Read-TapCount $raw 'pass'
  $failCount = Read-TapCount $raw 'fail'
  $skipCount = Read-TapCount $raw 'skipped'
  $detail.tests = $tests
  $detail.pass = $passCount
  $detail.fail = $failCount
  $detail.skipped = $skipCount

  # Names verbatim, in the order the runner printed them. A TAP name can carry
  # a trailing '# SKIP <reason>' or '# TODO', so it is split off rather than
  # shown as part of the test's name.
  $failedNames = New-Object System.Collections.ArrayList
  $skippedNames = New-Object System.Collections.ArrayList
  foreach ($l in $raw) {
    $m = [regex]::Match($l, '^\s*not ok \d+\s*-\s*(.+)$')
    if ($m.Success) {
      $name = $m.Groups[1].Value.Trim()
      $sk = [regex]::Match($name, '^(.*?)\s*#\s*(SKIP|TODO)\s*(.*)$')
      if ($sk.Success) { [void]$skippedNames.Add($sk.Groups[1].Value.Trim() + ' (' + $sk.Groups[2].Value + ' ' + $sk.Groups[3].Value.Trim() + ')') }
      else { [void]$failedNames.Add($name) }
      continue
    }
    $m2 = [regex]::Match($l, '^\s*ok \d+\s*-\s*(.+?)\s*#\s*(SKIP|TODO)\s*(.*)$')
    if ($m2.Success) {
      [void]$skippedNames.Add($m2.Groups[1].Value.Trim() + ' (' + $m2.Groups[2].Value + ' ' + $m2.Groups[3].Value.Trim() + ')')
    }
  }
  if ($failedNames.Count -gt 0) { $detail.failing = @($failedNames | Select-Object -First 40) ; $detail.failing_count = $failedNames.Count }
  if ($skippedNames.Count -gt 0) { $detail.skipped_names = @($skippedNames | Select-Object -First 40) }

  if ($tests -lt 0) {
    $detail.reason = 'tap_has_no_counts'
  } elseif ($tests -eq 0) {
    # Zero tests is not a pass. A suite that ran nothing measured nothing.
    $status = 'could_not_run'
    $detail.reason = 'no_tests_ran'
  } elseif ($failCount -gt 0) {
    $status = 'fail'
    # The why column names the test. A bare code would send the reader looking.
    if ($detail.Contains('failing') -and $failedNames.Count -gt 0) {
      $why = 'tests_failed: ' + $failedNames[0]
      if ($failedNames.Count -gt 1) { $why = $why + ' (+' + ($failedNames.Count - 1) + ' more)' }
      $detail.reason = $why
    } else {
      $detail.reason = 'fail_count_without_names'
    }
  } else {
    $status = 'pass'
  }
}

[void]$results.Add([ordered]@{ check = 'unit-tests'; status = $status; ms = 0; detail = $detail })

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
# The verdict line counts rows, and there is one row here. The numbers a person
# wants are the tests, so they get their own line.
$note = ''
if ($detail.Contains('tests') -and $detail.tests -ge 0) {
  $note = '' + $detail.tests + ' tests: ' + $detail.pass + ' pass, ' + $detail.fail + ' fail, ' + $detail.skipped + ' skipped.'
  if ($detail.Contains('failing_count') -and $detail.failing_count -gt 0) {
    $note = $note + ' ' + $detail.failing_count + ' failing, named in the row and below.'
  }
} elseif ($detail.Contains('reason')) {
  $note = 'No test result: ' + $detail.reason + '.'
}
Write-StepSummary -Title 'unit-tests' -Summary $summary -Note $note
exit 0
