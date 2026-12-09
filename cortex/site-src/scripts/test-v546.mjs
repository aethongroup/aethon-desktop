import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import worker from '../api-d1/cortex-worker.js';

const api=await readFile('api-d1/cortex-worker.js','utf8');
const client=await readFile('src/cloud-sync.js','utf8');
const ui=await readFile('src/apps/cloud-sync.js','utf8');
const page=await readFile('public/auditor.html','utf8');
const migration=await readFile('api-d1/migrations/0016_auditor_access_governance.sql','utf8');
for(const x of ['createAuditorShare','listAuditorShares','revokeAuditorShare','listAuditorAccessLog','accessAuditorShare','CORTEX-AUDITOR-SHARE:','UPDATE cortex_audit_shares SET last_access_at=?,access_count=access_count+1','/v1/audit-share/access','/v1/security/auditor-shares']) assert.ok(api.includes(x),`worker missing ${x}`);
for(const x of ['createCloudAuditorShare','listCloudAuditorShares','revokeCloudAuditorShare','listCloudAuditorAccessLog']) assert.ok(client.includes(x),`client missing ${x}`);
for(const x of ['Auditor access governance','cs-auditor-create','cs-auditor-refresh','cs-auditor-revoke']) { if(x==='cs-auditor-revoke') assert.ok(ui.includes('data-auditor-revoke')); else assert.ok(ui.includes(x),`UI missing ${x}`); }
for(const x of ['ECDSA-P256-SHA256','crypto.subtle.verify','read-only','/v1/audit-share/access']) assert.ok(page.includes(x),`auditor page missing ${x}`);
for(const x of ['cortex_audit_shares','cortex_auditor_access_log','token_hash TEXT NOT NULL UNIQUE','expires_at INTEGER NOT NULL','revoked_at INTEGER']) assert.ok(migration.includes(x),`migration missing ${x}`);

const report={format:'CORTEX-AUDIT-REPORT',version:1,generatedAt:Date.now(),eventCount:0,events:[]};
let insertedLog=null,insertedShare=null;
class Statement { constructor(sql){this.sql=sql;this.args=[];} bind(...args){this.args=args;return this;} async first(){if(this.sql.includes('UPDATE cortex_audit_shares')&&this.sql.includes('RETURNING id,report_json'))return {id:'share-1',report_json:JSON.stringify({report,signature:'signature',signatureAlgorithm:'ECDSA-P256-SHA256',keyId:'kid',publicKey:{kty:'EC',crv:'P-256',x:'x',y:'y'},verificationHint:'pin key'} )};if(this.sql.includes('SELECT u.id,u.email,u.display_name,s.session_id'))return {id:'user-1',email:'owner@example.test',display_name:'Owner',session_id:'session-1',device_id:null,token_hash:'hashed'};if(this.sql.includes('COUNT(*) AS n')&&this.sql.includes('cortex_audit_shares'))return {n:0};if(this.sql.includes('COUNT(*) AS n')&&this.sql.includes('cortex_audit WHERE'))return {n:0};if(this.sql.includes('cortex_audit_chain_heads'))return null;return null;} async all(){if(this.sql.includes('FROM cortex_audit WHERE'))return {results:[]};return {results:[]};} async run(){if(this.sql.includes('INSERT INTO cortex_auditor_access_log'))insertedLog=this.args;if(this.sql.includes('INSERT INTO cortex_audit_shares'))insertedShare=this.args;return {meta:{changes:1}};} }
const env={ALLOWED_ORIGIN:'https://cortex.example',REPORT_SIGNING_PRIVATE_JWK:'',REPORT_SIGNING_PUBLIC_JWK:'',DB:{prepare:sql=>new Statement(sql),batch:async()=>[]}};
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);env.REPORT_SIGNING_PRIVATE_JWK=JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey));const publicJwk=await crypto.subtle.exportKey('jwk',pair.publicKey);delete publicJwk.d;env.REPORT_SIGNING_PUBLIC_JWK=JSON.stringify(publicJwk);
const createResponse=await worker.fetch(new Request('https://api.example/v1/security/auditor-shares',{method:'POST',headers:{Origin:'https://cortex.example','Content-Type':'application/json',Authorization:'Bearer '+'A'.repeat(43)},body:JSON.stringify({auditorLabel:'Independent reviewer',expiresInHours:24})}),env);
assert.equal(createResponse.status,201);const created=await createResponse.json();assert.equal(created.ok,true);assert.equal(created.delivery.readOnly,true);assert.equal(created.token.length,43);assert.ok(insertedShare);assert.notEqual(insertedShare[2],created.token);assert.equal(insertedShare[3],'Independent reviewer');

const response=await worker.fetch(new Request('https://api.example/v1/audit-share/access',{method:'POST',headers:{Origin:'https://cortex.example','Content-Type':'application/json','CF-Connecting-IP':'203.0.113.8','User-Agent':'CORTEX Auditor Test'},body:JSON.stringify({token:'A'.repeat(43),auditorLabel:'Independent reviewer'})}),env);
assert.equal(response.status,200);const payload=await response.json();assert.equal(payload.ok,true);assert.equal(payload.readOnly,true);assert.equal(payload.report.format,'CORTEX-AUDIT-REPORT');assert.ok(insertedLog);assert.equal(insertedLog[3],'Independent reviewer');assert.notEqual(insertedLog[4],'203.0.113.8');

const dir=await mkdtemp(join(tmpdir(),'cortex546-'));
try {
 const db=join(dir,'schema.sqlite');
 const sql=await readFile('api-d1/cortex-schema.sql','utf8');
 const run=spawnSync('python',['-c',`import sqlite3,sys\nc=sqlite3.connect(':memory:')\nc.executescript(sys.stdin.read())\nprint('schema-ok')`],{input:sql,encoding:'utf8'});
 assert.equal(run.status,0,run.stderr);assert.match(run.stdout,/schema-ok/);
 const migrationRun=spawnSync('python',['-c',`import sqlite3,sys\nc=sqlite3.connect(':memory:')\nc.executescript('CREATE TABLE cortex_users(id TEXT PRIMARY KEY);')\ns=sys.stdin.read()\nc.executescript(s)\nc.executescript(s)\nprint('migration-repeat-ok')`],{input:migration,encoding:'utf8'});
 assert.equal(migrationRun.status,0,migrationRun.stderr);
} finally { await rm(dir,{recursive:true,force:true}); }
console.log('v5.46 auditor access governance tests: PASS');
