# Local OCR through the Windows engine, used only when LUCID's vision path is
# unavailable. If the Arabic OCR pack is not installed it says so.
# -Languages asks the engine what it can read and nothing else. The install step
# in the workflow uses it to check itself: Add-WindowsCapability reported success
# on run 48434863904 while the pack was not there, so a step that installs the
# pack has to ask the thing that will read with it.
param([string]$Path = '', [string]$Lang = 'ar', [switch]$Languages)
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  if ($Languages) {
    [void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
    $available = @()
    foreach ($l in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) { $available += $l.LanguageTag }
    @{ ok = $true; available = $available } | ConvertTo-Json -Compress
    exit 0
  }
  if (-not $Path) { @{ ok = $false; reason = 'no_image' } | ConvertTo-Json -Compress; exit 0 }
  if (-not (Test-Path $Path)) { @{ ok = $false; reason = 'no_image' } | ConvertTo-Json -Compress; exit 0 }
  $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
      $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    })[0]
  function Await($op, $type) {
    $asTask = $asTaskGeneric.MakeGenericMethod($type)
    $netTask = $asTask.Invoke($null, @($op))
    [void]$netTask.Wait(-1)
    $netTask.Result
  }
  [void][Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
  [void][Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
  [void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
  [void][Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]

  $tag = $Lang
  if ($tag -eq 'ar') { $tag = 'ar-SA' }
  $language = New-Object Windows.Globalization.Language($tag)
  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($language)
  if ($null -eq $engine) {
    $available = @()
    foreach ($l in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) { $available += $l.LanguageTag }
    @{ ok = $false; reason = 'lang_unavailable'; requested = $tag; available = $available } | ConvertTo-Json -Compress
    exit 0
  }
  $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Path)) ([Windows.Storage.StorageFile])
  $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  $lines = @()
  foreach ($line in $result.Lines) {
    $words = @()
    foreach ($w in $line.Words) { $words += @{ text = $w.Text; x = [int]$w.BoundingRect.X; y = [int]$w.BoundingRect.Y } }
    $lines += @{ text = $line.Text; words = $words }
  }
  @{ ok = $true; lang = $tag; lines = $lines } | ConvertTo-Json -Compress -Depth 5
} catch {
  @{ ok = $false; reason = 'ocr_failed'; error = $_.Exception.Message } | ConvertTo-Json -Compress
  exit 1
}
