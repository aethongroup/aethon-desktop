'use strict';
// A run that was mid-step when the app died must not start again by itself. Inert nodes only: a manual
// trigger and logic.set, no network, no mail. Usage: node tests/noreplay.js [srcDir]  (default ../src).
// Pass the packaged payload's own src folder to test the exact tree that ships.
const { spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const SRC = path.resolve(process.argv[2] || path.join(__dirname, '..', 'src'));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sxn-'));
const env = { ...process.env }; delete env.SENTRIX_AUTO_RESUME;
const run = (code) => spawnSync(process.execPath, ['--no-warnings', '-e', `
 const { Tenants } = require(${JSON.stringify(path.join(SRC, 'tenants.js'))});
 const T = new Tenants({ file: ${JSON.stringify(path.join(dir, 'sentrix.db'))}, legacyJson: ${JSON.stringify(path.join(dir, 'x.json'))}, log: () => {} });
 const e = T.get('main').engine; const say = (k, v) => console.log(k + ' ' + JSON.stringify(v));
 const runs = () => e.store.data.runs.map((x) => ({ id: x.id, status: x.status, source: x.source, from: x.resumedFrom, by: x.resumedBy }));
 ${code}`], { encoding: 'utf8', timeout: 20000, env });
let bad = 0; const check = (n, ok, d) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? '  :: ' + d : '')); if (!ok) bad++; };
const get = (r, k) => { const m = r.stdout.match(new RegExp('^' + k + ' (.*)$', 'm')); return m ? JSON.parse(m[1]) : null; };
let r = run(`
 const G = { nodes: [{ id: 't', type: 'trigger.manual', data: {} }, { id: 's', type: 'logic.set', params: { values: { x: 1 } } }], edges: [{ from: 't', to: 's' }] };
 const w = e.createWorkflow({ name: 'inert', graph: G });
 e.store.data.runs.unshift({ id: 'run-inflight', workflowId: w.id, workflowName: 'inert', version: 1, status: 'running', source: 'manual', trigger: { nodeId: 't', type: 'trigger.manual', payload: {} }, startedAt: new Date().toISOString(), steps: [{ nodeId: 't', status: 'ok', output: {}, port: 'main' }, { nodeId: 's', status: 'running' }] });
 e.store.flush(); say('SEEDED', 1); process.kill(process.pid, 'SIGKILL');`);
check('seeded a run that was mid-step when the process was killed', /SEEDED 1/.test(r.stdout));
for (const n of [1, 2]) {
  r = run(`setTimeout(() => { say('RUNS', runs()); process.exit(0); }, 1500);`);
  const rs = get(r, 'RUNS') || [];
  check(`reopen ${n}: no resume run was started`, rs.length === 1 && !rs.some((x) => x.source === 'resume' || x.from), JSON.stringify(rs));
  check(`reopen ${n}: the interrupted run is still listed as interrupted`, rs.some((x) => x.id === 'run-inflight' && x.status === 'interrupted'));
  check(`reopen ${n}: it was not marked as already resumed`, rs.some((x) => x.id === 'run-inflight' && !x.by));
}
// Manual replay is still the user's explicit action and still works.
r = run(`const s = e.resumeRun('run-inflight', {}, 'test'); s.done.then(() => { say('RUNS', runs()); process.exit(0); });`);
const rs2 = get(r, 'RUNS') || [];
check('an explicit Resume still creates the new run (not removed, not default)', rs2.some((x) => x.source === 'resume' && x.from === 'run-inflight'), JSON.stringify(rs2.map((x) => x.source)));
console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
