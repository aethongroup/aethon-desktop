# Clicks and keystrokes. Text is sent as Unicode scan codes so Arabic lands
# exactly as written, whatever keyboard layout is active.
#
# Two things here are load-bearing, and both were wrong once:
#   1. SendInput reports the events it accepted, not the characters that landed.
#      A session-2 desktop can accept every key and deliver none, so the caller
#      must judge by reading the text back out of the app. This script reports
#      what SendInput returned and never claims more.
#   2. Keys only arrive if the target window really holds the input focus. So
#      -TargetHwnd makes this script establish focus and prove it before a
#      single key is sent, and refuse to type if it cannot.
param(
  [string]$Mode = 'click',
  [int]$X = 0,
  [int]$Y = 0,
  [string]$Button = 'left',
  [int]$Count = 1,
  [string]$Text = '',
  [string]$TextFile = '',
  [string]$Key = '',
  [long]$TargetHwnd = 0,
  [string]$FocusClass = 'Edit'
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
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct HARDWAREINPUT { public uint uMsg; public ushort wParamL; public ushort wParamH; }
  // The union is the point: SendInput checks cbSize against sizeof(INPUT), and
  // INPUT is sized by its largest member (MOUSEINPUT). Declaring only KEYBDINPUT
  // gives 28 bytes on x64 instead of 40, and SendInput then returns 0 with
  // ERROR_INVALID_PARAMETER without throwing anything.
  [StructLayout(LayoutKind.Explicit)] public struct INPUTUNION {
    [FieldOffset(0)] public MOUSEINPUT mi;
    [FieldOffset(0)] public KEYBDINPUT ki;
    [FieldOffset(0)] public HARDWAREINPUT hi;
  }
  [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public INPUTUNION u; }
  [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);
  public const uint INPUT_KEYBOARD = 1;
  public const uint KEYEVENTF_KEYUP = 0x0002;
  public const uint KEYEVENTF_UNICODE = 0x0004;
  public static uint lastError = 0;
  public static int InputSize() { return Marshal.SizeOf(typeof(INPUT)); }
  public static int InputSizeExpected() { return IntPtr.Size == 8 ? 40 : 28; }
  // SendInput only works from a process attached to the input desktop. A session
  // can host a window that draws and holds the foreground while the process sits
  // on another desktop, and then every event is refused.
  [DllImport("user32.dll", SetLastError = true)] public static extern IntPtr OpenInputDesktop(uint dwFlags, bool fInherit, uint dwDesiredAccess);
  [DllImport("user32.dll", SetLastError = true)] public static extern bool CloseDesktop(IntPtr h);
  public static int inputDesktopError = 0;
  public static bool InputDesktopOk() {
    IntPtr h = OpenInputDesktop(0, false, 0x0001);
    if (h == IntPtr.Zero) { inputDesktopError = Marshal.GetLastWin32Error(); return false; }
    CloseDesktop(h);
    inputDesktopError = 0;
    return true;
  }
  public static uint SendUnicode(char c) {
    INPUT[] a = new INPUT[2];
    a[0].type = INPUT_KEYBOARD; a[0].u.ki.wScan = (ushort)c; a[0].u.ki.dwFlags = KEYEVENTF_UNICODE;
    a[1].type = INPUT_KEYBOARD; a[1].u.ki.wScan = (ushort)c; a[1].u.ki.dwFlags = KEYEVENTF_UNICODE | KEYEVENTF_KEYUP;
    uint r = SendInput(2, a, Marshal.SizeOf(typeof(INPUT)));
    lastError = (r == 0) ? (uint)Marshal.GetLastWin32Error() : 0;
    return r;
  }
  public static uint SendVk(ushort vk) {
    INPUT[] a = new INPUT[2];
    a[0].type = INPUT_KEYBOARD; a[0].u.ki.wVk = vk;
    a[1].type = INPUT_KEYBOARD; a[1].u.ki.wVk = vk; a[1].u.ki.dwFlags = KEYEVENTF_KEYUP;
    uint r = SendInput(2, a, Marshal.SizeOf(typeof(INPUT)));
    lastError = (r == 0) ? (uint)Marshal.GetLastWin32Error() : 0;
    return r;
  }
  public static uint SendVkDown(ushort vk) {
    INPUT[] a = new INPUT[1];
    a[0].type = INPUT_KEYBOARD; a[0].u.ki.wVk = vk;
    uint r = SendInput(1, a, Marshal.SizeOf(typeof(INPUT)));
    lastError = (r == 0) ? (uint)Marshal.GetLastWin32Error() : 0;
    return r;
  }
  public static uint SendVkUp(ushort vk) {
    INPUT[] a = new INPUT[1];
    a[0].type = INPUT_KEYBOARD; a[0].u.ki.wVk = vk; a[0].u.ki.dwFlags = KEYEVENTF_KEYUP;
    uint r = SendInput(1, a, Marshal.SizeOf(typeof(INPUT)));
    lastError = (r == 0) ? (uint)Marshal.GetLastWin32Error() : 0;
    return r;
  }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetFocus();
  [DllImport("user32.dll")] public static extern IntPtr SetFocus(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
}
"@
  $LEFTDOWN = 0x0002; $LEFTUP = 0x0004; $RIGHTDOWN = 0x0008; $RIGHTUP = 0x0010

  # Establish keyboard focus on the window we are about to type into, and prove
  # it. Returns what actually happened, so a person can tell "focus was never
  # there" from "the app ignored the keys".
  function Ensure-Focus([long]$target, [string]$childClass) {
    $r = [ordered]@{
      ok = $false
      target = $target
      foreground_before = 0
      foreground_after = 0
      focus_after = 0
      child_focused = $false
      method = 'none'
      reason = ''
    }
    if ($target -eq 0) { $target = [int64][LucidInput]::GetForegroundWindow(); $r.target = $target }
    if ($target -eq 0) { $r.reason = 'no_foreground_window'; return $r }
    if (-not [LucidInput]::IsWindow([IntPtr]$target)) { $r.reason = 'target_is_not_a_window'; return $r }
    $r.foreground_before = [int64][LucidInput]::GetForegroundWindow()
    if ($r.foreground_before -eq $target) {
      $r.ok = $true; $r.method = 'already_foreground'
    } else {
      [void][LucidInput]::ShowWindow([IntPtr]$target, 9)
      [void][LucidInput]::SetForegroundWindow([IntPtr]$target)
      for ($i = 0; $i -lt 12; $i++) {
        Start-Sleep -Milliseconds 60
        if ([int64][LucidInput]::GetForegroundWindow() -eq $target) { $r.ok = $true; $r.method = 'set_foreground'; break }
      }
      if (-not $r.ok) {
        # A window owned by another thread can refuse the foreground; joining its
        # input queue is what lets SetForegroundWindow and SetFocus through.
        $owner = 0
        $tid = [LucidInput]::GetWindowThreadProcessId([IntPtr]$target, [ref]$owner)
        $cur = [LucidInput]::GetCurrentThreadId()
        $attached = $false
        try {
          if ($tid -ne 0 -and $tid -ne $cur) { $attached = [LucidInput]::AttachThreadInput($cur, $tid, $true) }
          [void][LucidInput]::BringWindowToTop([IntPtr]$target)
          [void][LucidInput]::SetForegroundWindow([IntPtr]$target)
          [void][LucidInput]::SetFocus([IntPtr]$target)
          for ($i = 0; $i -lt 15; $i++) {
            Start-Sleep -Milliseconds 60
            if ([int64][LucidInput]::GetForegroundWindow() -eq $target) { $r.ok = $true; $r.method = 'attach_thread_input'; break }
          }
        } finally {
          if ($attached) { [void][LucidInput]::AttachThreadInput($cur, $tid, $false) }
        }
      }
    }
    if ($r.ok -and $childClass) {
      $child = [LucidInput]::FindWindowEx([IntPtr]$target, [IntPtr]::Zero, $childClass, $null)
      if ($child -ne [IntPtr]::Zero) {
        $owner = 0
        $tid = [LucidInput]::GetWindowThreadProcessId([IntPtr]$target, [ref]$owner)
        $cur = [LucidInput]::GetCurrentThreadId()
        $attached = $false
        try {
          if ($tid -ne 0 -and $tid -ne $cur) { $attached = [LucidInput]::AttachThreadInput($cur, $tid, $true) }
          [void][LucidInput]::SetFocus($child)
          Start-Sleep -Milliseconds 80
          $r.focus_after = [int64][LucidInput]::GetFocus()
          $r.child_focused = ($r.focus_after -eq [int64]$child)
        } finally {
          if ($attached) { [void][LucidInput]::AttachThreadInput($cur, $tid, $false) }
        }
      }
    }
    $r.foreground_after = [int64][LucidInput]::GetForegroundWindow()
    if ($r.focus_after -eq 0) { $r.focus_after = [int64][LucidInput]::GetFocus() }
    if (-not $r.ok) { $r.reason = 'focus_not_established' }
    return $r
  }


  # Why an injection can fail before any key is even attempted, checked first and
  # reported in the same object the caller prints. SendInput returns 0 with no
  # exception, so without this the row says "0 of 28" and nobody can tell why.
  function Preflight {
    $d = [ordered]@{
      struct_size = [LucidInput]::InputSize()
      struct_size_expected = [LucidInput]::InputSizeExpected()
      input_desktop = $false
      input_desktop_error = 0
      last_error = 0
      last_error_message = ''
    }
    $d.input_desktop = [LucidInput]::InputDesktopOk()
    $d.input_desktop_error = [LucidInput]::inputDesktopError
    $reason = ''
    $inputReason = ''
    if (-not $d.input_desktop) {
      $reason = 'no_input_desktop'
      $inputReason = 'no access to the input desktop (OpenInputDesktop error ' + $d.input_desktop_error + ')'
    } elseif ($d.struct_size -ne $d.struct_size_expected) {
      $reason = 'input_struct_size'
      $inputReason = 'cbSize ' + $d.struct_size + ' but this process needs ' + $d.struct_size_expected
    }
    return @{ ok = ($reason -eq ''); reason = $reason; input_reason = $inputReason; diagnostics = $d }
  }

  # The Win32 error behind a zero return, in words, plus which of the known
  # causes it points at.
  function ExplainFailure([uint32]$code, [int]$accepted, [int]$expected) {
    $msg = ''
    $hint = ''
    if ($code -eq 0) {
      $hint = 'sendinput_returned_zero'
      return @{ text = ('SendInput accepted ' + $accepted + ' of ' + $expected + ' events with no Win32 error'); hint = $hint }
    }
    try { $msg = (New-Object System.ComponentModel.Win32Exception([int]$code)).Message } catch { }
    if ($code -eq 5) { $hint = 'access_denied_uipi' }
    elseif ($code -eq 87) { $hint = 'invalid_parameter_struct' }
    else { $hint = 'sendinput_failed' }
    return @{ text = ('SendInput accepted ' + $accepted + ' of ' + $expected + ' events, Win32 error ' + $code + ': ' + $msg); hint = $hint }
  }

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
    $pre = Preflight
    if (-not $pre.ok) {
      @{
        ok = $false
        reason = $pre.reason
        typed_chars = 0
        sent_events = 0
        expected_events = 0
        chars_requested = $Text.Length
        input_reason = $pre.input_reason
        diagnostics = $pre.diagnostics
        focus = $null
      } | ConvertTo-Json -Compress -Depth 6
      exit 0
    }
    $focus = Ensure-Focus $TargetHwnd $FocusClass
    if (-not $focus.ok) {
      # Refuse rather than type into nothing: a healthy-looking key count is
      # worse than an honest refusal.
      @{
        ok = $false
        reason = $focus.reason
        typed_chars = 0
        sent_events = 0
        expected_events = 0
        chars_requested = $Text.Length
        input_reason = ('focus not established: ' + $focus.reason + ' (foreground ' + $focus.foreground_after + ', target ' + $focus.target + ')')
        diagnostics = $pre.diagnostics
        focus = $focus
      } | ConvertTo-Json -Compress -Depth 6
      exit 0
    }
    $accepted = 0
    $expected = 0
    foreach ($ch in $Text.ToCharArray()) {
      $n = 0
      if ($ch -eq "`n") { $n = [LucidInput]::SendVk(0x0D) }
      elseif ($ch -eq "`t") { $n = [LucidInput]::SendVk(0x09) }
      else { $n = [LucidInput]::SendUnicode($ch) }
      $accepted += [int]$n
      $expected += 2
      Start-Sleep -Milliseconds 3
    }
    $diag = $pre.diagnostics
    $diag.last_error = [LucidInput]::lastError
    $inputReason = ''
    $hint = ''
    if ($accepted -ne $expected) {
      $why = ExplainFailure ([uint32]$diag.last_error) $accepted $expected
      $inputReason = $why.text
      $hint = $why.hint
      $diag.last_error_message = $why.text
    }
    # typed_chars is what SendInput accepted, not what the app received. The
    # caller's read-back decides; this number is context beside it.
    @{
      ok = ($expected -gt 0 -and $accepted -eq $expected)
      typed_chars = [int][math]::Floor($accepted / 2)
      sent_events = $accepted
      expected_events = $expected
      chars_requested = $Text.Length
      input_reason = $inputReason
      hint = $hint
      diagnostics = $diag
      focus = $focus
    } | ConvertTo-Json -Compress -Depth 6
    exit 0
  }

  if ($Mode -eq 'key') {
    # "ctrl+shift+s", "enter", "f5", "a". Modifiers are held down around the key
    # so combinations actually reach the app instead of a bare letter.
    $pre = Preflight
    if (-not $pre.ok) {
      @{ ok = $false; reason = $pre.reason; key = $Key; input_reason = $pre.input_reason; diagnostics = $pre.diagnostics; focus = $null } | ConvertTo-Json -Compress -Depth 6
      exit 0
    }
    $focus = $null
    if ($TargetHwnd -ne 0) {
      $focus = Ensure-Focus $TargetHwnd ''
      if (-not $focus.ok) {
        @{ ok = $false; reason = $focus.reason; key = $Key; input_reason = ('focus not established: ' + $focus.reason); diagnostics = $pre.diagnostics; focus = $focus } | ConvertTo-Json -Compress -Depth 6
        exit 0
      }
    }
    $map = @{ enter = 0x0D; tab = 0x09; esc = 0x1B; escape = 0x1B; space = 0x20; backspace = 0x08; delete = 0x2E; insert = 0x2D; up = 0x26; down = 0x28; left = 0x25; right = 0x27; home = 0x24; end = 0x23; pageup = 0x21; pagedown = 0x22; f1 = 0x70; f2 = 0x71; f3 = 0x72; f4 = 0x73; f5 = 0x74; f6 = 0x75; f7 = 0x76; f8 = 0x77; f9 = 0x78; f10 = 0x79; f11 = 0x7A; f12 = 0x7B }
    $mods = @{ ctrl = 0x11; control = 0x11; shift = 0x10; alt = 0x12; win = 0x5B; meta = 0x5B }
    $parts = @($Key.ToLower().Split('+') | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' })
    if ($parts.Count -eq 0) { @{ ok = $false; reason = 'unknown_key'; key = $Key; input_reason = 'empty key' } | ConvertTo-Json -Compress; exit 0 }
    $name = $parts[$parts.Count - 1]
    $modVks = New-Object System.Collections.ArrayList
    for ($i = 0; $i -lt $parts.Count - 1; $i++) {
      if ($mods.ContainsKey($parts[$i])) { [void]$modVks.Add([uint16]$mods[$parts[$i]]) }
      else { @{ ok = $false; reason = 'unknown_modifier'; key = $Key; modifier = $parts[$i]; input_reason = ('unknown modifier ' + $parts[$i]) } | ConvertTo-Json -Compress; exit 0 }
    }
    $vk = $null
    if ($map.ContainsKey($name)) { $vk = [uint16]$map[$name] }
    elseif ($name.Length -eq 1 -and $name -match '^[a-z0-9]$') { $vk = [uint16][char]::ToUpper($name) }
    if ($null -eq $vk) { @{ ok = $false; reason = 'unknown_key'; key = $Key; input_reason = ('unknown key ' + $name) } | ConvertTo-Json -Compress; exit 0 }
    # Every key event counts now. Before this, "ctrl+a ok" was hardcoded true and
    # proved nothing at all.
    $accepted = 0
    $expected = 2 * ($modVks.Count + 1)
    foreach ($m in $modVks) { $accepted += [int][LucidInput]::SendVkDown($m) }
    $accepted += [int][LucidInput]::SendVkDown($vk)
    $accepted += [int][LucidInput]::SendVkUp($vk)
    for ($i = $modVks.Count - 1; $i -ge 0; $i--) { $accepted += [int][LucidInput]::SendVkUp([uint16]$modVks[$i]) }
    $diag = $pre.diagnostics
    $diag.last_error = [LucidInput]::lastError
    $inputReason = ''
    $hint = ''
    if ($accepted -ne $expected) {
      $why = ExplainFailure ([uint32]$diag.last_error) $accepted $expected
      $inputReason = $why.text
      $hint = $why.hint
      $diag.last_error_message = $why.text
    }
    @{ ok = ($accepted -eq $expected); key = $Key; vk = $vk; modifiers = $modVks.Count; sent_events = $accepted; expected_events = $expected; input_reason = $inputReason; hint = $hint; diagnostics = $diag; focus = $focus } | ConvertTo-Json -Compress -Depth 6
    exit 0
  }

  @{ ok = $false; reason = 'unknown_mode' } | ConvertTo-Json -Compress
} catch {
  @{ ok = $false; reason = 'input_failed'; error = $_.Exception.Message } | ConvertTo-Json -Compress
  exit 1
}
