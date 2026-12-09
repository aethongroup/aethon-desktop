import puppeteer from 'puppeteer-core';
const URL='http://127.0.0.1:8899/index.html';
const cases=[
 ['ar-EG phone, nothing stored','ar-EG','ar',true],
 ['de-DE phone, nothing stored','de-DE','de',false],
 ['ja-JP phone, nothing stored','ja-JP','ja',false],
 ['unsupported xx-YY phone','xx-YY','en',false],
];
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--lang=ar-EG']});
for (const [name,loc,wantLang,wantRtl] of cases){
  const c=await b.createBrowserContext();
  const p=await c.newPage();
  await p.setExtraHTTPHeaders({'Accept-Language':loc});
  await p.evaluateOnNewDocument((l)=>{Object.defineProperty(navigator,'language',{get:()=>l});Object.defineProperty(navigator,'languages',{get:()=>[l]});},loc);
  await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; CPH2591) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36');
  await p.goto(URL,{waitUntil:'networkidle2',timeout:45000});
  await new Promise(r=>setTimeout(r,2500));
  const got=await p.evaluate(()=>({lang:document.documentElement.lang,dir:document.documentElement.dir,head:(document.body.innerText||'').replace(/\s+/g,' ').slice(0,60),stored:localStorage.getItem('omni.lang')}));
  const ok = got.lang===wantLang && (got.dir==='rtl')===wantRtl;
  console.log((ok?'PASS':'FAIL'),'|',name,'| lang',got.lang,'dir',got.dir,'| stored',got.stored,'|',got.head.slice(0,40));
  await p.close(); await c.close();
}
// stored choice beats the device
const c=await b.createBrowserContext(); const p=await c.newPage();
await p.evaluateOnNewDocument(()=>{Object.defineProperty(navigator,'language',{get:()=>'ar-EG'});Object.defineProperty(navigator,'languages',{get:()=>['ar-EG']});});
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
await p.goto(URL,{waitUntil:'domcontentloaded',timeout:45000});
await p.evaluate(()=>localStorage.setItem('omni.lang',JSON.stringify('fr')));
await p.goto(URL,{waitUntil:'networkidle2',timeout:45000}); await new Promise(r=>setTimeout(r,2500));
const g2=await p.evaluate(()=>({lang:document.documentElement.lang,dir:document.documentElement.dir}));
console.log((g2.lang==='fr'&&g2.dir==='ltr'?'PASS':'FAIL'),'| stored fr beats ar-EG device | lang',g2.lang,'dir',g2.dir);
await b.close();
