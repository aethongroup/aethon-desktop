# LUCID compose-only sending - Windows check.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File verify/compose-check.ps1 -OutDir artifacts
#
# Separate from windows-check.ps1 on purpose: the typing fix is being isolated in
# its own run, and a new row in that script would muddy which change moved which
# number. Three rows, each pass or fail with the reason:
#   handlers      what this machine can open (WhatsApp protocol, default mail)
#   clipboard     the exact approved words survive into the clipboard, unchanged
#   never-sends   the compose script has no key path at all (static, on the file)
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

function Check($name, $body) {
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $detail = $null
  $status = 'fail'
  try {
    $detail = & $body
    if ($detail -is [hashtable] -and $detail.ContainsKey('status')) { $status = $detail.status }
    elseif ($detail -is [hashtable] -and $detail.ok) { $status = 'pass' }
  } catch {
    $detail = @{ error = $_.Exception.Message }
  }
  $row = [ordered]@{ check = $name; status = $status; ms = $sw.ElapsedMilliseconds; detail = $detail }
  [void]$results.Add($row)
  Write-Output (($row | ConvertTo-Json -Depth 6 -Compress))
}

Check 'handlers' {
  $r = & (Join-Path $psDir 'compose.ps1') -Mode 'probe' | ConvertFrom-Json
  # Neither handler being installed is not a failure of the code; it is this
  # machine. The clipboard path still works, so the row reports what is there.
  @{ ok = [bool]$r.ok; whatsapp = [bool]$r.whatsapp; mail = [bool]$r.mail; mail_progid = [string]$r.mail_progid }
}

Check 'clipboard' {
  $phrase = 'التقرير جاهز يا سارة، شوفيه وقولّي رأيك.'
  $work = Join-Path $env:TEMP ('lucid-compose-' + ([guid]::NewGuid().ToString()).Substring(0, 8))
  New-Item -ItemType Directory -Path $work -Force | Out-Null
  $reqFile = Join-Path $work 'req.json'
  $req = @{ mode = 'clipboard'; uri = $null; text = $phrase; app = 'WhatsApp'; wait_ms = 0 }
  $noBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($reqFile, ($req | ConvertTo-Json -Compress), $noBom)
  $r = & (Join-Path $psDir 'compose.ps1') -Mode 'open' -RequestFile $reqFile | ConvertFrom-Json
  Start-Sleep -Milliseconds 200
  $got = ''
  try { $got = [string](Get-Clipboard -Raw) } catch { }
  @{ ok = ([bool]$r.ok -and $got.Trim() -eq $phrase); compose_ok = [bool]$r.ok; clipboard = [bool]$r.clipboard; got = $got.Trim(); expected = $phrase; sent = $false }
}

Check 'never-sends' {
  $src = [System.IO.File]::ReadAllText((Join-Path $psDir 'compose.ps1'))
  $hits = @()
  foreach ($needle in @('SendInput', 'mouse_event', 'VK_RETURN', '0x0D', 'SendKeys')) {
    if ($src -match [regex]::Escape($needle)) { $hits += $needle }
  }
  @{ ok = ($hits.Count -eq 0); forbidden_found = $hits; note = 'compose.ps1 must have no way to press a key or click' }
}

$passed = @($results | Where-Object { $_.status -eq 'pass' }).Count
$failed = @($results | Where-Object { $_.status -eq 'fail' }).Count
$summary = [ordered]@{
  machine = $env:COMPUTERNAME
  commit = $env:GITHUB_SHA
  when = (Get-Date).ToString('s')
  passed = $passed
  failed = $failed
  green = ($failed -eq 0)
  results = $results
}
$json = $summary | ConvertTo-Json -Depth 6
$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText((Join-Path $OutDir 'compose-results.json'), $json, $utf8)
Write-Output $json
if ($failed -gt 0) { exit 1 }
exit 0
