#!/usr/bin/env node
/* Is this payload the one this release is building?
 *
 * A payload is a release of its own: it carries the web bytes, a manifest with the version it was cut
 * for, and the tag it was published under. A build that takes the payload by recency, or that takes a
 * tag from one place and a version from another, can package the bytes of one version and stamp them
 * with the number of another - and every downstream check passes, because each one is asking about the
 * number it was given rather than about the bytes underneath it.
 *
 * So the identity is compared, three ways, before anything is downloaded and built:
 *   - the tag the run was told to build,
 *   - the tag the manifest says it was published as,
 *   - the version the release will carry.
 *
 *   node tools/release/payload-identity.mjs --tag prism-payload-v95 --version 1.0.62 \
 *     --manifest /tmp/m/prism-payload-manifest.json
 *
 * Exit: 0 the payload is this release's bytes, 1 it is not, 3 the manifest could not be read.
 */
import fs from 'node:fs';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const TAG = opt('tag', '');
const VERSION = opt('version', '');
const MANIFEST = opt('manifest', '');
const PRODUCT = opt('product', 'prism');
/* A COUNTED PAYLOAD TAG MAY CARRY ITS VERSION. Measured 2026-12-27: tools/release/tag-family.mjs refuses any tag
 * cut after 25 December that does not name a dotted version, so PRISM's counter format became
 * prism-payload-v{version}-v{next} - and this shape, which knew only the bare counter, refused the payload the
 * chain had just published: "FAIL: 'prism-payload-v1.0.157-v2720' is not a prism payload tag", run 52116943429 at
 * resolve. Both shapes are accepted: the bare counter that every payload before today carries, and the counted
 * name that states its version. The optional hex suffix stays either way. */
const TAG_SHAPE = new RegExp('^' + PRODUCT + '-payload-v([0-9]+\\.[0-9]+\\.[0-9]+-v[0-9]+|[0-9]+)(-[0-9a-f]{6,})?$');

/* One judgement, used by the run and by the fixtures, so the self-test exercises the code that runs. */
export function judge({ tag, version, manifest }) {
  const bad = [];
  if (!tag) bad.push('no tag was named, so there is nothing to compare the payload against');
  else if (!TAG_SHAPE.test(tag)) bad.push(`'${tag}' is not a ${PRODUCT} payload tag`);
  if (!manifest || typeof manifest !== 'object') return { ok: false, couldNotRead: true, bad: ['the manifest is not an object'] };
  if (manifest.product && manifest.product !== PRODUCT) bad.push(`the manifest is for '${manifest.product}', not ${PRODUCT}`);
  if (manifest.payload_tag && tag && manifest.payload_tag !== tag) {
    bad.push(`the manifest says it was published as '${manifest.payload_tag}' but it was fetched from '${tag}'`);
  }
  if (!version) bad.push('no version was named, so there is nothing to compare the payload against');
  else if (manifest.version !== version) {
    bad.push(`the payload was cut for version ${manifest.version || '(none)'}, and this release carries ${version}`);
  }
  return { ok: bad.length === 0, couldNotRead: false, bad };
}

function selfTest() {
  const cases = [
    ['a matching payload passes',
      { tag: 'prism-payload-v95', version: '1.0.62', manifest: { product: 'prism', version: '1.0.62', payload_tag: 'prism-payload-v95' } }, 0],
    ['a payload cut for another version fails',
      { tag: 'prism-payload-v95', version: '1.0.62', manifest: { product: 'prism', version: '1.0.61', payload_tag: 'prism-payload-v95' } }, 1],
    ['a manifest that names a different tag fails',
      { tag: 'prism-payload-v95', version: '1.0.62', manifest: { product: 'prism', version: '1.0.62', payload_tag: 'prism-payload-v94' } }, 1],
    ['another product\'s payload fails',
      { tag: 'prism-payload-v95', version: '1.0.62', manifest: { product: 'lucid', version: '1.0.62', payload_tag: 'prism-payload-v95' } }, 1],
    ['a tag that is not a payload tag fails',
      { tag: 'prism-desktop-v1.0.62', version: '1.0.62', manifest: { product: 'prism', version: '1.0.62' } }, 1],
    ['a hash-suffixed payload tag passes',
      { tag: 'prism-payload-v95-abc123', version: '1.0.62', manifest: { product: 'prism', version: '1.0.62', payload_tag: 'prism-payload-v95-abc123' } }, 0],
    ['a counted tag that states its version passes',
      { tag: 'prism-payload-v1.0.157-v2720', version: '1.0.157', manifest: { product: 'prism', version: '1.0.157', payload_tag: 'prism-payload-v1.0.157-v2720' } }, 0],
    ['the bare counter still passes',
      { tag: 'prism-payload-v2719', version: '1.0.156', manifest: { product: 'prism', version: '1.0.156', payload_tag: 'prism-payload-v2719' } }, 0],
    ['a version-shaped tag with no counter is not a payload tag',
      { tag: 'prism-payload-v1.0.157', version: '1.0.157', manifest: { product: 'prism', version: '1.0.157' } }, 1],
    ['a manifest with no product field is judged on version and tag',
      { tag: 'prism-payload-v95', version: '1.0.62', manifest: { version: '1.0.62', payload_tag: 'prism-payload-v95' } }, 0],
  ];
  let bad = 0;
  for (const [name, input, want] of cases) {
    const r = judge(input);
    const got = r.ok ? 0 : 1;
    const ok = got === want;
    console.log((ok ? 'ok: ' : 'FAIL: ') + name + (ok ? '' : ` (wanted ${want}, got ${got}: ${r.bad.join('; ')})`));
    if (!ok) bad++;
  }
  console.log(bad ? 'FAIL: the check does not judge these the way it must' : 'PASS: a matching payload passes, a version, tag or product mismatch fails, and a hash-suffixed tag is accepted');
  return bad ? 1 : 0;
}

if (argv.includes('--self-test')) process.exit(selfTest());

let manifest = null;
try {
  manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
} catch (e) {
  console.error(`FAIL: could not read the manifest ${MANIFEST || '(no path given)'}: ${e.message}`);
  process.exit(3);
}
const r = judge({ tag: TAG, version: VERSION, manifest });
if (!r.ok) {
  for (const b of r.bad) console.error('FAIL: ' + b);
  console.error(`Nothing was built. A payload is a version's bytes, and this one is not ${VERSION}'s.`);
  process.exit(1);
}
console.log(`payload identity ok: ${TAG} carries version ${manifest.version} (web build ${manifest.web_build || 'unknown'})`);
process.exit(0);
