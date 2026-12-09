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
  [string]$OutDir = 'artifacts'
)
$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $here
$psDir = Join-Path $root 'ps'
$OutDir = [System.IO.Path]::GetFullPath($OutDir)
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
$results = New-Object System.Collections.ArrayList

# Rows to the step summary as well, so the run page shows what this run measured.
. (Join-Path $here 'step-summary.ps1')

Add-Type -AssemblyName System.IO.Compression.FileSystem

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

$script:deck = $null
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
  $open = & (Join-Path $psDir 'apps.ps1') -Mode 'url' -Path 'https://example.com/' | ConvertFrom-Json
  if (-not $open.ok) {
    return @{ status = 'could_not_run'; reason = 'no_browser'; error = [string]$open.reason; foreground = $open.foreground }
  }
  # Which window is in front is asserted BEFORE anything is read. Run 48430686946 took the tree from the
  # runner's own agent window - titled with its path - and reported page_text_not_in_the_tree about a page
  # nobody had looked at. A row that says the browser never came to the front is a different fact, and it
  # names the window that was there.
  if (-not $open.in_front) {
    return @{
      status = 'fail'; reason = 'browser_never_came_to_front'
      window = [string]$open.title; browser_process = [string]$open.process
      browser = $open.browser; foreground = $open.foreground; waited_ms = $open.waited_ms
    }
  }
  # Read the browser's own window, and say what each attempt actually read. Run 48431089421 came back
  # in_front true, process msedge, and zero named elements with an empty title - which looks identical to
  # a page that has not painted. It is not identical if the handle is a child window: Edge's top-level
  # window has Chrome_WidgetWin_0 and its own descendants, and a dump on one of those is a real window with
  # a real title field and no content. So every attempt records the handle, its class, its title and the
  # count, and the row keeps all of them: differing counts between handles is the wrong-window fault, and
  # identical zeroes are one fact.
  $attempts = @()
  $names = @()
  for ($a = 1; $a -le 3; $a++) {
    if ($a -gt 1) { Start-Sleep -Milliseconds 900 }
    $h = [int64]$open.handle
    $cls = [string]$open.class
    $ttl = [string]$open.title
    $d = & (Join-Path $psDir 'uia.ps1') -Mode 'dump' -Handle $h -Max 400 | ConvertFrom-Json
    $got = @()
    if ($d.ok -and $d.elements) { $got = @($d.elements | ForEach-Object { [string]$_.name } | Where-Object { $_ }) }
    $attempts += [ordered]@{
      attempt = $a; handle = $h; class = $cls; title = $ttl
      elements = $got.Count; ok = [bool]$d.ok
      error = $(if ($d.ok) { '' } else { [string]$d.reason })
    }
    if ($got.Count -gt 0) { $names = $got; break }
  }
  if ($names.Count -eq 0) {
    return @{
      status = 'fail'; reason = 'page_text_not_in_the_tree'
      window = [string]$open.title; in_front = $true; browser_process = [string]$open.process
      window_class = [string]$open.class; elements = 0; tree_empty = $true; attempts = $attempts
    }
  }
  $hit = @($names | Where-Object { $_ -match 'Example Domain|Example' })
  if ($hit.Count -eq 0) {
    # The browser is in front, its own tree was read, and the page text is not in it.
    return @{
      status = 'fail'; reason = 'page_text_not_in_the_tree'
      window = [string]$open.title; in_front = $true; browser_process = [string]$open.process
      window_class = [string]$open.class; elements = $names.Count
      sample = @($names | Select-Object -First 12); attempts = $attempts
    }
  }
  @{ ok = $true; window = [string]$open.title; process = [string]$open.process; in_front = $true; window_class = [string]$open.class; elements = $names.Count; attempts = $attempts; matched = @($hit | Select-Object -First 3) }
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
[System.IO.File]::WriteAllText((Join-Path $OutDir 'capabilities-results.json'), $json, (New-Object System.Text.UTF8Encoding($false)))
Write-Output $json
Write-StepSummary -Title 'capabilities-check' -Summary $summary -Note 'Exit 0 all pass, 1 at least one fail, 2 at least one could_not_run (the machine could not run it, so nothing was measured).'
if ($failed -gt 0) { exit 1 }
if ($cnr -gt 0) { exit 2 }
exit 0
