# Local OCR through the Windows engine, used only when LUCID's vision path is
# unavailable. If the Arabic OCR pack is not installed it says so.
# -Languages asks the engine what it can read and nothing else. The install step
# in the workflow uses it to check itself: Add-WindowsCapability reported success
# on run 48434863904 while the pack was not there, so a step that installs the
# pack has to ask the thing that will read with it.
param([string]$Path = '', [string]$Lang = 'ar', [switch]$Languages)
# What this script emits, decided here rather than inherited. The console it writes to is whatever its
# parent had: on a Windows machine that is cp1252, which has no Arabic, so the text came back as
# "??? ????? ?a Windows" (run 48699534996) while the JSON around it stayed valid. ps.js decodes UTF-8,
# so the script states its encoding instead of taking one from the console it happens to be spawned under.
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  if ($Languages) {
    [void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
    [void][Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]
    $available = @()
    foreach ($l in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) { $available += $l.LanguageTag }
    # The row asks TryCreateFromLanguage, not the list. Those are two different
    # questions and on run 48437036304 they gave two different answers: the
    # install step's check read the list and saw ar-SA, while the row asked for an
    # engine and was refused, listing en-US only. So this reports both, and the
    # one that counts is the one the row asks.
    #
    # Run 48456112239 found the other half of that: this probe said no on a machine
    # where three other ways of asking built an ar-SA engine, so LUCID told the user
    # Arabic OCR was unavailable where it worked. Two causes, both fixed here.
    #   - The object was built with New-Object. The shapes file builds it with
    #     [Windows.Globalization.Language]::new(), and in that run ::new produced an
    #     engine while New-Object produced none, in the same host seconds apart.
    #   - A non-null engine was counted as an engine for the language asked for. An
    #     engine carries its own RecognizerLanguage, and a yes from an engine for
    #     another language is the whole bug in one line. So the engine's language is
    #     reported beside create_ar and only a match counts as yes.
    $tag = $Lang
    if ($tag -eq 'ar') { $tag = 'ar-SA' }
    if ($tag -eq 'en') { $tag = 'en-US' }
    $engine = $null
    $engineError = ''
    try {
      $language = [Windows.Globalization.Language]::new($tag)
      $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($language)
    } catch { $engineError = $_.Exception.Message }
    $engineLang = ''
    if ($null -ne $engine) {
      try { $engineLang = [string]$engine.RecognizerLanguage.LanguageTag } catch { $engineLang = '(unreadable: ' + $_.Exception.Message + ')' }
    }
    $createAr = ($null -ne $engine -and $engineLang -eq $tag)
    $reason = ''
    if (-not $createAr) {
      if ($engineError) { $reason = 'engine_threw' }
      elseif ($null -eq $engine) { if ($available -contains $tag) { $reason = 'no_engine_for_language' } else { $reason = 'lang_not_in_pack_list' } }
      else { $reason = 'engine_for_other_language' }
    }
    @{ ok = $true; requested = $tag; available = $available; create_ar = $createAr; engine_lang = $engineLang; reason = $reason; engine_error = $engineError; host = ('powershell ' + $PSVersionTable.PSVersion.ToString()) } | ConvertTo-Json -Compress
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
  # 'ar' is a shortcut, not a language tag, and 'en' is the same: the engine names its languages en-US,
  # ar-SA and so on. Mapping only 'ar' left -Lang en asking for a language called 'en', receiving an
  # en-US engine and refusing it as an engine for another language - which is exactly what the OCR diag
  # (run 48699348825) printed: reason engine_for_other_language, requested en. A caller asking for a
  # language the engine has is not asking for a different one.
  if ($tag -eq 'ar') { $tag = 'ar-SA' }
  if ($tag -eq 'en') { $tag = 'en-US' }
  # The same object shape the -Languages probe uses, for the same reason: two ways of
  # building it disagreed on run 48456112239, and a read that cannot be asked for is
  # not a read.
  $language = [Windows.Globalization.Language]::new($tag)
  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($language)
  if ($null -eq $engine) {
    $available = @()
    foreach ($l in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) { $available += $l.LanguageTag }
    @{ ok = $false; reason = 'lang_unavailable'; requested = $tag; available = $available } | ConvertTo-Json -Compress
    exit 0
  }
  # An engine for another language is not an engine for the language asked for, and
  # reading with it would return text that says nothing about Arabic. Refused, with
  # both languages named, so the disagreement is visible rather than counted as a read.
  $engineLang = [string]$engine.RecognizerLanguage.LanguageTag
  if ($engineLang -ne $tag) {
    @{ ok = $false; reason = 'engine_for_other_language'; requested = $tag; engine_lang = $engineLang } | ConvertTo-Json -Compress
    exit 0
  }
  $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Path)) ([Windows.Storage.StorageFile])
  $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  # Windows PowerShell's ConvertTo-Json does not escape control characters: it writes them into the
  # string literal raw, and the consumer's JSON.parse then dies on "Bad control character in string
  # literal". Run 48702731485 read the screen, and the engine returned a line whose text ended in a
  # literal BEL (0x07) - "\u0007" only after JSON-quoting, the byte itself in the payload - at position
  # 2922 of 2970, so every OCR read on Windows came back as bad_json while the engine was working.
  # OCR text is engine output, so the control bytes are noise here, not content: strip them at the
  # producer, where every consumer benefits (the app, the shell and any log alike).
  $clean = { param($t) if ($null -eq $t) { return '' } ([string]$t -replace '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', ' ') }
  $lines = @()
  foreach ($line in $result.Lines) {
    $words = @()
    foreach ($w in $line.Words) { $words += @{ text = (& $clean $w.Text); x = [int]$w.BoundingRect.X; y = [int]$w.BoundingRect.Y } }
    $lines += @{ text = (& $clean $line.Text); words = $words }
  }
  @{ ok = $true; lang = $tag; lines = $lines } | ConvertTo-Json -Compress -Depth 5
} catch {
  @{ ok = $false; reason = 'ocr_failed'; error = $_.Exception.Message } | ConvertTo-Json -Compress
  exit 1
}
