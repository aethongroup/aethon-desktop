#!/usr/bin/env node
// Run in Chromium against the real renderer. Only its data and localization dependencies are fixtures;
// no account login, remote request, or model call. With --source you can point at a known broken revision.
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const defaultSource = new URL('../src/apps/cloud-sync.js', import.meta.url);
const sourceOpt=process.argv.indexOf('--source');
const source=await readFile(sourceOpt<0?defaultSource:process.argv[sourceOpt+1],'utf8');
const pack=JSON.parse(await readFile(new URL('../public/i18n/es.json',import.meta.url),'utf8'));
assert.notEqual(pack['Sign in'],'Sign in');
// Keep the old wrong translation in the fixture deliberately. Removing dictionary cells alone
// must not pass this test: the renderer must never ask a translator for a boolean attribute.
const language=`const pack=${JSON.stringify({...pack,disabled:'deshabilitado'})};export const t=k=>pack[k]??k;`;
const deps=source.match(/import\s*\{([^}]+)\}\s*from\s*'\.\.\/cloud-sync\.js'/)?.[1].split(',').map(k=>k.trim()).filter(Boolean);
assert(deps?.includes('getCloudSyncDiagnostics'));
const diag={configured:false,authenticated:false,queuedChanges:0,devices:[],sessions:[],changes:[],pending:[],queue:[]};
const cloud=deps.map(name=>name==='getCloudSyncDiagnostics'?`export const ${name}=()=>({...${JSON.stringify(diag)},...window.fixture});`:`export const ${name}=async()=>({ok:false,reason:'fixture'});`).join('\n');
const ids=['signin','device-register','device-refresh','session-refresh','password-change','policy-refresh','policy-save','security-refresh','audit-verify','audit-export','audit-anchor','audit-anchors','audit-signed-report','auditor-create','auditor-refresh','mfa-status','mfa-start','mfa-confirm','mfa-disable','mfa-recovery','sync'];
const html=`<!doctype html><html lang="es"><head><meta charset="utf-8"></head><body><main></main><pre id="proof">NOT RUN</pre><script type="module">
import {renderCloudSync} from '/src/apps/cloud-sync.js';
let results=[]; const ids=${JSON.stringify(ids)}; const board=document.querySelector('main');
try {
  for(const [configured,authenticated,queuedChanges,want] of [[false,false,0,21],[true,false,0,20],[true,true,0,1],[true,true,2,0]]){
    window.fixture={configured,authenticated,queuedChanges};renderCloudSync(board);
    let disabled=0,clicks=0;
    for(const id of ids){
      const b=board.querySelector('#cs-'+id), expected=id==='signin'?!configured:id==='sync'?(!authenticated||!queuedChanges):!authenticated;
      if(!b||b.disabled!==expected)throw Error(id+' expected disabled='+expected+'; got '+b?.disabled);
      if(expected){disabled++;b.addEventListener('click',()=>clicks++);b.click();}
    }
    if(disabled!==want||clicks!==0)throw Error('Expected '+want+' blocked controls and zero clicks; got '+disabled+' and '+clicks);
    results.push(disabled);
  }
  document.querySelector('#proof').textContent='PASS DOM: '+results.join(',')+' disabled; zero click events on blocked controls';
}catch(e){document.querySelector('#proof').textContent='FAIL DOM: '+e.message;}
</script></body></html>`;
const routes={'/':html,'/src/apps/cloud-sync.js':source,'/src/i18n.js':language,'/src/cloud-sync.js':cloud};
const server=http.createServer((req,res)=>{
  if(!Object.hasOwn(routes,req.url)){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':req.url==='/'?'text/html; charset=utf-8':'text/javascript; charset=utf-8'}).end(routes[req.url]);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const profile=await mkdtemp(join(tmpdir(),'cloud-sync-dom-'));
try {
  const url=`http://127.0.0.1:${server.address().port}/`;
  const proc=spawn(process.env.CHROME||'google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-background-networking',`--user-data-dir=${profile}`,'--virtual-time-budget=5000','--dump-dom',url],{stdio:['ignore','pipe','pipe']});
  let stdout='',stderr='';proc.stdout.on('data',s=>stdout+=s);proc.stderr.on('data',s=>stderr+=s);
  const [rc]=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{proc.kill();reject(Error('Chromium fixture timed out'));},25000);
    proc.on('error',e=>{clearTimeout(timer);reject(e);});proc.on('close',(...a)=>{clearTimeout(timer);resolve(a);});
  });
  assert.equal(rc,0,stderr.slice(-1000));
  const line=stdout.match(/<pre id="proof">([^<]*)<\/pre>/)?.[1];
  assert.match(line??'',/^PASS DOM: 21,20,1,0 disabled; zero click events on blocked controls$/,line||'browser did not run fixture');
  console.log(line);
}finally{server.close();await rm(profile,{force:true,recursive:true});}
