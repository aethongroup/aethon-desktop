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
  [int]$WaitOfferSeconds = 120,
  [int]$WaitHandoffSeconds = 300,
  [string]$ControlsPath = ''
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

# ---- the page, over the debugging port ------------------------------------------------------------
$script:sock = $null
function Connect-Page {
  param([int]$port, [int]$seconds = 45)
  $end = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $end) {
    $targets = $null
    try { $targets = Invoke-RestMethod "http://127.0.0.1:$port/json" -TimeoutSec 3 } catch { $targets = $null }
    $page = $null
    if ($targets) { $page = @($targets | Where-Object { $_.type -eq 'page' -and $_.webSocketDebuggerUrl }) | Select-Object -First 1 }
    if ($page) {
      $s = New-Object System.Net.WebSockets.ClientWebSocket
      try {
        $s.ConnectAsync([Uri]$page.webSocketDebuggerUrl, [Threading.CancellationToken]::None).Wait(15000) | Out-Null
        $script:sock = $s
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
  param([int]$procId)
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
    if ($n -match '^(Update now|Open the download|تحديث الآن|تحديث|Install|Install update)$') {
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

# ---- 1. wait for an offer --------------------------------------------------------------------------
$offerPattern = 'offering |available version|lists .*; this build is|update: available'
$deadline = (Get-Date).AddSeconds($WaitOfferSeconds)
$pressed = $null
$pressedHow = ''
$page = $null
$connected = Connect-Page -port $Port -seconds 45
Write-Host ("waiting up to {0}s for this app to offer an update" -f $WaitOfferSeconds)
while ((Get-Date) -lt $deadline) {
  if (-not $LogPath) { $LogPath = Find-UpdateLog $LogPath; if ($LogPath) { Write-Host ("log: found at " + $LogPath); Set-LogEnv $LogPath } }
  if (Press-Dialog -procId $ProcessId) { $pressed = $true; $pressedHow = 'native dialog'; break }
  if ($connected) {
    $page = Press-Page
    if ($page -and $page.pressed) { $pressed = $true; $pressedHow = ('page control ' + $page.pressed.by); break }
  }
  if (Log-Says $LogPath $offerPattern) { Write-Host 'the app says it offered an update; looking once more for the control' }
  Start-Sleep -Seconds 3
}

# ---- 2. press it ------------------------------------------------------------------------------------
if (-not $pressed -and $connected) {
  $page = Press-Page
  if ($page -and $page.pressed) { $pressed = $true; $pressedHow = ('page control ' + $page.pressed.by) }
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

if (-not $pressed) {
  Write-Host ("COULD-NOT-PRESS: after {0}s this app showed no update control this proof can press - no native dialog carrying Update now, and no in-page control among the shapes in update-controls.json. Nothing was pressed, so nothing here is a verdict about whether the app updates." -f $WaitOfferSeconds)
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
