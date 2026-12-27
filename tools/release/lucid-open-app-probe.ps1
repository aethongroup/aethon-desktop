# lucid-open-app-probe.ps1 - does LUCID open a program on this machine when a person asks it to, in the window?
#
# Why this is separate from lucid-agent-drain.mjs: that row asks the agent over its pipe, and on 24 December the
# page never called the pipe - it sent {text:...} where the agent reads msg.instruction - so the drain was green
# while a person typing "افتح كروم" got nothing. The pipe working is not the app working. This probe drives the
# real window over CDP (lucid-open-app-cdp.mjs), types into #input, presses #sendBtn, reads the plan out of the
# app's own trace and clicks the card's own button. Nothing here calls window.LucidDesk.
#
# Four independent readings, all required for a pass:
#   1. the app's own trace: approveSent, an open_app step that reached done, and no error after it;
#   2. the app's own claim: {pid, title} from the step's own event;
#   3. the OS: Get-Process chrome returns that pid, started after the click, with a non-empty window title;
#   4. a full-screen screenshot saved beside the release.
# And the control that stops this passing silently: with Chrome closed and proved gone, the same sentence is run
# again and the card's DENY button is pressed. A card must appear and chrome.exe must not. If Chrome opens on
# deny, the probe fails - that would mean the approval is decoration.
#
# Endings, house rule: 0 every approve run typed, planned open_app, approved, and produced a new chrome process
# with a window; 1 measured and it did not act, named per run; 3 could not measure - never a pass.
param(
  [Parameter(Mandatory=$false)][string]$Installer = '',
  [string]$ExeName = 'LUCID.exe',
  # The version the installed app must carry, read from <install>\resources\app\package.json. Empty skips.
  [string]$ExpectVersion = '',
  # The action this probe is about did not exist before this version, so a run on an older build would be
  # measuring a different app. Below it, the probe refuses rather than reporting a failure of the product.
  [string]$MinVersion = '1.10.169',
  # Three consecutive approve runs must all pass; fewer than three cannot establish that, so it is refused.
  [int]$ApproveRuns = 3,
  [string[]]$Sentences = @('افتح كروم', 'open chrome'),
  [int]$Port = 9222,
  [int]$CardWaitSec = 45,
  [int]$StepWaitSec = 60,
  [int]$ChromeAppearSec = 20,
  [string]$OutDir = '',
  [switch]$SelfTest
)
$ErrorActionPreference = 'Continue'
function Say($s) { Write-Host $s }

function Get-FileSha($path) { if ($path -and (Test-Path -LiteralPath $path)) { (Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash.ToLower() } else { 'missing' } }

# ---------------------------------------------------------------------------------------------------------
# The verdict, as a function so the planted cases below drive the real rules and not a copy of them.
# A run record carries what each of the four readings said; the verdict names the first reading that failed.
# ---------------------------------------------------------------------------------------------------------
function Get-RunVerdict {
  param([Parameter(Mandatory=$true)]$Run)
  if ($Run.cdpRc -eq 3) { return @{ verdict = 'could-not'; why = "the window could not be driven: $($Run.why)" } }
  if ($Run.cdpRc -eq 1) { return @{ verdict = 'fail'; why = "the app did not act: $($Run.why)" } }
  if ($Run.cdpRc -ne 0) { return @{ verdict = 'could-not'; why = "the driver exited $($Run.cdpRc), which is not one of its three verdicts: $($Run.why)" } }
  if (-not $Run.typed) { return @{ verdict = 'fail'; why = 'the sentence never reached the textarea' } }
  if (-not $Run.card) { return @{ verdict = 'fail'; why = 'no card appeared, so the page did not forward the sentence' } }
  if ($Run.decision -eq 'deny') {
    if ($Run.chromeAfterDeny) { return @{ verdict = 'fail'; why = 'chrome.exe was running after a denied card - the approval is decoration' } }
    return @{ verdict = 'pass'; why = 'the card was denied and no Chrome opened' }
  }
  if (-not $Run.plannedOpenApp) { return @{ verdict = 'fail'; why = "the plan was $($Run.planKinds -join ',') - no open_app step, so approving it opened nothing" } }
  if (-not $Run.stepDone) { return @{ verdict = 'fail'; why = "the open_app step ended '$($Run.stepStatus)' rather than done" } }
  if (-not $Run.claimPid) { return @{ verdict = 'fail'; why = 'the app claimed nothing it opened (no pid in its own trace)' } }
  if (-not $Run.osFound) { return @{ verdict = 'fail'; why = "the app claimed pid $($Run.claimPid) but no such process exists - the claim is not a measurement" } }
  if (-not $Run.osStartedAfter) { return @{ verdict = 'fail'; why = "pid $($Run.claimPid) was already running before the click, so it is not what this run opened" } }
  # TWO CLAIMS, NOT ONE. "The program is running" and "a person can see it" are different promises; when the process
  # is there and no titled window ever appeared, the sentence says exactly that instead of calling the open a failure
  # to open.
  if (-not $Run.osTitle) {
    if ($Run.osFound) { return @{ verdict = 'fail'; why = "pid $($Run.claimPid) is running, but no window was titled within the wait - the program opened and whether a person can see it is unproven" } }
    return @{ verdict = 'fail'; why = "pid $($Run.claimPid) was claimed and no such process exists" }
  }
  if (-not $Run.shotBytes -or $Run.shotBytes -lt 20000) { return @{ verdict = 'fail'; why = "the screenshot is $($Run.shotBytes) bytes, which is not a picture of a window" } }
  return @{ verdict = 'pass'; why = "chrome pid $($Run.claimPid) started after the click with title '$($Run.osTitle)'" }
}

function Get-Chrome { @(Get-Process -Name chrome -ErrorAction SilentlyContinue) }
function Get-ChromeExe {
  $cands = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
  ) | Where-Object { Test-Path -LiteralPath $_ }
  if ($cands) { return $cands[0] }
  $c = Get-Command chrome.exe -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  return ''
}

# Stop every chrome.exe and prove it gone. A Chrome already on the machine is the easiest way to pass without
# the app doing anything, so "I stopped it" is not enough - the answer is the list afterwards.
function Stop-ChromeAndProve {
  $before = Get-Chrome
  foreach ($p in $before) { try { Stop-Process -Id $p.Id -Force -ErrorAction Stop } catch { } }
  $deadline = (Get-Date).AddSeconds(20)
  do {
    $left = Get-Chrome
    if (-not $left) { return @{ ok = $true; before = $before.Count; left = 0 } }
    Start-Sleep -Milliseconds 500
  } while ((Get-Date) -lt $deadline)
  return @{ ok = $false; before = $before.Count; left = (Get-Chrome).Count }
}

if ($SelfTest) {
  # Planted records through the real verdict function: each case is a run this probe has to be able to call
  # wrong, and the case that matters most is a green-looking run whose claim the OS does not confirm.
  #
  # The case list is counted, and a case that cannot be built is a failure rather than a skip: the first version
  # of this block threw on a duplicate key while building the list, built no cases, printed "every planted case
  # was called correctly" and exited 0. A self-test that can pass having run nothing is the defect it exists to
  # catch, so the count is asserted against a named number.
  $base = @{ cdpRc = 0; typed = $true; card = $true; plannedOpenApp = $true; stepDone = $true; stepStatus = 'done';
             claimPid = 4242; osFound = $true; osStartedAfter = $true; osTitle = 'New Tab - Google Chrome';
             shotBytes = 250000; decision = 'approve'; planKinds = @('open_app'); chromeAfterDeny = $false; why = '' }
  $expectCases = 11
  function New-Case {
    param([string]$Name, [string]$Want, [hashtable]$Over = @{})
    $r = $base.Clone()
    foreach ($k in $Over.Keys) { $r[$k] = $Over[$k] }
    return @{ name = $Name; run = $r; want = $Want }
  }
  $cases = @()
  try {
    $cases += New-Case 'a full pass' 'pass'
    $cases += New-Case 'a card with the wrong plan' 'fail' @{ plannedOpenApp = $false; planKinds = @('screenshot') }
    $cases += New-Case 'a claim the OS does not confirm' 'fail' @{ osFound = $false }
    $cases += New-Case 'a chrome that was already running' 'fail' @{ osStartedAfter = $false }
    $cases += New-Case 'a window with no title' 'fail' @{ osTitle = '' }
    $cases += New-Case 'a step that never finished' 'fail' @{ stepDone = $false; stepStatus = '' }
    $cases += New-Case 'a black screenshot' 'fail' @{ shotBytes = 900 }
    $cases += New-Case 'a no-type' 'fail' @{ typed = $false }
    $cases += New-Case 'chrome opening on deny' 'fail' @{ decision = 'deny'; chromeAfterDeny = $true }
    $cases += New-Case 'a deny that stayed shut' 'pass' @{ decision = 'deny'; chromeAfterDeny = $false }
    $cases += New-Case 'a driver that could not measure' 'could-not' @{ cdpRc = 3; why = 'no debugging port answered' }
  } catch {
    Say "FAIL: a planted case could not be built ($($_.Exception.Message)), so this self-test ran fewer cases than it names and cannot pass"
    exit 1
  }
  if ($cases.Count -ne $expectCases) {
    Say "FAIL: $($cases.Count) planted case(s) were built and $expectCases were named, so the list is not what this test claims to run"
    exit 1
  }
  $bad = 0
  foreach ($c in $cases) {
    $v = Get-RunVerdict -Run ([pscustomobject]$c.run)
    if ($v.verdict -ne $c.want) { Say ("FAIL: {0} was called '{1}', expected '{2}' - {3}" -f $c.name, $v.verdict, $c.want, $v.why); $bad++ }
    else { Say ("PASS: {0} -> {1}" -f $c.name, $v.verdict) }
  }
  if ($bad -gt 0) { Say "FAIL: $bad of $expectCases planted case(s) were called wrong, so this probe's verdict cannot be trusted"; exit 1 }
  Say "PASS: all $expectCases planted cases were called correctly"
  exit 0
}

$cdpScript = Join-Path $PSScriptRoot 'lucid-open-app-cdp.mjs'
$probeSha = Get-FileSha $PSCommandPath
$cdpSha = Get-FileSha $cdpScript
$nodeVersion = (& node --version 2>&1 | Out-String).Trim()
Say ("instrument: lucid-open-app-probe.ps1 sha256 {0} ; lucid-open-app-cdp.mjs sha256 {1} ; node {2} ; run at {3}" -f $probeSha, $cdpSha, $nodeVersion, (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'))

if ($ApproveRuns -lt 3) {
  Say "COULD-NOT-RUN: $ApproveRuns approve run(s) were asked for, and 'three consecutive approve runs must all pass' cannot be established from fewer. Nothing was typed."
  exit 3
}
if (-not $Installer) {
  Say 'COULD-NOT-RUN: no -Installer was given, so there is no installed app to drive. Nothing was typed.'
  exit 3
}
if (-not (Test-Path -LiteralPath $Installer)) {
  Say "COULD-NOT-RUN: no installer at $Installer. Nothing was typed."
  exit 3
}
if (-not (Test-Path -LiteralPath $cdpScript)) {
  Say "COULD-NOT-RUN: the driver $cdpScript is not beside this probe, so nothing could drive the window."
  exit 3
}
if (-not $OutDir) { $OutDir = Join-Path (Get-Location) 'ev\open-app' }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

# ---- Pre-flight, recorded before anything is typed -------------------------------------------------------
$installerSha = Get-FileSha $Installer
$installerBytes = (Get-Item -LiteralPath $Installer).Length
Say ("pre-flight: installer {0} sha256 {1} {2} bytes" -f (Split-Path -Leaf $Installer), $installerSha, $installerBytes)

$chromeExe = Get-ChromeExe
if (-not $chromeExe) {
  Say 'COULD-NOT-RUN: chrome.exe does not resolve on this machine, so the app under test could not open it and this probe would measure nothing. This is not a pass.'
  exit 3
}
Say "pre-flight: chrome.exe $chromeExe"

$stop0 = Stop-ChromeAndProve
if (-not $stop0.ok) {
  Say ("COULD-NOT-RUN: chrome.exe was running before the run ({0} process(es)) and {1} survived being stopped, so a Chrome that appears later cannot be attributed to the app. This is not a pass." -f $stop0.before, $stop0.left)
  exit 3
}
Say ("pre-flight: chrome.exe running before this run: {0}; stopped and proved gone ({1} left)" -f $stop0.before, $stop0.left)

# ---- Install it, then read what it installed --------------------------------------------------------------
Say "installing $Installer silently"
$ip = Start-Process -FilePath $Installer -ArgumentList '/S' -Wait -PassThru
Say "installer exit code: $($ip.ExitCode)"
if ($ip.ExitCode -ne 0) {
  Say "FAIL: the installer exited $($ip.ExitCode), so nothing was installed and the open-app action was not measured"
  exit 1
}

$exe = @(
  "$env:LOCALAPPDATA\Programs\lucid\$ExeName",
  "$env:LOCALAPPDATA\Programs\LUCID\$ExeName",
  "$env:ProgramFiles\LUCID\$ExeName",
  "${env:ProgramFiles(x86)}\LUCID\$ExeName"
) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $exe) {
  $found = Get-ChildItem -Path $env:LOCALAPPDATA\Programs -Filter $ExeName -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($found) { $exe = $found.FullName }
}
if (-not $exe) {
  Say "COULD-NOT-RUN: the installer returned 0 but no $ExeName was found where a person would launch it, so there is no app to drive. This is not a pass."
  exit 3
}
$installRoot = Split-Path -Parent $exe
$pkgPath = Join-Path $installRoot 'resources\app\package.json'
$asarPath = Join-Path $installRoot 'resources\app.asar'
# WHEN A CHECK CANNOT READ THE THING IT IS CHECKING, THAT IS A FACT ABOUT THE CHECK.
# An electron-builder app keeps package.json inside resources\app.asar; resources\app\package.json is where an
# unpacked app keeps it. This probe looked only for the unpacked path, so on every packaged build the version was
# unreadable and the leg reported it as a failure of the product - run 52014954228, in its own words:
# "COULD-NOT-RUN: the installed package.json could not be read, so which version this measured is unknown."
# The archive is read through the same helper the first-install sweep already uses, so there is one implementation
# of "what version is packed in this app" and both callers pass it a path.
$installedVersion = ''
$readFrom = $pkgPath
if (Test-Path -LiteralPath $pkgPath) {
  try { $installedVersion = (Get-Content -LiteralPath $pkgPath -Raw | ConvertFrom-Json).version } catch { $installedVersion = '' }
}
if (-not $installedVersion -and (Test-Path -LiteralPath $asarPath)) {
  $reader = Join-Path $env:GITHUB_WORKSPACE 'tools/release/read-asar-version.mjs'
  $readOut = (& node $reader $asarPath 2>&1 | Out-String).Trim()
  if ($LASTEXITCODE -eq 0 -and $readOut) { $installedVersion = $readOut; $readFrom = "$asarPath (package.json inside app.asar)" }
  else { $readFrom = "$asarPath, which read-asar-version exited $LASTEXITCODE on: $readOut" }
}
Say ("installed: {0} ; version {1} (read from {2})" -f $exe, $(if ($installedVersion) { $installedVersion } else { 'unreadable' }), $readFrom)
if (-not $installedVersion) {
  Say "COULD-NOT-RUN: the installed version could not be read from $pkgPath or from $asarPath, so which version this measured is unknown. This is not a pass."
  exit 3
}
if ($ExpectVersion -and $installedVersion -ne $ExpectVersion) {
  Say "FAIL: the installer installed $installedVersion and $ExpectVersion was expected"
  exit 1
}
try { $iv = [version]$installedVersion } catch { Say "COULD-NOT-RUN: the installed version '$installedVersion' does not parse as a version"; exit 3 }
if ($iv -lt [version]$MinVersion) {
  Say ("COULD-NOT-RUN: the installed build is {0}, and this probe measures an action that did not exist before {1}. Nothing was typed, and this is not a pass." -f $installedVersion, $MinVersion)
  exit 3
}

function Stop-Lucid {
  Get-Process -Name lucid -ErrorAction SilentlyContinue | ForEach-Object { try { Stop-Process -Id $_.Id -Force -ErrorAction Stop } catch { } }
  Start-Sleep -Milliseconds 800
}

function Save-Screen($path) {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
  return (Get-Item -LiteralPath $path).Length
}

# One run: chrome shut and proved gone, the app launched with the debugging port, the window driven, then the
# OS asked what exists. The record it returns is what Get-RunVerdict judges.
function Invoke-OpenAppRun {
  param([string]$Sentence, [string]$Decision, [int]$Index)
  $rec = [ordered]@{ index = $Index; sentence = $Sentence; decision = $Decision; cdpRc = 3; why = 'the run did not start';
                     typed = $false; card = $false; planKinds = @(); plannedOpenApp = $false; stepDone = $false;
                     stepStatus = ''; claimPid = 0; claimTitle = ''; osFound = $false; osStartedAfter = $false;
                     osTitle = ''; shotBytes = 0; chromeAfterDeny = $false; clickedAtMs = 0 }
  $stop = Stop-ChromeAndProve
  if (-not $stop.ok) {
    $rec.cdpRc = 3; $rec.why = "chrome.exe survived being stopped before this run ($($stop.left) left), so nothing here could be attributed to the app"
    return [pscustomobject]$rec
  }
  Say ("run {0} ({1}): chrome.exe was {2} before, 0 after stopping" -f $Index, $Decision, $stop.before)

  Stop-Lucid
  $proc = Start-Process -FilePath $exe -ArgumentList "--remote-debugging-port=$Port" -PassThru
  Say ("run {0}: launched {1} pid {2} with --remote-debugging-port={3}" -f $Index, (Split-Path -Leaf $exe), $proc.Id, $Port)
  $deadline = (Get-Date).AddSeconds(90)
  $portUp = $false
  while ((Get-Date) -lt $deadline) {
    try { $null = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/json/version" -UseBasicParsing -TimeoutSec 3; $portUp = $true; break } catch { Start-Sleep -Milliseconds 750 }
  }
  if (-not $portUp) {
    $rec.cdpRc = 3; $rec.why = "nothing answered on the debugging port $Port within 90s of launching the app, so the window could not be driven"
    return [pscustomobject]$rec
  }
  Say ("run {0}: the debugging port answered" -f $Index)

  $shot = Join-Path $OutDir ("lucid-open-app-run{0}.png" -f $Index)
  $out = & node $cdpScript --port $Port --sentence $Sentence --decision $Decision --wait-ms ($CardWaitSec * 1000) --step-wait-ms ($StepWaitSec * 1000) --shot $shot 2>&1 | Out-String
  $rc = $LASTEXITCODE
  Say $out.TrimEnd()
  $rec.cdpRc = $rc
  $line = ($out -split "`r?`n" | Where-Object { $_ -like 'RESULT *' } | Select-Object -Last 1)
  if ($line) {
    try {
      $j = ($line.Substring(7) | ConvertFrom-Json)
      $rec.typed = [bool]$j.typed
      $rec.card = [bool]$j.card
      $rec.planKinds = @($j.planKinds)
      $rec.plannedOpenApp = [bool]$j.plannedOpenApp
      $rec.stepDone = ($j.stepStatus -eq 'done')
      $rec.stepStatus = [string]$j.stepStatus
      if ($j.claim) { $rec.claimPid = [int]$j.claim.pid; $rec.claimTitle = [string]$j.claim.title }
      $rec.why = [string]$j.why
      if ($j.clickedAt) { $rec.clickedAtMs = [int64]$j.clickedAt }
    } catch { $rec.cdpRc = 3; $rec.why = "the driver's RESULT line would not parse: $($_.Exception.Message)" }
  } elseif ($rc -ne 0) {
    $rec.why = "the driver exited $rc without a RESULT line"
  }

  # The OS reading, taken after the app has had time to start what it said it started.
  if ($Decision -eq 'approve') {
    $appear = (Get-Date).AddSeconds($ChromeAppearSec)
    $hit = $null
    while ((Get-Date) -lt $appear) {
      if ($rec.claimPid) { $hit = Get-Process -Id $rec.claimPid -ErrorAction SilentlyContinue }
      if (-not $hit) { $hit = Get-Chrome | Select-Object -First 1 }
      if ($hit) { break }
      Start-Sleep -Milliseconds 500
    }
    if ($hit) {
      $rec.osFound = $true
      # A PROCESS IS NOT A WINDOW. The loop above stops the moment the process exists, and Chrome's process exists
      # long before its window is titled - run 52029825138 read the title in that gap and reported "pid 9688 has no
      # window title, so nothing was drawn for a person" about a Chrome that was in fact starting. So the title is
      # waited for, and the wait is the same budget as the process: if it never arrives, that is a different fact and
      # the sentence says which one it is.
      $titleDeadline = (Get-Date).AddSeconds($ChromeAppearSec)
      try { $rec.osTitle = [string]$hit.MainWindowTitle } catch { $rec.osTitle = '' }
      while (-not $rec.osTitle -and (Get-Date) -lt $titleDeadline) {
        Start-Sleep -Milliseconds 500
        try { $hit.Refresh() } catch { }
        try { $rec.osTitle = [string]$hit.MainWindowTitle } catch { $rec.osTitle = '' }
        if (-not $rec.osTitle) { $alt = Get-Chrome | Where-Object { $_.MainWindowTitle } | Select-Object -First 1; if ($alt) { $hit = $alt; $rec.osTitle = [string]$alt.MainWindowTitle } }
      }
      if (-not $rec.osTitle) { Say ("run {0}: pid {1} is running and never drew a titled window within {2}s" -f $Index, $hit.Id, $ChromeAppearSec) }
      $started = $true
      try {
        if ($rec.clickedAtMs) {
          $clickUtc = [DateTimeOffset]::FromUnixTimeMilliseconds($rec.clickedAtMs).UtcDateTime
          $started = ($hit.StartTime.ToUniversalTime() -gt $clickUtc.AddSeconds(-1))
        }
      } catch { $started = $false }
      $rec.osStartedAfter = $started
      Say ("run {0}: OS says pid {1} process={2} started {3} title='{4}'" -f $Index, $hit.Id, $hit.ProcessName, $hit.StartTime.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'), $rec.osTitle)
      # The title has to be the window a person would see: non-empty, and either the app's own claim or Chrome's.
      if ($rec.osTitle) {
        $t = $rec.osTitle
        $claim = $rec.claimTitle
        if (-not ($t -match 'Chrome' -or ($claim -and $t -like "*$claim*"))) {
          Say ("run {0}: WARNING the window title '{1}' names neither Chrome nor the app's own claim '{2}'" -f $Index, $t, $claim)
        }
      }
    } else {
      Say ("run {0}: OS says no chrome process appeared within {1}s of the click" -f $Index, $ChromeAppearSec)
    }
  }

  try { $rec.shotBytes = Save-Screen $shot; Say ("run {0}: screenshot {1} {2} bytes" -f $Index, $shot, $rec.shotBytes) } catch { Say ("run {0}: screenshot failed: {1}" -f $Index, $_.Exception.Message) }

  if ($Decision -eq 'deny') {
    Start-Sleep -Seconds 5
    $after = Get-Chrome
    $rec.chromeAfterDeny = ($after.Count -gt 0)
    Say ("run {0}: after a denied card, chrome.exe processes: {1}" -f $Index, $after.Count)
  }
  Stop-Lucid
  return [pscustomobject]$rec
}

# ---- The runs ----------------------------------------------------------------------------------------------
$records = @()
$i = 0
while ($i -lt $ApproveRuns) {
  $i++
  $sentence = $Sentences[($i - 1) % $Sentences.Count]
  $r = Invoke-OpenAppRun -Sentence $sentence -Decision 'approve' -Index $i
  $records += $r
}
# The control. Same sentence, Chrome closed and proved gone, the card denied.
$controlIndex = $ApproveRuns + 1
$rc = Invoke-OpenAppRun -Sentence $Sentences[0] -Decision 'deny' -Index $controlIndex
$records += $rc

# ---- The verdict -------------------------------------------------------------------------------------------
$fails = 0; $could = 0
foreach ($r in $records) {
  $v = Get-RunVerdict -Run $r
  $label = $(if ($v.verdict -eq 'pass') { 'PASS' } else { $v.verdict.ToUpper() })
  Say ("run {0} [{1}] {2}: {3} - {4}" -f $r.index, $r.decision, $label, $r.sentence, $v.why)
  if ($v.verdict -eq 'fail') { $fails++ }
  if ($v.verdict -eq 'could-not') { $could++ }
}
Say ("summary: {0} run(s), {1} could-not-measure, {2} did-not-act, {3} passed" -f $records.Count, $could, $fails, ($records.Count - $could - $fails))

if ($could -gt 0) {
  Say 'COULD-NOT-RUN: at least one run could not be measured, so nothing here can be reported as a pass.'
  exit 3
}
if ($fails -gt 0) {
  Say "FAIL: $fails run(s) measured and did not act, named above."
  exit 1
}
Say 'PASS: every approve run typed the sentence, planned open_app, approved it, and produced a new Chrome with a window; the denied card opened nothing.'
exit 0
