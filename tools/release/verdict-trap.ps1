# A STEP THAT DIES MUST SAY WHICH COMMAND DIED - ON BOTH PATHS IT CAN DIE BY.
#
# Measured 2026-12-30 on the mac proof (run 52804252425): a step ended 1 and its row read "FAIL: a step ended 1;
# the step above says what it saw" - a claim about another step's output, which the step writing it cannot see,
# and false when that step printed nothing. The trap knew the line and the command and did not print them.
#
# POWERSHELL DIES TWO WAYS AND `trap` ONLY CATCHES ONE:
#   - a terminating error (a cmdlet error under $ErrorActionPreference = 'Stop', or an explicit throw) raises the
#     trap, which knows the line, the command and the message;
#   - a NATIVE command exiting non-zero raises nothing. PowerShell does not treat an exe's exit code as an error,
#     the step runs on to its end, and the runner's own appended `exit $LASTEXITCODE` is what colours the step red.
#     A proof step that runs installers and screenshot tools is almost all native commands, so a trap alone would
#     look like protection and never fire.
#
# So this file covers both, and a caller must do two things:
#     . ./tools/release/verdict-trap.ps1     # first line of the step
#     ... the step's work ...
#     Complete-VerdictStep                   # LAST line of the step
# The row goes to $env:VERDICT_FILE when that is set, otherwise ev/verdict.txt, so the self-test can point it at a
# temporary file instead of the run's own verdict.
#
# WHAT IT DOES NOT COVER, said plainly: the line and command of a FAILING NATIVE call are not known here, because
# PowerShell does not hand them to anything a script can see. That path reports the exit code and says the line is
# unknown, rather than inventing one. A step that needs the native line must wrap that call itself.
#
# It is proved on the runner that has to execute it, by the step "Prove the verdict trap names the failing line"
# in windows-installer-ui-proof.yml, which dot-sources THIS file and exercises BOTH paths. There is no pwsh on the
# machine this was written on, so the demonstration lives where the interpreter does.

$script:VerdictPath = if ($env:VERDICT_FILE) { $env:VERDICT_FILE } else { 'ev/verdict.txt' }

function Write-VerdictRow([string]$row) {
  $dir = Split-Path -Parent $script:VerdictPath
  if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  $row | Out-File $script:VerdictPath -Encoding utf8
  Write-Output $row
}

function Complete-VerdictStep {
  # The native path. Called as the step's last line, because a non-zero external exit does not stop the script and
  # does not reach the trap - the row would otherwise never be written.
  if ($null -ne $LASTEXITCODE -and $LASTEXITCODE -ne 0) {
    Write-VerdictRow "FAIL: this step ended with exit code $LASTEXITCODE from an external command, and PowerShell does not name the line of a native failure - the rows above are everything it managed to say"
    exit $LASTEXITCODE
  }
}

trap {
  $e = $_
  $info = $e.InvocationInfo
  if ($info -and $info.ScriptLineNumber) {
    $where = "line $($info.ScriptLineNumber) running: $($info.Line.Trim())"
  } else {
    $where = 'an unrecorded command'
  }
  Write-VerdictRow "FAIL: this step ended at $where - $($e.Exception.Message); the rows above are everything it managed to say"
  exit 1
}
