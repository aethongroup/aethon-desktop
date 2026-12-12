# read-installed-version.ps1 - the version of an installed Windows app, read from the exe itself.
#
# Why: the proof read resources\app.asar and two products (IDENT, CORTEX) ship unpacked, so both runs
# stopped at "no resources\app.asar" and measured nothing. A packaging choice must not decide whether a
# product can be measured. Every Windows build carries FileVersion, whether it ships an asar, an
# unpacked resources\app, or neither, and it is the same field the site lane reads to say which build a
# download is. So the exe is the primary read and the packaged app is the cross-check: two numbers that
# agree are better than one, and a disagreement is a finding rather than something to average.
#
# Dot-source this file to get Get-InstalledVersion / Normalize-Version, or run it with -Exe to print JSON.

param([string]$Exe)

$ErrorActionPreference = 'Stop'
# A cross-check that finds nothing is a result, not a failure: the node helper exits 3 and writes the reason
# to stderr when an install has neither an asar nor an unpacked app, and PowerShell 7 turns a native
# command's stderr into a terminating error by default. That is what ended five runs of the self-update
# proof at this file, line 35, on 2026-12-12 - the instrument reported itself broken while reading fine.
$PSNativeCommandUseErrorActionPreference = $false

function Normalize-Version([string]$s) {
  # The leading numeric run only. "5.87.1-r29" and "5.87.1.29" agree on 5.87.1; a revision suffix is
  # printed for the reader but not required in FileVersion, which many toolchains never carry.
  if (-not $s) { return @() }
  $m = [regex]::Match($s, '^\s*v?(\d+(?:\.\d+)*)')
  if (-not $m.Success) { return @() }
  return @($m.Groups[1].Value.Split('.') | ForEach-Object { [int]$_ })
}

function Test-VersionSame([string]$a, [string]$b) {
  $na = Normalize-Version $a
  $nb = Normalize-Version $b
  if ($na.Count -eq 0 -or $nb.Count -eq 0) { return $false }
  $n = [Math]::Min($na.Count, $nb.Count)
  for ($i = 0; $i -lt $n; $i++) { if ($na[$i] -ne $nb[$i]) { return $false } }
  return $true
}

function Get-InstalledVersion([string]$exePath) {
  if (-not (Test-Path $exePath)) { throw "no exe at $exePath" }
  $vi = (Get-Item $exePath).VersionInfo
  $fileVersion = $vi.FileVersion
  $productVersion = $vi.ProductVersion
  $dir = Split-Path -Parent $exePath
  $cross = ''
  $agree = $null
  $crossOut = (& node (Join-Path $PSScriptRoot 'read-installed-version.mjs') $dir 2>$null | Out-String).Trim()
  if ($LASTEXITCODE -eq 0 -and $crossOut) {
    $cross = $crossOut
    $agree = Test-VersionSame $fileVersion $cross
  }
  [pscustomobject]@{
    Path = $exePath
    FileVersion = $fileVersion
    ProductVersion = $productVersion
    Packaged = $cross
    Agree = $agree
  }
}

if ($Exe) { Get-InstalledVersion $Exe | ConvertTo-Json -Compress }
