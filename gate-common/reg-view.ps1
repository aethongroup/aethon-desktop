# Which registry view answered, and from which bitness.
#
# A 32-bit process reading HKLM\SOFTWARE is silently redirected to HKLM\SOFTWARE\WOW6432Node, so
# two readers can ask the same question, get different answers, and neither of them be wrong. The
# IDENT rename hook runs 32-bit PowerShell - its cmd is C:\Windows\SysWOW64\cmd.exe - and the gate
# harness is 64-bit. On 9 Dec the hook logged "old entries found: 0" forty milliseconds after the
# harness had installed the old build and confirmed one Sentrix entry, so one of the two was
# reading a different registry than the other. This prints both readers' answers, naming the view
# each one actually got, rather than assuming which.
#
# Run it twice: once from the 64-bit pwsh, once under SysWOW64\WindowsPowerShell\v1.0.

$ErrorActionPreference = 'SilentlyContinue'

Write-Output ('reader: 64bit-process=' + [Environment]::Is64BitProcess + ' os64=' + [Environment]::Is64BitOperatingSystem + ' ps=' + $PSVersionTable.PSVersion)
Write-Output ('reader: user=' + (whoami) + ' APPDATA=' + $env:APPDATA + ' USERPROFILE=' + $env:USERPROFILE)

$views = @(
  'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
  'HKCU:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall',
  'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
  'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'
)

foreach ($v in $views) {
  if (-not (Test-Path $v)) {
    Write-Output ('  ' + $v + ': this key does not exist for this reader')
    continue
  }
  $e = @(Get-ChildItem $v | ForEach-Object { Get-ItemProperty $_.PSPath } |
         Where-Object { $_ -and (($_.DisplayName -like 'Sentrix*') -or ($_.DisplayName -like 'IDENT*')) })
  Write-Output ('  ' + $v + ': ' + $e.Count + ' entry(ies)')
  $e | ForEach-Object { Write-Output ('    ' + $_.DisplayName + ' | ' + $_.UninstallString) }
}

Write-Output ('  old data folder ' + $env:APPDATA + '\Sentrix: ' + (Test-Path ($env:APPDATA + '\Sentrix')))
Write-Output ('  old program folder ' + $env:LOCALAPPDATA + '\Programs\Sentrix: ' + (Test-Path ($env:LOCALAPPDATA + '\Programs\Sentrix')))
