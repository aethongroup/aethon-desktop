#!/usr/bin/env node
/* routegate - a route the page claims must be a route the page can reach.
   11 Dec 2026: the shipped page carried a whole cloud reader behind CLOUDOK, a flag initialised to 0
   and never assigned 1 in any commit. Nothing failed, because nothing asked whether a documented
   route was reachable. This asks.
   Three checks, each able to go red on its own:
   1. every api('x') call site in the built page is a route the built worker serves;
   2. no flag that gates code is stuck at a falsy value (every assignment falsy, yet used in a condition);
   3. the routes named in ROUTES below are in the state this file says they are in.
   Usage: node gate/routegate.mjs <index.html> <_worker.js> */
import fs from 'fs';
const [pg, wk] = process.argv.slice(2);
if(!pg||!wk){console.log('usage: routegate.mjs <index.html> <_worker.js>');process.exit(2)}
const P=fs.readFileSync(pg,'utf8'), W=fs.readFileSync(wk,'utf8');
let bad=0;
const fail=m=>{console.log('FAIL '+m);bad++};
const ok=m=>console.log('ok   '+m);

/* 1. the page never calls a route the worker does not serve */
const pageRoutes=[...new Set([...P.matchAll(/\bapi\(\s*'([a-z0-9_-]+)'/g)].map(m=>m[1]))];
const workerRoutes=new Set([...W.matchAll(/['"`]\/api\/([a-z0-9_-]+)['"`]/g)].map(m=>m[1]));
for(const r of pageRoutes) workerRoutes.has(r)?ok('route /api/'+r+' is served by the worker'):fail('the page calls /api/'+r+' and the worker does not serve it');
if(!pageRoutes.length) fail('the page calls no api route at all, so this gate measured nothing');

/* 2. a flag that gates code must be able to be true.
   The only exemptions are build-time flags, which build.py substitutes before the page ships, and each
   one has to say here why it can legitimately be false in a shipped build. */
const ALLOW={DIAG:'build-time: build.py substitutes __DIAG__ (true in a --diag build, false otherwise)'};
const names=[...new Set([...P.matchAll(/\b([A-Z][A-Z0-9_]{2,})\s*=/g)].map(m=>m[1]))];
for(const n of names){
  const asg=[...P.matchAll(new RegExp('\\b'+n+'\\s*=\\s*([^;,\\n]*)','g'))].map(m=>m[1].trim());
  const falsy=asg.every(v=>/^(0|null|false|''|""|``)$/.test(v));
  const used=new RegExp('(if\\s*\\([^)]*\\b'+n+'\\b|!\\s*'+n+'\\b|\\b'+n+'\\s*(&&|\\|\\||\\?))').test(P);
  if(falsy&&used&&asg.length>=1&&!ALLOW[n]) fail('flag '+n+' is only ever assigned a falsy value ('+asg.join(' | ')+') and it gates code, so that code cannot run');
}
if(!names.length) fail('no flags found, so this check measured nothing');
ok('flag check covered '+names.length+' upper-case flags');

/* 3. what this file says about the routes the product claims */
const ROUTES={
  login:'on',  state:'on',  op:'on',  ops:'on',  users:'on',  export:'on',  wipe:'on',  voice:'on',
  photo:'off - no reader ships on this route: the page reads photos on the phone itself, and the worker route stays for the day a fallback is built'
};
for(const [r,state] of Object.entries(ROUTES)){
  const called=pageRoutes.includes(r), served=workerRoutes.has(r);
  if(state==='on'){ called?ok('/api/'+r+' is claimed on and is called'):fail('/api/'+r+' is claimed on and the page never calls it') }
  else { called?fail('/api/'+r+' is claimed off ('+state+') and the page calls it anyway'):ok('/api/'+r+' is claimed off and is not called ('+state.split(' - ')[0]+')') ;
         served?ok('/api/'+r+' is still served by the worker, unused'):ok('/api/'+r+' is not served by the worker either') }
}
console.log(bad?('routegate: '+bad+' FAIL'):'routegate: no FAIL');
process.exit(bad?1:0);
