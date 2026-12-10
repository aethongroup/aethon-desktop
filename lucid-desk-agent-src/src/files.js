'use strict';
// File work in Node, not PowerShell: same code on every platform, and every
// long operation reports real bytes so the card can show a real percentage.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

const DAY = 24 * 60 * 60 * 1000;

async function listDir(dir) {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  return entries.map((e) => ({ name: e.name, dir: e.isDirectory(), path: path.join(dir, e.name) }));
}

// What a delete would actually do, before it does it. This is what the confirm
// card shows: folder, count, size, age threshold, and that it cannot be undone.
async function scanOldFiles(folder, olderThanDays) {
  const cutoff = Date.now() - Number(olderThanDays || 30) * DAY;
  const out = [];
  const stack = [folder];
  while (stack.length) {
    const dir = stack.pop();
    let entries;
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { stack.push(p); continue; }
      let st;
      try { st = await fsp.stat(p); } catch { continue; }
      if (st.mtimeMs < cutoff) out.push({ path: p, size: st.size, mtime: st.mtimeMs });
    }
  }
  return out;
}

async function deleteFiles(files, onProgress) {
  let done = 0;
  const total = files.length;
  let freed = 0;
  for (const f of files) {
    try { await fsp.unlink(f.path); freed += f.size; } catch { /* already gone */ }
    done += 1;
    if (onProgress) onProgress({ done, total, percent: total ? Math.round((done / total) * 100) : 100 });
  }
  return { deleted: done, freed };
}

// Copy with real progress: bytes written, not a spinner.
async function copyWithProgress(src, dest, onProgress, opts) {
  const o = opts || {};
  const st = await fsp.stat(src);
  const total = st.size;
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  let written = 0;
  let last = 0;
  await new Promise((resolve, reject) => {
    const rs = fs.createReadStream(src);
    const ws = fs.createWriteStream(dest);
    rs.on('data', (chunk) => {
      written += chunk.length;
      const now = Date.now();
      if (onProgress && (now - last > 100 || written === total)) {
        last = now;
        onProgress({ written, total, percent: total ? Math.round((written / total) * 100) : 100 });
      }
    });
    rs.on('error', reject);
    ws.on('error', reject);
    ws.on('finish', resolve);
    if (o.signal) o.signal.addEventListener('abort', () => { rs.destroy(); ws.destroy(); reject(new Error('aborted')); });
    rs.pipe(ws);
  });
  return { bytes: written, dest };
}

async function readText(p, maxBytes) {
  const cap = maxBytes || 200000;
  const st = await fsp.stat(p);
  const fh = await fsp.open(p, 'r');
  try {
    const buf = Buffer.alloc(Math.min(cap, st.size));
    await fh.read(buf, 0, buf.length, 0);
    return { text: buf.toString('utf8'), bytes: st.size, truncated: st.size > cap };
  } finally { await fh.close(); }
}

module.exports = { listDir, scanOldFiles, deleteFiles, copyWithProgress, readText, DAY };
