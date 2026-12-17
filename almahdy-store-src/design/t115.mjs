import {spawn} from 'child_process';import fs from 'fs';
const B='http://localhost:8811';
const j=async(p,b,t)=>{const r=await fetch(B+p,{method:'POST',headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:JSON.stringify(b)});return {s:r.status,j:await r.json().catch(()=>null)}};
const lg=await j('/api/login',{id:'u7',pin:'1234'});const tk=lg.j.token;
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=9343','--user-data-dir=/tmp/udv'+Date.now(),'about:blank'],{stdio:'ignore'});
setTimeout(()=>{try{chrome.kill()}catch(e){};process.exit(0)},150000);
let list=null;for(let i=0;i<40;i++){try{const r=await fetch('http://localhost:9343/json');if(r.ok){list=await r.json();if(list.length)break}}catch(e){}await new Promise(r=>setTimeout(r,500))}
const ws=new WebSocket(list.find(t=>t.type=='page').webSocketDebuggerUrl);
let id=0;const pend={};const send=(m,p)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend[m.id])pend[m.id](m.result)};
await new Promise(r=>ws.onopen=r);
await send('Page.enable');await send('Runtime.enable');
const W=ms=>new Promise(r=>setTimeout(r,ms));
const evl=async x=>{const q=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(q&&q.exceptionDetails)return 'EXC:'+((q.exceptionDetails.exception&&q.exceptionDetails.exception.description)||'');return q&&q.result?q.result.value:undefined};
const shot=async n=>{const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('/downloads/cr/'+n+'.png',Buffer.from(r.data,'base64'))};
await send('Emulation.setDeviceMetricsOverride',{width:360,height:740,deviceScaleFactor:2,mobile:true});
const R={};
// 1) login screen (no session): latin scan
await send('Page.navigate',{url:B+'/?x='+Date.now()});await W(2000);
await evl("localStorage.clear()");
await send('Page.navigate',{url:B+'/?y='+Date.now()});await W(2500);
R.loginLatin=await evl("(function(){var t=document.body.innerText;var m=t.match(/[A-Za-z][A-Za-z0-9\\.\\-\\/_:]{1,}/g);return JSON.stringify({title:document.title,hits:m?m.slice(0,12):[]})})()");
await shot('t115_login');
// 2) signed in: header title, latin scan of every tab
await evl(`localStorage.setItem('mh_tok','${tk}');localStorage.setItem('mh_uid','u7');localStorage.setItem('mh_wel_u7','1');localStorage.setItem('mh_mode_u7','lt');localStorage.setItem('mh_pre',JSON.stringify({t:1,md:'lt'}))`);
await send('Page.navigate',{url:B+'/?z='+Date.now()});await W(3500);
R.homeLatin=await evl("(function(){var t=document.body.innerText;var m=t.match(/[A-Za-z][A-Za-z0-9\\.\\-\\/_:]{1,}/g);return JSON.stringify({title:document.title,header:(document.querySelector('header .lg')||{}).innerText,hits:m?m.slice(0,15):[]})})()");
await shot('t115_home');
R.tabs={};
for(const tb of ['sell','stock','workers','custs','opn','more','count']){
  const r=await evl(`(function(){try{go('${tb}');var t=document.body.innerText;var m=t.match(/[A-Za-z][A-Za-z0-9\\.\\-\\/_:]{1,}/g);return JSON.stringify({tab:'${tb}',hits:m?m.slice(0,10):[]})}catch(e){return 'ERR:'+e.message}})()`);
  R.tabs[tb]=r;
}
await shot('t115_more');
// 3) manifest as served
R.manifest=await evl("fetch('/manifest.webmanifest').then(r=>r.json()).then(j=>JSON.stringify({name:j.name,short_name:j.short_name,desc:j.description,lang:j.lang,dir:j.dir}))");
R.metaTags=await evl("JSON.stringify({app:document.querySelector('meta[name=application-name]')?.content,ios:document.querySelector('meta[name=apple-mobile-web-app-title]')?.content,og:document.querySelector('meta[property=\\'og:title\\']')?.content})");
await new Promise(r=>process.stdout.write(JSON.stringify(R,null,1)+'\n',r));
try{chrome.kill()}catch(e){}
process.exit(0);
