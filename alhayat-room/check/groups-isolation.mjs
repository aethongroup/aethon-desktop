/* GROUPS ARE CHANNELS, AND A CHANNEL IS ONLY A CHANNEL IF IT KEEPS PEOPLE OUT. The lane that wrote the groups
   server sent its own 23-line transcript; this is the same question asked by a harness in this repository, so
   the answer can be re-run rather than believed. It starts the room server itself, makes three accounts, and
   checks the one thing that matters: a message in a group reaches that group's members and nobody else.
   Run: node check/groups-isolation.mjs */
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/* the server path is resolved from this file, not from the caller's working directory: run from the repo root
   and a relative 'server/room-server.js' does not exist, so the spawn fails silently and every case reads
   ECONNREFUSED - a harness failure dressed as a server failure. */
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const freePort = () => new Promise((ok) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const PORT = await freePort();
const BASE = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, [path.join(ROOT, 'server/room-server.js')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
const done = (code) => { try { srv.kill(); } catch {} process.exit(code); };
setTimeout(() => { console.log('FAIL self-test: the room server did not start'); done(1); }, 15000).unref?.();

const post = async (p, b) => (await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json();
const get = async (p) => (await fetch(BASE + p)).json();
let cases = 0, failed = 0;
const check = (n, ok, d) => { console.log(`${ok ? 'PASS' : 'FAIL'} self-test: ${n}${ok ? '' : ' -> ' + JSON.stringify(d)}`); ok ? cases++ : failed++; };

/* wait for the port to answer rather than sleeping a guessed number of milliseconds */
for (let i = 0; i < 40; i++) {
  try { await fetch(BASE + '/state'); break; } catch { await new Promise((r) => setTimeout(r, 150)); }
}

const acct = async (name) => (await post('/account', { name, pin: '1234', mode: 'create' })).token;
const A = await acct('منة'), B = await acct('آدم'), C = await acct('سلمى');
check('three accounts created', !!A && !!B && !!C, { A, B, C });

const g0 = await post('/group/create', { token: A, title: 'g1' });
const g = g0.group || g0;
check('A creates a group', !!g.id, g0);
check('B does not see it before being added', !JSON.stringify(await get('/groups?token=' + B)).includes(g.id), 'seen too early');
const add = await post('/group/add', { token: A, id: g.id, name: 'آدم' });
check('A adds B', add.ok === true, add);
check('B sees it after being added', JSON.stringify(await get('/groups?token=' + B)).includes(g.id), 'not seen');
check('C, not a member, does not see it', !JSON.stringify(await get('/groups?token=' + C)).includes(g.id), 'C sees it');

await post('/send', { name: 'منة', text: 'hello group', group: g.id });
check('B gets the group history', JSON.stringify(await get(`/group/msgs?token=${B}&id=${g.id}`)).includes('hello group'), 'missing');
const cRes = await fetch(`${BASE}/group/msgs?token=${C}&id=${g.id}`);
const cBody = await cRes.text();
check('C is refused the history', cRes.status >= 400 || !cBody.includes('hello group'), { status: cRes.status, body: cBody.slice(0, 120) });

const dm0 = await post('/dm', { token: B, name: 'سلمى' });
const dm = dm0.group || dm0;
check('a direct message is a two-person group', !!dm.id && (dm.members || []).length === 2, dm0);
check('stats answer for a member', typeof (await get('/stats?token=' + A)) === 'object', 'no stats');

console.log(`CASES RUN: ${cases}`);
done(failed ? 1 : 0);
