import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
await p.setUserAgent(UA);await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:2});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.lang','ar');localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1')});
await p.goto('http://localhost:8899/?lang=ar&cb='+Date.now(),{waitUntil:'networkidle2',timeout:40000});await wait(2500);
await p.evaluate(()=>{const s=document.querySelector('.pg-track')||document.querySelector('#screen');s.scrollTop=s.scrollHeight;});
await wait(900);
console.log(JSON.stringify(await p.evaluate(()=>{
  const dock=document.querySelector('.os-dock').getBoundingClientRect();
  const grid=document.querySelector('.os-grid');
  const tiles=[...grid.querySelectorAll('.app-icon')];const last=tiles[tiles.length-1].getBoundingClientRect();
  const sc=document.querySelector('.pg-track')||document.querySelector('#screen');
  return {dockTop:Math.round(dock.top),lastTileBottom:Math.round(last.bottom),clear:Math.round(dock.top-last.bottom),scrollTop:Math.round(sc.scrollTop),scrollMax:sc.scrollHeight-sc.clientHeight};
})));
await p.screenshot({path:'/tmp/ar-home-maxscroll.png'});
await b.close();
