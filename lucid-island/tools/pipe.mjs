// Test client for the island's shell channel: sends one or more NDJSON
// requests and prints every line that comes back.
//   node tools/pipe.mjs '{"v":1,"id":"1","op":"state"}'
//   node tools/pipe.mjs '{"v":1,"id":"2","op":"timer","action":"start","seconds":300}'
import net from 'node:net';
import path from 'node:path';

const addr = process.platform === 'win32'
  ? '\\\\.\\pipe\\lucid-island-v1'
  : path.join(process.env.XDG_RUNTIME_DIR || '/tmp', 'lucid-island-v1.sock');

const reqs = process.argv.slice(2);
const sock = net.createConnection(addr);
let buf = '';
const out = [];
sock.setEncoding('utf8');
sock.on('connect', () => {
  for (const r of reqs) sock.write(r + '\n');
});
sock.on('data', (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (line) { out.push(line); console.log(line); }
  }
});
sock.on('error', (e) => { console.error('ERR', e.message); process.exit(1); });
setTimeout(() => { sock.destroy(); process.exit(0); }, Number(process.env.WAIT_MS || 900));
