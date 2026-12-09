import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage();
p.on('pageerror',e=>console.log('ERR',String(e&&e.message||e).slice(0,140)));
await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36');
await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
await p.evaluateOnNewDocument(()=>{
  localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.lang','en'); localStorage.setItem('omni.homeScroll','"pages"');
  const st={acc:true,calls:[],notifs:[{key:'a',packageName:'com.x',appName:'X',title:'First',text:'one',time:Date.now()-60000}]};
  window.__st=st;
  window.OmniNative={listApps:()=>'[]',listDir:()=>'{"entries":[]}',getIcon:()=>'',
    listNotifications:()=>JSON.stringify(st.notifs),hasNotificationAccess:()=>true,
    getVolume:()=>50,setVolume:()=>{},getBrightness:()=>70,setBrightness:()=>{},canWriteSettings:()=>true,
    getBattery:()=>JSON.stringify({percent:50}),isWifiEnabled:()=>false,openPanel:()=>{},openSettings:()=>{}};
});
await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(2400);
const cdp=await p.createCDPSession();
const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:(type==='touchEnd')?[]:[{x,y,id:1}]});
await p.evaluate(()=>document.getElementById('tb-notif').click()); await wait(700);
const c=await p.evaluate(()=>{const c=document.querySelector('.nt-card.nat-card');const r=c.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};});
console.log('card at',JSON.stringify(c),'open',await p.evaluate(()=>document.getElementById('shade').classList.contains('open')));
await touch('touchStart',c.x,c.y); await wait(100);
await p.evaluate(()=>{ window.__st.notifs=window.__st.notifs.concat([{key:'live1',packageName:'com.new',appName:'New',title:'Arrived now',text:'while held'}]); window.dispatchEvent(new Event('omni-notifications')); });
await wait(300);
console.log('while held, has new?',await p.evaluate(()=>/Arrived now/.test(document.getElementById('shade').innerText)));
await touch('touchEnd',c.x,c.y); await wait(600);
console.log('after release, has new?',await p.evaluate(()=>/Arrived now/.test(document.getElementById('shade').innerText)));
console.log('shade open?',await p.evaluate(()=>document.getElementById('shade').classList.contains('open')));
console.log('native notifs',await p.evaluate(()=>window.__st.notifs.length));
await p.evaluate(()=>{ window.dispatchEvent(new Event('omni-notifications')); }); await wait(400);
console.log('after manual event, has new?',await p.evaluate(()=>/Arrived now/.test(document.getElementById('shade').innerText)));
await b.close();
