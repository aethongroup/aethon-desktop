# Text out of a PDF, two honest paths. Word first, because Word opens PDFs and
# gives back real text. If Word is not installed, the pages are rendered with
# what Windows already has and read with the Windows OCR engine. If neither
# works this says which one was missing; it never returns empty text as success.
param(
  [string]$Mode = 'text',
  [Parameter(Mandatory=$true)][string]$Path,
  [string]$OutDir = '',
  [int]$Pages = 10,
  [string]$Lang = 'ar'
)
$ErrorActionPreference = 'Stop'

function Out-Json($o) { $o | ConvertTo-Json -Compress -Depth 6 }

try {
  if (-not (Test-Path -LiteralPath $Path)) { Out-Json @{ ok = $false; reason = 'path_not_found'; path = $Path }; exit 0 }
  $src = (Resolve-Path -LiteralPath $Path).Path
  if (-not $OutDir) { $OutDir = Split-Path -Parent $src }
  New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
  $base = [System.IO.Path]::GetFileNameWithoutExtension($src)

  if ($Mode -eq 'text') {
    # 1. Word
    $word = $null
    $doc = $null
    $wordError = ''
    try {
      $word = New-Object -ComObject Word.Application
      $word.Visible = $false
      $word.DisplayAlerts = 0
      $doc = $word.Documents.Open($src, $false, $true, $false)
      $text = [string]$doc.Content.Text
      $pageCount = 0
      try { $pageCount = [int]$doc.ComputeStatistics(2) } catch { $pageCount = 0 }
      $doc.Close($false)
      $doc = $null
      $word.Quit()
      $word = $null
      [GC]::Collect()
      $out = Join-Path $OutDir ($base + '.txt')
      [System.IO.File]::WriteAllText($out, $text, (New-Object System.Text.UTF8Encoding($false)))
      Out-Json @{ ok = $true; via = 'word'; text_path = $out; chars = $text.Length; pages = $pageCount }
      exit 0
    } catch {
      $wordError = $_.Exception.Message
      if ($doc) { try { $doc.Close($false) } catch { } }
      if ($word) { try { $word.Quit() } catch { } }
      [GC]::Collect()
    }

    # 2. Render the pages with Windows.Data.Pdf and read them with Windows OCR
    try {
      Add-Type -AssemblyName System.Runtime.WindowsRuntime
      $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
          $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
        })[0]
      function Await($op, $type) {
        $asTask = $asTaskGeneric.MakeGenericMethod($type)
        $netTask = $asTask.Invoke($null, @($op))
        [void]$netTask.Wait(-1)
        $netTask.Result
      }
      function AwaitAction($op) {
        $netTask = [System.WindowsRuntimeSystemExtensions]::AsTask($op)
        [void]$netTask.Wait(-1)
      }
      [void][Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
      [void][Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
      [void][Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]

      $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($src)) ([Windows.Storage.StorageFile])
      $pdf = Await ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
      $total = [int]$pdf.PageCount
      $limit = [Math]::Min($total, [Math]::Max(1, $Pages))
      $ocrScript = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'ocr.ps1'
      $all = ''
      $ocrPages = 0
      $langMissing = ''
      for ($i = 0; $i -lt $limit; $i++) {
        $png = Join-Path $OutDir ('lucid-pdf-' + $base + '-' + $i + '.png')
        $pngFile = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($png)) ([Windows.Storage.StorageFile])
        $stream = Await ($pngFile.OpenAsync([Windows.Storage.FileAccessMode]::ReadWrite)) ([Windows.Storage.Streams.IRandomAccessStream])
        $page = $pdf.GetPage($i)
        AwaitAction ($page.RenderToStreamAsync($stream))
        $stream.Dispose()
        $ocr = & powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $ocrScript -Path $png -Lang $Lang | ConvertFrom-Json
        if ($ocr.ok) {
          $ocrPages++
          foreach ($line in $ocr.lines) { $all += $line.text + "`r`n" }
        } elseif ($ocr.reason -eq 'lang_unavailable') {
          $langMissing = ($ocr.available -join ',')
        }
        Remove-Item -LiteralPath $png -ErrorAction SilentlyContinue
      }
      if ($ocrPages -eq 0) {
        Out-Json @{ ok = $false; reason = 'ocr_lang_unavailable'; available = $langMissing; word_error = $wordError; pages = $total }
        exit 0
      }
      $out = Join-Path $OutDir ($base + '.txt')
      [System.IO.File]::WriteAllText($out, $all, (New-Object System.Text.UTF8Encoding($false)))
      Out-Json @{ ok = $true; via = 'ocr'; text_path = $out; chars = $all.Length; pages = $total; ocr_pages = $ocrPages; word_error = $wordError }
      exit 0
    } catch {
      Out-Json @{ ok = $false; reason = 'no_pdf_text_path'; word_error = $wordError; error = $_.Exception.Message }
      exit 0
    }
  }

  Out-Json @{ ok = $false; reason = 'unknown_mode'; mode = $Mode }
  exit 0
} catch {
  Out-Json @{ ok = $false; reason = 'pdf_script_failed'; error = $_.Exception.Message }
  exit 1
}
