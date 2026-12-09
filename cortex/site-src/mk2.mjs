import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 512, height: 512 });
await p.goto('file:///tmp/omni/public/icon.svg'); await p.screenshot({ path: 'public/icon-splash.png', omitBackground: true }); await b.close();
