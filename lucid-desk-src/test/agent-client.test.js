'use strict';
/* The shell's end of the desk agent, tested against a pipe that behaves the way the agent's own
 * contract says it behaves: it emits events and never echoes the id of the op that caused them.
 *
 * The defect this holds shut: the client used to wait for a reply carrying its own id. The agent never
 * sends one (src/agent.js emits through bridge.broadcast, which never sees the request), so every
 * command was reported as a timeout - a command that went out and an answer that was thrown away
 * because it did not have the right envelope. Run 48567417819's build could not have drained a command
 * for that reason, and nothing in the suite would have said so. */
const test = require('node:test');
const assert = require('node:assert');
const net = require('net');
const os = require('os');
const path = require('path');
const { createAgentClient } = require('../agent-client.js');

function fakeAgent(script) {
  const pipe = path.join(os.tmpdir(), 'lucid-agent-test-' + process.pid + '-' + Math.random().toString(16).slice(2) + '.sock');
  const socks = [];
  const server = net.createServer((sock) => {
    socks.push(sock);
    sock.setEncoding('utf8');
    let buf = '';
    sock.write(JSON.stringify({ v: 1, event: 'handshake', app: 'lucid-agent', caps: ['plan', 'screen'] }) + '\n');
    sock.on('data', (c) => {
      buf += c;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        script(JSON.parse(line), (obj) => sock.write(JSON.stringify(Object.assign({ v: 1 }, obj)) + '\n'));
      }
    });
    sock.on('error', () => {});
  });
  return { pipe, listen: () => new Promise((r) => server.listen(pipe, r)), close: () => { for (const s of socks) { try { s.destroy(); } catch {} } try { server.close(); } catch {} } };
}

test('a state op is answered by the state event, which carries no id', async () => {
  const agent = fakeAgent((msg, send) => { if (msg.op === 'state') send({ event: 'state', state: 'idle' }); });
  await agent.listen();
  const client = createAgentClient({ pipe: agent.pipe, entry: '/nonexistent' });
  // start() would spawn; connect straight to the pipe instead, the way the shell does once connected.
  await client.start().catch(() => {});
  const r = await client.request('state', {}, 4000);
  client.stop(); agent.close();
  assert.strictEqual(r.ok, true, 'the state event must answer the state op: ' + JSON.stringify(r));
  assert.strictEqual(r.event, 'state');
  assert.strictEqual(r.state, 'idle');
});

test('an op whose event never comes says so, and names what did arrive', async () => {
  const agent = fakeAgent((msg, send) => { send({ event: 'progress', percent: 10 }); });
  await agent.listen();
  const client = createAgentClient({ pipe: agent.pipe, entry: '/nonexistent' });
  await client.start().catch(() => {});
  const r = await client.request('state', {}, 800);
  client.stop(); agent.close();
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'timeout');
  assert.strictEqual(r.op, 'state');
  assert.deepStrictEqual(r.events_seen, ['progress'], 'a timeout must name the events that did arrive');
});

test('an error event answers any op, and answers it as a refusal', async () => {
  const agent = fakeAgent((msg, send) => { send({ event: 'error', code: 'busy', message_ar: 'في مهمة شغالة دلوقتي.' }); });
  await agent.listen();
  const client = createAgentClient({ pipe: agent.pipe, entry: '/nonexistent' });
  await client.start().catch(() => {});
  const r = await client.request('task', { instruction: 'شوف الشاشة' }, 4000);
  client.stop(); agent.close();
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.code, 'busy');
});

test('a task is answered by its plan, and every event is offered to the caller', async () => {
  const seen = [];
  const agent = fakeAgent((msg, send) => {
    if (msg.op !== 'task') return;
    send({ event: 'state', state: 'planning' });
    send({ event: 'plan', planId: 'p1', steps: [{ id: 's1', kind: 'screenshot' }] });
  });
  await agent.listen();
  const client = createAgentClient({ pipe: agent.pipe, entry: '/nonexistent', onEvent: (e) => seen.push(e.event) });
  await client.start().catch(() => {});
  const r = await client.request('task', { instruction: 'شوف الشاشة' }, 4000);
  client.stop(); agent.close();
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.event, 'plan');
  assert.strictEqual(r.planId, 'p1');
  assert.deepStrictEqual(seen, ['state', 'plan'], 'the renderer must see the steps, not only the answer');
});

test('a refusal envelope is an answer, and it is not a success', async () => {
  // The agent answers an op it cannot do with {result:{accepted:false,error:'unknown_op',op}}, carrying
  // the id. That is a reply, so it must resolve rather than time out, and it must resolve as ok:false -
  // a command nothing did reporting success is the defect this client exists to prevent.
  const agent = fakeAgent((msg, send) => {
    send({ id: msg.id, result: { accepted: false, error: 'unknown_op', op: msg.op } });
  });
  await agent.listen();
  const client = createAgentClient({ pipe: agent.pipe, entry: '/nonexistent' });
  await client.start().catch(() => {});
  const r = await client.request('lucid_op_that_does_not_exist', {}, 3000);
  client.stop(); agent.close();
  assert.strictEqual(r.ok, false, 'a refusal must not report success: ' + JSON.stringify(r));
  assert.strictEqual(r.result.error, 'unknown_op');
  assert.strictEqual(r.result.op, 'lucid_op_that_does_not_exist');
});

// What `connected` and `handshake` mean, and what they must not be read as.
//
// On 10 Dec a Windows run printed {started:true, connected:true, handshake:null, lastError:'connect
// ENOENT \\.\pipe\lucid-agent-v1'} and a reader could take three different meanings from it: a live pipe
// with a stale error, a pipe that never came up, or a handshake nobody looked for. The facts are separate
// now: connected is ONE COMMAND THAT CAME BACK over the pipe, with the time it came back; pipeExists and
// pipeConnected are the cheaper facts, named for what they measure; handshakeReceived is the agent having
// introduced itself. Run 51500790241 (1.10.149) is why the word moved: it printed {started:true,
// connected:true} while the last error was 'connect ENOENT \\.\pipe\lucid-agent-v1', and a reader took
// health from it that nothing had tested. The clearing of a previous error on connect is NOT covered here:
// with a live pipe on the first attempt there is no earlier error to clear, so a planted fault in that
// line does not move this test. What this holds is what a reader of a state line may conclude.
test('a live connection says whether a handshake arrived, and carries no stale error', async () => {
  const agent = fakeAgent((msg, reply) => { if (msg.op === 'state') reply({ event: 'state', state: 'idle' }); });
  await agent.listen();
  const client = createAgentClient({ pipe: agent.pipe, entry: null });
  const before = client.state();
  assert.strictEqual(before.connected, false, 'nothing is connected before a connection');
  assert.strictEqual(before.handshakeReceived, false, 'and no handshake has been claimed');
  const started = await client.start();
  assert.strictEqual(started.ok, true, 'the pipe connects');
  // The handshake is written by the agent the moment the connection is accepted, so it can land a tick
  // after start() resolves. Waiting for it is not leniency: the assertion is that it arrives and is
  // recorded, not that it arrives inside the same tick.
  for (let i = 0; i < 50 && !client.state().handshakeReceived; i++) {
    await new Promise((r) => setTimeout(r, 20));
  }
  const st = client.state();
  // A socket is not health: connected stays false until a command's answer comes back.
  assert.strictEqual(st.pipeConnected, true, 'the socket is recorded under its own name');
  assert.strictEqual(st.connected, false, 'a connection alone is not connected: ' + JSON.stringify(st));
  assert.strictEqual(st.roundTrips, 0, 'and no round-trip has happened yet');
  const answered = await client.request('state', {}, 4000);
  const after = client.state();
  assert.strictEqual(answered.ok, true, 'the state op is answered: ' + JSON.stringify(answered));
  assert.strictEqual(after.connected, true, 'connected means a command came back over the pipe: ' + JSON.stringify(after));
  assert.ok(after.roundTrips >= 1, 'and that round-trip is counted');
  assert.match(String(after.lastRoundTripAt), /^\d{4}-\d{2}-\d{2}T/, 'and timed: ' + after.lastRoundTripAt);
  assert.strictEqual(st.lastError, '', 'a live connection carries no error beside connected:true');
  assert.strictEqual(st.handshakeReceived, true, 'the handshake the agent sends on connect is recorded');
  assert.ok(st.handshake, 'and what it said is carried');
  client.stop();
  agent.close();
});
