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
  # Not Mandatory, because -SelfTest drives the loop with fixtures and needs no installer. A run without one
  # says so and exits 3 rather than prompting.
  [Parameter(Mandatory=$false)][string]$Installer = '',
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
  # How long to keep looking for the install after the installer's process exits. Bounded, and its expiry
  # is its own outcome - see the three states below. A slow install and a broken install must not produce
  # one sentence: on 11 December EON's 87.7 MB installer exited 0 in 5.7 s twenty times and this probe
  # looked once, a second later, and called it twenty installs that installed nothing.
  [int]$SettleSec = 12,
  # A styled setup host (kit v9) does not install from /S alone: it needs to know where to install, and with
  # no /D it does nothing and exits 0 - twenty green exits that installed nothing, which is what run
  # 48725726332 measured. This switch drives the host the way a person drives it, through its wizard, with
  # the automation variables the three-run wizard check already uses.
  [switch]$HostWizard,
  [switch]$SelfTest
)
$ErrorActionPreference = 'Continue'
function Say($s) { Write-Host $s }

# The instrument signs its own work. Two of this probe's sentences were wrong on 11 December - "installed
# nothing" printed over forty real installs, and a version it could not read reported from a reader that
# assumed where the archive header started - and both read like facts about a product. Every run prints
# what produced it, so a row in a table can be traced to a script at a particular commit instead of to
# "the probe", and a reader can tell whether two numbers came from the same instrument.
function Get-FileSha($path) { if ($path -and (Test-Path -LiteralPath $path)) { (Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash.ToLower() } else { 'missing' } }
$probeSha = Get-FileSha $PSCommandPath
$readerSha = Get-FileSha (Join-Path $PSScriptRoot 'read-asar-version.mjs')
Say ("instrument: first-install-probe.ps1 sha256 {0} ; read-asar-version.mjs sha256 {1} ; run at {2}" -f $probeSha, $readerSha, (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'))

# The settle loop, as a function so the planted cases below drive the real loop and not a copy of its logic.
# Evidence answers {Found, What, FoundPath, NewDirs}; Activity answers a string naming installer processes
# still alive, or ''. Both are injected so the self-test can time them.
function Wait-Evidence {
  param(
    [Parameter(Mandatory=$true)][scriptblock]$Evidence,
    [Parameter(Mandatory=$true)][scriptblock]$Activity,
    [int]$SettleSec = 12,
    [int]$StepSec = 1
  )
  $waited = 0
  while ($true) {
    $e = & $Evidence
    if ($e -and $e.Found) { return [pscustomobject]@{ State = 'installed'; Waited = $waited; Evidence = $e; Alive = '' } }
    if ($waited -ge $SettleSec) {
      $alive = & $Activity
      if ($alive) { return [pscustomobject]@{ State = 'unmeasured'; Waited = $waited; Evidence = $e; Alive = $alive } }
      return [pscustomobject]@{ State = 'absent'; Waited = $waited; Evidence = $e; Alive = '' }
    }
    Start-Sleep -Seconds $StepSec
    $waited += $StepSec
  }
}

# The planted cases. They drive Wait-Evidence, so what is proved is the loop the real run uses.
function Invoke-SelfTest {
  $script:bad = 0
  function Case($name, $want, $evidence, $activity, $settle) {
    $r = Wait-Evidence -Evidence $evidence -Activity $activity -SettleSec $settle -StepSec 1
    if ($r.State -eq $want) { Say ("  ok   {0} -> {1} after {2} s" -f $name, $r.State, $r.Waited) }
    else { $script:bad++; Say ("  WRONG {0}: wanted {1}, got {2}" -f $name, $want, $r.State) }
  }

  # 1. A stub that exits 0 and writes nothing. The window had time to see it, so this is a FAIL: the product
  #    installed nothing, and that is a fact about the product rather than an unmeasured number.
  Case 'a stub that exits 0 and writes nothing' 'absent' { [pscustomobject]@{ Found = $false; What = 'nothing new' } } { '' } 3

  # 2. A stub that writes its folder late. The same loop has to call that a pass and say how long it took,
  #    and the case fails unless it really waited: a pass at zero seconds would be the old one-second check
  #    wearing a new sentence.
  $script:lateTicks = 0
  $late = Wait-Evidence -SettleSec 12 -StepSec 1 -Activity { '' } -Evidence {
    $script:lateTicks++
    [pscustomobject]@{ Found = ($script:lateTicks -ge 5); What = 'new folder %LOCALAPPDATA%\Programs\stub'; FoundPath = 'C:\stub.exe'; NewDirs = @() }
  }
  if ($late.State -eq 'installed' -and $late.Waited -ge 4) { Say ("  ok   a stub that writes its folder late -> installed after {0} s" -f $late.Waited) }
  else { $script:bad++; Say ("  WRONG a stub that writes its folder late: wanted installed after at least 4 s, got {0} after {1} s" -f $late.State, $late.Waited) }

  # 3. The window expires with the installer's own process still alive: unmeasured, exit 3, never a fail.
  Case 'a window that expires with the installer still running' 'unmeasured' { [pscustomobject]@{ Found = $false; What = 'nothing new' } } { 'pid 4242 (stub-setup.exe)' } 3

  if ($script:bad) { Say ("self-test: 3 planted case(s), {0} wrong" -f $script:bad); return 1 }
  Say 'self-test: 3 planted case(s), 0 wrong'
  return 0
}

if ($SelfTest) { exit (Invoke-SelfTest) }

if (-not $Installer) { Say 'COULD NOT MEASURE: no installer path was given, so nothing was installed'; exit 3 }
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
$script:baselineElsewhere = @(
  foreach ($root in @("$env:LOCALAPPDATA", "$env:APPDATA", "$env:ProgramData")) {
    if (-not $root) { continue }
    foreach ($d in @(Get-ChildItem $root -ErrorAction SilentlyContinue | Where-Object { $_.PSIsContainer })) { $d.FullName }
  }
)
$uninstallRoots = @(
  'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
  'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
  'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'
)

# What appeared since the baseline, named. This is the "what it saw" half of the report: an empty diff is
# evidence too, and "nothing installed" and "I did not look where it went" are different sentences.
function Get-InstallDiff {
  $newPrograms = @(Get-ChildItem $programsRoot -ErrorAction SilentlyContinue | Where-Object { $baselinePrograms -notcontains $_.Name })
  $newPf = @(Get-ChildItem $env:ProgramFiles -ErrorAction SilentlyContinue | Where-Object { $baselinePf -notcontains $_.Name })
  $newDirs = @(@($newPrograms | ForEach-Object { Join-Path $programsRoot $_.Name }) + @($newPf | ForEach-Object { Join-Path $env:ProgramFiles $_.Name }))
  $exes = @($newDirs | ForEach-Object { @(Get-ChildItem $_ -Recurse -Filter *.exe -ErrorAction SilentlyContinue) })
  $found = $null
  if ($ExeName) { $found = $exes | Where-Object { $_.Name -eq $ExeName } | Select-Object -First 1 }
  if (-not $found -and $exes.Count -gt 0) { $found = $exes[0] }
  $newHkcu = @(Get-ChildItem HKCU:\Software -ErrorAction SilentlyContinue | ForEach-Object { $_.PSChildName } | Where-Object { $baselineHkcu -notcontains $_ })
  $newHklm = @(Get-ChildItem HKLM:\Software -ErrorAction SilentlyContinue | ForEach-Object { $_.PSChildName } | Where-Object { $baselineHklm -notcontains $_ })
  $namedKeys = @(@($newHkcu | ForEach-Object { "HKCU\Software\$_" }) + @($newHklm | ForEach-Object { "HKLM\Software\$_" }) | Where-Object { $k = $_; ($labels.Count -eq 0) -or (@($labels | Where-Object { $k -like "*$_*" }).Count -gt 0) })
  $newUninst = @()
  foreach ($root in $uninstallRoots) {
    foreach ($e in @(Get-ChildItem $root -ErrorAction SilentlyContinue | ForEach-Object { Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue })) {
      if (-not $e -or -not ($e.PSObject.Properties.Name -contains 'DisplayName') -or -not $e.DisplayName) { continue }
      foreach ($lab in $labels) { if ($e.DisplayName -like "*$lab*") { $newUninst += $e.DisplayName; break } }
    }
  }
  # The verdict above is deliberately narrow - an executable in a program folder - but the listing is not:
  # an installer that writes somewhere else and puts no program in a program folder is exactly the case this
  # probe has to be able to describe, and on 11 December it could only say "installed False".
  $elsewhere = @()
  foreach ($root in @("$env:LOCALAPPDATA", "$env:APPDATA", "$env:ProgramData")) {
    if (-not $root) { continue }
    foreach ($d in @(Get-ChildItem $root -ErrorAction SilentlyContinue | Where-Object { $_.PSIsContainer })) {
      if ($d.FullName -eq $programsRoot) { continue }
      if ($script:baselineElsewhere -notcontains $d.FullName) { $elsewhere += $d.FullName }
    }
  }
  $what = @()
  if ($newPrograms.Count) { $what += "new folder(s) under Programs: $($newPrograms.Name -join ', ')" }
  if ($newPf.Count) { $what += "new folder(s) under Program Files: $($newPf.Name -join ', ')" }
  if ($exes.Count) { $what += "new .exe: $($exes.Name -join ', ')" }
  if ($namedKeys.Count) { $what += "new registry key: $($namedKeys -join ', ')" }
  if ($newUninst.Count) { $what += "uninstall entry naming the product: $($newUninst -join ', ')" }
  if ($elsewhere.Count) { $what += "new folder(s) elsewhere: $($elsewhere -join ', ')" }
  if (-not $what.Count) { $what += "nothing new under $($programsRoot) or $env:ProgramFiles, no new folder under LOCALAPPDATA, APPDATA or PROGRAMDATA, no new Software key naming the product, no uninstall entry naming it" }
  [pscustomobject]@{ Found = ($null -ne $found); What = ($what -join '; '); FoundPath = $(if ($found) { $found.FullName } else { '' }); NewDirs = $newDirs }
}

function Get-AliveInstallerProcess {
  param([int[]]$Pids)
  $alive = @()
  foreach ($procId in $Pids) {
    $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
    if ($p) { $alive += ("pid {0} ({1})" -f $p.Id, $p.ProcessName) }
  }
  return ($alive -join ', ')
}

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
  $versionUnreadable = $false
  $dumpsBefore = @(Get-ChildItem C:\dumps -ErrorAction SilentlyContinue).Count
  $pidsBefore = @(Get-Process -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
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
  $code = $p.ExitCode

  # Wait, bounded, for the install to appear, and classify the wait rather than the exit code. A window that
  # expires with the installer's own process still alive is COULD-NOT-RUN; one that expires with nothing
  # running and nothing written is a FAIL, because the window had time to see it.
  $settled = Wait-Evidence -SettleSec $SettleSec -StepSec 1 `
    -Evidence { Get-InstallDiff } `
    -Activity { Get-AliveInstallerProcess -Pids (@(@(Get-Process -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })) | Where-Object { $pidsBefore -notcontains $_ }) }
  if ($settled.State -eq 'unmeasured') {
    Say ("attempt {0}: exit {1}, {2} s, the {3} s settle window expired with {4} still alive - COULD-NOT-RUN, not a pass and not a fail" -f $n, $code, [Math]::Round($sw.Elapsed.TotalSeconds,1), $SettleSec, $settled.Alive)
    Say ("  what was seen: " + $settled.Evidence.What)
    $unmeasured = $true
    break
  }
  $installed = ($settled.State -eq 'installed')
  $foundPath = $settled.Evidence.FoundPath
  $newDirs = $settled.Evidence.NewDirs
  $gotVersion = ''
  if ($installed -and $ExpectVersion) {
    # Scoped to the install this attempt just found, not to all of Programs. Searching everything and
    # taking the first match reads whatever app happens to be on the machine - a previous attempt's
    # install, another product's - and compares its version with this installer's. On 11 December EON
    # installed 20 of 20 and the probe still printed "installed False", because this block either
    # matched the wrong package.json or threw and set the flag below without saying so. A found install
    # that cannot be read is COULD NOT MEASURE, with the path named; it is never "did not install".
    $installRoot = ''
    if ($foundPath) { $installRoot = Split-Path $foundPath -Parent }
    $pkg = $null
    if ($installRoot) {
      $pkg = Get-ChildItem $installRoot -Filter package.json -Recurse -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -match 'resources[\\/]app[\\/]package\.json$' } | Select-Object -First 1
    }
    if ($pkg) {
      $readError = ''
      try { $gotVersion = (Get-Content $pkg.FullName -Raw | ConvertFrom-Json).version } catch { $readError = $_.Exception.Message }
      if (-not $gotVersion) {
        $versionUnreadable = $true
        Say ("attempt {0}: found {1} and could not read {2} ({3}) - NOT MEASURED" -f $n, $foundPath, $pkg.FullName, $readError)
        $installed = $false
      } elseif ($gotVersion -ne $ExpectVersion) {
        Say ("attempt {0}: the installed app reports '{1}' at {2}, wanted '{3}'" -f $n, $gotVersion, $pkg.FullName, $ExpectVersion)
        $installed = $false
      } else {
        Say ("attempt {0}: read version '{1}' from {2}" -f $n, $gotVersion, $pkg.FullName)
      }
    } else {
      # An app packed into resources/app.asar has no resources/app/package.json, so the read above finds
      # nothing. The archive is read instead - its own header, through a helper whose fixtures are tested
      # - and a helper that cannot read it is COULD NOT MEASURE, never an app without a version.
      $asar = $null
      if ($installRoot) {
        $asar = Get-ChildItem $installRoot -Filter app.asar -Recurse -ErrorAction SilentlyContinue |
          Where-Object { $_.FullName -match 'resources[\\/]app\.asar$' } | Select-Object -First 1
      }
      if ($asar) {
        $reader = Join-Path $PSScriptRoot 'read-asar-version.mjs'
        # --explain sends the working to stderr, which is kept apart from the version on stdout so a
        # diagnostic line can never be mistaken for the answer. Both are printed.
        $explainFile = Join-Path ([IO.Path]::GetTempPath()) 'asar-read-explain.txt'
        $readOut = (& node $reader $asar.FullName --explain 2>$explainFile | Out-String).Trim()
        if (Test-Path -LiteralPath $explainFile) {
          $explained = (Get-Content -LiteralPath $explainFile -Raw -ErrorAction SilentlyContinue)
          if ($explained) { Say ("attempt {0}: {1}" -f $n, $explained.Trim()) }
        }
        if ($LASTEXITCODE -eq 0 -and $readOut) {
          $gotVersion = $readOut
          Say ("attempt {0}: read version '{1}' out of {2}" -f $n, $gotVersion, $asar.FullName)
          if ($gotVersion -ne $ExpectVersion) { $installed = $false }
        } else {
          $versionUnreadable = $true
          Say ("attempt {0}: found {1} and could not read its version ({2}) - NOT MEASURED" -f $n, $asar.FullName, $readOut)
          $installed = $false
        }
      } else {
        $versionUnreadable = $true
        Say ("attempt {0}: found {1}, and neither resources/app/package.json nor resources/app.asar under {2} - NOT MEASURED" -f $n, $foundPath, $installRoot)
        $installed = $false
      }
    }
  }

  $fault = ''
  # Guarded so a machine without the event-log cmdlet reports "no crash evidence" instead of a traceback: the
  # crash signal is one of three, and its absence must not look like a fault of the probe.
  $ev = $null
  if (Get-Command Get-WinEvent -ErrorAction SilentlyContinue) {
    $ev = Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='Application Error'; StartTime=(Get-Date).AddMinutes(-2)} -MaxEvents 3 -ErrorAction SilentlyContinue
  }
  if ($ev) {
    foreach ($x in $ev) {
      foreach ($lab in $labels) { if ($x.Message -like "*$lab*") { $fault = ($x.Message -split "`n")[0]; break } }
      if ($fault) { break }
    }
  }
  $dumps = @(Get-ChildItem C:\dumps -ErrorAction SilentlyContinue).Count - $dumpsBefore
  $crashed = ($code -ne 0) -or ($fault -ne '') -or ($dumps -gt 0)
  $rows += [pscustomobject]@{ attempt = $n; exit = $code; seconds = [Math]::Round($sw.Elapsed.TotalSeconds,1); installed = $installed; settle = $settled.Waited; version = $gotVersion; versionUnreadable = $versionUnreadable; found = $foundPath; dumps = $dumps; fault = $fault; crashed = $crashed }
  Say ("attempt {0}: exit {1}, {2} s, installed {3} after {4} s{5}, new dumps {6}{7}" -f $n, $code, [Math]::Round($sw.Elapsed.TotalSeconds,1), $installed, $settled.Waited, $(if ($ExpectVersion) { " (version '$gotVersion', wanted '$ExpectVersion')" } else { '' }), $dumps, $(if ($fault) { ", fault $fault" } else { '' }))
  if ($settled.Evidence.FoundPath) { Say ("  install path: " + $settled.Evidence.FoundPath) }
  Say ("  what was seen: " + $settled.Evidence.What)
}
Clear-AppState

$crashed = @($rows | Where-Object { $_.crashed })
$notInstalled = @($rows | Where-Object { -not $_.installed -and -not $_.versionUnreadable })
$unreadable = @($rows | Where-Object { $_.versionUnreadable })
Say ("attempts {0}, crashed {1}, did not install {2}" -f $rows.Count, $crashed.Count, $notInstalled.Count)
if ($unmeasured) { Say "COULD NOT MEASURE: an attempt never finished, so these numbers are partial"; exit 3 }
if ($crashed.Count -gt 0) {
  Say ("FAIL: {0} of {1} first installs failed; the first was attempt {2} ({3})" -f $crashed.Count, $rows.Count, $crashed[0].attempt, $(if ($crashed[0].fault) { $crashed[0].fault } else { "exit $($crashed[0].exit)" }))
  exit 1
}
if ($unreadable.Count -gt 0) {
  # A probe that cannot read the version must say so rather than count the install as a failure. The
  # caller either names the executable with -ExeName, drops -ExpectVersion, or teaches this script to
  # open the archive; none of those is the installer's fault.
  Say ("COULD NOT MEASURE: {0} of {1} attempts put a program in place and its version could not be read (first: {2}) - the install happened and the version check is the part that failed; the per-attempt line above says what was read and why" -f $unreadable.Count, $rows.Count, $unreadable[0].found)
  exit 3
}
if ($notInstalled.Count -gt 0) {
  # An empty -ExeName means "any new .exe in a new program folder", so the message has to say that rather
  # than print a gap. On 2026-12-11 ORION's probe failed with "left no  - a green exit", and the missing word
  # was the whole answer: it was looking for any executable at all and found none.
  $want = if ([string]::IsNullOrEmpty($ExeName)) { "new executable in a new program folder" } else { $ExeName }
  Say ("FAIL: {0} of {1} attempts exited cleanly and left no {2} after the {3} s settle window - a green exit that installed nothing is not a pass" -f $notInstalled.Count, $rows.Count, $want, $SettleSec)
  Say ("      searched: {0} | {1}; uninstall roots: {2}" -f $programsRoot, $env:ProgramFiles, ($uninstallRoots -join ' | '))
  exit 1
}
exit 0
