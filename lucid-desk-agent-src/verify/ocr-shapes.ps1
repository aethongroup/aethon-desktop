<#
Ask whether an ar-SA OCR recognizer can be constructed on this machine, one object shape
at a time, and say which shape this machine accepts.

Why this file exists. These shapes used to run inline in a workflow step whose shell is pwsh,
and PowerShell 7 cannot load the WinRT projection these types live in. Run 48446330237's step
reported, for every shape, "Unable to find type [Windows.Media.Ocr.OcrEngine,Windows.Foundation,
ContentType=WindowsRuntime]" - while the row that uses the product's own call, through
powershell.exe 5.1, built an ar-SA recognizer and read 63 lines out of a screenshot on the same
machine minutes later. A probe in the wrong host answers a question nobody asked, so the probe
runs where the product runs: Windows PowerShell 5.1, the host src/win/ps.js spawns.

Returns one object:
  Shapes      one string per shape tried, each naming the object and what came back
  ShapeWorks  true when any shape produced an engine FOR the language asked for
  BasicTried  what the basic-pack fallback did, or why it was not needed
  Host        the PowerShell version this ran in, so a reader can see it was 5.1

-OutFile writes the object as JSON there instead of stdout, so a capability command that
writes its own progress cannot corrupt the answer.
#>
[CmdletBinding()]
param([string]$OutFile = '', [string]$Language = 'ar-SA')

$shapes = @()
$basicTried = '(not needed)'

try {
  [void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
  [void][Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]
  try {
    $langA = [Windows.Globalization.Language]::new($Language)
    $eA = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($langA)
    if ($eA) { $shapes += ('constructed Language(' + $Language + ') -> engine for ' + $eA.RecognizerLanguage.LanguageTag) } else { $shapes += ('constructed Language(' + $Language + ') -> null') }
  } catch { $shapes += ('constructed Language(' + $Language + ') -> threw: ' + $_.Exception.Message) }
  try {
    $langB = @([Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | Where-Object { $_.LanguageTag -eq $Language }) | Select-Object -First 1
    if ($null -eq $langB) { $shapes += ('enumerated ' + $Language + ' object -> the engine does not list it') }
    else {
      $eB = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($langB)
      if ($eB) { $shapes += ('enumerated ' + $Language + ' object -> engine for ' + $eB.RecognizerLanguage.LanguageTag) } else { $shapes += ('enumerated ' + $Language + ' object -> null') }
    }
  } catch { $shapes += ('enumerated ' + $Language + ' object -> threw: ' + $_.Exception.Message) }
  try {
    $langC = [Windows.Globalization.Language]$Language
    $eC = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($langC)
    if ($eC) { $shapes += ('cast from string -> engine for ' + $eC.RecognizerLanguage.LanguageTag) } else { $shapes += 'cast from string -> null' }
  } catch { $shapes += ('cast from string -> threw: ' + $_.Exception.Message) }
  try {
    $eD = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
    if ($eD) { $shapes += ('user profile -> engine for ' + $eD.RecognizerLanguage.LanguageTag + ' (this shape answers about the profile, not about ' + $Language + ')') } else { $shapes += 'user profile -> null' }
  } catch { $shapes += ('user profile -> threw: ' + $_.Exception.Message) }
} catch { $shapes += ('the WinRT OCR types could not be loaded: ' + $_.Exception.Message) }

# An engine is an answer about this language only when the engine says it is for this
# language. The old test was `-match 'engine for'`, which counted the user-profile shape
# returning the en-US engine as a yes for any language asked for. On run 48456112239 that
# made ShapeWorks true for a zz-ZZ ask, so the planted control reported "a language no pack
# carries produced an engine" - it went red for the wrong reason, which is as dangerous as
# a control that cannot go red at all.
function Measure-ShapeWorks {
  param([string[]]$Lines, [string]$Tag)
  foreach ($line in @($Lines)) {
    if ($line -match ('engine for ' + [regex]::Escape($Tag) + '\s*$')) { return $true }
  }
  return $false
}
$shapeWorks = Measure-ShapeWorks -Lines @($shapes) -Tag $Language

# If no object shape worked, the pack is the next thing that could be missing. It is installed once,
# the same object pass runs again, and the row says which of the two states it was in - pack alone, or
# pack plus a process started after it. A new logon session cannot be created in CI, so that is stated
# as a limit rather than tested.
if (-not $shapeWorks -and $Language -eq 'ar-SA') {
  $basic = @(Get-WindowsCapability -Online -Name 'Language.Basic~~~ar*')
  if ($basic.Count -gt 0) {
    $basicName = [string]$basic[0].Name
    try {
      $rb = Add-WindowsCapability -Online -Name $basicName -ErrorAction Stop
      $basicTried = $basicName + ' -> ok, restart needed: ' + [string]$rb.RestartNeeded
    } catch { $basicTried = $basicName + ' -> failed: ' + $_.Exception.Message }
    try {
      $langE = @([Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | Where-Object { $_.LanguageTag -eq $Language }) | Select-Object -First 1
      if ($langE) {
        $eE = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($langE)
        if ($eE) { $shapes += ('basic pack installed, enumerated ' + $Language + ' -> engine for ' + $eE.RecognizerLanguage.LanguageTag) } else { $shapes += ('basic pack installed, enumerated ' + $Language + ' -> null') }
      } else { $shapes += ('basic pack installed, the engine still does not list ' + $Language) }
    } catch { $shapes += ('basic pack installed -> threw: ' + $_.Exception.Message) }
    $shapeWorks = Measure-ShapeWorks -Lines @($shapes) -Tag $Language
  } else { $basicTried = 'this image lists no Language.Basic~~~ar* capability' }
}

$out = [pscustomobject]@{
  Language   = [string]$Language
  Shapes     = @($shapes)
  ShapeWorks = [bool]$shapeWorks
  BasicTried = [string]$basicTried
  Host       = $PSVersionTable.PSVersion.ToString()
}

if ($OutFile) {
  ($out | ConvertTo-Json -Depth 5) | Set-Content -Path $OutFile -Encoding UTF8
  Write-Output ('shape probe wrote ' + $OutFile + ' from PowerShell ' + $out.Host)
} else {
  Write-Output ($out | ConvertTo-Json -Depth 5)
}
