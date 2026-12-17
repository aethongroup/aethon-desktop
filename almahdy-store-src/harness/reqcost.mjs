// What one sign-in session costs in requests, measured on the mock.
import {spawn} from 'child_process';
const PORT=9960;
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/ud_rc'+Date.now(),'about:blank'],{stdio:'ignore'});
setTimeout(()=>{try{chrome.kill()}catch(e){};process.exit(0)},110000);
let list=null;for(let i=0;i<40;i++){try{const r=await fetch('http://localhost:'+PORT+'/json');if(r.ok){list=await r.json();if(list.length)break}}catch(e){}await new Promise(r=>setTimeout(r,400))}
const ws=new WebSocket(list.find(t=>t.type=='page').webSocketDebuggerUrl);let id=0;const pend={};
const send=(m,p)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
let reqs=[];
ws.addEventListener('message',e=>{const m=JSON.parse(e.data);
 if(m.id&&pend[m.id])pend[m.id](m.result);
 if(m.method=='Network.requestWillBeSent'){const u=m.params.request.url;reqs.push({u:u.replace('http://localhost:8811',''),m:m.params.request.method})}});
await new Promise(r=>ws.onopen=r);
await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await send('Emulation.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Linux; Android 14; CPH2557) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Almahdy-Android/1.0.16'});
await send('Page.addScriptToEvaluateOnNewDocument',{source:'window.AlmahdyProbe={report:function(){}};Element.prototype.requestFullscreen=function(){return Promise.resolve()};'});
const q=async(e)=>{const r=await send('Runtime.evaluate',{returnByValue:true,awaitPromise:true,timeout:60000,expression:e});return r.result&&r.result.value};
const dump=(label)=>{const api=reqs.filter(r=>r.u.startsWith('/api/'));const assets=reqs.filter(r=>!r.u.startsWith('/api/'));
 console.log(label,JSON.stringify({total:reqs.length,api:api.length,apiPaths:api.map(r=>r.m+' '+r.u.split('?')[0]),assets:assets.length,assetPaths:[...new Set(assets.map(r=>r.u.split('?')[0]))]}));
 return {api:api.length,total:reqs.length}};
// 1) cold load, no session
reqs=[];await send('Page.navigate',{url:'http://localhost:8811/'});await new Promise(r=>setTimeout(r,5000));
const cold=dump('COLD');
// 2) sign in through the screen
await q("(function(){document.getElementById('ln').value='المدير';document.getElementById('lp').value='1234';doLogin2();return 1})()");
await new Promise(r=>setTimeout(r,3000));
const login=dump('AFTER_LOGIN');
// 3) idle 30 s: what the 5 s poll costs
reqs=[];await new Promise(r=>setTimeout(r,30000));
const idle=dump('IDLE_30S');
// 4) switching tabs: one throttled pull at most
reqs=[];await q("(function(){go('sell');return 1})()");await new Promise(r=>setTimeout(r,800));
const tab1=dump('TAB_SELL_1');
reqs=[];await q("(function(){go('stock');return 1})()");await new Promise(r=>setTimeout(r,800));
const tab2=dump('TAB_SELL_2');
// 5) coming back to the app must pull immediately
reqs=[];await q("(function(){document.dispatchEvent(new Event('visibilitychange'));return 1})()");await new Promise(r=>setTimeout(r,1200));
const vis=dump('VISIBLE_AGAIN');
// 6) a write still returns fresh state in the same call
reqs=[];const w=await q("(async function(){const r=await api('op',{type:'setMode',m:'lt'});return r.s})()");
await new Promise(r=>setTimeout(r,800));
const wr=dump('ONE_WRITE');
console.log('WRITE_STATUS',w);
console.log('SUMMARY',JSON.stringify({coldTotal:cold.total,coldApi:cold.api,loginTotal:login.total,loginApi:login.api,idle30Api:idle.api,pollsPerMin:idle.api*2,tab1Api:tab1.api,tab2Api:tab2.api,visibleApi:vis.api,writeApi:wr.api,writeStatus:w}));
process.exit(0);
