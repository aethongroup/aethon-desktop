const puppeteer = require('puppeteer');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto('file:///tmp/eon/web/public/index.html', { waitUntil: 'networkidle2' }).catch(e => console.log('goto:', e.message));
  await new Promise(r => setTimeout(r, 2500));
  const dump = async (tag) => {
    const rows = await p.evaluate(() => {
      const out = [];
      document.querySelectorAll('button,[role=button],input[type=submit],a.btn,.btn').forEach((el) => {
        const r = el.getBoundingClientRect();
        out.push({ tag: el.tagName.toLowerCase(), id: el.id || '', cls: String(el.className||'').slice(0,20),
          role: el.getAttribute('role') || '', aria: el.getAttribute('aria-label') || '',
          text: (el.innerText || el.value || '').trim().slice(0, 40), visible: r.width > 0 && r.height > 0 });
      });
      return out;
    });
    console.log('== ' + tag + ': ' + rows.length + ' candidates');
    for (const r of rows) console.log(JSON.stringify(r));
  };
  await dump('home');
  const opened = await p.evaluate(() => {
    const b = [...document.querySelectorAll('button,.btn')].find(x => /Create an EON|Create/i.test(x.innerText || ''));
    if (b) { b.click(); return b.innerText.trim(); }
    return null;
  });
  console.log('opened:', opened);
  await new Promise(r => setTimeout(r, 1200));
  await dump('after opening create');
  await b.close();
})();
