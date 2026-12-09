import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker from '../api-d1/cortex-worker.js';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const api=await read('../api-d1/cortex-worker.js');
const client=await read('../src/cloud-sync.js');
const ui=await read('../src/apps/cloud-sync.js');
const wrangler=await read('../api-d1/cortex-wrangler.toml');
assert.equal(typeof worker.fetch,'function');
for(const token of ['createAuditAnchor','listAuditAnchors','AUDIT_ANCHORS','audit_chain_must_be_fully_valid_before_anchoring','audit_anchor_conflict','audit_anchor_storage_verification_failed','/v1/security/audit/anchors']) assert.ok(api.includes(token),`worker missing ${token}`);
for(const token of ['createCloudAuditAnchor','listCloudAuditAnchors','/v1/security/audit/anchors']) assert.ok(client.includes(token),`client missing ${token}`);
for(const token of ['Create external anchor','View anchors','External anchor']) assert.ok(ui.includes(token),`UI missing ${token}`);
for(const token of ['binding = "AUDIT_ANCHORS"','bucket_name = "cortex-audit-anchors"']) assert.ok(wrangler.includes(token),`wrangler config missing ${token}`);
assert.ok(!api.includes('https://') || api.includes('https://cortex-realtime.internal'), 'no hard-coded external anchor endpoint');
console.log('v5.44 external audit anchoring tests: PASS');

// Exercise the authenticated anchor-create/list flow against isolated D1/R2 test doubles.
import { __test } from '../api-d1/cortex-worker.js';
const token='test-token-'+'x'.repeat(48);
const tokenHash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('base64url');
const userId='user-anchor-test';
const createdAt=1700000000000;
const eventHash=await __test.auditEventHash(userId,1,__test.AUDIT_CHAIN_GENESIS,'login',createdAt,'{}');
class Statement {
  constructor(sql){this.sql=sql;this.args=[];}
  bind(...args){this.args=args;return this;}
  async first(){
    if(this.sql.includes('FROM cortex_sessions s JOIN cortex_users'))return {id:userId,email:'test@example.com',display_name:'Test',session_id:'session-1',device_id:null,token_hash:tokenHash};
    if(this.sql.includes('COUNT(*) AS n')&&this.sql.includes('chain_seq IS NOT NULL'))return {n:1};
    if(this.sql.includes('COUNT(*) AS n')&&this.sql.includes('chain_seq IS NULL'))return {n:0};
    if(this.sql.includes('SELECT seq,hash FROM cortex_audit_chain_heads'))return {seq:1,hash:eventHash};
    if(this.sql.includes('SELECT hash FROM cortex_audit_chain_heads'))return {hash:eventHash};
    return null;
  }
  async all(){if(this.sql.includes('chain_seq AS seq'))return {results:[{seq:1,prevHash:__test.AUDIT_CHAIN_GENESIS,eventHash,action:'login',createdAt,metadataJson:'{}'}]};return {results:[]};}
  async run(){return {meta:{changes:1}};}
}
const db={prepare:sql=>new Statement(sql),batch:async()=>[]};
const objects=new Map();
const bucket={
  async get(key){const value=objects.get(key);return value===undefined?null:{text:async()=>value};},
  async put(key,value){objects.set(key,String(value));},
  async list({prefix}){return {objects:[...objects.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false};}
};
const env={DB:db,ALLOWED_ORIGIN:'https://cortex.example',AUDIT_ANCHORS:bucket};
const post=await worker.fetch(new Request('https://api.example/v1/security/audit/anchors',{method:'POST',headers:{Authorization:`Bearer ${token}`,Origin:env.ALLOWED_ORIGIN}}),env);
assert.equal(post.status,201);
const created=await post.json();assert.equal(created.ok,true);assert.equal(created.anchor.sequence,1);assert.equal(created.anchor.headHash,eventHash);
const get=await worker.fetch(new Request('https://api.example/v1/security/audit/anchors',{headers:{Authorization:`Bearer ${token}`,Origin:env.ALLOWED_ORIGIN}}),env);
assert.equal(get.status,200);const listed=await get.json();assert.equal(listed.anchors.length,1);assert.equal(listed.anchors[0].headHash,eventHash);
console.log('v5.44 authenticated R2 anchor create/list integration test: PASS');
