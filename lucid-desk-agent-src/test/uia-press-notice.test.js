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

// What ps/uia.ps1 returns for a pressed element: the Describe block, plus the members the invoke and
// refusal paths add. A call site reading anything else can only ever be empty - run 48476810248 printed
// "the case ran and produced nothing for this" for element and automationId because the call sites read
// $press.element.name and the result has a name member and no element member.
function pressMembers() {
  const uia = fs.readFileSync(path.join(__dirname, '..', 'ps', 'uia.ps1'), 'utf8');
  const start = uia.indexOf('function Describe($el)');
  const end = uia.indexOf('if ($Mode -eq ', start);
  assert.ok(start >= 0 && end > start, 'ps/uia.ps1 no longer has the Describe block where this test expects it');
  const block = uia.slice(start, end);
  const keys = [];
  const re = /^ {6}([A-Za-z_][A-Za-z0-9_]*)\s*=/gm;
  let m;
  while ((m = re.exec(block)) !== null) keys.push(m[1]);
  assert.ok(keys.length >= 8, 'read only ' + keys.length + ' members out of Describe');
  return keys.concat(['ok', 'pressed', 'reason', 'count', 'index', 'differs', 'found', 'names', 'selector', 'expected', 'truncated', 'window', 'elements']);
}

function pressMemberProblems(text, allowed) {
  const problems = [];
  const pressLike = ['press', 'miss', 'past', 'race', 'open', 'comboPress'];
  const re = /\$([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)/g;
  for (const line of text.split('\n')) {
    if (!/^\s*Set-Ev\s+'[A-Za-z_]+'/.test(line)) continue;
    let m;
    while ((m = re.exec(line)) !== null) {
      if (pressLike.includes(m[1]) && !allowed.includes(m[2])) problems.push(m[0]);
    }
  }
  return problems;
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

test('the row\'s summary sentence is built from the reasons Set-Ev recorded', () => {
  // It prints only when a field breaks, so no green run exercises it: 48477175844 failed with two empty
  // fields and the sentence said "passed unparenthesised". The sentence has to carry what broke and why,
  // and both Set-Ev branches have to record it, or it can only ever say one thing about two causes.
  const why = source.split('\n').find((l) => /^\s*\$why = 'a notice field is not a value/.test(l));
  assert.ok(why, 'the row no longer builds its summary sentence where this test expects it');
  assert.match(why, /\$script:evBrokenWhy -join/, 'the sentence does not join the reasons Set-Ev recorded');
  const setEv = source.slice(source.indexOf('function Set-Ev'), source.indexOf('function Invoke-Uia'));
  const expressionBranch = setEv.slice(setEv.indexOf('$s -match'), setEv.indexOf('IsNullOrEmpty'));
  assert.match(expressionBranch, /\$script:evBrokenWhy \+=/, 'the unparenthesised branch records no reason');
  assert.match(expressionBranch, /passed unparenthesised/, 'the unparenthesised reason names no cause');
  const emptyBranch = setEv.slice(setEv.indexOf('IsNullOrEmpty'));
  assert.match(emptyBranch, /\$script:evBrokenWhy \+=/, 'the empty-value branch records no reason');
  assert.match(emptyBranch, /produced nothing/, 'the empty-value reason names no cause');
  assert.doesNotMatch(emptyBranch.split('\n')[1] || '', /unparenthesised/, 'the empty-value reason names the other cause');
});

test('every member a call site reads off a press result exists in what the product returns', () => {
  const allowed = pressMembers();
  const problems = pressMemberProblems(source, allowed);
  assert.deepEqual(problems, [], 'these can only ever be empty: ' + JSON.stringify(problems));
  // and the check can fail: this is the member run 48476810248 read
  assert.deepEqual(pressMemberProblems("    Set-Ev 'element' ([string]$press.element.name)", allowed), ['$press.element']);
});
