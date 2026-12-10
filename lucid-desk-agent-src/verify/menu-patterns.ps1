<#
Does a real WinForms menu open by ExpandCollapse, and does it report Expanded?

uia-press.ps1 opens a menu by its Arabic name and says of itself that the press went through Invoke, so
ExpandCollapsePattern is not covered there. This row covers exactly that gap, on a menu this script draws
itself.

It used to look at the menus of the applications a runner image happens to ship. That was a design fault,
not a thin sample: Notepad and Explorer expose no menu items to UI Automation at all, so the row exited 3
on every image that did not happen to carry a menu-bearing application, and its scope depended on what a
machine installed. The Arabic press row already shows the right pattern - draw the thing under test - so
this row does the same: a Form with a MenuStrip, a real ToolStripMenuItem named in Arabic with a submenu
under it, opened by that name through the same reader, and ExpandCollapse driven on it.

Verdict:
  passed      the item supported ExpandCollapsePattern, Expand() moved it to Expanded, and the submenu
              item appeared in the tree afterwards
  failed      the item neither advertised nor yielded ExpandCollapsePattern (a real no, and the answer
              uia-press needs), or Expand() returned and the state did not become Expanded, or the
              submenu never appeared - each named in the notice, because a "no" here is worth more
              than a green
  not measured (exit 3) the window could not be drawn, or the reader could not see the menu it drew, or
              the host has no UI Automation, or the item advertised ExpandCollapsePattern and the read
              that would decide the question threw - an unreadable state is not a "no".

Asking for a pattern and reading its state are two different reads. The first version of this row caught
both in one try and wrote "no ExpandCollapsePattern" whichever one threw, which on the first Windows run
produced a json that contradicted itself: patterns [invoke,expandcollapse] beside "no ExpandCollapsePattern".
That is a measurement that could not be taken reported as a finding, so each read is now recorded on its
own and a throw goes to exit 3.

Exit: 0 passed, 1 failed, 3 not measured.
#>
[CmdletBinding()]
param([string]$OutDir = 'artifacts')

$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  $AE = [System.Windows.Automation.AutomationElement]
  $TS = [System.Windows.Automation.TreeScope]
  $EC = [System.Windows.Automation.ExpandCollapsePattern]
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

# Every element named exactly $Name under the window, read fresh each time: a UIA element read before the
# menu opened is stale after it opens, so nothing is cached across a press.
function Find-Named($h, $Name) {
  $root = $AE::FromHandle($h)
  $cond = New-Object System.Windows.Automation.PropertyCondition($AE::NameProperty, $Name)
  $found = $root.FindAll($TS::Descendants, $cond)
  $out = @()
  foreach ($el in $found) { $out += $el }
  $out
}

function Read-Menu($h) {
  $root = $AE::FromHandle($h)
  $cond = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::MenuItem)
  $found = $root.FindAll($TS::Descendants, $cond)
  $items = @()
  foreach ($el in $found) {
    $c = $el.Current
    # The element itself is kept: Read-Menu used to hand back only a summary object, and the caller then
    # called GetCurrentPattern on that summary - "PSCustomObject does not contain a method named
    # GetCurrentPattern" - which the old single try/catch reported as "no ExpandCollapsePattern". The
    # pattern was never missing; the reader was asking a record to behave like an element.
    $items += [pscustomobject]@{ name = [string]$c.Name; patterns = (Get-Patterns $el); kind = [string]$c.ControlType.ProgrammaticName; el = $el }
  }
  $items
}

$result = [ordered]@{
  drawn         = $false
  reader_sees   = 0
  item          = 'ملف'
  patterns      = @()
  expand_pattern = ''
  expand_state_before = ''
  expand_state_after  = ''
  submenu_after = $false
  invoked       = ''
  why           = ''
}

$form = $null
try {
  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'LUCID menu pattern check'
  $form.Width = 380
  $form.Height = 180
  $strip = New-Object System.Windows.Forms.MenuStrip
  $top = New-Object System.Windows.Forms.ToolStripMenuItem
  $top.Name = 'menuFile'
  $top.Text = 'ملف'
  $subA = New-Object System.Windows.Forms.ToolStripMenuItem
  $subA.Name = 'menuNew'
  $subA.Text = 'ملف-عنصر'
  $subB = New-Object System.Windows.Forms.ToolStripMenuItem
  $subB.Name = 'menuSave'
  $subB.Text = 'احفظ'
  [void]$top.DropDownItems.Add($subA)
  [void]$top.DropDownItems.Add($subB)
  [void]$strip.Items.Add($top)
  $form.MainMenuStrip = $strip
  [void]$form.Controls.Add($strip)
  $form.Show()
  # The row pumps its own message loop: nothing here runs on a UI thread someone else owns.
  for ($i = 0; $i -lt 20; $i++) {
    [System.Windows.Forms.Application]::DoEvents()
    Start-Sleep -Milliseconds 100
  }
  $h = $form.Handle
  $result.drawn = $true

  # The reader proves itself on this window before anything is concluded from it.
  $deadline = (Get-Date).AddSeconds(10)
  $items = @()
  while ((Get-Date) -lt $deadline) {
    $items = Read-Menu $h
    if ($items.Count -gt 0) { break }
    [System.Windows.Forms.Application]::DoEvents()
    Start-Sleep -Milliseconds 300
  }
  $result.reader_sees = $items.Count
  if ($items.Count -eq 0) {
    $result.why = 'the reader could not see a menu this script drew itself, so nothing about real menus could be concluded'
    Write-Output ('::notice title=VERDICT:row-menu-patterns::not measured | ' + $result.why + ' | drawn=true reader_sees=0')
    $dir = Join-Path (Split-Path -Parent $PSScriptRoot) $OutDir
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    [pscustomobject]$result | ConvertTo-Json -Depth 5 | Set-Content -Path (Join-Path $dir 'menu-patterns.json') -Encoding utf8
    $form.Close(); $form.Dispose()
    exit 3
  }

  $target = @($items | Where-Object { $_.name -eq $result.item })
  if ($target.Count -eq 0) {
    $names = ($items | ForEach-Object { $_.name }) -join ','
    $result.why = 'the menu this script drew has no item named ' + $result.item + ' in the tree it reads back (saw: ' + $names + ')'
    Write-Output ('::notice title=VERDICT:row-menu-patterns::failed | ' + $result.why)
    $dir = Join-Path (Split-Path -Parent $PSScriptRoot) $OutDir
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    [pscustomobject]$result | ConvertTo-Json -Depth 5 | Set-Content -Path (Join-Path $dir 'menu-patterns.json') -Encoding utf8
    $form.Close(); $form.Dispose()
    exit 1
  }
  $result.patterns = @($target[0].patterns)
  $advertised = ($result.patterns -contains 'expandcollapse')

  $dir = Join-Path (Split-Path -Parent $PSScriptRoot) $OutDir
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  function Save-Result { [pscustomobject]$result | ConvertTo-Json -Depth 5 | Set-Content -Path (Join-Path $dir 'menu-patterns.json') -Encoding utf8 }

  # ExpandCollapse, on the element found by its Arabic name, through the pattern rather than a keystroke.
  # Two reads, recorded separately: the pattern, then its state.
  $ecBefore = $null
  try {
    $ecBefore = $target[0].el.GetCurrentPattern($EC::Pattern)
    $result.expand_pattern = 'obtained'
  } catch {
    $result.expand_pattern = 'GetCurrentPattern threw: ' + $_.Exception.Message
  }
  if ($ecBefore) {
    try {
      $result.expand_state_before = [string]$ecBefore.Current.ExpandCollapseState
    } catch {
      $result.expand_state_before = 'state unreadable: ' + $_.Exception.Message
    }
  }

  if (-not $ecBefore) {
    if (-not $advertised) {
      # Both reads agree there is no ExpandCollapse here. That is the answer uia-press needs, and it is a
      # failure rather than a pass: the product cannot open this menu by name through ExpandCollapse.
      $result.why = 'the item named ' + $result.item + ' advertises ' + ($result.patterns -join '+') + ' and neither advertises nor yields ExpandCollapsePattern, so a menu can only be opened by Invoke'
      Save-Result
      Write-Output ('::notice title=VERDICT:row-menu-patterns::failed | ' + $result.why + ' | patterns=' + ($result.patterns -join ',') + ' | expand_pattern=' + $result.expand_pattern + ' | reader_sees=' + $result.reader_sees)
      $form.Close(); $form.Dispose()
      exit 1
    }
    # Advertised and not obtainable is a read that failed, not a no: say so and let the reader name it.
    $result.why = 'the item named ' + $result.item + ' advertises ExpandCollapsePattern and the read of it did not return a pattern (' + $result.expand_pattern + '), so whether it can be expanded is unmeasured'
    Save-Result
    Write-Output ('::notice title=VERDICT:row-menu-patterns::not measured | ' + $result.why + ' | patterns=' + ($result.patterns -join ',') + ' | reader_sees=' + $result.reader_sees)
    $form.Close(); $form.Dispose()
    exit 3
  }

  try {
    $ecBefore.Expand()
    $result.invoked = 'expandcollapse'
  } catch {
    $result.invoked = 'expandcollapse'
    $result.why = 'Expand() threw: ' + $_.Exception.Message
  }
  for ($i = 0; $i -lt 15; $i++) {
    [System.Windows.Forms.Application]::DoEvents()
    Start-Sleep -Milliseconds 100
  }

  # Read back from a fresh element: the one pressed is stale the moment the submenu opens.
  $after = Find-Named $h $result.item
  if ($after.Count -gt 0) {
    try {
      $ecAfter = $after[0].GetCurrentPattern($EC::Pattern)
      $result.expand_state_after = [string]$ecAfter.Current.ExpandCollapseState
    } catch {
      $result.expand_state_after = 'could not read the state back: ' + $_.Exception.Message
    }
  } else {
    $result.expand_state_after = 'the item was not in the tree after the press'
  }
  $sub = Find-Named $h 'ملف-عنصر'
  $result.submenu_after = ($sub.Count -gt 0)

  Save-Result

  $detail = 'patterns=' + ($result.patterns -join ',') + ' | expand_pattern=' + $result.expand_pattern + ' | state ' + $result.expand_state_before + ' -> ' + $result.expand_state_after + ' | submenu_visible=' + $result.submenu_after + ' | reader_sees=' + $result.reader_sees

  # A state we never read is not a state that came back wrong.
  $states = @('Collapsed', 'Expanded', 'PartiallyExpanded', 'LeafNode')
  if ($states -notcontains $result.expand_state_after) {
    $why = $(if ($result.why) { $result.why + '; ' } else { '' }) + 'the state after Expand() could not be read, so whether the menu expanded is unmeasured'
    Write-Output ('::notice title=VERDICT:row-menu-patterns::not measured | ' + $why + ' | ' + $detail)
    $form.Close(); $form.Dispose()
    exit 3
  }

  if ($result.expand_state_after -ne 'Expanded' -or -not $result.submenu_after) {
    $why = $(if ($result.why) { $result.why + '; ' } else { '' }) + 'Expand() returned and the menu did not end up Expanded with its submenu in the tree'
    Write-Output ('::notice title=VERDICT:row-menu-patterns::failed | ' + $why + ' | ' + $detail)
    $form.Close(); $form.Dispose()
    exit 1
  }

  Write-Output ('::notice title=VERDICT:row-menu-patterns::passed | a WinForms MenuStrip this row drew itself, its Arabic item opened by name through ExpandCollapsePattern, reporting Expanded, with the submenu in the tree afterwards - so uia-press may rely on ExpandCollapse for a menu, and its Invoke-only case is a choice rather than a limitation | ' + $detail)
  $form.Close(); $form.Dispose()
  exit 0
} catch {
  $result.why = 'could not draw the window: ' + $_.Exception.Message
  $dir = Join-Path (Split-Path -Parent $PSScriptRoot) $OutDir
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  try { [pscustomobject]$result | ConvertTo-Json -Depth 5 | Set-Content -Path (Join-Path $dir 'menu-patterns.json') -Encoding utf8 } catch { }
  Write-Output ('::notice title=VERDICT:row-menu-patterns::not measured | ' + $result.why)
  if ($form) { try { $form.Close(); $form.Dispose() } catch { } }
  exit 3
}
