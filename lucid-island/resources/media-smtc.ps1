param([switch]$SelfTest)
# LUCID Island - Windows now-playing bridge.
# Reads the Windows Global System Media Transport Controls session (the same
# one Windows shows in its media flyout) and writes newline-delimited JSON on
# stdout. Reads one JSON command per line on stdin.
#
#   -> {"type":"media","data":{title,artist,album,playing,positionMs,durationMs,source,artPath}|null}
#   <- {"action":"play"|"pause"|"toggle"|"next"|"prev"|"seek","positionMs":123}
#   -> {"type":"ack","action":"play","ok":true}

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }

function Send-Json($obj) {
  $json = $obj | ConvertTo-Json -Compress -Depth 6
  [Console]::Out.WriteLine($json)
  [Console]::Out.Flush()
}

function New-Track($title, $artist, $album, $playing, $positionMs, $durationMs, $source, $artPath) {
  return [ordered]@{
    type = 'media'
    data = [ordered]@{
      title      = [string]$title
      artist     = [string]$artist
      album      = [string]$album
      playing    = [bool]$playing
      positionMs = [int]$positionMs
      durationMs = [int]$durationMs
      source     = [string]$source
      artPath    = [string]$artPath
    }
  }
}

function Get-FriendlySource($aumid) {
  if (-not $aumid) { return 'Windows' }
  $map = @{
    'spotify.exe'          = 'Spotify'
    'chrome.exe'           = 'Chrome'
    'msedge.exe'           = 'Edge'
    'firefox.exe'          = 'Firefox'
    'vlc.exe'              = 'VLC'
    'foobar2000.exe'       = 'foobar2000'
    'music.ui.exe'         = 'Media Player'
    'microsoft.zunemusic'  = 'Media Player'
    'itunes.exe'           = 'iTunes'
    'amazon music.exe'     = 'Amazon Music'
    'deezer.exe'           = 'Deezer'
    'tidal.exe'            = 'TIDAL'
    'spotify'              = 'Spotify'
  }
  $key = $aumid.ToLowerInvariant()
  foreach ($k in $map.Keys) { if ($key -like "*$k*") { return $map[$k] } }
  $leaf = ($aumid -split '[!\\/]')[0]
  if ($leaf -match '\.exe$') { $leaf = $leaf.Substring(0, $leaf.Length - 4) }
  if ($leaf.Length -gt 24) { $leaf = $leaf.Substring(0, 24) }
  return $leaf
}

# ---------- system volume (CoreAudio) ----------
# GSMTC has no volume, so this goes straight at the default render endpoint's
# IAudioEndpointVolume. Add-Type is deferred until the first volume command so a
# machine with no audio device still starts the bridge.
$script:volSource = @'
using System;
using System.Runtime.InteropServices;

namespace LucidAudio
{
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
  internal class MMDeviceEnumeratorComObject { }

  [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IMMDeviceEnumerator
  {
    int EnumAudioEndpoints(int dataFlow, int stateMask, out IntPtr devices);
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
  }

  [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IMMDevice
  {
    int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
    int OpenPropertyStore(int access, out IntPtr store);
    int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
    int GetState(out int state);
  }

  [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IAudioEndpointVolume
  {
    int RegisterControlChangeNotify(IntPtr notify);
    int UnregisterControlChangeNotify(IntPtr notify);
    int GetChannelCount(out uint count);
    int SetMasterVolumeLevel(float level, ref Guid ctx);
    int SetMasterVolumeLevelScalar(float level, ref Guid ctx);
    int GetMasterVolumeLevel(out float level);
    int GetMasterVolumeLevelScalar(out float level);
    int SetChannelVolumeLevel(uint channel, float level, ref Guid ctx);
    int SetChannelVolumeLevelScalar(uint channel, float level, ref Guid ctx);
    int GetChannelVolumeLevel(uint channel, out float level);
    int GetChannelVolumeLevelScalar(uint channel, out float level);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);
    int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    int GetVolumeStepInfo(out uint step, out uint stepCount);
    int VolumeStepUp(ref Guid ctx);
    int VolumeStepDown(ref Guid ctx);
    int QueryHardwareSupport(out uint mask);
    int GetVolumeRange(out float min, out float max, out float inc);
  }

  public static class Volume
  {
    static IAudioEndpointVolume Endpoint()
    {
      IMMDeviceEnumerator enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
      IMMDevice device;
      int hr = enumerator.GetDefaultAudioEndpoint(0, 1, out device);
      if (hr != 0) Marshal.ThrowExceptionForHR(hr);
      Guid iid = typeof(IAudioEndpointVolume).GUID;
      object iface;
      hr = device.Activate(ref iid, 23, IntPtr.Zero, out iface);
      if (hr != 0) Marshal.ThrowExceptionForHR(hr);
      return (IAudioEndpointVolume)iface;
    }

    public static float GetLevel()
    {
      IAudioEndpointVolume e = Endpoint();
      float v;
      Marshal.ThrowExceptionForHR(e.GetMasterVolumeLevelScalar(out v));
      return v;
    }

    public static bool GetMute()
    {
      IAudioEndpointVolume e = Endpoint();
      bool m;
      Marshal.ThrowExceptionForHR(e.GetMute(out m));
      return m;
    }

    public static void SetLevel(float level)
    {
      if (level < 0f) level = 0f;
      if (level > 1f) level = 1f;
      IAudioEndpointVolume e = Endpoint();
      Guid ctx = Guid.Empty;
      Marshal.ThrowExceptionForHR(e.SetMasterVolumeLevelScalar(level, ref ctx));
    }

    public static void SetMute(bool mute)
    {
      IAudioEndpointVolume e = Endpoint();
      Guid ctx = Guid.Empty;
      Marshal.ThrowExceptionForHR(e.SetMute(mute, ref ctx));
    }
  }
}
'@

$script:volReady = $null

function Initialize-Volume {
  if ($null -ne $script:volReady) { return $script:volReady }
  try {
    if (-not ('LucidAudio.Volume' -as [type])) { Add-Type -Language CSharp -TypeDefinition $script:volSource | Out-Null }
    $script:volReady = $true
  } catch {
    $script:volReady = $false
  }
  return $script:volReady
}

function Get-VolumeState {
  if (-not (Initialize-Volume)) { return $null }
  try {
    $lvl = [double][LucidAudio.Volume]::GetLevel()
    $mut = [bool][LucidAudio.Volume]::GetMute()
    return [ordered]@{ level = [math]::Round($lvl, 3); muted = $mut }
  } catch { return $null }
}

function Send-Volume($state) {
  if (-not $state) { return }
  Send-Json ([ordered]@{ type = 'volume'; data = [ordered]@{ level = $state.level; muted = $state.muted } })
}

if ($SelfTest) {
  Send-Json (New-Track 'Blue Hours' 'Tide Club' 'Windows Down' $true 48000 214000 'Spotify' 'C:\Temp\art.png')
  Send-Json (New-Track 'ليلة هادية' 'نور' 'أغاني المدينة' $false 0 187000 'Media Player' '')
  Send-Json ([ordered]@{ type = 'media'; data = $null })
  Send-Json ([ordered]@{ type = 'volume'; data = [ordered]@{ level = 0.42; muted = $false } })
  Send-Json ([ordered]@{ type = 'ack'; action = 'volume'; ok = $true })
  exit 0
}

# ---------- WinRT plumbing ----------
Add-Type -AssemblyName System.Runtime.WindowsRuntime | Out-Null
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  $netTask.Result
}

$ns = 'Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager'
try {
  $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
} catch {
  Send-Json ([ordered]@{ type = 'error'; error = 'winrt_unavailable'; detail = "$($_.Exception.Message)" })
  exit 2
}

$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
$propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
$streamType = [Windows.Storage.Streams.IRandomAccessStreamWithContentType]

$manager = Await ($managerType::RequestAsync()) $managerType

$artDir = Join-Path $env:TEMP 'lucid-island'
if (-not (Test-Path $artDir)) { New-Item -ItemType Directory -Path $artDir -Force | Out-Null }
$artPath = Join-Path $artDir 'art.png'

$stdin = [System.IO.StreamReader]::new([Console]::OpenStandardInput(), [System.Text.Encoding]::UTF8)
$pending = $stdin.ReadLineAsync()

$lastSig = ''
$lastArtKey = ''

function Get-CurrentSession {
  param($mgr)
  try {
    $sessions = $mgr.GetSessions()
    if (-not $sessions -or $sessions.Count -eq 0) { return $null }
    $playing = $sessions | Where-Object { $_.GetPlaybackInfo().PlaybackStatus -eq 4 } | Select-Object -First 1
    if ($playing) { return $playing }
    $cur = $mgr.GetCurrentSession()
    if ($cur) { return $cur }
    return $sessions[0]
  } catch { return $null }
}

while ($true) {
  # ---- commands (non-blocking) ----
  if ($pending.IsCompleted) {
    $line = $null
    try { $line = $pending.Result } catch { $line = $null }
    if ($null -eq $line) { break }
    $line = $line.Trim()
    if ($line.Length -gt 0) {
      try {
        $cmd = $line | ConvertFrom-Json
        $action = [string]$cmd.action

        # volume does not need a media session
        if ($action -eq 'volume') {
          $state = $null
          $vok = $false
          if (Initialize-Volume) {
            try {
              if ($null -ne $cmd.level) { [LucidAudio.Volume]::SetLevel([float]$cmd.level); $vok = $true }
              if ($null -ne $cmd.mute) { [LucidAudio.Volume]::SetMute([bool]$cmd.mute); $vok = $true }
              if ($cmd.toggleMute) { [LucidAudio.Volume]::SetMute(-not [LucidAudio.Volume]::GetMute()); $vok = $true }
              if ($cmd.step) {
                $cur = [LucidAudio.Volume]::GetLevel()
                [LucidAudio.Volume]::SetLevel([float]([math]::Max(0, [math]::Min(1, $cur + [double]$cmd.step))))
                $vok = $true
              }
              if ($null -eq $cmd.level -and $null -eq $cmd.mute -and -not $cmd.toggleMute -and -not $cmd.step) { $vok = $true }
              $state = Get-VolumeState
            } catch { $vok = $false }
          }
          Send-Volume $state
          Send-Json ([ordered]@{ type = 'ack'; action = 'volume'; ok = [bool]$vok; error = $(if ($vok) { '' } else { 'no_audio_endpoint' }) })
          $pending = $stdin.ReadLineAsync()
          continue
        }

        $session = Get-CurrentSession $manager
        $ok = $false
        if ($session) {
          switch ($action) {
            'play'   { $ok = Await ($session.TryPlayAsync()) ([bool]) }
            'pause'  { $ok = Await ($session.TryPauseAsync()) ([bool]) }
            'toggle' { $ok = Await ($session.TryTogglePlayPauseAsync()) ([bool]) }
            'next'   { $ok = Await ($session.TrySkipNextAsync()) ([bool]) }
            'prev'   { $ok = Await ($session.TrySkipPreviousAsync()) ([bool]) }
            'seek'   { $ok = Await ($session.TryChangePlaybackPositionAsync([long]([int64]$cmd.positionMs * 10000))) ([bool]) }
            default  { $ok = $false }
          }
        }
        Send-Json ([ordered]@{ type = 'ack'; action = [string]$cmd.action; ok = [bool]$ok })
      } catch {
        Send-Json ([ordered]@{ type = 'ack'; action = 'error'; ok = $false; error = "$($_.Exception.Message)" })
      }
    }
    $pending = $stdin.ReadLineAsync()
  }

  # ---- state ----
  try {
    $session = Get-CurrentSession $manager
    if (-not $session) {
      if ($lastSig -ne 'none') { Send-Json ([ordered]@{ type = 'media'; data = $null }); $lastSig = 'none' }
    } else {
      $props = Await ($session.TryGetMediaPropertiesAsync()) $propsType
      $info = $session.GetPlaybackInfo()
      $status = 0
      try { $status = [int]$info.PlaybackStatus } catch { $status = 0 }
      $playing = ($status -eq 4)
      $timeline = $null
      try { $timeline = $session.GetTimelineProperties() } catch { $timeline = $null }
      $pos = 0; $dur = 0
      if ($timeline) {
        try {
          $pos = [int64](($timeline.Position.TotalMilliseconds))
          $dur = [int64](($timeline.EndTime.TotalMilliseconds) - ($timeline.StartTime.TotalMilliseconds))
        } catch { }
      }
      $title = ''
      try { $title = [string]$props.Title } catch { }
      $artist = ''
      try { $artist = [string]$props.Artist } catch { }
      $album = ''
      try { $album = [string]$props.AlbumTitle } catch { }
      $src = ''
      try { $src = Get-FriendlySource ([string]$session.SourceAppUserModelId) } catch { $src = 'Windows' }

      # album art: only rewrite the file when the track changed
      $artKey = "$title|$artist|$album"
      if ($artKey -ne $lastArtKey) {
        $lastArtKey = $artKey
        try {
          $thumb = $props.Thumbnail
          if ($thumb) {
            $stream = Await ($thumb.OpenReadAsync()) $streamType
            if ($stream) {
              $size = [uint32]$stream.Size
              if ($size -gt 0) {
                $reader = [Windows.Storage.Streams.DataReader]::new($stream)
                Await ($reader.LoadAsync($size)) ([uint32]) | Out-Null
                $bytes = New-Object byte[] $size
                $reader.ReadBytes($bytes)
                [System.IO.File]::WriteAllBytes($artPath, $bytes)
                $reader.Dispose()
              }
              $stream.Dispose()
            }
          } else {
            if (Test-Path $artPath) { Remove-Item $artPath -Force -ErrorAction SilentlyContinue }
          }
        } catch { }
      }
      $hasArt = Test-Path $artPath
      $sig = "$title|$artist|$album|$playing|$src"
      if ($sig -ne $lastSig) {
        $lastSig = $sig
        Send-Json (New-Track $title $artist $album $playing $pos $dur $src $(if ($hasArt) { $artPath } else { '' }))
      }
    }
  } catch {
    if ($lastSig -ne 'error') { Send-Json ([ordered]@{ type = 'error'; error = 'poll_failed'; detail = "$($_.Exception.Message)" }); $lastSig = 'error' }
  }

  Start-Sleep -Milliseconds 700
}
