# Self-test for window-pick.ps1. Pure PowerShell: no user32, no browser.
#
#   pwsh -NoProfile -File verify/test-window-pick.ps1
#   pwsh -NoProfile -File verify/test-window-pick.ps1 -FaultPreference
#
# The second form plants the fault: it gives the chooser the hidden message
# window as if it were the frame, and then requires the assertions to FAIL. A
# self-test that cannot go red is not a check, and this is the rule that has
# already been wrong twice on the runner.
param([switch]$FaultPreference)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

$tokens = $null; $errors = $null
$pickPath = Join-Path (Split-Path -Parent $here) 'ps/window-pick.ps1'
[void][System.Management.Automation.Language.Parser]::ParseFile($pickPath, [ref]$tokens, [ref]$errors)
if ($errors -and $errors.Count -gt 0) {
  Write-Host 'PARSE FAIL window-pick.ps1'
  $errors | ForEach-Object { Write-Host ('  ' + $_.Extent.StartLineNumber + ': ' + $_.Message) }
  exit 1
}
Write-Host 'parse ok window-pick.ps1'

. $pickPath

# What a real Edge window list looks like on the runner: the hidden message
# window first, the frame second, the render host as a child that a top-level
# enumeration can still see on some builds, and the shell's own window in the mix.
$edge = @(
  @{ handle = 100; class = 'Chrome_WidgetWin_0'; title = ''; process = 'msedge'; pid = 4000; visible = $false },
  @{ handle = 200; class = 'Chrome_WidgetWin_1'; title = 'New tab'; process = 'msedge'; pid = 4000; visible = $true },
  @{ handle = 300; class = 'Chrome_RenderWidgetHostHWND'; title = ''; process = 'msedge'; pid = 4000; visible = $true },
  @{ handle = 400; class = 'Shell_TrayWnd'; title = ''; process = 'explorer'; pid = 900; visible = $true }
)

$script:checkFails = New-Object System.Collections.ArrayList
function Want($cond, $what) { if (-not $cond) { [void]$script:checkFails.Add($what) } }

function Run-Assertions {
  param([string[]]$FrameClasses, [string[]]$HiddenClasses)
  $script:checkFails = New-Object System.Collections.ArrayList

  # 1. the frame, not the hidden window and not the render host
  $p = Select-BrowserWindow -Candidates $edge -ExpectedBrowser 'msedge' -FrameClasses $FrameClasses -HiddenClasses $HiddenClasses
  Want ($p.ok -eq $true) 'fixture 1: no window chosen at all'
  Want ($p.handle -eq 200) ('fixture 1: chose handle ' + $p.handle + ' instead of the frame 200')
  Want ($p.class -eq 'Chrome_WidgetWin_1') ('fixture 1: chose class ' + $p.class)
  Want ($p.why -eq 'expected_browser') ('fixture 1: why is ' + $p.why)
  $rej = @($p.rejected | ForEach-Object { [string]$_.class })
  Want ($rej -contains 'Chrome_RenderWidgetHostHWND') 'fixture 1: the render host was not rejected'

  # 2. only the hidden window exists: named, not guessed at
  $only = @($edge | Where-Object { $_.class -ne 'Chrome_WidgetWin_1' })
  $p = Select-BrowserWindow -Candidates $only -ExpectedBrowser 'msedge' -FrameClasses $FrameClasses -HiddenClasses $HiddenClasses
  Want ($p.ok -eq $false) 'fixture 2: chose something when there was no frame'
  Want ($p.reason -eq 'frame_window_missing') ('fixture 2: reason is ' + $p.reason)
  Want ($p.class_seen -eq 'Chrome_WidgetWin_0') ('fixture 2: class_seen is ' + $p.class_seen)

  # 3. Firefox is a frame by its own class
  $ff = @(
    @{ handle = 500; class = 'MozillaWindowClass'; title = 'Example Domain'; process = 'firefox'; pid = 51; visible = $true },
    @{ handle = 100; class = 'Chrome_WidgetWin_0'; title = ''; process = 'msedge'; pid = 4000; visible = $false }
  )
  $p = Select-BrowserWindow -Candidates $ff -ExpectedBrowser 'firefox' -FrameClasses $FrameClasses -HiddenClasses $HiddenClasses
  Want ($p.ok -eq $true) 'fixture 3: firefox frame not chosen'
  Want ($p.handle -eq 500) ('fixture 3: chose handle ' + $p.handle)

  # 4. two frames, the expected browser wins
  $two = @(
    @{ handle = 200; class = 'Chrome_WidgetWin_1'; title = ''; process = 'msedge'; pid = 1; visible = $true },
    @{ handle = 210; class = 'Chrome_WidgetWin_1'; title = 'Example Domain'; process = 'chrome'; pid = 2; visible = $true }
  )
  $p = Select-BrowserWindow -Candidates $two -ExpectedBrowser 'chrome' -FrameClasses $FrameClasses -HiddenClasses $HiddenClasses
  Want ($p.ok -eq $true) 'fixture 4: no frame chosen'
  Want ($p.handle -eq 210) ('fixture 4: chose handle ' + $p.handle + ' instead of the expected browser')

  # 5. the expected browser is not there: fall back, and say so rather than claim it
  $p = Select-BrowserWindow -Candidates $two -ExpectedBrowser 'brave' -FrameClasses $FrameClasses -HiddenClasses $HiddenClasses
  Want ($p.ok -eq $true) 'fixture 5: no frame chosen'
  Want ($p.why -ne 'expected_browser') ('fixture 5: claimed the expected browser, why=' + $p.why)

  # 6. a desktop with no browser at all
  $none = @(@{ handle = 400; class = 'Shell_TrayWnd'; title = ''; process = 'explorer'; pid = 900; visible = $true })
  $p = Select-BrowserWindow -Candidates $none -ExpectedBrowser 'msedge' -FrameClasses $FrameClasses -HiddenClasses $HiddenClasses
  Want ($p.ok -eq $false) 'fixture 6: chose a non-browser window'
  Want ($p.reason -eq 'no_browser_window') ('fixture 6: reason is ' + $p.reason)

  # 7. the title wait stops on the page title, not on the browser's own
  $script:titles = @('', 'New tab', 'Example Domain')
  $script:i = 0
  $probe = { param($n) $t = $script:titles[$script:i]; $script:i++; @{ title = $t } }
  $w = Wait-WindowTitle -Probe $probe -TimeoutMs 200 -IntervalMs 10 -Until 'Example'
  Want ($w.ok -eq $true) 'fixture 7: the page title was not accepted'
  Want ($w.attempts.Count -eq 3) ('fixture 7: attempts is ' + $w.attempts.Count)

  # 8. a title that never arrives is bounded and says so
  $probe = { param($n) @{ title = '' } }
  $w = Wait-WindowTitle -Probe $probe -TimeoutMs 40 -IntervalMs 10 -Until 'Example'
  Want ($w.ok -eq $false) 'fixture 8: an empty title was accepted'
  Want ($w.reason -eq 'title_never_arrived') ('fixture 8: reason is ' + $w.reason)
  Want ($w.attempts.Count -ge 2) ('fixture 8: it did not wait, attempts=' + $w.attempts.Count)

  # 9. a probe that throws is reported, not thrown
  $probe = { param($n) throw 'uia is not answering' }
  $w = Wait-WindowTitle -Probe $probe -TimeoutMs 30 -IntervalMs 10 -Until 'Example'
  Want ($w.ok -eq $false) 'fixture 9: a throwing probe was accepted'
  Want ($w.reason -eq 'probe_error') ('fixture 9: reason is ' + $w.reason)

  # 10. the page text is found in names, and its absence is a fact
  $f = Find-PageText -Names @('New Tab', 'Example Domain', 'Address and search bar') -Pattern 'Example Domain'
  Want ($f.found -eq $true) 'fixture 10: the page text was not found'
  $f = Find-PageText -Names @('New Tab', 'Address and search bar') -Pattern 'Example Domain'
  Want ($f.found -eq $false) 'fixture 10: found page text that is not there'

  # 11. what to read, in order, and never the hidden window
  $kids = @(
    @{ handle = 301; class = 'Chrome_RenderWidgetHostHWND'; title = ''; process = 'msedge'; pid = 1; visible = $true },
    @{ handle = 302; class = 'Intermediate D3D Window'; title = ''; process = 'msedge'; pid = 1; visible = $true },
    @{ handle = 100; class = 'Chrome_WidgetWin_0'; title = ''; process = 'msedge'; pid = 1; visible = $false }
  )
  $t = Get-ReadTargets -Frame @{ handle = 200; class = 'Chrome_WidgetWin_1' } -Children $kids
  Want ($t.Count -eq 2) ('fixture 11: expected frame plus render host, got ' + $t.Count)
  Want ($t[0].kind -eq 'frame' -and $t[0].handle -eq 200) 'fixture 11: the frame is not read first'
  Want ($t[1].kind -eq 'render_host' -and $t[1].handle -eq 301) ('fixture 11: the render host is not the second target')
  $sawHidden = $false
  foreach ($x in $t) { if ($x.class -eq 'Chrome_WidgetWin_0') { $sawHidden = $true } }
  Want (-not $sawHidden) 'fixture 11: the hidden window was made a read target'

  # 12. the verdict, which is where the wrong rows came from
  $edgeFirstRun = @('Microsoft Edge', 'Make Microsoft Edge your own', 'Customize your browser theme',
                    'Setup progress', 'Continue', 'Privacy Statement', 'Choose your theme',
                    'Color theme', 'System', 'Light')
  $o = Resolve-BrowserOutcome -Attempts @(@{ elements = $edgeFirstRun.Count; ok = $true }) -Found (Find-PageText -Names $edgeFirstRun -Pattern 'LUCID-READ-CHECK-7F3A') -AccessibilityFlag $true -Sample $edgeFirstRun
  Want ($o.status -eq 'fail') 'fixture 12: Edge first-run content passed the row'
  Want ($o.reason -eq 'content_is_not_the_page') ('fixture 12: Edge first-run content gave ' + $o.reason)
  Want (@($o.sample).Count -gt 0) 'fixture 12: the row does not say what it read instead'

  $o = Resolve-BrowserOutcome -Attempts @(@{ elements = 0; ok = $true }) -Found (Find-PageText -Names @() -Pattern 'x') -AccessibilityFlag $true
  Want ($o.reason -eq 'renderer_accessibility_unavailable') ('fixture 12: empty tree with the flag gave ' + $o.reason)
  Want ($o.hint) 'fixture 12: the flag case does not say what it means'
  $o = Resolve-BrowserOutcome -Attempts @(@{ elements = 0; ok = $true }) -Found (Find-PageText -Names @() -Pattern 'x') -AccessibilityFlag $false
  Want ($o.reason -eq 'tree_empty') ('fixture 12: empty tree without the flag gave ' + $o.reason)
  $o = Resolve-BrowserOutcome -Attempts @(@{ elements = 29; ok = $true }) -Found (Find-PageText -Names @('LUCID-READ-CHECK-7F3A', 'صفحة يقرأها لوسيد.') -Pattern 'LUCID-READ-CHECK-7F3A') -AccessibilityFlag $true
  Want ($o.status -eq 'pass') ('fixture 12: a page that was read did not pass, reason ' + $o.reason)

  # 13. the content wait: the gate is the string, not the title and not "some elements"
  $script:pages = @(
    @{ elements = @(); title = '' },
    @{ elements = @('Microsoft Edge', 'Continue'); title = '' },
    @{ elements = @('LUCID-READ-CHECK-7F3A', 'صفحة يقرأها لوسيد.'); title = 'LUCID read check' }
  )
  $script:pi = 0
  $probe = { param($n) $p = $script:pages[$script:pi]; $script:pi++; $p }
  $w = Wait-PageContent -Probe $probe -Expect 'LUCID-READ-CHECK-7F3A' -TimeoutMs 200 -IntervalMs 10
  Want ($w.ok -eq $true) 'fixture 13: the page string was not accepted'
  Want ($w.attempts.Count -eq 3) ('fixture 13: attempts is ' + $w.attempts.Count)
  Want (@($w.matched).Count -gt 0) 'fixture 13: nothing was reported as matched'

  # a browser parked on a screen that is not the page never becomes ok
  $probe = { param($n) @{ elements = @('Microsoft Edge', 'Make Microsoft Edge your own'); title = '' } }
  $w = Wait-PageContent -Probe $probe -Expect 'LUCID-READ-CHECK-7F3A' -TimeoutMs 40 -IntervalMs 10
  Want ($w.ok -eq $false) 'fixture 13: a first-run screen passed the wait'
  Want (@($w.elements).Count -gt 0) 'fixture 13: the wait lost what it read'
  Want ($w.attempts.Count -ge 2) ('fixture 13: it did not wait, attempts=' + $w.attempts.Count)

  $probe = { param($n) throw 'uia is not answering' }
  $w = Wait-PageContent -Probe $probe -Expect 'x' -TimeoutMs 30 -IntervalMs 10
  Want ($w.ok -eq $false) 'fixture 13: a throwing probe was accepted'
  Want ($w.probe_error -eq $true) 'fixture 13: a throwing probe is not flagged'

  # 14. the fixture URL: a bare path must not become an empty URL
  Want ((Get-FileUri -Path 'C:\work dir\read-check.html') -eq 'file:///C:/work%20dir/read-check.html') ('fixture 14: windows path gave ' + (Get-FileUri -Path 'C:\work dir\read-check.html'))
  Want ((Get-FileUri -Path '/tmp/read-check.html') -eq 'file:///tmp/read-check.html') ('fixture 14: posix path gave ' + (Get-FileUri -Path '/tmp/read-check.html'))
  Want ((Get-FileUri -Path '') -eq '') 'fixture 14: an empty path gave a URL'

  # 15. the row builds its probe inside the check body and the wait invokes it
  # from another function: the probe must still see the token it was built with,
  # and an empty pattern must never count as found.
  function Invoke-ProbeLikeTheWait { param($b) & $b 1 }
  $body = {
    $token = 'LUCID-READ-CHECK-7F3A'
    $probe = { param($n) @{ elements = @('LUCID-READ-CHECK-7F3A'); seen = $token } }
    Invoke-ProbeLikeTheWait $probe
  }
  $seen = & $body 1
  Want ($seen.seen -eq 'LUCID-READ-CHECK-7F3A') 'fixture 15: the probe lost the token it was built with'
  $f = Find-PageText -Names @('anything at all') -Pattern ''
  Want ($f.found -eq $false) 'fixture 15: an empty pattern counted as found'

  # 16. waiting for the frame to exist. Run 48434863904 failed this row at 1907 ms
  # with frame_window_missing while the list held only hidden and helper windows:
  # the browser had not created its frame yet. The wait is bounded and it re-asks.
  $hiddenOnly = @(
    @{ handle = 100; class = 'Chrome_WidgetWin_0'; title = ''; process = 'msedge'; pid = 4000; visible = $false },
    @{ handle = 401; class = 'IME'; title = ''; process = 'msedge'; pid = 4000; visible = $false },
    @{ handle = 402; class = 'Chrome_MessageWindow'; title = ''; process = 'msedge'; pid = 4000; visible = $false }
  )
  $withFrame = @($hiddenOnly) + @(@{ handle = 200; class = 'Chrome_WidgetWin_1'; title = 'LUCID read check'; process = 'msedge'; pid = 4000; visible = $true })

  # 16a. the frame appears on the third look: the wait must still succeed, and it
  # must have waited rather than judged the first snapshot
  $script:lists = @($hiddenOnly, $hiddenOnly, $withFrame)
  $script:li = 0
  $list = { param($n) $l = $script:lists[[Math]::Min($script:li, $script:lists.Count - 1)]; $script:li++; $l }
  $w = Wait-BrowserWindow -List $list -ExpectedBrowser 'msedge' -TimeoutMs 400 -IntervalMs 10 -FrameClasses $FrameClasses -HiddenClasses $HiddenClasses
  Want ($w.ok -eq $true) ('fixture 16a: gave up while the frame was still coming, reason ' + $w.reason)
  Want ($w.handle -eq 200) ('fixture 16a: chose handle ' + $w.handle)
  Want ($w.class -eq 'Chrome_WidgetWin_1') ('fixture 16a: chose class ' + $w.class)
  Want ($w.attempts.Count -eq 3) ('fixture 16a: attempts is ' + $w.attempts.Count)
  Want ($w.waited_ms -gt 0) 'fixture 16a: it reported a wait without waiting'

  # 16b. the frame never appears: bounded, named, and it says what it saw
  $script:li = 0
  $list = { param($n) $hiddenOnly }
  $w = Wait-BrowserWindow -List $list -ExpectedBrowser 'msedge' -TimeoutMs 60 -IntervalMs 20 -FrameClasses $FrameClasses -HiddenClasses $HiddenClasses
  Want ($w.ok -eq $false) 'fixture 16b: a browser with no frame was accepted'
  Want ($w.reason -eq 'frame_window_never_appeared') ('fixture 16b: reason is ' + $w.reason)
  Want ($w.class_seen -eq 'Chrome_WidgetWin_0') ('fixture 16b: class_seen is ' + $w.class_seen)
  Want ($w.attempts.Count -ge 2) ('fixture 16b: it did not re-ask, attempts=' + $w.attempts.Count)
  Want ($w.waited_ms -ge 60) ('fixture 16b: waited_ms is ' + $w.waited_ms)
  Want (@($w.windows).Count -gt 0) 'fixture 16b: it lost the window list it saw'
  Want ($w.hint) 'fixture 16b: no hint about what the timeout means'

  # 16c. no browser window at all is a different fact from a frame that is late
  $list = { param($n) @() }
  $w = Wait-BrowserWindow -List $list -ExpectedBrowser 'msedge' -TimeoutMs 40 -IntervalMs 20 -FrameClasses $FrameClasses -HiddenClasses $HiddenClasses
  Want ($w.reason -eq 'no_browser_window') ('fixture 16c: reason is ' + $w.reason)

  # 16d. a probe that throws is reported, not thrown
  $list = { param($n) throw 'apps.ps1 is not answering' }
  $w = Wait-BrowserWindow -List $list -ExpectedBrowser 'msedge' -TimeoutMs 40 -IntervalMs 20 -FrameClasses $FrameClasses -HiddenClasses $HiddenClasses
  Want ($w.reason -eq 'probe_error') ('fixture 16d: reason is ' + $w.reason)

  # 16e. a browser that is already up costs one look and no wait
  $list = { param($n) $withFrame }
  $w = Wait-BrowserWindow -List $list -ExpectedBrowser 'msedge' -TimeoutMs 400 -IntervalMs 10 -FrameClasses $FrameClasses -HiddenClasses $HiddenClasses
  Want ($w.ok -eq $true) 'fixture 16e: a ready browser was not accepted'
  Want ($w.attempts.Count -eq 1) ('fixture 16e: attempts is ' + $w.attempts.Count)
  Want ($w.waited_ms -eq 0) ('fixture 16e: it waited ' + $w.waited_ms + ' ms for a browser that was already up')

  return $script:checkFails
}

if ($FaultPreference) {
  # The fault: tell the chooser that the hidden message window is the frame.
  $fails = Run-Assertions -FrameClasses @('Chrome_WidgetWin_0') -HiddenClasses @()
  if ($fails.Count -eq 0) {
    Write-Host 'FAULT NOT DETECTED: the self-test passed while the chooser preferred the hidden window'
    exit 1
  }
  Write-Host ('FAULT CONFIRMED: ' + $fails.Count + ' assertions went red with the hidden window preferred')
  $fails | Select-Object -First 4 | ForEach-Object { Write-Host ('  red: ' + $_) }
  exit 0
}

$fails = Run-Assertions -FrameClasses $null -HiddenClasses $null
if ($fails.Count -gt 0) {
  Write-Host ('ASSERT FAIL: ' + ($fails -join ' | '))
  exit 1
}
Write-Host 'ALL ASSERTIONS PASS'
