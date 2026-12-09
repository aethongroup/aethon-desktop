#!/usr/bin/env node
'use strict';
// Starts a release: sets the version in package.json and adds an entry to CHANGELOG.md for you to fill in.
//   node scripts/bump-version.js 2.2.0      (or: npm run bump -- 2.2.0)
const fs = require('fs'), path = require('path');
const root = process.env.SENTRIX_ROOT || path.join(__dirname, '..');
const next = String(process.argv[2] || '').replace(/^v/, ''), pj = path.join(root, 'package.json'), cl = path.join(root, 'CHANGELOG.md');
if (!/^\d+\.\d+\.\d+$/.test(next)) { console.error('usage: node scripts/bump-version.js 2.2.0'); process.exit(2); }
const pkg = JSON.parse(fs.readFileSync(pj, 'utf8')), cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
if (cmp(next, pkg.version) <= 0) { console.error(`${next} is not newer than the current version ${pkg.version}`); process.exit(1); }
let text = fs.readFileSync(cl, 'utf8'); if (new RegExp(`^##\\s+${next.replace(/\./g, '\\.')}\\b`, 'm').test(text)) { console.error(`CHANGELOG.md already has an entry for ${next}`); process.exit(1); }
const entry = `## ${next} - ${new Date().toISOString().slice(0, 10)}\n- TODO what changed, in English // TODO بالعربي\n\n`, at = text.search(/^##\s/m);
text = at < 0 ? text + '\n' + entry : text.slice(0, at) + entry + text.slice(at);
pkg.version = next; fs.writeFileSync(pj, JSON.stringify(pkg, null, 2) + '\n'); fs.writeFileSync(cl, text);
console.log(`Version is now ${next}. Next:\n  1. Replace the TODO lines in CHANGELOG.md (one line per change: English // العربي)\n  2. python3 tests/run.py\n  3. git commit -am "Release ${next}" && git tag v${next} && git push && git push --tags\nThe release workflow does the rest (tests, image, GitHub release).`);
