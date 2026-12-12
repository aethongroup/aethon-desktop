# resolve-install.ps1 - where a product is installed, which exe is its own, and what version it reports.
#
# Why this file exists instead of a search in each gate: on 2026-12-12 a batch of eight products produced
# seven failures and not one of them was a product. A missing resources\app.asar, a directory inferred
# from a label, a per-machine install under Program Files, a vendor binary at
# resources\vendor\PresentMon.exe picked as the app, and an install older than the instrument. Each gate
# had discovered the install shape for itself, so each was wrong about the shapes it had not met yet.
# One resolver, and every gate asks it.
#
# What it answers, from the disk and nothing else:
#   found      is a directory for this product under a root an installer uses
#   dir        that directory
#   exe        the executable that belongs to the app (never a vendor tool inside it)
#   layout     asar | unpacked | none - where the app's code sits
#   fileVersion / productVersion   from the exe's own version resource, which every Windows build carries
#   packagedVersion                from the asar or the unpacked package.json, when either exists
#   agree      whether those two numbers agree (null when there is nothing to compare)
#
# Usage:
#   . ./tools/release/resolve-install.ps1
#   $r = Resolve-Install -Product 'LUCID'
#   $r | ConvertTo-Json -Compress
# Roots can be passed for a fixture: Resolve-Install -Product 'X' -Roots @('/tmp/fx')

param([string]$Product, [string[]]$Roots)

$ErrorActionPreference = 'Stop'
# A cross-check that finds nothing is a result, not a failure: the node helper exits 3 and writes its
# reason to stderr, and PowerShell 7 turns a native command's stderr into a terminating error by default.
# That killed five proof runs at the first version of this idea while the read itself was fine.
$PSNativeCommandUseErrorActionPreference = $false

function Get-InstallRoots {
  param([string[]]$Extra)
  $roots = @()
  if ($Extra) { $roots += $Extra }
  $roots += @("$env:LOCALAPPDATA\Programs", $env:ProgramFiles, ${env:ProgramFiles(x86)})
  $seen = @{}
  foreach ($r in $roots) {
    if (-not $r) { continue }
    if (-not (Test-Path $r)) { continue }
    $p = (Resolve-Path $r).Path
    if (-not $seen.ContainsKey($p)) { $seen[$p] = $true; $p }
  }
}

# The app's own executable. Two rules, both learned from a real install:
#  - anything under a resources directory belongs to a bundled tool, not to the app: REDLINE ships
#    resources\vendor\PresentMon.exe, and a newest-first search chose it and read somebody else's version;
#  - the shallowest candidate wins, because the app's exe sits at the top of its own directory.
function Get-AppExe {
  param([string]$Dir)
  $all = @(Get-ChildItem $Dir -Filter *.exe -Recurse -ErrorAction SilentlyContinue |
           Where-Object { $_.Name -notlike 'Uninstall*' -and $_.Name -ne 'elevate.exe' -and $_.FullName -notmatch '\\resources\\' })
  if ($all.Count -eq 0) { return $null }
  $all | Sort-Object @{ Expression = { ($_.FullName -split '\\').Count } }, @{ Expression = { $_.Length }; Descending = $true } |
    Select-Object -First 1
}

function Get-AppLayout {
  param([string]$Dir)
  if (Test-Path (Join-Path $Dir 'resources\app.asar')) { return 'asar' }
  if (Test-Path (Join-Path $Dir 'resources\app\package.json')) { return 'unpacked' }
  return 'none'
}

# A version is the whole string, not its leading numbers. The first version of this compared only the
# numeric run, and on 2026-12-12 that made CORTEX 5.87.1-r29 and 5.87.1-r35 compare EQUAL - a proof of
# "the app came back newer" passed on a machine where nothing had updated, which is the one lie this file
# exists to prevent. Trailing ".0" segments are the only difference forgiven, because a Windows file
# version pads them; a revision suffix is identity, not padding.
function Normalize-Version([string]$s) {
  if (-not $s) { return '' }
  $t = $s.Trim().ToLower()
  $t = $t -replace '^v', ''
  $t = $t -replace '\s+', ''
  while ($t -match '\.0$') { $t = $t -replace '\.0$', '' }
  return $t
}

function Test-VersionSame([string]$a, [string]$b) {
  $na = Normalize-Version $a
  $nb = Normalize-Version $b
  if (-not $na -or -not $nb) { return $false }
  return ($na -eq $nb)
}

function Resolve-Install {
  param([Parameter(Mandatory = $true)][string]$Product, [string[]]$Roots)

  $want = $Product.ToLower()
  $roots = @(Get-InstallRoots -Extra $Roots)
  $candidates = @()
  foreach ($root in $roots) {
    foreach ($d in @(Get-ChildItem $root -Directory -ErrorAction SilentlyContinue)) {
      $leaf = $d.Name.ToLower()
      if ($leaf -eq $want -or $leaf -like "*$want*") {
        $exe = Get-AppExe $d.FullName
        if ($exe) {
          $candidates += [pscustomobject]@{ Dir = $exe.DirectoryName; Exe = $exe.FullName; Root = $root; Leaf = $d.Name }
        }
      }
    }
  }

  if ($candidates.Count -eq 0) {
    return [pscustomobject]@{
      Product = $Product; Found = $false; Dir = $null; Exe = $null; Layout = 'none'
      FileVersion = $null; ProductVersion = $null; PackagedVersion = $null; Agree = $null
      Looked = @($roots); Reason = 'no directory under an install root carries this product name'
    }
  }

  # An exact directory-name match beats a containing one, and a per-user install beats a per-machine one
  # when both exist, because that is the order a person's own install would be found in.
  $pick = $candidates | Sort-Object @{ Expression = { if ($_.Leaf.ToLower() -eq $want) { 0 } else { 1 } } },
                                     @{ Expression = { if ($_.Root -like '*LocalAppData*' -or $_.Root -like '*Programs*') { 0 } else { 1 } } } |
          Select-Object -First 1

  $vi = (Get-Item $pick.Exe).VersionInfo
  $layout = Get-AppLayout $pick.Dir
  $packaged = ''
  try {
    $out = (& node (Join-Path $PSScriptRoot 'read-installed-version.mjs') $pick.Dir 2>$null | Out-String).Trim()
    if ($LASTEXITCODE -eq 0 -and $out) { $packaged = $out }
  } catch { $packaged = '' }

  $agree = $null
  if ($packaged) { $agree = Test-VersionSame $vi.FileVersion $packaged }

  [pscustomobject]@{
    Product = $Product
    Found = $true
    Dir = $pick.Dir
    Exe = $pick.Exe
    Layout = $layout
    FileVersion = $vi.FileVersion
    ProductVersion = $vi.ProductVersion
    PackagedVersion = if ($packaged) { $packaged } else { $null }
    Agree = $agree
    Looked = @($roots)
    Reason = $null
  }
}

if ($Product) { Resolve-Install -Product $Product -Roots $Roots | ConvertTo-Json -Compress -Depth 5 }
