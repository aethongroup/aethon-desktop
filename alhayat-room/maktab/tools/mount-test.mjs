import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const api=spawn('node',['server/server.mjs'],{cwd:'/workspace/maktab',stdio:'ignore',env:{...process.env,PORT:'4221'}});
const TYPES={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2','.json':'application/json'};
const ROOT='/workspace/maktab';
const srv=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://x');
  if(u.pathname.startsWith('/api')){
    const pr=http.request({host:'127.0.0.1',port:4221,path:req.url,method:req.method,headers:req.headers},(r)=>{res.writeHead(r.statusCode,r.headers);r.pipe(res);});
    pr.on('error',()=>{res.writeHead(502);res.end('api down');}); req.pipe(pr); return;
  }
  let rel=u.pathname.replace(/^\/maktab\/?/,'') || 'index.html';
  const candidates=[path.join(ROOT,'web',rel), path.join(ROOT,rel)];
  const f=candidates.find(c=>fs.existsSync(c)&&fs.statSync(c).isFile());
  if(!f){res.writeHead(404);res.end('nf '+rel);return;}
  res.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});
  fs.createReadStream(f).pipe(res);
});
await wait(1800);
await new Promise(r=>srv.listen(4222,r));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--hide-scrollbars'],headless:'new'});
const p=await b.newPage(); const errs=[];
p.on('pageerror',e=>errs.push('pageerror '+e.message)); p.on('console',m=>{if(m.type()==='error')errs.push('console '+m.text());});
await p.setViewport({width:1100,height:760,deviceScaleFactor:1});
await p.goto('http://localhost:4222/maktab/?embed=1&lang=ar&theme=dark',{waitUntil:'domcontentloaded'}); await wait(3000);
const info=await p.evaluate(()=>({nodes:document.querySelectorAll('.orb-node').length, lang:document.documentElement.lang, accent:getComputedStyle(document.body).getPropertyValue('--accent').trim(), hub:document.querySelector('.orb-hub b')?.textContent}));
await p.screenshot({path:'/workspace/maktab/shots/orbit/mount-prefixed-ar.png'});
console.log('prefixed mount', JSON.stringify(info), errs.slice(0,3));
await b.close(); srv.close(); api.kill();
