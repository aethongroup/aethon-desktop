# Excel, when it is installed, is the real thing: the workbook is built by Excel
# itself and saved to the one path we were given. When it is not installed this
# script says so and the agent writes the file with its own writer instead. It
# never falls back to clicking around another spreadsheet app.
param([string]$Mode = 'probe', [string]$PayloadPath = '')
$ErrorActionPreference = 'Stop'

function Out-Json($o) { $o | ConvertTo-Json -Compress -Depth 8 }

try {
  if ($Mode -eq 'probe') {
    $app = $null
    $available = $false
    $version = ''
    $errorText = ''
    try {
      $app = New-Object -ComObject Excel.Application
      $available = $true
      try { $version = [string]$app.Version } catch { $version = '' }
    } catch {
      $available = $false
      $errorText = $_.Exception.Message
    }
    if ($app) {
      try { $app.Quit() } catch { }
      try { [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($app) } catch { }
      $app = $null
      [GC]::Collect()
    }
    $reason = ''
    if (-not $available) { $reason = 'no_excel' }
    Out-Json @{ ok = $true; available = $available; version = $version; reason = $reason; error = $errorText }
    exit 0
  }

  if ($Mode -eq 'write') {
    if (-not $PayloadPath) { Out-Json @{ ok = $false; reason = 'no_payload' }; exit 0 }
    if (-not (Test-Path -LiteralPath $PayloadPath)) { Out-Json @{ ok = $false; reason = 'payload_not_found'; path = $PayloadPath }; exit 0 }
    $p = Get-Content -LiteralPath $PayloadPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if (-not $p.path) { Out-Json @{ ok = $false; reason = 'no_path' }; exit 0 }
    $target = [string]$p.path
    $dir = [System.IO.Path]::GetDirectoryName($target)
    if ($dir -and -not (Test-Path -LiteralPath $dir)) { Out-Json @{ ok = $false; reason = 'folder_not_found'; path = $dir }; exit 0 }

    $excel = $null
    $wb = $null
    try {
      $excel = New-Object -ComObject Excel.Application
      $excel.Visible = $false
      $excel.DisplayAlerts = $false
      $wb = $excel.Workbooks.Add()
      $ws = $wb.Worksheets.Item(1)
      $sheetName = [string]$p.sheetName
      if (-not $sheetName) { $sheetName = 'Sheet1' }
      try { $ws.Name = $sheetName } catch { }

      $row = 1
      if ($p.header -and $p.header.Count -gt 0) {
        for ($c = 0; $c -lt $p.header.Count; $c++) { $ws.Cells.Item(1, $c + 1).Value2 = [string]$p.header[$c] }
        $ws.Rows.Item(1).Font.Bold = $true
        $row = 2
      }
      $firstDataRow = $row
      foreach ($r in $p.rows) {
        for ($c = 0; $c -lt $r.Count; $c++) {
          $v = $r[$c]
          $num = 0.0
          $isNum = $false
          if ($v -is [string]) { $isNum = [double]::TryParse([string]$v, [ref]$num) }
          elseif ($null -ne $v) { $num = [double]$v; $isNum = $true }
          if ($isNum) { $ws.Cells.Item($row, $c + 1).Value2 = $num }
          else { $ws.Cells.Item($row, $c + 1).Value2 = [string]$v }
        }
        $row++
      }
      $lastDataRow = $row - 1
      if ($p.rtl) { try { $ws.DisplayRightToLeft = $true } catch { } }

      $chartAdded = $false
      if ($p.chart -and $lastDataRow -ge $firstDataRow) {
        $catCol = [int]$p.chart.categoryCol + 1
        $valCol = [int]$p.chart.valueCol + 1
        $catRange = $ws.Range($ws.Cells.Item($firstDataRow, $catCol), $ws.Cells.Item($lastDataRow, $catCol))
        $valRange = $ws.Range($ws.Cells.Item($firstDataRow, $valCol), $ws.Cells.Item($lastDataRow, $valCol))
        $co = $ws.ChartObjects().Add(320, 20, 400, 280)
        $ch = $co.Chart
        $ch.ChartType = 51
        $ch.SetSourceData($valRange)
        $ch.SeriesCollection(1).XValues = $catRange
        $chartTitle = [string]$p.chart.title
        if ($chartTitle) { $ch.HasTitle = $true; $ch.ChartTitle.Text = $chartTitle }
        $chartAdded = $true
      }

      $wb.SaveAs($target, 51)
      $wb.Close($false)
      $wb = $null
      $excel.Quit()
      $excel = $null
      [GC]::Collect()
      Out-Json @{ ok = $true; via = 'excel-com'; path = $target; sheet = $sheetName; rows = ($lastDataRow - $firstDataRow + 1); chart = $chartAdded }
      exit 0
    } catch {
      $msg = $_.Exception.Message
      if ($wb) { try { $wb.Close($false) } catch { } }
      if ($excel) { try { $excel.Quit() } catch { } }
      Out-Json @{ ok = $false; reason = 'excel_write_failed'; error = $msg; path = $target }
      exit 1
    }
  }

  Out-Json @{ ok = $false; reason = 'unknown_mode'; mode = $Mode }
  exit 0
} catch {
  Out-Json @{ ok = $false; reason = 'excel_script_failed'; error = $_.Exception.Message }
  exit 1
}
