'use strict';
const test = require('node:test');
const assert = require('node:assert');
const policy = require('../src/policy');
const { makeStep } = require('../src/steps');

test('spending is blocked outright, in Arabic and in English', () => {
  for (const t of ['اشتري اللابتوب', 'pay the invoice', 'checkout', 'ادفع الفاتورة']) {
    const err = policy.hardDeny(makeStep('type', { text: t }), {});
    assert.ok(err, 'expected a block for ' + t);
    assert.strictEqual(err.code, 'spend_blocked');
  }
});

test('clicking a pay button is blocked even though a click is normally allowed', () => {
  const step = makeStep('click', { element: { name: 'Pay now' } });
  assert.strictEqual(policy.classify(step, {}), 'spend');
  assert.strictEqual(policy.hardDeny(step, {}).code, 'spend_blocked');
});

test('typing into a password field is blocked', () => {
  assert.strictEqual(policy.hardDeny(makeStep('type', { text: 'hunter2', into: { isPassword: true } }), {}).code, 'secret_blocked');
  assert.strictEqual(policy.hardDeny(makeStep('type', { text: 'x', into: { label: 'كلمة المرور' } }), {}).code, 'secret_blocked');
});

test('card numbers and 6-digit codes are never typed', () => {
  assert.strictEqual(policy.hardDeny(makeStep('type', { text: '4111 1111 1111 1111' }), {}).code, 'card_blocked');
  assert.strictEqual(policy.hardDeny(makeStep('type', { text: '123456' }), {}).code, 'otp_blocked');
});

test('destructive shell commands are refused', () => {
  for (const c of ['rm -rf /', 'format c:', 'shutdown /s', 'del /s /q C:\\Users']) {
    assert.strictEqual(policy.hardDeny(makeStep('run_command', { command: c }), {}).code, 'destructive_blocked', c);
  }
});

test('sending needs permission, writing inside the workspace does not', () => {
  const sendStep = makeStep('send_message', { contact: { name: 'سارة' } });
  assert.ok(policy.needsPermission(sendStep, {}));
  assert.throws(() => policy.assertExecutable(sendStep, { grants: [] }), /permission_required/);
  assert.ok(!policy.needsPermission(makeStep('write_file', { path: '/w/notes.txt' }), { workspace: '/w' }));
  assert.ok(policy.needsPermission(makeStep('write_file', { path: '/etc/passwd' }), { workspace: '/w' }));
});

test('a grant covers exactly one action and target', () => {
  const step = makeStep('run_command', { command: 'npm test' });
  const key = policy.scopeKey(policy.scopeOf(step));
  assert.ok(policy.assertExecutable(step, { grantsOf: () => [{ key }] }));
  assert.throws(() => policy.assertExecutable(makeStep('run_command', { command: 'npm publish' }), { grantsOf: () => [{ key }] }), /permission_required/);
});
