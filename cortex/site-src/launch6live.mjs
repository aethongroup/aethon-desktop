import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
async function run(tag,appMode,w,h){
  const url='https://cortex-datum.pages.dev';
  const args=['--no-sandbox','--disable-gpu']; if(appMode)args.push('--app='+url+'/manifest.webmanifest');
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args});
  if(appMode)await wait(900);
  const p=(await b.pages())[0];
  await p.setUserAgent(UA); await p.setViewport({width:w,height:h,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto(url+'/manifest.webmanifest',{waitUntil:'domcontentloaded'});
  await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
  const t0=Date.now(); p.goto(url+'/?cb='+tag,{waitUntil:'domcontentloaded'}).catch(()=>{});
  let first=null, gone=null, seen=false;
  for(let i=0;i<45;i++){
    await wait(80);
    try{const st=await p.evaluate(()=>{
      const ov=document.getElementById('cortexopen');
      if(!ov) return {ov:false};
      const kids=[...ov.querySelectorAll('div')];
      const mk=kids.find(e=>(e.style.backgroundImage||'').indexOf('cortex-mark')>=0||(e.style.backgroundImage||'').indexOf('icon-splash')>=0);
      const r=mk?mk.getBoundingClientRect():null;
      return {ov:true, mark:r?[Math.round(r.width),Math.round(r.height),Math.round(r.left+r.width/2),Math.round(r.top+r.height/2)]:null};
    });
    if(st.ov&&!seen){seen=true;first={t:Date.now()-t0,...st};}
    if(!st.ov&&seen&&!gone){gone={t:Date.now()-t0};break;}
    }catch(e){}
  }
  console.log(tag, w+'x'+h, 'firstFrame', JSON.stringify(first), 'goneAt', gone?gone.t:'-', 'shortSide', Math.min(w,h), 'pct', first&&first.mark?(100*first.mark[0]/Math.min(w,h)).toFixed(1):'-');
  await b.close();
}
await run('tab',false,390,844);
await run('installed',true,390,844);
await run('tab-land',false,844,390);
await run('installed-land',true,844,390);
