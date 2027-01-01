// The updater's log calls, on every path that does not have a version document to report.
//
// THE DEFECT THIS EXISTS FOR. Four call sites wrote `cortexUpdateLog.write('...')`, but `cortexUpdateLog` is a
// function (updater.cjs:207) with no `.write` property. Nothing reached those four lines until a CI runner with
// no network took the offline branch, and then the packaged app's self-test died with
//
//   update-selftest error cortexUpdateLog.write is not a function
//
// which reads as a broken build rather than a broken call. Every one of the four is a path a person's machine
// takes when the host refuses, the network is down, or the answer is not a version document - the paths that
// matter most, because they are the ones where the log is the only evidence of what happened.
//
// This fixture drives the real module through all four with stubs, and fails on the old shape.
const Module = require('node:module');
const assert = require('node:assert');

let lines = [];
let nextAnswer = null;
const realLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'electron') return { shell: { openPath() {} }, app: {} };
  if (request === './updatelog.cjs') return { createUpdateLog: () => ({ write: (m) => lines.push(String(m)) }) };
  try { return realLoad.apply(this, arguments); }
  catch (e) { console.error('could not load ' + request + ': ' + String(e.message).split('\n')[0]); throw e; }
};

const updater = require('../../cortex/desk-src/updater.cjs');
const sharedCheck = require('../../cortex/desk-src/update-check.cjs');
Module._load = realLoad;
// The real module object the updater captured: overriding its check is how each answer is planted.
sharedCheck.check = async () => nextAnswer;
sharedCheck.rememberedRow = () => null;

const app = { getVersion: () => '5.162.45', getPath: () => '/tmp' };

let checks = 0;
async function ok(label, fn) { await fn(); checks++; console.log('  ok  ' + label); }

(async () => {
  await ok('the host refusing is logged, and the check reports it rather than throwing', async () => {
    lines = [];
    nextAnswer = { kind: 'refused', status: 503 };
    const r = await updater.updateCheck(app);
    assert.ok(r, 'the check rejected instead of reporting a refusal - that is the defect this fixture exists for');
    assert.equal(r.refused, true, 'the check did not report a refusal: ' + JSON.stringify(r));
    assert.equal(r.status, 503);
    assert.ok(lines.some((l) => /host refused it with HTTP 503/.test(l)), 'nothing was logged: ' + JSON.stringify(lines));
  });

  await ok('a 429 says it is a quota answer and not offline', async () => {
    lines = [];
    nextAnswer = { kind: 'refused', status: 429 };
    const r = await updater.updateCheck(app);
    assert.equal(r.refused, true);
    assert.ok(lines.some((l) => /quota answer/.test(l)), 'the 429 sentence is missing: ' + JSON.stringify(lines));
  });

  await ok('no network is logged as no network, not as a refusal', async () => {
    lines = [];
    nextAnswer = { kind: 'error', message: 'getaddrinfo ENOTFOUND datum-dl.pages.dev' };
    const r = await updater.updateCheck(app);
    assert.ok(r, 'the check rejected instead of reporting offline - that is the defect this fixture exists for');
    assert.equal(r.offline, true, 'the check did not report offline: ' + JSON.stringify(r));
    assert.ok(lines.some((l) => /no network/.test(l)), 'the offline sentence is missing: ' + JSON.stringify(lines));
  });

  await ok('an answer that is not a version document is logged as that', async () => {
    lines = [];
    nextAnswer = { kind: 'ok', body: '<html>not a feed</html>' };
    const r = await updater.updateCheck(app);
    assert.ok(r, 'the check rejected instead of reporting a bad answer');
    assert.equal(r.badAnswer, true, 'the check did not report a bad answer: ' + JSON.stringify(r));
    assert.ok(lines.some((l) => /not a version document/.test(l)), 'the bad-answer sentence is missing: ' + JSON.stringify(lines));
  });

  await ok('a host error carrying an HTTP status is refused, and says which', async () => {
    lines = [];
    nextAnswer = { kind: 'error', message: 'the check did not answer http 502' };
    const r = await updater.updateCheck(app);
    assert.equal(r.refused, true);
    assert.equal(r.status, 502);
    assert.ok(lines.some((l) => /HTTP 502/.test(l)), 'the status sentence is missing: ' + JSON.stringify(lines));
  });

  console.log(`\ncortex updater log: ${checks} groups passed`);
})().catch((e) => { console.error('FAIL: ' + (e && e.message)); process.exit(1); });
