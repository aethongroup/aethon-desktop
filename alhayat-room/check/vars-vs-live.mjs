/* THE FILE IS NOT THE TRUTH ABOUT A WORKER'S VARS. THE LIVE SCRIPT IS.
 *
 * This lane deploys with `wrangler deploy --keep-vars`, which is deliberate: the live script carries
 * BRIDGE_URL and BRIDGE_KEY, and a deploy from this tree would otherwise drop them. The same flag keeps
 * ANY plain-text var the config stopped declaring - so removing AH_MAKTAB from wrangler.jsonc on
 * 2026-12-22 did nothing, the office stayed open, and /maktab answered 200 after a green deploy that
 * said "Uploaded alhayat-room". A feature turned off by deleting its var stays on.
 *
 * This compares the two lists by NAME and by VALUE and says what differs, in both directions:
 *   live-only  - on the Worker, not in the file (fine only for the two the flag exists to protect)
 *   file-only  - declared, not applied
 *   value      - declared with one value and live with another
 *
 *   0  the two lists agree, or differ only in the vars --keep-vars exists to protect
 *   1  a difference nobody accounted for - printed with its name and both values
 *   3  COULD-NOT-RUN: no token, no account id, or the Worker's settings could not be read
 */
import fs from 'node:fs';

export const PROTECTED = ['BRIDGE_URL', 'BRIDGE_KEY'];   // kept on purpose by --keep-vars

export function stripJsonc(text) {
  // wrangler.jsonc allows // comments; JSON.parse does not. Remove line comments that are not inside strings.
  let out = '', inStr = false, esc = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (inStr) {
      out += c;
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; out += c; continue; }
    if (c === '/' && n === '/') { while (i < text.length && text[i] !== '\n') i++; out += '\n'; continue; }
    if (c === '/' && n === '*') { i += 2; while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++; i++; out += ' '; continue; }
    out += c;
  }
  return out;
}

export function declaredVars(configText) {
  const j = JSON.parse(stripJsonc(configText));
  const v = j.vars || {};
  return Object.fromEntries(Object.entries(v).map(([k, val]) => [k, String(val)]));
}

export function liveVars(bindings) {
  const v = {};
  for (const b of bindings || []) {
    if (b.type === 'plain_text') v[b.name] = String(b.text ?? '');
  }
  return v;
}

export function compare(declared, live) {
  const drift = [];
  for (const [k, val] of Object.entries(live)) {
    if (!(k in declared)) {
      if (!PROTECTED.includes(k)) drift.push({ name: k, kind: 'live-only', live: val, declared: null });
    }
  }
  for (const [k, val] of Object.entries(declared)) {
    if (!(k in live)) drift.push({ name: k, kind: 'file-only', declared: val, live: null });
    else if (live[k] !== val) drift.push({ name: k, kind: 'value', declared: val, live: live[k] });
  }
  const kept = Object.keys(live).filter((k) => !(k in declared) && PROTECTED.includes(k));
  return { drift, kept };
}

const isMain = process.argv[1] && process.argv[1].endsWith('vars-vs-live.mjs');
if (isMain && process.argv.includes('--self-test')) {
  let fails = 0;
  const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) { console.error('self-test FAILED: ' + msg); fails++; } };

  eq(declaredVars('{ // c\n "vars": { "A": "1" } }'), { A: '1' }, 'a // commented config did not parse');
  eq(declaredVars('{ /* c */ "vars": { "A": "1" } }'), { A: '1' }, 'a /* */ commented config did not parse');
  eq(declaredVars('{"vars":{"A":"// not a comment"}}'), { A: '// not a comment' }, 'a // inside a string was eaten');

  let r = compare({ A: '1' }, { A: '1', BRIDGE_KEY: 'k' });
  eq(r.drift, [], 'the protected vars were reported as drift');
  eq(r.kept, ['BRIDGE_KEY'], 'a protected var was not named as kept');

  r = compare({ AH_MAKTAB: '0' }, { AH_MAKTAB: '1' });
  eq(r.drift.length, 1, 'a live value that beats the file was not reported');
  eq(r.drift[0], { name: 'AH_MAKTAB', kind: 'value', declared: '0', live: '1' }, 'the value drift is not named with both values');

  r = compare({}, { SOME_OLD_FLAG: '1' });
  eq(r.drift[0]?.kind, 'live-only', 'a live-only var nobody accounted for was not reported');

  r = compare({ DECLARED_ONLY: 'x' }, {});
  eq(r.drift[0]?.kind, 'file-only', 'a declared var missing from the live script was not reported');

  if (fails) { console.error(`vars-vs-live: self-test FAILED (${fails})`); process.exit(1); }
  console.log('vars-vs-live: self-test passed (value drift, live-only, file-only, protected vars, jsonc comments)');
  process.exit(0);
}

if (isMain) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const configPath = arg('config', 'deploy/wrangler.jsonc');
  const account = process.env.CLOUDFLARE_ACCOUNT_ID || arg('account', '');
  const script = arg('script', 'alhayat-room');
  const token = process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN || '';
  if (!token || !account) { console.log('COULD-NOT-RUN: no Cloudflare token or account id, so the live vars were not read'); process.exit(3); }
  if (!fs.existsSync(configPath)) { console.log(`COULD-NOT-RUN: no config at ${configPath}, so there is nothing to compare the live vars with`); process.exit(3); }
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/${script}/settings`, {
    headers: { authorization: `Bearer ${token}` },
  }).catch((e) => ({ ok: false, status: 0, statusText: String(e && e.message) }));
  if (!res.ok) { console.log(`COULD-NOT-RUN: the Worker's settings answered ${res.status} ${res.statusText}, so its vars were not read`); process.exit(3); }
  const body = await res.json().catch(() => null);
  if (!body || !body.success) { console.log('COULD-NOT-RUN: the settings answer carried no bindings'); process.exit(3); }
  const declared = declaredVars(fs.readFileSync(configPath, 'utf8'));
  const live = liveVars(body.result.bindings);
  const { drift, kept } = compare(declared, live);
  if (kept.length) console.log(`kept by --keep-vars, not drift: ${kept.join(', ')}`);
  if (!drift.length) { console.log(`ok  the live vars are the declared vars (${Object.keys(declared).length} declared)`); process.exit(0); }
  for (const d of drift) {
    if (d.kind === 'live-only') console.error(`DRIFT live-only: ${d.name}="${d.live}" is on the Worker and not in ${configPath}`);
    if (d.kind === 'file-only') console.error(`DRIFT file-only: ${d.name}="${d.declared}" is declared in ${configPath} and not on the Worker`);
    if (d.kind === 'value') console.error(`DRIFT value: ${d.name} is "${d.declared}" in ${configPath} and "${d.live}" on the Worker - the live one wins`);
  }
  process.exit(1);
}
