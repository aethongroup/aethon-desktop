# Read the meta.json a built setup host embeds, out of the assembly itself.
#
# The host unpacks its resources at run time and reads meta.json from there, so the embedded copy is the one that
# decides what the installer says. Reading res/meta.json off disk would read the input to the build rather than the
# artifact - three times on 2026-12-25 a field was right in a harness and empty in a built installer.
param(
  [Parameter(Mandatory=$true)][string]$Exe,
  [Parameter(Mandatory=$true)][string]$Out
)
$ErrorActionPreference = 'Stop'
$a = [System.Reflection.Assembly]::LoadFrom((Resolve-Path $Exe).Path)
$n = $a.GetManifestResourceNames() | Where-Object { $_ -like '*meta.json' } | Select-Object -First 1
if (-not $n) { Write-Output 'FAIL: the built file embeds no meta.json'; exit 1 }
$s = $a.GetManifestResourceStream($n)
$r = New-Object System.IO.StreamReader($s)
$text = $r.ReadToEnd()
[System.IO.File]::WriteAllText((Join-Path (Get-Location) $Out), $text, (New-Object System.Text.UTF8Encoding($false)))
Write-Output ("embedded resource: " + $n)
