# Verifying the Windows layer

Nothing in this module has run on Windows yet. This folder is the whole check,
in one command, and it records honestly what the machine could and could not do.

## Run it

On any Windows machine with Node 22 and PowerShell 5.1 or later:

    node --test "test/**/*.test.js"        # 35 tests, no Windows APIs
    powershell -NoProfile -ExecutionPolicy Bypass -File verify/windows-check.ps1 -OutDir artifacts

In CI it is `.github/workflows/windows-verify.yml`, which runs both steps on
`windows-latest`, uploads `artifacts/` as `windows-verify-<sha>-<attempt>`, and
fails the job unless every check passed.

## What each check proves

| check | proves | screenshot |
| --- | --- | --- |
| `system` | which OS, build, PowerShell, session id, and whether the session is interactive | - |
| `capture` | `capture.ps1` returns a real PNG of the desktop, with width, height and DPI scale | `01-desktop` |
| `launch-and-foreground` | `apps.ps1` opens Notepad the way a person does and reports the window in front | `02-notepad` |
| `uia-dump` | UI Automation returns a control tree that carries names, read from a window this row draws itself. A tree with elements and no names is a failure now. The pair that shows why: runs 48460538130 and 48464421810 both passed this row with `sample=` empty, and run 48467727786 at 27f9e031 passed it with `sample=Save` | `03-uia` |
| `type-arabic-and-read-back` | an Arabic sentence typed with SendInput unicode arrives intact: typed, copied and read back out of the clipboard | `04-arabic-typed` |
| `ocr-call-returns-text` | the app's own OCR call returns text from a screenshot - any text; whether the text is right is the drawn-word row's claim, not this one | reuses `04` |
| `converters` | Word COM or LibreOffice is present, which is what docx to PDF needs | - |
| `file-scan-and-delete` | the scan counts and measures old files before deleting them, and the delete is real | - |
| `pipe-and-task` | the agent starts, the handshake arrives over a real Windows named pipe, a task plans, and one step runs end to end | the agent takes its own screenshot |
| `uia-press` (its own script, `uia-press.ps1`) | LUCID presses the control it names, in Arabic, through the product's own call in the product's own host, and refuses in all three ways it can be wrong: a name that is not there, an index past the end, and an index that now points at a different control than the one recorded | - |

`excel-check.ps1` is its own script, like the contacts one, and it asks the
machine what it can do with spreadsheets: whether Excel COM is there at all,
whether the COM path writes a workbook that reads back with the right Arabic
sheet name, numbers and one chart, and whether Excel can open a workbook LUCID
wrote itself. On a runner without Office the first row is `could_not_run` with
`no_excel`, which is the answer to which path will run there: the generated file.

## The three outcomes

- `pass` - it ran and it worked.
- `fail` - it ran and it did not work. This is a defect in the module.
- `could_not_run` - the machine cannot do this at all, and the check records why
  (`no_converter_installed`, an OCR language failure with the list of languages
  that are installed, `node_missing`, or an environment error such as a session
  with no interactive desktop).

Any outcome other than `pass` makes the script exit 1, so a job cannot go green
on a check it skipped. The summary reports `passed`, `failed`,
`could_not_run` and `green`.

## What to expect on a hosted runner, as a prediction and not a claim

A `windows-latest` runner does have a desktop session and an administrator user,
so capture, Notepad, UI Automation and the named pipe are plausible there. Two
checks are likely to come back `could_not_run` because the runner image does not
ship the software:

- `ocr-call-returns-text`, unless the Arabic OCR optional feature is installed. The
  check reports every language that is installed, so the answer is in the JSON either
  way, and the row's notice now carries the host it read in, the language, the line
  count and the text itself.
- `converters`, because neither Word nor LibreOffice is installed on the image.

If `capture` or `type-arabic-and-read-back` comes back `could_not_run` with a
session or handle error, that is the real answer to whether a hosted runner can
do interactive desktop work, and it should be reported that way rather than
worked around.

## Two steps, and which one decides the job

`windows-check.ps1 -Only measurable|machine` splits the nine rows into the seven
this machine can measure and the two that need something the image does not ship.
The workflow runs both, in that order:

- `Windows primitives this machine can measure` runs `-Only measurable` with no
  `continue-on-error`. `system`, `capture`, `launch-and-foreground`, `uia-dump`,
  `type-arabic-and-read-back`, `file-scan-and-delete` and `pipe-and-task` can fail
  the build, which is what a gated row is for.
- `Windows primitives that need OCR or a converter (rows only)` runs `-Only machine`
  with `continue-on-error: true`. `ocr-call-returns-text` and `converters` still appear on the run
  page with their reasons, and they no longer turn the job red with zero failing
  rows, which is what a step going red over an uninstalled language pack was doing
  to the answer printed above it.

The colour rule is the same in both steps and in every check script: **a step goes
red only when a row failed.** A `could_not_run` is a row this machine could not
measure; it is named on its row and in the summary, the summary says `Nothing
failed` rather than `Not green` when nothing failed, and it does not colour the
build. The exit codes say exactly that: `0` nothing failed, `1` at least one row
failed. The old `2` for a `could_not_run` is gone.

Both steps append to the same step summary under their own headings, and each
writes its own results file (`results-measurable.json`, `results-machine.json`)
into the same artifact. `-Only all` is the default and runs the nine rows as one
set, which is what a local run gets.

## Every row says which entry point it called

The rule, written here because it will be needed again: a check has to call the
same entry point the product calls, with the same arguments, in the same host. If
it calls anything else, the row says which entry point it used and why that is a
fair proxy - because "this proxy cannot do it" and "LUCID cannot do it" are
different sentences, and a page that cannot tell them apart sends the reader to the
wrong place.

Each row in `windows-check.ps1` and `capabilities-check.ps1` carries `entry_point`
in its detail, from one table per script, so the sentence is on the run page rather
than in a comment. Three of them are proxies and say so: `system` measures the
machine and runs no LUCID code, `converters` asks whether a converter exists rather
than converting, and the Excel and PowerPoint rows open files with Office COM, which
the product has no path through.

`file-scan-and-delete` used to be a proxy without saying so: it filtered with
`Get-ChildItem` and deleted with `Remove-Item`, which measured PowerShell and would
have stayed green with `src/files.js` broken. It now runs `verify/files-check.js`,
which calls `src/files.js` `scanOldFiles` then `deleteFiles` - the functions
`src/agent.js` calls for a delete-files step - and it plants a fresh file that must
survive, so a scanner that deletes everything fails.

## The browser row waits for the frame to exist

A browser does not create its frame window (`Chrome_WidgetWin_1`) at the moment it
is launched. Run 48434863904 looked 1.9 seconds after launch and found the hidden
message window, the power message window, the crashpad watcher and two IME
windows: a correct list, and none of it the frame. The row said
`frame_window_missing`, which was true of that instant and said nothing about
LUCID - it was measuring Chrome's startup time, not LUCID's capability.

So `Wait-BrowserWindow` re-asks for the window list, bounded (18 s, 600 ms apart),
and every attempt is on the row: how many windows it saw, which classes, and how
long it had waited. On timeout the reason says which of three facts it is:
`no_browser_window` (no window from a browser process at all),
`frame_window_never_appeared` (a browser, but no frame), or `probe_error` (the
window list never answered). The fixtures plant a frame that arrives on the third
look, a frame that never arrives, no browser at all, and a probe that throws.

The reason codes are spelled `frame_window_missing` (the chooser looked and there
was no frame in that list), `frame_window_never_appeared` (the bounded wait expired
with a browser but no frame), `no_browser_window` and `probe_error`. The commit
message for 9774dc6 spells the second one `frame_window_ever_appeared`; that is a
typo in the message, not a fifth code, and the pushed commit is left alone. Both
spellings are written here so a search finds this paragraph either way.

## The OCR install step asks the question the row asks

`Add-WindowsCapability` reported success on run 48434863904 and the pack was not
there: the row afterwards asked for `ar-SA` and the engine listed `en-US` alone.

The first version of this verification asked a different question and got a
different answer, which is worse than not verifying at all. It read
`OcrEngine.AvailableRecognizerLanguages` and saw `ar-SA` in the list, so it exited
0 while the row, 24 seconds later, asked `TryCreateFromLanguage('ar-SA')` and was
refused. On run 48437036304 the install step was green and the `ocr` row (now
`ocr-call-returns-text`, renamed for its claim) was
`could_not_run` with `ocr_lang_unavailable` and `available: ["en-US"]`. A tag can be
listed and the engine still refuse to be created.

So `ps/ocr.ps1 -Languages` now reports three things from the same host the product
uses (`powershell.exe`, 5.1): the language list, `create_ar` - whether an `ar-SA`
recognizer can actually be created - and the host that answered. The install step's
verdict is `create_ar`, the same question the row asks, and it exits 1 whenever that
is false, whatever the list says. It is `continue-on-error`, so the job stays green
while the step shows as failed with its reason.

The rule: when two places report on the same capability, they must ask the same
question, and the one that measures the product's path is the truth. Until they
agree, the row is the truth - on this machine the engine runs, it lists `en-US`
only, and LUCID cannot OCR Arabic there.

## Why the typing row prints what it prints

The verdict is the clipboard read-back, never the key counter. A session can accept every key event and deliver none, and it can also fail to produce events at all; the two look identical if the only number on the row is a count. So the row carries the cause as well:

- `struct_size` and `struct_size_expected`: 40 on x64, 28 on x86. A mismatch means the INPUT union is declared wrong (KEYBDINPUT alone is 28 on x64), and SendInput then returns 0 with ERROR_INVALID_PARAMETER without throwing anything.
- `input_desktop` and `input_desktop_error`: from OpenInputDesktop. A session can show a window that draws and holds the foreground while the process sits on another desktop, and every event is refused.
- `last_error` and `last_error_message`: the Win32 error behind a zero return, in words.
- `input_reason` and `input_hint`: never null on a failure. The hint names the likely cause: `access_denied_uipi` (an elevated foreground window will not accept injected input), `invalid_parameter_struct`, `sendinput_returned_zero`, `focus_not_established`.
- `select_key_reason` and `copy_key_reason`: the ctrl+a and ctrl+c results are real SendInput counts now, not a hardcoded true.

If the input desktop is unavailable or the struct size is wrong, the row is `could_not_run` with that reason, because the session cannot measure typing at all. That distinction matters: a check that cannot measure something must not report the app as broken.

`contacts-check.ps1` runs as its own step, read-only and allowed to fail without deciding this run's verdict. Its rows are in `contacts-results.json` in the same artifact. `hotkey-check.ps1`, `browser-check.ps1` and `excel-check.ps1` exist and are deliberately not referenced by the workflow yet.
