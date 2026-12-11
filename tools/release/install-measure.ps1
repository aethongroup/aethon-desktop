# install-measure.ps1 - does the installer we just built actually install, launch and uninstall?
#
# Three separate facts, because each one has been green while another was red: setup exiting 0, an
# installed copy that starts and says which build it is, and an uninstaller that exists and removes it.
# LUCID's 1.9.97 setup downloaded byte-exact, passed 7-Zip as NSIS, and died during install with
# 0xC0000005 leaving no uninstaller - a build that had never been run. This is the check that would
# have refused it.
#
# Endings: 0 all three facts green, 1 one of them failed (named), 3 nothing could be measured.
param(
  [Parameter(Mandatory=$true)][string]$Installer,
  [Parameter(Mandatory=$true)][string]$ExeName,
  [string]$ExpectVersion = '',
  [string]$ProductName = 'lucid',
  [int]$InstallTimeoutSec = 300
)
$ErrorActionPreference = 'Continue'
function Say($s) { Write-Host $s }

if (-not (Test-Path $Installer)) { Say "COULD NOT MEASURE: no installer at $Installer"; exit 3 }
$installer = (Resolve-Path $Installer).Path
$sha = (Get-FileHash $installer -Algorithm SHA256).Hash.ToLower()
Say ("MEASURING installer=" + (Split-Path $installer -Leaf) + " bytes=" + (Get-Item $installer).Length + " sha256=" + $sha)

$roots = @("$env:LOCALAPPDATA\Programs", "$env:ProgramFiles", "${env:ProgramFiles(x86)}")
$before = (Get-ChildItem $roots -Filter $ExeName -Recurse -ErrorAction SilentlyContinue | Measure-Object).Count

$sw = [Diagnostics.Stopwatch]::StartNew()
$p = Start-Process -FilePath $installer -ArgumentList '/S','/currentuser' -PassThru
$finished = $false
try { $null = $p | Wait-Process -Timeout $InstallTimeoutSec -ErrorAction Stop; $finished = $true } catch { $finished = $false }
$elapsed = [Math]::Round($sw.Elapsed.TotalSeconds, 1)
$code = $null
if ($finished) { $code = ('0x{0:X8}' -f $p.ExitCode) } else { try { $p.Kill() } catch {} }
Start-Sleep -Seconds 8

$exe = Get-ChildItem $roots -Filter $ExeName -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
$uninst = ''
$launch = 'not-attempted'
$says = ''
if ($exe) {
  $u = Get-ChildItem $exe.DirectoryName -Filter 'Uninstall*.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($u) { $uninst = $u.Name }
  try { $says = (Get-Item $exe.FullName).VersionInfo.ProductVersion } catch {}
  try {
    $proc = Start-Process -FilePath $exe.FullName -PassThru
    Start-Sleep -Seconds 15
    if ($proc.HasExited) { $launch = "exited code=$($proc.ExitCode)" }
    else { $launch = 'running after 15s'; try { $proc.CloseMainWindow() | Out-Null } catch {}; Start-Sleep -Seconds 3; try { if (-not $proc.HasExited) { $proc.Kill() } } catch {} }
  } catch { $launch = "launch failed: $($_.Exception.Message)" }
}

Say ("INSTALL installer=" + (Split-Path $installer -Leaf) + " exited=" + $finished + " exit_code=" + $code + " seconds=" + $elapsed + " exe_found=" + [bool]$exe + " exe_path=" + $(if ($exe) { $exe.FullName } else { '' }) + " uninstaller=" + $(if ($uninst) { $uninst } else { 'none' }) + " version_says=" + $says + " launch=" + $launch + " exe_before=" + $before + " image=" + $env:ImageOS + "/" + $env:ImageVersion)

if (-not ($finished -and $code -eq '0x00000000')) { Say "FAIL: the installer did not complete (exited=$finished exit_code=$code after $elapsed s)"; exit 1 }
if (-not $exe) { Say "FAIL: the install left no $ExeName behind"; exit 1 }
if ($uninst -eq '') { Say "FAIL: the install left no uninstaller, so setup did not finish"; exit 1 }
if ($launch -ne 'running after 15s') { Say "FAIL: the installed copy did not stay running: $launch"; exit 1 }
if ($ExpectVersion -ne '' -and $says -ne '' -and (($says -split '\.')[0..2] -join '.') -ne (($ExpectVersion -split '\.')[0..2] -join '.')) {
  Say "FAIL: the installed copy says '$says', this build expected '$ExpectVersion'"; exit 1
}

# An uninstaller that exists and does nothing is the same lie in a smaller package.
$up = Start-Process -FilePath (Join-Path $exe.DirectoryName $uninst) -ArgumentList '/S' -PassThru
try { $null = $up | Wait-Process -Timeout 180 -ErrorAction Stop } catch {}
Start-Sleep -Seconds 5
if (Test-Path $exe.FullName) { Say "FAIL: the uninstaller ran and the app is still there ($($exe.FullName))"; exit 1 }
Say ("PASS: installed (exit 0 in $elapsed s), launched from the installed copy ($says), left $uninst, and the uninstaller removed it")
exit 0
