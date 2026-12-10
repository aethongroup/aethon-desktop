# uninstall-footprint.ps1 - what does uninstalling leave behind?
# Snapshots the machine BEFORE install, AFTER install + a 15 s launch, and AFTER the uninstaller, then prints
# what the uninstall did not take back: files and folders, shortcuts, services, scheduled tasks, autostart
# (Run keys), uninstall registry entries, and still-running processes. The answer is the diff, with every
# leftover printed in full and counted per root, never a capped list and never only a verdict.
# Exit 0 nothing left, 1 something left, 3 nothing could be measured.
# -SelfTest plants more leftovers than the old 40-line cap and checks the report prints all of them.
param([string]$Installer, [string]$Product = 'LUCID', [string]$ExeName = 'LUCID.exe', [switch]$SelfTest)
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

# Which root a leftover file lives under, so the report can say where the residue is without the reader
# scanning every line.
function Get-Root([string]$p) {
  if ($p -like "$env:APPDATA\Microsoft\Windows\Start Menu\*") { return 'start-menu-user' }
  if ($p -like "$env:ProgramData\Microsoft\Windows\Start Menu\*") { return 'start-menu-machine' }
  if ($p -like "$env:USERPROFILE\Desktop\*") { return 'desktop-user' }
  if ($p -like "$env:PUBLIC\Desktop\*") { return 'desktop-public' }
  if ($p -like "$env:LOCALAPPDATA\Programs\*") { return 'localappdata-programs' }
  if ($p -like "$env:LOCALAPPDATA\*") { return 'localappdata' }
  if ($p -like "$env:APPDATA\*") { return 'appdata-roaming' }
  if ($p -like "$env:ProgramData\*") { return 'programdata' }
  if ($p -like "$env:ProgramFiles\*") { return 'programfiles' }
  if ($p -like "${env:ProgramFiles(x86)}\*") { return 'programfiles-x86' }
  return 'other'
}

# The diff and its printout, in one place so the self-test drives the same code the run drives.
# Returns the lines to print plus the counts the verdict needs. Prints every leftover: no cap.
function Report-Footprint($before, $mid, $after, [string]$exePath) {
  $lines = New-Object System.Collections.Generic.List[string]
  $left = $false
  foreach ($k in 'files', 'services', 'tasks', 'autostart', 'uninstall_entries', 'processes') {
    $new = @($after[$k] | Where-Object { $before[$k] -notcontains $_ })
    $created = @($mid[$k] | Where-Object { $before[$k] -notcontains $_ })
    $lines.Add(("{0}: created by install+launch={1}; still present after uninstall={2}" -f $k, $created.Count, $new.Count))
    if ($created.Count -gt 0) {
      $created | Select-Object -First 25 | ForEach-Object { $lines.Add("   created: $_") }
      if ($created.Count -gt 25) { $lines.Add(("   created list truncated here: showed 25 of {0}; the leftover list below is complete" -f $created.Count)) }
    }
    if ($new.Count -gt 0) {
      $left = $true
      foreach ($item in $new) { $lines.Add("   LEFT BEHIND: $item") }
    }
  }
  if ($exePath) {
    if (Test-Path $exePath) { $left = $true; $lines.Add("   LEFT BEHIND: $exePath (the installed exe itself)") }
    else { $lines.Add("exe after uninstall: absent ($exePath)") }
  }
  $newFiles = @($after.files | Where-Object { $before.files -notcontains $_ })
  if ($newFiles.Count -gt 0) {
    $byRoot = $newFiles | Group-Object { Get-Root $_ } | Sort-Object Name | ForEach-Object { "$($_.Name)=$($_.Count)" }
    $lines.Add(("leftover files by root: {0}" -f ($byRoot -join ' ')))
  }
  return [pscustomobject]@{ Lines = $lines.ToArray(); LeftBehind = $left; LeftoverFiles = $newFiles.Count }
}

if ($SelfTest) {
  # Plant more leftovers than the old 40-line cap, spread across roots, and require every one to be printed.
  $empty = @{ files = @(); services = @(); tasks = @(); autostart = @(); uninstall_entries = @(); processes = @() }
  $before = $empty.Clone(); $mid = $empty.Clone(); $after = $empty.Clone()
  $planted = New-Object System.Collections.Generic.List[string]
  for ($i = 1; $i -le 55; $i++) { $planted.Add("$env:APPDATA\$Product\planted-$i.tmp") }
  for ($i = 1; $i -le 3; $i++) { $planted.Add("$env:LOCALAPPDATA\Programs\$Product\planted-$i.dll") }
  for ($i = 1; $i -le 2; $i++) { $planted.Add("$env:LOCALAPPDATA\lucid-desktop-updater\planted-$i.exe") }
  $after.files = @($planted)
  $r = Report-Footprint $before $mid $after ''
  $printed = @($r.Lines | Where-Object { $_ -like '*LEFT BEHIND:*' }).Count
  Say "selftest: planted $($planted.Count) leftover files, the report printed $printed LEFT BEHIND lines"
  Say "selftest: leftover file count reported as $($r.LeftoverFiles), verdict LeftBehind=$($r.LeftBehind)"
  if ($printed -ne $planted.Count) { Say "SELFTEST FAIL: printed $printed of $($planted.Count) leftovers, so the list is truncated"; exit 1 }
  if ($r.LeftoverFiles -ne $planted.Count) { Say "SELFTEST FAIL: counted $($r.LeftoverFiles) leftovers but $($planted.Count) were planted"; exit 1 }
  $rootLine = @($r.Lines | Where-Object { $_ -like 'leftover files by root:*' })[0]
  Say "selftest: $rootLine"
  if (-not ($rootLine -match "localappdata-programs=3") -or -not ($rootLine -match "appdata-roaming=55")) {
    Say "SELFTEST FAIL: the per-root counts do not match what was planted ($rootLine)"; exit 1
  }
  Say "SELFTEST PASS: every planted leftover was printed and counted"
  exit 0
}

if (-not $Installer) { Say "COULD NOT MEASURE: no installer path was given"; exit 3 }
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

$r = Report-Footprint $before $mid $after $exe.FullName
foreach ($line in $r.Lines) { Say $line }
if ($after.services.Count -gt 0) { foreach ($sv in $after.services) { if ($sv -match 'state=Running') { Say "DEFECT: a service is still RUNNING after uninstall: $sv" } } }
if ($r.LeftBehind) { Say "RESULT: the uninstall left something behind (lists above)"; exit 1 }
Say "RESULT: nothing created by install+launch is still present after uninstall"
exit 0
