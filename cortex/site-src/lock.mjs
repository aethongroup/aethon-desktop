import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
let f=[];
for(const [lang,theme,native] of [['en','emerald',1],['ar','frost',1],['en','emerald',0]]){
 const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,90)));
 await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
 await p.evaluateOnNewDocument((l,t,n)=>{if(!sessionStorage.getItem('t0')){sessionStorage.setItem('t0','1');localStorage.clear();}localStorage.setItem('aethon_splash_i','0');localStorage.setItem('omni.lang',l);localStorage.setItem('omni.theme',JSON.stringify(t));if(n)window.OmniNative={listApps:()=>'[]'};},lang,theme,native);
 await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'});await wait(2500);
 const has=await p.evaluate(()=>!!document.getElementById('lockscreen'));
 let ok=true,txt='';
 if(native){ txt=await p.evaluate(()=>document.querySelector('#lockscreen .lk-time').textContent+' | '+document.querySelector('#lockscreen .lk-date').textContent);
  await p.screenshot({path:`/tmp/lock-${lang}.png`});
  // swipe up
  await p.mouse.move(206,700);await p.mouse.down();await p.mouse.move(206,500,{steps:8});await p.mouse.up();await wait(800);
  const gone=await p.evaluate(()=>!document.getElementById('lockscreen'));
  // reload in same session: stays unlocked
  await p.reload({waitUntil:'networkidle2'});await wait(2000);
  const again=await p.evaluate(()=>!!document.getElementById('lockscreen'));
  ok=has&&gone&&!again; txt+=` gone=${gone} reshown=${again}`;
 } else ok=!has;
 ok=ok&&!errs.length; console.log(ok?'ok':'FAIL',lang,native?'native':'web',has,txt,errs);if(!ok)f.push(lang+native);await p.close();}
console.log('FAILS',JSON.stringify(f));await b.close();
