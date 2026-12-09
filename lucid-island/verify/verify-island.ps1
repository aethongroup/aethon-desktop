param(
  [Parameter(Mandatory = $true)][string]$OutDir,
  [string]$AppPath = "dist/LUCID Island-win32-x64/LUCID Island.exe"
)
# LUCID Island - Windows verification.
# Each check records pass / fail / could-not-run with a reason and a screenshot.
# Nothing is inferred: a check that cannot run on this machine says so and the
# job is red.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$script:checks = @()

function Add-Check($name, $status, $detail, $shot) {
  $script:checks += [ordered]@{
    name       = $name
    status     = $status          # pass | fail | could-not-run
    detail     = [string]$detail
    screenshot = [string]$shot
    at         = (Get-Date).ToString('o')
  }
  Write-Host ("[{0}] {1}: {2}" -f $status, $name, $detail)
}

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms

function Save-Screenshot($name) {
  $file = Join-Path $OutDir "$name.png"
  try {
    $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
    $bmp = New-Object System.Drawing.Bitmap($b.Width, $b.Height)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen($b.Left, $b.Top, 0, 0, $bmp.Size)
    $bmp.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose()
    return $file
  } catch {
    Add-Check "screenshot:$name" 'could-not-run' "screen capture failed: $($_.Exception.Message)" ''
    return ''
  }
}

function Get-ForegroundWindow {
  if (-not ('W32' -as [type])) {
    Add-Type @"
using System;
using System.Runtime.InteropServices;
public class W32 {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
}
"@
  }
  return [W32]::GetForegroundWindow()
}

# --- named pipe helpers -----------------------------------------------------
$pipeName = 'lucid-island-v1'

function Read-PipeLine($reader, $timeoutMs) {
  $task = $reader.ReadLineAsync()
  if (-not $task.Wait($timeoutMs)) { return $null }
  return $task.Result
}

function Invoke-Pipe($writer, $reader, $obj, $timeoutMs = 5000) {
  $writer.WriteLine(($obj | ConvertTo-Json -Compress -Depth 6))
  $writer.Flush()
  $deadline = (Get-Date).AddMilliseconds($timeoutMs)
  while ((Get-Date) -lt $deadline) {
    $line = Read-PipeLine $reader 500
    if ($null -eq $line) { continue }
    $msg = $line | ConvertFrom-Json
    if ($msg.id -eq $obj.id) { return $msg }
  }
  return $null
}

# ===========================================================================
# 1. Windows named pipe: handshake, request/response, event stream
# ===========================================================================
$app = $null
try {
  if (-not (Test-Path $AppPath)) { throw "app not found: $AppPath" }
  $app = Start-Process -FilePath $AppPath -PassThru
  $deadline = (Get-Date).AddSeconds(45)
  while ((Get-Date) -lt $deadline -and -not (Get-Process -Id $app.Id -ErrorAction SilentlyContinue)) { Start-Sleep -Milliseconds 500 }

  $client = New-Object System.IO.Pipes.NamedPipeClientStream('.', $pipeName, [System.IO.Pipes.PipeDirection]::InOut)
  $client.Connect(20000)
  $reader = New-Object System.IO.StreamReader($client)
  $writer = New-Object System.IO.StreamWriter($client)
  $writer.AutoFlush = $true

  $hello = $null
  $t0 = Get-Date
  $deadline = (Get-Date).AddSeconds(5)
  while ((Get-Date) -lt $deadline) {
    $line = Read-PipeLine $reader 400
    if ($null -eq $line) { continue }
    $msg = $line | ConvertFrom-Json
    if ($msg.app) { $hello = $msg; break }
  }
  $handshakeMs = [int]((Get-Date) - $t0).TotalMilliseconds
  if ($hello -and $hello.app -eq 'lucid-island' -and $hello.v -eq 1 -and $hello.caps -contains 'media') {
    Add-Check 'pipe.handshake' 'pass' ("app={0} version={1} caps={2} in {3}ms" -f $hello.app, $hello.version, ($hello.caps -join ','), $handshakeMs) ''
  } else {
    Add-Check 'pipe.handshake' 'fail' "no handshake object on \\\\.\\pipe\\$pipeName within 5s" ''
  }

  $st = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'verify-state'; op = 'state' })
  if ($st -and $st.ok) {
    Add-Check 'pipe.state' 'pass' ("ok=true, nowPlaying={0}, timer={1}" -f ($null -ne $st.result.nowPlaying), $st.result.timer.status) ''
  } else {
    Add-Check 'pipe.state' 'fail' 'state request did not come back ok' ''
  }

  $notify = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'verify-notify'; op = 'notify'; title = 'verification'; body = 'pipe notify'; source = 'verify' })
  $st2 = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'verify-state2'; op = 'state' })
  $found = $false
  if ($st2 -and $st2.result.notifications) {
    $found = [bool]($st2.result.notifications | Where-Object { $_.title -eq 'verification' })
  }
  if ($notify -and $notify.ok -and $found) {
    Add-Check 'pipe.notify' 'pass' 'notification accepted and visible in state' ''
  } else {
    Add-Check 'pipe.notify' 'fail' 'notification was not visible in the next state' ''
  }

  $view = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'verify-view'; op = 'view'; mode = 'panel' })
  Start-Sleep -Milliseconds 900
  $shot = Save-Screenshot 'pipe-panel'
  if ($view -and $view.ok) {
    Add-Check 'pipe.view' 'pass' 'view op accepted; panel requested' $shot
  } else {
    Add-Check 'pipe.view' 'fail' 'view op was not accepted' $shot
  }

  $client.Dispose()
} catch {
  Add-Check 'pipe' 'could-not-run' "named pipe check failed: $($_.Exception.Message)" (Save-Screenshot 'pipe-error')
}

# ===========================================================================
# 2. WinRT media bridge (the Windows media session)
# ===========================================================================
try {
  $bridge = Join-Path (Get-Location) 'resources/media-smtc.ps1'
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = 'powershell.exe'
  $psi.Arguments = "-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$bridge`""
  $psi.RedirectStandardInput = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.UseShellExecute = $false
  $proc = [System.Diagnostics.Process]::Start($psi)

  $line = $null
  $deadline = (Get-Date).AddSeconds(25)
  while ((Get-Date) -lt $deadline -and -not $line) {
    $task = $proc.StandardOutput.ReadLineAsync()
    if ($task.Wait(1500)) { $line = $task.Result }
  }
  if (-not $line) {
    $err = $proc.StandardError.ReadToEnd()
    Add-Check 'media.bridge' 'fail' "no JSON line from the bridge in 25s. stderr: $err" ''
  } else {
    $msg = $line | ConvertFrom-Json
    if ($msg.type -eq 'media') {
      $desc = if ($null -eq $msg.data) { 'no media session on this machine (data=null)' } else { "session: $($msg.data.title) / $($msg.data.artist)" }
      Add-Check 'media.bridge' 'pass' "bridge emitted a media line: $desc" ''
    } elseif ($msg.type -eq 'error') {
      Add-Check 'media.bridge' 'fail' "bridge reported $($msg.error): $($msg.detail)" ''
    } else {
      Add-Check 'media.bridge' 'fail' "unexpected first line: $line" ''
    }

    $proc.StandardInput.WriteLine('{"action":"pause"}')
    $proc.StandardInput.Flush()
    $ack = $null
    $deadline = (Get-Date).AddSeconds(10)
    while ((Get-Date) -lt $deadline -and -not $ack) {
      $task = $proc.StandardOutput.ReadLineAsync()
      if ($task.Wait(1200)) { $l = $task.Result; if ($l -and (($l | ConvertFrom-Json).type -eq 'ack')) { $ack = $l } }
    }
    if ($ack) {
      $a = $ack | ConvertFrom-Json
      Add-Check 'media.command' 'pass' "pause command acknowledged (ok=$($a.ok))" ''
    } else {
      Add-Check 'media.command' 'fail' 'no ack for the pause command within 10s' ''
    }
  }
  try { $proc.Kill() } catch { }
} catch {
  Add-Check 'media.bridge' 'could-not-run' "media bridge check failed: $($_.Exception.Message)" ''
}

# ===========================================================================
# 3. Focus behaviour: showing and expanding must not take focus
# ===========================================================================
try {
  $notepad = Start-Process notepad -PassThru
  Start-Sleep -Seconds 2
  [W32]::SetForegroundWindow($notepad.MainWindowHandle) | Out-Null
  Start-Sleep -Milliseconds 800
  $before = Get-ForegroundWindow

  $client = New-Object System.IO.Pipes.NamedPipeClientStream('.', $pipeName, [System.IO.Pipes.PipeDirection]::InOut)
  $client.Connect(10000)
  $reader = New-Object System.IO.StreamReader($client)
  $writer = New-Object System.IO.StreamWriter($client)
  $writer.AutoFlush = $true
  Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'f1'; op = 'show' }) | Out-Null
  Start-Sleep -Milliseconds 700
  $afterShow = Get-ForegroundWindow
  Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'f2'; op = 'view'; mode = 'panel' }) | Out-Null
  Start-Sleep -Milliseconds 900
  $afterPanel = Get-ForegroundWindow
  $shot = Save-Screenshot 'focus-after-expand'
  $client.Dispose()

  $notepadHandle = $notepad.MainWindowHandle
  if ($afterShow -eq $notepadHandle -and $afterPanel -eq $notepadHandle) {
    Add-Check 'focus.unchanged' 'pass' 'foreground window stayed on the other app through show and expand' $shot
  } else {
    Add-Check 'focus.unchanged' 'fail' ("foreground changed: before={0} afterShow={1} afterPanel={2} notepad={3}" -f $before, $afterShow, $afterPanel, $notepadHandle) $shot
  }
  try { $notepad.Kill() } catch { }
} catch {
  Add-Check 'focus.unchanged' 'could-not-run' "focus check failed: $($_.Exception.Message)" ''
}

# ===========================================================================
# 3b. Agent card: a card of unknown height in the middle of the stack
#     The card's footer and notice are free text (hundreds of Arabic characters
#     in the real computer-control card). They must wrap and grow the card; an
#     ellipsis or a clipped line is a failure.
# ===========================================================================
try {
  Get-Process -Name 'LUCID Island' -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Milliseconds 800
  $p = Start-Process -FilePath $AppPath -PassThru
  Start-Sleep -Seconds 8
  $client = New-Object System.IO.Pipes.NamedPipeClientStream('.', $pipeName, [System.IO.Pipes.PipeDirection]::InOut)
  $client.Connect(15000)
  $reader = New-Object System.IO.StreamReader($client)
  $writer = New-Object System.IO.StreamWriter($client)
  $writer.AutoFlush = $true
  $null = Read-PipeLine $reader 3000

  $null = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'ag0'; op = 'view'; mode = 'panel' })
  Start-Sleep -Milliseconds 900
  $before = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'agb'; op = 'eval'; js = 'JSON.stringify({h:innerHeight})' })

  $cardFile = Join-Path (Get-Location) 'verify/agent-card.json'
  $payload = Get-Content -Path $cardFile -Raw -Encoding UTF8 | ConvertFrom-Json
  $expFoot = [int]$payload.agent.footer.Length
  $expNote = [int]$payload.agent.notice.Length
  $sent = Invoke-Pipe $writer $reader $payload 6000
  Start-Sleep -Milliseconds 1400

  $probeJs = 'JSON.stringify((()=>{const p=document.querySelector(".panel"),c=document.querySelector(".card.agent"),f=document.querySelector(".ag-foot"),n=document.querySelector(".ag-note");' +
    'const cs=f?getComputedStyle(f):null;const r=e=>e?Math.round(e.getBoundingClientRect().height):-1;' +
    'return {winH:innerHeight,shown:!!c&&getComputedStyle(c).display!=="none",cardH:r(c),footH:r(f),footLen:f?f.textContent.length:-1,' +
    'noteLen:n?n.textContent.length:-1,footScroll:f?f.scrollHeight:-1,footClient:f?f.clientHeight:-1,' +
    'whiteSpace:cs?cs.whiteSpace:"",textOverflow:cs?cs.textOverflow:"",overflow:cs?cs.overflow:"",' +
    'cardBottomVsPanel:(c&&p)?Math.round(c.getBoundingClientRect().bottom-p.getBoundingClientRect().bottom):-999}})())'
  $probe = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'agp'; op = 'eval'; js = $probeJs })
  $shot = Save-Screenshot 'agent-card'
  $client.Dispose()

  if ($sent -and $sent.ok -and $probe -and $probe.ok -and $probe.result.value) {
    $d = $probe.result.value | ConvertFrom-Json
    $beforeH = if ($before -and $before.ok) { ($before.result.value | ConvertFrom-Json).h } else { 0 }
    if ($d.shown -and $d.cardH -gt 40 -and $d.footLen -eq $expFoot -and $d.noteLen -eq $expNote) {
      Add-Check 'agent.card.rendered' 'pass' ("card {0}px, footer {1} chars, notice {2} chars (text intact)" -f $d.cardH, $d.footLen, $d.noteLen) $shot
    } else {
      Add-Check 'agent.card.rendered' 'fail' ("shown={0} cardH={1} footer {2}/{3} chars notice {4}/{5} chars" -f $d.shown, $d.cardH, $d.footLen, $expFoot, $d.noteLen, $expNote) $shot
    }
    $clip = [int]$d.footScroll - [int]$d.footClient
    if ($d.whiteSpace -eq 'normal' -and $d.textOverflow -ne 'ellipsis' -and $clip -le 2) {
      Add-Check 'agent.card.wraps' 'pass' ("white-space={0}, text-overflow={1}, footer scroll-client={2}px (no ellipsis, no clipped line)" -f $d.whiteSpace, $d.textOverflow, $clip) $shot
    } else {
      Add-Check 'agent.card.wraps' 'fail' ("white-space={0}, text-overflow={1}, footer scroll-client={2}px" -f $d.whiteSpace, $d.textOverflow, $clip) $shot
    }
    if ($d.winH -gt $beforeH) {
      Add-Check 'agent.card.growsPanel' 'pass' ("window height {0} -> {1} for the taller card" -f $beforeH, $d.winH) $shot
    } else {
      Add-Check 'agent.card.growsPanel' 'fail' ("window height did not grow: {0} -> {1}" -f $beforeH, $d.winH) $shot
    }
  } else {
    Add-Check 'agent.card.rendered' 'fail' "agent op or renderer probe did not answer" $shot
  }
  try { $p | Stop-Process -Force } catch { }
} catch {
  Add-Check 'agent.card.rendered' 'could-not-run' "agent card check failed: $($_.Exception.Message)" ''
}

# ===========================================================================
# 3c. Window transparency: the desktop must show through where the panel's own
#     shape does not cover. A magenta full-screen form sits behind the island;
#     a pixel just outside the panel's rounded corner must be magenta, and a
#     pixel inside the panel must not be. An opaque field behind the glass is a
#     failure even if every other check passes.
# ===========================================================================
try {
  Get-Process -Name 'LUCID Island' -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Milliseconds 800
  $p = Start-Process -FilePath $AppPath -PassThru
  Start-Sleep -Seconds 8
  $client = New-Object System.IO.Pipes.NamedPipeClientStream('.', $pipeName, [System.IO.Pipes.PipeDirection]::InOut)
  $client.Connect(15000)
  $reader = New-Object System.IO.StreamReader($client)
  $writer = New-Object System.IO.StreamWriter($client)
  $writer.AutoFlush = $true
  $null = Read-PipeLine $reader 3000
  $null = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'tp0'; op = 'view'; mode = 'panel' })
  Start-Sleep -Milliseconds 1200

  $bounds = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'tp1'; op = 'shot'; name = 'transparency-window' })
  $b = $null
  if ($bounds -and $bounds.ok) { $b = $bounds.result.bounds }

  $form = New-Object System.Windows.Forms.Form
  $form.FormBorderStyle = 'None'
  $form.StartPosition = 'Manual'
  $form.Location = New-Object System.Drawing.Point(0, 0)
  $form.Size = New-Object System.Drawing.Size(400, 300)
  $form.BackColor = [System.Drawing.Color]::Magenta
  $form.TopMost = $false
  $form.Show()
  $form.BringToFront()
  Start-Sleep -Milliseconds 900

  $screen = Save-Screenshot 'transparency'
  $result = 'no-bounds'
  $outside = $null
  $inside = $null
  if ($b) {
    $bmp = New-Object System.Drawing.Bitmap($screen)
    # 3px inside the window's top-left corner: outside the panel's rounded corner
    $ox = [int]$b.x + 3
    $oy = [int]$b.y + 3
    # 10px below the top edge, horizontally centred: inside the panel
    $ix = [int]$b.x + [int]($b.width / 2)
    $iy = [int]$b.y + 14
    if ($ox -ge 0 -and $oy -ge 0 -and $ox -lt $bmp.Width -and $oy -lt $bmp.Height) {
      $outside = $bmp.GetPixel($ox, $oy)
    }
    if ($ix -ge 0 -and $iy -ge 0 -and $ix -lt $bmp.Width -and $iy -lt $bmp.Height) {
      $inside = $bmp.GetPixel($ix, $iy)
    }
    $bmp.Dispose()
  }
  try { $form.Close() } catch { }
  try { $p | Stop-Process -Force } catch { }

  if ($null -eq $outside -or $null -eq $inside) {
    Add-Check 'window.transparency' 'could-not-run' "could not sample the window (bounds=$($b | ConvertTo-Json -Compress))" $screen
  } else {
    $isMagenta = ($outside.R -gt 200 -and $outside.G -lt 80 -and $outside.B -gt 200)
    $insideIsGlass = -not ($inside.R -gt 200 -and $inside.G -lt 80 -and $inside.B -gt 200)
    $desc = ("corner rgb({0},{1},{2}) inside rgb({3},{4},{5})" -f $outside.R, $outside.G, $outside.B, $inside.R, $inside.G, $inside.B)
    if ($isMagenta -and $insideIsGlass) {
      Add-Check 'window.transparency' 'pass' "desktop shows through outside the panel; $desc" $screen
    } else {
      Add-Check 'window.transparency' 'fail' "the window paints a field behind the panel; $desc" $screen
    }
  }
  $client.Dispose()
} catch {
  Add-Check 'window.transparency' 'could-not-run' "transparency check failed: $($_.Exception.Message)" ''
}

# ===========================================================================
# 4. Display scale: 100% and 150%
# ===========================================================================
foreach ($scale in @(1, 1.5)) {
  $name = "scale.$($scale.ToString('0.0'))"
  try {
    Get-Process -Name 'LUCID Island' -ErrorAction SilentlyContinue | Stop-Process -Force
    Start-Sleep -Milliseconds 800
    $p = Start-Process -FilePath $AppPath -ArgumentList "--force-device-scale-factor=$scale" -PassThru
    Start-Sleep -Seconds 8
    $client = New-Object System.IO.Pipes.NamedPipeClientStream('.', $pipeName, [System.IO.Pipes.PipeDirection]::InOut)
    $client.Connect(15000)
    $reader = New-Object System.IO.StreamReader($client)
    $writer = New-Object System.IO.StreamWriter($client)
    $writer.AutoFlush = $true
    $null = Read-PipeLine $reader 3000
    $view = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'v'; op = 'view'; mode = 'panel' })
    Start-Sleep -Milliseconds 900
    $probe = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'p'; op = 'eval'; js = 'JSON.stringify({dpr:devicePixelRatio,w:innerWidth,h:innerHeight,islandW:document.getElementById("island").getBoundingClientRect().width})' })
    $shot = Save-Screenshot "scale-$($scale.ToString('0.0'))"
    $client.Dispose()
    if ($probe -and $probe.ok -and $probe.result.value) {
      $d = $probe.result.value | ConvertFrom-Json
      if ([math]::Abs([double]$d.dpr - $scale) -lt 0.01) {
        Add-Check $name 'pass' ("devicePixelRatio={0}, window {1}x{2}, island {3} css px" -f $d.dpr, $d.w, $d.h, [math]::Round($d.islandW)) $shot
      } else {
        Add-Check $name 'fail' ("devicePixelRatio={0}, expected {1}" -f $d.dpr, $scale) $shot
      }
    } else {
      Add-Check $name 'fail' 'could not read the renderer probe' $shot
    }
    try { $p | Stop-Process -Force } catch { }
  } catch {
    Add-Check $name 'could-not-run' "scale check failed: $($_.Exception.Message)" ''
  }
}

# ===========================================================================
# results
# ===========================================================================
Get-Process -Name 'LUCID Island' -ErrorAction SilentlyContinue | Stop-Process -Force
$summary = [ordered]@{
  app        = 'lucid-island'
  version    = '1.0.0'
  machine    = [ordered]@{ os = [System.Environment]::OSVersion.VersionString; ps = $PSVersionTable.PSVersion.ToString(); dpi = (Get-ItemProperty 'HKCU:\Control Panel\Desktop' -ErrorAction SilentlyContinue).LogPixels }
  checks     = $script:checks
  passed     = ($script:checks | Where-Object { $_.status -eq 'pass' }).Count
  failed     = ($script:checks | Where-Object { $_.status -eq 'fail' }).Count
  couldNotRun = ($script:checks | Where-Object { $_.status -eq 'could-not-run' }).Count
}
$json = $summary | ConvertTo-Json -Depth 6
Set-Content -Path (Join-Path $OutDir 'results.json') -Value $json -Encoding UTF8
Write-Host $json

if ($summary.failed -gt 0 -or $summary.couldNotRun -gt 0) { exit 1 }
exit 0
