'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { resolve } = require('../src/contacts');

const book = [
  { name: 'سارة أحمد', channel: 'whatsapp' },
  { name: 'محمد علي', channel: 'whatsapp' },
  { name: 'محمد سيد', channel: 'telegram' },
  { name: 'Mohamed Ali', channel: 'telegram' },
  { name: 'أحمد' }
];

test('an exact Arabic name resolves', () => {
  const r = resolve('سارة أحمد', book);
  assert.strictEqual(r.status, 'ok');
  assert.strictEqual(r.contact.name, 'سارة أحمد');
});

test('hamza and taa marbuta differences still match', () => {
  assert.strictEqual(resolve('احمد', book).status, 'ok');
  assert.strictEqual(resolve('ساره احمد', book).status, 'ok');
});

test('two people with the same short name is ambiguous, never a guess', () => {
  const r = resolve('محمد', book);
  assert.strictEqual(r.status, 'ambiguous');
  assert.strictEqual(r.matches.length, 2);
});

test('an unknown name is reported as none', () => {
  assert.strictEqual(resolve('ياسين', book).status, 'none');
});
