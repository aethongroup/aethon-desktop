# Install the Arabic OCR language pack, and answer with the same probe that will read with it.
# Arabic OCR is a Windows optional capability (Language.OCR~~~ar-SA~0.0.1.0), not part of every install, and a
# machine without it can take a screenshot and read nothing. Add-WindowsCapability has reported success on a
# machine where the pack was not there (run 48434863904), so the install's own exit code is not the answer:
# the answer is whether an ar-SA engine can be built afterwards, asked exactly the way ocr.ps1 asks it.
# -Check asks only, and never elevates.
param([string]$Lang = 'ar', [switch]$Check)
$ErrorActionPreference = 'Stop'
$tag = if ($Lang -eq 'ar') { 'ar-SA' } else { $Lang }
$cap = 'Language.OCR~~~ar-SA~0.0.1.0'

function Probe {
  try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime | Out-Null
    [void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
    [void][Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]
    $available = @()
    foreach ($l in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) { $available += $l.LanguageTag }
    $engine = $null
    $err = ''
    try {
      $language = [Windows.Globalization.Language]::new($tag)
      $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($language)
    } catch { $err = $_.Exception.Message }
    $engineLang = ''
    if ($engine) { $engineLang = [string]$engine.RecognizerLanguage.LanguageTag }
    return [ordered]@{ ok = [bool]($engine -ne $null -and $engineLang -eq $tag); create_ar = [bool]($engine -ne $null); engine_lang = $engineLang; available = $available; engine_error = $err }
  } catch {
    # Which host could not load the engine is part of the finding: PowerShell 7 has no WinRT projection
    # for [Windows.Media.Ocr.OcrEngine], so "probe_failed" under pwsh says nothing about the machine.
    # No try-as-expression here: `$x = try { } catch { }` is PowerShell 7 syntax and is a PARSE
    # error under Windows PowerShell 5.1, which is the shell this workflow uses. That is what run
    # 48674384386 hit: the file did not parse, so the probe printed nothing and the row read
    # "no Windows Update source" - a broken instrument reported as an unmeasurable machine.
    # These two properties exist in both 5.1 and 7, so they need no guard at all.
    $psv = [string]$PSVersionTable.PSVersion
    $edn = [string]$PSVersionTable.PSEdition
    $reason = if ("$edn" -eq 'Core') { 'winrt_unavailable_in_pwsh' } else { 'probe_failed' }
    return [ordered]@{ ok = $false; reason = $reason; ps_version = $psv; ps_edition = $edn; error = $_.Exception.Message }
  }
}

if ($Check) { (Probe) | ConvertTo-Json -Compress; exit 0 }

$before = Probe
if ($before.ok) {
  ([ordered]@{ ok = $true; already = $true; engine_lang = $before.engine_lang; available = $before.available }) | ConvertTo-Json -Compress
  exit 0
}

$exit = $null
$err = ''
try {
  $p = Start-Process -FilePath powershell.exe -Verb RunAs -PassThru -Wait -ArgumentList @(
    '-NoProfile', '-NonInteractive', '-Command', "Add-WindowsCapability -Online -Name $cap"
  )
  $exit = $p.ExitCode
} catch {
  $err = $_.Exception.Message
}

$after = Probe
([ordered]@{
  ok = $after.ok
  already = $false
  elevated_exit = $exit
  elevation_error = $err
  engine_lang = $after.engine_lang
  available = $after.available
  capability = $cap
  before_engine_lang = $before.engine_lang
}) | ConvertTo-Json -Compress
