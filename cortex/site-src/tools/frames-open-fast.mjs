// Cold load, throttled, captured frame by frame. The question is not "is the opening screen there at
// the end" but "was there ever a frame that showed the app interface before it". Every frame from the
// first paint is classified from its pixels: the app's home grid puts bright text and icons in the
// bottom quarter, the opening screen does not.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require2 = createRequire('/tmp/cf/node_modules/'); const sharp = require2('sharp');
const UA='Mozilla/5.0 (Linux; Android 14; PJE110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const srv=spawn('python3',['-m','http.server','8899','--directory','public'],{stdio:'ignore'}); await wait(800);
mkdirSync('/downloads/frames',{recursive:true});
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',userDataDir:'/tmp/fr-'+Date.now(),args:['--no-sandbox','--disable-gpu']});
const p=await b.newPage(); await p.setUserAgent(UA);
await p.setViewport({width:390,height:842,isMobile:true,hasTouch:true,deviceScaleFactor:1});
await p.setCacheEnabled(false);
const cdp=await p.target().createCDPSession();
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:400,downloadThroughput:Math.round(4000*1024/8),uploadThroughput:Math.round(4000*1024/8)});
await cdp.send('Page.enable');
const frames=[];
cdp.on('Page.screencastFrame', async ({data, sessionId, metadata}) => {
  frames.push({t:metadata.timestamp, data});
  try { await cdp.send('Page.screencastFrameAck',{sessionId}); } catch {}
});
await p.evaluateOnNewDocument(()=>{localStorage.setItem('omni.welcome','1');sessionStorage.setItem('omni.unlocked','1');localStorage.setItem('aethon_splash_i','0');});
await cdp.send('Page.startScreencast',{format:'jpeg',quality:75,everyNthFrame:1,maxWidth:390,maxHeight:842});
const t0=Date.now();
await p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'}).catch(()=>{});
// Keep capturing until the app has actually painted (or 25s), so the sequence proves the ORDER of
// opening screen and interface, not just the first 9 seconds.
for (let i = 0; i < 50; i++) {
  await wait(500);
  const last = frames.length ? Buffer.from(frames[frames.length - 1].data, 'base64') : null;
  if (!last) continue;
  const { data, info } = await sharp(last).greyscale().raw().toBuffer({ resolveWithObject: true });
  const h = info.height, w = info.width, bottomStart = Math.floor(h * 0.72);
  let bright = 0; for (let y = bottomStart; y < h; y++) for (let x = 0; x < w; x++) if (data[y * w + x] > 140) bright++;
  if (bright > 150) { await wait(600); break; }
}
await cdp.send('Page.stopScreencast').catch(()=>{});
await b.close(); srv.kill();
// classify
const out=[];
for (let i=0;i<frames.length;i++){
  const buf=Buffer.from(frames[i].data,'base64');
  const {data,info}=await sharp(buf).greyscale().raw().toBuffer({resolveWithObject:true});
  const h=info.height,w=info.width; const bottomStart=Math.floor(h*0.72);
  let brightBottom=0, lumaSum=0;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const v=data[y*w+x]; lumaSum+=v; if(y>=bottomStart && v>140) brightBottom++; }
  const mean=lumaSum/(w*h);
  // A near-white frame is the browser's own empty page before the document commits, not our app.
  const kind = mean>235 ? 'BLANK' : (brightBottom>150 ? 'APP' : (mean<8 ? 'BLANK' : 'SPLASH'));
  out.push({i, at:Math.round(frames[i].t*1000), kind, brightBottom, mean:Math.round(mean)});
}
writeFileSync('/tmp/frames.json',JSON.stringify(out,null,1));
const seq=out.map(f=>f.kind);
const firstPaint=seq.findIndex(k=>k!=='BLANK');
const firstSplash=seq.indexOf('SPLASH', firstPaint<0?0:firstPaint), firstApp=seq.indexOf('APP', firstPaint<0?0:firstPaint);
console.log('frames',out.length);
console.log('sequence', seq.join(' '));
console.log('first painted frame index', firstPaint, seq[firstPaint], '| first splash', firstSplash, '| first app', firstApp);
const violation = firstApp!==-1 && (firstSplash===-1 || firstApp<firstSplash);
console.log(violation ? 'FAIL: a frame showed the app interface before the opening screen' : 'PASS: no frame showed the app interface before the opening screen');
