const {spawn}=require('child_process');const http=require('http');const fs=require('fs');
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port=9333','--window-size=390,844','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture=/tmp/fake.wav','--user-data-dir=/tmp/cdpprof','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const get=u=>new Promise((res,rej)=>http.get(u,r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>res(d))}).on('error',rej));
(async()=>{
 let tabs;for(let i=0;i<30;i++){try{tabs=JSON.parse(await get('http://127.0.0.1:9333/json'));break}catch(e){await sleep(300)}}
 const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise(r=>ws.onopen=r);let id=0;const pend={};
 ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend[d.id]){pend[d.id](d);delete pend[d.id]}};
 const send=(method,params={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}))});
 const ev=async(e)=>{const r=await send('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true});return r.result.result&&r.result.result.value};
 const shot=async n=>{const r=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('/downloads/'+n+'.png',Buffer.from(r.result.data,'base64'))};
 await send('Emulation.setDeviceMetricsOverride',{width:+(process.env.W||390),height:+(process.env.H||844),deviceScaleFactor:2,mobile:true});
 await send('Page.enable');
 await send('Page.navigate',{url:process.argv[2]});await sleep(2500);
 const steps=require(process.argv[3]);
 await steps({ev,shot,sleep,send});
 chrome.kill();process.exit(0);
})();
