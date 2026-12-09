import puppeteer from 'puppeteer-core';
const url = process.argv[2], dir = process.argv[3];
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu','--use-gl=swiftshader','--enable-unsafe-swiftshader','--hide-scrollbars'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
const page = await browser.newPage();
await page.setViewport({ width: 360, height: 780, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errors = []; page.on('pageerror', e => errors.push(e.message));
const px = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
await page.evaluateOnNewDocument((px) => {
  const names = ['Camera','Chrome','Gallery','Messages','Phone','Maps','WhatsApp','Settings','YouTube','Clock','Calculator','Files','Music','Notes'];
  window.__log = []; let vol = 40, fl = false;
  const notifs = [{key:'k1',package:'com.x.whatsapp',app:'WhatsApp',title:'Sara',text:'Are you coming tonight?',time:Date.now()-120000,ongoing:false,clearable:true,hasIntent:true},{key:'k2',package:'com.x.whatsapp',app:'WhatsApp',title:'Group',text:'3 new messages',time:Date.now()-600000,ongoing:false,clearable:true,hasIntent:true},{key:'k3',package:'com.x.gmail',app:'Gmail',title:'Invoice',text:'Your invoice is ready',time:Date.now()-3600000,ongoing:false,clearable:true,hasIntent:true}];
  const tree = { '': [{name:'DCIM',dir:true,size:0,modified:1},{name:'Download',dir:true,size:0,modified:1},{name:'notes.txt',dir:false,size:2048,modified:1}], '/storage/emulated/0/DCIM': [{name:'Camera',dir:true,size:0,modified:1},{name:'photo.jpg',dir:false,size:3145728,modified:1}] };
  window.OmniNative = { version: () => '1.6.0', listApps: () => JSON.stringify(names.map((n) => ({ package: 'com.x.' + n.toLowerCase(), label: n, system: false }))), getIcon: (p) => '', isLauncher: () => true, openHomeSettings: () => true, uninstall: p => window.__log.push('un:' + p), launch: p => window.__log.push('launch:' + p), appInfo: p => window.__log.push('info:' + p), openSettings: () => 1,
    hasAllFilesAccess: () => true, requestAllFilesAccess: () => true, storageRoot: () => '/storage/emulated/0', listDir: p => JSON.stringify(tree[p] || []), setImmersive: b => window.__log.push('imm:' + b),
    getVolume: s => JSON.stringify({ stream: s, level: vol, max: 100, percent: vol }), setVolume: (s, p) => { vol = p; window.__log.push('vol:' + p); return true; },
    getBrightness: () => 60, setBrightness: v => { window.__log.push('bri:' + v); return 'system'; }, canWriteSettings: () => true, requestWriteSettings: () => 1,
    setFlashlight: b => { fl = b; window.__log.push('fl:' + b); }, isFlashlightOn: () => fl, getBattery: () => JSON.stringify({ percent: 78, charging: true }), isWifiEnabled: () => true, openPanel: n => window.__log.push('panel:' + n),
    hasNotificationAccess: () => true, requestNotificationAccess: () => 1, listNotifications: () => JSON.stringify(notifs), openNotification: k => window.__log.push('open:' + k), dismissNotification: k => window.__log.push('dis:' + k), dismissAllNotifications: () => window.__log.push('disall') };
}, px);
await page.goto(url + '?launcher=1', { waitUntil: 'networkidle2' });
await wait(3000);
const res = {};
res.imm = await page.evaluate(() => window.__log.includes('imm:true'));
res.dock = await page.evaluate(() => { const d = document.querySelector('.os-dock').getBoundingClientRect(); return { l: d.left, r: d.right, w: innerWidth, icons: document.querySelectorAll('.os-dock .app-icon').length }; });
res.topPad = await page.evaluate(() => getComputedStyle(document.getElementById('topbar')).paddingTop);
// drawer: no focus
await page.evaluate(() => document.dispatchEvent(new CustomEvent('omni:start'))); await wait(500);
res.drawerFocused = await page.evaluate(() => document.activeElement && document.activeElement.id === 'sm-q');
await page.screenshot({ path: `${dir}/v15-drawer.png` });
await page.evaluate(() => document.dispatchEvent(new CustomEvent('omni:start'))); await wait(300);
// pin an app: long-press via sheet
await page.evaluate(() => { document.querySelector('#home-native .app-icon.native[data-pkg="com.x.maps"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }); await wait(700);
await page.evaluate(() => document.querySelector('.nt-sheet [data-a=pin]').click()); await wait(300);
await page.evaluate(() => { document.querySelector('#home-native .app-icon.native[data-pkg="com.x.camera"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }); await wait(700);
await page.evaluate(() => document.querySelector('.nt-sheet [data-a=pin]').click()); await wait(400);
res.pins1 = await page.evaluate(() => [...document.querySelectorAll('#home-pins .app-icon')].map(x => x.dataset.pkg));
// drag camera over maps (second to first)
const box = async (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
await page.evaluate(() => document.querySelector('#home-pins').scrollIntoView({ block: 'center' })); await wait(200);
const [ax, ay] = await box('#home-pins [data-pkg="com.x.camera"]'); const [bx, by] = await box('#home-pins [data-pkg="com.x.maps"]');
await page.mouse.move(ax, ay); await page.mouse.down(); await wait(600); await page.mouse.move((ax + bx) / 2, by, { steps: 5 }); await page.mouse.move(bx - 8, by, { steps: 5 }); await page.mouse.up(); await wait(300);
res.pins2 = await page.evaluate(() => JSON.parse(localStorage.getItem('omni:pinned')));
await page.screenshot({ path: `${dir}/v15-home-pins.png` });
// shade via swipe simulation (touch events)
await page.evaluate(() => { const mk = (type, y) => document.dispatchEvent(new TouchEvent(type, { touches: type === 'touchend' ? [] : [new Touch({ identifier: 1, target: document.body, clientX: 180, clientY: y })], bubbles: true })); mk('touchstart', 8); mk('touchmove', 40); mk('touchmove', 120); mk('touchend', 120); });
await wait(900);
res.shadeOpen = await page.evaluate(() => document.getElementById('shade').classList.contains('open'));
await page.screenshot({ path: `${dir}/v15-shade.png` });
await page.evaluate(() => { const i = document.querySelector('.qs-slider[data-s=vol] input'); i.value = 70; i.dispatchEvent(new Event('input')); }); await wait(300);
await page.evaluate(() => document.querySelector('[data-q=flash]').click());
await page.screenshot({ path: `${dir}/v15-shade-vol.png` });
await page.evaluate(() => document.getElementById('sh-close').click()); await wait(600);
// volume panel styles + hardware event
for (const st of ['pill', 'side', 'ring']) { await page.evaluate((s) => { localStorage.setItem('omni.volstyle', JSON.stringify(s)); window.dispatchEvent(new CustomEvent('omni-volume', { detail: { stream: 'music', level: 55, max: 100, percent: 55 } })); }, st); await wait(500); await page.screenshot({ path: `${dir}/v15-vol-${st}.png` }); await wait(2000); }
// files
await page.evaluate(() => window.__omni.wm.openApp('files')); await wait(500);
await page.evaluate(() => document.querySelector('[data-mode=device]').click()); await wait(1200);
res.devRows = await page.evaluate(() => document.querySelectorAll('.f-row[data-i]').length);
await page.screenshot({ path: `${dir}/v15-files.png` });
// themes
for (const th of ['neon', 'sakura', 'frost']) { await page.evaluate((x) => { localStorage.setItem('omni.theme', JSON.stringify(x)); localStorage.setItem('omni.accent', '""'); document.dispatchEvent(new CustomEvent('omni:theme')); document.getElementById('tb-home').click(); }, th); await wait(700); await page.screenshot({ path: `${dir}/v15-theme-${th}.png` }); }
res.log = await page.evaluate(() => window.__log);
console.log(JSON.stringify({ errors, res }));
await browser.close();
