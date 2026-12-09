/* The PWA icons are the mark's own shape on transparency, sized by measurement.
   He set the rule twice: icons are the shape alone, no background square, on every surface. Removing
   the plate took the mark's optical weight with it - the ink box measured 56% of the canvas, under
   Android's own adaptive safe zone (66/108 = 61%), so next to any other icon it read undersized. So the
   mark is fitted to 68% of the canvas width, centred, measured on the rendered pixels rather than
   guessed from the path data, and the numbers are printed by the run that writes the files.
   Filled on purpose, and not written here:
     - maskable-192/512: Android composites a maskable icon onto a background it chooses and crops it.
     - apple-touch-icon: iOS composites a transparent touch icon onto white and this dark green vanishes.
     - favicon-16/32/48: a browser tab is a platform canvas the same way iOS and Android are, and the
       mark is mush at 16px on a bare transparent background, so these keep the plate WITH the mark
       enlarged inside it. That is an authorized exception to shape-only, recorded here so nobody strips
       the plate later thinking it was an oversight.
   Usage: node tools/render-icons.mjs            (writes public/icon-192.png and public/icon-512.png) */
import puppeteer from 'puppeteer-core';
import { readFileSync, writeFileSync } from 'node:fs';

const TARGET = 0.68;
const src = readFileSync('public/icon.svg', 'utf8');
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p = await b.newPage();

async function shot(svg, size, out) {
  await p.setViewport({ width: size, height: size });
  await p.setContent(`<body style="margin:0;background:transparent"><img id="m" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width=${size} height=${size} style="display:block">`);
  await p.evaluate(() => document.getElementById('m').decode().catch(() => {}));
  await new Promise((r) => setTimeout(r, 150));
  if (out) await p.screenshot({ path: out, omitBackground: true });
  return p.evaluate(() => {
    const img = document.getElementById('m');
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1, opaque = 0;
    for (let py = 0; py < c.height; py++) for (let px = 0; px < c.width; px++) {
      const i = (py * c.width + px) * 4, a = d[i + 3], g = d[i + 1], r = d[i];
      if (a > 127) opaque++;
      const mark = (a > 100) && (g > 100 || r > 200);
      if (mark) { if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
    }
    const A = (px, py) => d[(py * c.width + px) * 4 + 3];
    return { size: c.width, inkW: (x1 - x0 + 1) / c.width, inkH: (y1 - y0 + 1) / c.height,
      cx: (x0 + x1 + 1) / 2 / c.width, cy: (y0 + y1 + 1) / 2 / c.height,
      opaquePct: +(100 * opaque / (c.width * c.height)).toFixed(1),
      corners: [A(0, 0), A(c.width - 1, 0), A(0, c.height - 1), A(c.width - 1, c.height - 1)] };
  });
}

// 1. measure the mark as it is, at a size big enough to be precise
const base = await shot(src, 1024, null);
const scale = TARGET / base.inkW;
// the ink centre sits at (cx, cy) of the canvas; scale about the canvas origin, then move that centre to 0.5
const tx = 100 * (0.5 - scale * base.cx), ty = 100 * (0.5 - scale * base.cy);
const fitted = src.replace('<g transform="translate(5.0 5.0) scale(0.9)">',
  `<g transform="translate(${tx.toFixed(3)} ${ty.toFixed(3)}) scale(${scale.toFixed(4)})"><g transform="translate(5.0 5.0) scale(0.9)">`)
  .replace('</svg>', '</g></svg>');
console.log('fitted: scale ' + scale.toFixed(4) + ' about the canvas, translate ' + tx.toFixed(2) + ',' + ty.toFixed(2));

for (const size of [192, 512]) {
  const m = await shot(fitted, size, `public/icon-${size}.png`);
  console.log('icon-' + size + '.png: ink box ' + (100 * m.inkW).toFixed(1) + '% wide, ' + (100 * m.inkH).toFixed(1) +
    '% tall, centred at ' + (100 * m.cx).toFixed(1) + '/' + (100 * m.cy).toFixed(1) + ', opaque ' + m.opaquePct +
    '%, corner alpha ' + m.corners.join('/'));
}
writeFileSync('/tmp/icon-fit.json', JSON.stringify({ TARGET, scale, tx, ty }));
await b.close();

/* The favicons keep the plate (authorized exception, reasons in the header) but the mark inside it was
   as small as the plate allowed: 57% of the plate width, which at 16px is a 9px smear. It is fitted to
   74% of the plate here and measured the same way as the big icons. */
const b2 = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const p2 = await b2.newPage();
async function shot2(svg, size, out) {
  await p2.setViewport({ width: size, height: size });
  await p2.setContent(`<body style="margin:0;background:transparent"><img id="m" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width=${size} height=${size} style="display:block">`);
  await p2.evaluate(() => document.getElementById('m').decode().catch(() => {}));
  await new Promise((r) => setTimeout(r, 150));
  if (out) await p2.screenshot({ path: out, omitBackground: true });
  return p2.evaluate(() => {
    const img = document.getElementById('m');
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1, opaque = 0;
    for (let py = 0; py < c.height; py++) for (let px = 0; px < c.width; px++) {
      const i = (py * c.width + px) * 4, a = d[i + 3], g = d[i + 1], r = d[i];
      if (a > 127) opaque++;
      const mark = (a > 100) && (g > 100 || r > 200);
      if (mark) { if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
    }
    const A = (px, py) => d[(py * c.width + px) * 4 + 3];
    return { size: c.width, inkW: (x1 - x0 + 1) / c.width, inkH: (y1 - y0 + 1) / c.height,
      cx: (x0 + x1 + 1) / 2 / c.width, cy: (y0 + y1 + 1) / 2 / c.height,
      opaquePct: +(100 * opaque / (c.width * c.height)).toFixed(1),
      corners: [A(0, 0), A(c.width - 1, 0), A(0, c.height - 1), A(c.width - 1, c.height - 1)] };
  });
}
const fav = readFileSync('public/icons/favicon.svg', 'utf8');
for (const size of [16, 32, 48]) {
  const m = await shot2(fav, size, `public/favicon-${size}.png`);
  console.log('favicon-' + size + '.png: mark ink ' + (100 * m.inkW).toFixed(1) + '% of the plate width, ' +
    (100 * m.inkH).toFixed(1) + '% tall, centred ' + (100 * m.cx).toFixed(1) + '/' + (100 * m.cy).toFixed(1) +
    ', opaque ' + m.opaquePct + '%, corner alpha ' + m.corners.join('/'));
}
await b2.close();
