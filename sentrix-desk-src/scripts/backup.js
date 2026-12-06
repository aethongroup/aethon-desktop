#!/usr/bin/env node
'use strict';
// Consistent online backup of the SQLite database (safe while the server runs), verified, with simple retention.
// The encryption key is NOT in the backup. Keep SENTRIX_ENC_KEY (from .env) somewhere safe: without it, stored secrets cannot be read.
const fs = require('fs'), path = require('path');
const { DatabaseSync } = require('node:sqlite');
const src = process.env.SENTRIX_DB || path.join(__dirname, '..', 'data', 'sentrix.db');
const dir = process.env.SENTRIX_BACKUP_DIR || path.join(path.dirname(src), 'backups');
const keep = Math.max(1, Number(process.env.SENTRIX_BACKUP_KEEP) || 14);
fs.mkdirSync(dir, { recursive: true });
const out = path.join(dir, `sentrix-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
try { const db = new DatabaseSync(src); db.exec(`VACUUM INTO '${out.replace(/'/g, "''")}'`); db.close(); } catch (e) { console.error('backup failed: ' + e.message); require('../src/ops').alertSync('BACKUP FAILED: ' + e.message); process.exit(1); }
const chk = new DatabaseSync(out), res = chk.prepare('PRAGMA integrity_check').get(); chk.close();
if (!res || res.integrity_check !== 'ok') { fs.unlinkSync(out); console.error('backup failed the integrity check'); require('../src/ops').alertSync('BACKUP FAILED the integrity check'); process.exit(1); }
const files = fs.readdirSync(dir).filter((f) => /^sentrix-.*\.db$/.test(f)).sort();
for (const f of files.slice(0, Math.max(0, files.length - keep))) fs.unlinkSync(path.join(dir, f));
console.log(out);
