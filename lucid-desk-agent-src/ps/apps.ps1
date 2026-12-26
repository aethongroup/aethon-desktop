# Open apps and files the way a person does, and report which window is which.
#
# The browser row has now failed three times on the same question, and twice it
# answered about a window nobody had looked at: the runner's own agent window,
# and then a real browser window that was Chromium's hidden message window. So
# this script no longer decides what "the browser window" means on its own. It
# lists the windows with the facts needed to decide - handle, class, title,
# process, visibility - and ps/window-pick.ps1 makes the choice, in one place,
# with a self-test.
param(
  [string]$Mode = 'launch',
  [string]$Name = '',
  [string]$Path = '',
  [long]$Handle = 0,
  [int]$WaitMs = 12000,
  [string]$Profile = ''
)
$ErrorActionPreference = 'Stop'
$browserNames = @('chrome', 'msedge', 'firefox', 'brave', 'opera', 'vivaldi', 'iexplore')
try {
  Add-Type @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public class LucidWin {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr parent, EnumProc cb, IntPtr lParam);
  public static string Title(IntPtr h) { StringBuilder sb = new StringBuilder(512); GetWindowText(h, sb, 512); return sb.ToString(); }
  public static string Class(IntPtr h) { StringBuilder sb = new StringBuilder(256); GetClassName(h, sb, 256); return sb.ToString(); }
  public static int PidOf(IntPtr h) { uint p = 0; GetWindowThreadProcessId(h, out p); return (int)p; }
  public static bool Visible(IntPtr h) { return IsWindowVisible(h); }
  // handle|pid|class|title|visible, one line per window. Marshalled as strings
  // so PowerShell does not have to hold a delegate or a struct.
  public static string[] Rows(IntPtr parent) {
    List<string> rows = new List<string>();
    EnumProc cb = delegate(IntPtr h, IntPtr l) {
      string cls = Class(h);
      string t = Title(h);
      rows.Add(h.ToInt64().ToString() + "|" + PidOf(h).ToString() + "|" + cls + "|" + t.Replace("|", "/") + "|" + (Visible(h) ? "1" : "0"));
      return true;
    };
    if (parent == IntPtr.Zero) EnumWindows(cb, IntPtr.Zero); else EnumChildWindows(parent, cb, IntPtr.Zero);
    return rows.ToArray();
  }
  public static void Focus(IntPtr h) { if (IsIconic(h)) ShowWindow(h, 9); SetForegroundWindow(h); }
}
"@
  function Get-WindowRows($parent) {
    $out = New-Object System.Collections.ArrayList
    foreach ($line in [LucidWin]::Rows([IntPtr]$parent)) {
      $parts = $line.Split('|')
      if ($parts.Count -lt 5) { continue }
      $procId = [int]$parts[1]
      $pname = ''
      try { $pname = (Get-Process -Id $procId -ErrorAction Stop).ProcessName } catch { }
      [void]$out.Add([ordered]@{
        handle = [int64]$parts[0]
        pid = $procId
        process = [string]$pname
        class = [string]$parts[2]
        title = [string]$parts[3]
        visible = ($parts[4] -eq '1')
      })
    }
    return @($out)
  }

  if ($Mode -eq 'foreground') {
    $h = [LucidWin]::GetForegroundWindow()
    $procId = [LucidWin]::PidOf($h)
    $pname = ''
    try { $pname = (Get-Process -Id $procId -ErrorAction Stop).ProcessName } catch { }
    @{ ok = $true; title = [LucidWin]::Title($h); class = [LucidWin]::Class($h); process = $pname; pid = $procId; handle = [int64]$h } | ConvertTo-Json -Compress
    exit 0
  }

  if ($Mode -eq 'window') {
    if ($Handle -eq 0) { @{ ok = $false; reason = 'no_handle' } | ConvertTo-Json -Compress; exit 0 }
    $h = [IntPtr]$Handle
    $procId = [LucidWin]::PidOf($h)
    $pname = ''
    try { $pname = (Get-Process -Id $procId -ErrorAction Stop).ProcessName } catch { }
    @{ ok = $true; handle = [int64]$h; class = [LucidWin]::Class($h); title = [LucidWin]::Title($h); process = $pname; pid = $procId; visible = [LucidWin]::Visible($h) } | ConvertTo-Json -Compress
    exit 0
  }

  if ($Mode -eq 'browser-windows') {
    # Every top-level window owned by a browser process, with its class. The
    # caller decides which one is the page; this only reports.
    $all = Get-WindowRows 0
    $browsers = @($all | Where-Object { $browserNames -contains ([string]$_.process).ToLower() })
    @{ ok = $true; count = $browsers.Count; windows = $browsers; scanned = $all.Count } | ConvertTo-Json -Compress -Depth 5
    exit 0
  }

  if ($Mode -eq 'children') {
    if ($Handle -eq 0) { @{ ok = $false; reason = 'no_handle' } | ConvertTo-Json -Compress; exit 0 }
    $kids = Get-WindowRows $Handle
    @{ ok = $true; handle = $Handle; count = $kids.Count; windows = $kids } | ConvertTo-Json -Compress -Depth 5
    exit 0
  }

  if ($Mode -eq 'focus') {
    if ($Handle -eq 0) { @{ ok = $false; reason = 'no_handle' } | ConvertTo-Json -Compress; exit 0 }
    [LucidWin]::Focus([IntPtr]$Handle)
    $waited = 0
    $fg = [LucidWin]::GetForegroundWindow()
    while ($waited -lt 2000 -and [int64]$fg -ne $Handle) {
      Start-Sleep -Milliseconds 100
      $waited += 100
      $fg = [LucidWin]::GetForegroundWindow()
    }
    $procId = [LucidWin]::PidOf($fg)
    $pname = ''
    try { $pname = (Get-Process -Id $procId -ErrorAction Stop).ProcessName } catch { }
    @{
      ok = $true
      in_front = ([int64]$fg -eq $Handle)
      waited_ms = $waited
      handle = $Handle
      foreground = @{ handle = [int64]$fg; title = [LucidWin]::Title($fg); class = [LucidWin]::Class($fg); process = $pname; pid = $procId }
    } | ConvertTo-Json -Compress -Depth 5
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

    # Launch the browser directly so the renderer can be asked for its
    # accessibility tree. Chromium builds that tree lazily; without a client
    # asking, or without this flag, the page is a window with no children and a
    # reader gets an empty tree from a page that is on screen.
    $exe = ''
    foreach ($cand in @(
      (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
      (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'),
      (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
      (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe')
    )) {
      if ($cand -and (Test-Path -LiteralPath $cand)) { $exe = $cand; break }
    }
    $via = 'shell'
    $flag = $false
    try {
      if ($exe) {
        # A profile of its own, so a first-run flow cannot stand in front of the
        # page: the flags suppress it and the directory keeps it suppressed on
        # the next run. Hygiene, not the check - the check is the known string.
        # --no-first-run plus Edge's own first-run feature turned off: the setup
        # experience that stood in front of the page at 48432128430 is a flow,
        # and a flow has a flag.
        $args = @('--force-renderer-accessibility', '--no-first-run', '--no-default-browser-check', '--disable-features=msEdgeFirstRunExperience')
        if ($Profile) {
          New-Item -ItemType Directory -Path $Profile -Force | Out-Null
          $args += ('--user-data-dir=' + $Profile)
        }
        $args += $Path
        Start-Process -FilePath $exe -ArgumentList $args | Out-Null
        $via = 'exe'
        $flag = $true
      } else {
        Start-Process $Path | Out-Null
      }
    } catch {
      @{ ok = $false; reason = 'no_browser'; error = $_.Exception.Message; exe = $exe } | ConvertTo-Json -Compress
      exit 0
    }
    $launched = ''
    if ($exe) { $launched = [System.IO.Path]::GetFileNameWithoutExtension($exe) }

    # Bounded: wait for a browser window to exist, then report every candidate
    # and what the foreground is, so the caller can name the window it read.
    $waited = 0
    $windows = @()
    while ($waited -lt $WaitMs) {
      Start-Sleep -Milliseconds 250
      $waited += 250
      $all = Get-WindowRows 0
      $windows = @($all | Where-Object { $browserNames -contains ([string]$_.process).ToLower() })
      if ($windows.Count -gt 0 -and $waited -ge 1000) { break }
    }
    $fg = [LucidWin]::GetForegroundWindow()
    $fgPid = [LucidWin]::PidOf($fg)
    $fgName = ''
    try { $fgName = (Get-Process -Id $fgPid -ErrorAction Stop).ProcessName } catch { }
    $foreground = @{ handle = [int64]$fg; title = [LucidWin]::Title($fg); class = [LucidWin]::Class($fg); process = $fgName; pid = $fgPid }

    # The frame, chosen by class, so the old fields point at a window that can
    # hold a page rather than at whatever the process reported first.
    $frame = $null
    foreach ($w in $windows) {
      if ($w.class -eq 'Chrome_WidgetWin_1' -or $w.class -eq 'MozillaWindowClass' -or $w.class -eq 'IEFrame') {
        if ($launched -and ([string]$w.process).ToLower() -eq $launched.ToLower()) { $frame = $w; break }
        if (-not $frame) { $frame = $w }
      }
    }
    $top = $frame
    if (-not $top) { $top = $foreground }
    @{
      ok = ($windows.Count -gt 0)
      url = $Path
      via = $via
      exe = $exe
      accessibility_flag = $flag
      profile = $Profile
      handle = [int64]$top.handle
      title = [string]$top.title
      class = [string]$top.class
      process = [string]$top.process
      pid = [int]$top.pid
      in_front = ([int64]$fg -eq [int64]$top.handle)
      frame = $frame
      windows = $windows
      foreground = $foreground
      waited_ms = $waited
    } | ConvertTo-Json -Compress -Depth 6
    exit 0
  }

  # A LAUNCH IS A PROCESS, NOT A REQUEST. The Start-menu and protocol routes answered ok with no pid, so the agent
  # marked the step done while holding no evidence that anything ran - run 52018369601, in its own words: "the
  # open_app step reported done but the app made no claim about what it opened (no pid in the trace)". A program
  # that says "done" and cannot say what it opened has not opened it. So every route here waits for the process it
  # started and answers with that process, or answers no.
  function Start-And-Prove([string]$pattern, [scriptblock]$start) {
    $before = @{}
    foreach ($pr in @(Get-Process -ErrorAction SilentlyContinue)) { $before[$pr.Id] = $true }
    & $start
    $deadline = (Get-Date).AddMilliseconds(8000)
    while ((Get-Date) -lt $deadline) {
      $new = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { -not $before.ContainsKey($_.Id) })
      $hit = $new | Where-Object { $_.ProcessName -and ($pattern -eq '' -or $_.ProcessName -like "*$pattern*") } | Select-Object -First 1
      if (-not $hit) { $hit = $new | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1 }
      if ($hit) { return @{ ok = $true; pid = $hit.Id; title = $hit.MainWindowTitle } }
      Start-Sleep -Milliseconds 250
    }
    return @{ ok = $false; reason = 'no_process' }
  }
  if ($Mode -eq 'launch') {
    $app = $Name
    if ($app -match '^ms-settings:') {
      $r = Start-And-Prove 'SystemSettings' { Start-Process $app | Out-Null }
      $r.via = 'protocol'; $r.target = $app
      $r | ConvertTo-Json -Compress
      exit 0
    }
    $startApps = @()
    try { $startApps = Get-StartApps } catch { }
    $hit = $startApps | Where-Object { $_.Name -eq $app } | Select-Object -First 1
    if (-not $hit) { $hit = $startApps | Where-Object { $_.Name -like "*$app*" } | Select-Object -First 1 }
    if ($hit) {
      # The Start-menu route is the one that produced "done" with nothing behind it for Chrome, because Chrome is
      # in Get-StartApps and this branch used to answer ok without ever looking at a process.
      $r = Start-And-Prove '' { Start-Process ("shell:AppsFolder\" + $hit.AppID) | Out-Null }
      $r.via = 'startmenu'; $r.target = $hit.Name
      $r | ConvertTo-Json -Compress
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
