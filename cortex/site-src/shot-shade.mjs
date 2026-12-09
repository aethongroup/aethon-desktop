import puppeteer from 'puppeteer-core';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-gpu']});
for (const lang of ['ar','en']) {
  const ctx=await b.createBrowserContext(); const p=await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(String(e&&e.message||e).slice(0,120)));
  await p.setUserAgent('Mozilla/5.0 (Linux; Android 14; PJE110; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36');
  await p.setViewport({width:412,height:860,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument((lang)=>{
    localStorage.setItem('aethon_splash_i','0'); localStorage.setItem('omni.lang',lang); localStorage.setItem('omni.homeScroll','"pages"');
    const st={acc:true,calls:[],notifs:[
      {key:'k1',packageName:'com.whatsapp',appName:'WhatsApp',title:lang==='ar'?'سارة':'Sara',text:lang==='ar'?'هتجي الليلة؟':'Are you coming tonight?',time:Date.now()-120000,clearable:true,hasIntent:true},
      {key:'k2',packageName:'com.whatsapp',appName:'WhatsApp',title:lang==='ar'?'مجموعة العائلة':'Family group',text:lang==='ar'?'خمس رسائل جديدة من العائلة، اضغط للفتح والرد على الكل':'Five new messages',time:Date.now()-300000,clearable:true},
      {key:'k3',packageName:'com.android.dialer',appName:lang==='ar'?'الهاتف':'Phone',title:lang==='ar'?'مكالمة فائتة':'Missed call',text:'+20 100 000 0000',time:Date.now()-4000000,clearable:true},
      {key:'k4',packageName:'com.android.dialer',appName:lang==='ar'?'الهاتف':'Phone',title:lang==='ar'?'بريد صوتي':'Voicemail',text:lang==='ar'?'رسالة جديدة':'1 new message',time:Date.now()-90000000,clearable:true}]};
    window.__st=st;
    window.OmniNative={listApps:()=>'[]',listDir:()=>'{"entries":[]}',getIcon:()=>'',
      listNotifications:()=>JSON.stringify(st.notifs),hasNotificationAccess:()=>true,
      dismissNotification:(k)=>{st.calls.push('dismiss:'+k);},openNotification:(k)=>{st.calls.push('open:'+k);},
      dismissAllNotifications:()=>{st.calls.push('dismissAll');},
      getVolume:()=>JSON.stringify({percent:40}),setVolume:()=>{},getBrightness:()=>70,setBrightness:()=>{},canWriteSettings:()=>true,
      getBattery:()=>JSON.stringify({percent:66,charging:true}),isWifiEnabled:()=>true,
      openPanel:()=>{},openSettings:()=>{},requestNotificationAccess:()=>{}};
  },lang);
  await p.goto('http://localhost:8765/',{waitUntil:'networkidle2'}); await wait(2400);
  await p.evaluate(()=>document.getElementById('tb-notif').click()); await wait(800);
  const t=await p.evaluate(()=>{const s=document.getElementById('shade');
    return {text:s.innerText.replace(/\s+/g,' ').slice(0,260), englishTiles:[...s.querySelectorAll('.qs-tile')].map(b=>b.textContent.trim()).filter(x=>/^[A-Za-z ]+$/.test(x)), over:s.scrollWidth>s.clientWidth+2, cards:s.querySelectorAll('.nt-card').length};});
  console.log(lang, JSON.stringify(t), 'errs', JSON.stringify(errs));
  await p.screenshot({path:`/tmp/shade50-${lang}.png`});
  await p.close(); await ctx.close();
}
await b.close();
