/* The paper report, end to end on the shipped code: print the daily report, turn the printout into an
   image the way a camera would see a sheet, hand that image back to the app's own paper path, and print
   what the review screen got - rows, numbers, and whether the sheet scrolls whole at 390.

   Nothing here talks to the production backend: the page runs in ?demo=1, op() returns early, the
   service worker is not registered, and /api/* answers 401 from this server. */
import http from 'http';
import fs from 'fs';
import path from 'path';
import {spawn, execFileSync} from 'child_process';

const ROOT = '/tmp/mahdy', PORT = 8813, DPORT = 9933;
const OUT = '/downloads/cr';
fs.mkdirSync(OUT, {recursive: true});
fs.mkdirSync(path.join(ROOT, 'harness/fixtures'), {recursive: true});

const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.css': 'text/css', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
  '.traineddata': 'application/octet-stream', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json'};
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); let p = u.pathname;
  if (p.startsWith('/api/')) { res.writeHead(401, {'content-type': 'application/json'}); res.end('{"error":"auth"}'); return; }
  if (p === '/') p = '/index.html';
  try {
    let b = fs.readFileSync(path.join(ROOT, p));
    if (p === '/index.html' || p === '/') { const t0 = b.toString('utf8'); const t1 = t0.replace('const DIAG=false;','const DIAG=true;'); if (t1 !== t0) console.log('DIAG FLIPPED'); b = Buffer.from(t1, 'utf8'); }
    res.writeHead(200, {'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store'});
    res.end(b);
  } catch (e) { res.writeHead(404); res.end('nf'); }
}).listen(PORT);

const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--remote-debugging-port=' + DPORT, '--user-data-dir=/tmp/ud_rr' + Date.now(), 'about:blank'], {stdio: 'ignore'});
setTimeout(() => { try { chrome.kill(); } catch (e) {} process.exit(0); }, 280000);

let list = null;
for (let i = 0; i < 40; i++) {
  try { const r = await fetch('http://localhost:' + DPORT + '/json'); if (r.ok) { list = await r.json(); if (list.length) break; } } catch (e) {}
  await new Promise(r => setTimeout(r, 500));
}
const ws = new WebSocket(list.find(t => t.type == 'page').webSocketDebuggerUrl);
let id = 0; const pend = {};
const send = (m, p) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({id: i, method: m, params: p})); });
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m.result); } };
await new Promise(r => ws.onopen = r);
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 2, mobile: true});
const q = async (e, aw) => {
  const r = await send('Runtime.evaluate', {returnByValue: true, awaitPromise: !!aw, timeout: 200000, expression: e});
  return r.result && r.result.value;
};
const shot = async n => { const s = await send('Page.captureScreenshot', {format: 'png'}); fs.writeFileSync(OUT + '/' + n + '.png', Buffer.from(s.data, 'base64')); };

await send('Page.navigate', {url: 'http://localhost:' + PORT + '/?demo=1'});
await new Promise(r => setTimeout(r, 5000));

// The sheet this run is about: a day with real names, real items, real quantities and prices.
const seeded = await q(`(function(){
  S.me.su=1;S.me.photo=1;S.me.perm={sell:1,cust:1,tot:1,work:1,daily:1,stock:1};
  const d=cairoDay();
  S.custs=[{id:'c1',n:'حسن عبدالله'},{id:'c2',n:'أحمد صالح'},{id:'c3',n:'محمد سوية'},{id:'c4',n:'شريف عطوة'}];
  const L=(item,n,q,p)=>({item,n,q,p});
  S.sales=[
    {id:'s10',d,c:'c1',tm:'09:15',lines:[L('i0','أسمنت أسود (طن)',2,4200)],total:8400,paid:5000},
    {id:'s11',d,c:'c2',tm:'10:40',lines:[L('i1','أسمنت أسود (شكارة)',10,220),L('i2','أسمنت أبيض (شكارة)',5,250)],total:3450,paid:3450},
    {id:'s12',d,c:'c3',tm:'11:20',lines:[L('i5','طوب أحمر عادي',1,2200)],total:2200,paid:0},
    {id:'s13',d,c:'c4',tm:'12:05',lines:[L('i6','زلط - حمولة عزائة',2,1200)],total:2400,paid:1000},
    {id:'s14',d,c:'c1',tm:'13:30',lines:[L('i3','جبس (شكارة)',20,100)],total:2000,paid:2000}
  ];
  S.log=[{id:'l1',w:'w1',t:'earn',a:300,d},{id:'l2',w:'w1',t:'adv',a:100,d},{id:'l3',w:'w2',t:'earn',a:250,d},
         {id:'l4',t:'exp',cat:'نقل',a:150,d,note:'عربية رملة'}];
  S.dayhead={};S.dayhead[d]={sold:18450,net:6000};
  dy=d;render();
  return {sales:S.sales.length,total:S.sales.reduce((a,s)=>a+s.total,0),dy:d};
})()`);
console.log('SEEDED', JSON.stringify(seeded));

// 1. The printout itself.
await q("window.print=function(){};true");
await q("try{dailyPrint()}catch(e){'ERR '+e}");
await new Promise(r => setTimeout(r, 400));
const printed = await q("(function(){const p=document.getElementById('pr');return {len:p?p.innerHTML.length:0,txt:p?p.innerText.slice(0,900):''}})()");
console.log('PRINTLEN', printed && printed.len);
console.log('PRINTTXT', JSON.stringify(printed && printed.txt));
const pdf = await send('Page.printToPDF', {printBackground: true, paperWidth: 8.27, paperHeight: 11.69, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0, preferCSSPageSize: true});
fs.writeFileSync(OUT + '/daily-report.pdf', Buffer.from(pdf.data, 'base64'));
console.log('PDF bytes', fs.statSync(OUT + '/daily-report.pdf').size);

// 2. The sheet as an image a camera would hand over.
execFileSync('pdftoppm', ['-r', '150', '-png', '-singlefile', OUT + '/daily-report.pdf', OUT + '/daily-report'], {stdio: 'inherit'});
const png = OUT + '/daily-report.png';
console.log('PNG', png, fs.statSync(png).size, execFileSync('identify', ['-format', '%wx%h', png]).toString().trim());
fs.copyFileSync(png, path.join(ROOT, 'harness/fixtures/daily-report.png'));


// 3. A second sheet: the shape the paper reader targets - a ledger of lines, name / quantity / note / worker,
//    printed with both digit systems so the two can be told apart.
const sheetHtml = await q(`(function(){
  const rows=[['حسن عبدالله','أسمنت أسود','٢','شكارة','عامل 1'],['أحمد صالح','طوب أحمر','١٠','','عامل 2'],['محمد سوية','جبس','1','نقل','عامل 1'],
              ['شريف عطوة','زلط','٢٠','','عامل 2'],['حسن عبدالله','','٥','دفع',''],['محمد سوية','طوب مخصوص','١٢','','عامل 1']];
  const t='<table><tr><th>الاسم</th><th>الصنف</th><th class="n">الكمية</th><th>ملاحظة</th><th>العامل</th></tr>'+
    rows.map(r=>'<tr><td>'+r[0]+'</td><td>'+r[1]+'</td><td class="n">'+r[2]+'</td><td>'+r[3]+'</td><td>'+r[4]+'</td></tr>').join('')+'</table>';
  document.body.innerHTML='<div id="pr" style="background:#fff;color:#000">'+pdoc('ورقة الشغل',esc(dAr(cairoDay())),t)+'</div>';
  return document.getElementById('pr').innerHTML.length;
})()`);
console.log('LEDGER SHEET LEN', sheetHtml);
const pdf2 = await send('Page.printToPDF', {printBackground: true, paperWidth: 8.27, paperHeight: 11.69, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0, preferCSSPageSize: true});
fs.writeFileSync(OUT + '/ledger-sheet.pdf', Buffer.from(pdf2.data, 'base64'));
execFileSync('pdftoppm', ['-r', '150', '-png', '-singlefile', OUT + '/ledger-sheet.pdf', OUT + '/ledger-sheet'], {stdio: 'inherit'});
fs.copyFileSync(OUT + '/ledger-sheet.png', path.join(ROOT, 'harness/fixtures/ledger-sheet.png'));
console.log('LEDGER PNG', fs.statSync(OUT + '/ledger-sheet.png').size, execFileSync('identify', ['-format', '%wx%h', OUT + '/ledger-sheet.png']).toString().trim());

async function readSheet(pngPath, name) {
  await send('Page.navigate', {url: 'http://localhost:' + PORT + '/?demo=1'});
  await new Promise(r => setTimeout(r, 5000));
  // The ledger the reader matches against: a photographed sheet is read by an app that already knows
  // his customers and workers, so the harness gives the page the same four names the sheet carries.
  await q("(function(){S.me.su=1;S.me.photo=1;S.me.perm={sell:1,cust:1,tot:1,work:1,daily:1,stock:1};"
    +"S.custs=[{id:'c1',n:'حسن عبدالله'},{id:'c2',n:'أحمد صالح'},{id:'c3',n:'محمد سوية'},{id:'c4',n:'شريف عطوة'}];"
    +"S.workers=[{id:'w1',n:'عامل 1',r:'عزّائة'},{id:'w2',n:'عامل 2',r:'تريسكل'}];render();return 1})()");
  const b = fs.readFileSync(pngPath).toString('base64');
  const t0 = Date.now();
  const r = await q(`(async()=>{try{const bin=atob(${JSON.stringify(b)});const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
    const fl=new File([u],'sheet.png',{type:'image/png'});await sendPaper({files:[fl]});return 'ok'}catch(e){return 'ERR '+e}})()`, true);
  console.log('== ' + name + ' read=' + r + ' ms=' + (Date.now() - t0));
  const immediate = await q(`(function(){try{return SR.map(function(x){return {nm:x.nm,it:x.it,item:JSON.stringify(x.item||''),q:x.q}})}catch(e){return 'ERR '+e}})()`);
  console.log('IMMEDIATE', JSON.stringify(immediate));
  console.log('NRDBG', JSON.stringify(await q("(function(){try{return window.NRDBG||null}catch(e){return 'ERR '+e}})()")));
  console.log('IRDBG', JSON.stringify(await q("(function(){try{return window.IRDBG||null}catch(e){return 'ERR '+e}})()")));
  await new Promise(x => setTimeout(x, 2500));
  const st = await q(`(function(){try{return {readsrc:(typeof READSRC!=='undefined'?READSRC:null),
    rows:SR.map(r=>({read:(r.nmR||''),nm:r.nm||'',ci:r.ci||null,pre:r.pre||0,t:r.t||'',it:r.it||'',item:r.item||'',q:r.q,p:r.p,note:r.note||'',wi:r.wi||''})),
    uncq:(typeof UNCQ!=='undefined'?UNCQ:null),pn:(typeof PN!=='undefined'?PN.length:null),
    scraps:(function(){const c=[...document.querySelectorAll('#m .card')].find(x=>/مش عارف مكانها/.test(x.innerText));return c?c.innerText.slice(0,600):null})(),
    raw:(typeof RAWLOG!=='undefined'&&RAWLOG.length)?RAWLOG.slice(-1)[0].txt.slice(0,700):null,
    trace:(typeof TRACE!=='undefined'?TRACE.slice(-6):null)}}catch(e){return 'ERR '+e}})()`);
  console.log(JSON.stringify(st, null, 1));
  const arith = await q(`(function(){try{
    const S2=SR.filter(function(r){return r.t=='sale'});
    const P=SR.filter(function(r){return r.t=='payment'});
    const sumQ=function(A){return A.reduce(function(a,r){return a+(+r.q||0)},0)};
    const sumA=function(A){return A.reduce(function(a,r){return a+(+r.a||0)},0)};
    const lineTotal=S2.reduce(function(a,r){const it=S.items.filter(function(x){return x.id==r.it})[0];const pr=r.p>0?r.p:(it?+it.p:0);return a+((+r.q>0&&pr>0)?r.q*pr:0)},0);
    return {rows:SR.length,saleRows:S2.length,paymentRows:P.length,qtyOnSales:sumQ(S2),qtyOnAllRows:sumQ(SR),amountOnPayments:sumA(P),sheetLineTotal:lineTotal,
      paymentQh:P.map(function(r){return r.qh})};
  }catch(e){return 'ERR '+e}})()`);
  console.log('ARITH', JSON.stringify(arith));
  const sc = await q(`(function(){const s=document.scrollingElement||document.documentElement;const c=[...document.querySelectorAll('#m .card')];
    return {vh:innerHeight,scrollH:s.scrollHeight,lastCardBottom:c.length?Math.round(c[c.length-1].getBoundingClientRect().bottom+s.scrollTop):null,cards:c.length}})()`);
  console.log('SCREEN', JSON.stringify(sc));
  await shot(name);
  const sc2 = await q(`(function(){const all=[...document.querySelectorAll('#md, #md *, .modal, .modal *')];
   const el=all.filter(function(e){return e.scrollHeight>e.clientHeight+80}).sort(function(a,b){return b.scrollHeight-a.scrollHeight})[0];
   if(el){el.scrollTop=780;return el.scrollTop} return 'no-scroller'})()`);
  await new Promise(x=>setTimeout(x,500));
  await shot(name+'_rows');
  if(name.indexOf('ledger')>=0){
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:2300,deviceScaleFactor:1,mobile:true});
    await new Promise(x=>setTimeout(x,600));
    await q(`(function(){const all=[...document.querySelectorAll('#md, #md *, .modal, .modal *')];
      const el=all.filter(function(e){return e.scrollHeight>e.clientHeight+80}).sort(function(a,b){return b.scrollHeight-a.scrollHeight})[0];
      if(el){el.scrollTop=520;return el.scrollTop} return 'no'})()`);
    await new Promise(x=>setTimeout(x,400));
    await shot(name+'_tall');
    await q(`(function(){const all=[...document.querySelectorAll('#md, #md *, .modal, .modal *')];
      const el=all.filter(function(e){return e.scrollHeight>e.clientHeight+80}).sort(function(a,b){return b.scrollHeight-a.scrollHeight})[0];
      if(el){el.scrollTop=2350;return el.scrollTop} return 'no'})()`);
    await new Promise(x=>setTimeout(x,400));
    await shot(name+'_tall2');
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  }
  return st;
}


await send('Page.navigate',{url:'http://localhost:'+PORT+'/?demo=1'});
await new Promise(r=>setTimeout(r,6000));
const b64 = fs.readFileSync('/downloads/cr/ledger-sheet.png').toString('base64');
const out = await q(`(async()=>{
  try{
    const w = await tessLoad();
    const du = 'data:image/png;base64,' + ${JSON.stringify(b64)};
    const r = await w.recognize(du,{},{tsv:true,text:true,blocks:true});
    const d = r.data||{};
    const IM = await imgOf(du);
    const W = (IM&&(IM.naturalWidth||IM.width))||0, H = (IM&&(IM.naturalHeight||IM.height))||0;
    const t = await ocrGeo(d.tsv||'', W, H, IM);
    const ALL = tsvWords(d.tsv||'').map(function(p){return {t:p.t,x0:p.x0,y0:p.y0,w:p.w,h:p.h,cf:p.cf}});
    return {conf:d.confidence, textlen:String(d.text||'').length, W:W, H:H, geo:t, words:ALL, raw:String(d.text||'')};
  }catch(e){ return 'ERR '+(e&&e.stack?e.stack:String(e)) }
})()`, true);
if (typeof out === 'string') { console.log('RAW', out.slice(0,600)); }
else {
  console.log('CONF', out.conf, 'W', out.W, 'H', out.H);
  console.log('TEXT', JSON.stringify(String(out.text||'')));
  const g = JSON.parse(out.geo||'{}');
  console.log('ROWS', (g.rows||[]).length);
  (g.rows||[]).forEach(function(r,i){ console.log('ROW'+i, JSON.stringify(r)); });
  console.log('WORDS', (out.words||[]).length);
  const ws = out.words||[];
  ws.forEach(function(p){ console.log('W', JSON.stringify(p)); });
  console.log('RAWTEXT', JSON.stringify(String(out.raw||'').slice(0,600)));
}
try{chrome.kill()}catch(e){}
process.exit(0);
