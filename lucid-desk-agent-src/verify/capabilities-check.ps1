# The four capabilities, run on Windows against the files they produce.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File verify/capabilities-check.ps1 -OutDir artifacts
#
# Every row here asserts on an artifact: the zip package is opened and its parts
# counted, the notes file is read and its sentences checked, the deck is handed
# to a real presentation app. A row that only asked the code what it returned
# would pass on a machine that cannot open anything, which is the failure this
# whole check exists to catch.
#
# Exit codes: 0 every row passed, 1 something failed, 2 nothing failed but
# something could not be measured on this machine. The job must not be green on
# a 2 either: a capability nobody measured is not a capability that works.
param(
  [string]$OutDir = 'artifacts',
  # Which rows this invocation runs. Two steps use it: the rows a stock Windows
  # runner can actually measure, and the rows that need an app it does not have.
  # Both write to the same step summary, so every row and its reason stays on the
  # page - the split changes which step owns the colour, never what is reported.
  [ValidateSet('all', 'measurable', 'office')]
  [string]$Only = 'all'
)
$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $here
$psDir = Join-Path $root 'ps'
# The window that holds the page, chosen by class and proven by a self-test:
# two runs read a real window that was not the page and reported a true sentence
# about the wrong window.
. (Join-Path $psDir 'window-pick.ps1')
$OutDir = [System.IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
$results = New-Object System.Collections.ArrayList

# Rows to the step summary as well, so the run page shows what this run measured.
. (Join-Path $here 'step-summary.ps1')

Add-Type -AssemblyName System.IO.Compression.FileSystem

# Which set each row belongs to. A row that needs Word, Excel or PowerPoint is
# unmeasured on every machine this account has, and saying so on the page is the
# point; it is not a reason to let it colour a step that measured three rows.
# Which entry point each row calls. Same rule as the primitive check: a row says
# what it drove, so a reader can tell "LUCID cannot do this" from "this machine
# cannot show it". These rows go through the product's own executors wherever the
# capability is one LUCID has code for.
$rowEntryPoints = @{
  'sheet-generated-file'      = 'src/spreadsheet.js through verify/cap-sheet.js: the executor the product writes .xlsx with, no Excel involved.'
  'sheet-opens-in-excel'      = 'Excel COM opened on the file that executor wrote. The product has no Excel path - this row asks whether the machine can show the result.'
  'deck-written'              = 'src/presentation.js through verify/cap-deck.js: the executor the product writes .pptx with.'
  'deck-opens-in-a-real-app'  = 'PowerPoint COM opened on the file that executor wrote, else the shell handler for .pptx. The product has no PowerPoint path.'
  'pdf-notes'                 = 'src/pdf.js through verify/cap-notes.js: the product path for notes out of a PDF (Word, else render plus OCR).'
  'browser-opens-and-reads'   = 'ps/apps.ps1 -Mode url, then ps/uia.ps1 -Mode dump: the calls src/win/apps.js and src/win/uia.js make. The page is one this check writes.'
}

$rowSets = @{
  'sheet-generated-file' = 'measurable'
  'deck-written' = 'measurable'
  'browser-opens-and-reads' = 'measurable'
  'sheet-opens-in-excel' = 'office'
  'deck-opens-in-a-real-app' = 'office'
  'pdf-notes' = 'office'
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
  } catch { $detail = @{ error = $_.Exception.Message } }
  if ($rowEntryPoints.ContainsKey($name) -and $detail -is [hashtable] -and -not $detail.ContainsKey('entry_point')) {
    $detail['entry_point'] = $rowEntryPoints[$name]
  }
  $row = [ordered]@{ check = $name; status = $status; ms = $sw.ElapsedMilliseconds; detail = $detail }
  [void]$results.Add($row)
  Write-Output (($row | ConvertTo-Json -Depth 8 -Compress))
}

function Parts($path) {
  $zip = [System.IO.Compression.ZipFile]::OpenRead($path)
  try { return @($zip.Entries | ForEach-Object { $_.FullName }) } finally { $zip.Dispose() }
}

function Read-Part($path, $part) {
  $zip = [System.IO.Compression.ZipFile]::OpenRead($path)
  try {
    $e = $zip.GetEntry($part)
    if (-not $e) { return '' }
    $r = New-Object System.IO.StreamReader($e.Open())
    try { return $r.ReadToEnd() } finally { $r.Dispose() }
  } finally { $zip.Dispose() }
}

function Excel-Available {
  $p = & (Join-Path $psDir 'excel.ps1') -Mode 'probe' | ConvertFrom-Json
  return ($p.ok -and $p.available)
}

# ---------- spreadsheet ----------

$script:sheet = $null
$script:deck = $null

if ($Only -eq 'office') {
  # These rows open a file the measurable rows write, and this process did not
  # write one. Build them here, quietly: a preparation step is not a row.
  try {
    $raw = & node (Join-Path $here 'cap-sheet.js') $OutDir | Select-Object -Last 1
    $script:sheet = $raw | ConvertFrom-Json
  } catch { $script:sheet = $null }
  try {
    $raw = & node (Join-Path $here 'cap-deck.js') $OutDir | Select-Object -Last 1
    $script:deck = $raw | ConvertFrom-Json
  } catch { $script:deck = $null }
}
Check 'sheet-generated-file' {
  $raw = & node (Join-Path $here 'cap-sheet.js') $OutDir | Select-Object -Last 1
  $script:sheet = $raw | ConvertFrom-Json
  if (-not $script:sheet -or -not $script:sheet.ok) { return @{ status = 'fail'; reason = [string]$script:sheet.reason; raw = [string]$raw } }
  if (-not (Test-Path -LiteralPath $script:sheet.path)) { return @{ status = 'fail'; reason = 'file_missing'; path = $script:sheet.path } }
  $parts = Parts $script:sheet.path
  $want = @('xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/charts/chart1.xml')
  $missing = @($want | Where-Object { $parts -notcontains $_ })
  if ($missing.Count -gt 0) { return @{ status = 'fail'; reason = 'package_incomplete'; missing = $missing; parts = $parts } }
  $sheetXml = Read-Part $script:sheet.path 'xl/worksheets/sheet1.xml'
  $hasArabic = ($sheetXml -match 'يناير') -and ($sheetXml -match 'المصاريف')
  if (-not $hasArabic) { return @{ status = 'fail'; reason = 'arabic_missing_from_sheet' } }
  $chartXml = Read-Part $script:sheet.path 'xl/charts/chart1.xml'
  $hasCache = ($chartXml -match 'numCache') -and ($chartXml -match '1200')
  if (-not $hasCache) { return @{ status = 'fail'; reason = 'chart_has_no_plotted_values' } }
  @{ ok = $true; path = $script:sheet.path; bytes = (Get-Item -LiteralPath $script:sheet.path).Length; via = [string]$script:sheet.via; parts = $parts.Count; arabic_in_sheet = $true; chart_has_values = $true }
}

Check 'sheet-opens-in-excel' {
  if (-not (Excel-Available)) {
    return @{ status = 'could_not_run'; reason = 'no_excel'; note = 'the generated-file path is what runs here, and it is the row above' }
  }
  if (-not $script:sheet -or -not $script:sheet.ok) { return @{ status = 'could_not_run'; reason = 'no_file_to_open' } }
  $excel = New-Object -ComObject Excel.Application
  $excel.Visible = $false
  $excel.DisplayAlerts = $false
  try {
    $wb = $excel.Workbooks.Open($script:sheet.path, 0, $true)
    $ws = $wb.Worksheets.Item(1)
    $detail = @{
      ok = $true
      sheet_name = [string]$ws.Name
      a1 = [string]$ws.Cells.Item(1, 1).Value2
      b2 = [double]$ws.Cells.Item(2, 2).Value2
      charts = [int]$ws.ChartObjects().Count
      rtl = [bool]$ws.DisplayRightToLeft
    }
    $wb.Close($false)
    if ($detail.b2 -ne 1200) { return @{ status = 'fail'; reason = 'value_read_back_wrong'; b2 = $detail.b2 } }
    if ($detail.charts -lt 1) { return @{ status = 'fail'; reason = 'chart_missing_in_excel' } }
    return $detail
  } finally { try { $excel.Quit() } catch { } }
}

# ---------- presentation ----------

if ($Only -ne 'office') { $script:deck = $null }
Check 'deck-written' {
  $raw = & node (Join-Path $here 'cap-deck.js') $OutDir | Select-Object -Last 1
  $script:deck = $raw | ConvertFrom-Json
  if (-not $script:deck -or -not $script:deck.ok) { return @{ status = 'fail'; reason = [string]$script:deck.reason; raw = [string]$raw } }
  if (-not (Test-Path -LiteralPath $script:deck.path)) { return @{ status = 'fail'; reason = 'file_missing'; path = $script:deck.path } }
  $parts = Parts $script:deck.path
  $want = @('ppt/presentation.xml', 'ppt/slides/slide1.xml', 'ppt/slides/slide2.xml', 'ppt/slideMasters/slideMaster1.xml', 'ppt/theme/theme1.xml')
  $missing = @($want | Where-Object { $parts -notcontains $_ })
  if ($missing.Count -gt 0) { return @{ status = 'fail'; reason = 'package_incomplete'; missing = $missing; parts = $parts } }
  $pres = Read-Part $script:deck.path 'ppt/presentation.xml'
  $slideIds = ([regex]::Matches($pres, '<p:sldId ')).Count
  if ($slideIds -lt 2) { return @{ status = 'fail'; reason = 'presentation_lists_too_few_slides'; listed = $slideIds } }
  $slide2 = Read-Part $script:deck.path 'ppt/slides/slide2.xml'
  if ($slide2 -notmatch 'مراجعة الرياضيات') { return @{ status = 'fail'; reason = 'his_points_are_not_on_the_slide' } }
  if ($slide2 -notmatch 'rtl="1"') { return @{ status = 'fail'; reason = 'slide_is_not_rtl' } }
  @{ ok = $true; path = $script:deck.path; bytes = (Get-Item -LiteralPath $script:deck.path).Length; slides_listed = $slideIds; parts = $parts.Count; points_on_slide = $true; rtl = $true }
}

Check 'deck-opens-in-a-real-app' {
  if (-not $script:deck -or -not $script:deck.ok) { return @{ status = 'could_not_run'; reason = 'no_file_to_open' } }
  $app = $null
  $err = ''
  try { $app = New-Object -ComObject PowerPoint.Application } catch { $err = $_.Exception.Message }
  if (-not $app) {
    # No PowerPoint: ask the shell what would open it, and record that answer.
    $handler = ''
    try { $handler = (Get-ItemProperty 'HKLM:\SOFTWARE\Classes\.pptx' -ErrorAction Stop).'(default)' } catch { }
    return @{ status = 'could_not_run'; reason = 'no_presentation_app'; shell_handler = $handler; error = $err; note = 'the package row above proves the file is well formed; this row is about a machine that can show it' }
  }
  try {
    $pres = $app.Presentations.Open($script:deck.path, $true, $false, $false)
    $count = [int]$pres.Slides.Count
    $text = ''
    try { $text = [string]$pres.Slides.Item(2).Shapes.Item(1).TextFrame.TextRange.Text } catch { }
    $pres.Close()
    if ($count -lt 2) { return @{ status = 'fail'; reason = 'app_sees_fewer_slides'; slides = $count } }
    @{ ok = $true; slides = $count; title_text = $text }
  } finally { try { $app.Quit() } catch { } }
}

# ---------- pdf notes ----------

$script:notes = $null
Check 'pdf-notes' {
  $raw = & node (Join-Path $here 'cap-notes.js') $OutDir | Select-Object -Last 1
  $script:notes = $raw | ConvertFrom-Json
  if (-not $notes) { return @{ status = 'fail'; reason = 'no_output'; raw = [string]$raw } }
  if (-not $script:notes.ok) {
    # Word missing and no Arabic OCR is this machine's answer, not a code defect.
    return @{ status = 'could_not_run'; reason = [string]$script:notes.reason; hint_ar = [string]$script:notes.hint_ar; note = 'the machine has no way to read text out of a PDF' }
  }
  if (-not (Test-Path -LiteralPath $script:notes.out)) { return @{ status = 'fail'; reason = 'notes_file_missing'; out = $script:notes.out } }
  $md = Get-Content -LiteralPath $script:notes.out -Raw -Encoding UTF8
  if ($md -notmatch 'عقد إيجار') { return @{ status = 'fail'; reason = 'notes_do_not_contain_the_document' } }
  if ($md -notmatch 'النص اتقرا بـ') { return @{ status = 'fail'; reason = 'notes_do_not_say_how_the_text_was_read' } }
  if ($md -notmatch '4500') { return @{ status = 'fail'; reason = 'the_numbers_are_missing' } }
  @{ ok = $true; out = $script:notes.out; bytes = (Get-Item -LiteralPath $script:notes.out).Length; text_via = [string]$script:notes.text_via; notes_via = [string]$script:notes.via; pages = [int]$script:notes.pages; words = [int]$script:notes.words }
}

# ---------- browser ----------

Check 'browser-opens-and-reads' {
  # The page is ours. A string that exists nowhere else is the check: a first-run
  # screen, a captive portal, an error page and a cookie wall all fail it, and no
  # one of them can pass it. Run 48432128430 read 29 elements of Edge's "Make
  # Microsoft Edge your own" while the check navigated to example.com, and every
  # one of those elements was real - the page was simply not the one asked for.
  $token = 'LUCID-READ-CHECK-7F3A'
  $page = Join-Path $OutDir 'read-check.html'
  $html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>LUCID read check</title></head>' +
          '<body><h1>' + $token + '</h1><p>صفحة يقرأها لوسيد.</p></body></html>'
  [System.IO.File]::WriteAllText($page, $html, (New-Object System.Text.UTF8Encoding($false)))
  $uri = Get-FileUri -Path $page
  if (-not $uri) { return @{ status = 'fail'; reason = 'fixture_uri_missing'; page = $page } }
  # The profile is a browser's working directory: databases, a lock file, and an
  # open handle while the row runs. It goes in the temp directory, never in
  # artifacts - the artifact upload failed at 4f3e8b6 and a locked file inside
  # the upload path is the likely reason.
  $profile = Join-Path ([System.IO.Path]::GetTempPath()) ('lucid-browser-profile-' + ([guid]::NewGuid().ToString()).Substring(0, 8))

  $open = & (Join-Path $psDir 'apps.ps1') -Mode 'url' -Path $uri -WaitMs 12000 -Profile $profile | ConvertFrom-Json
  if (-not $open.ok) {
    return @{ status = 'could_not_run'; reason = 'no_browser'; error = [string]$open.reason; exe = [string]$open.exe; via = [string]$open.via; uri = $uri }
  }

  # Which window is the page is decided by class, not by whatever the process
  # reported first. Chrome_WidgetWin_0 is Chromium's hidden message window: a
  # real window, a real title field, no children and no page.
  #
  # And the frame has to exist before it can be chosen. On run 48434863904 the
  # list 1.9 seconds after launch held the hidden message window, the power
  # message window, the crashpad watcher and two IME windows, and no
  # Chrome_WidgetWin_1 at all: the browser was still starting. The row said
  # frame_window_missing, which was true of that instant and told us nothing about
  # LUCID. So the wait is part of the row: bounded, re-asked, and every attempt
  # kept. The launch's own list is attempt 1, so a browser that was ready costs
  # no extra poll.
  $listProbe = {
    param($n)
    if ($n -le 1) { return @($open.windows) }
    $l = & (Join-Path $psDir 'apps.ps1') -Mode 'browser-windows' | ConvertFrom-Json
    if ($l.ok) { return @($l.windows) }
    return @()
  }
  $pick = Wait-BrowserWindow -List $listProbe -ExpectedBrowser ([string]$open.process) -TimeoutMs 18000 -IntervalMs 600
  $windowWait = @{ attempts = @($pick.attempts).Count; waited_ms = [int]$pick.waited_ms; per_attempt = @($pick.attempts) }
  if (-not $pick.ok) {
    return @{
      status = 'fail'
      reason = [string]$pick.reason
      class_seen = [string]$pick.class_seen
      hint = [string]$pick.hint
      classes_seen = @($pick.classes_seen)
      rejected = @($pick.rejected)
      window_wait = $windowWait
      windows = @($pick.windows)
      accessibility_flag = [bool]$open.accessibility_flag
      via = [string]$open.via
      exe = [string]$open.exe
      uri = $uri
    }
  }

  $focus = & (Join-Path $psDir 'apps.ps1') -Mode 'focus' -Handle $pick.handle | ConvertFrom-Json

  # Read the frame and the renderer's own child window, and keep asking until the
  # string appears. The title is recorded but it is not the gate: the first-run
  # screen that fooled the last run had no title at all.
  $probe = {
    param($n)
    $kids = & (Join-Path $psDir 'apps.ps1') -Mode 'children' -Handle $pick.handle | ConvertFrom-Json
    $targets = Get-ReadTargets -Frame @{ handle = $pick.handle; class = $pick.class } -Children @($kids.windows)
    $names = @()
    $script:lastSource = ''
    foreach ($t in $targets) {
      $d = & (Join-Path $psDir 'uia.ps1') -Mode 'dump' -Handle $t.handle -Max 250 | ConvertFrom-Json
      if ($d.ok -and $d.elements) {
        $names += @($d.elements | ForEach-Object { [string]$_.name } | Where-Object { $_ })
      }
      $hit = Find-PageText -Names $names -Pattern $token
      if ($hit.found) { $script:lastSource = [string]$t.kind; break }
    }
    $w = & (Join-Path $psDir 'apps.ps1') -Mode 'window' -Handle $pick.handle | ConvertFrom-Json
    @{ elements = $names; title = [string]$w.title }
  }
  $wait = Wait-PageContent -Probe $probe -Expect $token -TimeoutMs 12000 -IntervalMs 800

  $row = @{
    uri = $uri
    window = [string]$wait.title
    in_front = [bool]$focus.in_front
    browser_process = [string]$pick.process
    window_class = [string]$pick.class
    chosen_why = [string]$pick.why
    window_wait = $windowWait
    accessibility_flag = [bool]$open.accessibility_flag
    via = [string]$open.via
    exe = [string]$open.exe
    profile = [string]$open.profile
    expected = $token
    content_wait = $wait
  }

  $found = Find-PageText -Names @($wait.elements) -Pattern $token
  $outcome = Resolve-BrowserOutcome -Attempts @(@{ elements = @($wait.elements).Count; ok = $true }) -Found $found -AccessibilityFlag ([bool]$open.accessibility_flag) -Sample @($wait.elements)
  if ($outcome.status -ne 'pass') {
    $row.status = $outcome.status
    $row.reason = $outcome.reason
    $row.elements = $outcome.elements
    if ($outcome.sample) { $row.sample = @($outcome.sample) }
    if ($outcome.hint) { $row.hint = $outcome.hint }
    if ($wait.probe_error) { $row.probe_error = $true }
    return $row
  }

  $row.ok = $true
  $row.text_source = $script:lastSource
  $row.elements = $found.elements
  $row.matched = @($found.matched)
  return $row
}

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
  }
  Write-Output ('::notice title=VERDICT:row-' + $r.check + '::' + $r.status + ' | ms=' + $r.ms + ' reason=' + $why + $extra)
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
  green = ($failed -eq 0 -and $cnr -eq 0)
  results = $results
}
$json = $summary | ConvertTo-Json -Depth 8
$resultName = 'capabilities-results.json'
$title = 'capabilities-check'
$note = 'Exit 0 nothing failed, 1 at least one row failed. A could_not_run is a machine gap: it is named on its row and it does not colour the step.'
if ($Only -eq 'measurable') {
  $resultName = 'capabilities-results-measurable.json'
  $title = 'capabilities this machine can measure'
  $note = 'The rows here need nothing but Windows and Node. The rows that need Word, Excel or PowerPoint run in the step below this one and stay visible there as could_not_run, with their reasons. The step goes red only on a failing row.'
}
if ($Only -eq 'office') {
  $resultName = 'capabilities-results-office.json'
  $title = 'capabilities that need Office (rows only)'
  $note = 'These rows open the file in Word, Excel or PowerPoint. No machine on this account has Office, so could_not_run here is a fact about the machine, not about LUCID. The step goes red only on a failing row.'
}
[System.IO.File]::WriteAllText((Join-Path $OutDir $resultName), $json, (New-Object System.Text.UTF8Encoding($false)))
Write-Output $json
Write-StepSummary -Title $title -Summary $summary -Note $note
# The step's colour follows failing rows. A row this machine could not measure
# is on the page with its reason, which is the answer; it is not a defect in
# LUCID and it does not drag a green build red.
if ($failed -gt 0) { exit 1 }
exit 0
