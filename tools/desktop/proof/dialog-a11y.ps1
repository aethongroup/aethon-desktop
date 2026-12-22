# What the update dialog exposes to anything that is not a mouse.
#
# The update offer is the one dialog every product on the shared shell shows, and a person who cannot see
# it or cannot use a mouse meets it through the accessibility tree - a screen reader, a UI automation tool,
# a keyboard. Twice on 2026-12-22 the Win32 enumeration of that dialog returned ONE button whose text was
# both labels run together ("buttons: Update nowLater"). Either the dialog really does expose one control,
# which is a defect in a dialog every product shows, or the enumeration is wrong and the harness has been
# telling itself a story about the product. This script reads BOTH trees - Win32 and UI Automation - and
# prints them, so the answer is evidence and not a theory.
#
# It never answers the dialog. Answering would write a dismissal and change what the next step measures, so
# the app is killed once the trees are read.

param(
  [string]$Label = 'alhayat-room',
  [string]$Product = '',
  [int]$WaitSeconds = 150,
  [switch]$Require,
  [string]$AppExe = ''
)

$ErrorActionPreference = 'Continue'
function Say($m) { Write-Host $m }

if (-not $AppExe) {
  . ./tools/release/resolve-install.ps1
  $r = Resolve-Install -Product $Label
  if (-not $r -or -not $r.Exe) { Say ("COULD-NOT-RUN: no installed exe for $Label, so there is no dialog to read. Nothing here is a verdict."); exit 3 }
  $AppExe = $r.Exe
}
Say ("installed exe: " + $AppExe)

Add-Type -AssemblyName UIAutomationClient -ErrorAction Stop
Add-Type -AssemblyName UIAutomationTypes -ErrorAction Stop
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public class A11yWin {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr h, EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern int GetDlgCtrlID(IntPtr h);
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  public static string Text(IntPtr h) { var b = new StringBuilder(512); GetWindowText(h, b, 512); return b.ToString(); }
  public static string Cls(IntPtr h) { var b = new StringBuilder(128); GetClassName(h, b, 128); return b.ToString(); }
  public static int[] Rect(IntPtr h) { RECT r; if (!GetWindowRect(h, out r)) return null; return new int[]{ r.Left, r.Top, r.Right, r.Bottom }; }
  // Every window this process owns, with its children, as flat rows: depth, handle, class, text, id, rect.
  public static List<string[]> Tree(uint pid) {
    var rows = new List<string[]>();
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      if (p != pid) return true;
      rows.Add(Row(0, h));
      EnumChildWindows(h, (c, l2) => { rows.Add(Row(1, c)); return true; }, IntPtr.Zero);
      return true;
    }, IntPtr.Zero);
    return rows;
  }
  static string[] Row(int depth, IntPtr h) {
    var r = Rect(h);
    var rect = r == null ? "" : (r[0] + "," + r[1] + "," + r[2] + "," + r[3]);
    return new string[] { depth.ToString(), h.ToInt64().ToString(), Cls(h), Text(h), GetDlgCtrlID(h).ToString(), rect };
  }
}
"@

$p = Start-Process -FilePath $AppExe -PassThru
Say ("launched pid " + $p.Id + " to make the dialog appear")

# The dialog is the window that carries both answers, in whichever language this build uses.
# The dialog is the top-level window that owns a child carrying the declining answer. It is found that way
# rather than by looking for one control with both labels: whether the two answers arrive as one control or
# two is exactly what this script is here to find out, and a detector that assumed either would decide the
# question before asking it.
$dialog = [IntPtr]::Zero
$deadline = (Get-Date).AddSeconds($WaitSeconds)
while ((Get-Date) -lt $deadline) {
  $rows = [A11yWin]::Tree([uint32]$p.Id)
  $current = $null
  $hits = @{}
  foreach ($row in $rows) {
    if ($row[0] -eq '0') { $current = $row[1]; continue }
    if ($row[3] -and ($row[3] -match 'Later|لاحق')) { $hits[$current] = $row[3] }
  }
  if ($hits.Count -gt 0) {
    $handle = @($hits.Keys)[0]
    $dialog = [IntPtr][long]$handle
    Say ("dialog window handle " + $handle + ", the control carrying the declining answer reads '" + $hits[$handle] + "'")
    break
  }
  Start-Sleep -Seconds 3
}

# THE SAME QUESTION, ASKED OF THE OTHER TREE. The loop above reads Win32 child windows, so a dialog whose
# answers are not child windows of the app's own process window - drawn by the app, or exposed only through
# UI Automation - has nothing carrying "Later" for that half to find, and the Win32 half concludes "no dialog"
# about a dialog that is on the screen. Measured 2026-12-22 in run 51183985244: this script printed "no update
# dialog appeared within 150s, so nothing was read", and six seconds later the press step pressed Update now in
# that dialog and the update completed on 1.0.57. The press reads UI Automation; this detector did not. A probe
# that cannot see what another probe presses is the broken instrument, not an unmeasurable row - so before
# concluding anything, it asks UI Automation the same question and says which tree answered.
if ($dialog -eq [IntPtr]::Zero) {
  $uiaDeadline = (Get-Date).AddSeconds([Math]::Max(30, [int]([Math]::Floor($WaitSeconds / 2))))
  while ((Get-Date) -lt $uiaDeadline -and $dialog -eq [IntPtr]::Zero) {
    try {
      $byPid = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ProcessIdProperty, $p.Id)
      $tops = [System.Windows.Automation.AutomationElement]::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, $byPid)
      foreach ($top in $tops) {
        $desc = $top.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
        foreach ($el in $desc) {
          $n = ''
          try { $n = [string]$el.Current.Name } catch { continue }
          if ($n -match 'Later|لاحق') {
            $h = 0
            try { $h = [int]$el.Current.NativeWindowHandle } catch { $h = 0 }
            $node = $el
            while ((-not $h) -and $node) {
              try {
                $node = [System.Windows.Automation.TreeWalker]::ControlViewWalker.GetParent($node)
                if ($node) { $h = [int]$node.Current.NativeWindowHandle }
              } catch { $node = $null }
            }
            if ($h) {
              $dialog = [IntPtr][long]$h
              Say ("dialog window handle " + $h + " found through UI Automation, not through Win32 child windows; the control carrying the declining answer reads '" + $n + "'")
              break
            }
          }
        }
        if ($dialog -ne [IntPtr]::Zero) { break }
      }
    } catch { }
    if ($dialog -eq [IntPtr]::Zero) { Start-Sleep -Seconds 3 }
  }
}

if ($dialog -eq [IntPtr]::Zero) {
  Say ("COULD-NOT-RUN: no update dialog appeared within {0}s to Win32 child windows or to UI Automation, so nothing was read. The feed may list nothing newer than this build, or the app did not offer, or the dialog is outside both trees. Nothing here is a verdict about accessibility." -f $WaitSeconds)
  try { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } catch {}
  exit 3
}

Say '--- Win32 tree (what a mouse-and-eyes tool sees through the classic API)'
foreach ($row in [A11yWin]::Tree([uint32]$p.Id)) {
  Say ("  depth {0} class '{1}' text '{2}' id {3} rect {4}" -f $row[0], $row[2], $row[3], $row[4], $row[5])
}

Say '--- UI Automation tree (what a screen reader and a keyboard-only person meet)'
$names = New-Object System.Collections.ArrayList
function Walk($el, $depth) {
  if ($depth -gt 6) { return }
  try {
    $ct = $el.Current.ControlType
    $name = [string]$el.Current.Name
    $aid = [string]$el.Current.AutomationId
    $cls = [string]$el.Current.ClassName
    $focusable = $el.Current.IsKeyboardFocusable
    $pad = '  ' * $depth
    Say ("  {0}{1} name '{2}' id '{3}' class '{4}' focusable {5}" -f $pad, $ct.ProgrammaticName, $name, $aid, $cls, $focusable)
    # A named control a person can reach is an answer, whatever Windows calls its type. The task dialog's
    # buttons arrive as ControlType.Pane over a class CCPushButton - they are buttons to a person and they
    # carry InvokePattern - so counting only ControlType.Button measured the name of a type, not whether a
    # screen reader can reach the two answers. (This script's first run reported "0 button names" about a
    # dialog that exposes both, which is the same mistake as the harness reading them as one control.)
    if ($name -and $focusable) { [void]$names.Add($name) }
    $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
    $child = $walker.GetFirstChild($el)
    while ($child -ne $null) {
      Walk $child ($depth + 1)
      $child = $walker.GetNextSibling($child)
    }
  } catch {
    # An element that vanishes mid-walk is normal in a dialog that is closing; the tree printed so far stands.
    # Counted rather than swallowed, so a walk that fell over early is visible in the output.
    $script:walkErrors = 1 + [int]$script:walkErrors
  }
}
$root = [System.Windows.Automation.AutomationElement]::FromHandle($dialog)
if (-not $root) {
  Say 'COULD-NOT-RUN: UI Automation could not read the dialog window at all.'
  try { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } catch {}
  exit 3
}
Walk $root 0

if ([int]$script:walkErrors -gt 0) { Say ("note: {0} element(s) in the tree could not be read (they went away mid-walk); everything above was read" -f $script:walkErrors) }
Say '--- verdict'
$distinct = @($names | Select-Object -Unique)
Say ("button names exposed: " + ($(if ($distinct.Count) { $distinct -join ' | ' } else { '(none)' })))
$hasUpdate = [bool](@($distinct | Where-Object { $_ -match 'Update now|Open the download' }).Count)
$hasLater = [bool](@($distinct | Where-Object { $_ -match '^Later$|لاحق' }).Count)
try { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } catch {}
if ($distinct.Count -ge 2 -and $hasUpdate -and $hasLater) {
  Say ("A11Y PASS: the dialog exposes {0} named buttons, including the update answer and Later" -f $distinct.Count)
  exit 0
}
Say ("A11Y FAIL: the dialog exposes {0} distinct button name(s), so a screen reader, a UI automation tool or a keyboard-only person does not get two answers to choose between" -f $distinct.Count)
if ($Require) { exit 1 }
Say 'A11Y: reported only (not required by this row yet).'
exit 0
