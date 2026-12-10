'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const files = require('../src/files');
const { consequence } = require('../src/describe');

function tmpdir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'lucid-test-')); }

test('a delete is counted and measured before it happens', async () => {
  const dir = tmpdir();
  const old = Date.now() - 60 * 24 * 60 * 60 * 1000;
  for (let i = 0; i < 5; i++) {
    const p = path.join(dir, 'old' + i + '.bin');
    fs.writeFileSync(p, Buffer.alloc(1024));
    fs.utimesSync(p, new Date(old / 1000), new Date(old / 1000));
  }
  fs.writeFileSync(path.join(dir, 'fresh.bin'), Buffer.alloc(10));
  const found = await files.scanOldFiles(dir, 30);
  assert.strictEqual(found.length, 5);
  const size = found.reduce((a, b) => a + b.size, 0);
  assert.strictEqual(size, 5120);

  const card = consequence({ kind: 'delete_files', prepared: { folder: dir, count: found.length, size, olderThanDays: 30 } });
  assert.match(card.title_ar, /5/);
  assert.strictEqual(card.irreversible, true);
  assert.ok(card.lines_ar.some((l) => l.includes('كيلوبايت')));

  let last = null;
  const r = await files.deleteFiles(found, (p) => { last = p; });
  assert.strictEqual(r.deleted, 5);
  assert.strictEqual(last.percent, 100);
  assert.ok(fs.existsSync(path.join(dir, 'fresh.bin')));
});

test('a copy reports real bytes, not a spinner', async () => {
  const dir = tmpdir();
  const src = path.join(dir, 'big.bin');
  fs.writeFileSync(src, Buffer.alloc(300 * 1024, 7));
  const seen = [];
  const r = await files.copyWithProgress(src, path.join(dir, 'sub', 'big.bin'), (p) => seen.push(p.percent));
  assert.strictEqual(r.bytes, 300 * 1024);
  assert.ok(seen.length >= 1);
  assert.strictEqual(seen[seen.length - 1], 100);
});
