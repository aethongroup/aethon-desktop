# uninstall-footprint.ps1 - what does uninstalling leave behind?
# Snapshots the machine BEFORE install, AFTER install + a 15 s launch, and AFTER the uninstaller, then prints
# what the uninstall did not take back: files and folders, shortcuts, services, scheduled tasks, autostart
# (Run keys), uninstall registry entries, and still-running processes. The answer is the diff, with every
# leftover printed in full, counted per root and graded in three categories (see Classify-Path): program files,
# the updater's cached setup and anything unclassified must not survive and fail the row; the user-data tree is
# listed and never fails it. Exit 0 nothing that must not survive is left, 1 something that must not survive is,
# 3 nothing could be measured.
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

# Three categories, and only two of them can fail the row.
#  - program: program files, the empty product directory, shortcuts, services, scheduled tasks, autostart, the
#    uninstall registry entry, running processes. The uninstall must take all of this back.
#  - updater-cache: the updater's own copy of the setup left in the user's profile. An 82 MB installer nobody can
#    use once the app is gone, so it goes too.
#  - user-data: %APPDATA%\<Product>. Settings, cache and history. No Electron app removes it, deleting it would
#    destroy the user's own data, and a row that demanded its removal could never pass.
#  - unclassified: anything that fits none of the above. Listed and failed, so it gets a decision instead of
#    passing by default.
function Classify-Path([string]$p) {
  if ($p -like "$env:APPDATA\Microsoft\Windows\Start Menu\*") { return 'program' }
  if ($p -like "$env:ProgramData\Microsoft\Windows\Start Menu\*") { return 'program' }
  if ($p -like "$env:USERPROFILE\Desktop\*") { return 'program' }
  if ($p -like "$env:PUBLIC\Desktop\*") { return 'program' }
  if ($p -like "$env:APPDATA\$Product*") { return 'user-data' }
  if ($p -like "$env:LOCALAPPDATA\Programs\*") { return 'program' }
  if ($p -like "$env:ProgramFiles\*") { return 'program' }
  if ($p -like "${env:ProgramFiles(x86)}\*") { return 'program' }
  if ($p -like "$env:LOCALAPPDATA\*updater*") { return 'updater-cache' }
  return 'unclassified'
}

# The diff and its printout, in one place so the self-test drives the same code the run drives.
# Returns the lines to print plus the counts the verdict needs. Prints every leftover: no cap.
function Report-Footprint($before, $mid, $after, [string]$exePath) {
  $lines = New-Object System.Collections.Generic.List[string]
  $cat = [ordered]@{ program = 0; 'updater-cache' = 0; 'user-data' = 0; unclassified = 0 }
  $newFiles = @($after.files | Where-Object { $before.files -notcontains $_ })
  foreach ($f in $newFiles) { $cat[(Classify-Path $f)]++ }
  foreach ($k in 'services', 'tasks', 'autostart', 'uninstall_entries', 'processes') {
    $n = @($after[$k] | Where-Object { $before[$k] -notcontains $_ }).Count
    $cat['program'] += $n
  }
  if ($exePath -and (Test-Path $exePath)) { $cat['program']++ }

  foreach ($k in 'files', 'services', 'tasks', 'autostart', 'uninstall_entries', 'processes') {
    $new = @($after[$k] | Where-Object { $before[$k] -notcontains $_ })
    $created = @($mid[$k] | Where-Object { $before[$k] -notcontains $_ })
    $lines.Add(("{0}: created by install+launch={1}; still present after uninstall={2}" -f $k, $created.Count, $new.Count))
    if ($created.Count -gt 0) {
      $created | Select-Object -First 25 | ForEach-Object { $lines.Add("   created: $_") }
      if ($created.Count -gt 25) { $lines.Add(("   created list truncated here: showed 25 of {0}; the leftover list below is complete" -f $created.Count)) }
    }
  }
  # every leftover, grouped by what it is, so the verdict and the list agree by construction
  if ($newFiles.Count -gt 0) {
    $byCat = $newFiles | Group-Object { Classify-Path $_ } | Sort-Object Name
    $lines.Add(("leftover files by category: {0}" -f (($byCat | ForEach-Object { "$($_.Name)=$($_.Count)" }) -join ' ')))
    $byRoot = $newFiles | Group-Object { Get-Root $_ } | Sort-Object Name | ForEach-Object { "$($_.Name)=$($_.Count)" }
    $lines.Add(("leftover files by root: {0}" -f ($byRoot -join ' ')))
    foreach ($g in $byCat) { foreach ($item in $g.Group) { $lines.Add(("   LEFT BEHIND ({0}): {1}" -f $g.Name, $item)) } }
  }
  foreach ($k in 'services', 'tasks', 'autostart', 'uninstall_entries', 'processes') {
    foreach ($item in @($after[$k] | Where-Object { $before[$k] -notcontains $_ })) { $lines.Add(("   LEFT BEHIND (program): {0} {1}" -f $k, $item)) }
  }
  if ($exePath) {
    if (Test-Path $exePath) { $lines.Add("   LEFT BEHIND (program): $exePath (the installed exe itself)") }
    else { $lines.Add("exe after uninstall: absent ($exePath)") }
  }
  $mustNotSurvive = $cat['program'] + $cat['updater-cache'] + $cat['unclassified']
  $lines.Add(("verdict by category: program={0} updater-cache={1} unclassified={2} (these must not survive); user-data={3} (allowed to stay)" -f $cat['program'], $cat['updater-cache'], $cat['unclassified'], $cat['user-data']))
  return [pscustomobject]@{ Lines = $lines.ToArray(); LeftBehind = ($mustNotSurvive -gt 0); MustNotSurvive = $mustNotSurvive; LeftoverFiles = $newFiles.Count; Categories = $cat }
}

if ($SelfTest) {
  # Plant more leftovers than the old 40-line cap, spread across roots, and require every one to be printed.
  $empty = @{ files = @(); services = @(); tasks = @(); autostart = @(); uninstall_entries = @(); processes = @() }
  $before = $empty.Clone(); $mid = $empty.Clone(); $after = $empty.Clone()
  $planted = New-Object System.Collections.Generic.List[string]
  for ($i = 1; $i -le 55; $i++) { $planted.Add("$env:APPDATA\$Product\planted-$i.tmp") }
  for ($i = 1; $i -le 3; $i++) { $planted.Add("$env:LOCALAPPDATA\Programs\$Product\planted-$i.dll") }
  for ($i = 1; $i -le 2; $i++) { $planted.Add("$env:LOCALAPPDATA\lucid-desktop-updater\planted-$i.exe") }
  $planted.Add("$env:USERPROFILE\Documents\$Product\stray.txt")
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
  # categories: 3 program + 2 updater-cache + 1 unclassified must fail the row; 55 user-data must not
  if ($r.Categories['program'] -ne 3 -or $r.Categories['updater-cache'] -ne 2 -or $r.Categories['unclassified'] -ne 1 -or $r.Categories['user-data'] -ne 55) {
    Say ("SELFTEST FAIL: categories are program={0} updater-cache={1} unclassified={2} user-data={3}, planted 3/2/1/55" -f $r.Categories['program'], $r.Categories['updater-cache'], $r.Categories['unclassified'], $r.Categories['user-data']); exit 1
  }
  if ($r.MustNotSurvive -ne 6 -or -not $r.LeftBehind) { Say "SELFTEST FAIL: must-not-survive counted $($r.MustNotSurvive), expected 6, LeftBehind=$($r.LeftBehind)"; exit 1 }
  # user data alone must not fail the row
  $onlyUser = @{ files = @(); services = @(); tasks = @(); autostart = @(); uninstall_entries = @(); processes = @() }
  $onlyUser.files = @("$env:APPDATA\$Product\Cache\data_0", "$env:APPDATA\$Product\Preferences")
  $u = Report-Footprint @{ files = @(); services = @(); tasks = @(); autostart = @(); uninstall_entries = @(); processes = @() } @{ files = @(); services = @(); tasks = @(); autostart = @(); uninstall_entries = @(); processes = @() } $onlyUser ''
  if ($u.LeftBehind -or $u.MustNotSurvive -ne 0) { Say "SELFTEST FAIL: user data alone failed the row (LeftBehind=$($u.LeftBehind) mustNotSurvive=$($u.MustNotSurvive))"; exit 1 }
  Say "selftest: user data alone leaves the row green, as it must"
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
if ($r.LeftBehind) { Say ("RESULT: the uninstall left {0} entr(ies) that must not survive (lists above)" -f $r.MustNotSurvive); exit 1 }
Say ("RESULT: nothing that must not survive is left behind; {0} user-data entr(ies) remain and are allowed to stay" -f $r.Categories['user-data'])
exit 0
