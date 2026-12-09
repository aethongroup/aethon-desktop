import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
for (const k of ['a','b','c']) { await page.goto('http://localhost:8765/concepts/'+k+'.html'); await new Promise(r => setTimeout(r, 400)); await page.screenshot({ path: '/downloads/omniverse/desk-'+k+'.png' }); }
await browser.close();
