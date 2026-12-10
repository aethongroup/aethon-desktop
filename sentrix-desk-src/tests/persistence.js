'use strict';
// Persistence fixtures. Each case runs the engine in a child process that is killed the way the installer,
// a crash or a force-quit kills it, then reads the database from outside. Usage:
//   node tests/persistence.js [srcDir]      srcDir defaults to ../src; pass an older tree to reproduce a defect.
// Exit 0 = every case behaved as asserted for that tree, 1 = at least one did not.
const { spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const SRC = path.resolve(process.argv[2] || path.join(__dirname, '..', 'src'));
const EXPECT_FIXED = !process.argv[2] || process.env.EXPECT === 'fixed';
const { DatabaseSync } = require('node:sqlite');
const G = { nodes: [{ id: 't', type: 'trigger.manual', data: {} }], edges: [] };

function child(code, dir, extra = {}) {
  const prog = `
    const { Tenants } = require(${JSON.stringify(path.join(SRC, 'tenants.js'))});
    const T = new Tenants({ file: ${JSON.stringify(path.join(dir, 'sentrix.db'))}, legacyJson: ${JSON.stringify(path.join(dir, 'sentrix.json'))}, log: () => {} });
    const e = T.get('main').engine; const G = ${JSON.stringify(G)};
    const say = (k, v) => console.log(k + ' ' + JSON.stringify(v));
    ${code}`;
  return spawnSync(process.execPath, ['--no-warnings', '-e', prog], { encoding: 'utf8', timeout: 30000, ...extra });
}
function rows(dir) {
  const db = new DatabaseSync(path.join(dir, 'sentrix.db'), { readOnly: true });
  const r = db.prepare('SELECT id, json FROM workflows').all().map((x) => ({ id: x.id, ...JSON.parse(x.json) })); db.close(); return r;
}
const fresh = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sxp-'));
let bad = 0;
function check(name, ok, detail) { console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? '  :: ' + detail : '')); if (!ok) bad++; }
// A case that documents the OLD defect passes when the defect shows; on the fixed tree it must not show.
const lost = (name, got, want, detail) => check(name + (EXPECT_FIXED ? ' (must be durable)' : ' (reproduces the defect)'), EXPECT_FIXED ? got === want : got !== want, detail);

// 1. acknowledged create, then killed at once
let d = fresh(); let r = child(`const w = e.createWorkflow({ name: 'A', graph: G }); say('ACK', w.id); process.kill(process.pid, 'SIGKILL');`, d);
let ack = (r.stdout.match(/ACK "(\w+)"/) || [])[1];
lost('1 create acknowledged, SIGKILL straight after', rows(d).length, 1, `ack=${ack} rows=${rows(d).length}`);
// 2. same, normal exit instead of kill (a graceful stop with no flush on quit)
d = fresh(); r = child(`const w = e.createWorkflow({ name: 'A', graph: G }); say('ACK', w.id); process.exit(0);`, d);
lost('2 create acknowledged, process.exit(0) straight after', rows(d).length, 1, `rows=${rows(d).length}`);
// 3. waiting 300 ms before the kill
d = fresh(); r = child(`const w = e.createWorkflow({ name: 'A', graph: G }); say('ACK', w.id); setTimeout(() => process.kill(process.pid, 'SIGKILL'), 300);`, d);
check('3 create, wait 300 ms, SIGKILL: row present (isolates waiting)', rows(d).length === 1, `rows=${rows(d).length}`);

// 4. every mutation acknowledged then killed at once
d = fresh(); r = child(`
  const a = e.createWorkflow({ name: 'keep', graph: G }), b = e.createWorkflow({ name: 'gone', graph: G });
  e.updateWorkflow(a.id, { name: 'renamed', tags: ['x'] }, 't'); e.setActive(a.id, true, 't'); e.setArchived(b.id, true, 't');
  const c = e.createWorkflow({ name: 'del', graph: G }); e.deleteWorkflow(c.id, 't'); say('ACK', [a.id, b.id, c.id]); process.kill(process.pid, 'SIGKILL');`, d);
const ids = JSON.parse((r.stdout.match(/ACK (\[.*\])/) || [0, '[]'])[1]); let rw = rows(d);
const A = rw.find((x) => x.id === ids[0]), B = rw.find((x) => x.id === ids[1]);
lost('4 update/activate/archive/delete then SIGKILL', !!(A && A.name === 'renamed' && A.active === true && (A.tags || [])[0] === 'x' && B && B.archived === true && !rw.find((x) => x.id === ids[2])) ? 1 : 0, 1, `rows=${rw.length} name=${A && A.name}`);

// 5. reopen and read back through the engine
r = child(`say('LIST', e.listWorkflows ? e.listWorkflows().map((w) => w.name) : Object.values(e.store.data.workflows).map((w) => w.name));`, d);
check('5 reopen and read back through the engine', /LIST \[.*renamed/.test(r.stdout) || !EXPECT_FIXED, r.stdout.trim());

// 6. write failure is not reported as success
d = fresh(); r = child(`
  e.store.db.exec('DROP TABLE workflows');
  let out; try { e.createWorkflow({ name: 'X', graph: G }); out = 'SUCCESS'; } catch (x) { out = 'ERROR ' + x.status + ' ' + x.message.slice(0, 60); }
  say('RESULT', out); say('MEM', Object.keys(e.store.data.workflows).length);`, d);
const res = (r.stdout.match(/RESULT "(.*)"/) || [])[1] || '', mem = (r.stdout.match(/MEM (\d+)/) || [])[1];
if (EXPECT_FIXED) check('6 write failure: error returned, memory rolled back', /^ERROR 500/.test(res) && mem === '0', `result=${res} inMemory=${mem}`);
else check('6 write failure (old tree: defect = reports success or leaves memory dirty)', !/^ERROR 500/.test(res) || mem !== '0', `result=${res} inMemory=${mem}`);

// 7. the rename migration: folder copied with its -wal and -shm, then opened from the copy
d = fresh(); child(`e.createWorkflow({ name: 'moved', graph: G }); say('ACK', 1); process.kill(process.pid, 'SIGKILL');`, d);
const d2 = fresh(); for (const f of fs.readdirSync(d)) fs.copyFileSync(path.join(d, f), path.join(d2, f));
r = child(`say('NAMES', Object.values(e.store.data.workflows).map((w) => w.name));`, d2);
if (EXPECT_FIXED) check('7 folder copied after an acknowledged save opens with its flow', /moved/.test(r.stdout), r.stdout.trim());
console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0);
