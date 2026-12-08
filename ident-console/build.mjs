#!/usr/bin/env node
// Rebuild the console Worker from src/ and prove it is the exact script Cloudflare runs.
//
// src/ is NOT a prettified source tree. The live Worker was bundled by a tool whose source map was never
// stored, so a reformatted copy could never reproduce the deployed bytes - and a copy that does not
// reproduce them is another thing that drifts. What src/ holds is the deployed script itself, split at
// real top-level boundaries (every `function`, `const`, `class` and the sourceMappingURL trailer). The
// build joins those files back in name order with one newline between them and refuses to write anything
// unless the result is byte-identical to the provenance record.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const prov = JSON.parse(readFileSync(new URL('./provenance.json', import.meta.url), 'utf8'));
const dir = new URL('./src/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort();
if (!files.length) {
  console.error('FAIL: src/ holds no modules');
  process.exit(1);
}
const body = files.map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');
const bytes = Buffer.byteLength(body);
const sha = createHash('sha256').update(Buffer.from(body, 'utf8')).digest('hex');

const want = process.argv.includes('--expect') ? process.argv[process.argv.indexOf('--expect') + 1] : prov.worker.sha256;
const wantBytes = process.argv.includes('--expect') ? null : prov.worker.bytes;

console.log('modules: %d', files.length);
console.log('bytes:   %d%s', bytes, wantBytes === null ? '' : ' (provenance ' + wantBytes + ')');
console.log('sha256:  %s', sha);
console.log('want:    %s', want);

if (wantBytes !== null && bytes !== wantBytes) {
  console.error('FAIL: the rebuild is %d bytes, the deployed script is %d', bytes, wantBytes);
  process.exit(1);
}
if (sha !== want) {
  console.error('FAIL: the rebuild does not reproduce the deployed script');
  process.exit(1);
}
mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./dist/worker.mjs', import.meta.url), body);
console.log('PASS: src/ rebuilds the deployed script byte for byte (%d bytes, %s)', bytes, sha);
