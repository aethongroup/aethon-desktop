# UI Automation: dump the control tree, invoke a control, or report the focused
# element (including whether it is a password field).
param(
  [string]$Mode = 'dump',
  [long]$Handle = 0,
  [int]$Max = 250,
  [string]$Name = '',
  [string]$AutomationId = '',
  [int]$Index = 0,
  [string]$TextFile = ''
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
    @{
      name = $c.Name
      automationId = $c.AutomationId
      controlType = $c.ControlType.ProgrammaticName -replace 'ControlType\.', ''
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
  if ($found.Count -eq 0) { @{ ok = $false; reason = 'not_found' } | ConvertTo-Json -Compress; exit 0 }
  $el = $found[[math]::Min($Index, $found.Count - 1)]

  if ($Mode -eq 'invoke') {
    $done = $false
    try {
      $ip = $el.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
      if ($ip) { $ip.Invoke(); $done = $true }
    } catch { }
    if (-not $done) {
      try {
        $sp = $el.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern)
        if ($sp) { $sp.Select(); $done = $true }
      } catch { }
    }
    if (-not $done) {
      try {
        $tp = $el.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern)
        if ($tp) { $tp.Toggle(); $done = $true }
      } catch { }
    }
    $d = Describe $el
    $d.ok = $done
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
