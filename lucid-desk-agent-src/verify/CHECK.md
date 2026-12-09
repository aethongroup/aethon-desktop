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
