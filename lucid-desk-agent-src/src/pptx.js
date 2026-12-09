'use strict';
// A real .pptx, written here with no dependencies: the same zip and crc32 the
// spreadsheet writer uses. Arabic slides are right-aligned and RTL, because a
// deck that reads backwards is not a deck he can show anyone.
const { zip, crc32 } = require('./xlsx');

const EMU_W = 12192000;
const EMU_H = 6858000;
const INK = '1F2430';
const ACCENT = '2F6FED';
const MUTED = '5B6472';

function esc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function run(text, opts) {
  const o = opts || {};
  const rpr = '<a:rPr lang="ar-EG" sz="' + (o.size || 2000) + '"' +
    (o.bold ? ' b="1"' : '') + ' dirty="0"><a:solidFill><a:srgbClr val="' + (o.color || INK) + '"/></a:solidFill></a:rPr>';
  return '<a:r>' + rpr + '<a:t>' + esc(text) + '</a:t></a:r>';
}

function para(text, opts) {
  const o = opts || {};
  const ppr = '<a:pPr rtl="1" algn="r"' + (o.bullet ? ' marL="342900" indent="-342900"' : '') + '>' +
    (o.bullet ? '<a:buChar char="•"/>' : '<a:buNone/>') + '</a:pPr>';
  const space = o.spaceAfter ? '<a:spcAft><a:spcPts val="' + o.spaceAfter + '"/></a:spcAft>' : '';
  return '<a:p>' + ppr + space + run(text, o) + '</a:p>';
}

function shape(id, name, box, paras, opts) {
  const o = opts || {};
  return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + esc(name) + '"/>' +
    '<p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr/></p:nvSpPr>' +
    '<p:spPr><a:xfrm><a:off x="' + box.x + '" y="' + box.y + '"/><a:ext cx="' + box.cx + '" cy="' + box.cy + '"/></a:xfrm>' +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' +
    (o.fill ? '<a:solidFill><a:srgbClr val="' + o.fill + '"/></a:solidFill>' : '<a:noFill/>') +
    '<a:ln><a:noFill/></a:ln></p:spPr>' +
    '<p:txBody><a:bodyPr wrap="square" anchor="' + (o.anchor || 't') + '" rtlCol="1"><a:normAutofit/></a:bodyPr><a:lstStyle/>' +
    paras + '</p:txBody></p:sp>';
}

function slideXml(slide) {
  const s = slide || {};
  const shapes = [];
  const titleSize = s.kind === 'title' ? 4400 : 3200;
  shapes.push(shape(2, 'Title', { x: 838200, y: s.kind === 'title' ? 1900000 : 520700, cx: 10515600, cy: s.kind === 'title' ? 1600000 : 1000000 },
    para(s.title || '', { size: titleSize, bold: true, color: s.kind === 'title' ? ACCENT : INK }), { anchor: 'ctr' }));
  if (s.kind === 'title' && s.subtitle) {
    shapes.push(shape(3, 'Subtitle', { x: 838200, y: 3600000, cx: 10515600, cy: 900000 },
      para(s.subtitle, { size: 2000, color: MUTED }), { anchor: 'ctr' }));
  }
  if (s.bullets && s.bullets.length) {
    const paras = s.bullets.map((b) => para(b, { size: 2000, bullet: true, spaceAfter: 900 })).join('');
    shapes.push(shape(4, 'Body', { x: 838200, y: 1750000, cx: 10515600, cy: 4300000 }, paras, { anchor: 'ctr' }));
  } else if (s.kind === 'content') {
    shapes.push(shape(4, 'Body', { x: 838200, y: 1750000, cx: 10515600, cy: 4300000 },
      para('[محتوى السلايد]', { size: 1800, color: MUTED }), {}));
  }
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">' +
    '<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>' +
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
    shapes.join('') +
    '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
}

function rels(list) {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    list.map((r) => '<Relationship Id="' + r.id + '" Type="' + r.type + '" Target="' + r.target + '"/>').join('') +
    '</Relationships>';
}

const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function themeXml() {
  const solid = (c) => '<a:solidFill><a:schemeClr val="' + c + '"/></a:solidFill>';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="LUCID">' +
    '<a:themeElements>' +
    '<a:clrScheme name="LUCID"><a:dk1><a:srgbClr val="' + INK + '"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>' +
    '<a:dk2><a:srgbClr val="' + MUTED + '"/></a:dk2><a:lt2><a:srgbClr val="F2F4F8"/></a:lt2>' +
    '<a:accent1><a:srgbClr val="' + ACCENT + '"/></a:accent1><a:accent2><a:srgbClr val="22A06B"/></a:accent2>' +
    '<a:accent3><a:srgbClr val="E8A33D"/></a:accent3><a:accent4><a:srgbClr val="C0504D"/></a:accent4>' +
    '<a:accent5><a:srgbClr val="8064A2"/></a:accent5><a:accent6><a:srgbClr val="4BACC6"/></a:accent6>' +
    '<a:hlink><a:srgbClr val="' + ACCENT + '"/></a:hlink><a:folHlink><a:srgbClr val="8064A2"/></a:folHlink></a:clrScheme>' +
    '<a:fontScheme name="LUCID"><a:majorFont><a:latin typeface="Segoe UI"/><a:ea typeface=""/><a:cs typeface="Segoe UI"/></a:majorFont>' +
    '<a:minorFont><a:latin typeface="Segoe UI"/><a:ea typeface=""/><a:cs typeface="Segoe UI"/></a:minorFont></a:fontScheme>' +
    '<a:fmtScheme name="LUCID">' +
    '<a:fillStyleLst>' + solid('phClr') + solid('phClr') + solid('phClr') + '</a:fillStyleLst>' +
    '<a:lnStyleLst>' +
    '<a:ln w="6350">' + solid('phClr') + '</a:ln>' +
    '<a:ln w="12700">' + solid('phClr') + '</a:ln>' +
    '<a:ln w="19050">' + solid('phClr') + '</a:ln>' +
    '</a:lnStyleLst>' +
    '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>' +
    '<a:bgFillStyleLst>' + solid('phClr') + solid('phClr') + solid('phClr') + '</a:bgFillStyleLst>' +
    '</a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
}

function masterXml() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="' + NS_R + '" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">' +
    '<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>' +
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
    '</p:spTree></p:cSld>' +
    '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
    '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>' +
    '<p:txStyles><p:titleStyle><a:lvl1pPr algn="r"><a:defRPr sz="3200" b="1"/></a:lvl1pPr></p:titleStyle>' +
    '<p:bodyStyle><a:lvl1pPr algn="r"><a:defRPr sz="2000"/></a:lvl1pPr></p:bodyStyle>' +
    '<p:otherStyle><a:lvl1pPr algn="r"><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles>' +
    '</p:sldMaster>';
}

function layoutXml() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="' + NS_R + '" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">' +
    '<p:cSld name="Blank"><p:spTree>' +
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' +
    '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
}

function presentationXml(count) {
  let ids = '';
  for (let i = 0; i < count; i++) ids += '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 2) + '"/>';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="' + NS_R + '" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" saveSubsetFonts="1">' +
    '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>' +
    '<p:sldIdLst>' + ids + '</p:sldIdLst>' +
    '<p:sldSz cx="' + EMU_W + '" cy="' + EMU_H + '"/>' +
    '<p:notesSz cx="6858000" cy="9144000"/>' +
    '</p:presentation>';
}

const CT_SLIDE = 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml';
const CT_MASTER = 'application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml';
const CT_LAYOUT = 'application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml';
const CT_PRES = 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml';
const RT_SLIDE = NS_R + '/slide';
const RT_MASTER = NS_R + '/slideMaster';
const RT_LAYOUT = NS_R + '/slideLayout';
const RT_THEME = NS_R + '/theme';
const RT_PRES = NS_R + '/officeDocument';

function build(deck) {
  const d = deck || {};
  const slides = (d.slides || []).slice();
  if (!slides.length) throw new Error('a deck needs at least one slide');
  const files = [];

  let overrides = '';
  let contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/ppt/presentation.xml" ContentType="' + CT_PRES + '"/>' +
    '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="' + CT_MASTER + '"/>' +
    '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="' + CT_LAYOUT + '"/>' +
    '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>';

  files.push(['[Content_Types].xml', '']);
  files.push(['_rels/.rels', rels([{ id: 'rId1', type: RT_PRES, target: 'ppt/presentation.xml' }])]);
  files.push(['ppt/presentation.xml', presentationXml(slides.length)]);

  let presRels = [{ id: 'rId1', type: RT_MASTER, target: 'slideMasters/slideMaster1.xml' }];
  slides.forEach((s, i) => {
    const n = i + 1;
    files.push(['ppt/slides/slide' + n + '.xml', slideXml(s)]);
    files.push(['ppt/slides/_rels/slide' + n + '.xml.rels', rels([{ id: 'rId1', type: RT_LAYOUT, target: '../slideLayouts/slideLayout1.xml' }])]);
    presRels.push({ id: 'rId' + (n + 1), type: RT_SLIDE, target: 'slides/slide' + n + '.xml' });
    overrides += '<Override PartName="/ppt/slides/slide' + n + '.xml" ContentType="' + CT_SLIDE + '"/>';
  });
  files.push(['ppt/_rels/presentation.xml.rels', rels(presRels)]);
  files.push(['ppt/slideMasters/slideMaster1.xml', masterXml()]);
  files.push(['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([
    { id: 'rId1', type: RT_LAYOUT, target: '../slideLayouts/slideLayout1.xml' },
    { id: 'rId2', type: RT_THEME, target: '../theme/theme1.xml' }
  ])]);
  files.push(['ppt/slideLayouts/slideLayout1.xml', layoutXml()]);
  files.push(['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([
    { id: 'rId1', type: RT_MASTER, target: '../slideMasters/slideMaster1.xml' }
  ])]);
  files.push(['ppt/theme/theme1.xml', themeXml()]);

  contentTypes += overrides + '</Types>';
  files[0][1] = contentTypes;

  const seen = new Set();
  const entries = files.map(([name, text]) => {
    if (seen.has(name)) throw new Error('duplicate part: ' + name);
    seen.add(name);
    return { name, data: Buffer.from(String(text), 'utf8') };
  });
  return zip(entries);
}

module.exports = { build, slideXml, esc, zip, crc32 };
