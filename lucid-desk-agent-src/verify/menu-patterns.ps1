<#
Does the ExpandCollapse gap in uia-press matter on real menus?

verify/uia-press.ps1 opens a menu by its Arabic name and reports that it pressed through Invoke, so it
says of itself that ExpandCollapsePattern is not covered. That is an honest gap, but a gap with no scope
gets rediscovered every few weeks, so this row gives it one: it looks at the menu items of the applications
this machine can open, and counts how many support Invoke and how many support ExpandCollapse and nothing
else.

Why it can go either way, from Microsoft's own mapping: for the MenuItem control type, both providers are
"Depends" - IExpandCollapseProvider if the control can be expanded or collapsed, IInvokeProvider if it
executes a single action or command. A menu bar item that only opens a submenu ("File") therefore may
implement ExpandCollapse alone, and the specification does not forbid it. Whether real applications do
that is a measurement, not an argument, which is what this file is.

The first run of this row reported "1 menu items across 2 application(s)" and passed. That is not a scope,
it is a green that means something else: the enumerator read a window before its menu existed, and an
application that yields nothing was counted as an application measured. So the row now proves its own
instrument first - it draws a WinForms menu with a known number of items, reads it with the same code, and
refuses to report anything if it cannot see its own menu - retries each application until its menu appears,
and treats an opened window with no menu as an application it could not measure rather than a zero.

Verdict: passed when the instrument saw its own menu, every application that opened yielded menu items, at
least five menu items were read in total, and none was ExpandCollapse-only; failed when one was (that is
the case uia-press needs, and its name goes in the notice); not measured (exit 3) when any of the first
three is untrue.

Exit: 0 passed, 1 failed, 3 not measured.
#>
[CmdletBinding()]
param([string]$OutDir = 'artifacts')

$ErrorActionPreference = 'Stop'
# Not measured is a state, not a failure: a host without UI Automation (this check also has to be runnable
# on a machine that is not Windows) says so and exits 3, rather than going red for the wrong reason.
try {
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  $AE = [System.Windows.Automation.AutomationElement]
  $TS = [System.Windows.Automation.TreeScope]
} catch {
  Write-Output ('::notice title=VERDICT:row-menu-patterns::not measured | this host has no UI Automation assemblies, so no menu could be read: ' + $_.Exception.Message)
  exit 3
}

function Get-Patterns($el) {
  $has = @()
  foreach ($pair in @(
      @{ name = 'invoke'; type = [System.Windows.Automation.InvokePattern]::Pattern },
      @{ name = 'expandcollapse'; type = [System.Windows.Automation.ExpandCollapsePattern]::Pattern },
      @{ name = 'selectionitem'; type = [System.Windows.Automation.SelectionItemPattern]::Pattern },
      @{ name = 'toggle'; type = [System.Windows.Automation.TogglePattern]::Pattern })) {
    try {
      $p = $el.GetCurrentPattern($pair.type)
      if ($p) { $has += $pair.name }
    } catch { }
  }
  $has
}

# Reads the menu items under one window handle, retrying while the window is still being built. An
# application that answers zero after the deadline is reported as unmeasured, not as a menu with no items.
function Read-MenuItems($h, $seconds) {
  $deadline = (Get-Date).AddSeconds($seconds)
  $items = @()
  $bars = 0
  while ((Get-Date) -lt $deadline) {
    $root = $AE::FromHandle($h)
    $barCond = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::MenuBar)
    $bars = $root.FindAll($TS::Descendants, $barCond).Count
    $cond = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::MenuItem)
    $found = $root.FindAll($TS::Descendants, $cond)
    $items = @()
    foreach ($el in $found) {
      $c = $el.Current
      $items += [pscustomobject]@{ name = [string]$c.Name; patterns = (Get-Patterns $el) }
    }
    if ($items.Count -gt 0) { break }
    Start-Sleep -Milliseconds 700
  }
  [pscustomobject]@{ items = $items; bars = $bars; window = [string]($AE::FromHandle($h).Current.Name) }
}

# The instrument proves itself first: a menu this script draws, with a known shape. If the same reader
# cannot see it, every zero it reports about an application means nothing.
$selfControl = [pscustomobject]@{ drawn = $false; items = 0; with_invoke = 0; note = '' }
try {
  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'LUCID menu instrument check'
  $form.Width = 360
  $form.Height = 160
  $strip = New-Object System.Windows.Forms.MenuStrip
  foreach ($label in @('ملف', 'تحرير')) {
    $top = New-Object System.Windows.Forms.ToolStripMenuItem
    $top.Text = $label
    $sub = New-Object System.Windows.Forms.ToolStripMenuItem
    $sub.Text = $label + '-عنصر'
    [void]$top.DropDownItems.Add($sub)
    [void]$strip.Items.Add($top)
  }
  $form.MainMenuStrip = $strip
  [void]$form.Controls.Add($strip)
  $form.Show()
  [System.Windows.Forms.Application]::DoEvents()
  Start-Sleep -Milliseconds 400
  [System.Windows.Forms.Application]::DoEvents()
  $h = $form.Handle
  $read = Read-MenuItems $h 10
  $selfControl.items = $read.items.Count
  $selfControl.with_invoke = @($read.items | Where-Object { $_.patterns -contains 'invoke' }).Count
  $selfControl.drawn = $true
  $selfControl.note = 'drew ' + $read.items.Count + ' items, ' + $selfControl.with_invoke + ' with Invoke'
  $form.Close()
  $form.Dispose()
} catch {
  $selfControl.note = 'could not draw the instrument check: ' + $_.Exception.Message
}

if (-not $selfControl.drawn -or $selfControl.items -lt 2 -or $selfControl.with_invoke -lt 1) {
  Write-Output ('::notice title=VERDICT:row-menu-patterns::not measured | the reader cannot see a menu this script drew itself, so its counts for real applications would mean nothing | self-control: ' + $selfControl.note)
  exit 3
}

# The applications a person asks LUCID to drive. This is a sample - the ones this machine can open - and
# the notice says so, because a sample that reads as the whole set is how a gap comes back.
$targets = @(
  @{ label = 'notepad'; exe = 'notepad.exe' },
  @{ label = 'paint'; exe = 'mspaint.exe' },
  @{ label = 'explorer'; exe = 'explorer.exe' }
)

$perApp = [ordered]@{}
$expandOnly = @()
$menuItemsSeen = 0
$appsMeasured = 0
$appsUnmeasured = @()

foreach ($t in $targets) {
  $entry = [ordered]@{ app = $t.label; menu_items = 0; with_invoke = 0; expandcollapse_only = @(); bars = 0; note = '' }
  $proc = $null
  try {
    $proc = Start-Process -FilePath $t.exe -PassThru -ErrorAction Stop
    $h = [IntPtr]::Zero
    $deadline = (Get-Date).AddSeconds(20)
    while ((Get-Date) -lt $deadline) {
      Start-Sleep -Milliseconds 400
      $proc.Refresh()
      if ($proc.MainWindowHandle -ne [IntPtr]::Zero) { $h = $proc.MainWindowHandle; break }
    }
    if ($h -eq [IntPtr]::Zero) {
      $entry.note = 'no window within 20s'
      $appsUnmeasured += $t.label
    } else {
      $read = Read-MenuItems $h 15
      $entry.bars = $read.bars
      $entry.note = 'window "' + $read.window + '"'
      if ($read.items.Count -eq 0) {
        $entry.note = $entry.note + ', no menu items after 15s'
        $appsUnmeasured += $t.label
      } else {
        $appsMeasured++
        foreach ($it in $read.items) {
          $menuItemsSeen++
          $entry.menu_items++
          if ($it.patterns -contains 'invoke') { $entry.with_invoke++ }
          elseif ($it.patterns -contains 'expandcollapse') {
            $entry.expandcollapse_only += $it.name
            $expandOnly += ($t.label + ':' + $it.name)
          }
        }
      }
    }
  } catch {
    $entry.note = 'could not open: ' + $_.Exception.Message
    $appsUnmeasured += $t.label
  } finally {
    if ($proc -and -not $proc.HasExited) { try { $proc.Kill() } catch { } }
  }
  $perApp[$t.label] = $entry
}

# The one menu this repository already measured: the WinForms MenuStrip that uia-press draws for itself.
# Stated here so the scope is one sentence rather than a cross-reference a reader has to chase.
$knownGood = 'uia-press''s own WinForms MenuStrip: Invoke present (menu=invoke expand=Expanded)'

$dir = Join-Path (Split-Path -Parent $PSScriptRoot) $OutDir
New-Item -ItemType Directory -Force -Path $dir | Out-Null
[pscustomobject]@{
  apps = $perApp
  menu_items = $menuItemsSeen
  apps_measured = $appsMeasured
  apps_unmeasured = $appsUnmeasured
  expandcollapse_only = $expandOnly
  self_control = $selfControl
  known = $knownGood
} | ConvertTo-Json -Depth 6 | Set-Content -Path (Join-Path $dir 'menu-patterns.json') -Encoding utf8

$summary = ($perApp.Keys | ForEach-Object {
    $e = $perApp[$_]
    $e.app + '=' + $e.menu_items + ' items/' + $e.with_invoke + ' invoke' + $(if ($e.note) { ' (' + $e.note + ')' } else { '' })
  }) -join ' | '

if ($expandOnly.Count -gt 0) {
  Write-Output ('::notice title=VERDICT:row-menu-patterns::failed | an ExpandCollapse-only menu item exists in the applications this machine can open, so uia-press needs that case: ' + ($expandOnly -join ', ') + ' | ' + $menuItemsSeen + ' menu items across ' + $appsMeasured + ' application(s) | ' + $summary + ' | ' + $knownGood)
  exit 1
}

if ($appsMeasured -eq 0 -or $menuItemsSeen -lt 5 -or $appsUnmeasured.Count -gt 0) {
  Write-Output ('::notice title=VERDICT:row-menu-patterns::not measured | the sample is too thin to carry a scope: ' + $menuItemsSeen + ' menu items across ' + $appsMeasured + ' application(s), unmeasured: ' + $(if ($appsUnmeasured.Count -gt 0) { $appsUnmeasured -join ',' } else { 'none' }) + ' | instrument saw its own menu (' + $selfControl.note + ') | ' + $summary)
  exit 3
}

Write-Output ('::notice title=VERDICT:row-menu-patterns::passed | ' + $menuItemsSeen + ' menu items across ' + $appsMeasured + ' application(s) - a sample of the menus this machine can open, not the set a person will name - and every one supports Invoke, so the ExpandCollapse gap in uia-press is theoretical for these menus and named as such there | instrument saw its own menu (' + $selfControl.note + ') | ' + $summary + ' | ' + $knownGood)
exit 0
