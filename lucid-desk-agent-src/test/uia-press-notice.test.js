'use strict';
// The notice the press row prints is built from call sites inside verify/uia-press.ps1, and the defect this
// file exists for is that a test which composes the notice itself - with values of its own - never runs the
// code that composes the notice. On run 48472791922 the notice printed
//
//   pressed=[string]@{focused=True; ...}.pressed
//
// because `Set-Ev 'pressed' [string]$press.pressed` is not a cast in argument position: PowerShell hands the
// function the word [string], the object's own text and the member name as literal text. A harness that
// passed 'invoke' to Set-Ev stayed green through all of it.
//
// So this file reads the row's source, takes the real Set-Ev call sites out of it, and checks their shape.
// It needs no PowerShell, so it runs in the unit-test step on any machine. The companion
// verify/test-uia-press-notice.ps1 runs the same extracted lines against a stub object where PowerShell is
// available; this one is the half that always runs.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROW = path.join(__dirname, '..', 'verify', 'uia-press.ps1');
const source = fs.readFileSync(ROW, 'utf8');

// A Set-Ev argument is safe only if it is a quoted literal or a parenthesised expression. A bare cast is the
// defect: `[string]$o.p` in argument position is three pieces of text, not a value.
function noticeCallProblems(text) {
  const problems = [];
  const re = /^\s*Set-Ev\s+'([A-Za-z_]+)'\s+(.+?)\s*$/;
  for (const line of text.split('\n')) {
    const m = line.match(re);
    if (!m) continue;
    const key = m[1];
    const arg = m[2];
    if (/^\[[A-Za-z]+\]/.test(arg)) {
      problems.push({ key, arg, why: 'unparenthesised cast: this passes the type name and the member text, not the value' });
      continue;
    }
    const quoted = /^'[^']*'$/.test(arg);
    const parenthesised = arg.startsWith('(') && arg.endsWith(')');
    if (!quoted && !parenthesised) {
      problems.push({ key, arg, why: 'neither a quoted literal nor a parenthesised expression' });
    }
  }
  return problems;
}

function callSiteKeys(text) {
  const keys = [];
  const re = /^\s*Set-Ev\s+'([A-Za-z_]+)'/;
  for (const line of text.split('\n')) {
    const m = line.match(re);
    if (m) keys.push(m[1]);
  }
  return keys;
}

function seededKeys(text) {
  const start = text.indexOf('$script:ev = [ordered]@{');
  const end = text.indexOf('}', start);
  const block = text.slice(start, end);
  const keys = [];
  const re = /^\s*([A-Za-z_]+)\s*=/gm;
  let m;
  while ((m = re.exec(block)) !== null) keys.push(m[1]);
  return keys;
}

test('every Set-Ev call site passes a value, not the text of an expression', () => {
  const problems = noticeCallProblems(source);
  assert.deepEqual(problems, [], 'the notice would print these as expressions: ' + JSON.stringify(problems));
});

test('the checker itself can fail, on the exact line the run printed', () => {
  const planted = "    Set-Ev 'pressed' [string]$press.pressed";
  const problems = noticeCallProblems(planted);
  assert.equal(problems.length, 1);
  assert.equal(problems[0].key, 'pressed');
  assert.match(problems[0].why, /unparenthesised/);
  // and a line that only looks unusual is still accepted
  assert.deepEqual(noticeCallProblems("    Set-Ev 'label' (([string]$before) + ' -> ' + ([string]$after))"), []);
  assert.deepEqual(noticeCallProblems("    Set-Ev 'would_have_read' 'غلط'"), []);
});

test('every field a call site writes is seeded, so a case that never runs still says so', () => {
  const seeded = new Set(seededKeys(source));
  const missing = callSiteKeys(source).filter((k) => !seeded.has(k));
  assert.deepEqual(missing, [], 'a field with no seed prints nothing at all when its case never runs: ' + JSON.stringify(missing));
});

test('Set-Ev refuses an expression and an empty value, and marks the row broken', () => {
  // The guard has to exist in the row and has to do more than tidy the text: the row goes red on it.
  assert.match(source, /\$s -match '\^\\\[\[A-Za-z\]\+\\\]'/, 'the expression guard is gone from Set-Ev');
  assert.match(source, /@\\\{/, 'the object-literal guard is gone from Set-Ev');
  const setEv = source.slice(source.indexOf('function Set-Ev'), source.indexOf('function Invoke-Uia'));
  assert.match(setEv, /\$script:evBroken = \$true/, 'Set-Ev no longer marks the row broken');
  const emptyBranch = setEv.slice(setEv.indexOf('IsNullOrEmpty'));
  assert.match(emptyBranch, /\$script:evBroken = \$true/, 'an empty value no longer fails the row');
});
