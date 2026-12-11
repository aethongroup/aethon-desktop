// The desktop UI probe for macOS, run against an app this step launched itself.
//
// Inline in lucid-build-mac.yml until 2026-12-11, where it pushed the step past GitHub's 21000-character
// dispatch limit, and where it measured whatever instance the launch check had left running - including,
// on run 48703631714, a document that read len 0 with an empty build string.
//
// usage: mac-ui-check.mjs --port 9333 --expect-web vXXXX --app-log /tmp/lucid-ui.log
// This file is ESM (.mjs), so it cannot use a bare require: run 48704450114 died on
// "ReferenceError: require is not defined in ES module scope" before it measured anything, and that
// red said nothing about the app. createRequire anchored at the caller's cwd (work/, where the workflow
// installs ws) resolves 'ws' from the tree that actually has it.
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/');
const http=require('http'),WebSocket=require('ws'),fs=require('fs');
// args: --port N --expect-web vXXXX --app-log PATH
const A=process.argv.slice(2), arg=(k,d)=>{const i=A.indexOf(k);return i>=0?A[i+1]:d;};
const PORT=Number(arg('--port','9333')), EXPECT_WEB=arg('--expect-web',''), APP_LOG=arg('--app-log','');
const U='http://127.0.0.1:'+PORT;
const get=u=>new Promise((r,j)=>http.get(u,s=>{let d='';s.on('data',c=>d+=c);s.on('end',()=>r(d));}).on('error',j));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  let t;for(let i=0;i<60;i++){try{const l=JSON.parse(await get(U+'/json'));t=l.find(x=>x.type==='page'&&x.url.includes('index.html'));if(t)break;}catch(e){}await sleep(1000);}
  // Exit 3 is "this probe could not measure". No target at all means the app never opened a debuggable
  // page, and the launch check in the same run already reports whether a window existed - so this probe
  // says it saw nothing rather than calling the app broken.
  if(!t){console.log('NOT MEASURED: no debuggable page target appeared on port '+PORT+' within 60s');process.exit(3);}
  console.log('url: '+t.url);
  const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.on('open',r));
  let id=0;const pend={};ws.on('message',m=>{m=JSON.parse(m);if(m.id&&pend[m.id]){pend[m.id](m);delete pend[m.id];}});
  const send=(method,params={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}));});
  const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true});return r.result.result.value;};
  await sleep(5000);
  // One read at one instant cannot tell a page that has not painted from a blank one: run 48703631714
  // printed len 0 with an empty build four seconds after the launch probe reported a window, and that
  // number alone did not say which it was. Poll, and print what the document actually is each time.
  let info=null, parsed=null;
  for(let attempt=1;attempt<=10;attempt++){
    info=await ev('JSON.stringify({len:(document.body.innerText||"").length,build:String((window.__lucidOtaState||{}).build||""),ready:document.readyState,title:document.title,html:(document.body?document.body.innerHTML.length:-1),href:location.href})');
    parsed=JSON.parse(info);
    console.log('ui attempt '+attempt+': '+info);
    if(parsed.len>=200) break;
    await sleep(2000);
  }
  if(parsed.len<200){
    // A document that never loaded is not a render failure: no title and no body html means the page the
    // target points at is not the app's page, and the honest verdict is that nothing was measured.
    if((parsed.html|0)<=0 && !parsed.title){
      console.log('NOT MEASURED: the target page has no title and no body html (href '+parsed.href+')');
      process.exit(3);
    }
    console.log('FAIL: UI did not render after 10 reads over about 20s');
    const tg=await get(U+'/json').catch(()=>'(unreadable)');
    console.log('targets at failure: '+String(tg).replace(/\s+/g,' ').slice(0,1200));
    if(APP_LOG){try{const lg=fs.readFileSync(APP_LOG,'utf8');console.log('app log: '+lg.length+' bytes; tail: '+lg.slice(-1500).replace(/\s+/g,' '));}catch(e){console.log('app log unreadable: '+e.message);}}
    process.exit(1);
  }
  if(JSON.parse(info).build!==EXPECT_WEB){console.log('FAIL: packaged web is not the expected build: '+JSON.parse(info).build+' expected '+EXPECT_WEB);process.exit(1);}

  const shell=await ev('(function(){var a=document.getElementById("appbar");var dots=a?a.querySelectorAll(".ab-dot"):[];var cs=getComputedStyle,arr=[];for(var i=0;i<dots.length;i++){arr.push(cs(dots[i]).backgroundColor)}return JSON.stringify({appbar:!!a,dots:dots.length,colors:arr})})()');
  console.log('shell: '+shell);
  const SH=JSON.parse(shell);
  if(!SH.appbar){console.log('FAIL: no title bar in the desktop build');process.exit(1);}
  const IS_MAC = process.env.PLAT==='mac';
  if(!IS_MAC&&SH.dots!==3){console.log('FAIL: expected 3 window dots, got '+SH.dots);process.exit(1);}
  if(IS_MAC&&SH.dots!==0){console.log('FAIL: mac draws custom dots on top of the native traffic lights: '+SH.dots);process.exit(1);}


  const clear = async (scroll) => {
    const r = await ev('(function(scroll){var sug=document.querySelectorAll(".sug");var last=sug.length?sug[sug.length-1]:null;var comp=document.querySelector(".composer")||document.querySelector("form");if(!last||!comp)return "null";var el=last.parentElement,sc=null;while(el&&el!==document.body){var st=getComputedStyle(el);if((st.overflowY==="auto"||st.overflowY==="scroll")&&el.scrollHeight>el.clientHeight+2){sc=el;break;}el=el.parentElement;}if(scroll&&sc){sc.scrollTop=sc.scrollHeight;}var c=comp.getBoundingClientRect(),l=last.getBoundingClientRect();return String(Math.round(c.top-l.bottom))})('+scroll+')');
    return r;
  };
  const cDefault = await clear(false);
  await send('Emulation.setDeviceMetricsOverride',{width:380,height:520,deviceScaleFactor:1,mobile:false});
  await sleep(1500);
  const scroller = await ev('(function(){var sug=document.querySelectorAll(".sug");var last=sug.length?sug[sug.length-1]:null;if(!last)return "none";var el=last.parentElement,sc=null;while(el&&el!==document.body){var st=getComputedStyle(el);if((st.overflowY==="auto"||st.overflowY==="scroll")&&el.scrollHeight>el.clientHeight+2){sc=el;break;}el=el.parentElement;}return sc?("scrollable "+sc.clientHeight+"/"+sc.scrollHeight):"no scroller"})()');
  const cMinRaw = await clear(false);
  const cMin = await clear(true);
  await send('Emulation.clearDeviceMetricsOverride',{});
  await sleep(800);
  console.log('composer clearance: default='+cDefault+'px min-window-unscrolled='+cMinRaw+'px min-window-scrolled='+cMin+'px list='+scroller);
  if(cDefault!==null&&Number(cDefault)<0){console.log('FAIL: last card under the composer at the default size');process.exit(1);}
  if(cMin!==null&&Number(cMin)<0){console.log('FAIL: last card cannot be brought above the composer at the minimum size');process.exit(1);}
  if(cMinRaw!==null&&Number(cMinRaw)<0&&scroller==='no scroller'){console.log('FAIL: last card is cut off at the minimum size and the list cannot scroll');process.exit(1);}

  try{fs.mkdirSync('ev',{recursive:true});const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('ev/ui.png',Buffer.from(shot.result.data,'base64'));console.log('screenshot: ev/ui.png');}catch(e){console.log('screenshot skipped: '+e.message);}
  console.log('PASS desktop UI');process.exit(0);
})().catch(e=>{console.log('FAIL: '+e);process.exit(1);});

