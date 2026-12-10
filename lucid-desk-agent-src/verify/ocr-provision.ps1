<#
Provision Arabic OCR on a Windows machine and report what the machine says
before and after. Install only: this file never asks the engine whether it can
recognise anything, so a caller can install in one job and measure in another
without the two answers being confused for each other.

Two levels, because the cheap one is measured to be enough most of the time:
  (default) install the Arabic OCR capability only
  -Extra    also install the base language pack for ar and add ar-SA to the
            user's language list, for the case where the OCR pack installs but
            the engine still refuses to build a recognizer

Both jobs call this file, so a difference between them is a difference in the
machine, not a difference in the code.

Returns one object:
  Tried            what was attempted, one string per attempt
  InventoryBefore  the OCR capabilities the image offers before anything runs
  InventoryAfter   the same list after the attempts
  BaseInventory    the Language.Basic* capabilities the image offers
  UserLangs        the user's language list, and whether ar-SA was added
  CapName          the Arabic OCR capability name, empty when the image has none
  RestartNeeded    what Windows said about a reboot
  Installed        true when the OCR capability is Installed at the end
#>
[CmdletBinding()]
param([switch]$Extra)

$ErrorActionPreference = 'Continue'

$tried = @()
$inventory = '(not read)'
$inventoryAfter = '(not read)'
$langInv = '(not read)'
$userLangs = '(not read)'
$restartNeeded = $false
$capName = ''
$installed = $false

# What the image offers, not what we assume it offers. The capability name
# carries a version and Add only accepts the exact name, so the name is read
# from the image and printed either way.
try {
  $all = @(Get-WindowsCapability -Online -Name 'Language.OCR*' | Select-Object Name, State)
  $inventory = (($all | ForEach-Object { $_.Name + '=' + $_.State }) -join ', ')
  if (-not $inventory) { $inventory = '(empty: Get-WindowsCapability returned no Language.OCR* entries)' }
} catch {
  $inventory = '(failed: ' + $_.Exception.Message + ')'
  $all = @()
}
Write-Host ('ocr capability inventory before: ' + $inventory)

$match = @($all | Where-Object { $_.Name -match 'Language\.OCR~~~ar' })
if ($match.Count -gt 0) { $capName = [string]$match[0].Name }
if ($capName) {
  try {
    $r = Add-WindowsCapability -Online -Name $capName -ErrorAction Stop
    $restartNeeded = [string]$r.RestartNeeded
    $tried += ($capName + ' -> ok, restart needed: ' + $restartNeeded)
  } catch {
    $tried += ($capName + ' -> failed: ' + $_.Exception.Message)
  }
} else {
  $tried += 'nothing to install: this image lists no Arabic OCR capability'
}

# RestartNeeded False means Windows does not want a reboot. It does not mean
# the engine will see the pack, and it is not evidence either way: the value to
# read is State, read back from Get-WindowsCapability after the install. Two
# other things can sit between an installed pack and a working recognizer: the
# base language pack for the same tag, and the user's language list. They are
# not free, so they are only attempted when the caller has already asked the
# engine and been refused.
if ($Extra) {
  try {
    $langAll = @(Get-WindowsCapability -Online -Name 'Language.Basic*' | Select-Object Name, State)
    $langInv = (($langAll | ForEach-Object { $_.Name + '=' + $_.State }) -join ', ')
    if (-not $langInv) { $langInv = '(empty: no Language.Basic* entries)' }
    $baseMatch = @($langAll | Where-Object { $_.Name -match 'Language\.Basic~~~ar' })
    if ($baseMatch.Count -gt 0) {
      $baseName = [string]$baseMatch[0].Name
      try {
        $rb = Add-WindowsCapability -Online -Name $baseName -ErrorAction Stop
        $tried += ($baseName + ' -> ok, restart needed: ' + $rb.RestartNeeded)
      } catch {
        $tried += ($baseName + ' -> failed: ' + $_.Exception.Message)
      }
    } else {
      $tried += 'base language pack: not offered for ar'
    }
  } catch {
    $langInv = '(failed: ' + $_.Exception.Message + ')'
    $tried += ('base language pack: list failed: ' + $_.Exception.Message)
  }

  try {
    $tags = @(Get-WinUserLanguageList | ForEach-Object { [string]$_.LanguageTag })
    $userLangs = ($tags -join ', ')
    if ($tags -notcontains 'ar-SA') {
      $newList = New-WinUserLanguageList -Language 'ar-SA'
      foreach ($t in $tags) { $newList.Add($t) }
      Set-WinUserLanguageList -LanguageList $newList -Force
      $userLangs = $userLangs + ' -> added ar-SA'
    }
  } catch { $userLangs = 'language list failed: ' + $_.Exception.Message }
}

try {
  $after = @(Get-WindowsCapability -Online -Name 'Language.OCR*' | Select-Object Name, State)
  $inventoryAfter = (($after | ForEach-Object { $_.Name + '=' + $_.State }) -join ', ')
  if (-not $inventoryAfter) { $inventoryAfter = '(empty: Get-WindowsCapability returned no Language.OCR* entries)' }
  $installed = @($after | Where-Object { $_.Name -eq $capName -and $_.State -eq 'Installed' }).Count -gt 0
} catch {
  $inventoryAfter = '(failed: ' + $_.Exception.Message + ')'
}

$level = 'ocr pack only'
if ($Extra) { $level = 'ocr pack + base language pack + user language list' }
$md = @(
  '### Arabic OCR provisioning (' + $level + ')', '',
  ('Attempted: ' + ($tried -join '; ')), '',
  ('Capabilities before: ' + $inventory), '',
  ('Capabilities after: ' + $inventoryAfter), '',
  ('Capability installed at the end: ' + $installed), '',
  ('Restart needed: ' + $restartNeeded), '',
  ('Base language capabilities: ' + $langInv), '',
  ('User language list: ' + $userLangs), '')
Write-Host ($md -join "`n")
if ($env:GITHUB_STEP_SUMMARY) { Add-Content -Path $env:GITHUB_STEP_SUMMARY -Value ($md -join "`n") -Encoding utf8 }
# Install only, so the annotation says only what an install can know. Whether a
# recognizer can be built is the measuring job's question, not this one's.
Write-Host ('::notice title=OCR provisioning::level=' + $level + ' | installed=' + $installed + ' | attempted: ' + ($tried -join '; ') + ' | before: ' + $inventory + ' | after: ' + $inventoryAfter + ' | restart: ' + $restartNeeded)

[pscustomobject]@{
  Level           = $level
  Tried           = $tried
  InventoryBefore = $inventory
  InventoryAfter  = $inventoryAfter
  BaseInventory   = $langInv
  UserLangs       = $userLangs
  CapName         = $capName
  RestartNeeded   = $restartNeeded
  Installed       = $installed
}
