const puppeteer = require('puppeteer');
(async () => {
  const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox']});
  const p = await b.newPage();
  await p.setViewport({width:844,height:364,deviceScaleFactor:1});
  const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,120)));
  await p.goto('http://127.0.0.1:8899/site.html',{waitUntil:'load'});
  await new Promise(r=>setTimeout(r,2500));
  const seed = await p.evaluate(() => {
    try{
      document.querySelectorAll('.screen').forEach(s=>s.classList.remove('hidden'));
      var ids=(typeof appIds==='function')?appIds():Object.keys(APPDEF);
      if(!S.settings)S.settings={}; if(!S.settings.mx)S.settings.mx={};
      S.settings.mx.pins=ids.slice(); try{save(true)}catch(e){} try{buildHomeGrid()}catch(e){}
      var g=document.getElementById('homegrid');
      return {ids:ids.length,tiles:g?g.querySelectorAll('button,.lapp').length:0,sh:g?g.scrollHeight:0,ch:g?g.clientHeight:0,cls:(document.querySelector('.screen')||{}).className};
    }catch(e){return {err:String(e)}}
  });
  const out = await p.evaluate(async () => {
    const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const nm=e=>(e.querySelector('span')||e).textContent.replace(/\s+/g,' ').trim().slice(0,26);
    const grid=document.getElementById('homegrid'); const o={};
    grid.scrollTop=0; await frame();
    let clip=grid.getBoundingClientRect();
    let tiles=[].slice.call(grid.querySelectorAll('button,.lapp')).filter(e=>{const r=e.getBoundingClientRect();return r.width>=24&&r.height>=24;});
    o.tiles=tiles.length; o.gridTop=Math.round(clip.top); o.gridBottom=Math.round(clip.bottom);
    o.clientH=grid.clientHeight; o.scrollH=grid.scrollHeight; o.scrollable=grid.scrollHeight>grid.clientHeight+1;
    if(!tiles.length){o.err='no tiles';return o;}
    o.lastBefore=(()=>{const r=tiles[tiles.length-1].getBoundingClientRect();return nm(tiles[tiles.length-1])+' '+Math.round(r.top)+'..'+Math.round(r.bottom)})();
    grid.scrollTop=grid.scrollHeight; await frame();
    clip=grid.getBoundingClientRect(); o.scrollTopAfter=Math.round(grid.scrollTop); o.scrollHAfter=grid.scrollHeight;
    const inside=r=>r.top>=clip.top-1&&r.bottom<=clip.bottom+1;
    const foldN=[]; tiles.forEach(e=>{const r=e.getBoundingClientRect(); if(!inside(r)) foldN.push(nm(e)+' '+Math.round(r.top)+'..'+Math.round(r.bottom));});
    o.foldAfterN=foldN.length; o.foldAfter=foldN.slice(0,16);
    const last=tiles[tiles.length-1]; const lr=last.getBoundingClientRect();
    o.lastAfter=nm(last)+' '+Math.round(lr.top)+'..'+Math.round(lr.bottom); o.lastReachable=inside(lr);
    o.maxScroll=grid.scrollHeight-grid.clientHeight;
    grid.scrollTop=0; return o;
  });
  console.log(JSON.stringify({seed,out,errs},null,1));
  await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
