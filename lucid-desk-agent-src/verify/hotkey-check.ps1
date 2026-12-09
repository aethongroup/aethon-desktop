# LUCID stop-from-anywhere - Windows check.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File verify/hotkey-check.ps1 -OutDir artifacts
#
# Three rows:
#   hook-installs                  the low-level keyboard hook takes on this machine
#   stop-with-another-app-focused  the chord fires while a different app owns the
#                                  focus, which is the whole point: our own window
#                                  is not involved and does not need to be visible
#   passes-keys-through            the hook always calls the next hook, so it can
#                                  never eat a game's input
#
# What this does NOT prove: behaviour over a true exclusive-fullscreen game. That
# needs a real game on the machine, and the row would be a lie without one.
param(
  [string]$OutDir = 'artifacts'
)
$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $here
$psDir = Join-Path $root 'ps'
$OutDir = [System.IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
$results = New-Object System.Collections.ArrayList

function Check($name, $body) {
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $detail = $null
  $status = 'fail'
  try {
    $detail = & $body
    if ($detail -is [hashtable] -and $detail.ContainsKey('status')) { $status = $detail.status }
    elseif ($detail -is [hashtable] -and $detail.ok) { $status = 'pass' }
  } catch { $detail = @{ error = $_.Exception.Message } }
  $row = [ordered]@{ check = $name; status = $status; ms = $sw.ElapsedMilliseconds; detail = $detail }
  [void]$results.Add($row)
  Write-Output (($row | ConvertTo-Json -Depth 6 -Compress))
}

Check 'hook-installs' {
  $r = & (Join-Path $psDir 'hotkey.ps1') -Mode 'check' -StopVk 83 -StopMods 'ctrl,alt' | ConvertFrom-Json
  @{ ok = [bool]$r.ok; event = [string]$r.event; reason = [string]$r.reason; error = $r.error; stop_vk = $r.stop_vk; stop_mods = [string]$r.stop_mods }
}

Check 'stop-with-another-app-focused' {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = 'powershell.exe'
  $psi.Arguments = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + (Join-Path $psDir 'hotkey.ps1') + '" -Mode listen -StopVk 83 -StopMods ctrl,alt -SummonVk 76 -SummonMods ctrl,alt'
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $listener = [System.Diagnostics.Process]::Start($psi)
  $ready = $false
  $hit = $false
  $raw = ''
  try {
    $t = $listener.StandardOutput.ReadLineAsync()
    if ($t.Wait(8000)) {
      $line = $t.Result
      $raw = [string]$line
      if ($line -and $line -match '"event":"ready"') { $ready = $true }
    }
    if (-not $ready) {
      return @{ ok = $false; reason = 'hook_never_ready'; raw = $raw; stderr = $listener.StandardError.ReadToEnd() }
    }
    # A different app owns the focus: our agent window is nowhere in this picture.
    $np = Start-Process notepad -PassThru
    $hwnd = 0
    for ($i = 0; $i -lt 40; $i++) {
      Start-Sleep -Milliseconds 150
      try { $np.Refresh() } catch { }
      if ($np.MainWindowHandle -ne 0) { $hwnd = [int64]$np.MainWindowHandle; break }
    }
    if ($hwnd -eq 0) { return @{ status = 'could_not_run'; reason = 'no_notepad_window'; note = 'no foreground app to test against' } }
    Start-Sleep -Milliseconds 400
    # Send the chord. input.ps1 focuses Notepad, which is the point: the hook has
    # to fire while that window, not ours, holds the keyboard focus.
    $null = & (Join-Path $psDir 'input.ps1') -Mode 'key' -Key 'ctrl+alt+s' -TargetHwnd $hwnd | ConvertFrom-Json
    for ($i = 0; $i -lt 20; $i++) {
      $t2 = $listener.StandardOutput.ReadLineAsync()
      if (-not $t2.Wait(400)) { continue }
      $line2 = [string]$t2.Result
      if ($line2 -match '"which":"stop"') { $hit = $true; $raw = $raw + ' | ' + $line2; break }
    }
    @{ ok = $hit; ready = $ready; stop_seen = $hit; foreground_was = 'notepad'; window = $hwnd; raw = $raw }
  } finally {
    try { if (-not $listener.HasExited) { $listener.Kill() } } catch { }
    try { if ($np -and -not $np.HasExited) { $np.Kill() } } catch { }
  }
}

Check 'passes-keys-through' {
  $src = [System.IO.File]::ReadAllText((Join-Path $psDir 'hotkey.ps1'))
  $calls_next = $src -match 'CallNextHookEx'
  # Returning anything other than the next hook's value would swallow the key and
  # the game would stop seeing its own input.
  $returns_one = $src -match 'return\s+\(IntPtr\)\s*1'
  @{ ok = ($calls_next -and -not $returns_one); calls_next_hook = $calls_next; returns_one = $returns_one; note = 'the hook must always pass the key on' }
}

$passed = @($results | Where-Object { $_.status -eq 'pass' }).Count
$failed = @($results | Where-Object { $_.status -eq 'fail' }).Count
$cnr = @($results | Where-Object { $_.status -eq 'could_not_run' }).Count
$summary = [ordered]@{
  machine = $env:COMPUTERNAME
  commit = $env:GITHUB_SHA
  when = (Get-Date).ToString('s')
  passed = $passed
  failed = $failed
  could_not_run = $cnr
  green = ($failed -eq 0)
  unproven = 'exclusive-fullscreen game behaviour needs a real game on the machine'
  results = $results
}
$json = $summary | ConvertTo-Json -Depth 6
$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText((Join-Path $OutDir 'hotkey-results.json'), $json, $utf8)
Write-Output $json
if ($failed -gt 0) { exit 1 }
exit 0
