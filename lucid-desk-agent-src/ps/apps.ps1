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
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder text, int count);
  public static string Class(IntPtr h) { StringBuilder sb = new StringBuilder(256); GetClassName(h, sb, 256); return sb.ToString(); }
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
    # The window that came to the front is not always the browser. On a hosted runner it was
    # the agent's own window, titled with its path; a reader took the tree from that and
    # reported page_text_not_in_the_tree about a page nobody had looked at. So the browser's
    # window is found by the process that owns it, the front window is named separately, and
    # in_front says whether they are the same window.
    $browserNames = @('chrome', 'msedge', 'firefox', 'brave', 'opera', 'vivaldi', 'iexplore')
    $waited = 0
    $browser = $null
    $fg = $null
    for ($i = 0; $i -lt 80; $i++) {
      Start-Sleep -Milliseconds 150
      $waited += 150
      if (-not $browser) {
        $procs = Get-Process -ErrorAction SilentlyContinue | Where-Object {
          $_.MainWindowHandle -ne 0 -and ($browserNames -contains ([string]$_.ProcessName).ToLower())
        }
        foreach ($p in $procs) {
          $browser = @{
            handle = [int64]$p.MainWindowHandle
            pid = [int]$p.Id
            process = [string]$p.ProcessName
            title = [LucidWin]::Title($p.MainWindowHandle)
            class = [LucidWin]::Class($p.MainWindowHandle)
          }
          break
        }
      }
      $h = [LucidWin]::GetForegroundWindow()
      $fpid = 0
      [void][LucidWin]::GetWindowThreadProcessId($h, [ref]$fpid)
      $fname = ''
      try { $fname = (Get-Process -Id $fpid -ErrorAction Stop).ProcessName } catch { }
      $fg = @{ handle = [int64]$h; pid = [int]$fpid; process = $fname; title = [LucidWin]::Title($h); class = [LucidWin]::Class($h) }
      if ($browser -and ($fg.handle -eq $browser.handle)) { break }
      # Ask for the front rather than waiting for it: a runner opens a browser behind whatever
      # is already focused. Bounded - asked for a few times, then the answer is recorded as it is.
      if ($browser -and (($i % 10) -eq 9)) { [void][LucidWin]::SetForegroundWindow([IntPtr]$browser.handle) }
    }
    $inFront = [bool]($browser -and $fg -and ($fg.handle -eq $browser.handle))
    $top = $fg
    if ($browser) { $top = $browser }
    @{
      ok = [bool]$browser
      url = $Path
      handle = [int64]$top.handle
      title = [string]$top.title
      process = [string]$top.process
      class = [string]$top.class
      browser = $browser
      foreground = $fg
      in_front = $inFront
      waited_ms = $waited
    } | ConvertTo-Json -Compress -Depth 5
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
