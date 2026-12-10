param([string]$Mode = 'get', [string]$Text = '', [string]$TextFile = '')
$ErrorActionPreference = 'Stop'
try {
  if ($Mode -eq 'get') {
    $t = Get-Clipboard -Raw -ErrorAction Stop
    @{ ok = $true; text = [string]$t } | ConvertTo-Json -Compress
    exit 0
  }
  if ($Mode -eq 'set') {
    if ($TextFile) { $Text = [System.IO.File]::ReadAllText($TextFile, [System.Text.Encoding]::UTF8) }
    Set-Clipboard -Value $Text -ErrorAction Stop
    @{ ok = $true; length = $Text.Length } | ConvertTo-Json -Compress
    exit 0
  }
  @{ ok = $false; reason = 'unknown_mode' } | ConvertTo-Json -Compress
} catch {
  @{ ok = $false; reason = 'clipboard_failed'; error = $_.Exception.Message } | ConvertTo-Json -Compress
  exit 1
}
