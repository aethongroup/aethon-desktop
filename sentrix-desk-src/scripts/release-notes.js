#!/usr/bin/env node
'use strict';
// Prints the release notes (Markdown) for one version from CHANGELOG.md. Fails if there is no entry: a release needs one.
//   node scripts/release-notes.js 2.1.0
const path = require('path');
const root = process.env.SENTRIX_ROOT || path.join(__dirname, '..');
const fs = require('fs');
const v = String(process.argv[2] || '').replace(/^v/, ''); if (!/^\d+\.\d+\.\d+$/.test(v)) { console.error('usage: node scripts/release-notes.js 2.1.0'); process.exit(2); }
let text = ''; try { text = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'); } catch { console.error('CHANGELOG.md not found'); process.exit(1); }
const lines = text.split('\n'), i = lines.findIndex((l) => new RegExp(`^##\\s+${v.replace(/\./g, '\\.')}(\\s|$)`).test(l));
if (i < 0) { console.error(`CHANGELOG.md has no entry for ${v}. Add one before releasing.`); process.exit(1); }
const body = []; for (let j = i + 1; j < lines.length && !/^##\s/.test(lines[j]); j++) body.push(lines[j]);
const items = body.map((l) => /^-\s+(.+)$/.exec(l.trim())).filter(Boolean).map((m) => { const [en, ar] = m[1].split(' // '); return `- ${en.trim()}${ar ? `\n  - ${ar.trim()}` : ''}`; });
if (!items.length || items.some((x) => /TODO/.test(x))) { console.error(`the entry for ${v} is empty or still has TODO in it`); process.exit(1); }
console.log(`## Sentrix ${v}\n\n${items.join('\n')}\n`);
