import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { generateKeyPairSync, sign } from 'node:crypto';
import worker,{BuildStatus,buildStates,LEASE_MS,verifyBuildWriter} from './worker.js';

const stock = { generated:'2026-12-26T17:00:00.000Z', products:{ forge:{label:'FORGE',platforms:{
  windows:{state:'build',version:'1.0.59',tag:'forge-desktop-v1.0.59',file:'FORGE.exe',url:'https://example.com/old.exe'},
  android:{state:'retired',version:'1.0.59'} }} }};
const db = new DatabaseSync(':memory:');
const sql = {exec(q,...args) {
  const statement=db.prepare(q);
  if (/^SELECT/.test(q)) return {toArray:()=>statement.all(...args)};
  statement.run(...args); return [];
}};
const instance = new BuildStatus({storage:{sql}});
const binding = { idFromName:x=>x, get:()=>({fetch:(url,init)=>instance.fetch(new Request(url,init))}) };
const session = '12345678-abcd-4321-81aa-123412341234';
const {privateKey,publicKey} = generateKeyPairSync('rsa',{modulusLength:2048});
const jwk = {...publicKey.export({format:'jwk'}),kid:'test-fixture',alg:'RS256',use:'sig'};
const makeToken = (claims)=>{
  const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const input=enc({alg:'RS256',kid:jwk.kid})+'.'+enc(claims);
  return input+'.'+sign('RSA-SHA256',Buffer.from(input),privateKey).toString('base64url');
};
const t=Math.floor(Date.now()/1000);
const current = {iss:'https://token.actions.githubusercontent.com',aud:'datum-build-status-v1',
  repository:'aethongroup/aethon-desktop', repository_id:'1475921676',repository_owner_id:'362444838',
  ref:'refs/heads/main',event_name:'workflow_dispatch',workflow_ref:'aethongroup/aethon-desktop/.github/workflows/desktop-release.yml@refs/heads/main',
  run_id:'5312',run_attempt:'1',check_run_id:'1234',iat:t-2,nbf:t-2,exp:t+300};
let external = [];
globalThis.fetch=async x=>{
  external.push(String(x));
  if (String(x).endsWith('/.well-known/jwks')) return Response.json({keys:[jwk]});
  if (String(x)==='https://datum-dl.pages.dev/versions.json') return Response.json(stock);
  throw Error('unexpected upstream');
};
const fetchRoute = (p, init={})=> worker.fetch(new Request('https://aethon-dl.example'+p,init),{BUILD_STATUS:binding},{});
const input = {product:'forge',version:'1.0.60',platforms:['windows','linux'],session};
const write = (op, token=makeToken(current), fields={})=>fetchRoute('/build-status/write',{
  method:'POST',headers:{authorization:`Bearer ${token}`},body:JSON.stringify({op,...input,...fields}),
});

test('a real lease tracks published, building, first build, finish and dead heartbeat without touching updater rows',async()=>{
  const before=await fetchRoute('/build-status.json');
  assert.equal(before.status,200);
  assert.equal((await before.json()).products.forge.linux.state,'absent');
  assert.ok(external.every(url=>!url.includes('github')));
  assert.equal((await write('begin','none')).status,401);
  for(const claim of [{repository_id:'654'},{ref:'refs/heads/topic'},{event_name:'pull_request_target'},{exp:t-1},{aud:'another-door'}]) {
    assert.equal((await write('begin',makeToken({...current,...claim}))).status,401);
  }
  assert.equal((await write('begin',makeToken(current),{product:'unknown'})).status,400);
  assert.equal((await write('begin')).status,204);
  const start=(await (await fetchRoute('/versions.json?include=build-status')).json());
  assert.deepEqual(start.products,stock.products);
  const {windows,linux,android}=start.buildStatus.products.forge;
  assert.equal(windows.published,'1.0.59');
  assert.equal(windows.building[0].version,'1.0.60');
  assert.equal(linux.state,'absent');
  assert.equal(linux.building[0].version,'1.0.60');
  assert.equal(android.state,'retired');
  assert.equal(Date.parse(windows.building[0].expiresAt)-Date.parse(windows.building[0].startedAt),LEASE_MS);
  assert.equal((await write('heartbeat')).status,204);
  const heard=(await (await fetchRoute('/build-status.json')).json()).products.forge.windows.building[0];
  assert.equal(heard.startedAt,windows.building[0].startedAt);
  assert.ok(Date.parse(heard.expiresAt)>=Date.parse(windows.building[0].expiresAt));
  const acknowledged=structuredClone(stock); acknowledged.products.forge.platforms.windows.version='1.0.60';
  assert.deepEqual(buildStates(acknowledged,{rows:db.prepare('SELECT * FROM builds').all()}).products.forge.windows.building,[]);
  assert.equal((await write('finish')).status,204);
  assert.equal((await write('heartbeat')).status,204);
  assert.deepEqual((await (await fetchRoute('/build-status.json')).json()).products.forge.windows.building,[]);
  const second='12345678-abcd-4321-81aa-123412341235';
  assert.equal((await write('begin',makeToken(current),{session:second})).status,204);
  db.prepare('UPDATE builds SET expires = ? WHERE id like ?').run(Date.now()-10,'%'+second);
  assert.equal((await write('heartbeat',makeToken(current),{session:second})).status,204);
  assert.deepEqual((await (await fetchRoute('/build-status.json')).json()).products.forge.windows.building,[]);
  assert.equal(external.filter(url=>url.endsWith('/.well-known/jwks')).length,1);
});

test('the door lists all platforms and leaves existing downloads in place', async()=>{
  const res=await fetchRoute('/dl/forge/');
  const html=await res.text();
  assert.equal(res.status,200);
  assert.match(html,/href="\/latest\/forge\/windows"/);
  assert.match(html,/data-datum-build-published="1\.0\.59"/);
  for(const p of ['windows','linux','linux-deb','mac','mac-intel','web']) assert.match(html,new RegExp(`data-datum-build-platform="${p}"`));
  assert.doesNotMatch(html,/data-datum-build-platform="android"/); // retired row stays retired
  const script=await fetchRoute('/build-status.js?v=1');
  assert.equal(script.status,200);
  new Function(await script.text());
});
