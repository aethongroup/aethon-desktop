<#
  Pressing Later is a promise the app makes to the person: not now, ask me again. This measures whether the
  promise is kept.

  WHY IT IS ITS OWN FILE. The proof presses Update now and reads the version afterwards, which is the whole
  story for a person who accepts. A person who declines is a different story with the same two questions - does
  the app still work, and does it offer the same build again next time - and nothing in that proof covers it.
  A user who presses Later once and never hears about the update again is stuck on an old build with no way to
  know, and no version check on disk can see that.

  WHAT IT DOES. Records the version, stops the app, relaunches it from the same exe, and watches update.log for
  a new offer of the same version after the relaunch. Then it says which happened:
    LATER-PATH: OFFER-REPEATED   the app offered <to> again after a quit and a relaunch
    LATER-PATH: NO-OFFER         it did not, inside the window
  It does not decide whether that is right - that is a product decision recorded in known-issues - but a
  relaunch that fails is a real defect and this exits 1 for it.
#>
[CmdletBinding()]
param(
  [string]$Label = '',
  [string]$AppExe = '',
  [string]$FromVersion = '',
  [string]$ToVersion = '',
  [int]$WaitOfferSeconds = 120
)

$ErrorActionPreference = 'Continue'

function Find-Log {
  if ($env:UPDATELOG -and (Test-Path -LiteralPath $env:UPDATELOG)) { return $env:UPDATELOG }
  $f = Get-ChildItem $env:APPDATA -Filter 'update.log' -Recurse -File -ErrorAction SilentlyContinue |
       Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($f) { return $f.FullName }
  return ''
}
function Get-App {
  if (-not $AppExe) { return @() }
  return @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $AppExe })
}
function Count-Offers([string]$path, [string]$version) {
  if (-not $path -or -not (Test-Path -LiteralPath $path)) { return 0 }
  return @(Select-String -LiteralPath $path -Pattern ("offering " + [regex]::Escape($version)) -ErrorAction SilentlyContinue).Count
}

$log = Find-Log
Write-Host ("later: log " + $log)

$running = Get-App
Write-Host ("later: the app is still running after Later: {0}" -f ($running.Count -gt 0))
$before = Count-Offers $log $ToVersion
Write-Host ("later: offers of {0} in the log before the relaunch: {1}" -f $ToVersion, $before)

# Quit it the way a person would, and wait for the exe to be released.
foreach ($p in $running) { try { $p.CloseMainWindow() | Out-Null } catch {} }
Start-Sleep -Seconds 5
$running = Get-App
foreach ($p in $running) { try { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } catch {} }
Start-Sleep -Seconds 3
$still = Get-App
if ($still.Count -gt 0) { Write-Host ("later: the app did not quit ({0} still running); stopping it for the relaunch" -f $still.Count) }

# Relaunch from the same exe.
$relaunchAt = Get-Date
try { $p2 = Start-Process -FilePath $AppExe -PassThru } catch { Write-Host ("FAIL: the app did not relaunch after Later - " + $_.Exception.Message); exit 1 }
Write-Host ("later: relaunched pid {0} at {1:o}" -f $p2.Id, $relaunchAt)

# Wait for a fresh offer of the same version.
$deadline = (Get-Date).AddSeconds($WaitOfferSeconds)
$repeated = $false
while ((Get-Date) -lt $deadline) {
  Start-Sleep -Seconds 5
  $now = Count-Offers $log $ToVersion
  if ($now -gt $before) { $repeated = $true; break }
  if ($p2.HasExited) { Write-Host "later: the relaunched app exited on its own"; break }
}

$alive = -not $p2.HasExited
$v = ''
try {
  . ./tools/release/resolve-install.ps1
  $v = (Resolve-Install -Product $Label).FileVersion
} catch { $v = '' }
Write-Host ("later: after the relaunch the app is running: {0}; installed version '{1}'" -f $alive, $v)
if ($log -and (Test-Path -LiteralPath $log)) {
  Write-Host "--- the updater's log after the relaunch"
  Get-Content -LiteralPath $log | Select-Object -Last 20 | ForEach-Object { Write-Host ("  " + $_) }
}

if (-not $alive) { Write-Host "FAIL: the app did not stay running after Later and a relaunch"; exit 1 }
if ($repeated) { Write-Host ("LATER-PATH: OFFER-REPEATED - the app offered {0} again after a quit and a relaunch" -f $ToVersion) }
else { Write-Host ("LATER-PATH: NO-OFFER - after {0}s the app did not offer {1} again on a fresh launch" -f $WaitOfferSeconds, $ToVersion) }
if ($v -and $FromVersion -and ($v -ne $FromVersion)) { Write-Host ("note: the installed version is '{0}' and this row installed '{1}'" -f $v, $FromVersion) }
exit 0
