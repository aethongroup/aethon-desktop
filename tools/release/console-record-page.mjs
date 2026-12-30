#!/usr/bin/env node
/* Put the page a person receives into the console's provenance record.
 *
 * Called by ident-console-deploy.yml after the page check passes. It lives here rather than inline in the
 * workflow because a multi-line python heredoc inside a YAML block scalar has to be indented exactly to the
 * block or bash never finds its terminator: that defect cost two runs on 2026-12-12 ("wanted PYRB", then
 * "unexpected end of file"), and again on 2026-12-13 for an inline python3 -c. A script file cannot make
 * that mistake.
 *
 * Usage: node tools/release/console-record-page.mjs <file-with-the-served-page> [record-path]
 */
import fs from 'node:fs';
import crypto from 'node:crypto';

const file = process.argv[2];
const recordPath = process.argv[3] || 'ident-console/provenance.json';
if (!file) {
  console.log('COULD-NOT-MEASURE: no page file was given, so the record was not touched');
  process.exit(3);
}
const body = fs.readFileSync(file);
if (body.length < 1000) {
  console.log(`COULD-NOT-MEASURE: the page file is ${body.length} bytes, which is not a console page`);
  process.exit(3);
}
const record = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
record.page = {
  bytes: body.length,
  sha256: crypto.createHash('sha256').update(body).digest('hex'),
  // THE FETCH TIME, NOT THE TIME THIS TOOL RAN. They are seconds apart at best and a different read at
  // worst: the step fetches the page, and the record is written afterwards. A record of what the host served
  // is only a record if it says when the host was asked, so the caller passes that moment in.
  fetched_at: (process.argv[4] || new Date().toISOString().replace(/\.\d+Z$/, 'Z')),
  fetched_by: 'read from the deployed host by ident-console-deploy.yml after the page check passed',
};
fs.writeFileSync(recordPath, JSON.stringify(record, null, 1) + '\n');
console.log(`page recorded: ${record.page.bytes} bytes, sha256 ${record.page.sha256}`);
