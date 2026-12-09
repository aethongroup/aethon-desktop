// Bakes the wallpaper blobs' blur once into an alpha mask, so no filter runs at runtime.
//
// body::before and body::after are two 70vmax circles with `filter: blur(80px)` and a transform
// drift. Two full-screen blurred layers that scale-animate re-rasterize continuously: measured at
// 1375 ms of raster for one full composite on a software rasterizer, and 643 ms once the blur is
// painted from this mask instead (see the note in app.css). The mask carries alpha only, so the
// theme colour still comes from --blob1/--blob2 and one asset serves every theme.
//
// Run by hand, not in CI: the PNG is committed. Re-run it whenever the disc size or blur radius in
// app.css changes - the script refuses to bake if those numbers are not what it expects.
import fs from 'fs';
import puppeteer from 'puppeteer-core';

const CSS = new URL('../public/app.css', import.meta.url);
const OUT = new URL('../public/wall-blur.png', import.meta.url);
const css = fs.readFileSync(CSS, 'utf8');
for (const need of ['filter: blur(80px)', 'width: 70vmax', 'height: 70vmax'])
  if (!css.includes(need)) {
    console.error(`bake-wall-blur: app.css no longer contains "${need}", so a mask baked now would not match the rule that paints it`);
    process.exit(1);
  }

const DISC = 640;                       // 70vmax at the 915 px design height
const BLUR = 80;
const BLEED = 3 * BLUR;                 // a Gaussian is invisible past ~3 sigma
const BOX = DISC + 2 * BLEED;
const SCALE = 0.5;                      // 1120 CSS px -> 560 px asset; the ramp survives 2x upscaling

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  defaultViewport: { width: BOX, height: BOX, deviceScaleFactor: SCALE },
});
const page = await browser.newPage();
await page.setContent(`<style>
  html,body{margin:0;background:transparent;overflow:hidden}
  #d{position:absolute;left:${BLEED}px;top:${BLEED}px;width:${DISC}px;height:${DISC}px;
     border-radius:50%;background:#fff;filter:blur(${BLUR}px)}
</style><div id=d></div>`);
await new Promise((r) => setTimeout(r, 300));
const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: BOX, height: BOX }, encoding: 'binary' });
fs.writeFileSync(OUT, png);

// Self-check in the same browser: the alpha must be solid in the core and gone at the corners, or
// the file on disk is not the shape the rule needs.
const probe = await page.evaluate(async (b64) => {
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const at = (x, y) => g.getImageData(Math.round(x), Math.round(y), 1, 1).data[3];
  const w = img.width, h = img.height;
  return { w, h, core: at(w / 2, h / 2), corner: at(2, 2), edge: at(w / 2, h / 2 - w * 0.25) };
}, Buffer.from(png).toString('base64'));
await browser.close();

console.log(`bake-wall-blur: ${OUT.pathname.split('/').pop()} ${probe.w}x${probe.h} ${png.length} bytes  alpha core=${probe.core} quarter=${probe.edge} corner=${probe.corner}`);
if (probe.core < 250 || probe.corner > 2 || probe.edge > 250) {
  console.error('bake-wall-blur: the baked mask does not look like a blurred disc (core must be opaque, corner transparent, the quarter point already falling off)');
  process.exit(1);
}
