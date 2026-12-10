# UI Automation: dump the control tree, invoke a control, or report the focused
# element (including whether it is a password field).
param(
  [string]$Mode = 'dump',
  [long]$Handle = 0,
  [int]$Max = 250,
  [string]$Name = '',
  [string]$AutomationId = '',
  [int]$Index = 0,
  [string]$TextFile = '',
  # The identity the caller recorded when it read the tree. Checked against the element found
  # here before anything is pressed, because the press happens at a different moment than the
  # dump and the list can change in between.
  [string]$ExpectAutomationId = '',
  [string]$ExpectControlType = '',
  [string]$ExpectRect = ''
)
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
  $AE = [System.Windows.Automation.AutomationElement]
  $TS = [System.Windows.Automation.TreeScope]

  function Describe($el) {
    $c = $el.Current
    $r = $c.BoundingRectangle
    # Only the control types that carry the pattern, so a page dump does not pay for it on every
    # paragraph and text node.
    $expand = ''
    $ct = $c.ControlType.ProgrammaticName -replace 'ControlType\.', ''
    if (@('MenuItem', 'ComboBox', 'SplitButton', 'TreeItem', 'Button') -contains $ct) {
      try {
        $ec = $el.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern)
        if ($ec) { $expand = [string]$ec.Current.ExpandCollapseState }
      } catch { }
    }
    @{
      name = $c.Name
      automationId = $c.AutomationId
      controlType = $ct
      expandState = $expand
      isPassword = [bool]$c.IsPassword
      enabled = [bool]$c.IsEnabled
      focused = [bool]$c.HasKeyboardFocus
      offscreen = [bool]$c.IsOffscreen
      x = [int]$r.X
      y = [int]$r.Y
      width = [int]$r.Width
      height = [int]$r.Height
    }
  }

  if ($Mode -eq 'focused') {
    $el = $AE::FocusedElement
    if ($null -eq $el) { @{ ok = $false; reason = 'no_focus' } | ConvertTo-Json -Compress; exit 0 }
    $d = Describe $el
    $value = ''
    try {
      $vp = $el.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
      if ($vp) { $value = $vp.Current.Value }
    } catch { }
    $d.value = $value
    $d.ok = $true
    $d | ConvertTo-Json -Compress
    exit 0
  }

  if ($Handle -ne 0) { $root = $AE::FromHandle([IntPtr]$Handle) } else { $root = $AE::RootElement }

  if ($Mode -eq 'dump') {
    $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
    $results = New-Object System.Collections.ArrayList
    $queue = New-Object System.Collections.Queue
    $queue.Enqueue($root)
    $guard = 0
    while ($queue.Count -gt 0 -and $results.Count -lt $Max -and $guard -lt 5000) {
      $guard++
      $node = $queue.Dequeue()
      try {
        $child = $walker.GetFirstChild($node)
        while ($null -ne $child -and $results.Count -lt $Max) {
          $null = $results.Add((Describe $child))
          $queue.Enqueue($child)
          $child = $walker.GetNextSibling($child)
        }
      } catch { }
    }
    @{ ok = $true; window = (Describe $root); elements = $results; truncated = ($results.Count -ge $Max) } | ConvertTo-Json -Compress -Depth 4
    exit 0
  }

  # find a target element
  $cond = $null
  if ($AutomationId) { $cond = New-Object System.Windows.Automation.PropertyCondition($AE::AutomationIdProperty, $AutomationId) }
  elseif ($Name) { $cond = New-Object System.Windows.Automation.PropertyCondition($AE::NameProperty, $Name) }
  if ($null -eq $cond) { @{ ok = $false; reason = 'no_selector' } | ConvertTo-Json -Compress; exit 0 }

  $found = $root.FindAll($TS::Descendants, $cond)
  if ($found.Count -eq 0) {
    @{ ok = $false; reason = 'not_found'; selector = $Name; automationId = $AutomationId } | ConvertTo-Json -Compress
    exit 0
  }
  # No clamping. An index either exists or the answer is that it does not: pressing the last
  # element because the index ran past the end is a different control than the one the caller
  # chose, and reporting that as success is the failure this whole path exists to prevent.
  if ($Index -lt 0 -or $Index -ge $found.Count) {
    @{ ok = $false; reason = 'index_out_of_range'; index = $Index; count = $found.Count; names = @($found | ForEach-Object { $_.Current.Name }) } | ConvertTo-Json -Compress -Depth 4
    exit 0
  }
  $el = $found[$Index]
  $d = Describe $el
  # The race guard. The element at this index now has to be the element the caller recorded
  # when it read the tree: same name, and the same automation id, control type and rectangle
  # where the caller supplied them. If it is not, nothing is pressed and the answer says what
  # is there instead.
  $want = @{}
  if ($Name) { $want.name = $Name }
  if ($ExpectAutomationId) { $want.automationId = $ExpectAutomationId }
  if ($ExpectControlType) { $want.controlType = $ExpectControlType }
  if ($ExpectRect) { $want.rect = $ExpectRect }
  $have = @{
    name = [string]$d.name
    automationId = [string]$d.automationId
    controlType = [string]$d.controlType
    rect = "$($d.x),$($d.y),$($d.width),$($d.height)"
  }
  $differs = @()
  foreach ($k in $want.Keys) {
    if ($have[$k] -ne [string]$want[$k]) { $differs += $k }
  }
  if ($differs.Count -gt 0) {
    @{ ok = $false; reason = 'tree_changed'; index = $Index; count = $found.Count; differs = $differs; expected = $want; found = $have } | ConvertTo-Json -Compress -Depth 5
    exit 0
  }

  if ($Mode -eq 'invoke') {
    $done = $false
    $how = ''
    try {
      $ip = $el.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
      if ($ip) { $ip.Invoke(); $done = $true; $how = 'invoke' }
    } catch { }
    if (-not $done) {
      try {
        $sp = $el.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern)
        if ($sp) { $sp.Select(); $done = $true; $how = 'select' }
      } catch { }
    }
    if (-not $done) {
      try {
        $tp = $el.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern)
        if ($tp) { $tp.Toggle(); $done = $true; $how = 'toggle' }
      } catch { }
    }
    # A menu is the most common named control on a Windows desktop and it opens with this
    # pattern, not with any of the three above. Without it "press the File menu" could not work.
    if (-not $done) {
      try {
        $ec = $el.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern)
        if ($ec) {
          if ($ec.Current.ExpandCollapseState -eq [System.Windows.Automation.ExpandCollapseState]::Collapsed) {
            $ec.Expand(); $how = 'expand'
          } else {
            $ec.Collapse(); $how = 'collapse'
          }
          $done = $true
        }
      } catch { }
    }
    $d = Describe $el
    $d.ok = $done
    $d.pressed = $how
    if (-not $done) { $d.reason = 'no_invoke_pattern' }
    $d | ConvertTo-Json -Compress
    exit 0
  }

  if ($Mode -eq 'setvalue') {
    $d = Describe $el
    if ($d.isPassword) { @{ ok = $false; reason = 'password_field' } | ConvertTo-Json -Compress; exit 0 }
    try {
      $vp = $el.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
      $value = [System.IO.File]::ReadAllText($TextFile, [System.Text.Encoding]::UTF8)
      $vp.SetValue($value)
      $d.ok = $true
    } catch {
      $d.ok = $false
      $d.reason = 'no_value_pattern'
    }
    $d | ConvertTo-Json -Compress
    exit 0
  }

  @{ ok = $false; reason = 'unknown_mode' } | ConvertTo-Json -Compress
} catch {
  @{ ok = $false; reason = 'uia_failed'; error = $_.Exception.Message } | ConvertTo-Json -Compress
  exit 1
}
