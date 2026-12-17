/* Writing a shared record without losing somebody else's line.
 *
 * Why this exists: on 2026-12-15 four fill processes finished at the same moment and each rewrote
 * tools/release/i18n-single-reader-written.json from the copy it had read at the start. Three values had been
 * written to packs; one entry survived. Nothing failed, nothing warned, and the loss was only visible because
 * the count in the log said three and the file said two.
 *
 * Two shapes, and a record should pick one:
 *   appendRecord()  for a log - one JSON object per line, appended. Concurrent writers cannot lose each other's
 *                   lines because there is no read-modify-write. This is the default and the right shape for
 *                   anything several lanes write.
 *   writeRecordLocked()  for a file that must stay one object - a keyset record, a baseline. It takes a lock
 *                   file beside the record (O_EXCL, so the second writer waits rather than clobbers), writes a
 *                   temp file, renames it into place, and removes the lock. A crash leaves a stale .lock, so the
 *                   wait is bounded and the failure is loud instead of silent.
 */
import fs from 'node:fs';

export function appendRecord(path, obj) {
  fs.appendFileSync(path, JSON.stringify(obj) + '\n');
}

export function writeRecordLocked(path, text, { waitMs = 5000 } = {}) {
  const lock = path + '.lock';
  const until = Date.now() + waitMs;
  let fd = null;
  while (fd === null) {
    try { fd = fs.openSync(lock, 'wx'); }
    catch (e) {
      if (e.code !== 'EEXIST') throw e;
      if (Date.now() > until) throw new Error('record is locked by another writer: ' + lock + ' (remove it if no writer is running)');
      const t = Date.now() + 50; while (Date.now() < t) { /* bounded spin, no sleep dependency */ }
    }
  }
  try {
    const tmp = path + '.tmp.' + process.pid;
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, path);
  } finally {
    fs.closeSync(fd);
    try { fs.unlinkSync(lock); } catch { /* already gone */ }
  }
}

/* The lock has to cover the read as well as the write. Locking only the write looks right and still loses
   data: two processes read the same copy, take the lock in turn, and the second one writes back the first
   one's stale view. Measured on 2026-12-15 with a two-process test over this very helper - forty appends,
   twenty survived - which is why the shape below exists and is the one to use for a read-modify-write. */
export function updateRecordLocked(path, mutate, { waitMs = 5000, fallback = {} } = {}) {
  const lock = path + '.lock';
  const until = Date.now() + waitMs;
  let fd = null;
  while (fd === null) {
    try { fd = fs.openSync(lock, 'wx'); }
    catch (e) {
      if (e.code !== 'EEXIST') throw e;
      if (Date.now() > until) throw new Error('record is locked by another writer: ' + lock + ' (remove it if no writer is running)');
      const t = Date.now() + 50; while (Date.now() < t) { /* bounded spin */ }
    }
  }
  try {
    let cur = fallback;
    try { cur = JSON.parse(fs.readFileSync(path, 'utf8')); } catch { /* first write, or unreadable: fallback */ }
    const next = mutate(cur);
    const tmp = path + '.tmp.' + process.pid;
    fs.writeFileSync(tmp, (typeof next === 'string' ? next : JSON.stringify(next, null, 1)) + '\n');
    fs.renameSync(tmp, path);
    return next;
  } finally {
    fs.closeSync(fd);
    try { fs.unlinkSync(lock); } catch { /* already gone */ }
  }
}
