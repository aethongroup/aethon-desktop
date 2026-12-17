import http from 'http';import fs from 'fs';import path from 'path';
import {makeD1} from '/tmp/t/d1.mjs';
const mod=await import('/downloads/mahdy3/_worker.js?'+Date.now());const W=mod.default;
const D=makeD1();
const KV=new Map();
if(process.env.SEED){const s=fs.readFileSync(process.env.SEED,'utf8');KV.set('state',s)}
const AI={async run(m,o){const M=String(m);console.log('AICALL',M.slice(0,60),'hasSCANJ',!!process.env.SCANJ);
 if(process.env.QUOTA=='1'&&!/whisper/.test(M))throw new Error("AiError: AiError: you have used up your daily free allocation of 10,000 neurons, please upgrade to Cloudflare's Workers Paid plan if you would like to continue usage. (test)");
 if(M.includes('whisper'))return {text:process.env.WHISPER||'باع عميل تجريبي ١٠ شكاير أسمنت بسعر ١٠٠'};
 if(/llama-3\.1/.test(M))return {response:process.env.VOICEJSON||'{"rows":[{"type":"sale","name":"عميل تجريبي","item":"ش أسود","qty":10,"price":100}]}'};
 return {response:process.env.SCANJ||'{"kind":"invoice","invoice":{"customer":"عميل تجريبي","date":"","paid":0,"rows":[{"item":"أسمنت","qty":10,"price":100}]}}'}}};
const env={LEDGER:D,DB:{async get(k){return KV.has(k)?KV.get(k):null},async put(k,v){KV.set(k,String(v))},async delete(k){KV.delete(k)},async list(o){const pre=(o&&o.prefix)||'';return {keys:[...KV.keys()].filter(k=>k.startsWith(pre)).map(name=>({name})),list_complete:true}}},
 AI,
 ASSETS:{async fetch(req){const u=new URL(req.url);let p=u.pathname;if(p=='/'||!p.includes('.'))p='/index.html';try{const b=fs.readFileSync(path.join('/downloads/mahdy3',p));return new Response(b,{status:200})}catch(e){return new Response('nf',{status:404})}}}};
http.createServer(async(req,res)=>{try{const body=await new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>r(d))});
 if(/^\/api\/(photo|voice)/.test(req.url)&&req.method=='POST'){try{const j=JSON.parse(body);const k=j.img?'photo':'voice';fs.writeFileSync('/tmp/t/req_'+k+'.json',JSON.stringify({url:req.url,len:(j.img||j.audio||'').length,head:j.mode||''}));fs.writeFileSync('/tmp/t/req_'+k+'.b64',String(j.img||j.audio||''))}catch(e){}}
 if(req.url.startsWith('/_patch')){try{const j=JSON.parse(body||'{}');const core=JSON.parse(D._doc.get('core'));
  if(j.enrUntil!==undefined)core.enrUntil=j.enrUntil;
  for(const u of core.users||[]){if((j.id&&u.id==j.id)||(j.name&&u.name==j.name)){if(j.enr===null)delete u.enr;else if(j.enr!==undefined)u.enr=j.enr;if(j.delHash){delete u.hash;delete u.salt}}}
  D._doc.set('core',JSON.stringify(core));D._meta.set('ver',(+D._meta.get('ver')||0)+1);
  res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({ok:1,until:core.enrUntil||0,users:(core.users||[]).map(u=>({id:u.id,name:u.name,hasPin:!!u.hash,enr:u.enr||0}))}));return}catch(e){res.writeHead(500);res.end(String(e));return}}
 if(req.url.startsWith('/_dump')){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({doc:D._doc.size,meta:[...D._meta],kv:[...KV.keys()]}));return}
 const R=new Request('http://x'+req.url,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:body});
 const rr=await W.fetch(R,env);res.writeHead(rr.status,Object.fromEntries(rr.headers));res.end(Buffer.from(await rr.arrayBuffer()))}catch(e){res.writeHead(500);res.end(String(e&&e.stack||e))}}).listen(8811,()=>console.log('on 8811'));
