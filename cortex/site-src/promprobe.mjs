import puppeteer from 'puppeteer-core';
import { createRequire } from 'node:module'; const sharp = createRequire('/tmp/cf/node_modules/')('sharp');
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage();
await p.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
const cdp=await p.target().createCDPSession();
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:300,downloadThroughput:Math.round(300*1024/8),uploadThroughput:Math.round(300*1024/8)});
await p.goto('http://localhost:8899/?cb='+Date.now(),{waitUntil:'domcontentloaded'});
const probe=()=>p.evaluate(()=>{
  const boot=document.getElementById('cortexboot');
  const cands=[boot].filter(Boolean).concat([...document.querySelectorAll('body > div, body > section')].filter(e=>{const s=getComputedStyle(e);return s.position==='fixed'&&s.zIndex!=='auto'&&parseFloat(s.zIndex)>1000;}));
  return cands.map(e=>{
    const ds=[...e.querySelectorAll('*')];
    const promoted=ds.filter(d=>{const s=getComputedStyle(d);return (s.willChange&&s.willChange!=='auto')||s.perspective!=='none'||s.transformStyle!=='flat';});
    const r=e.getBoundingClientRect(); const img=e.querySelector('img');
    return {id:e.id||'', cls:String(e.className||'').slice(0,20), kids:ds.length, promoted:promoted.length,
      promotedSample:promoted.slice(0,2).map(d=>getComputedStyle(d).willChange||getComputedStyle(d).perspective),
      box:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)],
      markBox: img?(()=>{const m=img.getBoundingClientRect();return [Math.round(m.x),Math.round(m.y),Math.round(m.width),Math.round(m.height)];})():null,
      opacity:getComputedStyle(e).opacity};
  });
});
let seen=[];
for (let i=0;i<40;i++){ await new Promise(r=>setTimeout(r,100)); const c=await probe(); const boot=c.find(x=>x.id==='cortexboot'); if(boot&&boot.kids>0){ seen=c; break; } }
console.log('cover probes:', JSON.stringify(seen));
// the mark must still render: sample the centre of the cover for non-background colours
const buf=await p.screenshot({type:'png'});
const {data,info}=await sharp(buf).greyscale().raw().toBuffer({resolveWithObject:true});
const cx=Math.floor(info.width/2), cy=Math.floor(info.height/2);
let bright=0,total=0; for(let y=cy-80;y<cy+80;y++)for(let x=cx-80;x<cx+80;x++){const v=data[y*info.width+x];total++;if(v>60)bright++;}
console.log(`mark region: ${(100*bright/total).toFixed(1)}% of sampled pixels above the fill -> ${bright/total>0.01?'mark visible':'MARK MISSING'}`);
await b.close();
