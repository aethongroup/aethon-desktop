'use strict';
// A real .xlsx, written here, with no dependency and no Office installed.
//
// Why this exists: when Excel is on the machine LUCID drives it through COM, but
// a machine without Office still has to get a real spreadsheet with real values
// and a real chart. Generating the file gives that on every machine, and it
// cannot corrupt a file he already has.
const zlib = require('zlib');

// ---------- zip container ----------

let CRC_TABLE = null;
function crcTable() {
  if (CRC_TABLE) return CRC_TABLE;
  CRC_TABLE = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    CRC_TABLE[n] = c;
  }
  return CRC_TABLE;
}

function crc32(buf) {
  const t = crcTable();
  let c = 0 ^ -1;
  for (let i = 0; i < buf.length; i++) c = (c >>> 8) ^ t[(c ^ buf[i]) & 0xFF];
  return (c ^ -1) >>> 0;
}

function zip(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const nameBuf = Buffer.from(f.name, 'utf8');
    const data = Buffer.isBuffer(f.data) ? f.data : Buffer.from(String(f.data), 'utf8');
    const crc = crc32(data);
    const deflated = zlib.deflateRawSync(data);
    const useDeflate = deflated.length < data.length;
    const body = useDeflate ? deflated : data;
    const method = useDeflate ? 8 : 0;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);      // UTF-8 names
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, nameBuf, body);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(body.length, 20);
    cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([cd, nameBuf]));

    offset += local.length + nameBuf.length + body.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([Buffer.concat(chunks), centralBuf, end]);
}

// ---------- spreadsheet parts ----------

function colName(i) {
  let n = i;
  let s = '';
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // control characters are not legal in XML 1.0 and make Excel refuse the file
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

function cellXml(ref, value, styleId) {
  const s = styleId ? ' s="' + styleId + '"' : '';
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number' && Number.isFinite(value)) {
    return '<c r="' + ref + '"' + s + '><v>' + value + '</v></c>';
  }
  return '<c r="' + ref + '"' + s + ' t="inlineStr"><is><t xml:space="preserve">' + esc(value) + '</t></is></c>';
}

function sheetXml(table) {
  const rows = [];
  let r = 1;
  if (table.header && table.header.length) {
    const cells = table.header.map((h, i) => cellXml(colName(i) + r, h, 1)).join('');
    rows.push('<row r="' + r + '">' + cells + '</row>');
    r += 1;
  }
  for (const row of table.rows) {
    const cells = row.map((v, i) => cellXml(colName(i) + r, v, 0)).join('');
    rows.push('<row r="' + r + '">' + cells + '</row>');
    r += 1;
  }
  const rtl = table.rtl ? ' rightToLeft="1"' : '';
  const drawing = table.chart ? '<drawing r:id="rId1"/>' : '';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheetViews><sheetView workbookViewId="0"' + rtl + '/></sheetViews>' +
    '<sheetData>' + rows.join('') + '</sheetData>' +
    drawing +
    '</worksheet>';
}

// A sheet name in a chart reference must be quoted, and an Arabic name is not
// optional there: an unquoted 'المصاريف!$B$2:$B$5' resolves to nothing and the
// chart comes out with axes and no bars.
function sq(name) {
  return "'" + String(name).replace(/'/g, "''") + "'";
}

// A chart that carries only a range reference can draw as axes with no bars in
// some readers. Writing the cached points alongside the reference is what Excel
// itself does, and it makes the chart draw everywhere.
function cellText(row, col) {
  const v = row[col];
  return v === null || v === undefined ? '' : String(v);
}

function strCache(table, col, headerRow) {
  if (headerRow) {
    return '<c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>' +
      esc(cellText(table.header || [], col)) + '</c:v></c:pt></c:strCache>';
  }
  let pts = '';
  table.rows.forEach(function (row, i) {
    pts += '<c:pt idx="' + i + '"><c:v>' + esc(cellText(row, col)) + '</c:v></c:pt>';
  });
  return '<c:strCache><c:ptCount val="' + table.rows.length + '"/>' + pts + '</c:strCache>';
}

function numCache(table, col) {
  let pts = '';
  table.rows.forEach(function (row, i) {
    const n = Number(row[col]);
    pts += '<c:pt idx="' + i + '"><c:v>' + (Number.isFinite(n) ? n : 0) + '</c:v></c:pt>';
  });
  return '<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="' + table.rows.length + '"/>' + pts + '</c:numCache>';
}

// Chart text has to carry its own colour and the series has to carry its own
// fill. A chart written without them is valid XML that some readers draw as a
// frame with axes and nothing inside, which is the same as no chart at all.
const CHART_INK = '333333';
const CHART_BAR = '2F6FED';
const CHART_GRID = 'D9D9D9';

function txPr(size) {
  return '<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="' + (size || 900) + '">' +
    '<a:solidFill><a:srgbClr val="' + CHART_INK + '"/></a:solidFill>' +
    '</a:defRPr></a:pPr><a:endParaRPr lang="ar-EG"/></a:p></c:txPr>';
}

function axisLine() {
  return '<c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="' + CHART_GRID + '"/></a:solidFill></a:ln></c:spPr>';
}

function chartXml(table) {
  const c = table.chart;
  const headerOffset = table.header && table.header.length ? 1 : 0;
  const firstRow = 1 + headerOffset;
  const lastRow = firstRow + table.rows.length - 1;
  const catIdx = c.categoryCol || 0;
  const valIdx = c.valueCol === undefined ? 1 : c.valueCol;
  const catCol = colName(catIdx);
  const valCol = colName(valIdx);
  const title = c.title || (table.header && table.header[valIdx]) || '';
  const seriesTitle = headerOffset
    ? '<c:tx><c:strRef><c:f>' + sq(table.sheetName) + '!$' + valCol + '$1</c:f>' + strCache(table, valIdx, 1) + '</c:strRef></c:tx>'
    : '';
  const serSpPr = '<c:spPr><a:solidFill><a:srgbClr val="' + CHART_BAR + '"/></a:solidFill>' +
    '<a:ln><a:noFill/></a:ln></c:spPr>';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<c:roundedCorners val="0"/>' +
    '<c:chart>' +
    (title
      ? '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"><a:solidFill><a:srgbClr val="' + CHART_INK + '"/></a:solidFill></a:defRPr></a:pPr><a:r><a:rPr lang="ar-EG" sz="1200" b="1"><a:solidFill><a:srgbClr val="' + CHART_INK + '"/></a:solidFill></a:rPr><a:t>' + esc(title) + '</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>'
      : '<c:autoTitleDeleted val="1"/>') +
    '<c:plotArea><c:layout/>' +
    '<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>' +
    '<c:ser><c:idx val="0"/><c:order val="0"/>' + seriesTitle + serSpPr +
    '<c:invertIfNegative val="0"/>' +
    '<c:cat><c:strRef><c:f>' + sq(table.sheetName) + '!$' + catCol + '$' + firstRow + ':$' + catCol + '$' + lastRow + '</c:f>' + strCache(table, catIdx, firstRow) + '</c:strRef></c:cat>' +
    '<c:val><c:numRef><c:f>' + sq(table.sheetName) + '!$' + valCol + '$' + firstRow + ':$' + valCol + '$' + lastRow + '</c:f>' + numCache(table, valIdx) + '</c:numRef></c:val>' +
    '</c:ser>' +
    '<c:gapWidth val="60"/><c:overlap val="-10"/>' +
    '<c:axId val="111111111"/><c:axId val="222222222"/></c:barChart>' +
    '<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/>' +
    '<c:tickLblPos val="nextTo"/>' + axisLine() + txPr(900) +
    '<c:crossAx val="222222222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>' +
    '<c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/>' +
    '<c:majorGridlines><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="' + CHART_GRID + '"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>' +
    '<c:numFmt formatCode="General" sourceLinked="1"/>' +
    '<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>' +
    axisLine() + txPr(900) +
    '<c:crossAx val="111111111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>' +
    '</c:plotArea><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>' +
    '<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900"><a:solidFill><a:srgbClr val="' + CHART_INK + '"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="ar-EG"/></a:p></c:txPr>' +
    '</c:chartSpace>';
}

function drawingXml() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
    '<xdr:twoCellAnchor>' +
    '<xdr:from><xdr:col>4</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>' +
    '<xdr:to><xdr:col>11</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>18</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>' +
    '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Chart 1"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>' +
    '<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>' +
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">' +
    '<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/>' +
    '</a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>';
}

const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  '</styleSheet>';

function build(table) {
  const t = Object.assign({ sheetName: 'Sheet1', header: null, rows: [], chart: null, rtl: false }, table || {});
  const hasChart = Boolean(t.chart);
  const files = [
    {
      name: '[Content_Types].xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        (hasChart ? '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>' : '') +
        (hasChart ? '<Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>' : '') +
        '</Types>'
    },
    {
      name: '_rels/.rels',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>'
    },
    {
      name: 'xl/workbook.xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="' + esc(t.sheetName) + '" sheetId="1" r:id="rId1"/></sheets></workbook>'
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '</Relationships>'
    },
    { name: 'xl/styles.xml', data: STYLES },
    { name: 'xl/worksheets/sheet1.xml', data: sheetXml(t) }
  ];
  if (hasChart) {
    files.push({
      name: 'xl/worksheets/_rels/sheet1.xml.rels',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>' +
        '</Relationships>'
    });
    files.push({ name: 'xl/drawings/drawing1.xml', data: drawingXml() });
    files.push({
      name: 'xl/drawings/_rels/drawing1.xml.rels',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart1.xml"/>' +
        '</Relationships>'
    });
    files.push({ name: 'xl/charts/chart1.xml', data: chartXml(t) });
  }
  return zip(files);
}

module.exports = { build, zip, crc32, colName, esc, sheetXml, chartXml, sq, strCache, numCache };
