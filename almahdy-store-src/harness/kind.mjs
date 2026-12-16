import {spawn} from 'child_process';
const B='http://localhost:8811';const PORT=9944;
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/ud_k'+Date.now(),'about:blank'],{stdio:'ignore'});
setTimeout(()=>{try{chrome.kill()}catch(e){};process.exit(0)},60000);
let list=null;for(let i=0;i<40;i++){try{const r=await fetch('http://localhost:'+PORT+'/json');if(r.ok){list=await r.json();if(list.length)break}}catch(e){}await new Promise(r=>setTimeout(r,400))}
const ws=new WebSocket(list.find(t=>t.type=='page').webSocketDebuggerUrl);
let id=0;const pend={};const send=(m,p)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend[m.id]){pend[m.id](m.result)}};
await new Promise(r=>ws.onopen=r);
await send('Page.enable');
await send('Page.navigate',{url:B+'/?demo=1'});
await new Promise(r=>setTimeout(r,4500));
const q=async(e)=>{const r=await send('Runtime.evaluate',{returnByValue:true,expression:e,timeout:30000});return r.result&&r.result.value};
console.log(JSON.stringify(await q(`(function(){try{
 var out={custs:S.custs.map(c=>c.n),workers:(S.workers||[]).map(w=>w.n)};
 out.kind=out.custs.concat(out.workers).map(function(n){return n+' => '+rosterKindG(n)});
 out.candsW=nameCands('عميل تجريبي','w');
 out.candsC=nameCands('عميل تجريبي','c');
 out.pickW=pickName(nameCands('عميل تجريبي','w'));
 out.pickC=pickName(nameCands('عميل تجريبي','c'));
 return JSON.stringify(out,null,1)}catch(e){return 'ERR '+e}})()`)));
process.exit(0);
