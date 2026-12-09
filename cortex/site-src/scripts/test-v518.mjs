import assert from 'node:assert/strict';
import { createMemorySession, getMemoryDiagnostics, resetMemoryManagerForTests } from '../src/memory.js';
import { createStorageSession, getStorageDiagnostics, resetStorageManagerForTests } from '../src/storage.js';
import { createResourceScope, resetResourceManagerForTests } from '../src/resources.js';

class MemoryStorage {
  data = new Map();
  get length() { return this.data.size; }
  key(i) { return [...this.data.keys()][i] ?? null; }
  getItem(k) { return this.data.has(String(k)) ? this.data.get(String(k)) : null; }
  setItem(k, v) { this.data.set(String(k), String(v)); }
  removeItem(k) { this.data.delete(String(k)); }
  clear() { this.data.clear(); }
}
globalThis.localStorage = new MemoryStorage();
resetMemoryManagerForTests(); resetStorageManagerForTests(); resetResourceManagerForTests();

const scope = createResourceScope('notes', { id: 'v518-scope' });
const memory = createMemorySession('notes', 'win-1', scope, { maxEntries: 2, maxBytes: 1024 });
assert.equal(memory.set('object', { title: 'CORTEX', count: 3 }), true);
assert.deepEqual(memory.get('object'), { title: 'CORTEX', count: 3 });
assert.equal(memory.has('object'), true);
assert.equal(memory.set('second', 'two'), true);
assert.equal(memory.set('third', 'three'), true);
assert.equal(memory.has('object'), false, 'LRU entry should be evicted');
assert.equal(memory.stats().evictions, 1);
assert.equal(memory.set('bad', undefined), false);
const realNow = Date.now;
assert.equal(memory.set('short-lived', 'temp', { ttlMs: 1000 }), true);
Date.now = () => realNow() + 5000;
assert.equal(memory.get('short-lived', 'expired'), 'expired', 'expired cache values must be discarded');
Date.now = realNow;
assert.equal(memory.get('missing', 'fallback'), 'fallback');
assert.equal(getMemoryDiagnostics().activeSessions, 1);

const storeA = createStorageSession('notes', 'win-1', scope, { quotaBytes: 1024 });
const storeB = createStorageSession('calendar', 'win-2', scope, { quotaBytes: 1024 });
assert.equal(storeA.set('draft', { text: 'hello' }), true);
assert.equal(storeA.set('too-large', 'x'.repeat(2048)), false, 'per-app quota must reject oversized writes');
assert.deepEqual(storeA.get('draft'), { text: 'hello' });
assert.equal(storeB.get('draft'), null, 'app namespaces must not overlap');
assert.deepEqual(storeA.keys(), ['draft']);
assert.equal(storeA.remove('draft'), true);
assert.equal(storeA.get('draft'), null);
assert.equal(storeA.set('persist', 'value'), true);
storeA.dispose();
const reopened = createStorageSession('notes', 'win-3', scope);
assert.equal(reopened.get('persist'), 'value', 'storage survives session disposal');
assert.equal(reopened.clear(), 1);
assert.equal(reopened.get('persist'), null);
assert.equal(getStorageDiagnostics().activeSessions, 2);

scope.dispose('test-complete');
assert.equal(memory.active, false, 'resource disposal clears volatile memory');
assert.equal(storeB.active, false);
assert.equal(reopened.active, false);
assert.equal(getMemoryDiagnostics().activeSessions, 0);
assert.equal(getStorageDiagnostics().activeSessions, 0);
resetMemoryManagerForTests(); resetStorageManagerForTests(); resetResourceManagerForTests();
delete globalThis.localStorage;
console.log('CORTEX v5.18 memory/storage tests: PASS');
