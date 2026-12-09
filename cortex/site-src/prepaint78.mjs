import puppeteer from 'puppeteer-core';
const wait = ms => new Promise(r => setTimeout(r, ms));
const base = process.argv[2] || 'http://localhost:8765/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox','--disable-gpu'] });
let fails = 0; const ok = (n, c, x='') => { console.log((c?' ok  ':' FAIL ')+n, c?'':x); if(!c) fails++; };
async function run(theme, wall, lang, label){
  const ctx = await b.createBrowserContext(); const p = await ctx.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
  await p.evaluateOnNewDocument((th, w, l) => {
    if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded','1'); localStorage.setItem('omni.theme', JSON.stringify(th)); localStorage.setItem('omni.wallpaper', JSON.stringify(w)); localStorage.setItem('omni.lang', l); localStorage.setItem('omni.welcome','1'); localStorage.setItem('aethon_splash_i','0'); }
    if (sessionStorage.getItem('rec')) {
      window.__frames = [];
      const tick = () => { const b = document.body; if (b) { const wp = document.getElementById('wp'); window.__frames.push({ t: Math.round(performance.now()), th: b.dataset.theme || null, wl: b.dataset.wallpaper || null, ac: document.documentElement.style.getPropertyValue('--accent') || null, wp: wp ? wp.style.background.length : 0, bg: getComputedStyle(b).backgroundColor }); } else window.__frames.push({ nobody: 1 }); if (window.__frames.length < 120) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }
  }, theme, wall, lang);
  await p.goto(base, { waitUntil:'networkidle2' }); await wait(1500);       // warm: app writes the wallpaper cache
  await p.evaluate(() => sessionStorage.setItem('rec','1'));
  await p.goto(base, { waitUntil:'domcontentloaded' }); await wait(2500);   // cold: record every frame
  const fr = await p.evaluate(() => window.__frames);
  const real = fr.filter(f => !f.nobody);
  const first = real[0];
  const exp = await p.evaluate(() => ({ th: document.body.dataset.theme, ac: document.documentElement.style.getPropertyValue('--accent'), wl: document.body.dataset.wallpaper, wp: document.getElementById('wp') ? document.getElementById('wp').style.background.length : 0, bg: getComputedStyle(document.body).backgroundColor }));
  console.log(label, 'frames', fr.length, 'first', JSON.stringify(first), 'final', JSON.stringify(exp));
  ok(label+': frame 1 theme', first && first.th === theme, JSON.stringify(first));
  ok(label+': frame 1 accent', first && first.ac === exp.ac && !!exp.ac, JSON.stringify(first));
  ok(label+': frame 1 wallpaper id', first && first.wl === wall);
  ok(label+': frame 1 wallpaper layer matches final', first && first.wp === exp.wp && (exp.wp>0 || /aurora|deep|dune/.test(wall)), JSON.stringify(first)+JSON.stringify(exp));
  ok(label+': frame 1 background colour = final', first && first.bg === exp.bg, first && first.bg + ' vs ' + exp.bg);
  ok(label+': every frame same theme/accent/wallpaper', real.every(f => f.th===theme && f.ac===exp.ac && f.wl===wall && f.wp===exp.wp), JSON.stringify(real.find(f => !(f.th===theme && f.ac===exp.ac && f.wl===wall && f.wp===exp.wp))));
  ok(label+': no page errors', errs.length===0, errs.join('|'));
  await ctx.close();
}
await run('arctic','mesh-lagoon','en','arctic+mesh');
await run('arctic','aurora','ar','arctic+aurora ar');
await run('frost','deep','en','frost+deep');
await run('neon','mesh-ember','en','neon+ember');
await b.close(); console.log(fails?'FAILS '+fails:'ALL PASS');
