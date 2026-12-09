# Clicks and keystrokes. Text is sent as Unicode scan codes so Arabic lands
# exactly as written, whatever keyboard layout is active.
param(
  [string]$Mode = 'click',
  [int]$X = 0,
  [int]$Y = 0,
  [string]$Button = 'left',
  [int]$Count = 1,
  [string]$Text = '',
  [string]$TextFile = '',
  [string]$Key = ''
)
if ($TextFile) { $Text = [System.IO.File]::ReadAllText($TextFile, [System.Text.Encoding]::UTF8) }
$ErrorActionPreference = 'Stop'
try {
  Add-Type @"
using System;
using System.Runtime.InteropServices;
public class LucidInput {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, int dx, int dy, uint dwData, IntPtr dwExtraInfo);
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct INPUT { [FieldOffset(0)] public uint type; [FieldOffset(4)] public KEYBDINPUT ki; }
  [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);
  public const uint INPUT_KEYBOARD = 1;
  public const uint KEYEVENTF_KEYUP = 0x0002;
  public const uint KEYEVENTF_UNICODE = 0x0004;
  public static void SendUnicode(char c) {
    INPUT[] a = new INPUT[2];
    a[0].type = INPUT_KEYBOARD; a[0].ki.wScan = (ushort)c; a[0].ki.dwFlags = KEYEVENTF_UNICODE;
    a[1].type = INPUT_KEYBOARD; a[1].ki.wScan = (ushort)c; a[1].ki.dwFlags = KEYEVENTF_UNICODE | KEYEVENTF_KEYUP;
    SendInput(2, a, Marshal.SizeOf(typeof(INPUT)));
  }
  public static void SendVk(ushort vk) {
    INPUT[] a = new INPUT[2];
    a[0].type = INPUT_KEYBOARD; a[0].ki.wVk = vk;
    a[1].type = INPUT_KEYBOARD; a[1].ki.wVk = vk; a[1].ki.dwFlags = KEYEVENTF_KEYUP;
    SendInput(2, a, Marshal.SizeOf(typeof(INPUT)));
  }
}
"@
  $LEFTDOWN = 0x0002; $LEFTUP = 0x0004; $RIGHTDOWN = 0x0008; $RIGHTUP = 0x0010

  if ($Mode -eq 'click') {
    [void][LucidInput]::SetCursorPos($X, $Y)
    Start-Sleep -Milliseconds 40
    for ($i = 0; $i -lt [math]::Max(1, $Count); $i++) {
      if ($Button -eq 'right') {
        [LucidInput]::mouse_event($RIGHTDOWN, 0, 0, 0, [IntPtr]::Zero)
        [LucidInput]::mouse_event($RIGHTUP, 0, 0, 0, [IntPtr]::Zero)
      } else {
        [LucidInput]::mouse_event($LEFTDOWN, 0, 0, 0, [IntPtr]::Zero)
        [LucidInput]::mouse_event($LEFTUP, 0, 0, 0, [IntPtr]::Zero)
      }
      Start-Sleep -Milliseconds 30
    }
    @{ ok = $true; x = $X; y = $Y; button = $Button } | ConvertTo-Json -Compress
    exit 0
  }

  if ($Mode -eq 'type') {
    $n = 0
    foreach ($ch in $Text.ToCharArray()) {
      if ($ch -eq "`n") { [LucidInput]::SendVk(0x0D) }
      elseif ($ch -eq "`t") { [LucidInput]::SendVk(0x09) }
      else { [LucidInput]::SendUnicode($ch) }
      $n++
      Start-Sleep -Milliseconds 3
    }
    @{ ok = $true; chars = $n } | ConvertTo-Json -Compress
    exit 0
  }

  if ($Mode -eq 'key') {
    $map = @{ enter = 0x0D; tab = 0x09; esc = 0x1B; escape = 0x1B; space = 0x20; backspace = 0x08; delete = 0x2E; up = 0x26; down = 0x28; left = 0x25; right = 0x27; home = 0x24; end = 0x23; pageup = 0x21; pagedown = 0x22; f1 = 0x70; f2 = 0x71; f3 = 0x72; f4 = 0x73; f5 = 0x74; f6 = 0x75 }
    $parts = $Key.ToLower().Split('+')
    $name = $parts[$parts.Count - 1].Trim()
    if (-not $map.ContainsKey($name)) { @{ ok = $false; reason = 'unknown_key'; key = $Key } | ConvertTo-Json -Compress; exit 0 }
    [LucidInput]::SendVk([uint16]$map[$name])
    @{ ok = $true; key = $Key } | ConvertTo-Json -Compress
    exit 0
  }

  @{ ok = $false; reason = 'unknown_mode' } | ConvertTo-Json -Compress
} catch {
  @{ ok = $false; reason = 'input_failed'; error = $_.Exception.Message } | ConvertTo-Json -Compress
  exit 1
}
