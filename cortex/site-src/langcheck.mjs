import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'new',
  args:['--no-sandbox','--disable-dev-shm-usage'] });
const p = await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; CPH2451) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36');
const snap = () => p.evaluate(()=>({
  lang: document.documentElement.lang, dir: document.documentElement.dir || getComputedStyle(document.documentElement).direction,
  title: (document.querySelector('#tb-title')||{}).textContent?.trim() || null,
  tiles: [...document.querySelectorAll('.app-icon')].slice(0,10).map(e=>e.textContent.trim()),
  signin: [...document.querySelectorAll('button,.cta')].map(e=>e.textContent.trim()).filter(t=>t&&t.length<24).slice(0,6),
  settings: null
}));
async function load(){ await p.goto('https://cortex-datum.pages.dev/', {waitUntil:'domcontentloaded', timeout:60000}); await new Promise(r=>setTimeout(r,3000)); }
async function pick(code){
  await p.click('#hs-lang'); await new Promise(r=>setTimeout(r,900));
  const sel = `[data-lang="${code}"]`;
  await p.waitForSelector(sel,{timeout:8000});
  await Promise.all([ p.waitForNavigation({waitUntil:'domcontentloaded',timeout:60000}).catch(()=>null), p.click(sel) ]);
  await new Promise(r=>setTimeout(r,3500));
}
await load();
const en0 = await snap();
await pick('he');
const he = await snap();
await p.screenshot({path:'/downloads/cortex-lang-switch-he-390.png'});
await pick('en');
const en1 = await snap();
await p.screenshot({path:'/downloads/cortex-lang-switch-en-back-390.png'});
const same = (a,c)=>JSON.stringify(a)===JSON.stringify(c);
console.log(JSON.stringify({
  en0, he, en1,
  he_changed: !same(en0.tiles, he.tiles),
  back_to_english: same(en0.tiles, en1.tiles),
  he_dir_rtl: he.dir === 'rtl', he_lang: he.lang, back_lang: en1.lang, back_dir: en1.dir,
  still_english_in_he: he.tiles.filter(t=>/^[\x00-\x7F]+$/.test(t))
}, null, 1));
await b.close();
