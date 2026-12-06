param(
  [Parameter(Mandatory=$true)][string]$Exe,
  [int]$Ms = 5000,
  [string]$Out = 'flash-samples.txt'
)
# Sample the real window from the moment it appears, before and after its first paint.
# A sample that matches the desktop baseline is a window that has not painted yet; the first
# sample that differs is the app's first frame. White samples are the flash we are looking for.
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class W {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
'@
$ErrorActionPreference = 'Stop'
$exe = (Resolve-Path $Exe).Path
Write-Host "EXE $exe"

function Sample([int]$x, [int]$y, [int]$w, [int]$h) {
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($x, $y, 0, 0, (New-Object System.Drawing.Size $w, $h))
  $sum = 0; $n = 0; $white = 0; $maxc = 0; $minc = 255
  for ($px = 0; $px -lt $w; $px += 2) {
    for ($py = 0; $py -lt $h; $py += 2) {
      $c = $bmp.GetPixel($px, $py)
      $sum += $c.R + $c.G + $c.B; $n++
      if ($c.R -ge 240 -and $c.G -ge 240 -and $c.B -ge 240) { $white++ }
      $mx = [Math]::Max($c.R, [Math]::Max($c.G, $c.B)); if ($mx -gt $maxc) { $maxc = $mx }
    }
  }
  
  return @{ avg = [Math]::Round($sum / (3.0 * $n), 1); white = [Math]::Round(100.0 * $white / $n, 1); max = $maxc }
}

# Baseline: what is on screen where the window will be, before the app starts.
$bx = 420; $by = 260; $bw = 24; $bh = 24
$base = Sample $bx $by $bw $bh
Write-Host ("BASELINE avg=" + $base.avg + " white=" + $base.white + "%")

Add-Type -AssemblyName System.Windows.Forms
$scr = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$cx0 = $scr.X + [int]($scr.Width / 2) - 6
$cy0 = $scr.Y + [int]($scr.Height / 2) - 6
Write-Host ("SCREEN " + $scr.Width + "x" + $scr.Height + " probe_at=" + $cx0 + "," + $cy0)

# One bitmap and one graphics object, reused, so a sample costs a few milliseconds.
$bmp = New-Object System.Drawing.Bitmap 12, 12
$g = [System.Drawing.Graphics]::FromImage($bmp)
function Grab([int]$x, [int]$y) {
  $g.CopyFromScreen($x, $y, 0, 0, (New-Object System.Drawing.Size 12, 12))
  $sum = 0; $n = 0; $white = 0
  for ($px = 0; $px -lt 12; $px += 3) {
    for ($py = 0; $py -lt 12; $py += 3) {
      $c = $bmp.GetPixel($px, $py)
      $sum += $c.R + $c.G + $c.B; $n++
      if ($c.R -ge 240 -and $c.G -ge 240 -and $c.B -ge 240) { $white++ }
    }
  }
  return @{ avg = [Math]::Round($sum / (3.0 * $n), 1); white = [Math]::Round(100.0 * $white / $n, 1) }
}

$sw = [Diagnostics.Stopwatch]::StartNew()
$p = Start-Process -FilePath $exe -PassThru
$h = [IntPtr]::Zero
$appeared = $null
$rows = @()
$firstPainted = $null
$whiteCount = 0
$lastWhite = $null
$base = Grab $cx0 $cy0
Write-Host ("BASELINE avg=" + $base.avg + " white=" + $base.white + "%")
while ($sw.Elapsed.TotalMilliseconds -lt $Ms) {
  if ($h -eq [IntPtr]::Zero) {
    $p.Refresh()
    if ($p.HasExited) { break }
    if ($p.MainWindowHandle -ne 0) { $h = $p.MainWindowHandle; $appeared = [Math]::Round($sw.Elapsed.TotalMilliseconds, 1); Write-Host "WINDOW appeared_at=${appeared}ms" }
  }
  $s = Grab $cx0 $cy0
  $t = [Math]::Round($sw.Elapsed.TotalMilliseconds, 1)
  $painted = [Math]::Abs($s.avg - $base.avg) -gt 3
  if ($painted -and $null -eq $firstPainted) { $firstPainted = $t }
  if ($painted -and $s.white -ge 90 -and $s.avg -ge 235) { $whiteCount++; $lastWhite = $t }
  $rows += "SAMPLE t=$t avg=$($s.avg) white=$($s.white)% window=$($h -ne [IntPtr]::Zero) painted=$painted"
}

$shown = 0
foreach ($line in $rows) {
  $isEarly = $line -match 't=(\d+(\.\d+)?)' -and [double]$Matches[1] -lt 500
  $shown++
  if ($isEarly -or ($shown % 25 -eq 0)) { Write-Host $line }
}
Write-Host ("FIRSTPAINT first_painted=" + $firstPainted + "ms of " + $rows.Count + " samples over " + $Ms + "ms")
Write-Host ("SUMMARY appeared_at=${appeared}ms first_painted=${firstPainted}ms samples=" + $rows.Count + " white_frames=$whiteCount last_white=${lastWhite}ms baseline_avg=" + $base.avg)
$rows | Set-Content -Path $Out
try { $p.Kill() } catch {}
$g.Dispose(); $bmp.Dispose()
if ($null -eq $firstPainted) { Write-Host 'FAIL: the window never painted anything we could see'; exit 1 }
if ($whiteCount -gt 0) { Write-Host 'FAIL: a white first frame appeared before the app UI'; exit 1 }
Write-Host 'PASS: no white first frame'
