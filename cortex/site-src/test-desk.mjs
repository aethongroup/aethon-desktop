import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for (const m of ['carousel']) {
  const p = await b.newPage(); await p.setViewport({width:1280,height:720});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto('http://localhost:8765/?desktop='+m,{waitUntil:'networkidle0'}).catch(()=>{});
  await new Promise(r=>setTimeout(r,1500));
  for (const a of ['browser','notes','calc','tv']) { await p.evaluate(a=>window.__omni.wm.openApp(a),a); await new Promise(r=>setTimeout(r,300)); }
  await new Promise(r=>setTimeout(r,800));
  await p.screenshot({path:`/downloads/omniverse/dk-${m}.png`});
  console.log(m, 'desk=',await p.evaluate(()=>document.body.dataset.desk), 'wins=',await p.evaluate(()=>document.querySelectorAll('.window').length), 'errs',errs);
  await p.close();
}
await b.close();
