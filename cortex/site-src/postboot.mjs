import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome', headless:'new', args:['--no-sandbox','--disable-gpu']});
// A) wallpaper really lands after boot, and a change still works
{
  const p=await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto('http://127.0.0.1:8899/manifest.webmanifest',{waitUntil:'domcontentloaded'});
  await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');localStorage.setItem('omni.theme','"emerald"');sessionStorage.setItem('omni.unlocked','1')});
  await p.goto('http://127.0.0.1:8899/?cb=pb',{waitUntil:'networkidle2'});
  await wait(3200);
  console.log('A after boot:', JSON.stringify(await p.evaluate(()=>{
    const wp=document.getElementById('wp');
    return {cls:document.body.className, wp:wp?(wp.hidden?'hidden':'shown'):'none', wpbg:(wp&&wp.style.background||'').slice(0,50), haswp:document.body.classList.contains('has-wp'), wl:document.body.dataset.wallpaper, blobs:getComputedStyle(document.body,'::before').opacity};
  })));
  // change wallpaper live
  console.log('A after change:', JSON.stringify(await p.evaluate(async()=>{
    localStorage.setItem('omni.wallpaper','"deep"'); document.dispatchEvent(new CustomEvent('omni:wallpaper'));
    await new Promise(r=>setTimeout(r,300));
    const wp=document.getElementById('wp');
    return {wl:document.body.dataset.wallpaper, wpbg:(wp&&wp.style.background||'').slice(0,50), blobs:getComputedStyle(document.body,'::before').opacity};
  })));
  await p.close();
}
// B) Android WebView / APK shell UA must skip the web splash
{
  const p=await b.newPage();
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto('http://127.0.0.1:8899/manifest.webmanifest',{waitUntil:'domcontentloaded'});
  await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('omni.lang','"en"');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
  await p.goto('http://127.0.0.1:8899/?cb=wv',{waitUntil:'domcontentloaded'});
  await wait(900);
  console.log('B webview:', JSON.stringify(await p.evaluate(()=>({launch:document.documentElement.dataset.launch, overlay:!!document.querySelector('[data-aethon-splash]')}))));
  await p.close();
}
await b.close();
