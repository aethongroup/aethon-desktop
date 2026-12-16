import {spawn} from 'child_process';import fs from 'fs';
const TAG=process.argv[2], MODE=process.argv[3]||'app', LANG=process.argv[4]||'ar', TH=process.argv[5]||'light';
const B='http://localhost:8811/'+(process.argv[6]||'');const PORT=9990+Math.floor(Math.random()*9);
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/ud_t2'+TAG+Date.now(),'about:blank'],{stdio:'ignore'});
setTimeout(()=>{try{chrome.kill()}catch(e){};process.exit(0)},80000);
let list=null;for(let i=0;i<40;i++){try{const r=await fetch('http://localhost:'+PORT+'/json');if(r.ok){list=await r.json();if(list.length)break}}catch(e){}await new Promise(r=>setTimeout(r,400))}
const ws=new WebSocket(list.find(t=>t.type=='page').webSocketDebuggerUrl);
let id=0;const pend={};const send=(m,p)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend[m.id]){pend[m.id](m.result)}};
await new Promise(r=>ws.onopen=r);
await send('Page.enable');await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await send('Emulation.setLocaleOverride',{locale:LANG=='ar'?'ar-EG':'en-US'});
await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:TH}]});
await send('Emulation.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Linux; Android 14; CPH2557) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36'+(MODE=='app'?' Almahdy-Android/1.0.16':'')});
const pre="window.__fsN=0;Element.prototype.requestFullscreen=function(){window.__fsN++;return Promise.resolve()};"
 +"window.__spl={seen:null,run:false,gone:null,n:0};var __t0=performance.now();var __iv=setInterval(function(){var e=document.getElementById('spl');if(e){window.__spl.n++;if(window.__spl.seen===null)window.__spl.seen=Math.round(performance.now()-__t0);if(e.classList.contains('run'))window.__spl.run=true;}else if(window.__spl.seen!==null&&window.__spl.gone===null){window.__spl.gone=Math.round(performance.now()-__t0);clearInterval(__iv)}},6);";
await send('Page.addScriptToEvaluateOnNewDocument',{source:pre+(MODE=='app'?'window.AlmahdyProbe={report:function(){}};':'')});
const q=async(e)=>{const r=await send('Runtime.evaluate',{returnByValue:true,awaitPromise:true,timeout:60000,expression:e});return r.result&&r.result.value};
const shot=async(n)=>{const s=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('/downloads/cr/'+n+'.png',Buffer.from(s.data,'base64'));};
await send('Page.navigate',{url:B});
await new Promise(r=>setTimeout(r,110));
await shot('t200_'+TAG+'_splash');
console.log(TAG,'@110ms',JSON.stringify(await q("(function(){var e=document.getElementById('spl');var im=e?e.querySelector('img'):null;return {spl:!!e,run:e?e.classList.contains('run'):null,imgW:im?im.naturalWidth:0,imgOK:im?im.complete&&im.naturalWidth>0:false,bg:e?getComputedStyle(e).backgroundColor:''}})()")));
await new Promise(r=>setTimeout(r,2600));
console.log(TAG,'timeline',JSON.stringify(await q("({spl:window.__spl,present:!!document.getElementById('spl'),fs:window.__fsN,bodyLen:(document.body.innerText||'').length})")));
console.log(TAG,'icons',JSON.stringify(await q("(async function(){var out={};for(const u of ['/icon-512.png','/icon-192.png','/apple-touch-icon.png','/logo-hdr.png','/favicon.ico']){var r=await fetch(u,{cache:'reload'});var b=await r.blob();out[u]=r.status+':'+b.size}var l=document.querySelector('header .lg img,header .lg i');out.hdrStyle=l?getComputedStyle(l).backgroundImage.slice(0,60):'none';var m=await (await fetch('/manifest.webmanifest')).json();out.manIcons=(m.icons||[]).map(i=>i.src).join(',');return out})()")));
await shot('t200_'+TAG+'_loaded');
process.exit(0);
