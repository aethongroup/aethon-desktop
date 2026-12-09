# Self-test for unit-tests-summary.ps1. Pure PowerShell, no Windows API, no node
# needed: it builds TAP fixtures and asserts what reaches the summary.
#
#   pwsh -NoProfile -File verify/test-unit-tests-summary.ps1
#
# What it guards: the failing test names appear on the page, a skip is shown as a
# skip and not as a pass, zero tests is not a pass, a missing TAP file is
# could_not_run rather than green, and the script never throws.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

$tokens = $null; $errors = $null
[void][System.Management.Automation.Language.Parser]::ParseFile((Join-Path $here 'unit-tests-summary.ps1'), [ref]$tokens, [ref]$errors)
if ($errors -and $errors.Count -gt 0) { Write-Host 'PARSE FAIL'; $errors | ForEach-Object { Write-Host ('  ' + $_.Extent.StartLineNumber + ': ' + $_.Message) }; exit 1 }
Write-Host 'parse ok unit-tests-summary.ps1'

$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ('lucid-tap-' + ([guid]::NewGuid().ToString()).Substring(0,8))
New-Item -ItemType Directory -Path $tmp -Force | Out-Null
$script = Join-Path $here 'unit-tests-summary.ps1'
$fails = @()
function Want($cond, $what) { if (-not $cond) { $script:fails += $what } }

function Run-Case($name, $tapText, $stderrText = $null) {
  $tapPath = Join-Path $tmp ($name + '.tap')
  if ($null -ne $tapText) { [System.IO.File]::WriteAllText($tapPath, $tapText, (New-Object System.Text.UTF8Encoding($false))) }
  # Passed on every case, existing or not: the script reads it only when TAP is
  # missing, and the case that matters is the one where both are.
  $errPath = Join-Path $tmp ($name + '.stderr.txt')
  if ($null -ne $stderrText) { [System.IO.File]::WriteAllText($errPath, $stderrText, (New-Object System.Text.UTF8Encoding($false))) }
  $mdPath = Join-Path $tmp ($name + '.md')
  if (Test-Path $mdPath) { Remove-Item $mdPath -Force }
  New-Item -ItemType File -Path $mdPath | Out-Null
  $env:GITHUB_STEP_SUMMARY = $mdPath
  $out = & pwsh -NoProfile -ExecutionPolicy Bypass -File $script -Tap $tapPath -Stderr $errPath 2>&1 | Out-String
  $md = [System.IO.File]::ReadAllText($mdPath)
  return @{ out = $out; md = $md }
}

# 1. a green suite
$r = Run-Case 'green' @'
TAP version 13
# Subtest: a plain task runs
ok 1 - a plain task runs
# Subtest: a deny sends nothing
ok 2 - a deny sends nothing
1..2
# tests 2
# pass 2
# fail 0
# skipped 0
'@
Want ($r.md -match '\| `unit-tests` \| pass \|') 'a green suite is not a pass row'
Want ($r.md -match '2 tests: 2 pass, 0 fail, 0 skipped\.') 'green test counts missing from the page'

# 2. two failing tests and a skip, names must be on the page
$r = Run-Case 'red' @'
TAP version 13
# Subtest: a plain task runs
ok 1 - a plain task runs
# Subtest: the pipe hands over a plan
    not ok 2 - the pipe hands over a plan
# Subtest: contacts resolve a name
not ok 3 - contacts resolve a name
# Subtest: unix sockets
ok 4 - unix sockets # SKIP unix sockets do not exist on Windows
1..4
# tests 4
# pass 1
# fail 2
# skipped 1
'@
Want ($r.md -match '\| `unit-tests` \| \*\*FAIL\*\* \|') 'a red suite is not a FAIL row'
Want ($r.md -match 'the pipe hands over a plan') 'indented failing name missing'
Want ($r.md -match 'contacts resolve a name') 'failing name missing'
Want ($r.md -match 'unix sockets \(SKIP unix sockets do not exist on Windows\)') 'skip not shown as a skip'
Want ($r.md -match '4 tests: 1 pass, 2 fail, 1 skipped\.') 'red test counts missing from the page'
Want ($r.md -match '2 failing, named in the row and below\.') 'the failing count is not on the page'
Want ($r.md -match '\| \*\*FAIL\*\* \| 0 \| tests_failed: the pipe hands over a plan \(\+1 more\) \|') 'the why cell does not name the failing test'

# 3. a TAP file that was never written
$r = Run-Case 'missing' $null
Want ($r.md -match '\*\*could_not_run\*\*') 'missing tap is not could_not_run'
Want ($r.md -match 'no_tap_file') 'missing tap does not say why'
Want ($r.md -match 'No test result: no_tap_file\.') 'the note does not say there is no result'

# 4. zero tests is not a pass
$r = Run-Case 'empty' @'
TAP version 13
1..0
# tests 0
# pass 0
# fail 0
# skipped 0
'@
Want ($r.md -match 'no_tests_ran') 'zero tests is not flagged'
Want (-not ($r.md -match '\| `unit-tests` \| pass \|')) 'zero tests counted as a pass'

# 5. the script always exits 0, even on a missing file
$env:GITHUB_STEP_SUMMARY = ''
& pwsh -NoProfile -ExecutionPolicy Bypass -File $script -Tap (Join-Path $tmp 'nope.tap') | Out-Null
Want ($LASTEXITCODE -eq 0) 'the summary script did not exit 0'

# node died before writing any TAP: the sentence it printed is the row's reason
$r = Run-Case 'no-tap-with-stderr' $null "node:internal/modules/cjs/loader:1146`nError: Cannot find module './steps.js'"
Want ($r.md -match 'no_tap_file') 'a missing TAP file is not could_not_run'
Want ($r.md -match 'Cannot find module') 'the runner stderr is not on the page'
Want ($r.md -match 'what the test runner printed before it stopped') 'the stderr is not labelled'

# a runner that died silently: say that too, rather than leaving the row empty
$r = Run-Case 'no-tap-empty-stderr' $null ''
Want ($r.md -match 'nothing was written to the stderr file either') 'an empty stderr file is not named'

Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
if ($fails.Count -gt 0) {
  Write-Host ('ASSERT FAIL: ' + ($fails -join ' | '))
  exit 1
}
Write-Host 'ALL ASSERTIONS PASS'
