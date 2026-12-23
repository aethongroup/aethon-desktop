import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const script = 'tools/release/assert-router-shapes.mjs';
const rows = Object.fromEntries(['alpha','beta'].map(p=>[p,{platforms:Object.fromEntries(['windows','linux','web'].map(os=>[os,{tag:`${p}-v1`,file:`${p}.zip`,url:`https://github.com/aethongroup/aethon-desktop/releases/download/${p}-v1/${p}.zip`}]))}]));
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
try {await run('sample',0,21);await run('all',0,45,true);await run('cap',3,2);await run('peer-cap',3,12);await run('broken',1,21);}finally{server.close();}
