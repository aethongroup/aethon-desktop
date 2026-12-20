import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { makeD1 } from './d1-shim.mjs';
const worker = (await import('../dist/worker.mjs')).default;
const file = '/tmp/maktab-wh.db';
for (const f of [file, file + '-wal', file + '-shm']) fs.rmSync(f, { force: true });
const sqlite = new DatabaseSync(file);
const { SCHEMA } = await import('../server/db.mjs');
sqlite.exec(SCHEMA);
sqlite.exec(fs.readFileSync(new URL('./seed.sql', import.meta.url).pathname, 'utf8'));
const env = { DB: makeD1(file), META_VERIFY_TOKEN: 'verify-me' };
const call = async (path, opts) => {
  const res = await worker.fetch(new Request('http://x' + path, opts), env);
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
};
const handshake = await call('/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=987');
const payload = { object: 'whatsapp_business_account', entry: [{ changes: [{ value: {
  contacts: [{ wa_id: '201009998877', profile: { name: 'Salma Test' } }],
  messages: [{ from: '201009998877', id: 'wamid.test1', timestamp: String(Math.floor(Date.now()/1000)), text: { body: 'الضمان كام سنة؟' } }],
} }] }] };
const post = await call('/webhook', { method: 'POST', body: JSON.stringify(payload), headers: { 'content-type': 'application/json' } });
const channels = await call('/api/channels');
const boot = await call('/api/bootstrap');
console.log(JSON.stringify({ handshake, post: { status: post.status, handled: post.body.handled }, channels: channels.body, conversations: boot.body.counts.all }, null, 1));
