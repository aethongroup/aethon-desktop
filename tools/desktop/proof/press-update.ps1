<#
  Press the update control the app itself shows, and say which control was pressed.

  WHY THIS IS ITS OWN FILE. The press used to be a YAML step that sent ENTER to whatever had focus,
  knew one product's in-page card handles, and waited for one product's log sentence. Measured on
  2026-12-21, sweep run 50751625916: PRISM 1.0.144 offered 1.0.146 in its own card and the probe
  answered "no-control" because the card is #otaCard/#otaGo and its button says Install; LUCID's card
  was clicked and the run then waited for "verified; handing", a sentence LUCID never writes; CORTEX
  was never pressed at all, because its from-build keeps no update.log and the old step refused before
  pressing. Three products, one instrument, three blind spots.

  So: the handles each product actually ships live in update-controls.json beside this file, the node
  test beside that holds every entry to the product source which draws it, and this script presses
  what the page says is there. A native dialog is pressed by the name on its button, through UI
  Automation, not by hoping ENTER means Update now - the shared shell changed that default to Later on
  2026-12-18 (2022d1ac2), and a proof that presses the default button is a proof of whatever the
  default happens to be.

  TWO SURFACES, TWO ROWS. Some products offer the update twice: an in-page control and a native dialog.
  Pressing one is not a measurement of the other, so the caller says which surface this row is about with
  -PressMode. Al-Hayat Room is the first product where both exist and both are reachable by a person.
  In page mode the page press is only the first half when the shell confirms installs through its own dialog:
  Room's #doUpdate asks the shell for its confirmation, and the shell refuses an install its dialog did not
  authorize (main.js: update:apply calls checkForUpdate({quiet:false}), and armUpdate is a no-op kept for page
  compatibility). So page mode presses the page control and then the dialog that press raises, which is what a
  person does; dialog mode presses only the dialog the shell raises on its own. The row says which it was.

  WHAT IT DOES NOT DO. It does not decide whether the update happened. It presses, prints what the
  app and the page said, and exits 0. The version on disk is the verdict and the next step reads it.
  Exit 3 means nothing was pressed, and says what the page did offer.
#>
[CmdletBinding()]
param(
  [int]$Port = 9222,
  [int]$ProcessId = 0,
  [string]$Label = '',
  [string]$LogPath = '',
  [string]$AppExe = '',
  # The log's line count taken by the caller BEFORE it started the app. -1 means it was not given.
  [int]$LogBase = -1,
  # A ROW ABOUT WHAT A PERSON GETS ON THEIR FIRST LAUNCH MUST NOT FORCE THE CHECK. The cadence retry below
  # clears the check window and relaunches, which is right for a row that is about the press, and wrong for a
  # row that is about the app's own startup check: forcing the window makes the row measure the harness.
  [switch]$NoCadenceRetry,
  [int]$WaitOfferSeconds = 120,
  [int]$WaitHandoffSeconds = 300,
  [string]$ControlsPath = '',
  # Which surface to press. A product can offer two: an in-page control and a native dialog, and pressing
  # one is not a measurement of the other. auto is what every row did before this parameter existed: the
  # native dialog first, then the page. page presses only the in-page control and refuses rather than
  # falling back, so a page row cannot quietly become a dialog row. dialog presses only the dialog.
  # 'keyboard' joined this set on 2026-12-23. The walk below landed on 2026-12-22 without it, so a row that
  # asked for -PressMode keyboard was refused by PowerShell's own parameter check (exit 1, "does not belong to
  # the set") before a single line of the walk ran: run 51198331576 spent a row and three minutes on that.
  [ValidateSet('auto','page','dialog','later','keyboard')][string]$PressMode = 'auto'
)

$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $ControlsPath) { $ControlsPath = Join-Path $here 'update-controls.json' }
if (-not (Test-Path -LiteralPath $ControlsPath)) {
  Write-Host "COULD-NOT-PRESS: the control table is missing at $ControlsPath, so this run does not know where any product's update offer lives."
  exit 3
}

# ---- the app's own log, found by looking rather than by predicting its directory ------------------
function Find-UpdateLog {
  param([string]$preferred)
  if ($preferred -and (Test-Path -LiteralPath $preferred)) { return $preferred }
  $found = Get-ChildItem $env:APPDATA -Filter 'update.log' -Recurse -File -ErrorAction SilentlyContinue |
           Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($found) { return $found.FullName }
  return ''
}
function Set-LogEnv([string]$path) {
  if (-not $path) { return }
  "UPDATELOG=$path" | Out-File -FilePath $env:GITHUB_ENV -Append
  $dir = Split-Path (Split-Path $path -Parent) -Leaf
  if ($dir) { "LABELFOUND=$dir" | Out-File -FilePath $env:GITHUB_ENV -Append }
}
function Read-LogTail([string]$path, [int]$lines = 40) {
  if (-not $path -or -not (Test-Path -LiteralPath $path)) { return @() }
  return @(Get-Content -LiteralPath $path -ErrorAction SilentlyContinue | Select-Object -Last $lines)
}
function Log-Says([string]$path, [string]$pattern) {
  if (-not $path -or -not (Test-Path -LiteralPath $path)) { return $false }
  try { return [bool](Select-String -LiteralPath $path -Pattern $pattern -Quiet -ErrorAction SilentlyContinue) } catch { return $false }
}

# THIS LAUNCH'S LINES ONLY. The log is one file across every instance the row starts, and this row starts two:
# the a11y step launches the app, reads it and kills it, and the press step launches its own. Reading the whole
# file made the press step quote the a11y instance's offer as if it were its own, and made a retry fire on the
# harness's own second launch (run 51297582151, 2026-12-23: "start IDENT" at 09:27:02.602 was pid 4788 being
# launched by the press step, not the app relaunching). So the count of lines already there when this step starts
# is the baseline, and everything below reads only what came after it.
$script:logBase = -1
function Get-NewLogLines([string]$path) {
  if (-not $path -or -not (Test-Path -LiteralPath $path)) { return @() }
  try {
    $all = @(Get-Content -LiteralPath $path)
    if ($script:logBase -lt 0) { return $all }
    if ($all.Count -le $script:logBase) { return @() }
    return @($all[$script:logBase..($all.Count - 1)])
  } catch { return @() }
}

# The line itself, not a yes/no, so the log can quote what the app actually said about the offer.
function Log-OfferLine([string]$path, [string]$pattern) {
  if (-not $path -or -not (Test-Path -LiteralPath $path)) { return $null }
  try {
    foreach ($line in (Get-NewLogLines $path)) { if ($line -match $pattern) { return ([string]$line).Trim() } }
    return $null
  } catch { return $null }
}

# A SKIPPED CHECK MEASURED NOTHING, AND IT IS NOT "NO OFFER". The app's own log distinguishes them: the cadence
# refuses inside a four-hour window and says so ("the check was skipped (checked-recently), so nothing was
# measured this launch"), while a check that ran and found nothing writes the feed line instead. On 2026-12-23
# Room 1.5.80 -> 1.5.81 came back with the first and the row could only say "no update control this proof can
# press", which reads like a product that will not offer. Main's rule: a row may report not-measured only with a
# reason it read from the app's own log at that run.
function Test-CheckSkipped([string]$path) {
  if (-not $path -or -not (Test-Path -LiteralPath $path)) { return $false }
  try { foreach ($line in (Get-NewLogLines $path)) { if ($line -match 'the check was skipped \(') { return $true } }; return $false } catch { return $false }
}

# AN OFFER THAT A RESTART SWALLOWED. Some builds write the offer and then start again a few seconds later, and the
# instance that is left never offers again. Measured 2026-12-23 on three products in one morning: FORGE 1.0.57
# (offer 08:53:56.016Z, start 08:53:58.513Z, and again 08:25:55.969Z / 08:25:58.441Z) and IDENT 2.2.86 (offer
# 09:26:59.338Z, start 09:27:02.602Z). The row then sees no control and would call it "no offer", which is wrong:
# the app did offer. This is the same class as the cadence skip - a fact in the app's own log that says the launch
# being measured is not a launch that could have shown the control - and it gets the same answer: one fresh launch.
function Test-OfferLostToRestart([string]$path) {
  if (-not $path -or -not (Test-Path -LiteralPath $path)) { return $false }
  try {
    $lines = @(Get-NewLogLines $path)
    $lastOffer = -1
    for ($i = 0; $i -lt $lines.Count; $i++) { if ($lines[$i] -match '\boffering ') { $lastOffer = $i } }
    if ($lastOffer -lt 0) { return $false }
    for ($j = $lastOffer + 1; $j -lt $lines.Count; $j++) { if ($lines[$j] -match '\bstart ') { return $true } }
    return $false
  } catch { return $false }
}

# The cadence state the shell keeps: <userData>\update-check.json, holding lastCheckAt. A launch inside the
# window never asks, so the row would measure the window rather than the updater. Clearing it and relaunching
# makes the launch this row measures a launch that actually asks - the same thing a person gets on their first
# launch of the day. What was removed and why is printed, so the row cannot be read as having measured a launch
# that stayed inside the cadence.
function Restart-ForFreshCheck {
  param([int]$port, [string]$exe, [string]$logPath, [int]$processId, [string]$why = 'the check was skipped')
  $dir = if ($logPath) { Split-Path -Parent $logPath } else { '' }
  $state = if ($dir) { Join-Path $dir 'update-check.json' } else { '' }
  Write-Host ('this launch is not one that could have shown the control: ' + $why)
  if ($state -and (Test-Path -LiteralPath $state)) {
    try { Remove-Item -LiteralPath $state -Force; Write-Host ('removed ' + $state + ' and relaunching, so the launch this row measures actually asks the feed') }
    catch { Write-Host ('COULD-NOT-PRESS: the cadence state at ' + $state + ' could not be removed (' + $_.Exception.Message + '), so this row cannot get a launch that asks'); return $null }
  } else {
    Write-Host 'no update-check.json was found to remove, so this row cannot get a launch that asks the feed'
    return $null
  }
  if (-not $exe -or -not (Test-Path -LiteralPath $exe)) {
    Write-Host ('COULD-NOT-PRESS: no app executable was given to relaunch (' + $exe + '), so this row cannot get a launch that asks')
    return $null
  }
  try { if ($processId) { Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue } } catch { }
  Start-Sleep -Seconds 3
  $p = Start-Process -FilePath $exe -ArgumentList ('--remote-debugging-port=' + $port) -PassThru
  Write-Host ('relaunched pid ' + $p.Id + ' with a fresh check window')
  Start-Sleep -Seconds 3
  return $p.Id
}

# ---- the page, over the debugging port ------------------------------------------------------------
$script:sock = $null
function Connect-Page {
  param([int]$port, [int]$seconds = 45)
  $end = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $end) {
    $targets = $null
    try { $targets = Invoke-RestMethod "http://127.0.0.1:$port/json" -TimeoutSec 3 } catch { $targets = $null }
    $page = $null
    # THE SPLASH IS NOT THE APP. A desktop build opens on its own splash - a data: URL with no controls - and
    # navigates to the app a moment later. Taking the first page target means reading the splash for the whole
    # wait and reporting "no update control this proof can press" about a page that was never the app.
    # Measured 2026-12-23 on run 51281462289: the a11y step attached to 'IDENT' at http://127.0.0.1:3737/?shell=1
    # at 08:00:04 and found #aethonOtaCard, and the press step attached to 'splash-input' at data:text/html at
    # 08:00:09 and found nothing for 120 s. So a data: target is skipped and the wait continues for a real page.
    if ($targets) {
      $page = @($targets | Where-Object {
        $_.type -eq 'page' -and $_.webSocketDebuggerUrl -and -not ([string]$_.url).StartsWith('data:')
      }) | Select-Object -First 1
    }
    if ($page) {
      $s = New-Object System.Net.WebSockets.ClientWebSocket
      try {
        $s.ConnectAsync([Uri]$page.webSocketDebuggerUrl, [Threading.CancellationToken]::None).Wait(15000) | Out-Null
        $script:sock = $s
        $script:cdpId = 0
        Write-Host ("page: attached to '" + $page.title + "' at " + $page.url)
        return $true
      } catch { Write-Host ("page: could not open the debugging socket: " + $_.Exception.Message) }
    }
    Start-Sleep -Seconds 2
  }
  return $false
}
function Invoke-Page([string]$expr, [int]$timeoutMs = 20000) {
  if (-not $script:sock) { return $null }
  try {
    $msg = @{ id = 1; method = 'Runtime.evaluate'; params = @{ expression = $expr; returnByValue = $true; awaitPromise = $false } } | ConvertTo-Json -Compress -Depth 6
    $bytes = [Text.Encoding]::UTF8.GetBytes($msg)
    $seg = New-Object 'System.ArraySegment[byte]' -ArgumentList @(,$bytes)
    $script:sock.SendAsync($seg, [Net.WebSockets.WebSocketMessageType]::Text, $true, [Threading.CancellationToken]::None).Wait(8000) | Out-Null
    $buf = New-Object byte[] 262144
    $rseg = New-Object 'System.ArraySegment[byte]' -ArgumentList @(,$buf)
    $t = $script:sock.ReceiveAsync($rseg, [Threading.CancellationToken]::None)
    if (-not $t.Wait($timeoutMs)) { return $null }
    $reply = [Text.Encoding]::UTF8.GetString($buf, 0, $t.Result.Count)
    try { return ($reply | ConvertFrom-Json).result.result.value } catch { return $reply }
  } catch { Write-Host ("page: " + $_.Exception.Message); return $null }
}

function Send-Cdp([string]$method, $params, [int]$timeoutMs = 15000) {
  # Runtime.evaluate is enough for reading a page; a keyboard is not. Tab and Enter have to be real input events,
  # because Chromium moves focus and activates controls only for trusted ones - a synthetic KeyboardEvent
  # dispatched from script moves nothing, which is exactly the difference this proof is about.
  if (-not $script:sock) { return $null }
  $script:cdpId = 1 + [int]$script:cdpId
  try {
    $msg = @{ id = $script:cdpId; method = $method; params = $params } | ConvertTo-Json -Compress -Depth 8
    $bytes = [Text.Encoding]::UTF8.GetBytes($msg)
    $seg = New-Object 'System.ArraySegment[byte]' -ArgumentList @(,$bytes)
    $script:sock.SendAsync($seg, [Net.WebSockets.WebSocketMessageType]::Text, $true, [Threading.CancellationToken]::None).Wait(8000) | Out-Null
    $buf = New-Object byte[] 262144
    $rseg = New-Object 'System.ArraySegment[byte]' -ArgumentList @(,$buf)
    $t = $script:sock.ReceiveAsync($rseg, [Threading.CancellationToken]::None)
    if (-not $t.Wait($timeoutMs)) { return $null }
    return ([Text.Encoding]::UTF8.GetString($buf, 0, $t.Result.Count) | ConvertFrom-Json)
  } catch { Write-Host ("page: " + $method + " failed: " + $_.Exception.Message); return $null }
}

function Press-ByKeyboard {
  # THE WAY A PERSON WITHOUT A MOUSE DOES IT. A proof that presses a control by selector has proved that the
  # control exists and that a click on it works; it has not proved that a screen reader or a keyboard-only person
  # can reach it. This walks the real tab order with real Tab key events, stops when the shipped control has
  # focus, says what a person would hear, and fires it with Enter rather than a synthetic click. If Tab never
  # reaches it, that is the finding: a focusable node the tab order skips is not reachable.
  param([string]$Selector, [int]$Ceiling = 400)
  if (-not $script:sock) { Write-Host 'keyboard: no page connection, so the tab order cannot be walked'; return $null }
  $hitExpr = @"
(() => {
  const t = document.querySelector('$Selector');
  const a = document.activeElement;
  const hit = !!t && !!a && (a === t || t.contains(a) || a.contains(t));
  const label = a ? (a.getAttribute('aria-label') || (a.innerText || a.value || '').trim().slice(0, 80)) : '';
  const role = a ? (a.getAttribute('role') || a.tagName.toLowerCase()) : '';
  const dis = a ? (a.disabled === true || a.getAttribute('aria-disabled') === 'true') : false;
  const node = a ? ((a.tagName || '').toLowerCase() + '#' + (a.id || '') + '[' + role + ']') : 'none';
  return JSON.stringify({ hit: hit, id: a ? (a.id || '') : '', label: label, role: role, disabled: dis, node: node });
})()
"@
  Send-Cdp 'Runtime.evaluate' @{ expression = 'try { document.activeElement && document.activeElement.blur(); } catch (e) {} window.scrollTo(0,0); document.body.focus(); 1'; returnByValue = $true } | Out-Null
  Start-Sleep -Milliseconds 300
  # THE STOPPING RULE IS A CYCLE, NOT A COUNT. A fixed number of tabs is a guess about how long the tab order is,
  # and a page with more focusables than the guess reports NOT REACHABLE about a control that is perfectly
  # reachable - a false finding, which is worse than no measurement. So: stop when the control has focus, or when
  # focus comes back to the node it started on, which is the tab order having gone all the way round. The ceiling
  # is only a runaway guard, and reaching it is reported as a runaway, never as unreachable.
  $startNode = ''
  $first = Invoke-Page '(() => { const a = document.activeElement; return a ? ((a.tagName||"").toLowerCase() + "#" + (a.id||"") + "[" + (a.getAttribute("role") || a.tagName.toLowerCase()) + "]") : "none"; })()'
  if ($first) { $startNode = [string]$first }
  Write-Host ("keyboard: starting from '" + $startNode + "' and tabbing until the control or the order comes round")
  for ($i = 1; $i -le $Ceiling; $i++) {
    Send-Cdp 'Input.dispatchKeyEvent' @{ type = 'rawKeyDown'; windowsVirtualKeyCode = 9; nativeVirtualKeyCode = 9; key = 'Tab'; code = 'Tab' } | Out-Null
    Send-Cdp 'Input.dispatchKeyEvent' @{ type = 'keyUp'; windowsVirtualKeyCode = 9; nativeVirtualKeyCode = 9; key = 'Tab'; code = 'Tab' } | Out-Null
    Start-Sleep -Milliseconds 150
    $raw = Invoke-Page $hitExpr
    if (-not $raw) { continue }
    try { $info = $raw | ConvertFrom-Json } catch { continue }
    Write-Host ("keyboard: tab {0} -> '{1}' role '{2}' name '{3}'{4}" -f $i, $info.node, $info.role, $info.label, $(if ($info.disabled) { ' (disabled)' } else { '' }))
    if ($i -gt 1 -and $info.node -and $info.node -eq $startNode) {
      Write-Host ("keyboard: the tab order came back to '" + $startNode + "' after " + $i + " tab(s) without reaching " + $Selector + ", so the control is genuinely not in it")
      return @{ pressed = $false; tabs = $i; label = ''; why = 'unreachable' }
    }
    if ($info.hit) {
      if ($info.disabled) { Write-Host ("keyboard: the control took focus at tab {0} but is disabled, so Enter would do nothing" -f $i); return @{ pressed = $false; tabs = $i; label = $info.label; why = 'disabled' } }
      Write-Host ("keyboard: the shipped control has focus after {0} tab(s); a person would hear '{1}'" -f $i, $info.label)
      Send-Cdp 'Input.dispatchKeyEvent' @{ type = 'rawKeyDown'; windowsVirtualKeyCode = 13; nativeVirtualKeyCode = 13; key = 'Enter'; code = 'Enter'; text = "`r" } | Out-Null
      Send-Cdp 'Input.dispatchKeyEvent' @{ type = 'char'; text = "`r"; key = 'Enter' } | Out-Null
      Send-Cdp 'Input.dispatchKeyEvent' @{ type = 'keyUp'; windowsVirtualKeyCode = 13; nativeVirtualKeyCode = 13; key = 'Enter'; code = 'Enter' } | Out-Null
      return @{ pressed = $true; tabs = $i; label = $info.label; why = 'enter' }
    }
  }
  Write-Host ("keyboard: RUNAWAY - {0} Tab(s) and focus had not come back round to '{1}', so the walk was stopped. That is not a verdict about whether {2} is reachable; a tab order this long is itself worth looking at." -f $Ceiling, $startNode, $Selector)
  return @{ pressed = $false; tabs = $Ceiling; label = ''; why = 'runaway' }
}

$spec = Get-Content -Raw -LiteralPath $ControlsPath | ConvertFrom-Json
$specJs = @{
  controls          = @($spec.controls | ForEach-Object { @{ product = $_.product; selector = $_.selector } })
  bridges           = @($spec.bridges | ForEach-Object { @{ product = $_.product; global = $_.global } })
  genericText       = [string]$spec.genericText
  genericContainers = [string]$spec.genericContainers
} | ConvertTo-Json -Depth 6 -Compress

$pressTemplate = @'
(() => {
  const spec = __SPEC__;
  const vis = e => !!e && (e.offsetParent !== null || e.getClientRects().length > 0);
  const out = { bridges: [], pressed: null, containers: [], buttons: [] };
  const has = (path) => { try { return path.split('.').reduce((o,k) => (o == null ? o : o[k]), window) ? 'present' : 'absent'; } catch (e) { return 'absent'; } };
  for (const b of spec.bridges) out.bridges.push(b.product + ' ' + b.global + '=' + has(b.global));
  for (const c of spec.controls) {
    let el = null;
    try { el = document.querySelector(c.selector); } catch (e) { el = null; }
    if (vis(el)) {
      out.pressed = { by: c.selector, product: c.product, text: (el.innerText || el.value || '').trim().slice(0, 40) };
      el.click();
      return JSON.stringify(out);
    }
  }
  const want = new RegExp(spec.genericText, 'i');
  const conts = Array.from(document.querySelectorAll(spec.genericContainers)).filter(vis);
  for (const c of conts) {
    const name = (c.id ? '#' + c.id : '') + (typeof c.className === 'string' && c.className.trim() ? '.' + c.className.trim().split(/\s+/).join('.') : '');
    out.containers.push(name.slice(0, 60));
    const cands = Array.from(c.querySelectorAll('button,[role=button],a,input[type=button],input[type=submit]')).filter(vis);
    for (const el of cands) {
      const t = (el.innerText || el.value || '').trim();
      if (want.test(t)) {
        out.pressed = { by: 'generic:' + name.slice(0, 40), product: 'unlisted', text: t.slice(0, 40) };
        el.click();
        return JSON.stringify(out);
      }
    }
  }
  out.buttons = Array.from(document.querySelectorAll('button,[role=button],input[type=button],input[type=submit]')).filter(vis)
    .map(e => (e.innerText || e.value || '').trim()).filter(Boolean).slice(0, 25);
  return JSON.stringify(out);
})()
'@
$pressExpr = $pressTemplate.Replace('__SPEC__', $specJs)

$diagExpr = @'
(() => {
  const o = { href: '', otaLog: null, otaState: null };
  try { o.href = location.href; } catch (e) {}
  try { if (window.__lucidOtaLog) o.otaLog = window.__lucidOtaLog.slice(-10); } catch (e) {}
  try { if (window.__aethonOtaLog) o.otaLog = window.__aethonOtaLog.slice(-10); } catch (e) {}
  try { if (window.__otaCard) o.otaState = 'card-present'; } catch (e) {}
  return JSON.stringify(o);
})()
'@

function Press-Page {
  $raw = Invoke-Page $pressExpr
  if (-not $raw) { Write-Host 'page: no answer to the press question'; return $null }
  Write-Host ("page said: " + $raw)
  try { return $raw | ConvertFrom-Json } catch { return $null }
}

# ---- a native dialog, pressed by the name on its button --------------------------------------------
function Press-Dialog {
  param([int]$procId, [string]$Names = '^(Update now|Open the download|تحديث الآن|تحديث|Install|Install update)$')
  if (-not $procId) { return $false }
  try { Add-Type -AssemblyName UIAutomationClient -ErrorAction Stop } catch { Write-Host ("dialog: UI Automation unavailable here (" + $_.Exception.Message + "); a native offer cannot be pressed by name"); return $false }
  try { Add-Type -AssemblyName UIAutomationTypes -ErrorAction Stop } catch {}
  $AE = [System.Windows.Automation.AutomationElement]
  # Every button this process owns, wherever it is in the tree. The first version of this searched only
  # the root's top-level children, and on run 50755982948 it found no window with buttons for FERRY while
  # the app's own log said it had offered the update - Electron's message box is owned by the app window,
  # not a sibling of it. Searching the whole desktop restricted to this process id costs one walk and
  # cannot press anyone else's button.
  $byPid = New-Object System.Windows.Automation.PropertyCondition($AE::ProcessIdProperty, $procId)
  $byButton = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)
  $both = New-Object System.Windows.Automation.AndCondition($byPid, $byButton)
  $btns = $AE::RootElement.FindAll([System.Windows.Automation.TreeScope]::Descendants, $both)
  if (-not $btns -or $btns.Count -eq 0) { return $false }
  $names = @()
  foreach ($b in $btns) { $names += [string]$b.Current.Name }
  Write-Host ("dialog: this app's buttons: " + ($names -join ' | '))
  foreach ($b in $btns) {
    $n = [string]$b.Current.Name
    if ($n -match $Names) {
      $pat = $null
      if ($b.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$pat)) {
        $pat.Invoke()
        Write-Host ("dialog: pressed '" + $n + "'")
        return $true
      }
    }
  }
  return $false
}

# A dialog's button, without .NET UI Automation. PowerShell 7 runs on .NET Core, where
# Add-Type -AssemblyName UIAutomationClient is not guaranteed to resolve, and on run 50759952056 FERRY's
# offer was a native dialog that the UIA pass never reached. Every Windows message box and TaskDialog is
# a window of class #32770 whose buttons are child windows of class Button, and BM_CLICK on the one whose
# text says Update now is the same press a person makes. This is the fallback, and it says which it used.
$win32Ready = $false
try {
  Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public class ProofDialog {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h, EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  static string Text(IntPtr h) { var b = new StringBuilder(512); GetWindowText(h, b, 512); return b.ToString(); }
  static string Cls(IntPtr h) { var b = new StringBuilder(128); GetClassName(h, b, 128); return b.ToString(); }
  public static List<string[]> Buttons(uint pid) {
    var outp = new List<string[]>();
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      if (p != pid) return true;
      EnumChildWindows(h, (c, l2) => {
        if (Cls(c) == "Button") {
          var t = Text(c);
          if (!string.IsNullOrEmpty(t)) outp.Add(new string[] { c.ToInt64().ToString(), t, Text(h), Cls(h) });
        }
        return true;
      }, IntPtr.Zero);
      return true;
    }, IntPtr.Zero);
    return outp;
  }
  // The same list, but every window on the desktop and the process each belongs to. A dialog is not
  // always owned by the process the proof launched: an app that hands off to a second instance, or a
  // helper process, puts the box somewhere else, and a pid filter then reports "no dialog" about a
  // dialog that is on the screen (run 50760074365, FERRY).
  public static List<string[]> AllButtons() {
    var outp = new List<string[]>();
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      EnumChildWindows(h, (c, l2) => {
        if (Cls(c) == "Button") {
          var t = Text(c);
          if (!string.IsNullOrEmpty(t)) outp.Add(new string[] { c.ToInt64().ToString(), t, Text(h), Cls(h), p.ToString() });
        }
        return true;
      }, IntPtr.Zero);
      return true;
    }, IntPtr.Zero);
    return outp;
  }
  public static List<string[]> Windows() {
    var outp = new List<string[]>();
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      var t = Text(h); var c = Cls(h);
      if (!string.IsNullOrEmpty(t) || c == "#32770") outp.Add(new string[] { t, c, p.ToString() });
      return true;
    }, IntPtr.Zero);
    return outp;
  }
  public static bool Click(long handle) {
    SendMessage(new IntPtr(handle), 0x00F5, IntPtr.Zero, IntPtr.Zero);
    return true;
  }
  // The window that carries a given word, either in its own title or in any child's text. Chromium's task
  // dialog can report its two buttons as one control whose text is both labels run together ("Update
  // nowLater"), and then no name matches a single button - so the caller needs the window itself in order
  // to give the dialog the answer through its own default button.
  public static long Find(uint pid, string needle) {
    long found = 0;
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      if (p != pid) return true;
      bool hit = Text(h).IndexOf(needle, StringComparison.OrdinalIgnoreCase) >= 0;
      if (!hit) {
        EnumChildWindows(h, (c, l2) => {
          if (Text(c).IndexOf(needle, StringComparison.OrdinalIgnoreCase) >= 0) hit = true;
          return true;
        }, IntPtr.Zero);
      }
      if (hit) { found = h.ToInt64(); return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  public static bool Focus(long h) { return SetForegroundWindow(new IntPtr(h)); }
  // Geometry and children, for a control that reports both labels run together: the answers are its children,
  // and if they cannot be named the click has to be given by rectangle and verified by a download.
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint f, uint dx, uint dy, uint d, UIntPtr e);
  public static int[] Rect(long handle) {
    RECT r;
    if (!GetWindowRect(new IntPtr(handle), out r)) return null;
    return new int[] { r.Left, r.Top, r.Right, r.Bottom };
  }
  public static void ClickAt(int x, int y) {
    SetCursorPos(x, y);
    System.Threading.Thread.Sleep(200);
    mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero);
    System.Threading.Thread.Sleep(80);
    mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero);
  }
  public static List<string[]> Children(long parent) {
    var outp = new List<string[]>();
    EnumChildWindows(new IntPtr(parent), (c, l) => {
      outp.Add(new string[] { c.ToInt64().ToString(), Text(c), Cls(c) });
      return true;
    }, IntPtr.Zero);
    return outp;
  }
  public static long ButtonChild(long window) {
    long found = 0;
    EnumChildWindows(new IntPtr(window), (c, l) => {
      if (found == 0 && Cls(c) == "Button") found = c.ToInt64();
      return true;
    }, IntPtr.Zero);
    return found;
  }
}
"@ -ErrorAction Stop
  $win32Ready = $true
} catch {
  Write-Host ("dialog: the Win32 fallback could not be compiled here (" + $_.Exception.Message + ")")
}
function Say-Once {
  param([string]$key, [string]$message)
  if (-not $script:saidOnce) { $script:saidOnce = @{} }
  if ($script:saidOnce.ContainsKey($key)) { return }
  $script:saidOnce[$key] = $true
  Write-Host $message
}

function Press-DialogUia {
  # Press an answer by the name the dialog itself gives it. Windows draws the task dialog's buttons as
  # CCPushButton panes; the classic enumeration has reported them run together ("Update nowLater"), which no
  # name matches, while UI Automation names them separately and hands out InvokePattern. Read run 51134874905:
  # "ControlType.Pane name 'Update now'" and "ControlType.Pane name 'Later'", both focusable.
  #
  # This function says WHY it failed, every time. Its first version had a bare catch around the whole body, so
  # a throw inside it looked exactly like "no dialog here" and cost two runs to notice.
  param([int]$procId, [string]$Names = '^(Update now|Open the download)$')
  try {
    Add-Type -AssemblyName UIAutomationClient -ErrorAction Stop
    Add-Type -AssemblyName UIAutomationTypes -ErrorAction Stop
  } catch {
    Say-Once 'uiaUnavailable' ("dialog (uia): unavailable in this session (" + $_.Exception.Message + "); the press falls back to the classic API")
    return $false
  }
  $h = [ProofDialog]::Find([uint32]$procId, 'Later')
  if (-not $h) {
    Say-Once 'uiaNoWindow' ("dialog (uia): no window of pid " + $procId + " carries 'Later', so this dialog is not owned by the process the run launched")
    return $false
  }
  $root = $null
  try { $root = [System.Windows.Automation.AutomationElement]::FromHandle([IntPtr]$h) }
  catch { Say-Once 'uiaRoot' ("dialog (uia): could not attach to the dialog window (" + $_.Exception.Message + ")"); return $false }
  if (-not $root) { Say-Once 'uiaRootNil' 'dialog (uia): the dialog window has no automation element'; return $false }

  # Ask for each answer by name directly. A property condition is one call and does not depend on walking a
  # tree whose shape differs between a quiet launch and a page-raised offer.
  $wanted = @('Update now', 'Open the download', 'Later')
  $seen = @()
  foreach ($want in $wanted) {
    if ($want -notmatch $Names) { continue }
    $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, $want)
    $el = $null
    try { $el = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond) }
    catch { Say-Once 'uiaFind' ("dialog (uia): the search for '" + $want + "' threw (" + $_.Exception.Message + ")"); continue }
    if (-not $el) { continue }
    $seen += $want
    $pat = $null
    try {
      if ($el.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$pat)) {
        $pat.Invoke()
        Write-Host ("dialog (uia): pressed '" + $want + "' by name")
        return $true
      }
    } catch { Write-Host ("dialog (uia): '" + $want + "' has an invoke pattern that threw (" + $_.Exception.Message + ")") }
    try {
      if ($el.TryGetCurrentPattern([System.Windows.Automation.LegacyIAccessiblePattern]::Pattern, [ref]$pat)) {
        $pat.DoDefaultAction()
        Write-Host ("dialog (uia): pressed '" + $want + "' by its default action")
        return $true
      }
    } catch { Write-Host ("dialog (uia): '" + $want + "' has a legacy action that threw (" + $_.Exception.Message + ")") }
    try {
      $r = $el.Current.BoundingRectangle
      if ($r -and $r.Width -gt 0) {
        # A click on a rectangle is not a press until the app answers it. A reader of a green row must be able
        # to trust that "pressed" means "the app started downloading", because a rectangle can land on nothing,
        # on a disabled control, or on the other answer - and a row that then says "did not reach 1.5.75"
        # blames the product for a click that missed.
        $before = 0
        if ($LogPath -and (Test-Path -LiteralPath $LogPath)) { $before = @(Select-String -LiteralPath $LogPath -Pattern 'downloading ' -ErrorAction SilentlyContinue).Count }
        [ProofDialog]::ClickAt([int]($r.Left + $r.Width / 2), [int]($r.Top + $r.Height / 2))
        $answered = $false
        for ($w = 0; $w -lt 8; $w++) {
          Start-Sleep -Seconds 1
          $after = 0
          if ($LogPath -and (Test-Path -LiteralPath $LogPath)) { $after = @(Select-String -LiteralPath $LogPath -Pattern 'downloading ' -ErrorAction SilentlyContinue).Count }
          if ($after -gt $before) { $answered = $true; break }
        }
        if ($answered) {
          Write-Host ("dialog (uia): pressed '" + $want + "' by its rectangle (verified: a download started)")
          return $true
        }
        Write-Host ("dialog (uia): clicked the rectangle of '" + $want + "' and NO download started within 8s, so that was not a press - trying the next way")
        continue
      }
    } catch {
      # The rectangle read can fail on an element that went away between find and read. It is one attempt out of
      # several, so it does not end the search - but it is never silent.
      Say-Once ('uiaRect' + $want) ("dialog (uia): could not read the rectangle of '" + $want + "' (" + $_.Exception.Message + ")")
    }
  }
  Say-Once 'uiaNoName' ("dialog (uia): the dialog answered to none of the names; found: " + ($(if ($seen.Count) { $seen -join ', ' } else { 'none of them' })))
  return $false
}

function Press-AggregatedDialog {
  # Chromium's task dialog can report its two buttons as ONE control whose text is "Update nowLater", so no
  # name matches and the named press never fires (run 51126452543: 30 rounds of "buttons: Update nowLater"
  # and nothing pressed). The answer then has to be given by geometry - but geometry alone is not evidence
  # about which half is which, so a click is only accepted once a download starts, which only Update now
  # does. Later writes a dismissal and starts nothing, so a wrong half is caught and the other one tried.
  param([int]$procId)
  if (-not $win32Ready) { return $null }
  for ($t = 0; $t -lt 2; $t++) {
    $h = [ProofDialog]::Find([uint32]$procId, 'Update')
    if (-not $h) {
      if (-not $script:aggWhy) { $script:aggWhy = $true; Write-Host ("dialog (aggregated): no window of pid " + $procId + " carries 'Update', so there is nothing here to click") }
      return $null
    }
    [ProofDialog]::Focus([long]$h) | Out-Null
    Start-Sleep -Milliseconds 500
    $b = [ProofDialog]::ButtonChild($h)
    $r = if ($b) { [ProofDialog]::Rect($b) } else { [ProofDialog]::Rect($h) }
    if (-not $r) { return $null }
    $y = [int](($r[1] + $r[3]) / 2)
    foreach ($frac in @(0.25, 0.75)) {
      $x = [int]($r[0] + ($r[2] - $r[0]) * $frac)
      $before = 0
      if ($LogPath -and (Test-Path -LiteralPath $LogPath)) { $before = @(Select-String -LiteralPath $LogPath -Pattern 'downloading ' -ErrorAction SilentlyContinue).Count }
      [ProofDialog]::ClickAt($x, $y)
      Start-Sleep -Seconds 8
      $after = 0
      if ($LogPath -and (Test-Path -LiteralPath $LogPath)) { $after = @(Select-String -LiteralPath $LogPath -Pattern 'downloading ' -ErrorAction SilentlyContinue).Count }
      if ($after -gt $before) { return ("its one aggregated control, clicked at {0}% of its width (verified: a download started)" -f [int]($frac * 100)) }
      # Say so, every time. Run 51133181551 clicked here and left no line at all, so a reader saw "no
      # confirmation dialog appeared" about a dialog that had been clicked twice - the same silent-failure
      # shape this lane exists to remove.
      Write-Host ("dialog (aggregated): clicked {0}% of the control at {1},{2} and no download started within 8s" -f [int]($frac * 100), $x, $y)
      if (-not [ProofDialog]::Find([uint32]$procId, 'Update')) {
        # The click gave the other answer and the dialog closed. Raise it again through the page control and
        # try the other half; a Later answer here is not the end of the row, it is one wrong guess.
        $again = Press-Page
        if (-not ($again -and $again.pressed)) { return $null }
        Start-Sleep -Seconds 5
        $h = [ProofDialog]::Find([uint32]$procId, 'Update')
        if (-not $h) { return $null }
        $b = [ProofDialog]::ButtonChild($h)
        $r = if ($b) { [ProofDialog]::Rect($b) } else { [ProofDialog]::Rect($h) }
        if (-not $r) { return $null }
        $y = [int](($r[1] + $r[3]) / 2)
      }
    }
  }
  return $null
}

function Press-DialogWin32 {
  param([int]$procId, [string]$label = '', [string]$Names = '^(Update now|Open the download|تحديث الآن|تحديث|Install|Install update)$')
  if (-not $win32Ready) { return $false }
  if (Press-DialogUia -procId $procId -Names $Names) { return $true }
  $btns = @()
  if ($procId) { $btns = @([ProofDialog]::Buttons([uint32]$procId)) }
  if (-not $btns -or $btns.Count -eq 0) {
    # Nothing in our own process. Ask the whole desktop, but only act on a button that NAMES itself as one of
    # the answers and sits in a task-dialog window: the runner is dedicated, and a button called "Update now"
    # in a #32770 is the dialog this run is looking at. (Run 51145917311: the pid filter found one control
    # whose text was "Update nowLater" and the window filter by product name found nothing, so the row gave up
    # in front of a dialog a person could see.)
    $all = @([ProofDialog]::AllButtons())
    $named = @($all | Where-Object { $_[1] -match $Names -and $_[3] -eq '#32770' })
    if (-not $named -or $named.Count -eq 0) { $named = @($all | Where-Object { $_[1] -match $Names }) }
    if (-not $named -or $named.Count -eq 0) {
      $wins = @([ProofDialog]::Windows())
      $dlgs = @($wins | Where-Object { $_[1] -eq '#32770' })
      if ($dlgs.Count) { Write-Host ("dialog (win32): task-dialog windows present but no button names an answer: " + (($dlgs | ForEach-Object { "'" + $_[0] + "' pid " + $_[2] }) -join '; ')) }
      $inv = @($all | Select-Object -First 12 | ForEach-Object {
        $kids = @([ProofDialog]::Children([int64]$_[0]) | ForEach-Object { "'" + $_[1] + "'[" + $_[2] + "]" })
        "'" + $_[1] + "' in '" + $_[2] + "' [" + $_[3] + "] pid " + $_[4] + $(if ($kids.Count) { " children: " + ($kids -join ', ') } else { "" })
      })
      if ($inv.Count) { Write-Host ("dialog (win32): buttons on the desktop: " + ($inv -join '; ')) }
      return $false
    }
    $btns = $named
  }
  # Depth before name: a control whose text is both labels run together is a container, and the answers are
  # its children. Two of tonight's rows gave up in front of a dialog that was plainly there because the press
  # looked for a name - "Update now" - that no top-level control carried.
  $expanded = @()
  foreach ($b in $btns) {
    if ($b[1] -match $Names) { continue }
    foreach ($c in [ProofDialog]::Children([int64]$b[0])) {
      if ($c[1] -match $Names) { $expanded += ,@($c[0], $c[1], $b[2], $b[3]) }
    }
  }
  if ($expanded.Count -gt 0) {
    Write-Host ("dialog (win32): the control reading '" + (($btns | ForEach-Object { $_[1] }) -join ' | ') + "' carries " + $expanded.Count + " named child(ren): " + (($expanded | ForEach-Object { "'" + $_[1] + "'" }) -join ', '))
    $btns = $expanded
  }
  $names = @(); foreach ($b in $btns) { $names += $b[1] }
  Write-Host ("dialog (win32): buttons: " + ($names -join ' | '))
  foreach ($b in $btns) {
    if ($b[1] -match $Names) {
      [ProofDialog]::Click([int64]$b[0]) | Out-Null
      Write-Host ("dialog (win32): pressed '" + $b[1] + "' in '" + $b[2] + "'")
      return $true
    }
  }
  return $false
}

# ---- 1. wait for an offer --------------------------------------------------------------------------
# THE OFFER IS A VERSION BEING NAMED, NOT A SENTENCE SHAPE. The old pattern listed the phrasings that mean
# "there is a newer build", and one of them, 'lists .*; this build is', also matched the app's opposite line
# "lists nothing; this build is 1.5.77" - so the log said the app had offered an update while it was saying
# there was none (run 51260252661, 2026-12-23). A negative guard is safer than an enumeration here: refuse any
# line that says nothing / not offering / unchanged / skipped / no build / newest, and require a version number
# and an offer verb on the same line. The matching line is printed, so a reader sees what it matched.
$offerPattern = '^(?!.*\b(nothing|not offering|unchanged|skipped|no build|newest)\b)(?=.*\d+\.\d+).*(offering|available version|lists|update: available)'
$deadline = (Get-Date).AddSeconds($WaitOfferSeconds)
$pressed = $null
$pressedHow = ''
$page = $null
$pageHow = ''
$pagePressedAt = $null
$connected = Connect-Page -port $Port -seconds 45
Write-Host ("waiting up to {0}s for this app to offer an update (press mode '{1}')" -f $WaitOfferSeconds, $PressMode)
$laterNames = '^(Later|لاحقا|لاحقاً|Not now|Remind me later)$'
if ($PressMode -eq 'keyboard') {
  # The control this product ships, by the selector the table holds to the product's own source.
  $kbSelector = ($spec.controls | Where-Object { $_.product -eq $Label } | Select-Object -First 1).selector
  if (-not $kbSelector) { Write-Host ("COULD-NOT-PRESS: update-controls.json names no control for '" + $Label + "', so there is nothing for the tab order to reach"); exit 3 }
  if (-not $LogPath) { $LogPath = Find-UpdateLog $LogPath; if ($LogPath) { Write-Host ("log: found at " + $LogPath); Set-LogEnv $LogPath } }
  $kb = $null
  $kbDeadline = (Get-Date).AddSeconds($WaitOfferSeconds)
  while ((Get-Date) -lt $kbDeadline) {
    $kb = Press-ByKeyboard -Selector $kbSelector
    if ($kb -and $kb.pressed) { break }
    if ($kb -and ($kb.why -eq 'unreachable' -or $kb.why -eq 'runaway')) { break }
    Start-Sleep -Seconds 5
  }
  if (-not $kb) { Write-Host 'COULD-NOT-PRESS: the keyboard walk never ran, so nothing here is a verdict about reachability'; exit 3 }
  if (-not $kb.pressed) {
    if ($kb.why -eq 'disabled') { Write-Host ("KEYBOARD: NOT REACHABLE - the control took focus after " + $kb.tabs + " tab(s) but is disabled"); exit 4 }
    elseif ($kb.why -eq 'runaway') { Write-Host ("COULD-NOT-MEASURE: the tab walk hit its " + $kb.tabs + "-tab runaway guard before the order came round, so reachability was not measured"); exit 3 }
    else { Write-Host ("KEYBOARD: NOT REACHABLE - " + $kb.tabs + " Tab(s) from the top of the page and the order came back round without reaching " + $kbSelector); exit 4 }
  }
  $where = if ($kb.tabs -le 5) { 'in the first few tabs' } else { 'deeper in the page, after ' + $kb.tabs + ' tabs' }
  Write-Host ("PRESSED: '" + $kbSelector + "' with Enter after " + $kb.tabs + " tab(s), " + $where + "; a person would hear '" + $kb.label + "'")
}
if ($PressMode -eq 'later') {
  # A Later row measures the other answer to the same dialog. It presses Later and nothing else, and it does
  # not wait for a handoff: declining is the point, so the app is expected to stay open and do nothing.
  while ((Get-Date) -lt $deadline) {
    if (-not $LogPath) { $LogPath = Find-UpdateLog $LogPath; if ($LogPath) { Write-Host ("log: found at " + $LogPath); Set-LogEnv $LogPath } }
    if ((Press-Dialog -procId $ProcessId -Names $laterNames) -or (Press-DialogWin32 -procId $ProcessId -label $Label -Names $laterNames)) {
      $pressed = $true; $pressedHow = 'Later in the native dialog'; break
    }
    # Chromium's task dialog sometimes reports both buttons as one control whose text is "Update nowLater",
    # so no single name matches and the name press above cannot fire (run 51121735284: 120 s of
    # "buttons: Update nowLater" and nothing pressed). Then answer the dialog the way a person does when the
    # button they want is the default: give it ENTER - and verify which answer it gave, because a default
    # button is a product decision that can change and this row must not report the wrong one as Later.
    if ($win32Ready) {
      $h = [ProofDialog]::Find([uint32]$ProcessId, 'Later')
      if ($h) {
        $offersBefore = 0
        if ($LogPath -and (Test-Path -LiteralPath $LogPath)) { $offersBefore = @(Select-String -LiteralPath $LogPath -Pattern 'downloading ' -ErrorAction SilentlyContinue).Count }
        [ProofDialog]::Focus($h) | Out-Null
        Start-Sleep -Milliseconds 700
        try {
          Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop
          [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
        } catch { Write-Host ("later: could not send ENTER to the dialog (" + $_.Exception.Message + ")") }
        Start-Sleep -Seconds 6
        $offersAfter = 0
        if ($LogPath -and (Test-Path -LiteralPath $LogPath)) { $offersAfter = @(Select-String -LiteralPath $LogPath -Pattern 'downloading ' -ErrorAction SilentlyContinue).Count }
        $stillUp = $true
        if ($ProcessId) { $stillUp = [bool](Get-Process -Id $ProcessId -ErrorAction SilentlyContinue) }
        if ($offersAfter -gt $offersBefore -or -not $stillUp) {
          Write-Host "COULD-NOT-PRESS: the dialog's default button took the update instead of declining (a download started or the app quit), so this run did not measure Later. Nothing here is a verdict about the Later path."
          exit 3
        }
        $pressed = $true
        $pressedHow = "the dialog's default button (ENTER), verified by the app staying open with no download"
        break
      }
    }
    $offerLine = Log-OfferLine $LogPath $offerPattern
    if ($offerLine) { Write-Host ('the app''s own log says it offered: ' + $offerLine + ' - looking for the Later button') }
    Start-Sleep -Seconds 3
  }
  if (-not $pressed) {
    Write-Host ("COULD-NOT-PRESS: after {0}s no dialog offered a Later button, so nothing was declined and nothing here is a verdict." -f $WaitOfferSeconds)
    exit 3
  }
  Write-Host '--- what this app and this page showed'
  if ($LogPath) { Write-Host ("app log: " + $LogPath); Read-LogTail $LogPath 40 | ForEach-Object { Write-Host ('  ' + $_) } }
  Write-Host ("PRESSED: " + $pressedHow)
  Write-Host 'later: declining is the point, so this run does not wait for a handoff; the next step quits and relaunches the app'
  exit 0
}
$keyboardPressed = ($PressMode -eq 'keyboard' -and $kb -and $kb.pressed)
$cadenceRetried = $false
while ((-not $keyboardPressed) -and ((Get-Date) -lt $deadline)) {
  if (-not $LogPath) {
    $LogPath = Find-UpdateLog $LogPath
    if ($LogPath) {
      Write-Host ("log: found at " + $LogPath)
      Set-LogEnv $LogPath
      # The baseline is the line count from BEFORE this launch. The caller starts the app and only then runs
      # this script, and the app writes its own "start" line within a second, so a count taken here already
      # holds this launch's first lines and the sentence below would call them an earlier instance's: FERRY run
      # 51320887400 printed "this launch starts at line 8" over a launch whose start line was 6. -LogBase is
      # that earlier count. A count taken here is the fallback, used when the caller passed nothing or when the
      # file holds fewer lines now than then (rotated), so this can only ever be too high, never too low.
      $counted = 0
      try { $counted = @(Get-Content -LiteralPath $LogPath).Count } catch { $counted = 0 }
      if ($LogBase -ge 0 -and $LogBase -le $counted) { $script:logBase = $LogBase } else { $script:logBase = $counted }
      # WHICH OF THE TWO COUNTS WAS USED, SAID OUT LOUD. The handed-over count and the fallback are the same
      # number on a quiet row, so a row that prints only the line cannot tell whether the caller's count was
      # honoured at all. Measured 2026-12-23 on FERRY run 51395747248: the step passed -LogBase and the script
      # still printed line 8, and nothing in the log could say which path produced it. This line does.
      Write-Host ("baseline: the caller handed over {0}, this file holds {1} line(s) now, so this launch starts at line {2}" -f $(if ($LogBase -ge 0) { [string]$LogBase } else { 'nothing' }), $counted, ($script:logBase + 1))
      Write-Host ("this launch starts at line " + ($script:logBase + 1) + " of that log; lines before it belong to an earlier instance")
    }
  }
  # One retry, and only when the app's own log says the check was skipped: a cadence skip is not an offer that
  # never came, and a row that reports the first as the second is wrong about the product.
  $lostOffer = (-not $cadenceRetried -and $PressMode -ne 'later' -and -not $pressed -and -not $pagePressedAt -and (Test-OfferLostToRestart $LogPath))
  if ($NoCadenceRetry -and -not $pressed -and -not $pagePressedAt -and (Test-CheckSkipped $LogPath)) {
    Write-Host "NOT FORCED: this row does not clear the check window or relaunch, so the app's own startup check is what it measures. The app said it skipped its check this launch; a person launching it now would see the same thing, and that is the finding."
  }
  if (-not $NoCadenceRetry -and -not $cadenceRetried -and $PressMode -ne 'later' -and -not $pressed -and -not $pagePressedAt -and ((Test-CheckSkipped $LogPath) -or $lostOffer)) {
    $why = if ($lostOffer) { 'the app offered an update and then started again, so the offer belonged to an instance that no longer exists' } else { 'the app skipped its check (checked-recently), so it never had an offer' }
    $cadenceRetried = $true
    $newPid = Restart-ForFreshCheck -port $Port -exe $AppExe -logPath $LogPath -processId $ProcessId -why $why
    if ($newPid) {
      $ProcessId = $newPid
      $connected = Connect-Page -port $Port -seconds 45
      $deadline = (Get-Date).AddSeconds($WaitOfferSeconds)
      Write-Host ("waiting a further {0}s on the relaunched app for an offer" -f $WaitOfferSeconds)
      continue
    }
    Write-Host 'COULD-NOT-PRESS: the app skipped its check and this row could not get a launch that asks, so it never had an offer to press. Nothing here is a verdict about whether the app updates.'
    exit 3
  }
  if ($PressMode -ne 'page' -and $PressMode -ne 'keyboard' -and ((Press-Dialog -procId $ProcessId) -or (Press-DialogWin32 -procId $ProcessId -label $Label))) { $pressed = $true; $pressedHow = 'native dialog'; break }
  if ($connected -and $PressMode -ne 'dialog' -and -not $pagePressedAt) {
    $page = Press-Page
    if ($page -and $page.pressed) {
      $pageHow = [string]$page.pressed.by
      $pagePressedAt = Get-Date
      if ($PressMode -eq 'auto') {
        # The page control is either the whole press or a handoff to the shell's dialog. Room does the second:
        # pressing #doUpdate raises the dialog and nothing installs until it is answered. Auto presses the page
        # control and then answers a dialog if one appears, instead of assuming which of the two happened.
        for ($i = 0; $i -lt 15; $i++) {
          if ((Press-Dialog -procId $ProcessId) -or (Press-DialogWin32 -procId $ProcessId -label $Label)) {
            $pressed = $true
            $pressedHow = ('page control ' + $pageHow + ', then the confirmation dialog that press raised')
            break
          }
          Start-Sleep -Seconds 3
        }
        if (-not $pressed) { $pressed = $true; $pressedHow = ('page control ' + $pageHow + ' (no confirmation dialog appeared within 45s)') }
        break
      }
      Write-Host ("page control pressed: " + $pageHow + " - waiting for the confirmation the shell raises, if it raises one")
    }
  }
  if ($PressMode -eq 'page' -and $pagePressedAt) {
    if ((Press-Dialog -procId $ProcessId) -or (Press-DialogWin32 -procId $ProcessId -label $Label)) {
      $pressed = $true
      $pressedHow = ('page control ' + $pageHow + ', then the confirmation dialog that press raised')
      break
    }
    if (((Get-Date) - $pagePressedAt).TotalSeconds -gt 60) {
      $aggHow = Press-AggregatedDialog -procId $ProcessId
      if ($aggHow) {
        $pressed = $true
        $pressedHow = ('page control ' + $pageHow + ', then the confirmation dialog that press raised (' + $aggHow + ')')
        break
      }
    }
    if (((Get-Date) - $pagePressedAt).TotalSeconds -gt 90) {
      # The page press happened and nothing asked to be confirmed. That is still a page-path press, and the
      # version on disk is the verdict - but say which half was reached.
      $pressed = $true
      $pressedHow = ('page control ' + $pageHow + ' (no confirmation dialog appeared within 90s)')
      break
    }
  }
  $offerLine = Log-OfferLine $LogPath $offerPattern
  if ($offerLine) { Write-Host ('the app''s own log says it offered: ' + $offerLine + ' - looking once more for the control') }
  Start-Sleep -Seconds 3
}

# ---- 2. press it ------------------------------------------------------------------------------------
if (-not $pressed -and $connected -and $PressMode -ne 'dialog' -and -not $pagePressedAt) {
  $page = Press-Page
  if ($page -and $page.pressed) {
    $pageHow = [string]$page.pressed.by
    $pressed = $true; $pressedHow = ('page control ' + $pageHow)
    # This block is the one that fires when the offer arrives after the wait window, so it has to answer the
    # dialog for auto as well as page: run 51140521184 pressed #doUpdate here and walked away with the dialog
    # standing.
    if ($PressMode -eq 'page' -or $PressMode -eq 'auto') {
      $waitRounds = if ($PressMode -eq 'page') { 30 } else { 15 }
      $answered = $false
      for ($i = 0; $i -lt $waitRounds; $i++) {
        if ((Press-Dialog -procId $ProcessId) -or (Press-DialogWin32 -procId $ProcessId -label $Label)) {
          $pressedHow = ('page control ' + $pageHow + ', then the confirmation dialog that press raised'); $answered = $true; break
        }
        Start-Sleep -Seconds 3
      }
      if (-not $answered -and $PressMode -eq 'auto') { $pressedHow = ('page control ' + $pageHow + ' (no confirmation dialog appeared within 45s)') }
    }
  }
}

Write-Host '--- what this app and this page showed'
if ($LogPath) { Write-Host ("app log: " + $LogPath); Read-LogTail $LogPath 40 | ForEach-Object { Write-Host ('  ' + $_) } }
else { Write-Host 'app log: none found under %APPDATA% (this build keeps no update log)' }
if ($connected) {
  $diag = Invoke-Page $diagExpr
  if ($diag) { Write-Host ('page state: ' + $diag) }
  if ($page) {
    if ($page.bridges) { Write-Host ('bridges: ' + ($page.bridges -join ', ')) }
    if ($page.containers -and $page.containers.Count) { Write-Host ('update surfaces on the page: ' + ($page.containers -join ', ')) }
    if ($page.buttons -and $page.buttons.Count) { Write-Host ('buttons on the page: ' + (($page.buttons | ForEach-Object { '"' + $_ + '"' }) -join ', ')) }
  }
}

if ($keyboardPressed) { $pressed = $true; $pressedHow = ("'" + $kbSelector + "' with Enter after " + $kb.tabs + " tab(s)") }
if (-not $pressed) {
  # A LAUNCH THAT WROTE ITS START LINE AND NOTHING ELSE has no check line to read, no skip line and no offer.
  # The control is missing because the launch never reached its update code, which is a different fact from
  # "the app offered nothing", and it points at a different owner.
  $new = @(Get-NewLogLines $LogPath)
  $starts = @($new | Where-Object { $_ -match '\bstart ' }).Count
  $others = @($new | Where-Object { $_.Trim() -and ($_ -notmatch '\bstart ') }).Count
  if ($starts -gt 0 -and $others -eq 0) {
    Write-Host ("COULD-NOT-PRESS: this launch wrote its start line and nothing else in {0}s - no check line, no skip line, no offer - so nothing was offered and nothing was pressed. Nothing here is a verdict about whether the app updates; the question is why a fresh launch of this build reaches no update code." -f $WaitOfferSeconds)
    exit 3
  }
  Write-Host ("COULD-NOT-PRESS: after {0}s this app showed no update control this proof can press in mode '{1}'. In 'auto' that means no native dialog carrying Update now and no in-page control among the shapes in update-controls.json; in 'page' the native dialog was left alone on purpose and only the page was asked; in 'dialog' only the dialog was asked. Nothing was pressed, so nothing here is a verdict about whether the app updates." -f $WaitOfferSeconds, $PressMode)
  exit 3
}
Write-Host ("PRESSED: " + $pressedHow)

# ---- 3. watch what the app did about it, and print it -----------------------------------------------
$handoff = 'verified; handing|handoff:|handing the install|computed sha256|downloading |Installing|Restarting|the installer was started|opened the download'
$end = (Get-Date).AddSeconds($WaitHandoffSeconds)
$saw = $false
while ((Get-Date) -lt $end) {
  if (Log-Says $LogPath $handoff) { $saw = $true; break }
  if ($ProcessId) { try { $proc = Get-Process -Id $ProcessId -ErrorAction SilentlyContinue; if (-not $proc) { $saw = $true; break } } catch {} }
  Start-Sleep -Seconds 3
}
Write-Host '--- the app log after the press'
if ($LogPath) { Read-LogTail $LogPath 60 | ForEach-Object { Write-Host ('  ' + $_) } } else { Write-Host '  (no log)' }
if ($connected) { $diag = Invoke-Page $diagExpr; if ($diag) { Write-Host ('page state after the press: ' + $diag) } }
if ($saw) { Write-Host 'the app recorded progress after the press' }
else { Write-Host ("note: no progress line and the app was still running {0}s after the press; the version on disk is the verdict and the next step reads it" -f $WaitHandoffSeconds) }
exit 0
