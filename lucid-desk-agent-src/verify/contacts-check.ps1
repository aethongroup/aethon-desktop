# What Windows itself returns for contacts, on this machine.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File verify/contacts-check.ps1 -OutDir artifacts
#
# Two rows, and both of them are answers: whether the WinRT contact store opens
# at all, and what came out of it. Phone numbers are counted, never printed, so a
# CI log cannot leak anybody's address book.
param(
  [string]$OutDir = 'artifacts'
)
$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$psDir = Join-Path (Split-Path -Parent $here) 'ps'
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

$script:probe = $null
Check 'store-opens' {
  $script:probe = & (Join-Path $psDir 'contacts.ps1') -Mode 'list' | ConvertFrom-Json
  if (-not $script:probe.ok) {
    return @{ status = 'could_not_run'; reason = [string]$script:probe.reason; error = [string]$script:probe.error; note = 'the WinRT contact store did not open on this machine' }
  }
  @{ ok = $true; count = [int]$probe.count; source = [string]$probe.source }
}

Check 'what-came-out' {
  if (-not $script:probe -or -not $script:probe.ok) { return @{ status = 'could_not_run'; reason = 'store_did_not_open'; note = 'nothing to inspect' } }
  $list = @($script:probe.contacts)
  $withPhone = @($list | Where-Object { $_.phones -and @($_.phones).Count -gt 0 })
  $withEmail = @($list | Where-Object { $_.emails -and @($_.emails).Count -gt 0 })
  $named = @($list | Where-Object { $_.name })
  @{
    ok = $true
    total = $list.Count
    with_a_phone = $withPhone.Count
    with_an_email = $withEmail.Count
    with_a_name = $named.Count
    usable_for_sending = $withPhone.Count
    note = 'a phone number is what compose needs to address a chat; numbers are counted, never printed'
  }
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
$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText((Join-Path $OutDir 'contacts-results.json'), $json, $utf8)
Write-Output $json
Write-StepSummary -Title 'contacts-check' -Summary $summary -Note 'Exit 0 all pass, 1 at least one fail, 2 at least one could_not_run (the machine could not run it, so nothing was measured).'
if ($failed -gt 0) { exit 1 }
if ($cnr -gt 0) { exit 2 }
exit 0
