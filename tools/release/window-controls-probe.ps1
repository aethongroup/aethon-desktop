<#
  The window controls, pressed on a real Windows artifact.

  He said the three dots were "وهما اصلا مش شغالين" and he was right: preload.js called bind() three times and
  never defined it. A headless runner can paint that window and screenshot it, and still not know whether a press
  moved it - which is exactly how the dots stayed broken. So this probe presses the middle dot (full screen) twice
  with a real mouse event through the app's own debugging port, and after each press asks the OS what the window
  is: IsZoomed, IsIconic and its rectangle. A press that leaves all three unchanged is a press that did nothing.

  Verdicts, and nothing else is one of them:
    0  the middle dot left full screen and came back to it
    1  a press was made and the window did not move (the sentence names which press and both states)
    3  COULD-NOT-RUN - the app, the port, the dot or the window could not be read, so nothing was measured

  Usage:
    pwsh -File tools/release/window-controls-probe.ps1 -Exe 'C:\...\LUCID.exe' -OutDir ev
    pwsh -File tools/release/window-controls-probe.ps1 -SelfTest
#>
param(
  [string]$Exe = '',
  [string]$Installer = '',
  [string]$ExeName = 'LUCID.exe',
  # THE PRODUCT DECLARES ITS OWN THREE, AND THERE IS NO DEFAULT. This probe pressed '#datum-max' - the ids of the shared
  # shell bar - on every product, so on LUCID it measured the room's buttons in LUCID's window and reported
  # "measured-but-not-there": a true reading of the wrong selector. Measured 2026-12-27 on 1.10.179, whose page draws
  # .ab-close/.ab-min/.ab-max and whose preload has no datum-* at all. A product that declares nothing now fails loudly
  # here instead of inheriting another product's names, because a default that stands in for a missing declaration is how
  # this happened.
  [string]$Selectors = '',
  [string]$ExpectVersion = '',
  [int]$Port = 9333,
  [string]$OutDir = 'ev',
  [switch]$SelfTest,
  [int]$WaitMs = 1200
)

$ErrorActionPreference = 'Stop'
function Say($s) { Write-Host $s }

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinProbe {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  public static IntPtr Largest(IntPtr ignored, int wantPid) {
    IntPtr best = IntPtr.Zero; long bestArea = 0;
    EnumWindows((h, l) => {
      uint pid; GetWindowThreadProcessId(h, out pid);
      if ((int)pid != wantPid || !IsWindowVisible(h)) return true;
      RECT r; if (!GetWindowRect(h, out r)) return true;
      long area = (long)(r.Right - r.Left) * (r.Bottom - r.Top);
      if (area > bestArea) { bestArea = area; best = h; }
      return true;
    }, IntPtr.Zero);
    return best;
  }
  public static string Rect(IntPtr h) {
    RECT r;
    if (!GetWindowRect(h, out r)) return "";
    return (r.Right - r.Left).ToString() + "x" + (r.Bottom - r.Top).ToString();
  }
}
"@

# The verdict, as a function, so the planted cases below drive the real rules and not a copy of them.
function Get-ControlsVerdict {
  param($A, $B, $C)
  foreach ($s in @($A, $B, $C)) {
    if (-not $s -or -not $s.rect) { return @{ code = 3; why = 'a window state could not be read, so no press was measured' } }
  }
  $same = {
    param($x, $y)
    if ($x.zoomed -ne $y.zoomed) { return $false }
    if ($x.iconic -ne $y.iconic) { return $false }
    $rx = [int]($x.rect -split 'x')[0]; $ry = [int]($y.rect -split 'x')[0]
    $hx = [int]($x.rect -split 'x')[1]; $hy = [int]($y.rect -split 'x')[1]
    if ([Math]::Abs($rx - $ry) -gt 2) { return $false }
    if ([Math]::Abs($hx - $hy) -gt 2) { return $false }
    return $true
  }
  $d = { param($s) "zoomed=$($s.zoomed) iconic=$($s.iconic) rect=$($s.rect)" }
  if (& $same $A $B) { return @{ code = 1; why = ("the first press of the middle dot did not move the window: it was {0} and stayed {1}" -f (& $d $A), (& $d $B)) } }
  if (& $same $B $C) { return @{ code = 1; why = ("the first press moved the window but the second did not move it back: it was {0}, became {1}, and stayed {2}" -f (& $d $A), (& $d $B), (& $d $C)) } }
  if (-not (& $same $A $C)) { return @{ code = 1; why = ("the middle dot went out of full screen and came back a different window: before {0}, after {1}" -f (& $d $A), (& $d $C)) } }
  return @{ code = 0; why = ("the middle dot left full screen ({0} -> {1}) and came back to it ({2})" -f (& $d $A), (& $d $B), (& $d $C)) }
}

if ($SelfTest) {
  $cases = @()
  function New-Case($name, $want, $a, $b, $c) { [pscustomobject]@{ name = $name; want = $want; a = $a; b = $b; c = $c } }
  $zoomed = @{ zoomed = $true; iconic = $false; rect = '1600x900' }
  $windowed = @{ zoomed = $false; iconic = $false; rect = '1200x800' }
  $windowed2 = @{ zoomed = $false; iconic = $false; rect = '1201x801' }
  $other = @{ zoomed = $false; iconic = $false; rect = '1000x700' }
  $cases += New-Case 'the middle dot toggles out and back' 0 $zoomed $windowed $zoomed
  # A DRIFT CASE IS A WINDOW THAT CAME BACK, ONE PIXEL OFF - not a window that never came back. The first version
  # of this case put windowed2 (not zoomed) in the third slot, so it described the second press failing and expected
  # a pass; the probe's own self-test caught it on the room's desktop cut, run 52024614782, in its own words:
  # "wanted 0, got 1 ... became zoomed=False iconic=False rect=1200x800, and stayed zoomed=False iconic=False
  # rect=1201x801". The instrument was right and its author was wrong.
  $backDrift = @{ zoomed = $true; iconic = $false; rect = '1601x901' }
  $cases += New-Case 'a one-pixel drift on the way back is still the same window' 0 $zoomed $windowed $backDrift
  $cases += New-Case 'the first press did nothing' 1 $zoomed $zoomed $zoomed
  $cases += New-Case 'the press moved it and it never came back' 1 $zoomed $windowed $windowed
  $cases += New-Case 'it came back a different size' 1 $zoomed $windowed $other
  $cases += New-Case 'a state that could not be read' 3 $zoomed $null $zoomed
  $ran = 0; $bad = 0
  foreach ($k in $cases) {
    $ran++
    $got = Get-ControlsVerdict -A $k.a -B $k.b -C $k.c
    if ($got.code -ne $k.want) { $bad++; Say ("FAIL self-test: {0} -> wanted {1}, got {2} ({3})" -f $k.name, $k.want, $got.code, $got.why) }
    else { Say ("ok   self-test: {0} -> {1}" -f $k.name, $got.code) }
  }
  Say ("CASES RUN: {0}" -f $ran)
  if ($bad -gt 0) { Say ("FAIL: window-controls self-test: {0} of {1} cases did not behave" -f $bad, $ran); exit 1 }
  Say 'PASS: window-controls self-test'
  exit 0
}

# An installer is installed here rather than taken on trust: the dots live in the packaged shell, so the only
# window worth pressing is the one this build's own setup puts on the machine.
if ($Installer) {
  if (-not (Test-Path -LiteralPath $Installer)) { Say "COULD-NOT-RUN: no installer at '$Installer', so nothing was installed and nothing was pressed"; exit 3 }
  Say ("installing {0} silently" -f (Split-Path -Leaf $Installer))
  $ip = Start-Process -FilePath $Installer -ArgumentList '/S' -Wait -PassThru
  Say ("installer exit code: {0}" -f $ip.ExitCode)
  if ($ip.ExitCode -ne 0) { Say ("FAIL: the installer exited {0}, so nothing was installed and the window controls were not measured" -f $ip.ExitCode); exit 1 }
  $Exe = @(
    "$env:LOCALAPPDATA\Programs\lucid\$ExeName",
    "$env:LOCALAPPDATA\Programs\LUCID\$ExeName",
    "$env:ProgramFiles\LUCID\$ExeName",
    "${env:ProgramFiles(x86)}\LUCID\$ExeName"
  ) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
  if (-not $Exe) {
    $found = Get-ChildItem -Path $env:LOCALAPPDATA\Programs -Filter $ExeName -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($found) { $Exe = $found.FullName }
  }
  if (-not $Exe) { Say "COULD-NOT-RUN: the installer returned 0 but no $ExeName was found where a person would launch it, so there is no window to press"; exit 3 }
  $installRoot = Split-Path -Parent $Exe
  $asarPath = Join-Path $installRoot 'resources\app.asar'
  if ($ExpectVersion -and (Test-Path -LiteralPath $asarPath)) {
    $reader = Join-Path $env:GITHUB_WORKSPACE 'tools/release/read-asar-version.mjs'
    $readOut = (& node $reader $asarPath 2>&1 | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or -not $readOut) { Say ("COULD-NOT-RUN: the packaged version could not be read from {0} (read-asar-version exited {1}: {2}), so which build these dots belong to is unknown" -f $asarPath, $LASTEXITCODE, $readOut); exit 3 }
    if ($readOut -ne $ExpectVersion) { Say ("FAIL: the installed app carries {0} and {1} was expected, so these are not the dots this build made" -f $readOut, $ExpectVersion); exit 1 }
    Say ("installed: {0} ; version {1} (read from {2})" -f $Exe, $readOut, $asarPath)
  } else {
    Say ("installed: {0}" -f $Exe)
  }
}
if (-not $Exe -or -not (Test-Path -LiteralPath $Exe)) { Say "COULD-NOT-RUN: no executable at '$Exe', so no window was launched and nothing was pressed"; exit 3 }
$pressScript = Join-Path $PSScriptRoot 'window-controls-press.mjs'
if (-not (Test-Path -LiteralPath $pressScript)) { Say "COULD-NOT-RUN: $pressScript is missing, so there is no way to press the dot"; exit 3 }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Say 'COULD-NOT-RUN: node is not on this runner, so the debugging port cannot be spoken to'; exit 3 }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

# WHICH WINDOW IS "THE WINDOW". The first run of this probe measured the app's opening screen and then its main
# window and called the difference a broken dot: run 52029792773, "before zoomed=False iconic=False rect=360x240,
# after ... rect=1000x704". MainWindowHandle was the splash at the first read and the real window a second later, so
# the probe was comparing two different windows. The largest visible top-level window of the process is the window a
# person is looking at, and it is resolved again on every read because a handle is not a promise.
function Read-State($proc) {
  try { $proc.Refresh() } catch { }
  $h = [WinProbe]::Largest([IntPtr]::Zero, $proc.Id)
  if (-not $h -or $h -eq [IntPtr]::Zero) { return $null }
  $rect = [WinProbe]::Rect($h)
  if (-not $rect) { return $null }
  return [pscustomobject]@{ handle = $h; zoomed = [WinProbe]::IsZoomed($h); iconic = [WinProbe]::IsIconic($h); rect = $rect }
}

Get-Process -Name 'lucid' -ErrorAction SilentlyContinue | ForEach-Object { try { Stop-Process -Id $_.Id -Force -ErrorAction Stop } catch { } }
Start-Sleep -Milliseconds 800

$proc = Start-Process -FilePath $Exe -ArgumentList "--remote-debugging-port=$Port" -PassThru
Say ("launched {0} pid {1} with --remote-debugging-port={2}" -f (Split-Path -Leaf $Exe), $proc.Id, $Port)

$deadline = (Get-Date).AddSeconds(90)
$portUp = $false
while ((Get-Date) -lt $deadline) {
  try { $null = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/json/version" -UseBasicParsing -TimeoutSec 3; $portUp = $true; break } catch { Start-Sleep -Milliseconds 750 }
}
if (-not $portUp) { Say ("COULD-NOT-RUN: nothing answered on the debugging port {0} within 90s, so the dots could not be pressed" -f $Port); exit 3 }
Say 'the debugging port answered'

# A window has to exist before its state means anything.
$deadline = (Get-Date).AddSeconds(90)
$state = $null
while ((Get-Date) -lt $deadline) {
  $state = Read-State $proc
  if ($state) { break }
  Start-Sleep -Milliseconds 750
}
if (-not $state) { Say 'COULD-NOT-RUN: the app never showed a main window, so there was nothing for a dot to move'; exit 3 }

# THE WINDOW HAS TO STOP MOVING BEFORE IT IS MEASURED. The app draws an opening screen and then the real window, and
# the second one is bigger; reading across that change is what produced a false red. So the same window is read twice
# 1.5 seconds apart and the presses only start when it has settled. A window that never settles is COULD-NOT-RUN, not
# a finding - it means the probe could not tell which window it was pressing.
$settleDeadline = (Get-Date).AddSeconds(60)
$prev = $state
$settled = $false
while ((Get-Date) -lt $settleDeadline) {
  Start-Sleep -Milliseconds 1500
  $now = Read-State $proc
  if ($now -and $prev -and $now.rect -eq $prev.rect -and $now.zoomed -eq $prev.zoomed) { $settled = $true; $state = $now; break }
  $prev = $now
}
if (-not $settled) { Say ("COULD-NOT-RUN: the app's window never held one size for 1.5s within 60s (last seen {0}), so which window the dots belong to is unknown" -f ($prev.rect)); exit 3 }
Say ("window before: zoomed={0} iconic={1} rect={2}" -f $state.zoomed, $state.iconic, $state.rect)
$A = $state

if ([string]::IsNullOrWhiteSpace($Selectors)) {
  Say 'COULD-NOT-RUN: this product declared no window-control selectors, so which buttons its window draws was never said and nothing here can be pressed. Pass -Selectors with the product''s own three, in the order minimise, maximise, close.'
  exit 3
}
$Sel = $Selectors -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ }
if ($Sel.Count -lt 3) {
  Say ("COULD-NOT-RUN: this product declared {0} selector(s) ({1}) and the press needs three - minimise, maximise, close - so the middle one cannot be named" -f $Sel.Count, $Selectors)
  exit 3
}
$Middle = $Sel[1]
Say ("selectors: {0} (middle: {1})" -f ($Sel -join ', '), $Middle)
$listOut = & node $pressScript --port $Port --list --selectors $Selectors 2>&1 | Out-String
Say $listOut.TrimEnd()

function Press($selector, $label) {
  $out = & node $pressScript --port $Port --selector $selector 2>&1 | Out-String
  $rc = $LASTEXITCODE
  Say ("press {0}: {1}" -f $label, (($out -split "`r?`n" | Where-Object { $_ -match 'RESULT ' } | Select-Object -Last 1)))
  return $rc
}

$rc1 = Press $Middle 'middle dot, first'
if ($rc1 -ne 0) { Say ("COULD-NOT-RUN: the middle dot could not be pressed ({0}), so the window's answer would be about nothing" -f $rc1); exit 3 }
Start-Sleep -Milliseconds $WaitMs
$B = Read-State $proc
if (-not $B) { Say 'COULD-NOT-RUN: the window could not be read after the first press'; exit 3 }
Say ("window after first press: zoomed={0} iconic={1} rect={2}" -f $B.zoomed, $B.iconic, $B.rect)

$rc2 = Press $Middle 'middle dot, second'
if ($rc2 -ne 0) { Say ("COULD-NOT-RUN: the second press could not be made ({0}); one press alone proves the dot does something but not that it comes back" -f $rc2); exit 3 }
Start-Sleep -Milliseconds $WaitMs
$C = Read-State $proc
if (-not $C) { Say 'COULD-NOT-RUN: the window could not be read after the second press'; exit 3 }
Say ("window after second press: zoomed={0} iconic={1} rect={2}" -f $C.zoomed, $C.iconic, $C.rect)

$v = Get-ControlsVerdict -A $A -B $B -C $C
if ($v.code -eq 0) { Say ("PASS: window controls - {0}" -f $v.why) } else { Say ("FAIL: window controls - {0}" -f $v.why) }
try { Stop-Process -Id $proc.Id -Force -ErrorAction Stop } catch { }
exit $v.code
