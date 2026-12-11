# first-install-probe.ps1 - install a built setup N times, each time on a machine with nothing installed.
#
# Why this is separate from install-measure.ps1: that one proves an install, a launch and an uninstaller once.
# This one proves the branch that only runs on a machine with no previous install - the branch that read the
# per-user Programs path with a fixed-size buffer in electron-builder's templates/nsis/multiUser.nsh and died
# at 0xC0000005 in System.dll+0x1581. A second run on the same machine is an update, and an update never
# enters that branch, so a probe that installs once and then again measures the wrong thing from run two on.
#
# Everything the installer writes is removed by difference against a snapshot taken before the first attempt:
# the registry keys under HKCU/HKLM Software, any new folder under %LOCALAPPDATA%\Programs or %ProgramFiles,
# and any uninstall entry that names this product. Nothing here has to know a GUID or an install root in
# advance, and nothing it did not create is touched.
#
# Endings, house rule: 0 every attempt installed and none crashed; 1 at least one attempt crashed or left no
# program (named, with its attempt number); 3 an attempt never finished, so the numbers are partial.
param(
  [Parameter(Mandatory=$true)][string]$Installer,
  # The installed program's file name. Empty means "any new .exe in a new program folder", for a lane whose
  # product name is not the executable's name - a check that guessed the name would call a good install a
  # failure, which is worse than not naming the file at all.
  [string]$ExeName = '',
  [int]$Attempts = 20,
  [string]$ProductName = '',
  [int]$AttemptTimeoutSec = 180,
  # The version the installed app must report, read from <install>/resources/app/package.json. An exit code
  # says the installer returned; it does not say what it installed. Empty skips the check.
  [string]$ExpectVersion = '',
  # A styled setup host (kit v9) does not install from /S alone: it needs to know where to install, and with
  # no /D it does nothing and exits 0 - twenty green exits that installed nothing, which is what run
  # 48725726332 measured. This switch drives the host the way a person drives it, through its wizard, with
  # the automation variables the three-run wizard check already uses.
  [switch]$HostWizard
)
$ErrorActionPreference = 'Continue'
function Say($s) { Write-Host $s }

if (-not (Test-Path $Installer)) { Say "COULD NOT MEASURE: no installer at $Installer"; exit 3 }
$installer = (Resolve-Path $Installer).Path
Say ("probe target: " + (Split-Path $installer -Leaf) + " " + (Get-Item $installer).Length + " bytes sha256 " + (Get-FileHash $installer -Algorithm SHA256).Hash.ToLower())

$labels = @($ExeName -replace '\.exe$','')
if ($ProductName) { $labels += $ProductName }

$programsRoot = "$env:LOCALAPPDATA\Programs"
$baselineHkcu = @(Get-ChildItem HKCU:\Software -ErrorAction SilentlyContinue | ForEach-Object { $_.PSChildName })
$baselineHklm = @(Get-ChildItem HKLM:\Software -ErrorAction SilentlyContinue | ForEach-Object { $_.PSChildName })
$baselinePrograms = @(Get-ChildItem $programsRoot -ErrorAction SilentlyContinue | ForEach-Object { $_.Name })
$baselinePf = @(Get-ChildItem $env:ProgramFiles -ErrorAction SilentlyContinue | ForEach-Object { $_.Name })
$uninstallRoots = @(
  'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
  'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
  'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'
)

function Clear-AppState {
  foreach ($k in @(Get-ChildItem HKCU:\Software -ErrorAction SilentlyContinue)) {
    if ($baselineHkcu -notcontains $k.PSChildName) { Remove-Item $k.PSPath -Recurse -Force -ErrorAction SilentlyContinue }
  }
  foreach ($k in @(Get-ChildItem HKLM:\Software -ErrorAction SilentlyContinue)) {
    if ($baselineHklm -notcontains $k.PSChildName) { Remove-Item $k.PSPath -Recurse -Force -ErrorAction SilentlyContinue }
  }
  # Only entries that name this product: a probe that deleted every uninstall entry it did not recognise
  # would be reaching outside what it was asked to measure.
  foreach ($root in $uninstallRoots) {
    foreach ($e in @(Get-ChildItem $root -ErrorAction SilentlyContinue | ForEach-Object { Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue })) {
      if (-not $e -or -not ($e.PSObject.Properties.Name -contains 'DisplayName') -or -not $e.DisplayName) { continue }
      foreach ($lab in $labels) { if ($e.DisplayName -like "*$lab*") { Remove-Item $e.PSPath -Recurse -Force -ErrorAction SilentlyContinue; break } }
    }
  }
  foreach ($d in @(Get-ChildItem $programsRoot -ErrorAction SilentlyContinue)) {
    if ($baselinePrograms -notcontains $d.Name) { Remove-Item $d.FullName -Recurse -Force -ErrorAction SilentlyContinue }
  }
  foreach ($d in @(Get-ChildItem $env:ProgramFiles -ErrorAction SilentlyContinue)) {
    if ($baselinePf -notcontains $d.Name) { Remove-Item $d.FullName -Recurse -Force -ErrorAction SilentlyContinue }
  }
}

$rows = @()
$unmeasured = $false
for ($n = 1; $n -le $Attempts; $n++) {
  Clear-AppState
  Start-Sleep -Seconds 1
  $dumpsBefore = @(Get-ChildItem C:\dumps -ErrorAction SilentlyContinue).Count
  $sw = [Diagnostics.Stopwatch]::StartNew()
  if ($HostWizard) {
    $env:AETHON_SETUP_AUTO = 'en'
    $env:AETHON_SETUP_NOLAUNCH = '1'
    $env:AETHON_SETUP_AUTOCLOSE = '1'
    $p = Start-Process -FilePath $installer -PassThru
  } else {
    $p = Start-Process -FilePath $installer -ArgumentList '/S' -PassThru
  }
  if (-not $p.WaitForExit($AttemptTimeoutSec * 1000)) {
    try { $p.Kill() } catch {}
    Say ("attempt {0}: still running after {1} s and was killed - unmeasured, not a pass" -f $n, $AttemptTimeoutSec)
    $unmeasured = $true
    break
  }
  $sw.Stop()
  Start-Sleep -Seconds 1
  $code = $p.ExitCode
  if ($ExeName) {
    $found = Get-ChildItem @($programsRoot, $env:ProgramFiles) -Filter $ExeName -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    $installed = ($null -ne $found)
  } else {
    $newDirs = @(@(Get-ChildItem $programsRoot -ErrorAction SilentlyContinue | Where-Object { $baselinePrograms -notcontains $_.Name }) + @(Get-ChildItem $env:ProgramFiles -ErrorAction SilentlyContinue | Where-Object { $baselinePf -notcontains $_.Name }))
    $installed = (@($newDirs | ForEach-Object { @(Get-ChildItem $_.FullName -Recurse -Filter *.exe -ErrorAction SilentlyContinue) }).Count -gt 0)
  }
  $gotVersion = ''
  if ($installed -and $ExpectVersion) {
    $pkg = Get-ChildItem @($programsRoot, $env:ProgramFiles) -Filter package.json -Recurse -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -match 'resources[\\/]app[\\/]package\.json$' } | Select-Object -First 1
    if ($pkg) {
      try { $gotVersion = (Get-Content $pkg.FullName -Raw | ConvertFrom-Json).version } catch { $gotVersion = '' }
    }
    if ($gotVersion -ne $ExpectVersion) { $installed = $false }
  }
  $fault = ''
  $ev = Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='Application Error'; StartTime=(Get-Date).AddMinutes(-2)} -MaxEvents 3 -ErrorAction SilentlyContinue
  if ($ev) {
    foreach ($x in $ev) {
      foreach ($lab in $labels) { if ($x.Message -like "*$lab*") { $fault = ($x.Message -split "`n")[0]; break } }
      if ($fault) { break }
    }
  }
  $dumps = @(Get-ChildItem C:\dumps -ErrorAction SilentlyContinue).Count - $dumpsBefore
  $crashed = ($code -ne 0) -or ($fault -ne '') -or ($dumps -gt 0)
  $rows += [pscustomobject]@{ attempt = $n; exit = $code; seconds = [Math]::Round($sw.Elapsed.TotalSeconds,1); installed = $installed; version = $gotVersion; dumps = $dumps; fault = $fault; crashed = $crashed }
  Say ("attempt {0}: exit {1}, {2} s, installed {3}{4}, new dumps {5}{6}" -f $n, $code, [Math]::Round($sw.Elapsed.TotalSeconds,1), $installed, $(if ($ExpectVersion) { " (version '$gotVersion', wanted '$ExpectVersion')" } else { '' }), $dumps, $(if ($fault) { ", fault $fault" } else { '' }))
}
Clear-AppState

$crashed = @($rows | Where-Object { $_.crashed })
$notInstalled = @($rows | Where-Object { -not $_.installed })
Say ("attempts {0}, crashed {1}, did not install {2}" -f $rows.Count, $crashed.Count, $notInstalled.Count)
if ($unmeasured) { Say "COULD NOT MEASURE: an attempt never finished, so these numbers are partial"; exit 3 }
if ($crashed.Count -gt 0) {
  Say ("FAIL: {0} of {1} first installs failed; the first was attempt {2} ({3})" -f $crashed.Count, $rows.Count, $crashed[0].attempt, $(if ($crashed[0].fault) { $crashed[0].fault } else { "exit $($crashed[0].exit)" }))
  exit 1
}
if ($notInstalled.Count -gt 0) {
  # An empty -ExeName means "any new .exe in a new program folder", so the message has to say that rather
  # than print a gap. On 2026-12-11 ORION's probe failed with "left no  - a green exit", and the missing word
  # was the whole answer: it was looking for any executable at all and found none.
  $want = if ([string]::IsNullOrEmpty($ExeName)) { "any new executable in a new program folder" } else { $ExeName }
  Say ("FAIL: {0} of {1} attempts exited cleanly but left no {2} - a green exit that installed nothing is not a pass" -f $notInstalled.Count, $rows.Count, $want)
  exit 1
}
exit 0
