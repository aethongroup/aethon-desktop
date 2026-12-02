// Generic per-language gate over CDP. usage: node langloop.js PORT OUTDIR CODES_EXPR SETLANG_EXPR LANGKEY_EXPR
const http=require('http'),WebSocket=require('ws'),fs=require('fs');
const [,, PORT, OUT, CODES, SET] = process.argv;
const get=u=>new Promise((r,j)=>http.get(u,s=>{let d='';s.on('data',c=>d+=c);s.on('end',()=>r(d));}).on('error',j));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
fs.mkdirSync(OUT,{recursive:true});
setTimeout(()=>{console.log('FAIL: watchdog');process.exit(2)},1500000);
(async()=>{
  let page;
  for(let i=0;i<90;i++){try{const ps=JSON.parse(await get('http://127.0.0.1:'+PORT+'/json')).filter(x=>x.type==='page'&&!x.url.startsWith('devtools'));page=ps.find(x=>/index\.html|^https?:|^file:/.test(x.url))||ps[0];if(page)break;}catch(e){}await sleep(1000);}
  if(!page){console.log('FAIL: no page');process.exit(1);}
  const ws=new WebSocket(page.webSocketDebuggerUrl,{perMessageDeflate:false});
  await new Promise((r,j)=>{ws.on('open',r);ws.on('error',j);});
  let id=0;const pend={};ws.on('message',m=>{m=JSON.parse(m);if(m.id&&pend[m.id])pend[m.id](m);});
  const send=(method,params)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}));});
  const ev=async e=>{const m=await send('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true});return m.result&&m.result.result?m.result.result.value:undefined;};
  const shot=async n=>{const m=await send('Page.captureScreenshot',{format:'png'});if(m.result)fs.writeFileSync(OUT+'/'+n+'.png',Buffer.from(m.result.data,'base64'));};
  await sleep(6000);
  const codes=JSON.parse(await ev('JSON.stringify('+CODES+')'));
  console.log('languages',codes.length);
  const probe=`(()=>{
    const cv=document.createElement('canvas');cv.width=cv.height=40;const x=cv.getContext('2d');
    x.font='28px '+getComputedStyle(document.body).fontFamily;
    const sig=ch=>{x.clearRect(0,0,40,40);x.fillText(ch,4,30);const d=x.getImageData(0,0,40,40).data;let h=7,ink=0;for(let i=3;i<d.length;i+=4){if(d[i]>40){ink++;h=(h*31+i)|0}}return {h,ink}};
    const refs=['\\u0378','\\uFFFF','\\u0FFF'].map(sig).map(r=>r.h);
    const t=document.body.innerText;const seen={};const bad=[];
    for(const ch of t){const c=ch.codePointAt(0);if(c<0x250||seen[ch]||/[\\s\\u200b-\\u200f\\u2028-\\u202f\\u2060\\ufeff]/.test(ch))continue;seen[ch]=1;
      if(/\\p{M}/u.test(ch)||(c>=0x300&&c<=0x36f)||c>=0x1f000||(c>=0xfe00&&c<=0xfe0f)||(c>=0x2000&&c<=0x2bff))continue;const s=sig(ch);if(s.ink<3||refs.includes(s.h))bad.push('U+'+c.toString(16));}
    const lines=t.split('\\n').map(s=>s.trim());
    const raw=lines.filter(s=>/^[a-z][a-z0-9_]*(\\.[a-z0-9_]+)+$/.test(s)||/\\{\\{|\\}\\}|undefined|\\[object/.test(s)||/^i18n\\./.test(s)).slice(0,5);
    const el=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+6&&getComputedStyle(e).position!=='fixed'&&!e.closest('[style*="overflow"]')});
    let hh=7;for(let i=0;i<Math.min(t.length,2500);i++)hh=(hh*31+t.charCodeAt(i))|0;
    return JSON.stringify({dir:document.documentElement.dir,lang:document.documentElement.lang,ov:document.documentElement.scrollWidth>innerWidth+4,tofu:bad.slice(0,8),ntofu:bad.length,raw,h:hh,len:t.length});
  })()`;
  await ev('('+SET+')("en")');await sleep(2500);
  const en=JSON.parse(await ev(probe));
  const RTL='ar he fa ur ps sd yi ug'.split(' ');
  const rows=[];let bad=0;
  for(const c of codes){
    await ev('('+SET+')('+JSON.stringify(c)+')');await sleep(+(process.env.LSLEEP||2200));
    let r;try{r=JSON.parse(await ev(probe));}catch(e){r={dir:'?',lang:'?',ov:true,tofu:['probe-failed'],ntofu:1,raw:[],h:0,len:0};}
    await ev("[...document.querySelectorAll('body>div')].filter(e=>{const s=getComputedStyle(e);return s.position==='fixed'&&+s.zIndex>2147480000}).forEach(e=>e.remove());'ok'");
    await sleep(150);
    await shot(c);
    const issues=[];
    if((RTL.includes(c.split('-')[0]))!==(r.dir==='rtl'))issues.push('dir='+r.dir);
    if(r.lang!==c&&!(c==='en'))issues.push('lang attr='+r.lang);
    if(r.ov)issues.push('overflow');
    if(r.ntofu)issues.push('missing glyphs '+r.tofu.join(','));
    if(r.raw.length)issues.push('raw keys '+r.raw.join('|'));
    if(c!=='en'&&r.h===en.h)issues.push('same as English');
    if(r.len<40)issues.push('almost empty');
    if(issues.length)bad++;
    rows.push((issues.length?'FAIL':'PASS')+' | '+c+' | dir='+r.dir+(issues.length?' | '+issues.join('; '):''));
  }
  await ev('('+SET+')("en")');
  fs.writeFileSync(OUT+'/table.txt',rows.join('\n'));
  console.log(rows.filter(x=>x.startsWith('FAIL')).join('\n'));
  console.log('LANGS',codes.length,'FAILED',bad);
  process.exit(bad?1:0);
})().catch(e=>{console.log('FAIL: '+e);process.exit(1)});
