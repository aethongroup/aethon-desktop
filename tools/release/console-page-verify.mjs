#!/usr/bin/env node
/* Does the host serve the page the commit declared?
 *
 * The record is written from the host after a deploy, which answers "what is live" but not "is what is
 * live the thing we said we were shipping". On 2026-12-14 the record was declared ahead of the deploy so an
 * approved page change could go out; without this check, a host serving something else would simply have
 * its bytes written into the record and the declaration would attest itself.
 *
 * So this compares the page the host served with the digest the commit declared, and when they differ it
 * says both numbers, marks the record unverified, and exits 1. A deploy that serves a different page is a
 * failed deploy, not a quiet re-record.
 *
 * Usage: node tools/release/console-page-verify.mjs <served-page-file> <declared-sha256> [record-path]
 *        node tools/release/console-page-verify.mjs --selftest
 * Exit:  0 the host serves the declared page, 1 it does not, 3 nothing was measured.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

function verify(pageFile, declared, recordPath) {
  if (!pageFile || !fs.existsSync(pageFile)) {
    return { code: 3, line: `COULD-NOT-MEASURE: no served page at ${pageFile}` };
  }
  const body = fs.readFileSync(pageFile);
  if (body.length < 1000) {
    return { code: 3, line: `COULD-NOT-MEASURE: the served page is ${body.length} bytes, which is not a console page` };
  }
  if (!declared) {
    return { code: 3, line: 'COULD-NOT-MEASURE: no declared digest was given, so there is nothing to compare against' };
  }
  const served = sha(body);
  const agree = served === declared;
  if (recordPath && fs.existsSync(recordPath)) {
    const d = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
    d.page = d.page || {};
    d.page.verified = agree;
    d.page.declared_sha256 = declared;
    d.page.served_sha256 = served;
    d.history = d.history || [];
    d.history.push({
      at: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
      bytes: body.length,
      sha256: served,
      note: agree
        ? 'verified: the host serves the page the commit declared'
        : `UNVERIFIED: the host serves ${served.slice(0, 12)} but the commit declared ${declared.slice(0, 12)}`,
    });
    fs.writeFileSync(recordPath, JSON.stringify(d, null, 1) + '\n');
  }
  if (agree) {
    return { code: 0, line: `PASS: the host serves the declared page (${body.length} bytes, sha256 ${served.slice(0, 12)})` };
  }
  return {
    code: 1,
    line: `FAIL: the host serves a different page than the commit declared\n  declared: ${declared}\n  served  : ${served} (${body.length} bytes)\n  the record is marked unverified; do not call this deploy good until the two agree`,
  };
}

const args = process.argv.slice(2);
if (args[0] === '--selftest') {
  const tmp = fs.mkdtempSync('/tmp/page-verify-');
  const good = tmp + '/page.html';
  fs.writeFileSync(good, '<!doctype html>' + 'x'.repeat(4000));
  const declared = sha(fs.readFileSync(good));
  const record = tmp + '/prov.json';
  fs.writeFileSync(record, JSON.stringify({ page: {}, history: [] }, null, 1));
  const pass = verify(good, declared, record);
  const badDeclared = sha(Buffer.from('a page nobody served'));
  const fail = verify(good, badDeclared, record);
  const after = JSON.parse(fs.readFileSync(record, 'utf8'));
  const cases = [
    ['a served page equal to the declaration passes', pass.code === 0],
    ['a declaration the host does not serve fails', fail.code === 1],
    ['the failure names both digests', fail.line.includes(badDeclared) && fail.line.includes(declared)],
    ['the record is marked unverified on the failure', after.page.verified === false],
    ['no page means nothing was measured', verify(tmp + '/nope.html', declared, record).code === 3],
    ['no declaration means nothing was measured', verify(good, '', record).code === 3],
  ];
  let bad = 0;
  for (const [name, ok] of cases) { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) bad++; }
  console.log(`console-page-verify selftest: ${cases.length} cases, ${bad} failed`);
  process.exit(bad ? 1 : 0);
}

const [pageFile, declared, recordPath] = args;
const r = verify(pageFile, declared, recordPath || 'ident-console/provenance.json');
console.log(r.line);
process.exit(r.code);
