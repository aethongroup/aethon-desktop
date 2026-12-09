# Screenshot the whole virtual desktop to a PNG. Prints one JSON object.
param([Parameter(Mandatory=$true)][string]$Out)
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  Add-Type @"
using System;
using System.Runtime.InteropServices;
public class LucidDpi {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
"@
  [void][LucidDpi]::SetProcessDPIAware()
  $bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $bmp = New-Object System.Drawing.Bitmap($bounds.Width, $bounds.Height)
  $gfx = [System.Drawing.Graphics]::FromImage($bmp)
  $gfx.CopyFromScreen($bounds.Left, $bounds.Top, 0, 0, $bmp.Size)
  $scale = [math]::Round(($gfx.DpiX / 96.0), 2)
  $dir = Split-Path -Parent $Out
  if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  $bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
  $w = $bmp.Width; $h = $bmp.Height
  $gfx.Dispose(); $bmp.Dispose()
  @{ ok = $true; path = $Out; width = $w; height = $h; dpi = $scale; left = $bounds.Left; top = $bounds.Top } | ConvertTo-Json -Compress
} catch {
  @{ ok = $false; reason = 'capture_failed'; error = $_.Exception.Message } | ConvertTo-Json -Compress
  exit 1
}
