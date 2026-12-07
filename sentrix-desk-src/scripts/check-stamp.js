#!/usr/bin/env node
// Fails unless every page the app serves carries a build stamp that verifies.
// Usage: node scripts/check-stamp.js <dir> <version>
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const dir = process.argv[2] || '.';
const version = process.argv[3];
if (!version) { console.error('usage: node scripts/check-stamp.js <dir> <version>'); process.exit(2); }
const files = ['public/index.html', 'titlebar.html'];
let bad = 0;
for (const rel of files) {
  const p = path.join(dir, rel);
  const t = fs.readFileSync(p, 'utf8');
  const m = t.match(/<meta name="build" content="sentrix-desktop\/([0-9.]+)\/([0-9a-f]{12})">/);
  if (!m) { console.log('FAIL ' + rel + ': no build stamp'); bad++; continue; }
  if (m[1] !== version) { console.log('FAIL ' + rel + ': stamp says ' + m[1] + ', build is ' + version); bad++; continue; }
  const h = crypto.createHash('sha256').update(t.replace(m[0], ''), 'utf8').digest('hex').slice(0, 12);
  if (h !== m[2]) { console.log('FAIL ' + rel + ': stamp does not verify (' + h + ' vs ' + m[2] + ')'); bad++; continue; }
  console.log('OK ' + rel + ' -> ' + m[0]);
}
process.exit(bad ? 1 : 0);
