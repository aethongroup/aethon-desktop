<#
The capability probe and an actual attempt must give the same answer.

Run 48456112239 found them disagreeing on a provisioned machine: three ways of asking
built an ar-SA engine and the app's own -Path call read text, while ps/ocr.ps1 -Languages
reported no engine. LUCID then told the user Arabic OCR was unavailable where it worked.
A probe that disagrees with the call the product makes is broken whichever way round it
is, so this row refuses to let the two answers stand apart.

It measures, in the product host (powershell.exe 5.1, the one src/win/ps.js spawns):
  probe      ps/ocr.ps1 -Languages      -> create_ar, engine_lang, reason
  attempt    ps/ocr.ps1 -Path <image>   -> ok, or the engine's own reason and error

and reports:
  passed         both said yes, or both said no
  failed         they disagree, with both answers printed so the next reader can see which
                 one moved
  not measured   the image could not be drawn, so no attempt was possible

The drawn word is compared whole, so a read that comes back as something else is printed
rather than counted as Arabic.

Exit: 0 the two agreed, 1 they disagree, 3 the row could not measure. Three states, because
"nothing could be measured" and "the probe and the call agreed" must never be the same word:
a machine that cannot draw is not a machine whose probe is wrong, and it is not a pass
either. The verdict file carries the state, so the row that reads the verdicts names it and
a could-not-measure never counts as a pass.
#>
[CmdletBinding()]
param([string]$OutDir = 'artifacts')

$ErrorActionPreference = 'Continue'

$probe = [pscustomobject]@{ ok = $false; create_ar = $false; engine_lang = ''; reason = '(probe did not answer)'; available = @(); host = '' }
$call = [pscustomobject]@{ ok = $false; reason = '(attempt did not run)'; lines = @() }
$word = 'مرحبا'
$drawn = $false
$readText = ''
$wordExact = 'not attempted'
$state = 'not measured'
$why = ''
$imagePath = ''

try {
  $raw = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File ./ps/ocr.ps1 -Languages | ConvertFrom-Json
  if ($null -ne $raw) { $probe = $raw }
} catch { $probe.reason = 'the probe could not be started: ' + $_.Exception.Message }

try {
  Add-Type -AssemblyName System.Drawing
  $imagePath = Join-Path $env:RUNNER_TEMP 'ocr-agreement.png'
  if (-not $env:RUNNER_TEMP) { $imagePath = Join-Path $env:TEMP 'ocr-agreement.png' }
  $bmp = New-Object System.Drawing.Bitmap 900, 220
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::White)
  $font = New-Object System.Drawing.Font('Arial', 48)
  $g.DrawString($word, $font, [System.Drawing.Brushes]::Black, 20, 60)
  $g.Dispose()
  $bmp.Save($imagePath, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  $drawn = $true
} catch {
  $drawn = $false
  $why = 'the image could not be drawn (' + $_.Exception.Message + '), so no attempt was possible'
}

if ($drawn) {
  try {
    $raw2 = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File ./ps/ocr.ps1 -Path $imagePath -Lang ar | ConvertFrom-Json
    if ($null -ne $raw2) { $call = $raw2 }
  } catch { $call.reason = 'the attempt could not be started: ' + $_.Exception.Message }
  if ($call.ok) {
    $readText = ((($call.lines | ForEach-Object { $_.text }) -join ' ') -replace '\s+', ' ').Trim()
    if ($readText -eq $word) { $wordExact = 'yes' } else { $wordExact = 'no' }
  }
  $probeYes = [bool]$probe.create_ar
  $callYes = [bool]$call.ok
  if ($probeYes -eq $callYes) {
    $state = 'passed'
    if ($probeYes) { $why = 'the probe says an ar-SA engine can be built and the call the app makes read the image' }
    else { $why = 'the probe says no ar-SA engine and the call the app makes could not read either (' + [string]$call.reason + ')' }
  } else {
    $state = 'failed'
    if ($probeYes) {
      $why = 'the probe says an ar-SA engine can be built and the call the app makes failed (' + [string]$call.reason + '). A probe that is right about a call that does not work is still the wrong answer to give the user'
    } else {
      $why = 'the probe says no ar-SA engine (reason: ' + [string]$probe.reason + ') while the call the app makes read the image. LUCID would tell the user Arabic OCR is unavailable on a machine where it works'
    }
  }
}

$probeLine = 'probe: create_ar=' + $probe.create_ar + ' engine_lang=' + $probe.engine_lang + ' reason=' + $probe.reason + ' available=' + (@($probe.available) -join ',') + ' host=' + $probe.host
$callLine = 'attempt: ok=' + $call.ok + ' reason=' + $call.reason + ' lines=' + (@($call.lines).Count) + ' text=' + $(if ($readText) { $readText } else { '(none)' })
$md = @(
  '### The OCR probe agrees with the call the app makes', '',
  $probeLine, '',
  $callLine, '',
  ('Arabic word drawn: ' + $word), '',
  ('Arabic word read back exactly: ' + $wordExact), '',
  ('State: ' + $state), '',
  ('Why: ' + $why), '')
Write-Output ($md -join "`n")
if ($env:GITHUB_STEP_SUMMARY) { Add-Content -Path $env:GITHUB_STEP_SUMMARY -Value ($md -join "`n") -Encoding utf8 }
Write-Output ('::notice title=VERDICT:ocr-probe-agrees-with-the-call::' + $state + ' | ' + $why + ' | ' + $probeLine + ' | ' + $callLine + ' | arabic_word_exact=' + $wordExact)

if ($OutDir) {
  New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
  ([pscustomobject]@{ state = $state; why = $why; probe = $probe; attempt = $call; arabic_word_exact = $wordExact; text = $readText }) | ConvertTo-Json -Depth 6 | Set-Content -Path (Join-Path $OutDir 'ocr-agreement.json') -Encoding utf8
}

# The verdict file the reader grades. Written for all three states, because a row that only writes
# itself when it passed is a row whose absence has to be guessed at.
$verdictRoot = $env:RUNNER_TEMP
if (-not $verdictRoot) { $verdictRoot = $env:TEMP }
$verdictDir = Join-Path $verdictRoot 'verdicts'
New-Item -ItemType Directory -Force -Path $verdictDir | Out-Null
$verdictLine = switch ($state) {
  'passed' { 'passed' }
  'failed' { 'failed: ' + $why }
  default  { 'not measured: ' + $why }
}
Set-Content -Path (Join-Path $verdictDir 'ocr-agreement.txt') -Value $verdictLine -Encoding utf8

if ($state -eq 'failed') { exit 1 }
if ($state -ne 'passed') { exit 3 }
exit 0
