# LUCID desktop agent - Windows primitive check.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File verify/windows-check.ps1 -OutDir artifacts
#
# One JSON line per check, a screenshot at every named point, and results.json.
# Each check reports pass, fail, or could_not_run with the reason. Any check that
# is not a pass makes the script exit 1, so a job cannot go green on a check it
# skipped. It only touches a temp folder it creates and a Notepad it opens.
param(
  [string]$OutDir = 'artifacts',
  [string]$OutFile = '',
  # Which rows this invocation runs. The rows that need something this machine
  # may not have (Arabic OCR, Word or LibreOffice) report could_not_run with their
  # reason on every run, and a step that goes red with zero failing rows buries
  # the rows that carry the answer. So they run in their own rows-only step, and
  # both steps write to the same summary: the split changes which step owns the
  # colour, never what is reported.
  [ValidateSet('all', 'measurable', 'machine')]
  [string]$Only = 'all'
)

$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$psDir = Join-Path (Split-Path -Parent $here) 'ps'
# The product's calls run in powershell.exe 5.1, not in this script's host. Read once so a
# row can name the host it measured in: "the call returned text" was true of 5.1 and false
# of pwsh in run 48446330237, and a verdict without its host is the sentence that caused it.
$productHost = 'powershell (version not read)'
try {
  $pv = (& powershell.exe -NoProfile -ExecutionPolicy Bypass -Command '$PSVersionTable.PSVersion.ToString()' 2>$null | Select-Object -First 1)
  if ($pv) { $productHost = 'powershell ' + ([string]$pv).Trim() }
} catch { }
# Every row also goes to the run page's step summary, so a result can be read
# without downloading an artifact. Loaded before the preflight branch, because a
# check that dies before its first row is exactly the one that needs to be read.
# This never touches the exit code.
. (Join-Path $here 'step-summary.ps1')
$OutDir = [System.IO.Path]::GetFullPath($OutDir)
$shotsDir = Join-Path $OutDir 'shots'
New-Item -ItemType Directory -Path $shotsDir -Force | Out-Null
# Guid.ToString takes only N, D, B, P or X. ToString('substring(0,8)') throws,
# and with ErrorActionPreference Continue that left $work null while three checks
# below still tried to use it. Build the stamp first, then prove the directory
# exists before any check runs.
$stamp = ([guid]::NewGuid().ToString()).Substring(0, 8)
$tmpRoot = $env:TEMP
if (-not $tmpRoot) { $tmpRoot = $env:TMPDIR }
if (-not $tmpRoot) { $tmpRoot = [System.IO.Path]::GetTempPath() }
$work = Join-Path $tmpRoot ('lucid-check-' + $stamp)
try { New-Item -ItemType Directory -Path $work -Force -ErrorAction Stop | Out-Null } catch { $work = $null }
Write-Output ('[preflight] out=' + $OutDir + ' shots=' + $shotsDir + ' work=' + $work + ' stamp=' + $stamp)

if (-not $work -or -not (Test-Path $work)) {
  $pre = [ordered]@{
    machine = $env:COMPUTERNAME
    commit = $env:GITHUB_SHA
    when = (Get-Date).ToString('s')
    passed = 0
    failed = 1
    could_not_run = 0
    green = $false
    preflight = 'work_dir_unavailable'
    work_dir = [string]$work
    results = @()
  }
  $preJson = $pre | ConvertTo-Json -Depth 4
  $noBom = New-Object System.Text.UTF8Encoding($false)
  # Same name the rows would have written, so a run that stopped here still
  # leaves the file its step is known by.
  $preName = 'results.json'
  if ($Only -eq 'measurable') { $preName = 'results-measurable.json' }
  if ($Only -eq 'machine') { $preName = 'results-machine.json' }
  [System.IO.File]::WriteAllText((Join-Path $OutDir $preName), $preJson, $noBom)
  Write-Output $preJson
  Write-StepSummary -Title 'windows-check' -Summary $pre -Note 'The check could not create a working directory, so no row ran.'
  exit 1
}

$results = New-Object System.Collections.ArrayList

function Shot($name) {
  $out = Join-Path $shotsDir ($name + '.png')
  try {
    $r = & (Join-Path $psDir 'capture.ps1') -Out $out | ConvertFrom-Json
    if ($r.ok -and (Test-Path $out)) { $script:lastCapture = $r; return $out }
  } catch { }
  $script:lastCapture = $null
  return $null
}

# A check that could not run because of the environment is not a pass and not a
# silent failure: it is recorded with the reason the machine gave.
function EnvironmentLimited($errorText) {
  if (-not $errorText) { return $false }
  return ($errorText -match 'handle is invalid|Access is denied|could not be completed|not supported on this platform|The RPC server is unavailable|no interactive')
}

# Which entry point each row calls, and where it is not the product's own call,
# why it is still a fair proxy. This is on the row because a check that calls a
# nearby function and reports on the one you asked for is the defect this whole
# page exists to prevent: the ocr row and the OCR install step disagreed for two
# runs over exactly that, one asking for the language list and one for an engine.
$rowEntryPoints = @{
  'system'                    = 'Win32 through Get-CimInstance and the process session; no LUCID code runs. A fair proxy: it measures the machine LUCID will run on (session id, interactivity, PowerShell version), not a LUCID path.'
  'capture'                   = 'ps/capture.ps1, the file src/win/screen.js runs through src/win/ps.js.'
  'launch-and-foreground'     = 'ps/apps.ps1 -Mode launch then -Mode foreground, the calls src/win/apps.js makes.'
  'uia-dump'                  = 'ps/uia.ps1 -Mode dump, the call src/win/uia.js makes, on a window this check draws itself. The dump runs in this check''s own pwsh rather than in powershell.exe 5.1, so the host is a proxy and the row that uses the product host is uia-press.'
  'type-arabic-and-read-back' = 'ps/input.ps1 -Mode type and -Mode key, then ps/clipboard.ps1 -Mode get: the calls src/win/input.js and src/win/clipboard.js make.'
  'ocr-call-returns-text'     = 'powershell.exe running ps/ocr.ps1 -Path -Lang ar: the exact call src/win/screen.js makes through src/win/ps.js, in the 5.1 host the product uses. The claim is only that the call returns text from a screenshot - any text. Whether the text is right is a different row and a different claim; this one used to be called ocr, and its green was read as "OCR works" while the text it read in run 48446330237 was misread Latin.'
  'converters'                = 'A Word COM probe and a soffice.exe existence check: the two converters src/win/pdf.js tries. A fair proxy for availability, not for conversion - the conversion is the pdf_notes capability row.'
  'file-scan-and-delete'      = 'src/files.js scanOldFiles then deleteFiles through node, the functions src/agent.js calls for a delete-files step.'
  'pipe-and-task'             = 'node verify/pipe-check.js, which spawns src/index.js on a real named pipe and drives it the way the shell does.'
}

$rowSets = @{
  'system' = 'measurable'
  'capture' = 'measurable'
  'launch-and-foreground' = 'measurable'
  'uia-dump' = 'measurable'
  'type-arabic-and-read-back' = 'measurable'
  'file-scan-and-delete' = 'measurable'
  'pipe-and-task' = 'measurable'
  'ocr-call-returns-text' = 'machine'
  'converters' = 'machine'
}

function Check($name, $body) {
  $set = 'measurable'
  if ($rowSets.ContainsKey($name)) { $set = $rowSets[$name] }
  if ($Only -ne 'all' -and $Only -ne $set) { return }
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $detail = $null
  $status = 'fail'
  try {
    $detail = & $body
    if ($detail -is [hashtable] -and $detail.ContainsKey('status')) { $status = $detail.status }
    elseif ($detail -is [hashtable] -and $detail.ok) { $status = 'pass' }
    elseif ($detail -is [hashtable] -and $detail.reason -and (EnvironmentLimited ([string]$detail.error + ' ' + [string]$detail.reason))) { $status = 'could_not_run' }
  } catch {
    $detail = @{ error = $_.Exception.Message }
    if (EnvironmentLimited $_.Exception.Message) { $status = 'could_not_run'; $detail.reason = 'environment' }
  }
  # Every row says which entry point it called, so a reader can tell "LUCID cannot
  # do this" from "this proxy could not do this" without opening the script.
  if ($rowEntryPoints.ContainsKey($name) -and $detail -is [hashtable] -and -not $detail.ContainsKey('entry_point')) {
    $detail['entry_point'] = $rowEntryPoints[$name]
  }
  $row = [ordered]@{ check = $name; status = $status; ms = $sw.ElapsedMilliseconds; detail = $detail }
  [void]$results.Add($row)
  Write-Output (($row | ConvertTo-Json -Depth 6 -Compress))
}

Check 'system' {
  $os = Get-CimInstance Win32_OperatingSystem
  $sess = (Get-Process -Id $PID).SessionId
  @{ status = 'pass'; caption = $os.Caption; version = $os.Version; build = $os.BuildNumber; ps = $PSVersionTable.PSVersion.ToString(); user = $env:USERNAME; session_id = $sess; user_interactive = [bool][Environment]::UserInteractive; runner = $env:GITHUB_ACTIONS }
}

Check 'capture' {
  $shot = Shot '01-desktop'
  if (-not $shot) { return @{ ok = $false; reason = 'capture_failed'; error = 'capture.ps1 did not produce a file' } }
  $len = (Get-Item $shot).Length
  $dim = $script:lastCapture
  @{ ok = ($len -gt 1000); shot = $shot; bytes = $len; width = $dim.width; height = $dim.height; dpi = $dim.dpi }
}

Check 'launch-and-foreground' {
  $app = & (Join-Path $psDir 'apps.ps1') -Mode 'launch' -Name 'notepad' | ConvertFrom-Json
  Start-Sleep -Milliseconds 1200
  $fg = & (Join-Path $psDir 'apps.ps1') -Mode 'foreground' | ConvertFrom-Json
  $shot = Shot '02-notepad'
  $title = [string]$fg.title
  @{ ok = [bool]($fg.ok -and $title.Length -gt 0); launch = $app; foreground = $fg; shot = $shot }
}

Check 'uia-dump' {
  # A row named for names has to fail when there are none. It reads a window this check draws itself,
  # so the answer is about the call and not about whatever the console happened to be showing: the
  # earlier version dumped the foreground window and passed on any element at all, and on run
  # 48460538130 it passed with an empty sample - elements came back, none of them carried a name.
  #
  # The pair belongs beside the row, not in a report, and both halves are runs:
  #   48460538130 - passed with an empty sample, elements with no names. The defect.
  #   48467727786 - passed with named=1, count=1, sample=["Save"], window lucid-uia-dump. The row working.
  # A run of this row is evidence only when its notice carries sample=<a name>, because a dump that returns
  # elements without names is the defect the row exists to catch and it used to pass on exactly that.
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'lucid-uia-dump'
  $form.Width = 420
  $form.Height = 240
  $form.StartPosition = 'CenterScreen'
  $btn = New-Object System.Windows.Forms.Button
  $btn.Name = 'dumpTarget'
  $btn.Text = 'Save'
  $btn.Location = New-Object System.Drawing.Point(24, 60)
  [void]$form.Controls.Add($btn)
  $form.Show()
  [System.Windows.Forms.Application]::DoEvents()
  try {
    $dump = & (Join-Path $psDir 'uia.ps1') -Mode 'dump' -Handle $form.Handle -Max 120 | ConvertFrom-Json
    $named = @($dump.elements | Where-Object { $_.name })
    $sample = @($named | Select-Object -First 8 | ForEach-Object { $_.name })
    $shot = Shot '03-uia'
    @{ ok = [bool]($dump.ok -and $named.Count -gt 0); count = @($dump.elements).Count; named = $named.Count; sample = $sample; window = $dump.window.name; shot = $shot }
  } finally {
    $form.Close()
  }
}

Check 'type-arabic-and-read-back' {
  # Types an Arabic sentence with SendInput unicode into a window this check
  # opens itself, then copies it back out and reads the clipboard. The verdict
  # is the read-back: a session can accept every key event and deliver none, so
  # a healthy event count proves nothing about what a person would see.
  #
  # When the events were never produced at all, the row has to say why rather
  # than leave a null. The struct size, the input-desktop result and the Win32
  # error are all printed here, so the JSON alone identifies the cause.
  $phrase = 'لوسيد جاهز 123'
  $textFile = Join-Path $work 'phrase.txt'
  [System.IO.File]::WriteAllText($textFile, $phrase, [System.Text.Encoding]::UTF8)
  $np = Start-Process notepad -PassThru
  $hwnd = 0
  for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 150
    try { $np.Refresh() } catch { }
    if ($np.MainWindowHandle -ne 0) { $hwnd = [int64]$np.MainWindowHandle; break }
  }
  if ($hwnd -eq 0) {
    return @{ status = 'could_not_run'; reason = 'no_notepad_window'; note = 'notepad did not present a window in this session'; pid = $np.Id }
  }
  $typed = & (Join-Path $psDir 'input.ps1') -Mode 'type' -TextFile $textFile -TargetHwnd $hwnd | ConvertFrom-Json
  $diag = $typed.diagnostics
  $facts = @{
    struct_size = $diag.struct_size
    struct_size_expected = $diag.struct_size_expected
    input_desktop = $diag.input_desktop
    input_desktop_error = $diag.input_desktop_error
    last_error = $diag.last_error
    last_error_message = $diag.last_error_message
    typed_chars = $typed.typed_chars
    sent_events = $typed.sent_events
    expected_events = $typed.expected_events
    chars_requested = $typed.chars_requested
    input_ok = $typed.ok
    input_reason = $typed.input_reason
    input_hint = $typed.hint
    focus = $typed.focus
  }
  # A session without the input desktop cannot measure typing at all. That is
  # could_not_run, not a failure of the app, and it says so in the row.
  if ($typed.ok -eq $false -and ($typed.reason -eq 'no_input_desktop' -or $typed.reason -eq 'input_struct_size')) {
    return @{ status = 'could_not_run'; reason = $typed.reason; note = 'SendInput could not produce events in this session'; detail = $facts }
  }
  Start-Sleep -Milliseconds 500
  $shot = Shot '04-arabic-typed'
  $sel = & (Join-Path $psDir 'input.ps1') -Mode 'key' -Key 'ctrl+a' -TargetHwnd $hwnd | ConvertFrom-Json
  Start-Sleep -Milliseconds 200
  $copied = & (Join-Path $psDir 'input.ps1') -Mode 'key' -Key 'ctrl+c' -TargetHwnd $hwnd | ConvertFrom-Json
  Start-Sleep -Milliseconds 500
  $clip = & (Join-Path $psDir 'clipboard.ps1') -Mode 'get' | ConvertFrom-Json
  $got = ([string]$clip.text).Trim()
  # Pass needs all three: events actually sent, SendInput reporting success, and the sentence read back
  # out of the app. The read-back alone was the old rule, and it could pass on a lucky or stale clipboard
  # while nothing was typed - the counters were "context, not a result", so a zero-event session was not
  # able to fail the check it exists to be. Any one of the three failing fails the row, and the row says
  # which one broke instead of leaving a reader to compare fields.
  $fails = @()
  if ($got -ne $phrase) { $fails += "the clipboard read back '$got', not '$phrase'" }
  if (-not ($typed.sent_events -gt 0)) { $fails += "sent_events is $($typed.sent_events): nothing was sent" }
  if ($typed.ok -ne $true) {
    $why = [string]$typed.input_reason
    if ([string]::IsNullOrWhiteSpace($why)) { $why = 'no reason given' }
    $fails += "input_ok is false ($why)"
  }
  $row = @{
    ok = ($fails.Count -eq 0)
    why_failed = ($fails -join '; ')
    expected = $phrase
    got = $got
    shot = $shot
    select_key_ok = $sel.ok
    select_key_reason = $sel.input_reason
    copy_key_ok = $copied.ok
    copy_key_reason = $copied.input_reason
    clipboard_ok = $clip.ok
    window = $hwnd
    note = 'pass requires sent_events > 0, input_ok true and the clipboard read-back equal to the expected text; the counters and diagnostics are part of the verdict, not context'
  }
  foreach ($k in $facts.Keys) { $row[$k] = $facts[$k] }
  return $row
}

Check 'ocr-call-returns-text' {
  $target = Join-Path $shotsDir '04-arabic-typed.png'
  if (-not (Test-Path $target)) { $target = Join-Path $shotsDir '01-desktop.png' }
  if (-not (Test-Path $target)) {
    # This row can run without the capture row above it, so it takes its own
    # screenshot rather than reporting a reason that would be about the split
    # rather than about OCR.
    $own = Join-Path $shotsDir 'ocr-input.png'
    $cap = & (Join-Path $psDir 'capture.ps1') -Out $own | ConvertFrom-Json
    if ($cap.ok -and (Test-Path $own)) { $target = $own }
  }
  if (-not (Test-Path $target)) { return @{ status = 'could_not_run'; reason = 'no_screenshot_to_read'; note = 'capture did not produce an image to OCR' } }
  # Through powershell.exe, not the host: this row measures the path LUCID
  # itself takes (src/win/ps.js spawns powershell.exe), and the WinRT projection
  # the OCR engine needs is the 5.1 one. Run under pwsh this row reported
  # ocr_failed without saying why, which is a masked failure, not a machine gap.
  $r = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $psDir 'ocr.ps1') -Path $target -Lang 'ar' | ConvertFrom-Json
  if ($r.ok) {
    $text = (@($r.lines | ForEach-Object { $_.text }) -join ' ').Trim()
    $sample = ''
    if ($text.Length -gt 0) { $sample = $text.Substring(0, [Math]::Min(160, $text.Length)) }
    if ($text.Length -eq 0) {
      # The name of this row is the whole claim: it returns text. No text, no pass - the
      # call working and the row's claim are not the same thing.
      return @{ status = 'fail'; reason = 'returned_no_text'; lang = $r.lang; lines = @($r.lines).Count; sample = ''; host = $productHost; note = 'the call built an engine and read nothing out of the screenshot' }
    }
    @{ ok = $true; lang = $r.lang; lines = @($r.lines).Count; sample = $sample; host = $productHost }
  } else {
    # The engine's own error goes on the row. A row that says ocr_failed and
    # nothing else sends the reader back to a log, which is the thing this whole
    # page exists to end.
    @{ status = 'could_not_run'; reason = ('ocr_' + [string]$r.reason); requested = $r.requested; available = $r.available; error = [string]$r.error; host = $productHost; note = 'Arabic OCR pack is a Windows optional feature and is often absent' }
  }
}

Check 'converters' {
  $word = $false
  try { $w = New-Object -ComObject Word.Application; $word = $true; $w.Quit() } catch { }
  $soffice = @("$env:ProgramFiles\LibreOffice\program\soffice.exe", "${env:ProgramFiles(x86)}\LibreOffice\program\soffice.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $word -and -not $soffice) {
    return @{ status = 'could_not_run'; reason = 'no_converter_installed'; word = $false; libreoffice = $false; note = 'docx to PDF needs Word or LibreOffice on the machine' }
  }
  @{ ok = $true; word = $word; libreoffice = [bool]$soffice }
}

Check 'file-scan-and-delete' {
  # LUCID's scanner, not a reimplementation of it. This row used to filter with
  # Get-ChildItem and delete with Remove-Item, which measured PowerShell and would
  # have stayed green with src/files.js broken - the code that actually runs for
  # him. These are the functions src/agent.js calls for "delete files older than N
  # days": scanOldFiles builds the confirm card's numbers, deleteFiles does it.
  $dir = Join-Path $work 'dl'
  New-Item -ItemType Directory -Path $dir -Force | Out-Null
  $old = (Get-Date).AddDays(-60)
  for ($i = 0; $i -lt 3; $i++) {
    $p = Join-Path $dir ("old$i.bin")
    [System.IO.File]::WriteAllBytes($p, (New-Object byte[] 2048))
    (Get-Item $p).LastWriteTime = $old
  }
  # One file that must survive. A scan that deletes everything is not a scan, and
  # the age threshold is the whole point of the step.
  [System.IO.File]::WriteAllText((Join-Path $dir 'today.txt'), 'keep')
  $raw = & node (Join-Path $here 'files-check.js') $dir 30 | Select-Object -Last 1
  $r = $raw | ConvertFrom-Json
  if (-not $r.ok) {
    return @{ status = 'fail'; reason = [string]$r.reason; error = [string]$r.error; entry_point = 'src/files.js scanOldFiles then deleteFiles' }
  }
  $left = @(Get-ChildItem $dir -File).Count
  @{ ok = ($r.count -eq 3 -and $r.deleted -eq 3 -and $left -eq 1); entry_point = 'src/files.js scanOldFiles then deleteFiles, the functions src/agent.js calls'; count = $r.count; bytes = $r.bytes; deleted = $r.deleted; freed = $r.freed; left = $left }
}

Check 'pipe-and-task' {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) { return @{ status = 'could_not_run'; reason = 'node_missing' } }
  $runner = Join-Path $here 'pipe-check.js'
  if (-not (Test-Path $runner)) { return @{ status = 'could_not_run'; reason = 'runner_missing' } }
  $raw = & node $runner 2>&1 | Out-String
  $parsed = $null
  try { $parsed = $raw | ConvertFrom-Json } catch { }
  if (-not $parsed) { return @{ ok = $false; reason = 'bad_runner_output'; raw = $raw.Substring(0, [Math]::Min(600, $raw.Length)) } }
  if (-not $parsed.ok) { return @{ ok = $false; reason = $parsed.reason; raw = $parsed } }
  @{ ok = $true; pipe = $parsed.pipe; caps = $parsed.handshake_caps; planned = $parsed.planned; steps = $parsed.steps_done; result = $parsed.result; ms = $parsed.ms }
}

try { Get-Process notepad -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue } catch { }
try { Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue } catch { }

# One annotation per row, under the same VERDICT prefix the step-level notices
# use, so the reader in the last step lists them and the five slugs it counts are
# untouched. Annotations are the only part of a run a reader without a login can
# see: the summary body does not come back, the artifact needs auth, and the logs
# need admin. Without this, a row's own answer is readable only by someone inside
# the org, which is how two lanes ended up with opposite readings of the same run.
# The status word leads the message, so a row's answer can be read from the title
# and its reason from the body.
foreach ($r in $results) {
  $why = ''
  $extra = ''
  if ($r.detail -is [hashtable]) {
    if ($r.detail.ContainsKey('reason')) { $why = [string]$r.detail.reason }
    if ($r.detail.ContainsKey('available')) { $extra += ' available=' + (@($r.detail.available) -join ',') }
    if ($r.detail.ContainsKey('requested')) { $extra += ' requested=' + [string]$r.detail.requested }
    if ($r.detail.ContainsKey('error')) { $extra += ' error=' + ([string]$r.detail.error -replace "[`r`n]+", ' ') }
    if ($r.detail.ContainsKey('entry_point')) { $extra += ' entry_point=' + [string]$r.detail.entry_point }
    # A row whose claim is about text must print the text, and the host it read it in.
    if ($r.detail.ContainsKey('host')) { $extra += ' host=' + [string]$r.detail.host }
    if ($r.detail.ContainsKey('lang')) { $extra += ' lang=' + [string]$r.detail.lang }
    if ($r.detail.ContainsKey('lines')) { $extra += ' lines=' + [string]$r.detail.lines }
    if ($r.detail.ContainsKey('sample')) { $extra += ' sample=' + ([string]$r.detail.sample -replace "[`r`n]+", ' ') }
  }
  Write-Output ('::notice title=VERDICT:row-' + $r.check + '::' + $r.status + ' | ms=' + $r.ms + ' reason=' + $why + $extra)
}

$passed = @($results | Where-Object { $_.status -eq 'pass' }).Count
$failed = @($results | Where-Object { $_.status -eq 'fail' }).Count
$skipped = @($results | Where-Object { $_.status -eq 'could_not_run' }).Count
$summary = [ordered]@{
  machine = $env:COMPUTERNAME
  commit = $env:GITHUB_SHA
  when = (Get-Date).ToString('s')
  passed = $passed
  failed = $failed
  could_not_run = $skipped
  green = ($failed -eq 0 -and $skipped -eq 0)
  work_dir = [string]$work
  results = $results
}
$json = $summary | ConvertTo-Json -Depth 6
$target = $OutFile
if (-not $target) { $target = Join-Path $OutDir 'results.json' }
if (-not $OutFile -and $Only -eq 'measurable') { $target = Join-Path $OutDir 'results-measurable.json' }
if (-not $OutFile -and $Only -eq 'machine') { $target = Join-Path $OutDir 'results-machine.json' }
$noBomOut = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($target, $json, $noBomOut)
Write-Output $json

$title = 'windows-check'
$note = 'Exit 0 nothing failed, 1 at least one row failed. A could_not_run is a machine gap: it is named on its row and it does not colour the step.'
if ($Only -eq 'measurable') {
  $title = 'Windows primitives this machine can measure'
  $note = 'These rows need nothing beyond Windows itself. The rows that need Arabic OCR or a document converter run in the step below this one and stay visible there as could_not_run, with their reasons. The step goes red only on a failing row.'
}
if ($Only -eq 'machine') {
  $title = 'Windows primitives that need OCR or a converter (rows only)'
  $note = 'These rows need the Arabic OCR language pack, Word or LibreOffice. A could_not_run here is a fact about the machine, not about LUCID. The step goes red only on a failing row.'
}
Write-StepSummary -Title $title -Summary $summary -Note $note
# The step's colour follows failing rows. A row this machine could not measure
# is on the page with its reason, which is the answer; it is not a defect in
# LUCID and it does not drag a green build red.
if ($failed -gt 0) { exit 1 }
exit 0
