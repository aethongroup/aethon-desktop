# The stop chord, over whatever owns the screen.
#
# A hotkey registered to our own window never fires while a game has the focus,
# so this is a low-level keyboard hook: it sees the key before the foreground app
# does, including a fullscreen game. It lives in its own process, prints one JSON
# line per event, and never swallows the key (it always calls the next hook), so
# the game still gets its input.
#
# Modes:
#   listen  print {"event":"ready"} once installed, then {"event":"hotkey","which":"stop|summon"}
#   check   install, report whether it took, uninstall, exit
param(
  [string]$Mode = 'listen',
  [int]$StopVk = 0,
  [string]$StopMods = '',
  [int]$SummonVk = 0,
  [string]$SummonMods = ''
)
$ErrorActionPreference = 'Stop'
try {
  Add-Type @"
using System;
using System.Runtime.InteropServices;
public class LucidHook {
  public delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll", SetLastError = true)] public static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);
  [DllImport("user32.dll", SetLastError = true)] public static extern bool UnhookWindowsHookEx(IntPtr hhk);
  [DllImport("user32.dll")] public static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr GetModuleHandle(string name);
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
  [StructLayout(LayoutKind.Sequential)] public struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam; public IntPtr lParam; public uint time; public int x; public int y; public uint lPrivate; }
  [DllImport("user32.dll")] public static extern bool PeekMessage(out MSG msg, IntPtr hWnd, uint min, uint max, uint remove);
  [DllImport("user32.dll")] public static extern bool TranslateMessage(ref MSG msg);
  [DllImport("user32.dll")] public static extern IntPtr DispatchMessage(ref MSG msg);

  public const int WH_KEYBOARD_LL = 13;
  public const int WM_KEYDOWN = 0x0100;
  public const int WM_SYSKEYDOWN = 0x0104;
  public const uint PM_REMOVE = 0x0001;

  public static IntPtr hook = IntPtr.Zero;
  public static int stopVk = 0;
  public static int summonVk = 0;
  public static bool needCtrl = false;
  public static bool needAlt = false;
  public static bool needShift = false;
  public static bool needWin = false;
  public static LowLevelKeyboardProc proc = Callback;
  public static Action<string> OnHit;

  static bool Down(int vk) { return (GetAsyncKeyState(vk) & 0x8000) != 0; }

  static bool ModsOk() {
    bool ctrl = Down(0x11) || Down(0xA2) || Down(0xA3);
    bool alt = Down(0x12) || Down(0xA4) || Down(0xA5);
    bool shift = Down(0x10) || Down(0xA0) || Down(0xA1);
    bool win = Down(0x5B) || Down(0x5C);
    return ctrl == needCtrl && alt == needAlt && shift == needShift && win == needWin;
  }

  static IntPtr Callback(int nCode, IntPtr wParam, IntPtr lParam) {
    try {
      if (nCode >= 0 && (wParam == (IntPtr)WM_KEYDOWN || wParam == (IntPtr)WM_SYSKEYDOWN)) {
        int vk = Marshal.ReadInt32(lParam);
        if (stopVk != 0 && vk == stopVk && ModsOk()) { if (OnHit != null) OnHit("stop"); }
        else if (summonVk != 0 && vk == summonVk && ModsOk()) { if (OnHit != null) OnHit("summon"); }
      }
    } catch { }
    return CallNextHookEx(hook, nCode, wParam, lParam);
  }

  public static bool Install() {
    hook = SetWindowsHookEx(WH_KEYBOARD_LL, proc, GetModuleHandle(null), 0);
    return hook != IntPtr.Zero;
  }
  public static int LastError() { return Marshal.GetLastWin32Error(); }
  public static void Remove() { if (hook != IntPtr.Zero) { UnhookWindowsHookEx(hook); hook = IntPtr.Zero; } }
  public static void Pump() {
    MSG msg;
    while (PeekMessage(out msg, IntPtr.Zero, 0, 0, PM_REMOVE)) {
      TranslateMessage(ref msg);
      DispatchMessage(ref msg);
    }
  }
}
"@
  $stop = @($StopMods.Split(',') | Where-Object { $_ -ne '' })
  [LucidHook]::needCtrl = ($stop -contains 'ctrl')
  [LucidHook]::needAlt = ($stop -contains 'alt')
  [LucidHook]::needShift = ($stop -contains 'shift')
  [LucidHook]::needWin = ($stop -contains 'win')
  [LucidHook]::stopVk = $StopVk
  [LucidHook]::summonVk = $SummonVk
  $queue = New-Object System.Collections.Queue
  [LucidHook]::OnHit = [Action[string]]{ param($which) $queue.Enqueue($which) }

  if (-not [LucidHook]::Install()) {
    @{ event = 'error'; ok = $false; reason = 'hook_install_failed'; error = [LucidHook]::LastError() } | ConvertTo-Json -Compress
    exit 0
  }

  if ($Mode -eq 'check') {
    @{ event = 'check'; ok = $true; stop_vk = $StopVk; stop_mods = $StopMods; summon_vk = $SummonVk } | ConvertTo-Json -Compress
    [LucidHook]::Remove()
    exit 0
  }

  @{ event = 'ready'; ok = $true; stop_vk = $StopVk; stop_mods = $StopMods; summon_vk = $SummonVk } | ConvertTo-Json -Compress
  [Console]::Out.Flush()
  while ($true) {
    [LucidHook]::Pump()
    while ($queue.Count -gt 0) {
      $which = [string]$queue.Dequeue()
      @{ event = 'hotkey'; which = $which } | ConvertTo-Json -Compress
      [Console]::Out.Flush()
    }
    Start-Sleep -Milliseconds 20
  }
} catch {
  @{ event = 'error'; ok = $false; reason = 'hook_failed'; error = $_.Exception.Message } | ConvertTo-Json -Compress
  exit 0
}
