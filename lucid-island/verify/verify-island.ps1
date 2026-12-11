param(
  [Parameter(Mandatory = $true)][string]$OutDir,
  [string]$AppPath = "dist/LUCID Island-win32-x64/LUCID Island.exe"
)
# LUCID Island - Windows verification.
# Each check records pass / fail / could-not-run with a reason and a screenshot.
# Nothing is inferred: a check that cannot run on this machine says so and the
# job is red.
#
# Two rules for anyone editing a check in this file:
#
# 1. An assertion that has never once passed is a suspect before it is a verdict. The first question about
#    it is whether any correct implementation could satisfy it. `agent.timer` required ok=true AND
#    result.accepted=false for an unknown action, which no correct reply can be, so the row could only ever
#    be red - and it was busy blaming a pipe that had a different defect. The pid row was the same shape
#    before the banner carried a pid.
# 2. A check that opens its own client writes through a writer for that client. Three checks used to open a
#    fresh client and then write through the previous check's writer, whose app had been restarted, so every
#    call failed at Flush with "Cannot access a closed pipe": a red about the harness's own stale handle.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$script:checks = @()
# One token per run of this script. Every op id carries it, so a late duplicate reply
# from an earlier attempt cannot match this attempt's id and be counted as its answer.
$script:attempt = [guid]::NewGuid().ToString('N').Substring(0, 8)

# --- the declaration, written before anything is measured ---------------------
# The workflow refuses a results.json that does not account for every check the run declared, and it is
# right to: a green file that skipped a check says nothing about that check. So the run declares its
# checks here, before the first one runs, and the reconciliation at the end of the file turns any
# declared check that never recorded a verdict into a could-not-run row that names it.
#
# The list is the checks that record a verdict on every run, taken from the results.json of run
# 48728969533 (14 names, 28 rows). It is deliberately not every name Add-Check is ever called with:
# 'pipe', 'agent', 'focus.keystroke', 'agent.card.wraps' and 'agent.card.growsPanel' are recorded only on
# the path that reaches them, so promising them up front would make a good run red - the same defect as
# a check that passes without looking, pointed the other way. The scale names are built from the same
# list the loop below uses, so the two cannot drift.
$script:scales = @(1, 1.5)
$script:expected = @(
  'harness.reader'
  'harness.writer'
  'banner.pid'
  'window.transparency'
  'pipe.handshake'
  'pipe.state'
  'pipe.notify'
  'pipe.view'
  'agent.handshake'
  'agent.timer'
  'agent.card.rendered'
  'media.bridge'
  'media.command'
  'focus.unchanged'
) + @($script:scales | ForEach-Object { "scale.$($_.ToString('0.0'))" })
Set-Content -Path (Join-Path $OutDir 'expected.json') -Encoding UTF8 -Value ([ordered]@{
  app    = 'lucid-island'
  at     = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
  checks = $script:expected
} | ConvertTo-Json -Depth 4)

# --- results are written the moment there is a verdict -----------------------
# Written once at the end, a run killed by the job timeout leaves no results.json
# at all: on 2026-12-10 that run printed three passes, blocked for nineteen
# minutes and was cancelled, and the artifact carried nothing saying where it
# stopped. Every check now rewrites the file, and the check in flight is named in
# it, so a killed run still answers "where did it stop".
$script:current = 'start'

function Write-Results {
  $summary = [ordered]@{
    app        = 'lucid-island'
    version    = '1.0.0'
    atCheck    = $script:current
    machine    = [ordered]@{ os = [System.Environment]::OSVersion.VersionString; ps = $PSVersionTable.PSVersion.ToString(); dpi = (Get-ItemProperty 'HKCU:\Control Panel\Desktop' -ErrorAction SilentlyContinue).LogPixels }
    checks     = $script:checks
    passed     = ($script:checks | Where-Object { $_.status -eq 'pass' }).Count
    failed     = ($script:checks | Where-Object { $_.status -eq 'fail' }).Count
    couldNotRun = ($script:checks | Where-Object { $_.status -eq 'could-not-run' }).Count
  }
  Set-Content -Path (Join-Path $OutDir 'results.json') -Value ($summary | ConvertTo-Json -Depth 6) -Encoding UTF8
  return $summary
}

function Set-Check-Name($name) {
  $script:current = $name
  [void](Write-Results)
}

function Add-Check($name, $status, $detail, $shot) {
  $script:checks += [ordered]@{
    name       = $name
    status     = $status          # pass | fail | could-not-run
    detail     = [string]$detail
    screenshot = [string]$shot
    at         = (Get-Date).ToString('o')
  }
  Write-Host ("[{0}] {1}: {2}" -f $status, $name, $detail)
  [void](Write-Results)
}

# --- a hard kill for anything this script waits on ---------------------------
# Every wait in this file has a deadline, and on 2026-12-10 the run still sat in
# one for nineteen minutes: a bounded read that never returns is indistinguishable
# from a deadline that was never reached, so a deadline alone is not a bound. A
# job outside this thread kills the child if the check overruns, which ends the
# blocked read and lets the check record could-not-run with the last line it got.
function Arm-Kill($process, $seconds, $label) {
  if ($null -eq $process) { return $null }
  $procId = $process.Id
  return Start-Job -ScriptBlock {
    param($id, $wait, $name)
    Start-Sleep -Seconds $wait
    if (Get-Process -Id $id -ErrorAction SilentlyContinue) {
      try { Stop-Process -Id $id -Force; Write-Output "killed $name after $wait s" } catch { Write-Output "could not kill $name" }
    }
  } -ArgumentList $procId, $seconds, $label
}

# The coarser backstop, kept from 1dde60f2: the worker bounds the conversation, and this kills
# any bridge process still alive after ninety seconds whatever the worker believes, by command
# line rather than by handle. Two independent ways to end the same child.
function Arm-Kill-Bridge($seconds, $label) {
  return Start-Job -ScriptBlock {
    param($wait, $name)
    Start-Sleep -Seconds $wait
    $found = @(Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
      Where-Object { $_.CommandLine -like '*media-smtc.ps1*' })
    foreach ($p in $found) { try { Stop-Process -Id $p.ProcessId -Force; Write-Output "killed $name pid $($p.ProcessId) after $wait s" } catch { } }
    if ($found.Count -eq 0) { Write-Output "no $name process was alive after $wait s" }
  } -ArgumentList $seconds, $label
}

function Disarm-Kill($job) {
  if ($null -eq $job) { return }
  try { Stop-Job $job -ErrorAction SilentlyContinue } catch { }
  try { Remove-Job $job -Force -ErrorAction SilentlyContinue } catch { }
}

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms

# --- harness primitives -----------------------------------------------------
# Every stream here is read by exactly one background thread and buffered.
# Reading with ReadLineAsync and abandoning the task on a timeout puts a second
# read on the same stream, which throws "The stream is currently in use by a
# previous operation" - and the day it stops throwing it hands back stale
# lines instead. One reader per stream, and a queue in front of it.
if (-not ('LinePump' -as [type])) {
  Add-Type @"
using System;
using System.Collections.Concurrent;
using System.IO;
using System.Threading;

public class LinePump {
  private readonly BlockingCollection<string> _q = new BlockingCollection<string>();
  private volatile bool _done;

  public LinePump(TextReader reader) {
    Thread t = new Thread(delegate() {
      try {
        string l;
        while ((l = reader.ReadLine()) != null) { _q.Add(l); }
      } catch (Exception) {
      } finally {
        _done = true;
        try { _q.CompleteAdding(); } catch (Exception) { }
      }
    });
    t.IsBackground = true;
    t.Start();
  }

  public LinePump(Stream stream) : this(new StreamReader(stream)) { }

  public bool TryRead(int timeoutMs, out string line) {
    string s;
    if (_q.TryTake(out s, timeoutMs)) { line = s; return true; }
    line = null;
    return false;
  }

  public bool Finished { get { return _done && _q.Count == 0; } }
}
"@
}

# The bridge conversation, in one worker with a budget. Nothing inside it can hold the run:
# the caller waits on the task with a hard timeout, and a write that never returns is one of the
# outcomes rather than a stall.
if (-not ('BridgeProbe' -as [type])) {
  Add-Type @"
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;

public class BridgeProbe {
  public string Outcome = "silent";
  public string Line = "";
  public string Ack = "";
  public string Stderr = "";
  public string Seen = "";
  public int ExitCode = int.MinValue;
  public long Ms = 0;
  public long LineMs = 0;

  public static Task<BridgeProbe> Start(string exe, string args, int budgetMs) {
    return Task.Run(delegate() { return Run(exe, args, budgetMs); });
  }

  static BridgeProbe Run(string exe, string args, int budgetMs) {
    BridgeProbe r = new BridgeProbe();
    ProcessStartInfo psi = new ProcessStartInfo(exe, args);
    psi.RedirectStandardInput = true;
    psi.RedirectStandardOutput = true;
    psi.RedirectStandardError = true;
    psi.UseShellExecute = false;
    psi.CreateNoWindow = true;
    Process p = new Process();
    p.StartInfo = psi;
    BlockingCollection<string> oq = new BlockingCollection<string>();
    BlockingCollection<string> eq = new BlockingCollection<string>();
    Stopwatch sw = Stopwatch.StartNew();
    try { p.Start(); } catch (Exception ex) { r.Outcome = "start-failed"; r.Stderr = ex.Message; return r; }
    Thread to = new Thread(delegate() { try { string l; while ((l = p.StandardOutput.ReadLine()) != null) oq.Add(l); } catch (Exception) { } finally { try { oq.CompleteAdding(); } catch (Exception) { } } });
    Thread te = new Thread(delegate() { try { string l; while ((l = p.StandardError.ReadLine()) != null) eq.Add(l); } catch (Exception) { } finally { try { eq.CompleteAdding(); } catch (Exception) { } } });
    to.IsBackground = true; te.IsBackground = true; to.Start(); te.Start();

    List<string> seen = new List<string>();
    string line = null;
    while (sw.ElapsedMilliseconds < budgetMs && line == null) {
      string l;
      if (!oq.TryTake(out l, 200)) {
        if (p.HasExited && oq.IsAddingCompleted) break;
        continue;
      }
      if (l.Contains("\"type\":\"media\"") || l.Contains("\"type\":\"error\"")) { line = l; }
      else if (seen.Count < 6) { seen.Add(l); }
    }
    r.Seen = string.Join(", ", seen.ToArray());
    if (line == null) {
      r.Outcome = p.HasExited ? "exited" : "silent";
      if (p.HasExited) { try { r.ExitCode = p.ExitCode; } catch (Exception) { } }
      Finish(p, eq, r);
      r.Ms = sw.ElapsedMilliseconds;
      return r;
    }
    r.Line = line;
    r.LineMs = sw.ElapsedMilliseconds;
    r.Outcome = line.Contains("\"type\":\"error\"") ? "error" : "media";

    // The command, on its own thread: a child that stopped reading its stdin never returns
    // from WriteLine, and that has no deadline of its own.
    Thread w = new Thread(delegate() { try { p.StandardInput.WriteLine("{\"action\":\"pause\"}"); p.StandardInput.Flush(); } catch (Exception) { } });
    w.IsBackground = true;
    w.Start();
    if (!w.Join(2000)) { r.Outcome = "stdin-blocked"; Finish(p, eq, r); r.Ms = sw.ElapsedMilliseconds; return r; }

    long ackUntil = sw.ElapsedMilliseconds + 15000;
    while (sw.ElapsedMilliseconds < ackUntil && r.Ack == "") {
      string l;
      if (!oq.TryTake(out l, 200)) { continue; }
      if (l.Contains("\"type\":\"ack\"")) { r.Ack = l; }
    }
    Finish(p, eq, r);
    r.Ms = sw.ElapsedMilliseconds;
    return r;
  }

  static void Finish(Process p, BlockingCollection<string> eq, BridgeProbe r) {
    try { if (!p.HasExited) { p.Kill(true); } } catch (Exception) { try { p.Kill(); } catch (Exception) { } }
    try { p.WaitForExit(3000); } catch (Exception) { }
    List<string> errs = new List<string>();
    string e;
    while (eq.TryTake(out e, 50)) { if (errs.Count < 8) { errs.Add(e); } else { errs.Add("(+ more stderr lines)"); break; } }
    string joined = string.Join(" | ", errs.ToArray());
    if (joined.Length > 1200) { joined = joined.Substring(0, 1200) + " ..."; }
    r.Stderr = joined;
  }
}
"@
}

if (-not ('W32' -as [type])) {
  Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public class W32 {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr p);

  public delegate bool EnumProc(IntPtr h, IntPtr p);

  public static IntPtr[] WindowsOf(uint pid) {
    List<IntPtr> found = new List<IntPtr>();
    EnumWindows(delegate(IntPtr h, IntPtr p) {
      uint owner;
      GetWindowThreadProcessId(h, out owner);
      if (owner == pid && IsWindowVisible(h)) { found.Add(h); }
      return true;
    }, IntPtr.Zero);
    return found.ToArray();
  }
}
"@
}

# --- why the app went quiet -------------------------------------------------
# A row that times out against the app has to separate three worlds: the app exited, the app is alive
# but that one op never came back, or the app is alive and still answering other ops. Without this
# every such row reads "no reply", and a crash, a blocked event loop and one hung handler look
# identical from outside. The app is also started with stdout and stderr redirected into the results
# directory, so the artifact carries the app's own words and not only the harness's reading of its
# silence.
function Start-App([string]$tag, [string[]]$extraArgs = @()) {
  $outFile = Join-Path $OutDir "app-$tag.out.txt"
  $errFile = Join-Path $OutDir "app-$tag.err.txt"
  $startArgs = @{ FilePath = $AppPath; PassThru = $true; RedirectStandardOutput = $outFile; RedirectStandardError = $errFile }
  if ($extraArgs -and $extraArgs.Count -gt 0) { $startArgs['ArgumentList'] = $extraArgs }
  $p = Start-Process @startArgs
  return [pscustomobject]@{ proc = $p; out = $outFile; err = $errFile }
}

function Get-AppTail([string]$file, [int]$n = 6) {
  try {
    if ($file -and (Test-Path $file)) {
      $lines = @(Get-Content -Path $file -Tail $n -ErrorAction SilentlyContinue | Where-Object { $_ -and $_.Trim() })
      if ($lines.Count -gt 0) { return ($lines -join ' | ') }
    }
  } catch { }
  return ''
}

function Get-SilenceCause($appState, $conn, $reader) {
  $parts = @()
  $proc = $null
  if ($appState) { $proc = $appState.proc }
  if ($proc) {
    try {
      if (Get-Process -Id $proc.Id -ErrorAction SilentlyContinue) {
        $parts += "app alive (pid $($proc.Id))"
      } else {
        $code = $null
        try { $code = $proc.ExitCode } catch { }
        if ($null -ne $code) { $parts += "app EXITED with code $code" } else { $parts += 'app EXITED (code not available)' }
      }
    } catch { $parts += "app liveness unknown: $($_.Exception.Message)" }
  } else {
    $parts += 'no handle on the app process'
  }
  if ($conn -and $reader) {
    $again = Invoke-Pipe $conn $reader ([ordered]@{ v = 1; id = 'cause-probe'; op = 'state' }) 2000
    if ($again -and $again.ok) { $parts += 'a second state op DID answer, so the app and its pipe are alive and the op that failed is the one that never came back' }
    else { $parts += 'a second state op also got no answer, so the app is not serving its pipe at all' }
  }
  $errFile = ''
  if ($appState) { $errFile = $appState.err }
  if (-not $errFile) {
    $parts += 'app stderr: not captured for this pipe'
  } else {
    $tail = Get-AppTail $errFile 6
    if ($tail) { $parts += "app stderr: $tail" } else { $parts += 'app stderr: empty' }
  }
  return ($parts -join '; ')
}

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
  return [W32]::GetForegroundWindow()
}

# --- named pipe helpers -----------------------------------------------------
$pipeName = 'lucid-island-v1'

# The handshake verdict, in one function so the planted cases below can drive it without an app.
#
# Rule, learned the hard way on 2026-12-11: when a harness reports that a process stopped answering, the
# first thing read is that process's own log, not the harness's verdict. Run 48728969533 said the app went
# silent after the handshake, and its own pipe-diag.log said it was listening, heartbeat lag 0-14ms, and
# answering ops. A verdict about a process that never consults the process is a claim, not a measurement.
# That run's real defect was this side: the client had attached to an older instance still listening on the
# same name, so the banner now carries the pid and this function refuses to pass a handshake it cannot tie
# to the process the check started.
function Judge-Banner($hello, $appPid, $otherIds, $handshakeMs, $harnessPid) {
  if (-not $hello) {
    return @{ status = 'fail'; detail = "no handshake object on \\.\pipe\$pipeName within 5s" }
  }
  if (-not $hello.pid) {
    return @{ status = 'could-not-run'; detail = ("the banner on \\.\pipe\{0} carries no pid, so which process answered cannot be proved (app={1} version={2})" -f $pipeName, $hello.app, $hello.version) }
  }
  if ([int]$hello.pid -ne [int]$appPid) {
    return @{ status = 'could-not-run'; detail = ("\\.\pipe\{0} was answered by pid {1}, not the pid {2} this check started; other 'LUCID Island' processes: {3}. The silence after this handshake is the wrong process's, not the product's" -f $pipeName, $hello.pid, $appPid, $otherIds) }
  }
  if ($hello.app -eq 'lucid-island' -and $hello.v -eq 1 -and $hello.caps -contains 'notify') {
    return @{ status = 'pass'; detail = ("app={0} version={1} caps={2} pid={3} (the process this check started) in {4}ms; harness pid {5}, others {6}" -f $hello.app, $hello.version, ($hello.caps -join ','), $hello.pid, $handshakeMs, $harnessPid, $otherIds) }
  }
  return @{ status = 'fail'; detail = ("the banner from pid {0} is not a lucid-island v1 banner with the notify cap: app={1} v={2} caps={3}" -f $hello.pid, $hello.app, $hello.v, ($hello.caps -join ',')) }
}

function Read-PipeLine($pump, $timeoutMs) {
  $line = $null
  if ($pump.TryRead($timeoutMs, [ref]$line)) { return $line }
  return $null
}

# One request, with a budget on each half and both halves printed.
#
# On 2026-12-10 run 48549416854 the handshake answered in 92 ms and the next request on the same pipe
# was recorded TEN MINUTES later, and the one after that never came back at all: the run sat there
# until its own 24-minute self-kill. Every wait inside the old Invoke-Pipe had a deadline and it still
# sat, which means the call that held it was not a wait - it was $writer.WriteLine/Flush, which has no
# deadline of its own and does not return when the peer stops reading. So the write is done on the raw
# stream as an async task and waited on with a hard timeout, the reply wait keeps its own deadline, and
# both print with their timings: a reader of the log can now tell "the app did not answer" from "the
# harness did not ask". A blocked write comes back as a marked object rather than $null, so the row
# can say which of the two happened instead of guessing.
# The cause probe. Whoever owns the pipe being written sets this to a script block that returns the
# cause text, because the cause needs the app process handle and that pipe's reader, and Invoke-Pipe has
# neither. When it is not set, a blocked write says so instead of pretending it measured something.
$script:silenceProbe = $null
$script:inCauseProbe = $false

function Invoke-Pipe($conn, $reader, $obj, $timeoutMs = 5000, $writeTimeoutMs = 3000) {
  # Every caller passes either the pipe client or the StreamWriter wrapped around it; the write needs
  # the underlying stream so it can be an async task with a deadline.
  $client = if ($conn -is [System.IO.StreamWriter]) { $conn.Flush(); $conn.BaseStream } else { $conn }
  if ($obj.id -and $obj.id -notlike "*#$($script:attempt)") { $obj.id = "$($obj.id)#$($script:attempt)" }
  $json = ($obj | ConvertTo-Json -Compress -Depth 6)
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json + "`n")

  # The write is issued as BeginWrite and waited on through its own AsyncWaitHandle. WriteAsync on a
  # NamedPipeClientStream whose handle was opened without PipeOptions.Asynchronous does not complete: on
  # 2026-12-11 every state, notify and view write on the pipe check blocked for the full 3000ms while the
  # app's own diag showed it listening, heartbeating at 0-14ms and answering a write that arrived through
  # a StreamWriter on the same pipe. The handles are now opened asynchronous, and the wait is on the
  # IAsyncResult rather than on a Task, so the deadline holds whatever the handle is.
  $writeClock = [System.Diagnostics.Stopwatch]::StartNew()
  $ar = $client.BeginWrite($bytes, 0, $bytes.Length, $null, $null)
  $finished = $ar.AsyncWaitHandle.WaitOne($writeTimeoutMs)
  if ($finished) {
    try { $client.EndWrite($ar) } catch { $finished = $false; $writeErr = $_.Exception.Message }
  }
  if (-not $finished) {
    Write-Host ("[pipe] op={0} write=BLOCKED(>{1}ms) reply=- window={2}ms" -f $obj.id, $writeTimeoutMs, $timeoutMs)
    # Every silence in this script passes through here, so this is where the cause is measured rather
    # than in each caller. $script:inCauseProbe stops the probe's own write from probing again: the probe
    # writes to the same pipe, and an unguarded call would recurse until the run's self-kill.
    $cause = ''
    if ($script:silenceProbe -and -not $script:inCauseProbe) {
      $script:inCauseProbe = $true
      try { $cause = [string](& $script:silenceProbe) } catch { $cause = "the cause could not be read: $($_.Exception.Message)" } finally { $script:inCauseProbe = $false }
    }
    if (-not $cause) {
      # Two different situations, and they read differently: no probe was ever set for this pipe,
      # or this is the probe's own write and probing it again would recurse.
      $cause = if ($script:inCauseProbe) { 'this is the cause probe''s own write, so it was not probed again' } else { 'no cause probe is set for this pipe, so this layer names no cause' }
    }
    Write-Host ("[pipe] {0}: the write did not return within {1}ms - the app stopped reading its pipe: {2}" -f $obj.id, $writeTimeoutMs, $cause)
    return @{ __writeBlocked = $true; id = $obj.id; cause = $cause }
  }
  $writeMs = [int]$writeClock.ElapsedMilliseconds

  # The reply window opens when the write returns, not when the op was attempted. Otherwise a write
  # that took ten minutes is printed as a reply that took ten minutes, which is what happened on
  # 2026-12-10 and sent two lanes looking for a slow handler.
  $writeClock.Restart()
  $dropped = 0
  $droppedSample = ''
  while ($writeClock.ElapsedMilliseconds -lt $timeoutMs) {
    $line = Read-PipeLine $reader 500
    if ($null -eq $line) { continue }
    $msg = $null
    try { $msg = $line | ConvertFrom-Json } catch { $msg = $null }
    if ($null -eq $msg) {
      # A line that will not parse is not silence: count it and keep a sample, so a malformed reply
      # and an absent one never print the same thing.
      $dropped += 1
      if (-not $droppedSample) { $droppedSample = $line }
      continue
    }
    if ($msg -and $msg.id -eq $obj.id) {
      $replyMs = [int]$writeClock.ElapsedMilliseconds
      $tail = ''
      if ($dropped -gt 0) {
        $sample = [string]$droppedSample
        if ($sample.Length -gt 80) { $sample = $sample.Substring(0, 80) + '...' }
        $tail = " dropped=$dropped sample=$sample"
      }
      Write-Host ("[pipe] op={0} write={1}ms reply={2}ms window={3}ms ok={4}{5}" -f $obj.id, $writeMs, $replyMs, $timeoutMs, $msg.ok, $tail)
      return $msg
    }
  }
  $tailNone = ''
  if ($dropped -gt 0) {
    $sample = [string]$droppedSample
    if ($sample.Length -gt 80) { $sample = $sample.Substring(0, 80) + '...' }
    $tailNone = " dropped=$dropped sample=$sample"
  }
  Write-Host ("[pipe] op={0} write={1}ms reply=NONE window={2}ms{3}" -f $obj.id, $writeMs, $timeoutMs, $tailNone)
  return $null
}

# ===========================================================================
# 0. Harness self-test: the line reader every other check depends on.
#    A reader started twice on one stream throws once and then returns stale
#    lines. Prove the shape here, on the machine that runs the checks.
# ===========================================================================
try {
  $testName = "lucid-island-verify-" + [guid]::NewGuid().ToString('N')
  $server = New-Object System.IO.Pipes.NamedPipeServerStream($testName, [System.IO.Pipes.PipeDirection]::Out, 1, [System.IO.Pipes.PipeTransmissionMode]::Byte, [System.IO.Pipes.PipeOptions]::Asynchronous)
  $wait = $server.WaitForConnectionAsync()
  $testClient = New-Object System.IO.Pipes.NamedPipeClientStream('.', $testName, [System.IO.Pipes.PipeDirection]::In)
  $testClient.Connect(5000)
  $wait.Wait(5000) | Out-Null
  $testWriter = New-Object System.IO.StreamWriter($server)
  $testWriter.AutoFlush = $true
  $pump = New-Object LinePump($testClient)

  $testWriter.WriteLine('first')
  $l1 = $null; $l2 = $null; $l3 = $null; $l4 = $null
  $got1 = $pump.TryRead(3000, [ref]$l1)
  $gotNone = $pump.TryRead(300, [ref]$l2)   # must time out cleanly, not throw, not eat the next line
  $testWriter.WriteLine('second')
  $testWriter.WriteLine('third')
  $got2 = $pump.TryRead(3000, [ref]$l3)
  $got3 = $pump.TryRead(3000, [ref]$l4)
  $testWriter.Dispose(); $server.Dispose(); $testClient.Dispose()

  if ($got1 -and (-not $gotNone) -and $got2 -and $got3 -and $l1 -eq 'first' -and $l3 -eq 'second' -and $l4 -eq 'third') {
    Add-Check 'harness.reader' 'pass' 'one reader per stream: a timed-out read is clean and the next lines still arrive in order' ''
  } else {
    Add-Check 'harness.reader' 'fail' ("line reader misbehaved: got1={0} timedOut={1} got2={2} got3={3} lines={4}/{5}/{6}" -f $got1, (-not $gotNone), $got2, $got3, $l1, $l3, $l4) ''
  }
} catch {
  Add-Check 'harness.reader' 'fail' "line reader self-test threw: $($_.Exception.Message)" ''
}

# --- the write path, measured before an app is involved ----------------------
# Every state, notify and view write in the pipe check blocked for its full 3000ms on 2026-12-11 while the
# app's own diag showed it listening and heartbeating. One suspect is the client's handle: a
# NamedPipeClientStream opened without PipeOptions.Asynchronous is a synchronous handle, and an async write
# on one need not complete. This case measures both handles on a pipe pair that has nothing to do with the
# app: the asynchronous one must deliver the line, and the synchronous one is measured and reported rather
# than asserted, because what it does on this runner is the evidence for or against that suspect.
function Invoke-SelfWrite($async) {
  $name = "lucid-island-selftest-w-$([guid]::NewGuid().ToString('N').Substring(0,8))"
  $opts = if ($async) { [System.IO.Pipes.PipeOptions]::Asynchronous } else { [System.IO.Pipes.PipeOptions]::None }
  $server = New-Object System.IO.Pipes.NamedPipeServerStream($name, [System.IO.Pipes.PipeDirection]::InOut, 1, [System.IO.Pipes.PipeTransmissionMode]::Byte, [System.IO.Pipes.PipeOptions]::Asynchronous)
  $wait = $server.WaitForConnectionAsync()
  $client = New-Object System.IO.Pipes.NamedPipeClientStream('.', $name, [System.IO.Pipes.PipeDirection]::InOut, $opts)
  $client.Connect(3000)
  $null = $wait.Wait(3000)
  $sreader = New-Object System.IO.StreamReader($server)
  $spump = New-Object LinePump($sreader)
  $creader = New-Object LinePump($client)
  $clock = [System.Diagnostics.Stopwatch]::StartNew()
  $r = Invoke-Pipe $client $creader ([ordered]@{ v = 1; id = 'selfwrite'; op = 'state' }) 500 2000
  $ms = [int]$clock.ElapsedMilliseconds
  $blocked = [bool]($r -and $r.__writeBlocked)
  $line = $null
  $landed = $spump.TryRead(2000, [ref]$line)
  try { $client.Dispose(); $server.Dispose() } catch { }
  return @{ blocked = $blocked; landed = $landed; line = $line; ms = $ms }
}
try {
  $a = Invoke-SelfWrite $true
  $syncNote = ''
  try {
    $sy = Invoke-SelfWrite $false
    $syncNote = if ($sy.blocked) { "a client opened WITHOUT PipeOptions.Asynchronous blocked its write (>2000ms) and the line never landed - the suspect is confirmed on this runner" } else { ("a client opened WITHOUT PipeOptions.Asynchronous wrote in {0}ms and the line landed, so the handle kind is not the cause and the block is elsewhere" -f $sy.ms) }
  } catch {
    $syncNote = "the synchronous-handle case could not be run: $($_.Exception.Message)"
  }
  if ($a.blocked -or (-not $a.landed)) {
    Add-Check 'harness.writer' 'fail' ("the asynchronous client's write did not reach the other end: blocked={0} landed={1} in {2}ms; {3}" -f $a.blocked, $a.landed, $a.ms, $syncNote) ''
  } else {
    Add-Check 'harness.writer' 'pass' ("an asynchronous client's write landed on the other end in {0}ms; {1}" -f $a.ms, $syncNote) ''
  }
} catch {
  Add-Check 'harness.writer' 'could-not-run' "the write-path self-test could not run: $($_.Exception.Message)" ''
}

# --- the pid assertion, driven against the banner it replaces -----------------
# A check that has only ever passed is the same shape as an artifact nobody read. These four cases are
# the old banner (no pid), the wrong process's banner, the right one, and a banner that is not this app's.
# The first two must NOT pass: before this change the old banner was a pass, which is the defect.
try {
  $cases = @(
    @{ name = 'old banner, no pid';      hello = [pscustomobject]@{ v = 1; app = 'lucid-island'; version = '1.0.0'; caps = @('notify','calendar','assistant') }; pid = 4242; want = 'could-not-run' },
    @{ name = 'answered by another pid'; hello = [pscustomobject]@{ v = 1; app = 'lucid-island'; version = '1.0.0'; caps = @('notify','calendar','assistant'); pid = 999 }; pid = 4242; want = 'could-not-run' },
    @{ name = 'this check''s own pid';   hello = [pscustomobject]@{ v = 1; app = 'lucid-island'; version = '1.0.0'; caps = @('notify','calendar','assistant'); pid = 4242 }; pid = 4242; want = 'pass' },
    @{ name = 'not a lucid-island banner'; hello = [pscustomobject]@{ v = 1; app = 'lucid-agent'; version = '1.0.0'; caps = @('timer'); pid = 4242 }; pid = 4242; want = 'fail' }
  )
  $wrong = @()
  foreach ($c in $cases) {
    $r = Judge-Banner $c.hello $c.pid 'none' 12 $PID
    if ($r.status -ne $c.want) { $wrong += ("{0}: wanted {1}, got {2} - {3}" -f $c.name, $c.want, $r.status, $r.detail) }
  }
  $noBanner = Judge-Banner $null 4242 'none' 5000 $PID
  if ($noBanner.status -ne 'fail') { $wrong += ("no banner at all: wanted fail, got {0}" -f $noBanner.status) }
  if ($wrong.Count -eq 0) {
    Add-Check 'banner.pid' 'pass' ("4 planted banners and an absent one: the old banner without a pid is {0}, another process's pid is {1}, this check's own pid is pass, a foreign banner is fail" -f 'could-not-run', 'could-not-run') ''
  } else {
    Add-Check 'banner.pid' 'fail' ("the handshake judge does not fail the cases it must: " + ($wrong -join '; ')) ''
  }
} catch {
  Add-Check 'banner.pid' 'could-not-run' "the planted banner cases could not be run: $($_.Exception.Message)" ''
}

# The job allows thirty minutes. If this script is still inside a check at
# twenty-four, kill it here: results.json already names the check in flight, and a
# step that ends with a partial record is worth more than a cancelled run that
# ends with none.
$selfJob = Arm-Kill (Get-Process -Id $PID) 1440 'the verifier itself'

# ===========================================================================
# 1. Windows named pipe: handshake, request/response, event stream
# ===========================================================================
$app = $null
Set-Check-Name 'pipe'
try {
  if (-not (Test-Path $AppPath)) { throw "app not found: $AppPath" }
  $appState = Start-App 'pipe'
  $app = $appState.proc
  $deadline = (Get-Date).AddSeconds(45)
  while ((Get-Date) -lt $deadline -and -not (Get-Process -Id $app.Id -ErrorAction SilentlyContinue)) { Start-Sleep -Milliseconds 500 }

  # Which pipe, and which process on each end. An app that opens one pipe while the harness connects to
  # another - same name in a different session, or a second instance left running from the previous run -
  # looks exactly like an app that does not read, so that possibility is named here rather than assumed
  # away: on 2026-12-10 every write blocked and this is the cheapest way to exclude the wrong-pipe case.
  $others = @(Get-Process -Name 'LUCID Island' -ErrorAction SilentlyContinue | Where-Object { $_.Id -ne $app.Id })
  $otherIds = if ($others.Count -gt 0) { ($others | ForEach-Object { $_.Id }) -join ',' } else { 'none' }
  Write-Host ("[pipe] harness pid {0} connecting to \\.\pipe\{1}; app pid {2}; other 'LUCID Island' processes running: {3}" -f $PID, $pipeName, $app.Id, $otherIds)

  $client = New-Object System.IO.Pipes.NamedPipeClientStream('.', $pipeName, [System.IO.Pipes.PipeDirection]::InOut, [System.IO.Pipes.PipeOptions]::Asynchronous)
  $client.Connect(20000)
  $reader = New-Object LinePump($client)
  # Later sections share this writer; Invoke-Pipe writes through its BaseStream so the write can be
  # bounded, and AutoFlush keeps the two from interleaving.
  $writer = New-Object System.IO.StreamWriter($client)
  $writer.AutoFlush = $true
  $script:silenceProbe = { Get-SilenceCause $appState $writer $reader }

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
  # The verdict comes from Judge-Banner, which the planted cases below drive against the old banner.
  $verdict = Judge-Banner $hello $app.Id $otherIds $handshakeMs $PID
  Add-Check 'pipe.handshake' $verdict.status $verdict.detail ''

  $st = Invoke-Pipe $client $reader ([ordered]@{ v = 1; id = 'verify-state'; op = 'state' })
  if ($st -and $st.__writeBlocked) {
    # The blocked branch is the one a silence takes, and it used to print a hardcoded "cause not measured"
    # while Get-SilenceCause sat defined and unreferenced: an instrument that existed, was correct, and
    # nothing called on the one path that needed it. 10 Dec, run 48587051918, every write after a 14ms
    # handshake blocked for 3000ms and the run could say nothing about why.
    Add-Check 'pipe.state' 'could-not-run' ("the state request could not be written: the app stopped answering after the handshake. " + (Get-SilenceCause $appState $writer $reader) + ", so whether it answers is unmeasured") ''
  } elseif ($st -and $st.ok) {
    Add-Check 'pipe.state' 'pass' ("ok=true, nowPlaying={0}, timer={1}" -f ($null -ne $st.result.nowPlaying), $st.result.timer.status) ''
  } else {
    Add-Check 'pipe.state' 'fail' ("state request did not come back ok. " + (Get-SilenceCause $appState $writer $reader)) ''
  }

  $notify = Invoke-Pipe $client $reader ([ordered]@{ v = 1; id = 'verify-notify'; op = 'notify'; title = 'verification'; body = 'pipe notify'; source = 'verify' })
  $st2 = Invoke-Pipe $client $reader ([ordered]@{ v = 1; id = 'verify-state2'; op = 'state' })
  $found = $false
  if ($st2 -and $st2.result.notifications) {
    $found = [bool]($st2.result.notifications | Where-Object { $_.title -eq 'verification' })
  }
  if ($notify -and $notify.__writeBlocked) {
    Add-Check 'pipe.notify' 'could-not-run' ("the notify request could not be written: the app stopped answering after the handshake. " + (Get-SilenceCause $appState $writer $reader) + ", so whether it accepts a notification is unmeasured") ''
  } elseif ($notify -and $notify.ok -and $found) {
    Add-Check 'pipe.notify' 'pass' 'notification accepted and visible in state' ''
  } else {
    Add-Check 'pipe.notify' 'fail' ("notification was not visible in the next state. " + (Get-SilenceCause $appState $writer $reader)) ''
  }

  $view = Invoke-Pipe $client $reader ([ordered]@{ v = 1; id = 'verify-view'; op = 'view'; mode = 'panel' })
  Start-Sleep -Milliseconds 900
  $shot = Save-Screenshot 'pipe-panel'
  if ($view -and $view.__writeBlocked) {
    Add-Check 'pipe.view' 'could-not-run' ("the view request could not be written: the app stopped answering after the handshake. " + (Get-SilenceCause $appState $writer $reader)) $shot
  } elseif ($view -and $view.ok) {
    Add-Check 'pipe.view' 'pass' 'view op accepted; panel requested' $shot
  } else {
    Add-Check 'pipe.view' 'fail' ("view op was not accepted. " + (Get-SilenceCause $appState $writer $reader)) $shot
  }

  $client.Dispose()
} catch {
  Add-Check 'pipe' 'could-not-run' "named pipe check failed: $($_.Exception.Message)" (Save-Screenshot 'pipe-error')
}

# ===========================================================================
# 1b. The desk agent's pipe. One agent, one pipe: the countdown and the media
#     session live on lucid-agent-v1, so that is where they are verified. The
#     island's own pipe no longer advertises either, and a row here is the only
#     thing that would notice if the shell stopped spawning its agent.
# ===========================================================================
Set-Check-Name 'agent'
$agentPipe = 'lucid-agent-v1'
try {
  $ac = New-Object System.IO.Pipes.NamedPipeClientStream('.', $agentPipe, [System.IO.Pipes.PipeDirection]::InOut, [System.IO.Pipes.PipeOptions]::Asynchronous)
  $ac.Connect(20000)
  $areader = New-Object LinePump($ac)
  $awriter = New-Object System.IO.StreamWriter($ac)
  $awriter.AutoFlush = $true
  # The agent pipe is a different pipe on the same app, so the liveness part is still the app's and the
  # probe must go to this pipe, not the shell's.
  $script:silenceProbe = { Get-SilenceCause $appState $awriter $areader }

  $ahello = $null
  $deadline = (Get-Date).AddSeconds(5)
  while ((Get-Date) -lt $deadline) {
    $line = Read-PipeLine $areader 400
    if ($null -eq $line) { continue }
    $m = $line | ConvertFrom-Json
    if ($m.app) { $ahello = $m; break }
  }
  if ($ahello -and $ahello.app -eq 'lucid-agent' -and ($ahello.caps -contains 'timer') -and ($ahello.caps -contains 'media')) {
    Add-Check 'agent.handshake' 'pass' ("app={0} version={1} caps={2}" -f $ahello.app, $ahello.version, ($ahello.caps -join ',')) ''
  } else {
    Add-Check 'agent.handshake' 'fail' ("no lucid-agent handshake on \\.\pipe\{0} within 5s - the shell spawns the agent from resources/agent, so a missing one means the package or the spawn is wrong" -f $agentPipe) ''
  }

  $t1 = Invoke-Pipe $awriter $areader ([ordered]@{ v = 1; id = 'agent-timer-start'; op = 'timer'; action = 'start'; minutes = 1 }) 5000
  $t2 = Invoke-Pipe $awriter $areader ([ordered]@{ v = 1; id = 'agent-timer-stop'; op = 'timer'; action = 'stop' }) 5000
  $t3 = Invoke-Pipe $awriter $areader ([ordered]@{ v = 1; id = 'agent-timer-unknown'; op = 'timer'; action = 'explode' }) 5000
  $startOk = [bool]($t1 -and $t1.ok -and $t1.result.accepted -and $t1.result.timer.status -eq 'running')
  $stopOk = [bool]($t2 -and $t2.ok -and $t2.result.accepted -and $t2.result.timer.status -eq 'idle')
  # An unknown action must answer ok=false, so requiring $t3.ok here made this row impossible to pass:
  # the app's correct reply (ok=false, error=unknown_timer_action, result.accepted=false) failed it every
  # time. The assertion asks for the reply the protocol defines, and the row prints all three replies.
  $unknownOk = [bool]($t3 -and (-not $t3.ok) -and (-not $t3.result.accepted) -and $t3.error -eq 'unknown_timer_action')
  $timerBlocked = @(@($t1, $t2, $t3) | Where-Object { $_ -and $_.__writeBlocked }).Count
  if ($startOk -and $stopOk -and $unknownOk) {
    Add-Check 'agent.timer' 'pass' 'start runs, stop cancels, an unknown action answers accepted=false, each with the id it was asked with' ''
  } elseif ($timerBlocked -eq 3) {
    # Not one of the three ops could be written, so the app's timer was never asked anything. That is a
    # transport block on this pipe, not a verdict on the product: on 2026-12-10 this row read 'fail' here
    # while the pipe was closed, which is a red on a thing nobody measured.
    Add-Check 'agent.timer' 'could-not-run' ('none of the three timer ops could be written, so the timer was never asked: ' + $t1.cause) ''
  } else {
    Add-Check 'agent.timer' 'fail' ("start={0} stop={1} unknown={2}" -f ($t1 | ConvertTo-Json -Compress -Depth 4), ($t2 | ConvertTo-Json -Compress -Depth 4), ($t3 | ConvertTo-Json -Compress -Depth 4)) ''
  }
  $ac.Dispose()
} catch {
  Add-Check 'agent' 'could-not-run' "agent pipe check failed: $($_.Exception.Message)" ''
}

# ===========================================================================
# 2. WinRT media bridge (the Windows media session)
# ===========================================================================
Set-Check-Name 'media.bridge'
try {
  $bridge = Join-Path (Get-Location) 'resources/media-smtc.ps1'
  if (-not (Test-Path $bridge)) { throw "bridge script not found at $bridge" }

  # Everything that talks to the bridge runs inside one C# worker with a budget: start, the
  # first media line, the command write, the ack, the kill. Every wait in here was already
  # bounded and the run still sat for nineteen minutes, which means the thing that held it was
  # not a wait. It was one of the three calls that are not waits - the write to the bridge's
  # stdin (a child that has stopped reading never returns it: an unbounded write to such a peer
  # was still blocked at 15s here, and the bounded form returned at 3.05s), the process start,
  # or the kill. The PowerShell side now waits on the worker with a hard timeout, so no call
  # inside can hold the run: if the budget passes, the worker is abandoned and the row says so.
  $budget = 45
  $bridgeKill = Arm-Kill-Bridge 90 'the media bridge'
  $task = [BridgeProbe]::Start('powershell.exe', "-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$bridge`"", $budget * 1000)
  $r = $null
  if ($task.Wait(($budget + 25) * 1000)) { $r = $task.Result }

  if ($null -eq $r) {
    # The worker was abandoned, so its child may still be running: end it here rather than
    # leaving it for the ninety-second backstop.
    Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
      Where-Object { $_.CommandLine -like '*media-smtc.ps1*' } |
      ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force } catch { } }
    Add-Check 'media.bridge' 'could-not-run' ("the bridge conversation did not finish in {0}s and was abandoned - no line, no ack, no verdict" -f ($budget + 25)) ''
  } elseif ($r.Outcome -eq 'exited') {
    Add-Check 'media.bridge' 'fail' ("the bridge exited with code {0} before any media line. stderr: {1}" -f $r.ExitCode, $r.Stderr) ''
  } elseif ($r.Outcome -eq 'silent') {
    Add-Check 'media.bridge' 'fail' ("the bridge stayed alive and printed no media line in {0}s. other lines first: {1} stderr: {2}" -f $budget, $r.Seen, $r.Stderr) ''
  } elseif ($r.Outcome -eq 'error') {
    Add-Check 'media.bridge' 'fail' ("bridge reported an error: {0}" -f $r.Line) ''
  } else {
    $msg = $r.Line | ConvertFrom-Json
    if ($msg.type -eq 'media') {
      $desc = if ($null -eq $msg.data) { 'no media session on this machine (data=null)' } else { "session: $($msg.data.title) / $($msg.data.artist)" }
      Add-Check 'media.bridge' 'pass' ("bridge emitted a media line: {0} (after {1}ms)" -f $desc, $r.LineMs) ''
    } else {
      Add-Check 'media.bridge' 'fail' ("bridge reported {0}: {1}" -f $msg.error, $msg.detail) ''
    }

    if ($r.Outcome -eq 'stdin-blocked') {
      Add-Check 'media.command' 'fail' 'the bridge never read its command: the write to its stdin did not return within 2s' ''
    } elseif ($r.Ack) {
      $a = $r.Ack | ConvertFrom-Json
      $note = if ($a.ok) { 'ok=true' } else { "ok=false, expected with no session to control: $($a.error)" }
      Add-Check 'media.command' 'pass' "pause reached the bridge and came back acknowledged ($note)" ''
    } else {
      Add-Check 'media.command' 'fail' 'no ack for the pause command within 15s' ''
    }
  }
  Disarm-Kill $bridgeKill
} catch {
  if ($bridgeKill) { Disarm-Kill $bridgeKill }
  Add-Check 'media.bridge' 'could-not-run' "media bridge check failed: $($_.Exception.Message)" ''
}

# ===========================================================================
# 3. Focus: showing and expanding must not take the keyboard, and the one
#    path that does ask for it (the Ask bar) must actually get a keystroke.
# ===========================================================================
Set-Check-Name 'focus'
try {
  $notepad = Start-Process notepad -PassThru
  $hwnd = [IntPtr]::Zero
  $deadline = (Get-Date).AddSeconds(20)
  while ((Get-Date) -lt $deadline -and $hwnd -eq [IntPtr]::Zero) {
    Start-Sleep -Milliseconds 300
    $notepad.Refresh()
    $hwnd = $notepad.MainWindowHandle
  }
  if ($hwnd -eq [IntPtr]::Zero) { throw 'notepad never produced a window, so there is no other app to hold the keyboard' }

  [W32]::ShowWindow($hwnd, 9) | Out-Null
  $before = [IntPtr]::Zero
  for ($i = 0; $i -lt 12; $i++) {
    [W32]::SetForegroundWindow($hwnd) | Out-Null
    Start-Sleep -Milliseconds 300
    $before = [W32]::GetForegroundWindow()
    if ($before -eq $hwnd) { break }
  }
  if ($before -ne $hwnd) {
    throw ("notepad would not come to the foreground (foreground={0}, notepad={1}), so focus delivery cannot be measured here" -f $before, $hwnd)
  }

  $client = New-Object System.IO.Pipes.NamedPipeClientStream('.', $pipeName, [System.IO.Pipes.PipeDirection]::InOut, [System.IO.Pipes.PipeOptions]::Asynchronous)
  $client.Connect(10000)
  $reader = New-Object LinePump($client)
  # This check opens its own client, so it writes through a writer for that client. It used to
  # reuse the pipe check's $writer, whose app had been restarted, and every call failed at Flush
  # with "Cannot access a closed pipe" - a red about the harness's own stale handle.
  $writer = New-Object System.IO.StreamWriter($client)
  $writer.AutoFlush = $true
  Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'f1'; op = 'show' }) | Out-Null
  Start-Sleep -Milliseconds 700
  $afterShow = [W32]::GetForegroundWindow()
  Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'f2'; op = 'view'; mode = 'panel' }) | Out-Null
  Start-Sleep -Milliseconds 900
  $afterPanel = [W32]::GetForegroundWindow()
  $shot = Save-Screenshot 'focus-after-expand'

  if ($afterShow -eq $hwnd -and $afterPanel -eq $hwnd) {
    Add-Check 'focus.unchanged' 'pass' 'foreground stayed on the other app through show and expand' $shot
  } else {
    Add-Check 'focus.unchanged' 'fail' ("foreground changed: before={0} afterShow={1} afterPanel={2} notepad={3}" -f $before, $afterShow, $afterPanel, $hwnd) $shot
  }

  # The strip is created focusable:false and shown with showInactive(), so by
  # design it never takes the keyboard. The one path that asks for it is the
  # Ask bar: window.lucid.focus(true) -> setFocusable(true) + focus(). Measure
  # that path - ask the way the Ask bar asks, type, read back what landed.
  $island = [IntPtr]::Zero
  if ($app) {
    $wins = [W32]::WindowsOf([uint32]$app.Id)
    if ($wins.Length -gt 0) { $island = $wins[0] }
  }
  $arm = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'k0'; op = 'eval'; js = 'window.__verifyKeys=[];document.addEventListener("keydown",function(e){window.__verifyKeys.push(e.key)},true);typeof window.lucid.focus' }) 6000
  $armValue = if ($arm -and $arm.ok -and $arm.result) { [string]$arm.result.value } else { '' }

  if ($armValue -ne 'function') {
    Add-Check 'focus.keystroke' 'fail' ("the renderer has no window.lucid.focus (got '{0}'), so the Ask bar cannot ask for the keyboard at all" -f $armValue) ''
  } else {
    $null = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'k1'; op = 'eval'; js = 'window.lucid.focus(true);"asked"' }) 6000
    Start-Sleep -Milliseconds 1200
    $fg = [W32]::GetForegroundWindow()
    [System.Windows.Forms.SendKeys]::SendWait('x')
    Start-Sleep -Milliseconds 800
    $probe = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'k2'; op = 'eval'; js = 'JSON.stringify({keys:window.__verifyKeys,hasFocus:document.hasFocus(),active:(document.activeElement&&(document.activeElement.id||document.activeElement.tagName))||null})' }) 6000
    $d = $null
    if ($probe -and $probe.ok -and $probe.result) { $d = $probe.result.value | ConvertFrom-Json }
    $keys = if ($d) { ($d.keys -join '') } else { '' }
    if ($d -and $keys -match 'x') {
      Add-Check 'focus.keystroke' 'pass' ("island took the keystroke after asking for focus (keys='{0}', document.hasFocus={1}, active={2}, foreground={3}, island hwnd={4})" -f $keys, $d.hasFocus, $d.active, $fg, $island) ''
    } else {
      if ($fg -ne $island) {
        Add-Check 'focus.keystroke' 'fail' ("focus(true) did not bring the island to the foreground (foreground={0}, island={1}), so the Ask bar path cannot take the keyboard this way" -f $fg, $island) ''
      } else {
        $got = if ($d) { "hasFocus={0} keys='{1}' active={2}" -f $d.hasFocus, $keys, $d.active } else { 'the page probe returned nothing' }
        Add-Check 'focus.keystroke' 'fail' ("the island was foreground but the keystroke did not reach the page: {0}" -f $got) ''
      }
    }
    $null = Invoke-Pipe $writer $reader ([ordered]@{ v = 1; id = 'k3'; op = 'eval'; js = 'window.lucid.focus(false);"released"' }) 6000
  }

  $client.Dispose()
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
Set-Check-Name 'card'
try {
  Get-Process -Name 'LUCID Island' -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Milliseconds 800
  $p = Start-Process -FilePath $AppPath -PassThru
  Start-Sleep -Seconds 8
  $client = New-Object System.IO.Pipes.NamedPipeClientStream('.', $pipeName, [System.IO.Pipes.PipeDirection]::InOut, [System.IO.Pipes.PipeOptions]::Asynchronous)
  $client.Connect(15000)
  $reader = New-Object LinePump($client)
  # This check opens its own client, so it writes through a writer for that client. It used to
  # reuse the pipe check's $writer, whose app had been restarted, and every call failed at Flush
  # with "Cannot access a closed pipe" - a red about the harness's own stale handle.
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
Set-Check-Name 'transparency'
try {
  Get-Process -Name 'LUCID Island' -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Milliseconds 800
  $p = Start-Process -FilePath $AppPath -PassThru
  Start-Sleep -Seconds 8
  $client = New-Object System.IO.Pipes.NamedPipeClientStream('.', $pipeName, [System.IO.Pipes.PipeDirection]::InOut, [System.IO.Pipes.PipeOptions]::Asynchronous)
  $client.Connect(15000)
  $reader = New-Object LinePump($client)
  # This check opens its own client, so it writes through a writer for that client. It used to
  # reuse the pipe check's $writer, whose app had been restarted, and every call failed at Flush
  # with "Cannot access a closed pipe" - a red about the harness's own stale handle.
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
foreach ($scale in $script:scales) {
  $name = "scale.$($scale.ToString('0.0'))"
  Set-Check-Name 'scale'
  try {
    Get-Process -Name 'LUCID Island' -ErrorAction SilentlyContinue | Stop-Process -Force
    Start-Sleep -Milliseconds 800
    $p = Start-Process -FilePath $AppPath -ArgumentList "--force-device-scale-factor=$scale" -PassThru
    Start-Sleep -Seconds 8
    $client = New-Object System.IO.Pipes.NamedPipeClientStream('.', $pipeName, [System.IO.Pipes.PipeDirection]::InOut, [System.IO.Pipes.PipeOptions]::Asynchronous)
    $client.Connect(15000)
    $reader = New-Object LinePump($client)
    $writer = New-Object System.IO.StreamWriter($client)
    $writer.AutoFlush = $true
    # This app was started by this block, so its handle is $p and no stderr was captured; the probe says
    # so rather than reporting an empty stderr it never read.
    $script:silenceProbe = { Get-SilenceCause @{ proc = $p; err = $null } $writer $reader }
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
      # No probe value means the question was never put to the app: on 2026-12-10 both scale rows read
      # 'fail' while the pipe was closed, which is a verdict on a product nobody measured.
      $why = if ($probe -and $probe.__writeBlocked) { 'the probe request could not be written: ' + $probe.cause } else { 'no reply to the renderer probe' }
      Add-Check $name 'could-not-run' $why $shot
    }
    $script:silenceProbe = $null
    try { $p | Stop-Process -Force } catch { }
  } catch {
    # Clear the probe before leaving: it captured this block's $p, $writer and $reader, and a probe
    # pointing at a finished scope would report a cause it cannot read on the next blocked write.
    $script:silenceProbe = $null
    Add-Check $name 'could-not-run' "scale check failed: $($_.Exception.Message)" ''
  }
}

# ===========================================================================
# results
# ===========================================================================
Get-Process -Name 'LUCID Island' -ErrorAction SilentlyContinue | Stop-Process -Force
# --- what was declared and what was measured must be the same list ----------
# A declared check that never recorded a verdict is named here as could-not-run rather than left absent:
# an absent row is what a reader cannot tell apart from a check that passed quietly.
$seen = @($script:checks | ForEach-Object { $_.name } | Sort-Object -Unique)
$never = @($script:expected | Where-Object { $seen -notcontains $_ })
if ($never.Count -gt 0) {
  foreach ($n in $never) { Add-Check $n 'could-not-run' 'declared in expected.json and never recorded a verdict' '' }
  Write-Host ("declared {0} check(s); {1} never ran: {2}" -f $script:expected.Count, $never.Count, ($never -join ', '))
}
$script:current = 'done'
$summary = Write-Results
Disarm-Kill $selfJob
$json = Get-Content (Join-Path $OutDir 'results.json') -Raw
Write-Host $json

if ($summary.failed -gt 0 -or $summary.couldNotRun -gt 0) { exit 1 }
exit 0
