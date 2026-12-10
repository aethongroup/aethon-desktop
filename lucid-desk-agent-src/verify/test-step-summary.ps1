$ErrorActionPreference = 'Stop'
# Self-test for step-summary.ps1. Pure PowerShell: no Windows API, no Excel, no
# Notepad. Run it with pwsh on any machine:
#
#   pwsh -NoProfile -File verify/test-step-summary.ps1
#
# It fails loudly if the summary stops showing a row, drops a reason, mangles
# Arabic, escapes a table cell wrong, writes a BOM, or stops appending.
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

# 1. parse every script that changed
foreach ($f in @('step-summary.ps1','windows-check.ps1','capabilities-check.ps1','excel-check.ps1','contacts-check.ps1')) {
  $tokens = $null; $errors = $null
  [void][System.Management.Automation.Language.Parser]::ParseFile((Join-Path $here $f), [ref]$tokens, [ref]$errors)
  if ($errors -and $errors.Count -gt 0) {
    Write-Host ("PARSE FAIL " + $f)
    $errors | ForEach-Object { Write-Host ("  " + $_.Extent.StartLineNumber + ": " + $_.Message) }
    exit 1
  }
  Write-Host ("parse ok " + $f)
}

. (Join-Path $here 'step-summary.ps1')

# 2. synthetic rows shaped like the real ones
$results = @(
  [ordered]@{ check='sendinput-typing'; status='pass'; ms=2418; detail=[ordered]@{ sent_events=28; expected_events=28; struct_size=40; got='لوسيد جاهز 123'; expected='لوسيد جاهز 123'; ok=$true } },
  [ordered]@{ check='file-scan-and-delete'; status='fail'; ms=120; detail=[ordered]@{ reason='files_remain'; left=3 } },
  [ordered]@{ check='capture'; status='could_not_run'; ms=8; detail=[ordered]@{ reason='no_interactive_desktop'; error='Access is denied' } },
  [ordered]@{ check='messy-text'; status='fail'; ms=5; detail=[ordered]@{ reason='a | pipe and a `backtick`'; note="line one`nline two" } },
  [ordered]@{ check='nothing-in-detail'; status='pass'; ms=1; detail=$null },
  [ordered]@{ check='angle-brackets'; status='fail'; ms=2; detail=[ordered]@{ reason='<no output>' } }
)
$summary = [ordered]@{
  machine = 'runnervm7aejq'; commit = 'e615aa5d45884b3ed790faa9ae55a40609cfa9d2'; when = '2026-12-09T23:16:28'
  passed = 2; failed = 2; could_not_run = 1; green = $false; results = $results
}

$path = Join-Path ([System.IO.Path]::GetTempPath()) ('lucid-step-summary-' + ([guid]::NewGuid().ToString()).Substring(0,8) + '.md')
if (Test-Path $path) { Remove-Item $path -Force }
New-Item -ItemType File -Path $path | Out-Null
$env:GITHUB_STEP_SUMMARY = $path
Write-StepSummary -Title 'windows-check' -Summary $summary
$md = [System.IO.File]::ReadAllText($path)
$bytes = [System.IO.File]::ReadAllBytes($path)

# 3. assertions on the produced markdown
$fails = @()
function Want($cond, $what) { if (-not $cond) { $script:fails += $what } }
Want ($md -match '## windows-check') 'missing title'
Want ($md -match '\*\*Not green\.\*\* 2 pass, 3 fail, 1 could_not_run\.') 'missing verdict line'
Want ($md -match 'machine `runnervm7aejq`') 'missing machine'
Want (([regex]::Matches($md, '(?m)^\| \d+ \|')).Count -eq 6) 'table does not have 6 rows'
Want (([regex]::Matches($md, '\*\*FAIL\*\*')).Count -eq 3) 'FAIL count is not 3'
Want ($md -match '\*\*could_not_run\*\*') 'could_not_run not marked'
Want ($md -match 'files_remain') 'fail reason not in the table'
Want ($md -match 'no_interactive_desktop') 'cnr reason not in the table'
Want ($md -match 'a \\\| pipe') 'pipe not escaped'
Want ($md -match 'لوسيد جاهز 123') 'arabic not preserved'
Want (([regex]::Matches($md, '<details')).Count -eq 6) 'details block count is not 6 (every row needs one)'
Want (([regex]::Matches($md, '<details open>')).Count -eq 4) 'the four rows that are not passes should be open'
Want ($md -match 'Every row, with what it saw') 'no evidence section'
Want ($md -match 'the machine could not run the check, so nothing was measured') 'cnr explanation missing'
$table = ($md -split '<details>')[0]
Want (-not ($table -match "line two")) 'a newline leaked into a table cell'
Want ($bytes[0] -ne 0xEF) 'file starts with a BOM'
Want (([regex]::Matches($md, '## windows-check')).Count -eq 1) 'duplicate title'

# 4. appending, and the same call a second time for another script
Write-StepSummary -Title 'capabilities-check' -Summary $summary -Note 'Exit 0 nothing failed, 1 fail.'
$md2 = [System.IO.File]::ReadAllText($path)
Want (($md2 -match '## windows-check') -and ($md2 -match '## capabilities-check')) 'second summary did not append'
Want ($md2 -match 'Exit 0 nothing failed') 'note not written'

# 4b. zero failing rows and a row this machine could not measure: the verdict has
# to say which of the two happened. "Not green" over zero fails is the shape that
# teaches a reader nothing, and the step's colour now follows failing rows only.
$cnrOnly = [ordered]@{
  machine = 'runnervm7aejq'; commit = 'e615aa5'; when = '2026-12-09T23:16:28'
  passed = 1; failed = 0; could_not_run = 1; green = $false
  results = @(
    [ordered]@{ check='system'; status='pass'; ms=129; detail=[ordered]@{ ok=$true } },
    [ordered]@{ check='converters'; status='could_not_run'; ms=13; detail=[ordered]@{ reason='no_converter_installed' } }
  )
}
Write-StepSummary -Title 'rows-only' -Summary $cnrOnly
$md3 = [System.IO.File]::ReadAllText($path)
$block = ($md3 -split '## rows-only')[1]
Want ($block -match '\*\*Nothing failed\.\*\* 1 pass, 0 fail, 1 could_not_run\.') 'middle verdict missing when nothing failed but a row was not measured'
Want (-not ($block -match '\*\*Not green\.\*\*')) 'zero failing rows still reported as not green'
Want ($block -match 'A could_not_run is not a pass') 'middle verdict dropped the could_not_run explanation'

# 5. no summary path at all: must not throw
Remove-Item Env:\GITHUB_STEP_SUMMARY
Write-StepSummary -Title 'no-path' -Summary $summary

if ($fails.Count -gt 0) {
  Write-Host ("ASSERT FAIL: " + ($fails -join ' | '))
  Write-Host '--- produced markdown ---'
  Write-Host $md2
  exit 1
}
Write-Host 'ALL ASSERTIONS PASS'
Write-Host '--- produced markdown ---'
Write-Host $md2
