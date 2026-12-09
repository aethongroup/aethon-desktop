import assert from 'node:assert/strict';
import { getSystemControlSnapshot, runSystemMaintenance, createSystemBackup } from '../src/system-control.js';
const snapshot = getSystemControlSnapshot();
for (const key of ['core','resources','kernel','security','processes','memory','storage','recovery','restorePoints']) assert.ok(Object.hasOwn(snapshot,key), `missing ${key}`);
assert.equal(runSystemMaintenance('not-allowed').ok, false);
const point = runSystemMaintenance('restore-point'); assert.equal(point.ok, true);
const backup = createSystemBackup(); assert.equal(backup.ok, true); assert.equal(typeof backup.backup, 'string');
const prune = runSystemMaintenance('prune-processes'); assert.equal(prune.ok, true);
console.log('CORTEX v5.20 System Control tests: PASS');
