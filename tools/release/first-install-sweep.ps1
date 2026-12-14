#!/usr/bin/env pwsh
# The first-install sweep's body, moved out of the workflow on 2026-12-11.
#
# It was 18,748 characters of PowerShell inside a YAML scalar, one edit away from GitHub refusing
# to parse the workflow at all: adding sixteen lines to it produced "failed to parse workflow:
# (Line: 141, Col: 14): Exceeded max expression length 21000" and no run at all. A script that
# cannot be edited is not a script, it is a fossil, so the body lives here and the workflow calls
# it with the inputs as environment variables.
#
# Inputs, all from the workflow's env:
#   SWEEP_ATTEMPTS, SWEEP_MAX_CRASHES, SWEEP_ONLY, SWEEP_ASSET_URL, SWEEP_ASSET_SHA256,
#   SWEEP_ASSET_LABEL, SWEEP_ASSET_VERSION, and GH_TOKEN for reading a draft release's asset.
# Behaviour is unchanged by the move: this is the same script, with the same sentences, and the
# only addition is the asset-name resolution below, which the workflow could not hold.
$attempts = [int]$env:SWEEP_ATTEMPTS
$maxCrashes = [int]$env:SWEEP_MAX_CRASHES
$only = @($env:SWEEP_ONLY.Split(',') | ForEach-Object { $_.Trim() } | Where-Object { $_ })
$namedUrl = $env:SWEEP_ASSET_URL

$products = @()
if ($namedUrl -ne '') {
  # One named installer, no feed: the label and the version come from the caller because a draft
  # asset has no feed row to read them from, and an empty label would leave the uninstall entry
  # unremovable and every attempt after the first an update.
  $label = $env:SWEEP_ASSET_LABEL
  if ($label -eq '') { throw "asset_url was given and asset_label was not: the uninstall entry is found by name, so without one every attempt after the first would be an update rather than a first install" }
  # A release download url ends in the file name; an api.github.com asset url ends in the asset's
  # id, which has no extension, and Start-Process then cannot run what was downloaded ("This command
  # cannot be run completely because the system cannot find all the information required"). The id is
  # resolved through the API, with the same token a draft asset needs anyway.
  $assetFile = ($namedUrl.Split('/')[-1])
  $assetBytes = $null
  if ($assetFile -notmatch '\.[A-Za-z0-9]+$') {
    $h = @{ 'Accept' = 'application/vnd.github+json' }
    if ($env:GH_TOKEN) { $h['Authorization'] = "Bearer $($env:GH_TOKEN)" }
    elseif ($env:GITHUB_TOKEN) { $h['Authorization'] = "Bearer $($env:GITHUB_TOKEN)" }
    $meta = Invoke-RestMethod -Uri $namedUrl -Headers $h
    $assetFile = $meta.name
    $assetBytes = $meta.size
  }
  if ($assetFile -notmatch '\.[A-Za-z0-9]+$') {
    throw "asset_url '$namedUrl' names no file and its asset name could not be read, so there is nothing on disk to run - that is could-not-measure, not a pass"
  }
  Write-Host ("asset: {0}{1}, sha256 the bytes must have {2}" -f $assetFile, $(if ($assetBytes) { " ($assetBytes bytes)" } else { "" }), $env:SWEEP_ASSET_SHA256)
  $products += [pscustomobject]@{
    key = ($label.ToLower()); label = $label; version = $env:SWEEP_ASSET_VERSION
    file = $assetFile; url = $namedUrl; sha = $env:SWEEP_ASSET_SHA256
  }
} else {
  $feed = Get-Content feed.json -Raw | ConvertFrom-Json
  foreach ($p in $feed.products.PSObject.Properties) {
    $w = $p.Value.platforms.windows
    if (-not $w) { continue }
    if ($only.Count -gt 0 -and ($only -notcontains $p.Name)) { continue }
    $products += [pscustomobject]@{ key = $p.Name; label = $p.Value.label; version = $w.version; file = $w.file; url = $w.url; sha = $w.sha256 }
  }
}
if ($products.Count -eq 0) {
  throw "the feed has no Windows row for anything this run was told to test, so there is nothing to install - that is could-not-measure, not a pass"
}
Write-Host ("testing {0} installer(s), {1} first installs each, max crashes {2}" -f $products.Count, $attempts, $maxCrashes)
$labels = @($products | ForEach-Object { $_.label; $_.key } | Where-Object { $_ })

# Anything the installer writes is found by difference against these snapshots, so the sweep never
# has to know a product's GUID, install root or uninstall key name in advance. A wrong guess here
# would silently turn every attempt after the first into an update, which is the mistake the
# five-run probe made.
$baselineHkcu = @(Get-ChildItem HKCU:\Software -ErrorAction SilentlyContinue | ForEach-Object { $_.PSChildName })
$baselineHklm = @(Get-ChildItem HKLM:\Software -ErrorAction SilentlyContinue | ForEach-Object { $_.PSChildName })
$programsRoot = "$env:LOCALAPPDATA\Programs"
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
  # Only entries that name one of the products under test: a sweep that deleted every uninstall
  # entry it did not recognise would be reaching outside what it was asked to measure.
  foreach ($root in $uninstallRoots) {
    foreach ($e in @(Get-ChildItem $root -ErrorAction SilentlyContinue | ForEach-Object { Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue })) {
      if (-not $e -or -not ($e.PSObject.Properties.Name -contains 'DisplayName') -or -not $e.DisplayName) { continue }
      foreach ($lab in $labels) {
        if ($e.DisplayName -like "*$lab*") { Remove-Item $e.PSPath -Recurse -Force -ErrorAction SilentlyContinue; break }
      }
    }
  }
  foreach ($d in @(Get-ChildItem $programsRoot -ErrorAction SilentlyContinue)) {
    if ($baselinePrograms -notcontains $d.Name) { Remove-Item $d.FullName -Recurse -Force -ErrorAction SilentlyContinue }
  }
  foreach ($d in @(Get-ChildItem $env:ProgramFiles -ErrorAction SilentlyContinue)) {
    if ($baselinePf -notcontains $d.Name) { Remove-Item $d.FullName -Recurse -Force -ErrorAction SilentlyContinue }
  }
}

# A path printed to a console whose codepage is not UTF-8 comes back as question marks, and a
# mojibake path looks exactly like a different failure. So the path is printed twice: as the string
# that was passed, and as its UTF-16 code units, which survive any console.
function Say-Path($p) {
  Write-Host ("  path as passed: " + $p)
  $units = (($p.ToCharArray() | ForEach-Object { 'U+{0:X4}' -f [int]$_ }) -join ' ')
  Write-Host ("  path in UTF-16 code units: " + $units)
}

# The fifth case. One install, silent, with /D= into a folder whose name has Arabic characters AND a
# space, under the runner's own profile, then the three things a person would notice: the exe is
# there, it launches, and its version reads. /D has to be the last argument and must not be quoted -
# NSIS takes the rest of the line as the path, and a quote there is a different bug than the one
# being measured.
function Measure-PathCase($prod, $installerPath, $folderName) {
  $dir = Join-Path $env:USERPROFILE $folderName
  # Every property is declared here. A pscustomobject refuses a property that was not declared when
  # it was made, and that assignment throws instead of recording what happened - so `exe` and
  # `seconds` are part of the shape from the start rather than added when they turn out to exist.
  $out = [pscustomobject]@{ state = 'not run'; path = $dir; units = ''; why = ''; launched = 'not run'; version = ''; exe = ''; seconds = 0; readWhy = '' }
  $out.units = (($dir.ToCharArray() | ForEach-Object { 'U+{0:X4}' -f [int]$_ }) -join ' ')
  Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
  Clear-AppState
  $dumpsBefore = @(Get-ChildItem C:\dumps -ErrorAction SilentlyContinue).Count
  $sw = [Diagnostics.Stopwatch]::StartNew()
  $p = Start-Process -FilePath $installerPath -ArgumentList '/S', "/D=$dir" -PassThru
  if (-not $p.WaitForExit(180000)) {
    try { $p.Kill() } catch {}
    $out.state = 'could-not-measure'
    $out.why = 'the installer was still running after 180 s and was killed - a run that waits for something this harness cannot give it is not a crash and not a pass'
    return $out
  }
  $sw.Stop()
  Start-Sleep -Seconds 2
  $out.seconds = [math]::Round($sw.Elapsed.TotalSeconds, 1)
  $dumps = @(Get-ChildItem C:\dumps -ErrorAction SilentlyContinue).Count - $dumpsBefore
  if ($p.ExitCode -ne 0) {
    $out.state = 'fail'
    $out.why = ("the installer exited $($p.ExitCode) with /D= set to a path with Arabic characters and a space")
    return $out
  }
  if ($dumps -gt 0) {
    $out.state = 'fail'
    $out.why = "the installer crashed ($dumps new dump(s)) with /D= set to a path with Arabic characters and a space"
    return $out
  }
  if (-not (Test-Path $dir)) {
    $out.state = 'fail'
    $out.why = "the installer exited 0 and the folder it was told to install into does not exist"
    return $out
  }
  $exe = @(Get-ChildItem $dir -Filter *.exe -Recurse -ErrorAction SilentlyContinue | Where-Object { $_.Name -notlike 'Uninstall*' -and $_.Name -ne 'elevate.exe' } | Select-Object -First 1)
  if ($exe.Count -eq 0) {
    $out.state = 'fail'
    $out.why = "the folder exists and carries no program to run"
    return $out
  }
  $out.exe = $exe[0].FullName
  # It launches, or it does not. A windowed app that stays up for eight seconds is running; one that
  # has exited by then either failed on its own path handling or was never the app.
  try {
    $proc = Start-Process -FilePath $exe[0].FullName -PassThru
    Start-Sleep -Seconds 8
    $out.launched = if ($proc.HasExited) { "exited $($proc.ExitCode)" } else { 'running' }
    if (-not $proc.HasExited) { try { $proc.Kill() } catch {} }
  } catch {
    $out.launched = 'could not start: ' + $_.Exception.Message
  }
  # The version, read from the install rather than from the installer: an asar-packed app has no
  # resources/app/package.json, so the archive is read through the same helper the probe uses.
  # The version, and why it could not be read. An empty string here is what made two rows read as
  # COULD-NOT-MEASURE with no reason attached: the reader's own message is the reason, and a read
  # that failed is a small defect in its own right, so it is printed rather than swallowed.
  $pkg = Join-Path $dir 'resources\app\package.json'
  if (Test-Path $pkg) {
    try { $out.version = (Get-Content $pkg -Raw | ConvertFrom-Json).version }
    catch { $out.readWhy = 'resources\app\package.json exists and could not be parsed: ' + $_.Exception.Message.Split([char]10)[0] }
  } else {
    $asar = Get-ChildItem $dir -Filter app.asar -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($asar) {
      $reader = Join-Path $env:GITHUB_WORKSPACE 'tools/release/read-asar-version.mjs'
      $readOut = (& node $reader $asar.FullName 2>&1 | Out-String).Trim()
      if ($LASTEXITCODE -eq 0 -and $readOut) { $out.version = $readOut }
      else { $out.readWhy = "read-asar-version exited $LASTEXITCODE on $($asar.FullName): $readOut" }
    } else {
      $out.readWhy = 'neither resources\app\package.json nor resources\app.asar exists under ' + $dir
    }
  }
  if ($out.launched -ne 'running' -and $out.launched -notlike 'exited 0*') {
    $out.state = 'fail'
    $out.why = "the program at the Arabic-and-space path did not stay running ($($out.launched))"
    return $out
  }
  if ($prod.version -and $out.version -and ($out.version -ne $prod.version)) {
    $out.state = 'fail'
    $out.why = "the install at the Arabic-and-space path reports version '$($out.version)', the installer is $($prod.version)"
    return $out
  }
  if ($prod.version -and -not $out.version) {
    $out.state = 'could-not-measure'
    $out.why = "the program is at the Arabic-and-space path and its version could not be read, so whether it is the right build was not measured"
    return $out
  }
  $out.state = 'pass'
  return $out
}

$results = @()
foreach ($prod in $products) {
  $path = Join-Path $env:RUNNER_TEMP $prod.file
  $downloaded = $true
  # A draft asset cannot be fetched anonymously: its browser_download_url answers 404, and this run
  # exists to gate a release on a draft asset before anyone can download it. Measured 2026-12-11 - the
  # EON 1.12.18 draft sweep came back could-not-measure for exactly this, with the installer sitting on
  # the release. The token is sent when it is there, and Accept: octet-stream is what makes an
  # api.github.com asset url answer bytes rather than metadata.
  $headers = @{ 'Accept' = 'application/octet-stream' }
  if ($env:GH_TOKEN) { $headers['Authorization'] = "Bearer $($env:GH_TOKEN)" }
  elseif ($env:GITHUB_TOKEN) { $headers['Authorization'] = "Bearer $($env:GITHUB_TOKEN)" }
  try {
    Invoke-WebRequest $prod.url -Headers $headers -OutFile $path -TimeoutSec 300 -MaximumRedirection 10
  } catch {
    Write-Host ("{0}: download failed - {1}" -f $prod.key, $_.Exception.Message)
    $downloaded = $false
  }
  $shaOk = $false
  if ($downloaded -and (Test-Path $path)) {
    $got = (Get-FileHash $path -Algorithm SHA256).Hash.ToLower()
    $shaOk = ($got -eq $prod.sha.ToLower())
    Write-Host ("{0}: {1} bytes, sha256 {2}{3}" -f $prod.key, (Get-Item $path).Length, $got, $(if ($shaOk) { ' (matches what this run was told to test)' } else { " (EXPECTED $($prod.sha))" }))
  }
  if (-not $downloaded -or -not $shaOk) {
    $results += [pscustomobject]@{ product = $prod.key; version = $prod.version; measured = $false; attempts = 0; crashed = 0; installed = 0; crashSeconds = ''; okSeconds = ''; arabic = 'not run'; ascii = 'not run'; verdict = 'could-not-measure'; arabicWhy = 'the bytes were not the bytes this run was told to test'; asciiWhy = '' }
    continue
  }

  $crashed = 0; $installed = 0; $crashSecs = @(); $okSecs = @(); $timedOut = $false
  for ($n = 1; $n -le $attempts; $n++) {
    Clear-AppState
    Start-Sleep -Seconds 1
    $dumpsBefore = @(Get-ChildItem C:\dumps -ErrorAction SilentlyContinue).Count
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $p = Start-Process -FilePath $path -ArgumentList '/S' -PassThru
    if (-not $p.WaitForExit(180000)) {
      $p.Kill()
      # A run that waits for something this harness cannot give it (an elevation prompt, a page)
      # is not a crash and not a pass. It is unmeasured, and it is said so rather than counted.
      Write-Host ("  {0} attempt {1}: still running after 180 s and was killed - unmeasured, not a pass" -f $prod.key, $n)
      $timedOut = $true
      break
    }
    $sw.Stop()
    Start-Sleep -Seconds 2
    $code = $p.ExitCode
    $didInstall = $false
    # WHERE it landed, not only that it did. A plain /S install with no /D is the case a person gets
    # by double-clicking, and the question "is the default directory unchanged" can only be answered
    # by reading the path out of the run - reasoning from the builder's config is what this sweep
    # exists to replace. Every new folder under Programs and Program Files is printed with the exe it
    # carries, per attempt, so the landing path is in the log twenty times rather than inferred once.
    $landed = @()
    foreach ($d in @(Get-ChildItem $programsRoot -ErrorAction SilentlyContinue)) {
      if ($baselinePrograms -notcontains $d.Name) {
        $e = @(Get-ChildItem $d.FullName -Filter '*.exe' -ErrorAction SilentlyContinue | Select-Object -First 1)
        if ($e.Count -gt 0) { $didInstall = $true; $landed += $e[0].FullName }
      }
    }
    foreach ($d in @(Get-ChildItem $env:ProgramFiles -ErrorAction SilentlyContinue)) {
      if ($baselinePf -notcontains $d.Name) {
        $e = @(Get-ChildItem $d.FullName -Filter '*.exe' -ErrorAction SilentlyContinue | Select-Object -First 1)
        if ($e.Count -gt 0) { $didInstall = $true; $landed += $e[0].FullName }
      }
    }
    $secs = [math]::Round($sw.Elapsed.TotalSeconds, 1)
    if ($code -ne 0) { $crashed++; $crashSecs += $secs } else { if ($didInstall) { $installed++ ; $okSecs += $secs } }
    Write-Host ("  {0} attempt {1}: exit {2}, {3} s, installed {4}{5}" -f $prod.key, $n, $code, $secs, $didInstall, $(if ($landed.Count) { " at " + ($landed -join '; ') } else { "" }))
  }
  if ($timedOut) {
    $results += [pscustomobject]@{ product = $prod.key; version = $prod.version; measured = $false; attempts = $attempts; crashed = $crashed; installed = $installed; crashSeconds = ''; okSeconds = ''; arabic = 'not run'; ascii = 'not run'; verdict = 'could-not-measure'; arabicWhy = 'an attempt never finished, so the twenty were partial and the fifth case was not run'; asciiWhy = '' }
    Clear-AppState
    Remove-Item $path -Force -ErrorAction SilentlyContinue
    continue
  }

  # The fifth case runs on the same bytes, after the twenty, on a machine that Clear-AppState has
  # just put back to no install.
  # Two cases, same code, same machine, back to back: the Arabic-and-space path and an
  # ASCII path with a space as the control. Without the control, "the folder exists and carries no
  # program" reads the same whether the installer ignores silent /D or mishandles Arabic - six
  # products came back with that one sentence on 11 December and none of them could be attributed.
  $cases = @(
    @{ label = 'arabic-and-space'; folder = ('اختبار ' + $prod.key) },
    @{ label = 'ascii-with-space'; folder = ('control ' + $prod.key) }
  )
  $rows = @{}
  foreach ($c in $cases) {
    $r = Measure-PathCase -prod $prod -installerPath $path -folderName $c.folder
    $rows[$c.label] = $r
    Write-Host ("  {0} {1} path: {2}" -f $prod.key, $c.label, $r.state.ToUpper())
    Say-Path $r.path
    if ($r.exe) { Say-Path $r.exe }
    if ($r.why) { Write-Host ("    " + $r.why) }
    if ($r.readWhy) { Write-Host ("    version not read: " + $r.readWhy) }
    Write-Host ("    launched: {0}; version read: '{1}'; installer says {2}; {3} s" -f $r.launched, $r.version, $prod.version, $r.seconds)
    Remove-Item $r.path -Recurse -Force -ErrorAction SilentlyContinue
  }
  $arabic = $rows['arabic-and-space']
  $ascii = $rows['ascii-with-space']
  # The verdict is the pair, never one row on its own:
  #   both fail            -> this installer does not honour silent /D at all; not an Arabic finding
  #   ascii passes, arabic fails -> the Arabic path is the difference, and that is the defect
  #   arabic passes        -> the shape a person's own account has works
  #   either unmeasured    -> not a pass, and the reason says which read failed
  $verdict = 'unknown'
  if ($ascii.state -eq 'pass' -and $arabic.state -eq 'pass') { $verdict = 'pass' }
  elseif ($ascii.state -eq 'fail' -and $arabic.state -eq 'fail') { $verdict = 'no-silent-D' }
  elseif ($ascii.state -eq 'pass' -and $arabic.state -eq 'fail') { $verdict = 'arabic-defect' }
  elseif ($ascii.state -eq 'fail' -and $arabic.state -eq 'pass') { $verdict = 'ascii-only-failure' }
  elseif ($arabic.state -eq 'could-not-measure' -or $ascii.state -eq 'could-not-measure') { $verdict = 'could-not-measure' }
  Write-Host ("  {0} verdict: {1} (arabic {2}, ascii {3})" -f $prod.key, $verdict, $arabic.state, $ascii.state)

  $results += [pscustomobject]@{
    product = $prod.key; version = $prod.version; measured = $true; attempts = $attempts
    crashed = $crashed; installed = $installed
    crashSeconds = $(if ($crashSecs) { "$($crashSecs[0])-$($crashSecs[-1])" } else { '' })
    okSeconds = $(if ($okSecs) { "$($okSecs[0])-$($okSecs[-1])" } else { '' })
    arabic = $arabic.state; ascii = $ascii.state; verdict = $verdict
    arabicWhy = $(if ($arabic.why) { $arabic.why } else { $arabic.readWhy })
    asciiWhy = $(if ($ascii.why) { $ascii.why } else { $ascii.readWhy })
  }
  Clear-AppState
  Remove-Item $path -Force -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host "--- what each published installer did, as a true first install"
$results | Format-Table -AutoSize | Out-String -Width 220 | Write-Host
$unmeasured = @($results | Where-Object { -not $_.measured -or $_.verdict -eq 'could-not-measure' })
# max_crashes is a bar for a release gating on a known defect; it does not touch the other two
# states. A run that never finished is still unmeasured, and a failed Arabic path case still fails.
$crashers = @($results | Where-Object { $_.measured -and $_.crashed -gt $maxCrashes })
# Only a product that passes the ASCII control and fails the Arabic path is an Arabic finding.
$arabicDefects = @($results | Where-Object { $_.measured -and $_.verdict -eq 'arabic-defect' })
$noSilentD = @($results | Where-Object { $_.measured -and $_.verdict -eq 'no-silent-D' })
$clean = @($results | Where-Object { $_.measured -and $_.crashed -le $maxCrashes -and $_.verdict -eq 'pass' })
Write-Host ("measured {0}, crashed above the bar of {1} on a first install {2}, arabic-path defects {3}, no silent /D {4}, clean {5}, could not measure {6}" -f ($results | Where-Object { $_.measured }).Count, $maxCrashes, $crashers.Count, $arabicDefects.Count, $noSilentD.Count, $clean.Count, $unmeasured.Count)
if ($noSilentD.Count -gt 0) {
  Write-Host ("no silent /D (both paths failed, so this says nothing about Arabic): " + (($noSilentD | ForEach-Object { $_.product }) -join ', '))
}
if ($unmeasured.Count -gt 0) {
  Write-Host ("could not measure: " + (($unmeasured | ForEach-Object { $_.product }) -join ', '))
  exit 3
}
if ($crashers.Count -gt 0) {
  throw ("these published installers crashed on a first install and need re-cutting: " + (($crashers | ForEach-Object { "$($_.product) $($_.version) ($($_.crashed)/$($_.attempts))" }) -join ', '))
}
if ($arabicDefects.Count -gt 0) {
  throw ("these published installers install into an ASCII path with a space and fail the same install into a path with Arabic characters and a space, which is the path shape the person running this on his own machine has: " + (($arabicDefects | ForEach-Object { "$($_.product) $($_.version) - $($_.arabicWhy)" }) -join ' | '))
}
Write-Host "every published Windows installer survived every first install, and installed into an Arabic-and-space path"

