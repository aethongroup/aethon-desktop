<#
Does a published Windows installer install on a machine that did not build it, with NO unblock step?

WHY THIS SPLITS IN TWO, AND SAYS SO. A person meets two blocks on a downloaded installer:
  1. the Mark of the Web - Windows holds a file that came from the internet until it is unblocked; and
  2. "Windows protected your PC" - Microsoft Defender SmartScreen, which is a reputation verdict about the
     certificate and the file hash.
(1) is measurable here: mark the file the way a browser does, run it with nothing unblocked, and see whether it
installs. (2) is NOT measurable here and this gate never claims it: a runner has no SmartScreen dialog to look at,
and reputation is earned from real-user download volume, so no amount of CI moves it. The output says which half
it measured, in those words, every run.

WHAT IS SIMULATED, SAID OUT LOUD: curl does not set the Mark of the Web (browsers do), so this gate writes the
Zone.Identifier stream itself, reads it back, and refuses to proceed if the mark is not there. A verdict about an
unmarked file is a verdict about a local build, not about a download.

EXIT: 0 the installer ran with the mark in place and installed, and the signature status was read; 1 it refused,
and the sentence says at which step; 3 the gate could not look (no file, no mark, no runner capability), which is
never reported as a pass.
#>
param(
  [Parameter(Mandatory=$true)][string]$Installer,
  [Parameter(Mandatory=$true)][string]$Label,
  [string]$ExeGlob = ''
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $Installer)) {
  Write-Output "COULD-NOT-RUN: no file at '$Installer', so nothing about $Label was measured"
  exit 3
}
$size = (Get-Item -LiteralPath $Installer).Length
Write-Output "=== $Label`: $(Split-Path -Leaf $Installer), $size bytes"

# 1. The mark, written the way a browser writes it, then read back.
try {
  Set-Content -LiteralPath $Installer -Stream Zone.Identifier -Value "[ZoneTransfer]`r`nZoneId=3" -Encoding ascii -ErrorAction Stop
} catch {
  Write-Output "COULD-NOT-RUN: the Zone.Identifier stream could not be written on this runner ($($_.Exception.Message)), so the Mark of the Web was never in place and no install verdict is claimed"
  exit 3
}
$zone = Get-Content -LiteralPath $Installer -Stream Zone.Identifier -ErrorAction SilentlyContinue
if (-not $zone -or ($zone -join '') -notmatch 'ZoneId=3') {
  Write-Output "COULD-NOT-RUN: the Mark of the Web was written and did not read back, so the premise of this gate is absent and nothing about $Label's install is claimed"
  exit 3
}
Write-Output "=== mark of the web: present ($($zone -join '; ')) - written by this gate, because curl does not set it and a browser does"

# 2. What Windows can see about the signature, printed either way - it is what separates "unsigned" from
#    "signed with no reputation", and the two need different things from the owner.
$sig = Get-AuthenticodeSignature -LiteralPath $Installer
Write-Output "=== authenticode: $($sig.Status) - $($sig.StatusMessage)"
if ($sig.SignerCertificate) { Write-Output "=== signer: $($sig.SignerCertificate.Subject)" }

# 3. Run it with NOTHING unblocked. /S is electron-builder's silent switch; the mark is still on the file.
# BOUNDED, AND THE BOUND IS MEASURED RATHER THAN GUESSED. `Start-Process -Wait` waits forever, so a silent
# installer that never returns is killed by the job's own 25-minute timeout with no sentence of its own - a run
# that says nothing is worse than one that says it could not measure. 20 minutes is early enough to write that
# sentence and late enough that a genuinely slow install still finishes; how long it actually took is printed
# every run so the bound stops being a guess.
$boundSeconds = 1200
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$proc = Start-Process -FilePath $Installer -ArgumentList '/S' -PassThru
if (-not $proc.WaitForExit($boundSeconds * 1000)) {
  Write-Output "COULD-NOT-RUN: the installer had not exited after $([int]($boundSeconds / 60)) minutes, so nothing is claimed about the install - a slow install and a hung one look the same from here"
  try { $proc.Kill() } catch { }
  exit 3
}
$sw.Stop()
Write-Output "=== installer took $([int]$sw.Elapsed.TotalSeconds) second(s) to exit"
Write-Output "=== installer exit code: $($proc.ExitCode)"
if ($proc.ExitCode -ne 0) {
  Write-Output "FAIL: the installer exited $($proc.ExitCode) with the mark in place and no unblock step (authenticode: $($sig.Status))"
  Write-Output "detail: $Label's installer did nothing when run with the Mark of the Web in place, so a person who clicks it gets nothing. Windows held the file or the install failed; the frames proof tells the two apart, not this exit code."
  exit 1
}

# 4. Did an app arrive?
$roots = @("$env:LOCALAPPDATA\Programs", "$env:ProgramFiles", "${env:ProgramFiles(x86)}") | Where-Object { $_ -and (Test-Path -LiteralPath $_) }
$pattern = if ($ExeGlob) { $ExeGlob } else { '*.exe' }
$found = @()
foreach ($r in $roots) {
  $found += Get-ChildItem -LiteralPath $r -Recurse -Filter $pattern -ErrorAction SilentlyContinue |
            Select-Object -First 5 -ExpandProperty FullName
}
if (-not $found -or $found.Count -eq 0) {
  Write-Output "FAIL: the installer exited 0 and nothing matching '$pattern' appeared (authenticode: $($sig.Status))"
  Write-Output "detail: $Label's installer reported success and left nothing to run under $($roots -join ', '). This is a claim about what this gate looked for, not proof the app is absent everywhere."
  exit 1
}
Write-Output "=== installed: $($found[0])"

Write-Output "NOT MEASURED HERE: the SmartScreen verdict. A runner has no 'Windows protected your PC' dialog to look at, and reputation comes from real-user download volume against the certificate and the file hash, so this gate cannot say whether a person sees that prompt - only that the file installs once they are past it. This run measured the Mark of the Web and the install, and nothing about reputation."
Write-Output "PASS: installs with the mark in place and no unblock step (authenticode: $($sig.Status))"
Write-Output "detail: $Label installs from a Mark-of-the-Web download. Whether SmartScreen warns first is out of this gate's scope and is named above."
exit 0
