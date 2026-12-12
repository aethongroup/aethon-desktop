'use strict';
// What the app does with a run the process was killed in the middle of. Two sides, because either one alone
// is satisfied by a build that does nothing:
//   - a run whose finished steps were all logic/data/trigger starts again on its own (nothing outside the app
//     can be repeated), and
//   - a run that had already reached outside the app (an HTTP call here) stays interrupted until a person
//     presses Resume, with the reason recorded on the run.
// Inert on the wire: the second case is never resumed, so its request is never made. Usage:
// node tests/noreplay.js [srcDir]  (default ../src). Pass the packaged payload's own src to test what ships.
const { spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const SRC = path.resolve(process.argv[2] || path.join(__dirname, '..', 'src'));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sxn-'));
const env = { ...process.env }; delete env.SENTRIX_AUTO_RESUME;
const run = (code) => spawnSync(process.execPath, ['--no-warnings', '-e', `
 const { Tenants } = require(${JSON.stringify(path.join(SRC, 'tenants.js'))});
 const T = new Tenants({ file: ${JSON.stringify(path.join(dir, 'sentrix.db'))}, legacyJson: ${JSON.stringify(path.join(dir, 'x.json'))}, log: () => {} });
 const e = T.get('main').engine; const say = (k, v) => console.log(k + ' ' + JSON.stringify(v));
 const runs = () => e.store.data.runs.map((x) => ({ id: x.id, status: x.status, source: x.source, from: x.resumedFrom, by: x.resumedBy, skipped: x.autoResumeSkipped || null }));
 ${code}`], { encoding: 'utf8', timeout: 20000, env });
let bad = 0; const check = (n, ok, d) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? '  :: ' + d : '')); if (!ok) bad++; };
const get = (r, k) => { const m = r.stdout.match(new RegExp('^' + k + ' (.*)$', 'm')); return m ? JSON.parse(m[1]) : null; };
const seed = (name, graph, steps) => `
 const w = e.createWorkflow({ name: ${JSON.stringify(name)}, graph: ${JSON.stringify(graph)} });
 e.store.data.runs.unshift({ id: ${JSON.stringify('run-' + name)}, workflowId: w.id, workflowName: ${JSON.stringify(name)}, version: 1, status: 'running', source: 'manual', trigger: { nodeId: 't', type: 'trigger.manual', payload: {} }, startedAt: new Date().toISOString(), steps: ${JSON.stringify(steps)} });
 // The workflow has to be on disk before the kill, or the reopen sees a run pointing at nothing and the
 // decision it makes is about a deleted workflow rather than about the run. Production writes a workflow
 // once and runs it later; this waits out the store's debounce so the fixture matches that.
 setTimeout(() => { e.store.flush(); say('SEEDED', 1); process.kill(process.pid, 'SIGKILL'); }, 250);`;

// 1. Inert: a trigger and a logic step, the second one mid-flight when the process died.
let r = run(seed('inert', { nodes: [{ id: 't', type: 'trigger.manual', data: {} }, { id: 's', type: 'logic.set', params: { values: { x: 1 } } }], edges: [{ from: 't', to: 's' }] }, [{ nodeId: 't', status: 'ok', output: {}, port: 'main' }, { nodeId: 's', status: 'running' }]));
check('seeded an inert run that was mid-step when the process was killed', /SEEDED 1/.test(r.stdout), r.stdout.slice(-200));
r = run(`setTimeout(() => { say('RUNS', runs()); process.exit(0); }, 1500);`);
let rs = get(r, 'RUNS') || [];
check('inert run: it resumed on its own, because nothing it finished reached outside the app', rs.some((x) => x.source === 'resume' && x.from === 'run-inert'), JSON.stringify(rs));
check('inert run: it is marked as resumed, so a second launch does not start it again', rs.some((x) => x.id === 'run-inert' && x.by), JSON.stringify(rs.map((x) => ({ id: x.id, by: x.by }))));

// 2. Side-effecting: the finished step was an HTTP request. Resuming it would send it twice.
r = run(seed('calls', { nodes: [{ id: 't', type: 'trigger.manual', data: {} }, { id: 'h', type: 'http.request', params: { method: 'GET', url: 'https://example.com/' } }, { id: 's', type: 'logic.set', params: { values: { x: 1 } } }], edges: [{ from: 't', to: 'h' }, { from: 'h', to: 's' }] }, [{ nodeId: 't', status: 'ok', output: {}, port: 'main' }, { nodeId: 'h', status: 'ok', output: {}, port: 'main' }, { nodeId: 's', status: 'running' }]));
check('seeded a run whose finished step was an HTTP request', /SEEDED 1/.test(r.stdout), r.stdout.slice(-300));
r = run(`setTimeout(() => { say('RUNS', runs()); process.exit(0); }, 1500);`);
rs = get(r, 'RUNS') || [];
check('side-effecting run: no resume run was started for it', !rs.some((x) => x.from === 'run-calls'), JSON.stringify(rs.map((x) => ({ id: x.id, source: x.source, from: x.from }))));
check('side-effecting run: it is still interrupted and visible', rs.some((x) => x.id === 'run-calls' && x.status === 'interrupted'), JSON.stringify(rs));
check('side-effecting run: the reason is on the run, naming the node type', rs.some((x) => x.id === 'run-calls' && x.skipped && (x.skipped.nodes || []).includes('http.request')), JSON.stringify(rs.map((x) => x.skipped)));

// 3. Manual replay is still the user's explicit action and still works.
r = run(`const s = e.resumeRun('run-calls', {}, 'test'); s.done.then(() => { say('RUNS', runs()); process.exit(0); });`);
const rs2 = get(r, 'RUNS') || [];
check('an explicit Resume still creates the new run (not removed, not default)', rs2.some((x) => x.source === 'resume' && x.from === 'run-calls'), JSON.stringify(rs2.map((x) => x.source)));
console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
