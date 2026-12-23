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
  [string]$AppExe = '',
  [int]$Port = 9222,
  [string]$ControlsPath = ''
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

# ---- THE CONTROL THE PRODUCT ACTUALLY SHIPS, READ THROUGH THE PAGE'S OWN ACCESSIBILITY TREE --------
# Every product in update-controls.json offers the update through an in-page control, and the press
# reads that control over the debugging port. This row used to look only for a native Win32 dialog, so
# for a product whose offer is a page card it reported "no update dialog appeared" about a dialog that
# does not exist - measured 2026-12-22 in run 51187261084, where the probe printed that line and the
# press step six seconds later pressed "page control #aethonOtaCard [data-now]". A row that only reads
# native dialogs leaves every page-control product unmeasured, so the page is asked FIRST, with the
# same instrument the press uses, and the native dialog is the fallback for a product that ships one.
if (-not $ControlsPath) { $ControlsPath = Join-Path $PSScriptRoot 'update-controls.json' }
$spec = $null
try {
  $all = (Get-Content -Raw -LiteralPath $ControlsPath | ConvertFrom-Json).controls
  $spec = @($all | Where-Object { $_.product -eq $Label }) | Select-Object -First 1
} catch { Say ("page: could not read " + $ControlsPath + ": " + $_.Exception.Message) }

if ($spec -and $spec.selector) {
  Say ("page control for " + $Label + " from update-controls.json: '" + $spec.selector + "' drawn by " + $spec.source)
  $script:sock = $null
  $script:socketGone = $false
  $script:cdpId = 0
  function Connect-Cdp([int]$port, [int]$seconds) {
    $end = (Get-Date).AddSeconds($seconds)
    while ((Get-Date) -lt $end) {
      try {
        $targets = Invoke-RestMethod "http://127.0.0.1:$port/json" -TimeoutSec 3
        # The splash is not the app: a data: target has no controls, and reading it for the whole wait reports
        # "the control was not offered" about a page that was never the app (run 51281462289, 2026-12-23).
        $page = @($targets | Where-Object {
          $_.type -eq 'page' -and $_.webSocketDebuggerUrl -and -not ([string]$_.url).StartsWith('data:')
        }) | Select-Object -First 1
        if ($page) {
          $s2 = New-Object System.Net.WebSockets.ClientWebSocket
          $s2.ConnectAsync([Uri]$page.webSocketDebuggerUrl, [Threading.CancellationToken]::None).Wait(15000) | Out-Null
          $script:sock = $s2
          Say ("page: attached to '" + $page.title + "' at " + $page.url)
          return $true
        }
      } catch { }
      Start-Sleep -Seconds 2
    }
    return $false
  }
  function Invoke-Cdp([string]$method, $params) {
    if (-not $script:sock) { return $null }
    $script:cdpId = $script:cdpId + 1
    $id = $script:cdpId
    $msg = @{ id = $id; method = $method; params = $params } | ConvertTo-Json -Compress -Depth 8
    $bytes = [Text.Encoding]::UTF8.GetBytes($msg)
    $seg = New-Object 'System.ArraySegment[byte]' -ArgumentList @(,$bytes)
    try { $script:sock.SendAsync($seg, [Net.WebSockets.WebSocketMessageType]::Text, $true, [Threading.CancellationToken]::None).Wait(8000) | Out-Null }
    catch { $script:socketGone = $true; $script:sock = $null; return $null }
    $deadline = (Get-Date).AddSeconds(20)
    while ((Get-Date) -lt $deadline) {
      $buf = New-Object byte[] 1048576
      $rseg = New-Object 'System.ArraySegment[byte]' -ArgumentList @(,$buf)
      $t = $script:sock.ReceiveAsync($rseg, [Threading.CancellationToken]::None)
      # A PAGE THAT GOES AWAY MID-READ IS NOT A CRASH. The app navigates from its splash to itself and the
      # socket closes under the read: "The remote party closed the WebSocket connection without completing the
      # close handshake" was an unhandled exception that failed the a11y step on run 51275573207. It is
      # COULD-NOT-RUN - the control was not measured - and the caller says so in those words.
      try { $done = $t.Wait(20000) } catch { $script:socketGone = $true; $script:sock = $null; return $null }
      if (-not $done) { return $null }
      $reply = [Text.Encoding]::UTF8.GetString($buf, 0, $t.Result.Count)
      try {
        $obj = $reply | ConvertFrom-Json
        if ($obj.id -eq $id) { return $obj }
      } catch { }
    }
    return $null
  }

  $app = Start-Process -FilePath $AppExe -ArgumentList '--remote-debugging-port=9222' -PassThru
  Say ("launched pid " + $app.Id + " with a debugging port, so its page can be asked what it exposes")
  $attached = Connect-Cdp -port $Port -seconds ([Math]::Max(30, [int]([Math]::Floor($WaitSeconds / 2))))
  if ($attached) {
    Invoke-Cdp 'DOM.enable' @{} | Out-Null
    Invoke-Cdp 'Accessibility.enable' @{} | Out-Null
    $doc = Invoke-Cdp 'DOM.getDocument' @{ depth = 1 }
    $rootId = 0
    if ($doc -and $doc.result -and $doc.result.root) { $rootId = [int]$doc.result.root.nodeId }
    $nodeId = 0
    $end = (Get-Date).AddSeconds([Math]::Max(30, [int]([Math]::Floor($WaitSeconds / 2))))
    while ((Get-Date) -lt $end -and $nodeId -eq 0) {
      # THE DOCUMENT IS RE-READ EVERY TIME ROUND, because node ids belong to the document that produced
      # them. A desktop app opens on its own splash and navigates to the app a moment later; querying the
      # first document for the rest of the wait asks a page that no longer exists, and answers "no such
      # element" for ever. Measured 2026-12-22 in run 51190716343: the row waited 150 s and reported the
      # control was not offered, and the press step pressed it seconds later.
      $d2 = Invoke-Cdp 'DOM.getDocument' @{ depth = 1 }
      if ($d2 -and $d2.result -and $d2.result.root) { $rootId = [int]$d2.result.root.nodeId }
      if ($rootId -gt 0) {
        $q = Invoke-Cdp 'DOM.querySelector' @{ nodeId = $rootId; selector = $spec.selector }
        if ($q -and $q.result -and [int]$q.result.nodeId -gt 0) { $nodeId = [int]$q.result.nodeId; break }
      }
      Start-Sleep -Seconds 3
    }
    if ($nodeId -gt 0) {
      $ax = Invoke-Cdp 'Accessibility.getPartialAXTree' @{ nodeId = $nodeId; fetchRelatives = $true }
      $nodes = @()
      if ($ax -and $ax.result -and $ax.result.nodes) { $nodes = @($ax.result.nodes) }
      Say '--- the page control, as the accessibility tree exposes it'
      $named = 0
      $focusable = 0
      foreach ($n in $nodes) {
        $role = ''
        if ($n.role -and $n.role.value) { $role = [string]$n.role.value }
        $nm = ''
        if ($n.name -and $n.name.value) { $nm = [string]$n.name.value }
        $focus = 'false'
        foreach ($pr in @($n.properties)) { if ($pr.name -eq 'focusable' -and $pr.value) { $focus = [string]$pr.value.value } }
        Say ("  role '" + $role + "' name '" + $nm + "' focusable " + $focus)
        if ($nm) { $named = $named + 1 }
        if ($focus -eq 'true') { $focusable = $focusable + 1 }
      }
      Say ("named nodes exposed: " + $named + ", focusable: " + $focusable)
      try { Stop-Process -Id $app.Id -Force -ErrorAction SilentlyContinue } catch { }
      if ($named -ge 1 -and $focusable -ge 1) {
        Say ("A11Y PASS: the page control " + $spec.selector + " reaches the accessibility tree with " + $named + " named node(s), " + $focusable + " of them focusable, so a screen reader and a keyboard-only person meet it")
        exit 0
      }
      Say ("A11Y FAIL: the page control " + $spec.selector + " is in the page but reaches the accessibility tree with " + $named + " named node(s) and " + $focusable + " focusable, so a screen reader or a keyboard-only person does not get a usable answer")
      if ($Require) { exit 1 }
      Say 'A11Y: reported only (not required by this row yet).'
      exit 0
    }
    if ($script:socketGone) {
      Say ("COULD-NOT-RUN: the page's debugging socket closed while it was being read, so whether " + $spec.selector + " reaches the accessibility tree was not measured. Nothing here is a verdict about the control.")
      try { Stop-Process -Id $app.Id -Force -ErrorAction SilentlyContinue } catch { }
      exit 3
    }
    Say ("page: the page was read but " + $spec.selector + " was not in it within " + [int]([Math]::Floor($WaitSeconds / 2)) + "s, so the control was not offered in this launch")
    try { Stop-Process -Id $app.Id -Force -ErrorAction SilentlyContinue } catch { }
  } else {
    Say 'page: no debugging port answered, so the page could not be read in this launch'
    try { Stop-Process -Id $app.Id -Force -ErrorAction SilentlyContinue } catch { }
  }
}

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
  # NEITHER SURFACE WAS THERE. The row says so by name and does not fail the job on its own: an offer
  # this run never saw is not evidence that the product is inaccessible, and the parent's rule is that a
  # row which could not measure names the row and the product rather than colouring the run red.
  Say ("COULD NOT MEASURE: the accessibility row for " + $Label + " read neither a page control nor a native dialog within {0}s, so nothing was read and this run says nothing about whether a screen reader, a UI automation tool or a keyboard-only person gets both answers. The feed may list nothing newer than this build, or the app did not offer." -f $WaitSeconds)
  Write-Host ("::warning::COULD NOT MEASURE: accessibility row for " + $Label + " - neither the page control nor a native dialog was readable in this run")
  try { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } catch {}
  exit 0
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
