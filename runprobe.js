const puppeteer=require('puppeteer'); const fs=require('fs');
(async()=>{
  const js=fs.readFileSync('/tmp/fit-raw.js','utf8');
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
  const p=await b.newPage();
  await p.setViewport({width:844,height:364,deviceScaleFactor:1});
  await p.goto('http://127.0.0.1:8899/site.html',{waitUntil:'load'});
  await new Promise(r=>setTimeout(r,2500));
  await p.evaluate(async()=>{
    try{ if(typeof boot==='function') await boot(); }catch(e){}
    document.querySelectorAll('.screen').forEach(s=>s.classList.remove('hidden'));
    const off=document.getElementById('off'); if(off){off.classList.add('hidden');off.style.display='none';}
    try{ if(typeof applyTheme==='function') applyTheme(); }catch(e){}
    var ids=(typeof appIds==='function')?appIds():Object.keys(APPDEF);
    if(!S.settings)S.settings={}; if(!S.settings.mx)S.settings.mx={};
    S.settings.mx.pins=ids.slice(); try{save(true)}catch(e){} try{buildHomeGrid()}catch(e){}
  });
  const out=await p.evaluate(js);
  console.log(out);
  await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
