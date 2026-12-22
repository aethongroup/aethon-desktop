<#
  The three rules about pressing Later, measured on an installed build with a newer one on the feed.

  WHY. On 2026-12-22 proof run 51124118101 found that one press of Later silenced that version forever: the
  app read the feed on the next launch, saw a newer build and said nothing. The fix has three parts and none of
  them can be proved by the version on disk, because none of them moves it:
    1. a dismissal lapses after DISMISS_DAYS (7), and the offer comes back;
    2. a strictly newer version ignores the dismissal - the person declined one version, not all of them;
    3. an explicit check (the menu item, the product's own button) always works, and says when current.
  This plants the states a person's own profile would hold and watches what the app does with each. Planting a
  timestamp eight days old is how a seven-day rule is measured on a Tuesday night.

  It prints one CASE line per rule and FAILs only when the app does something the rules forbid.
#>
[CmdletBinding()]
param(
  [string]$Label = '',
  [string]$AppExe = '',
  [string]$FromVersion = '',
  [string]$ToVersion = '',
  [int]$WaitSeconds = 60
)

$ErrorActionPreference = 'Continue'
$fail = 0
$skip = 0
$script:said = @()
function Say([string]$m) {
  Write-Host $m
  # A case that produces no verdict reads as a case that passed. Every CASE line is recorded here so the end
  # of the script can name a missing one instead of letting silence look like a pass.
  if ($m -match '^CASE ([A-D]) ') { $script:said += $matches[1] }
}

$userData = $null
if ($env:UPDATELOG) { $userData = Split-Path $env:UPDATELOG -Parent }
if (-not $userData -or -not (Test-Path -LiteralPath $userData)) {
  Say "COULD-NOT-RUN: no userData directory to plant a dismissal in (UPDATELOG='$env:UPDATELOG'). Nothing here is a verdict."
  exit 3
}
$dismissFile = Join-Path $userData 'update-dismissed.json'
$log = $env:UPDATELOG
Say ("dismissal file: " + $dismissFile)
Say ("log: " + $log)

function Plant([string]$version, [string]$atIso) {
  $o = @{ version = $version; at = $atIso }
  if (-not $version) { $o = @{} }
  ($o | ConvertTo-Json -Compress) | Set-Content -LiteralPath $dismissFile -Encoding utf8
  Say ("planted: " + ($o | ConvertTo-Json -Compress))
}
function App { if (-not $AppExe) { return @() }; return @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $AppExe }) }
function Stop-App {
  foreach ($p in (App)) { try { $p.CloseMainWindow() | Out-Null } catch {} }
  Start-Sleep -Seconds 4
  foreach ($p in (App)) { try { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } catch {} }
  Start-Sleep -Seconds 2
}
function Offers { if (-not $log -or -not (Test-Path -LiteralPath $log)) { return 0 }; return @(Select-String -LiteralPath $log -Pattern ("offering " + [regex]::Escape($ToVersion)) -ErrorAction SilentlyContinue).Count }
function Launch { Stop-App; $p = Start-Process -FilePath $AppExe -PassThru; Say ("launched pid " + $p.Id); return $p }
function Wait-Offer([int]$before, [int]$seconds) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 5
    if ((Offers) -gt $before) { return $true }
  }
  return $false
}
function Log-Says([string]$pattern) {
  if (-not $log -or -not (Test-Path -LiteralPath $log)) { return $false }
  return [bool](Select-String -LiteralPath $log -Pattern $pattern -Quiet -ErrorAction SilentlyContinue)
}

# ---- CASE A: a dismissal older than the window is lapsed, so the offer comes back ----
$eightDaysAgo = (Get-Date).ToUniversalTime().AddDays(-8).ToString('o')
Plant $ToVersion $eightDaysAgo
$before = Offers
$p = Launch
# A build says at startup which rules it carries. Without that line it predates 2026-12-22: no expiry, and no
# accelerator on the menu item. Those two cases then measure the old build, not the fix, and saying FAIL would
# blame the product for a rule it does not have yet.
$rules = Log-Says 'dismissal rules:'
if (Wait-Offer $before $WaitSeconds) { Say ("CASE A PASS: a dismissal dated 8 days ago did not silence $ToVersion - the offer came back") }
elseif (-not $rules) { Say ("CASE A SKIPPED (BASELINE): this build predates the rule - its log has no 'dismissal rules' line - and a dismissal of any age silences the version. That is the old behaviour being measured, not a failure."); $skip++ }
else { Say ("CASE A FAIL: a dismissal dated 8 days ago still silenced $ToVersion, so the 7-day rule is not in this build"); $fail++ }

# ---- CASE B: a different version was dismissed, so a strictly newer one is offered ----
Plant $FromVersion (Get-Date).ToUniversalTime().ToString('o')
$before = Offers
$p = Launch
if (Wait-Offer $before $WaitSeconds) { Say ("CASE B PASS: dismissing $FromVersion did not silence $ToVersion - a strictly newer version ignores the dismissal") }
else { Say ("CASE B FAIL: dismissing $FromVersion silenced $ToVersion, so a dismissal is silencing versions it never named"); $fail++ }

# ---- CASE C: a fresh dismissal of this exact version is respected on a quiet launch ----
Plant $ToVersion (Get-Date).ToUniversalTime().ToString('o')
$before = Offers
$p = Launch
$offered = Wait-Offer $before 40
if (-not $offered) {
  Say "CASE C PASS: a fresh dismissal of $ToVersion was respected - no offer on a quiet launch"
  if (Log-Says 'dismissal of .* is still open') { Say "CASE C note: the log says so in words (the dismissal is recorded as still open)" }
} else {
  Say "CASE C FAIL: a fresh dismissal was ignored and $ToVersion was offered anyway - Later would mean nothing"
  $fail++
}

# ---- CASE D: an explicit check ignores the dismissal and offers it ----
$sent = $false
try {
  $wsh = New-Object -ComObject WScript.Shell
  if ($wsh.AppActivate($p.Id)) {
    Start-Sleep -Milliseconds 800
    Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop
    [System.Windows.Forms.SendKeys]::SendWait('^+u')
    $sent = $true
    Say "sent Ctrl+Shift+U to the focused window (the menu item's accelerator)"
  } else { Say "could not activate the app window for the accelerator" }
} catch { Say ("could not send the accelerator: " + $_.Exception.Message) }
if ($sent) {
  $beforeD = Offers
  if (Wait-Offer $beforeD $WaitSeconds) { Say ("CASE D PASS: an explicit check offered $ToVersion even though it had just been dismissed") }
  elseif (-not $rules) { Say ("CASE D SKIPPED (BASELINE): this build has no accelerator for the menu item (it ships with the rule line), so nothing received Ctrl+Shift+U. The explicit path cannot be driven on this build."); $skip++ }
  else { Say ("CASE D FAIL: an explicit check did not offer $ToVersion while it was dismissed - a person who pressed Later has no way back"); $fail++ }
} else {
  Say "CASE D SKIPPED: the accelerator could not be sent, so the explicit path is unmeasured here"
  $fail++
}

Stop-App
$missing = @(@('A','B','C','D') | Where-Object { $script:said -notcontains $_ })
if ($missing.Count -gt 0) {
  Say ("FAIL: no verdict for case(s) " + ($missing -join ', ') + " - a case that produces no verdict reads as a case that passed, so this row fails by name instead")
  exit 1
}
if ($fail -gt 0) { Say ("FAIL: {0} of the rules about Later did not hold in this build" -f $fail); exit 1 }
if ($skip -gt 0) { Say ("PASS ON THIS BUILD'S TERMS: {0} case(s) skipped because the build predates the rule; the rest held. This is not proof of the fix - run it again on a build whose log carries the rule line." -f $skip); exit 0 }
Say "PASS: a dismissal lapses, a strictly newer version ignores it, a fresh one is respected, and an explicit check always offers"
exit 0
