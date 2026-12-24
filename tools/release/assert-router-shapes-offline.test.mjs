import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const script = 'tools/release/assert-router-shapes.mjs';
// THE ROWS CARRY A DIGEST, BECAUSE THE DIGEST DOCUMENT'S KEY NOW CARRIES IT (2026-12-24): the origin's
// per-product probe asks /sha256/<product>/<os>/<digest>, so a fixture row with no sha256 leaves the check
// THE FILE NAME IS ITS OWN FIELD AND IS NOT BUILT FROM THE TAG. The rows used to name the asset `${p}.zip`
// beside the tag `${p}-v1`, which is the shape the 2026-12-18 forge release taught us to stop writing: the
// packer there named forge-web-vvaacfd55.* from a tag that already carried the v. A fixture that models
// "the asset is the tag plus an extension" teaches the next reader the habit, so the file is named for what
// it is (`${os}-bundle.zip`) and the row carries it, which is where a real file name comes from.
// with nothing to ask for and it exits 3 - which is what this test caught the moment the change landed.
const sha = (p,os)=>createHash('sha256').update(`${p}/${os}`).digest('hex');
const rows = Object.fromEntries(['alpha','beta'].map(p=>[p,{platforms:Object.fromEntries(['windows','linux','web'].map(os=>[os,{tag:`${p}-v1`,file:`${os}-bundle.zip`,sha256:sha(p,os),url:`https://github.com/aethongroup/aethon-desktop/releases/download/${p}-v1/${os}-bundle.zip`}]))}]));
let requests = [], mode;
const server = createServer((req,res)=>{
 const path = req.url;
 requests.push({path,ua:req.headers['user-agent'],method:req.method});
 if (path==='/versions.json') {res.writeHead(200,{'content-type':'application/json'}); return res.end(JSON.stringify({products:rows,generated:'fixture'}));}
 if (mode==='cap') {res.writeHead(429);return res.end('quota');}
 if (mode==='peer-cap' && path.startsWith('/worker/')) {res.writeHead(429);return res.end('quota');}
 if (mode==='broken' && path==='/site/latest/alpha/windows') {res.writeHead(404);return res.end('missing');}
 if (path.includes('/version/')) {res.writeHead(200,{'content-type':'application/json'});return res.end('{}');}
 res.writeHead(302,{location:'https://download.example/asset'});res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}`;
async function run(name, expected, count, all=false) {
 mode=name; requests=[];
 const args=[script,'--feed',base+'/versions.json','--base',base+'/site','--peer',base+'/worker'];
 if (all) args.push('--all');
 const p=spawn(process.execPath,args,{stdio:['ignore','pipe','pipe']});let output='';
 p.stdout.on('data',d=>output+=d);p.stderr.on('data',d=>output+=d);
 const rc=await new Promise(r=>p.on('close',r));
 assert.equal(rc,expected,output); assert.equal(requests.length,count,output);
 assert.equal(requests.filter(r=>r.path==='/versions.json').length,1);
 assert.ok(requests.every(r=>r.ua==='aethon-assert-router-shapes/1.0'&&r.method==='GET'));
 if (!all) assert.ok(requests.every(r=>!r.path.endsWith('/web')&&!r.path.endsWith('/linux')));
 console.log(`${name}: ${count} HTTP GETs (1 feed, ${count-1} routes), exit ${rc}; all tagged`);
}
// THE COUNTS MOVED BY TWO ON THE ORIGIN CASES WHEN THE KEY STARTED CARRYING THE DIGEST (2026-12-24): the
// per-product probe now asks the content-addressed object AND the withdrawn stable key, so each product on
// the origin costs one read more. 21/45/2/12/21 became 23/47/2/14/23. The numbers are asserted exactly
// because a check that quietly reads more is a check that quietly costs more - if they move again, say why.
try {await run('sample',0,23);await run('all',0,47,true);await run('cap',3,2);await run('peer-cap',3,14);await run('broken',1,23);}finally{server.close();}
