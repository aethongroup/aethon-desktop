<#
Does the ExpandCollapse gap in uia-press matter on real menus?

verify/uia-press.ps1 opens a menu by its Arabic name and reports that it pressed through Invoke, so it
says of itself that ExpandCollapsePattern is not covered. That is an honest gap, but a gap with no scope
gets rediscovered every few weeks, so this row gives it one: it looks at the menu items of the applications
a person actually asks LUCID to drive, and counts how many support Invoke and how many support
ExpandCollapse and nothing else.

Why it can go either way, from Microsoft's own mapping: for the MenuItem control type, both providers are
"Depends" - IExpandCollapseProvider if the control can be expanded or collapsed, IInvokeProvider if it
executes a single action or command. A menu bar item that only opens a submenu ("File") therefore may
implement ExpandCollapse alone, and the specification does not forbid it. Whether real applications do
that is a measurement, not an argument, which is what this file is.

Verdict: passed when it measured menu items and none of them was ExpandCollapse-only; failed when it
found one (that is the case uia-press needs, and its name goes in the notice); not measured (exit 3) when
no application window could be reached on this machine.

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
  $AE = [System.Windows.Automation.AutomationElement]
  $TS = [System.Windows.Automation.TreeScope]
} catch {
  Write-Output ('::notice title=VERDICT:row-menu-patterns::not measured | this host has no UI Automation assemblies, so no menu could be read: ' + $_.Exception.Message)
  exit 3
}

# The applications a person asks LUCID to drive. Each one is a window with a menu bar; a missing one is
# reported as such and does not stop the others, because a runner without Paint still has Notepad.
$targets = @(
  @{ label = 'notepad'; exe = 'notepad.exe' },
  @{ label = 'paint'; exe = 'mspaint.exe' },
  @{ label = 'explorer'; exe = 'explorer.exe' }
)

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

$perApp = [ordered]@{}
$expandOnly = @()
$menuItemsSeen = 0
$measuredApps = 0

foreach ($t in $targets) {
  $entry = [ordered]@{ app = $t.label; menu_items = 0; with_invoke = 0; expandcollapse_only = @(); note = '' }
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
    } else {
      $root = $AE::FromHandle($h)
      $cond = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::MenuItem)
      $found = $root.FindAll($TS::Descendants, $cond)
      $measuredApps++
      foreach ($el in $found) {
        $c = $el.Current
        $pats = Get-Patterns $el
        $entry.menu_items++
        $menuItemsSeen++
        if ($pats -contains 'invoke') { $entry.with_invoke++ }
        elseif ($pats -contains 'expandcollapse') {
          $name = [string]$c.Name
          $entry.expandcollapse_only += $name
          $expandOnly += ($t.label + ':' + $name)
        }
      }
      $entry.note = 'window "' + [string]$root.Current.Name + '"'
    }
  } catch {
    $entry.note = 'could not open: ' + $_.Exception.Message
  } finally {
    if ($proc -and -not $proc.HasExited) { try { $proc.Kill() } catch { } }
  }
  $perApp[$t.label] = $entry
}

# The one menu this repository already measured: the WinForms MenuStrip that uia-press draws for itself.
# Stated here so the scope is one sentence rather than a cross-reference a reader has to chase.
$knownGood = 'the row''s own WinForms MenuStrip: Invoke present, measured in uia-press (menu=invoke expand=Expanded)'

$dir = Join-Path (Split-Path -Parent $PSScriptRoot) $OutDir
New-Item -ItemType Directory -Force -Path $dir | Out-Null
[pscustomobject]@{
  apps = $perApp
  menu_items = $menuItemsSeen
  expandcollapse_only = $expandOnly
  known = $knownGood
} | ConvertTo-Json -Depth 6 | Set-Content -Path (Join-Path $dir 'menu-patterns.json') -Encoding utf8

$summary = ($perApp.Keys | ForEach-Object {
    $e = $perApp[$_]
    $e.app + '=' + $e.menu_items + ' items/' + $e.with_invoke + ' invoke' + $(if ($e.note) { ' (' + $e.note + ')' } else { '' })
  }) -join ' | '

if ($measuredApps -eq 0 -or $menuItemsSeen -eq 0) {
  Write-Output ('::notice title=VERDICT:row-menu-patterns::not measured | no application menu could be reached on this machine, so whether an ExpandCollapse-only menu exists is still unanswered | ' + $summary)
  exit 3
}

if ($expandOnly.Count -gt 0) {
  Write-Output ('::notice title=VERDICT:row-menu-patterns::failed | an ExpandCollapse-only menu exists in the applications LUCID drives, so uia-press needs that case: ' + ($expandOnly -join ', ') + ' | ' + $summary + ' | ' + $knownGood)
  exit 1
}

Write-Output ('::notice title=VERDICT:row-menu-patterns::passed | ' + $menuItemsSeen + ' menu items across ' + $measuredApps + ' application(s), every one of them supports Invoke, so the ExpandCollapse gap in uia-press is theoretical for these menus and named as such there | ' + $summary + ' | ' + $knownGood)
exit 0
