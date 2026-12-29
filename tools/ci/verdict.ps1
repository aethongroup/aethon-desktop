<#
One way for a Windows step to say what it decided, and to leave the decision where a reader can find it.

WHY THIS EXISTS. On windows-2022 a pwsh step's exit code does not reach the annotation: measured twice on
2026-12-29, runs 52540296705 and 52540936467 both printed "=== exiting 3 (could-not-run), LASTEXITCODE=3" and the
runner recorded "Process completed with exit code 1". So a gate that only exits 3 has an invisible could-not-run on
that platform, and a gate that exits 1 for could-not-run is indistinguishable from a real red.

WHAT IT DOES. Writes the verdict - the step's own name, the word, and the sentence - to a file and to the run
summary, then exits with the code it was given. The file is the carrier; the code is a convenience for the runner.

THE THREE WORDS, and a step may only use these:
  PASS           the measurement was made and it is good
  FAIL           the measurement was made and the thing is broken
  COULD-NOT-RUN  the measurement was not made, and nothing is claimed either way

CALL IT FOR BOTH OUTCOMES, which is the point: a step that fails and a step that could not look go through the same
door, so the distinction is unmissable rather than a convention each author remembers differently.

  . "$PSScriptRoot/verdict.ps1"
  Write-Verdict -Word COULD-NOT-RUN -Sentence "the door answered 503, so nothing is claimed about these bytes" -Step "Install it with the Mark of the Web"
  # ... or, to also end the step:
  Exit-WithVerdict -Word FAIL -Sentence "the installer exited 2 with the mark in place" -Step "Install it" -Code 1
#>
param(
  [string]$Word,
  [string]$Sentence,
  [string]$Step = '',
  [int]$Code = -1,
  [string]$File = ''
)

function Write-Verdict {
  param(
    [Parameter(Mandatory=$true)][ValidateSet('PASS','FAIL','COULD-NOT-RUN')][string]$Word,
    [Parameter(Mandatory=$true)][string]$Sentence,
    [string]$Step = '',
    [string]$File = ''
  )
  $path = if ($File) { $File } elseif ($env:VERDICT_FILE) { $env:VERDICT_FILE } else { 'ev/verdict.txt' }
  $dir = Split-Path -Parent $path
  if ($dir -and -not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  $line = if ($Step) { "$Word ($Step): $Sentence" } else { "$Word`: $Sentence" }
  $line | Set-Content -LiteralPath $path -Encoding utf8
  if ($env:GITHUB_STEP_SUMMARY) {
    "### $Step" | Out-File -Append -Encoding utf8 $env:GITHUB_STEP_SUMMARY
    $line | Out-File -Append -Encoding utf8 $env:GITHUB_STEP_SUMMARY
  }
  Write-Output $line
  return $line
}

function Exit-WithVerdict {
  param(
    [Parameter(Mandatory=$true)][ValidateSet('PASS','FAIL','COULD-NOT-RUN')][string]$Word,
    [Parameter(Mandatory=$true)][string]$Sentence,
    [string]$Step = '',
    [int]$Code = -1,
    [string]$File = ''
  )
  Write-Verdict -Word $Word -Sentence $Sentence -Step $Step -File $File | Out-Null
  $exit = if ($Code -ge 0) { $Code } elseif ($Word -eq 'PASS') { 0 } elseif ($Word -eq 'FAIL') { 1 } else { 3 }
  # The file already carries the decision; this line exists so a reader of the log knows the code the step chose even
  # when the runner reports a different one.
  Write-Output "=== verdict written to $(if ($File) { $File } elseif ($env:VERDICT_FILE) { $env:VERDICT_FILE } else { 'ev/verdict.txt' }); exiting $exit"
  exit $exit
}

# When run directly with -Word, act; when dot-sourced for its functions, do nothing.
if ($MyInvocation.InvocationName -ne '.' -and $Word) {
  Exit-WithVerdict -Word $Word -Sentence $Sentence -Step $Step -Code $Code -File $File
}
