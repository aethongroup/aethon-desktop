import {spawn} from 'child_process';import fs from 'fs';
const B='http://localhost:8811';
const j=async(p,b,t)=>{const r=await fetch(B+p,{method:'POST',headers:{'content-type':'application/json',...(t?{authorization:'Bearer '+t}:{})},body:JSON.stringify(b)});return {s:r.status,j:await r.json().catch(()=>null)}};
const lg=await j('/api/login',{id:'u7',pin:'1234'});const tk=lg.j.token;
const st=await fetch(B+'/api/state',{headers:{authorization:'Bearer '+tk}});const S0=await st.json();
const items=(S0.items||S0.state?.items||[]);
const it=items.find(i=>i.u!='ألف'&&i.p>0)||items[0];
if(it) await j('/api/op',{type:'sale',lines:[{item:it.id,q:2,p:it.p}]},tk);
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=9341','--user-data-dir=/tmp/udt'+Date.now(),'about:blank'],{stdio:'ignore'});
setTimeout(()=>{try{chrome.kill()}catch(e){};process.exit(0)},150000);
let list=null;for(let i=0;i<40;i++){try{const r=await fetch('http://localhost:9341/json');if(r.ok){list=await r.json();if(list.length)break}}catch(e){}await new Promise(r=>setTimeout(r,500))}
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
await send('Page.navigate',{url:B+'/'});await W(1400);
await evl(`localStorage.clear();localStorage.setItem('mh_tok','${tk}');localStorage.setItem('mh_uid','u7');localStorage.setItem('mh_wel_u7','1')`);
const probe=`(function(){var t=document.querySelector('#spl .sic'),s=t&&t.querySelector('svg');
 if(!t)return JSON.stringify({spl:!!document.getElementById('spl')});
 var a=t.getBoundingClientRect(),b=s.getBoundingClientRect();
 return JSON.stringify({tile:{x:Math.round(a.x),y:Math.round(a.y),w:Math.round(a.width),h:Math.round(a.height)},
  mark:{x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)},
  inside:(b.x>=a.x&&b.y>=a.y&&b.x+b.width<=a.x+a.width+0.5&&b.y+b.height<=a.y+a.height+0.5),
  centred:Math.abs((b.x+b.width/2)-(a.x+a.width/2))<1&&Math.abs((b.y+b.height/2)-(a.y+a.height/2))<1,
  text:(document.querySelector('#spl .si')||{}).innerText,
  letterInSplash:/م\\s*$|^\\s*م/.test((document.querySelector('#spl .sic')||{}).textContent||'')})})()`;
for(const md of ['lt','dk']){for(const loc of ['ar-EG','en-US']){
  await send('Emulation.setLocaleOverride',{locale:loc});
  await evl(`localStorage.setItem('mh_mode_u7','${md}');localStorage.setItem('mh_pre',JSON.stringify({t:1,md:'${md}'}))`);
  await send('Page.navigate',{url:B+'/?s='+md+loc+Date.now()});
  await W(50); R['t50_'+md+'_'+loc]=await evl(probe); await shot('t114_splash_'+md+'_'+loc+'_50ms');
  await W(250); R['t300_'+md+'_'+loc]=await evl(probe); await shot('t114_splash_'+md+'_'+loc+'_300ms');
}}
// full app: any bare letter mark left anywhere?
await send('Emulation.setLocaleOverride',{locale:'ar-EG'});
await evl(`localStorage.setItem('mh_mode_u7','lt');localStorage.setItem('mh_pre',JSON.stringify({t:1,md:'lt'}))`);
await send('Page.navigate',{url:B+'/?a='+Date.now()});await W(3500);
R.bare=await evl("(function(){var bad=[];document.querySelectorAll('*').forEach(function(e){if(e.children.length==0&&e.textContent.trim()==='م')bad.push(e.tagName+'.'+(e.className||''))});return JSON.stringify(bad)})()");
// print with the new corner mark
await evl("window.print=function(){}");
await send('Emulation.setEmulatedMedia',{media:'print',features:[{name:'prefers-color-scheme',value:'light'}]});
R.pr=await evl("(function(){try{invPrint(S.sales[0]);return 'ok'}catch(e){return 'ERR:'+e.message}})()");
await W(400);
const pdf=await send('Page.printToPDF',{printBackground:true,paperWidth:8.27,paperHeight:11.69,marginTop:0.4,marginBottom:0.4,marginLeft:0.4,marginRight:0.4});
if(pdf&&pdf.data)fs.writeFileSync('/downloads/cr/t114_invoice.pdf',Buffer.from(pdf.data,'base64'));
await new Promise(r=>process.stdout.write(JSON.stringify(R,null,1)+'\n',r));
try{chrome.kill()}catch(e){}
process.exit(0);
