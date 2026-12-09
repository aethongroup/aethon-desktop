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
| `uia-dump` | UI Automation returns a control tree with names for the foreground window | `03-uia` |
| `type-arabic-and-read-back` | an Arabic sentence typed with SendInput unicode arrives intact: typed, copied and read back out of the clipboard | `04-arabic-typed` |
| `ocr` | the Windows OCR engine has an Arabic recognizer and reads the screen | reuses `04` |
| `converters` | Word COM or LibreOffice is present, which is what docx to PDF needs | - |
| `file-scan-and-delete` | the scan counts and measures old files before deleting them, and the delete is real | - |
| `pipe-and-task` | the agent starts, the handshake arrives over a real Windows named pipe, a task plans, and one step runs end to end | the agent takes its own screenshot |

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

- `ocr`, unless the Arabic OCR optional feature is installed. The check reports
  every language that is installed, so the answer is in the JSON either way.
- `converters`, because neither Word nor LibreOffice is installed on the image.

If `capture` or `type-arabic-and-read-back` comes back `could_not_run` with a
session or handle error, that is the real answer to whether a hosted runner can
do interactive desktop work, and it should be reported that way rather than
worked around.

## Why the typing row prints what it prints

The verdict is the clipboard read-back, never the key counter. A session can accept every key event and deliver none, and it can also fail to produce events at all; the two look identical if the only number on the row is a count. So the row carries the cause as well:

- `struct_size` and `struct_size_expected`: 40 on x64, 28 on x86. A mismatch means the INPUT union is declared wrong (KEYBDINPUT alone is 28 on x64), and SendInput then returns 0 with ERROR_INVALID_PARAMETER without throwing anything.
- `input_desktop` and `input_desktop_error`: from OpenInputDesktop. A session can show a window that draws and holds the foreground while the process sits on another desktop, and every event is refused.
- `last_error` and `last_error_message`: the Win32 error behind a zero return, in words.
- `input_reason` and `input_hint`: never null on a failure. The hint names the likely cause: `access_denied_uipi` (an elevated foreground window will not accept injected input), `invalid_parameter_struct`, `sendinput_returned_zero`, `focus_not_established`.
- `select_key_reason` and `copy_key_reason`: the ctrl+a and ctrl+c results are real SendInput counts now, not a hardcoded true.

If the input desktop is unavailable or the struct size is wrong, the row is `could_not_run` with that reason, because the session cannot measure typing at all. That distinction matters: a check that cannot measure something must not report the app as broken.

`contacts-check.ps1` runs as its own step, read-only and allowed to fail without deciding this run's verdict. Its rows are in `contacts-results.json` in the same artifact. `hotkey-check.ps1`, `browser-check.ps1` and `excel-check.ps1` exist and are deliberately not referenced by the workflow yet.
