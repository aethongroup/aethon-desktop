#!/usr/bin/env node
/* Keep a page's Content-Security-Policy in step with the page.
 *
 * A CSP that lists 'sha256-...' for inline scripts only lets a script run while its text still
 * hashes to the listed value. Edit one word of an inline script and the browser refuses to run
 * that whole block, silently: the page still paints, and nothing on it works.
 *
 *   node tools/release/csp-hashes.mjs --check page.html   exit 1 and say which script is stale
 *   node tools/release/csp-hashes.mjs --write page.html   rewrite the meta CSP to match
 *
 * --write is meant to run in the build, before the file is packed, so a shipped page can never
 * carry a stale list. --check is meant to run as a gate, so a page that would ship dead fails
 * loudly instead of looking fine.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const args = process.argv.slice(2);
const mode = args.includes('--write') ? 'write' : args.includes('--check') ? 'check' : null;
const files = args.filter(a => !a.startsWith('--'));
if (!mode || files.length === 0) {
  console.error('usage: csp-hashes.mjs (--check|--write) <file.html> [...]');
  process.exit(2);
}

const b64 = s => createHash('sha256').update(s, 'utf8').digest('base64');
const scriptRe = /<script(?![^>]*\bsrc\s*=)([^>]*)>([\s\S]*?)<\/script>/gi;
const metaRe = /<meta[^>]*http-equiv=["']?Content-Security-Policy["']?[^>]*content="([^"]*)"[^>]*>/i;

let failed = 0;
for (const file of files) {
  const html = readFileSync(file, 'utf8');
  const meta = html.match(metaRe);
  if (!meta) {
    console.log(`${file}: NOT MEASURED - no Content-Security-Policy meta tag, so there is no list to keep in step`);
    process.exit(1);
  }
  const csp = meta[1];
  if (!/\bscript-src\b/i.test(csp)) {
    console.log(`${file}: NOT MEASURED - the policy has no script-src, so inline scripts are not hashed`);
    process.exit(1);
  }
  const want = [];
  let m;
  scriptRe.lastIndex = 0;
  while ((m = scriptRe.exec(html))) {
    const attrs = m[1] || '';
    if (/\btype\s*=\s*["']?application\/(ld\+)?json/i.test(attrs)) continue;
    want.push("'sha256-" + b64(m[2]) + "'");
  }
  if (want.length === 0) {
    console.log(`${file}: NOT MEASURED - the page has no inline scripts, so there is nothing to hash`);
    process.exit(1);
  }
  const have = (csp.match(/'sha256-[^']+'/g) || []);
  const missing = want.filter(h => !have.includes(h));
  const extra = have.filter(h => !want.includes(h));

  if (mode === 'check') {
    if (missing.length || extra.length) {
      console.log(`FAIL: ${file} has ${want.length} inline script(s) and its policy does not match them.`);
      if (missing.length) console.log(`  ${missing.length} script(s) would be refused by the browser: ${missing.join(' ')}`);
      if (extra.length) console.log(`  ${extra.length} listed hash(es) belong to no script on the page: ${extra.join(' ')}`);
      console.log('  run with --write to bring the policy in step with the page');
      failed = 1;
    } else {
      console.log(`ok: ${file} - all ${want.length} inline script(s) match the policy`);
    }
    continue;
  }

  if (!missing.length && !extra.length) {
    console.log(`ok: ${file} - already in step, nothing written`);
    continue;
  }
  const replaced = csp.replace(/'sha256-[^']+'\s*/g, '').replace(/\bscript-src\b([^;]*)/i, (_, rest) => {
    return 'script-src' + rest.replace(/\s+$/, '') + ' ' + want.join(' ');
  });
  const out = html.replace(meta[1], replaced);
  writeFileSync(file, out);
  console.log(`wrote: ${file} - policy now carries ${want.length} hash(es) for ${want.length} inline script(s)`);
}
process.exit(failed);
