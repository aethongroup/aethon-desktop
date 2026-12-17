import {spawn} from 'child_process';import fs from 'fs';
const B='http://localhost:8811';
const j=async(p,b,t)=>{const r=await fetch(B+p,{method:'POST',headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:JSON.stringify(b)});return {s:r.status,j:await r.json().catch(()=>null)}};
const lg=await j('/api/login',{id:'u7',pin:'1234'});const tk=lg.j.token;
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=9344','--user-data-dir=/tmp/udw2'+Date.now(),'about:blank'],{stdio:'ignore'});
setTimeout(()=>{try{chrome.kill()}catch(e){};process.exit(0)},150000);
let list=null;for(let i=0;i<40;i++){try{const r=await fetch('http://localhost:9344/json');if(r.ok){list=await r.json();if(list.length)break}}catch(e){}await new Promise(r=>setTimeout(r,500))}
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
await send('Page.navigate',{url:B+'/'});await W(1500);
await evl(`localStorage.clear();localStorage.setItem('mh_tok','${tk}');localStorage.setItem('mh_uid','u7');localStorage.setItem('mh_wel_u7','1');localStorage.setItem('mh_mode_u7','lt');localStorage.setItem('mh_pre',JSON.stringify({t:1,md:'lt'}))`);
await send('Page.navigate',{url:B+'/?c='+Date.now()});await W(3500);
R.count=await evl("(function(){try{go('count');var t=document.body.innerText;var m=t.match(/[A-Za-z][A-Za-z0-9\\.\\-\\/_:]{1,}/g);return JSON.stringify({hits:m?m.slice(0,12):[],hasBtns:!!document.querySelector('button[onclick*=\"cntCopy2\"]')})}catch(e){return 'ERR:'+e.message}})()");
await W(500); await shot('t116_count_lt');
// scroll to setup card
await evl("(function(){var b=document.querySelector('button[onclick*=\"cntCopy2\"]');if(b)b.scrollIntoView({block:'center'})})()");
await W(400); await shot('t116_count_setup');
R.copyTest=await evl("(function(){try{document.execCommand=function(){return true};cntCopy2('/api/count','عنوان الاستقبال');return 'called'}catch(e){return 'ERR:'+e.message}})()");
R.after=await evl("(function(){var t=document.body.innerText;var m=t.match(/[A-Za-z][A-Za-z0-9\\.\\-\\/_:]{1,}/g);return JSON.stringify({hits:m?m.slice(0,12):[],toast:(document.querySelector('#tst')||{}).innerText})})()");
await new Promise(r=>process.stdout.write(JSON.stringify(R,null,1)+'\n',r));
try{chrome.kill()}catch(e){}
process.exit(0);
