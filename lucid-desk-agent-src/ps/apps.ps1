# Open apps and files the way a person does, and report what is in front.
param([string]$Mode = 'launch', [string]$Name = '', [string]$Path = '')
$ErrorActionPreference = 'Stop'
try {
  Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class LucidWin {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  public static string Title(IntPtr h) { StringBuilder sb = new StringBuilder(512); GetWindowText(h, sb, 512); return sb.ToString(); }
}
"@
  if ($Mode -eq 'foreground') {
    $h = [LucidWin]::GetForegroundWindow()
    $procId = 0
    [void][LucidWin]::GetWindowThreadProcessId($h, [ref]$procId)
    @{ ok = $true; title = [LucidWin]::Title($h); pid = $procId; handle = [int64]$h } | ConvertTo-Json -Compress
    exit 0
  }
  if ($Mode -eq 'open') {
    if (-not (Test-Path $Path)) { @{ ok = $false; reason = 'path_not_found'; path = $Path } | ConvertTo-Json -Compress; exit 0 }
    $p = Start-Process -FilePath $Path -PassThru
    @{ ok = $true; pid = $p.Id } | ConvertTo-Json -Compress
    exit 0
  }
  if ($Mode -eq 'url') {
    if (-not $Path) { @{ ok = $false; reason = 'no_url' } | ConvertTo-Json -Compress; exit 0 }
    if ($Path -notmatch '^(https?|file)://') { @{ ok = $false; reason = 'bad_scheme'; url = $Path } | ConvertTo-Json -Compress; exit 0 }
    try { Start-Process $Path | Out-Null } catch { @{ ok = $false; reason = 'no_browser'; error = $_.Exception.Message } | ConvertTo-Json -Compress; exit 0 }
    # Report the window that actually came to the front, not the one we hoped for.
    $h = [IntPtr]::Zero
    $title = ''
    for ($i = 0; $i -lt 40; $i++) {
      Start-Sleep -Milliseconds 150
      $h = [LucidWin]::GetForegroundWindow()
      $title = [LucidWin]::Title($h)
      if ($title) { break }
    }
    $procId = 0
    [void][LucidWin]::GetWindowThreadProcessId($h, [ref]$procId)
    $pname = ''
    try { $pname = (Get-Process -Id $procId -ErrorAction Stop).ProcessName } catch { }
    @{ ok = ($h -ne [IntPtr]::Zero); url = $Path; handle = [int64]$h; title = $title; process = $pname } | ConvertTo-Json -Compress
    exit 0
  }
  if ($Mode -eq 'launch') {
    $app = $Name
    if ($app -match '^ms-settings:') {
      Start-Process $app | Out-Null
      @{ ok = $true; via = 'protocol'; target = $app } | ConvertTo-Json -Compress
      exit 0
    }
    $startApps = @()
    try { $startApps = Get-StartApps } catch { }
    $hit = $startApps | Where-Object { $_.Name -eq $app } | Select-Object -First 1
    if (-not $hit) { $hit = $startApps | Where-Object { $_.Name -like "*$app*" } | Select-Object -First 1 }
    if ($hit) {
      Start-Process ("shell:AppsFolder\" + $hit.AppID) | Out-Null
      @{ ok = $true; via = 'startmenu'; target = $hit.Name } | ConvertTo-Json -Compress
      exit 0
    }
    try {
      $p = Start-Process -FilePath $app -PassThru
      @{ ok = $true; via = 'process'; pid = $p.Id } | ConvertTo-Json -Compress
      exit 0
    } catch {
      @{ ok = $false; reason = 'not_found'; app = $app } | ConvertTo-Json -Compress
      exit 0
    }
  }
  @{ ok = $false; reason = 'unknown_mode' } | ConvertTo-Json -Compress
} catch {
  @{ ok = $false; reason = 'apps_failed'; error = $_.Exception.Message } | ConvertTo-Json -Compress
  exit 1
}
