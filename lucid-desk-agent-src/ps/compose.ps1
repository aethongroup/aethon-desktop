# Compose-only sending. Opens the user's own app with the exact approved words
# ready and stops there.
#
# This script never sends. It does not call SendInput, it does not press Enter,
# and it does not close or confirm anything. It reports what is actually on
# screen afterwards so the agent can tell the user what to do next.
param(
  [string]$Mode = 'open',
  [string]$RequestFile = ''
)
$ErrorActionPreference = 'Stop'
try {
  Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class LucidCompose {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
}
"@
  function Get-ForegroundInfo {
    $h = [LucidCompose]::GetForegroundWindow()
    $sb = New-Object System.Text.StringBuilder 512
    [void][LucidCompose]::GetWindowText($h, $sb, 512)
    $owner = 0
    $tid = [LucidCompose]::GetWindowThreadProcessId($h, [ref]$owner)
    $pname = ''
    try { $pname = (Get-Process -Id $owner -ErrorAction Stop).ProcessName } catch { }
    return @{ handle = [int64]$h; title = $sb.ToString(); pid = $owner; process = $pname }
  }

  if ($Mode -eq 'probe') {
    $wa = $false
    $mail = $false
    $progid = ''
    try { $wa = [bool](Test-Path 'HKCU:\Software\Classes\whatsapp') } catch { }
    if (-not $wa) { try { $wa = [bool](Test-Path 'Registry::HKEY_CLASSES_ROOT\whatsapp') } catch { } }
    try {
      $k = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\mailto\UserChoice' -ErrorAction Stop
      $progid = [string]$k.ProgId
      $mail = $progid.Length -gt 0
    } catch { }
    @{ ok = $true; whatsapp = $wa; mail = $mail; mail_progid = $progid } | ConvertTo-Json -Compress
    exit 0
  }

  if ($Mode -eq 'open') {
    if (-not $RequestFile -or -not (Test-Path $RequestFile)) {
      @{ ok = $false; reason = 'no_request' } | ConvertTo-Json -Compress
      exit 0
    }
    $req = Get-Content -Path $RequestFile -Raw -Encoding UTF8 | ConvertFrom-Json
    $text = [string]$req.text
    $uri = [string]$req.uri
    $waitMs = 900
    if ($req.wait_ms) { $waitMs = [int]$req.wait_ms }
    # The words go on the clipboard first, so nothing is lost if the app opens
    # to the wrong place or the deep link is refused.
    $clip = $false
    try { Set-Clipboard -Value $text; $clip = $true } catch { }
    $opened = $false
    $reason = ''
    if ($uri) {
      try { Start-Process -FilePath $uri | Out-Null; $opened = $true }
      catch { $reason = 'no_handler'; $opened = $false }
      if ($opened) { Start-Sleep -Milliseconds $waitMs }
    }
    $fg = Get-ForegroundInfo
    $okNow = $clip -and ($opened -or (-not $uri))
    if (-not $clip -and -not $reason) { $reason = 'clipboard_failed' }
    @{
      ok = $okNow
      mode = [string]$req.mode
      clipboard = $clip
      opened = $opened
      uri_used = $uri
      foreground = $fg
      reason = $reason
      note = 'compose never sends'
    } | ConvertTo-Json -Compress -Depth 5
    exit 0
  }

  @{ ok = $false; reason = 'unknown_mode' } | ConvertTo-Json -Compress
} catch {
  @{ ok = $false; reason = 'compose_failed'; error = $_.Exception.Message } | ConvertTo-Json -Compress
}
