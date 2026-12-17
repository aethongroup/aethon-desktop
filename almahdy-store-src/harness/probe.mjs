import {spawn} from 'child_process';import fs from 'fs';
const B='http://localhost:8811';const PORT=9922;
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/ud_cd'+Date.now(),'about:blank'],{stdio:'ignore'});
setTimeout(()=>{try{chrome.kill()}catch(e){};process.exit(0)},150000);
let list=null;for(let i=0;i<40;i++){try{const r=await fetch('http://localhost:'+PORT+'/json');if(r.ok){list=await r.json();if(list.length)break}}catch(e){}await new Promise(r=>setTimeout(r,500))}
const ws=new WebSocket(list.find(t=>t.type=='page').webSocketDebuggerUrl);
let id=0;const pend={};const send=(m,p)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend[m.id]){pend[m.id](m.result)}};
await new Promise(r=>ws.onopen=r);
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await send('Page.navigate',{url:B+'/?demo=1'});
await new Promise(r=>setTimeout(r,4500));
const q=async(e,aw)=>{const r=await send('Runtime.evaluate',{returnByValue:true,awaitPromise:!!aw,timeout:140000,expression:e});return r.result&&r.result.value};
const shot=async(n)=>{const s=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('/downloads/cr/'+n+'.png',Buffer.from(s.data,'base64'));};
await q("try{S.me.su=1;S.me.photo=1;S.me.perm={sell:1,cust:1,tot:1,work:1,daily:1,stock:1};render()}catch(e){}");
await new Promise(r=>setTimeout(r,1000));
await q("try{setTheme(3)}catch(e){}");await q("setMode('cl')");await new Promise(r=>setTimeout(r,800));

const PROBE=`(function(){try{
 var out={};
 out.items=S.items.map(function(x){return {id:x.id,n:x.n,u:x.u,disp:dN2(x.n,x.u),old:dN(x.n,x.u)}});
 out.storedSales=(S.sales||[]).map(function(s){return s.lines.map(function(l){return l.n})});
 try{go('sell');var si=document.getElementById('si');si.value='i0';document.getElementById('sq').value='2';addl(1);out.cartStored=cart.map(function(l){return l.n});out.cartShown=(document.getElementById('m').innerText||'').split(String.fromCharCode(10)).join(' | ').slice(0,260);cart.length=0;}catch(e){out.cartStored='ERR '+e.message}
 try{out.lnSrc=String(lnName);out.itemsHasI0=!!S.items.find(function(x){return x.id=='i0'});out.ln1=lnName({item:'i0',n:dN(S.items[0].n,S.items[0].u),u:'طن'});out.ln2=lnName({item:'i0',n:'طن أسود'});out.dn2=dN2('أسمنت أسود (طن)','طن');out.invPrintSrc=String(invPrint).slice(0,200)}catch(e){out.ln1='ERR '+e.message}
 try{var tmp={c:'c1',d:'2026-12-08',lines:[{item:'i0',n:dN('أسمنت أسود (طن)','طن'),u:'طن',q:2,p:4200}],total:8400,paid:0};invPrint(tmp);out.invPrintNew=(document.getElementById('pr').innerText||'').split(String.fromCharCode(10)).join(' | ').slice(0,300)}catch(e){out.invPrintNew='ERR '+e.message}
 try{go('sell');out.sellOpts=[].map.call(document.querySelectorAll('#si option'),function(o){return o.textContent.trim()})}catch(e){out.sellOpts='ERR '+e.message}
 try{go('stock');out.stockText=document.getElementById('m').innerText.split(String.fromCharCode(10)).join(' | ').slice(0,700)}catch(e){out.stockText='ERR '+e.message}
 try{stockPrint();out.stockPrint=(document.getElementById('pr').innerText||'').split(String.fromCharCode(10)).join(' | ').slice(0,600)}catch(e){out.stockPrint='ERR '+e.message}
 try{invPrint(S.sales[0]);out.invPrint=(document.getElementById('pr').innerText||'').split(String.fromCharCode(10)).join(' | ').slice(0,400)}catch(e){out.invPrint='ERR '+e.message}
 try{go('inv');out.invList=document.getElementById('m').innerText.split(String.fromCharCode(10)).join(' | ').slice(0,500)}catch(e){out.invList='ERR '+e.message}
 return JSON.stringify(out);
}catch(E){return "ERR "+E.message+" @ "+(E.stack||"").split("\\n")[1]}})()`;
const rr=await send('Runtime.evaluate',{returnByValue:true,expression:PROBE});
console.log('RAWRES',JSON.stringify(rr).slice(0,600));
console.log('PROBE',rr.result&&rr.result.value);
process.exit(0);
