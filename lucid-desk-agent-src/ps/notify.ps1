# Audible confirmation. Over a fullscreen game nothing visual can be seen, so the
# one thing that can tell him the stop landed is a sound. If the machine has no
# audio device, it says so rather than staying silent and looking successful.
param(
  [string]$Mode = 'stop'
)
$ErrorActionPreference = 'Stop'
$played = $false
$how = ''
try {
  [System.Media.SystemSounds]::Exclamation.Play()
  $played = $true
  $how = 'system_sound'
} catch { }
if (-not $played) {
  try { [Console]::Beep(880, 160); $played = $true; $how = 'beep' } catch { }
}
if ($played) { @{ ok = $true; mode = $Mode; how = $how } | ConvertTo-Json -Compress }
else { @{ ok = $false; reason = 'no_sound'; mode = $Mode } | ConvertTo-Json -Compress }
