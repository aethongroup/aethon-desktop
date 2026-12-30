/* Cases for AethonVersionCheck.offer - the decision behind the room's update banner.
 *
 * WHY THIS EXISTS. The banner compared version numbers, so a deploy that changed the bytes under an unchanged
 * number was announced to nobody: the person pressed "check for updates" and was told they were current while
 * the service worker swapped the shell behind them. Measured 2026-12-30 on the room's two 1.5.339 deploys.
 * These cases pin both halves of the fix: the content id decides when both sides carry one, and the version
 * number is a declared fallback when they do not - plus the one thing a naive comparison gets wrong, which is
 * offering a page a downgrade.
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../../alhayat-room/app/version-check.js');
const offer = globalThis.AethonVersionCheck && globalThis.AethonVersionCheck.offer;
if (typeof offer !== 'function') { console.log('FAIL: AethonVersionCheck.offer is not exported'); process.exit(1); }

let fails = 0;
function check(want, by, label, doc, pageBuild, pageVersion) {
  const got = offer(doc, pageBuild, pageVersion);
  const ok = got.offer === want && (!by || got.by === by);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label} -> offer=${got.offer} by=${got.by}`);
  if (!ok) { console.log(`       wanted offer=${want}${by ? ' by=' + by : ''}; got ${JSON.stringify(got)}`); fails++; }
}

check(false, 'build', 'the served build is this page, same version', { build: 'vabc123', version: '1.5.339' }, 'vabc123', '1.5.339');
check(true,  'build', 'THE CASE THE BANNER USED TO MISS: same version, different build', { build: 'vdef456', version: '1.5.339' }, 'vabc123', '1.5.339');
check(true,  'build', 'a newer version and a different build', { build: 'vdef456', version: '1.5.340' }, 'vabc123', '1.5.339');
check(false, 'build', 'a different build with an OLDER version is not an update', { build: 'vdef456', version: '1.5.338' }, 'vabc123', '1.5.339');
check(false, 'build', 'the same build under a newer version carries nothing new', { build: 'vabc123', version: '1.5.340' }, 'vabc123', '1.5.339');
check(true,  'version', 'no build on the document: the version decides', { version: '1.5.340' }, 'vabc123', '1.5.339');
check(true,  'version', 'no build on this page: the version decides', { build: 'vdef456', version: '1.5.340' }, '', '1.5.339');
check(false, 'version', 'no build on either side, same version', { version: '1.5.339' }, '', '1.5.339');
check(false, 'version', 'no document at all', null, 'vabc123', '1.5.339');

if (fails === 0) { console.log('update-offer-cases: all cases ok'); process.exit(0); }
console.log(`update-offer-cases: ${fails} case(s) failed`);
process.exit(1);
