# LUCID verify - which window is the browser, and how long to wait for its page.
#
# The browser row failed twice for the same underlying reason: it read a window
# that was not the page. Once it read the runner's own agent window, and once it
# read a real browser window whose class was Chrome_WidgetWin_0 - Chromium's
# hidden message window, which has a title field, no children and no content.
# A dump on either one produces "page_text_not_in_the_tree", which is a true
# sentence about a page nobody looked at.
#
# So the choice of window is its own function, it is pure, and it is tested
# against fixtures rather than against a live browser: no user32 here, no
# browser here, and the rule that decides which window is the page still has to
# be right on the runner.
#
# Dot-source it:
#   . (Join-Path $here 'window-pick.ps1')
#   $pick = Select-BrowserWindow -Candidates $windows -ExpectedBrowser 'msedge'

# The visible top-level frame of each browser. Chromium's frame is _1; _0 is the
# hidden message window that Process.MainWindowHandle can return instead, which
# is exactly how a real window with no content got read as a page.
function Get-BrowserFrameClasses {
  return @('Chrome_WidgetWin_1', 'MozillaWindowClass', 'IEFrame')
}

function Get-BrowserHiddenClasses {
  return @('Chrome_WidgetWin_0')
}

# The window that holds the rendered page inside a Chromium browser.
function Get-RenderHostClasses {
  return @('Chrome_RenderWidgetHostHWND')
}

function Test-FrameClass {
  param([string]$Class, [string[]]$FrameClasses)
  if (-not $Class) { return $false }
  if (-not $FrameClasses) { $FrameClasses = Get-BrowserFrameClasses }
  foreach ($f in $FrameClasses) { if ($Class -eq $f) { return $true } }
  return $false
}

function Select-BrowserWindow {
  param(
    $Candidates,
    [string]$ExpectedBrowser = '',
    [string[]]$FrameClasses,
    [string[]]$HiddenClasses
  )
  if (-not $FrameClasses) { $FrameClasses = Get-BrowserFrameClasses }
  if (-not $HiddenClasses) { $HiddenClasses = Get-BrowserHiddenClasses }

  $rejected = New-Object System.Collections.ArrayList
  $frames = New-Object System.Collections.ArrayList
  $hiddenSeen = ''
  $classesSeen = New-Object System.Collections.ArrayList

  foreach ($c in @($Candidates)) {
    if ($null -eq $c) { continue }
    $cls = [string]$c.class
    if ($cls -and -not ($classesSeen -contains $cls)) { [void]$classesSeen.Add($cls) }
    if (Test-FrameClass -Class $cls -FrameClasses $FrameClasses) {
      [void]$frames.Add($c)
      continue
    }
    $isHidden = $false
    foreach ($h in $HiddenClasses) { if ($cls -eq $h) { $isHidden = $true } }
    if ($isHidden) {
      if (-not $hiddenSeen) { $hiddenSeen = $cls }
      [void]$rejected.Add(@{ handle = $c.handle; class = $cls; why = 'hidden_message_window' })
    } else {
      [void]$rejected.Add(@{ handle = $c.handle; class = $cls; why = 'not_a_browser_frame' })
    }
  }

  if ($frames.Count -eq 0) {
    if ($hiddenSeen) {
      # Named, not guessed at: this is the fault that produced an empty tree.
      return @{
        ok = $false
        reason = 'frame_window_missing'
        class_seen = $hiddenSeen
        hint = 'Chrome_WidgetWin_0 is Chromium''s hidden message window; the frame is Chrome_WidgetWin_1'
        classes_seen = @($classesSeen)
        rejected = @($rejected)
      }
    }
    return @{
      ok = $false
      reason = 'no_browser_window'
      classes_seen = @($classesSeen)
      rejected = @($rejected)
    }
  }

  # Among real frames: the browser we launched, then a visible one, then one
  # that already carries a page title. Each is a separate question and the
  # answer records which one decided it.
  $best = $null
  $why = ''
  if ($ExpectedBrowser) {
    foreach ($f in $frames) {
      if ([string]$f.process -eq $ExpectedBrowser) { $best = $f; $why = 'expected_browser' ; break }
    }
  }
  if (-not $best) {
    foreach ($f in $frames) {
      if ($f.visible -eq $true) { $best = $f; $why = 'visible_frame'; break }
    }
  }
  if (-not $best) { $best = $frames[0]; $why = 'first_frame' }
  if ($why -eq 'expected_browser' -and $best.title -eq '') {
    foreach ($f in $frames) {
      if ([string]$f.process -eq $ExpectedBrowser -and $f.title) { $best = $f; $why = 'expected_browser_with_title'; break }
    }
  }

  foreach ($f in $frames) {
    if ($f.handle -ne $best.handle) {
      [void]$rejected.Add(@{ handle = $f.handle; class = [string]$f.class; why = 'another_frame' })
    }
  }
  return @{
    ok = $true
    handle = [int64]$best.handle
    class = [string]$best.class
    title = [string]$best.title
    process = [string]$best.process
    pid = [int]$best.pid
    why = $why
    rejected = @($rejected)
  }
}

# A browser does not create its frame window at the moment it is launched. On run
# 48434863904 the window list 1.9 seconds after launch held the hidden message
# window, the power message window, the crashpad watcher and two IME windows, and
# none of them was Chrome_WidgetWin_1. The row said frame_window_missing, which
# was true of that instant and false about LUCID: it was measuring Chrome's
# startup time. So the wait for the frame is its own function, bounded, and it
# re-asks rather than judging the first snapshot. Every attempt is kept, so a
# timeout says how long it waited and what it saw each time.
function Wait-BrowserWindow {
  param(
    [scriptblock]$List,
    [string]$ExpectedBrowser = '',
    [int]$TimeoutMs = 18000,
    [int]$IntervalMs = 600,
    [string[]]$FrameClasses,
    [string[]]$HiddenClasses
  )
  $attempts = New-Object System.Collections.ArrayList
  $waited = 0
  $n = 0
  $errors = 0
  $lastPick = $null
  $lastCandidates = @()
  while ($true) {
    $n++
    $cands = @()
    $probeError = ''
    try { $cands = @(& $List $n) } catch { $probeError = $_.Exception.Message; $errors++ }
    if ($cands.Count -gt 0) { $lastCandidates = $cands }
    $pick = Select-BrowserWindow -Candidates $cands -ExpectedBrowser $ExpectedBrowser -FrameClasses $FrameClasses -HiddenClasses $HiddenClasses
    $lastPick = $pick
    [void]$attempts.Add(@{
      attempt = $n
      waited_ms = $waited
      windows = $cands.Count
      classes_seen = @($pick.classes_seen)
      ok = [bool]$pick.ok
      reason = [string]$pick.reason
      error = $probeError
    })
    if ($pick.ok) {
      return @{
        ok = $true
        handle = [int64]$pick.handle
        class = [string]$pick.class
        title = [string]$pick.title
        process = [string]$pick.process
        pid = [int]$pick.pid
        why = [string]$pick.why
        rejected = @($pick.rejected)
        attempts = @($attempts)
        waited_ms = $waited
        windows = $cands
      }
    }
    if ($waited -ge $TimeoutMs) { break }
    Start-Sleep -Milliseconds $IntervalMs
    $waited += $IntervalMs
  }
  # Naming which of the three it was: no browser at all, a browser whose frame
  # never appeared, or a probe that never answered. A row that says only
  # "no window" sends the reader back to the log.
  $reason = 'frame_window_never_appeared'
  if ($lastCandidates.Count -eq 0) { $reason = 'no_browser_window' }
  if ($errors -gt 0 -and $errors -eq $attempts.Count) { $reason = 'probe_error' }
  $classSeen = ''
  $classesSeen = @()
  $rejected = @()
  if ($lastPick) { $classSeen = [string]$lastPick.class_seen; $classesSeen = @($lastPick.classes_seen); $rejected = @($lastPick.rejected) }
  return @{
    ok = $false
    reason = $reason
    class_seen = $classSeen
    classes_seen = $classesSeen
    rejected = $rejected
    attempts = @($attempts)
    waited_ms = $waited
    windows = $lastCandidates
    hint = 'the browser was still starting: it had no frame window after ' + $waited + ' ms'
  }
}

# A page that has just opened has an empty title, then the browser's own title,
# then the page's. Waiting is bounded and every attempt is kept, because "the
# title never arrived" and "we looked once, too early" are different facts.
function Wait-WindowTitle {
  param(
    [scriptblock]$Probe,
    [int]$TimeoutMs = 12000,
    [int]$IntervalMs = 700,
    [string]$Until = ''
  )
  $attempts = New-Object System.Collections.ArrayList
  $waited = 0
  $lastTitle = ''
  $errors = 0
  $n = 0
  while ($true) {
    $n++
    $probeError = ''
    $title = ''
    try {
      $r = & $Probe $n
      if ($r -is [System.Collections.IDictionary]) { $title = [string]$r.title }
      elseif ($r) { $title = [string]$r }
    } catch {
      $probeError = $_.Exception.Message
      $errors++
    }
    if ($title) { $lastTitle = $title }
    [void]$attempts.Add(@{ attempt = $n; waited_ms = $waited; title = $title; error = $probeError })
    $ok = $false
    if ($title) {
      if ($Until) { if ($title -match $Until) { $ok = $true } }
      else { $ok = $true }
    }
    if ($ok) {
      return @{ ok = $true; title = $title; attempts = @($attempts); waited_ms = $waited }
    }
    if ($waited -ge $TimeoutMs) { break }
    Start-Sleep -Milliseconds $IntervalMs
    $waited += $IntervalMs
  }
  $reason = 'title_never_arrived'
  if ($errors -gt 0 -and $errors -eq $attempts.Count) { $reason = 'probe_error' }
  return @{ ok = $false; reason = $reason; title = $lastTitle; attempts = @($attempts); waited_ms = $waited }
}

# The page text, found in a list of accessible names. Kept separate so the
# "did we read the page" decision is not tangled up with reading it.
function Find-PageText {
  param([string[]]$Names, [string]$Pattern = 'Example Domain')
  # An empty pattern matches every string, so a token that failed to resolve
  # would turn this into "found" and the row into a pass on any page at all.
  if (-not $Pattern) { return @{ found = $false; elements = 0; matched = @(); sample = @(); reason = 'no_pattern' } }
  $clean = @($Names | Where-Object { $_ })
  $hit = @($clean | Where-Object { $_ -match $Pattern })
  return @{
    found = ($hit.Count -gt 0)
    elements = $clean.Count
    matched = @($hit | Select-Object -First 3)
    sample = @($clean | Select-Object -First 12)
  }
}

# What to read, in order: the frame first, then the renderer's own child. The
# hidden message window is never a target, whatever else the enumeration returns.
function Get-ReadTargets {
  param($Frame, $Children)
  $out = New-Object System.Collections.ArrayList
  if ($Frame) { [void]$out.Add(@{ kind = 'frame'; handle = [int64]$Frame.handle; class = [string]$Frame.class }) }
  $hosts = Get-RenderHostClasses
  foreach ($c in @($Children)) {
    if (-not $c) { continue }
    foreach ($h in $hosts) {
      if ([string]$c.class -eq $h) { [void]$out.Add(@{ kind = 'render_host'; handle = [int64]$c.handle; class = [string]$c.class }) }
    }
  }
  return @($out)
}

# The verdict on a browser read, in one place. Three runs produced three
# different rows from the same page and none of them was about the page, so the
# rule that turns attempts into a status is a function with fixtures rather than
# a paragraph inside a Check block.
function Resolve-BrowserOutcome {
  param($Attempts, $Found, [bool]$AccessibilityFlag, [string[]]$Sample)
  $total = 0
  $anyOk = $false
  foreach ($a in @($Attempts)) {
    if (-not $a) { continue }
    $total += [int]$a.elements
    if ($a.ok) { $anyOk = $true }
  }
  if ($Found -and $Found.found) {
    return @{ status = 'pass'; reason = ''; elements = $total }
  }
  if ($total -eq 0) {
    if ($AccessibilityFlag) {
      return @{
        status = 'fail'
        reason = 'renderer_accessibility_unavailable'
        elements = 0
        hint = 'the browser was started with --force-renderer-accessibility and its renderer still exposed no tree, so LUCID could not read this page on this machine'
      }
    }
    return @{ status = 'fail'; reason = 'tree_empty'; elements = 0; hint = 'no accessible tree was exposed by any window of the browser' }
  }
  # A tree with content that is not the page: Edge's first-run theme screen, a
  # captive portal, an error page, a cookie wall. Run 48432128430 read 29
  # elements of "Make Microsoft Edge your own" while the check navigated to a
  # page it did not control, and the old reason for that was
  # page_text_not_in_the_tree, which describes a tree that lacked the page
  # rather than a page that was not the right one.
  return @{
    status = 'fail'
    reason = 'content_is_not_the_page'
    elements = $total
    sample = @($Sample | Select-Object -First 12)
  }
}

# The gate is the page's content, not its title. Run 48432128430 showed why: a
# browser sitting on Edge's first-run screen has no title at all, so a wait on
# the title would have run out while the page was fine, and a wait on "any
# elements at all" would have passed on a screen that was not the page. So the
# wait asks for a string that exists nowhere else, which is the one thing a
# first-run screen, a captive portal, an error page and a cookie wall cannot
# contain.
function Wait-PageContent {
  param(
    [scriptblock]$Probe,
    [string]$Expect,
    [int]$TimeoutMs = 12000,
    [int]$IntervalMs = 800
  )
  $attempts = New-Object System.Collections.ArrayList
  $waited = 0
  $n = 0
  $lastNames = @()
  $lastTitle = ''
  $errors = 0
  while ($true) {
    $n++
    $names = @()
    $title = ''
    $probeError = ''
    try {
      $r = & $Probe $n
      if ($r -is [System.Collections.IDictionary]) {
        if ($r.Contains('elements')) { $names = @($r.elements) }
        elseif ($r.Contains('names')) { $names = @($r.names) }
        if ($r.Contains('title')) { $title = [string]$r.title }
      } elseif ($r) {
        $names = @($r)
      }
    } catch {
      $probeError = $_.Exception.Message
      $errors++
    }
    if ($names.Count -gt 0) { $lastNames = $names }
    if ($title) { $lastTitle = $title }
    $found = Find-PageText -Names $names -Pattern $Expect
    [void]$attempts.Add(@{
      attempt = $n; waited_ms = $waited; elements = $names.Count
      found = [bool]$found.found; title = $title; error = $probeError
    })
    if ($found.found) {
      return @{ ok = $true; elements = $names; matched = @($found.matched); attempts = @($attempts); waited_ms = $waited; title = $title }
    }
    if ($waited -ge $TimeoutMs) { break }
    Start-Sleep -Milliseconds $IntervalMs
    $waited += $IntervalMs
  }
  # The wait reports what it saw. The verdict on what that means belongs to
  # Resolve-BrowserOutcome, so there is one place that decides a row's reason.
  return @{
    ok = $false
    elements = $lastNames
    attempts = @($attempts)
    waited_ms = $waited
    title = $lastTitle
    probe_error = ($errors -gt 0 -and $errors -eq $attempts.Count)
  }
}

# The URL a local fixture page is opened with. A cast to [System.Uri] on a bare
# path gives a relative Uri and an empty AbsoluteUri, which would have asked the
# browser for nothing and then reported on whatever it showed instead. Built
# from the path, escaped, and tested.
function Get-FileUri {
  param([string]$Path)
  if (-not $Path) { return '' }
  $norm = $Path -replace '\\', '/'
  $escaped = [System.Uri]::EscapeUriString($norm)
  if ($escaped -match '^[A-Za-z]:') { return 'file:///' + $escaped }
  if ($escaped.StartsWith('/')) { return 'file://' + $escaped }
  return 'file:///' + $escaped
}
