# Which registry view answered, and from which bitness, at which key, with which filter.
#
# A 32-bit process reading HKLM\SOFTWARE is silently redirected to HKLM\SOFTWARE\WOW6432Node, so
# two readers can ask the same question, get different answers, and neither of them be wrong. The
# IDENT rename hook runs 32-bit PowerShell - its cmd is C:\Windows\SysWOW64\cmd.exe - and the gate
# harness is 64-bit. On 9 Dec the hook logged "old entries found: 0" forty milliseconds after the
# harness had installed the old build and confirmed one Sentrix entry.
#
# A view is only one of the ways that happens. So this prints, for one reader, all of:
#   - its bitness, its user, and the APPDATA it would resolve a data folder against;
#   - every uninstall view, native and WOW6432Node, for HKCU and HKLM;
#   - the exact key path each entry was found at, not just which view;
#   - the DisplayName and UninstallString exactly as written, so a filter that rejects one is visible;
#   - the pattern this probe matched on, printed with the answer.
#
# Run it twice: once from the 64-bit pwsh, once under SysWOW64\WindowsPowerShell\v1.0.

$ErrorActionPreference = 'SilentlyContinue'

$pattern = 'Sentrix*'
$second  = 'IDENT*'

Write-Output ('reader: 64bit-process=' + [Environment]::Is64BitProcess + ' os64=' + [Environment]::Is64BitOperatingSystem + ' ps=' + $PSVersionTable.PSVersion)
Write-Output ('reader: user=' + (whoami) + ' APPDATA=' + $env:APPDATA + ' USERPROFILE=' + $env:USERPROFILE)
Write-Output ('reader: matching DisplayName -like ''' + $pattern + ''' or ''' + $second + '''')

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
  $all = @(Get-ChildItem $v | ForEach-Object { Get-ItemProperty $_.PSPath })
  $hit = @($all | Where-Object { $_ -and (($_.DisplayName -like $pattern) -or ($_.DisplayName -like $second)) })
  Write-Output ('  ' + $v + ': ' + $all.Count + ' entr(y/ies) in this view, ' + $hit.Count + ' matching')
  $hit | ForEach-Object {
    Write-Output ('    key: ' + $_.PSPath)
    Write-Output ('      DisplayName: [' + $_.DisplayName + ']  DisplayVersion: [' + $_.DisplayVersion + ']')
    Write-Output ('      UninstallString: [' + $_.UninstallString + ']')
  }
}

Write-Output ('  old data folder ' + $env:APPDATA + '\Sentrix: ' + (Test-Path ($env:APPDATA + '\Sentrix')))
Write-Output ('  old program folder ' + $env:LOCALAPPDATA + '\Programs\Sentrix: ' + (Test-Path ($env:LOCALAPPDATA + '\Programs\Sentrix')))
