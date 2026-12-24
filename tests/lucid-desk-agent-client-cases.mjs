/* The shell's agent client: what `connected` is allowed to mean.
 *
 * Run 51500790241 (1.10.149) printed {started:true, connected:true} beside lastErrorBeforeConnect
 * 'connect ENOENT \\.\pipe\lucid-agent-v1', and the page then got a not-running refusal. The state was
 * not lying about what it measured - a process had been spawned - but the word answered a different
 * question than it implied. These cases plant each of the four states a pipe can be in and check that
 * the client reports the one it is actually in, and that `connected` is only ever set by an answer that
 * came back, with the time it came back.
 */
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createAgentClient } = require('../lucid-desk-src/agent-client.js');

let fails = 0, n = 0;
function ok(name, cond, detail) {
  n++;
  if (cond) { console.log('ok   ' + name); return; }
  fails++;
  console.log('FAIL ' + name + (detail === undefined ? '' : ' :: ' + JSON.stringify(detail)));
}
function sockPath(tag) {
  return path.join(os.tmpdir(), 'lucid-test-' + tag + '-' + process.pid + '.sock');
}
const open = new Set();
function listen(p, onConn) {
  return new Promise((res) => {
    const srv = net.createServer((s) => { open.add(s); s.on('close', () => open.delete(s)); onConn(s); });
    try { fs.unlinkSync(p); } catch {}
    srv.listen(p, () => res(srv));
  });
}
function close(srv, p) {
  for (const s of open) { try { s.destroy(); } catch {} }
  open.clear();
  return new Promise((res) => { srv.close(() => { try { fs.unlinkSync(p); } catch {} res(); }); });
}
function delay(ms) { return new Promise((r) => setTimeout(r, ms)); }

/* 1. NO PIPE AT ALL. The client must say the pipe is missing, not "not running" with a vague detail. */
{
  const p = sockPath('none');
  const c = createAgentClient({ pipe: p, entry: '/nonexistent/agent.js', spawn: false, startTimeoutMs: 700 });
  const r = await c.start();
  const st = c.state();
  ok('no pipe: refuses', r.ok === false && r.reason === 'agent_not_running', r);
  ok('no pipe: pipeExists false', r.pipeExists === false && st.pipeExists === false, st);
  ok('no pipe: connected false', r.connected === false && st.connected === false, st);
  ok('no pipe: detail names the missing pipe', /there is no pipe at/.test(String(r.detail)), r.detail);
  c.stop();
}

/* 2. PLANTED FAULT - THE 1.10.149 SHAPE: the pipe accepts a connection and never answers.
 *    A process is up, the socket connects, nothing comes back. `connected` must stay false. */
{
  const p = sockPath('silent');
  const srv = await listen(p, () => {});   // accepts, says nothing, ever
  const c = createAgentClient({ pipe: p, entry: '/nonexistent/agent.js', spawn: false, startTimeoutMs: 1500 });
  const r = await c.start();
  const st = c.state();
  ok('silent pipe: the socket is reported as connected', r.pipeConnected === true && st.pipeConnected === true, st);
  ok('silent pipe: pipeExists true', r.pipeExists === true && st.pipeExists === true, st);
  ok('silent pipe: connected stays FALSE', r.connected === false && st.connected === false, st);
  ok('silent pipe: no round-trip recorded', st.roundTrips === 0 && st.lastRoundTripAt === '', st);
  const cmd = await c.request('task', { text: 'صوّر الشاشة' }, 800);
  ok('silent pipe: a command times out rather than succeeding', cmd.ok === false && cmd.reason === 'timeout', cmd);
  ok('silent pipe: still not connected after a silent command', c.state().connected === false, c.state());
  c.stop();
  await close(srv, p);
}

/* 3. A WORKING PIPE: handshake then an answer to the state probe. connected is true AND timed. */
{
  const p = sockPath('live');
  const srv = await listen(p, (s) => {
    s.write(JSON.stringify({ v: 1, event: 'handshake', capabilities: { ops: ['state', 'task'] } }) + '\n');
    let buf = '';
    s.on('data', (d) => {
      buf += d.toString('utf8');
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line) continue;
        const msg = JSON.parse(line);
        s.write(JSON.stringify({ v: 1, id: msg.id, event: 'state', state: { started: true } }) + '\n');
      }
    });
  });
  const c = createAgentClient({ pipe: p, entry: '/nonexistent/agent.js', spawn: false, startTimeoutMs: 3000 });
  const r = await c.start();
  const st = c.state();
  ok('live pipe: starts', r.ok === true, r);
  ok('live pipe: a socket alone is NOT connected', r.connected === false && st.connected === false, st);
  ok('live pipe: no round-trip yet', st.roundTrips === 0 && st.lastRoundTripAt === '', st);
  // The handshake is written the moment the connection is accepted, so it can land a tick after start().
  for (let i = 0; i < 50 && !c.state().handshakeReceived; i++) await delay(20);
  ok('live pipe: handshake recorded', c.state().handshakeReceived === true, c.state());

  // The first command whose answer comes back is what makes it connected, and it is timed.
  const plan = await c.request('task', { text: 'صوّر الشاشة' }, 3000);
  const after = c.state();
  ok('live pipe: task answered', plan.ok === true, plan);
  ok('live pipe: connected true after an answer', after.connected === true, after);
  ok('live pipe: round-trip counted', after.roundTrips >= 1, after);
  ok('live pipe: round-trip is timed', /^\d{4}-\d{2}-\d{2}T/.test(String(after.lastRoundTripAt)), after.lastRoundTripAt);

  /* 4. THE PIPE GOES AWAY: connected must fall to false, so a stale true cannot outlive the socket. */
  c.stop();
  await delay(100);
  ok('stopped: connected false', c.state().connected === false, c.state());
  await close(srv, p);
}

console.log(fails === 0 ? 'PASS ' + n + ' cases' : 'FAIL ' + fails + '/' + n);
process.exit(fails === 0 ? 0 : 1);
