# uninstall-footprint.ps1 - what does uninstalling leave behind?
# Snapshots the machine BEFORE install, AFTER install + a 15 s launch, and AFTER the uninstaller, then prints
# what the uninstall did not take back: files and folders, shortcuts, services, scheduled tasks, autostart
# (Run keys), uninstall registry entries, and still-running processes. The answer is the diff, with the lists
# printed, never only a verdict. Exit 0 nothing left, 1 something left, 3 nothing could be measured.
param([Parameter(Mandatory)][string]$Installer, [string]$Product = 'LUCID', [string]$ExeName = 'LUCID.exe')
$ErrorActionPreference = 'Continue'
function Say($s) { Write-Host $s }

function Snapshot([string]$label) {
  $s = [ordered]@{}
  $roots = @("$env:LOCALAPPDATA\Programs", $env:APPDATA, $env:LOCALAPPDATA, "$env:ProgramData", "$env:ProgramFiles", "${env:ProgramFiles(x86)}",
             "$env:APPDATA\Microsoft\Windows\Start Menu\Programs", "$env:ProgramData\Microsoft\Windows\Start Menu\Programs",
             "$env:USERPROFILE\Desktop", "$env:PUBLIC\Desktop")
  $files = foreach ($r in ($roots | Select-Object -Unique)) {
    if (Test-Path $r) { Get-ChildItem $r -Recurse -Force -ErrorAction SilentlyContinue -Depth 4 | Where-Object { $_.FullName -match $Product } | ForEach-Object { $_.FullName } }
  }
  $s.files = @($files | Sort-Object -Unique)
  $s.services = @(Get-CimInstance Win32_Service -ErrorAction SilentlyContinue | Where-Object { $_.Name -match $Product -or $_.DisplayName -match $Product -or $_.PathName -match $Product } | ForEach-Object { "$($_.Name) state=$($_.State) path=$($_.PathName)" })
  $s.tasks = @(Get-ScheduledTask -ErrorAction SilentlyContinue | Where-Object { $_.TaskName -match $Product -or ($_.Actions | Where-Object { $_.Execute -match $Product }) } | ForEach-Object { "$($_.TaskPath)$($_.TaskName)" })
  $run = foreach ($k in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Run') {
    if (Test-Path $k) { $p = Get-ItemProperty $k; $p.PSObject.Properties | Where-Object { $_.Name -notmatch '^PS' -and ("$($_.Name) $($_.Value)" -match $Product) } | ForEach-Object { "$k $($_.Name)=$($_.Value)" } }
  }
  $s.autostart = @($run)
  $unk = foreach ($k in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall') {
    if (Test-Path $k) { Get-ChildItem $k -ErrorAction SilentlyContinue | ForEach-Object { $dn = (Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue).DisplayName; if ("$dn" -match $Product) { "$($_.Name) DisplayName=$dn" } } }
  }
  $s.uninstall_entries = @($unk)
  $s.processes = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match $Product } | ForEach-Object { "$($_.ProcessName) pid=$($_.Id)" })
  Say ("SNAPSHOT $label : files=$($s.files.Count) services=$($s.services.Count) tasks=$($s.tasks.Count) autostart=$($s.autostart.Count) uninstall_entries=$($s.uninstall_entries.Count) processes=$($s.processes.Count)")
  return $s
}

if (-not (Test-Path $Installer)) { Say "COULD NOT MEASURE: installer not found at $Installer"; exit 3 }
$before = Snapshot 'before-install'
$p = Start-Process -FilePath $Installer -ArgumentList '/S' -PassThru
$done = $p.WaitForExit(240000); $code = if ($done) { '0x{0:x8}' -f [uint32]$p.ExitCode } else { 'timeout' }
Say "install: finished=$done exit_code=$code"
if (-not $done -or $code -ne '0x00000000') { Say "COULD NOT MEASURE: the install did not complete cleanly, so there is nothing to uninstall (finished=$done exit_code=$code)"; exit 3 }
$exe = Get-ChildItem "$env:LOCALAPPDATA\Programs", "$env:ProgramFiles", "${env:ProgramFiles(x86)}" -Recurse -Filter $ExeName -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $exe) { Say "COULD NOT MEASURE: $ExeName not found after install"; exit 3 }
$un = Get-ChildItem $exe.DirectoryName -Filter 'Uninstall*.exe' | Select-Object -First 1
if (-not $un) { Say "FAIL: no uninstaller beside $($exe.FullName)"; exit 1 }
$app = Start-Process -FilePath $exe.FullName -PassThru
Start-Sleep -Seconds 15
$mid = Snapshot 'installed-and-launched'
Say "uninstaller: $($un.FullName)"
$up = Start-Process -FilePath $un.FullName -ArgumentList '/S' -PassThru
try { $null = $up | Wait-Process -Timeout 180 -ErrorAction Stop } catch { Say "uninstaller did not exit within 180 s" }
Start-Sleep -Seconds 8
$after = Snapshot 'after-uninstall'

$left = $false
foreach ($k in 'files', 'services', 'tasks', 'autostart', 'uninstall_entries', 'processes') {
  # what exists after that was NOT there before install: the footprint that survived the uninstall
  $new = @($after[$k] | Where-Object { $before[$k] -notcontains $_ })
  $created = @($mid[$k] | Where-Object { $before[$k] -notcontains $_ })
  Say ("{0}: created by install+launch={1}; still present after uninstall={2}" -f $k, $created.Count, $new.Count)
  $created | Select-Object -First 25 | ForEach-Object { Say "   created: $_" }
  if ($new.Count -gt 0) { $left = $true; $new | Select-Object -First 40 | ForEach-Object { Say "   LEFT BEHIND: $_" } }
}
if ($after.services.Count -gt 0) { foreach ($sv in $after.services) { if ($sv -match 'state=Running') { Say "DEFECT: a service is still RUNNING after uninstall: $sv" } } }
if ($left) { Say "RESULT: the uninstall left something behind (lists above)"; exit 1 }
Say "RESULT: nothing created by install+launch is still present after uninstall"
exit 0
