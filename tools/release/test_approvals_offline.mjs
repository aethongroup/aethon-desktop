// The Approvals tab, held to one rule: a screen that shows something the device already has must not go blank
// because something else failed. On the shipped build the tab awaited /api/approvals before rendering, so with
// the radio off it showed the server read's failure and a Retry while the phone's own pending approval was
// nowhere - the 09:19 offline run pressed Approvals and found exactly that.
//
// This reads the page's own source and asserts the order: the device half is rendered before the server is
// asked, and a failed server read appends to the screen instead of replacing it. It is a source-order test, not
// a browser one - weaker than driving the page, and enough to stop the tab regressing to what it was.
import { readFileSync } from 'node:fs';

// The SOURCE, not the generated page: index.html is rebuilt from ident-console/src/063-console_default.mjs on
// every build, so an edit made to index.html alone disappears at the next one - which is exactly the drift the
// 10:06 deploy caught. Testing the source is testing the thing that generates the page.
const page = readFileSync(new URL('../../ident-console/src/063-console_default.mjs', import.meta.url), 'utf8');
const start = page.indexOf('async Approvals(v){');
const end = page.indexOf('async Secrets(v){', start);
if (start < 0 || end < 0) { console.error('FAIL: the Approvals view was not found'); process.exit(1); }
const view = page.slice(start, end);

let bad = 0;
const want = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`); if (!ok) bad++; };

const devAt = view.indexOf('sxLocalApprovals');
const srvAt = view.indexOf("api('GET','/api/approvals')");
want('the device approvals are rendered at all', devAt >= 0);
want('the device half comes before the server is asked', devAt >= 0 && srvAt >= 0 && devAt < srvAt,
     devAt >= 0 && srvAt >= 0 ? `device at ${devAt}, server at ${srvAt}` : 'one of them is missing');
want('a failed server read appends instead of replacing the screen',
     /catch\s*\(e\)\s*\{[^}]*srv\.append\(/.test(view), 'looked for catch(e){ ... srv.append( ...');
want('the screen is not cleared by the server read',
     !/catch\s*\(e\)\s*\{\s*v\.replaceChildren\(/.test(view), 'looked for catch(e){ v.replaceChildren(');

console.log(`approvals offline: ${bad} failure(s)`);
process.exit(bad === 0 ? 0 : 1);
