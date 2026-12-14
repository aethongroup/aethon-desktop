# The Windows installer a person downloads, installed and opened. Not a rebuild of it.
#
# The existing Windows check builds an installer from the tree and proves that one. This proves the file the
# release serves: fetch it, hold it to the sha256 the release publishes beside it, install it silently, run
# it, ask its own engine what it is, photograph the window it draws, and check the frame carries the page's
# own content rather than being a surface that merely is not blank.
#
#   0 it installed, ran, answered on its own engine and painted its page
#   1 one of those is false, and the line names which
#   3 the instrument could not see it - no frame, no readable image - which is not a verdict
param(
  [string]$Url = '',
  [string]$Want = '',
  [string]$Ev = 'ev',
  [switch]$SelfTest
)

function Get-Verdict {
  param([string]$Sha, [string]$Installed, [string]$Engine, [string]$Info, [string]$Window, [string]$Handover, [string]$Frame, [string]$Content)
  if ($Sha -ne 'yes') { Write-Host 'FAIL: the download is not the file the release names, so what would install is not what was published'; return 1 }
  if ($Installed -ne 'yes') { Write-Host 'FAIL: the published installer did not install'; return 1 }
  if ($Engine -ne 'yes') { Write-Host 'FAIL: it installed but never started its engine, so nothing of the app came up'; return 1 }
  if ($Info -ne 'yes') { Write-Host 'FAIL: the engine started but did not answer /api/info, so the app that is running is not serving'; return 1 }
  if ($Window -ne 'yes') { Write-Host 'FAIL: the app is running but no window titled FERRY by DATUM exists'; return 1 }
  if ($Handover -ne 'yes') { Write-Host 'FAIL: the app never said it handed over to a visible window, so there is nothing to photograph'; return 1 }
  if ($Frame -ne 'yes') { Write-Host 'COULD-NOT-RUN: no frame of the app window was captured, so what is on it was not measured'; return 3 }
  if ($Content -ne 'yes') { Write-Host 'FAIL: the window was captured but it does not carry the page''s own content, so it is a surface and not the app'; return 1 }
  Write-Host 'PASS: the published installer installed, ran, its engine answered, its window exists and the frame carries the page'
  return 0
}

function Invoke-SelfTest {
  $cases = @(
    @('installed, running, answering, window up and painted', 0, 'yes','yes','yes','yes','yes','yes','yes','yes'),
    @('the download is not the published file',               1, 'no','no','no','no','no','no','no','no'),
    @('the installer did not install',                        1, 'yes','no','no','no','no','no','no','no'),
    @('it installed but never started its engine',            1, 'yes','yes','no','no','no','no','no','no'),
    @('the engine started but did not answer',                1, 'yes','yes','yes','no','no','no','no','no'),
    @('no window titled FERRY by DATUM',                      1, 'yes','yes','yes','yes','no','no','no','no'),
    @('the app never said it handed over to a visible window', 1, 'yes','yes','yes','yes','yes','no','no','no'),
    @('no frame was captured',                                3, 'yes','yes','yes','yes','yes','yes','no','no'),
    @('the frame is a surface, not the page',                 1, 'yes','yes','yes','yes','yes','yes','yes','no')
  )
  $ok = 0
  foreach ($c in $cases) {
    $got = Get-Verdict -Sha $c[2] -Installed $c[3] -Engine $c[4] -Info $c[5] -Window $c[6] -Handover $c[7] -Frame $c[8] -Content $c[9] 6>$null
    if ($got -eq $c[1]) { $ok++; Write-Host "PASS self-test: $($c[0]) (exit $got)" }
    else { Write-Host "FAIL self-test: $($c[0]): exit $got, wanted $($c[1])" }
  }
  Write-Host "self-test: $ok/$($cases.Count)"
  if ($ok -eq $cases.Count) { return 0 } else { return 1 }
}

if ($SelfTest) { exit (Invoke-SelfTest) }

$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Ev | Out-Null
$shot = Join-Path $Ev 'frame.png'
$log = Join-Path $Ev 'app.log'

if (-not $Url) { Write-Host 'COULD-NOT-RUN: no -Url was given, so there is nothing to install'; exit 3 }
$file = Join-Path $Ev (Split-Path $Url -Leaf)
$code = & curl.exe -sSL -o $file -w '%{http_code}' $Url
Write-Host "download: HTTP $code, $((Get-Item $file).Length) bytes from $Url"

$sha = 'no'
if ($code -eq '200') {
  $got = (Get-FileHash $file -Algorithm SHA256).Hash.ToLower()
  Write-Host "download sha256: $got"
  if (-not $Want) { Write-Host 'no sha256 was given, so this run measures whatever the link served and does not hold it to the release'; $sha = 'yes' }
  elseif ($got.StartsWith($Want.ToLower())) { $sha = 'yes'; Write-Host "PASS: the bytes are the ones the release names ($Want)" }
}

$installed = 'no'
$app = $null
if ($sha -eq 'yes') {
  # A silent install that waits for a dialog nobody can answer on a runner is neither a pass nor a refusal,
  # so it is waited for with a limit and killed.
  $p = Start-Process -FilePath $file -ArgumentList '/S' -PassThru
  if ($p.WaitForExit(180000)) { Write-Host "installer exit: $($p.ExitCode)" } else { Write-Host 'installer did not finish in 180s'; Stop-Process -Id $p.Id -Force }
  $candidate = Join-Path $env:LOCALAPPDATA 'Programs\FERRY\ferry.exe'
  if (Test-Path $candidate) { $app = $candidate }
  else {
    $found = Get-ChildItem -Path $env:LOCALAPPDATA -Filter 'ferry.exe' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($found) { $app = $found.FullName }
  }
  if ($app) { $installed = 'yes'; Write-Host "installed: $app" } else { Write-Host 'installed: no ferry.exe under LOCALAPPDATA after the installer ran' }
}

$engine = 'no'; $info = 'no'; $window = 'no'; $handover = 'no'; $frame = 'no'; $content = 'no'
if ($installed -eq 'yes') {
  $env:FERRY_SHOT = $shot
  $env:FERRY_DATA = (Join-Path $Ev 'data')
  $env:ELECTRON_ENABLE_LOGGING = '1'
  $proc = Start-Process -FilePath $app -PassThru -RedirectStandardOutput $log -RedirectStandardError "$log.err"
  for ($i = 0; $i -lt 60; $i++) {
    if (Test-Path $log) {
      $m = Select-String -Path $log -Pattern 'on [0-9.]+:([0-9]+)' | Select-Object -Last 1
      if ($m) {
        $engine = 'yes'
        $port = $m.Matches[0].Groups[1].Value
        try {
          $j = Invoke-RestMethod -Uri "http://127.0.0.1:$port/api/info" -TimeoutSec 5
          if ($j) { $info = 'yes'; Write-Host "engine says: app=$($j.app) version=$($j.version) platform=$($j.platform)" }
        } catch { }
      }
    }
    try { $proc.Refresh(); if ($proc.MainWindowTitle -eq 'FERRY by DATUM') { $window = 'yes' } } catch { }
    # The shell does not implement FERRY_SHOT - that was FERRY's own desktop app, not this shared shell - so
    # the frame is taken from the screen the window is on, the way the Windows install check already does.
    if ($window -eq 'yes' -and $info -eq 'yes' -and -not (Test-Path $shot)) {
      try {
        Add-Type -AssemblyName System.Drawing
        # The app's own window, by handle and rectangle - not the screen. The screen version of this passed a
        # frame of the Windows desktop: the wallpaper has the accent colour and the terminal has the colours,
        # so the content rule was satisfied by a picture of a desktop with FERRY nowhere in it.
        Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  public struct RECT { public int Left, Top, Right, Bottom; }
}
"@
        $proc.Refresh()
        $h = $proc.MainWindowHandle
        if ($h -eq [IntPtr]::Zero) { Write-Host 'COULD-NOT-RUN: the process has no main window handle to capture' }
        else {
          [void][Win]::SetForegroundWindow($h)
          Start-Sleep -Milliseconds 700
          $r = New-Object Win+RECT
          if (-not [Win]::GetWindowRect($h, [ref]$r)) { Write-Host 'COULD-NOT-RUN: GetWindowRect refused the window handle' }
          else {
            $w = $r.Right - $r.Left; $ht = $r.Bottom - $r.Top
            if ($w -lt 200 -or $ht -lt 200) { Write-Host "COULD-NOT-RUN: the window rectangle is $w x $ht, too small to be the app" }
            else {
              $bmp = New-Object System.Drawing.Bitmap $w, $ht
              $g = [System.Drawing.Graphics]::FromImage($bmp)
              $g.CopyFromScreen($r.Left, $r.Top, 0, 0, (New-Object System.Drawing.Size $w, $ht))
              $bmp.Save($shot)
              Write-Host "frame: captured the app window at $w x $ht"
            }
          }
        }
      } catch { Write-Host "COULD-NOT-RUN: the window could not be captured: $_" }
    }
    if (Test-Path $shot) { $frame = 'yes' }
    if ($frame -eq 'yes' -and $info -eq 'yes' -and $window -eq 'yes') { break }
    if ($proc.HasExited) { break }
    Start-Sleep -Seconds 1
  }
  if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
  if (Test-Path $shot) { $frame = 'yes' }
  # The app's own line, not ours: the shell prints the handover with the milliseconds it took and whether the
  # window became visible. A frame is only worth judging once the app says it showed something.
  if (Test-Path $log) {
    $h = Select-String -Path $log -Pattern 'handover: window shown after [0-9]+ms, visible=true' | Select-Object -Last 1
    if ($h) { $handover = 'yes'; Write-Host "handover: $($h.Line.Trim())" }
  }
  Write-Host "engine: $engine, api: $info, window: $window, handover: $handover, frame: $frame"
  if ($frame -eq 'yes') {
    # The frame is the evidence, and its own content decides: a splash and a blank surface both fail here.
    $out = & python tools/release/frame-content.py --frame $shot 2>&1
    $out | ForEach-Object { Write-Host $_ }
    if ($LASTEXITCODE -eq 0) { $content = 'yes' }
  }
}

exit (Get-Verdict -Sha $sha -Installed $installed -Engine $engine -Info $info -Window $window -Handover $handover -Frame $frame -Content $content)
