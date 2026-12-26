#!/usr/bin/env node
/* Every look he chose, held to the build that carries it.
 *
 * The evidence that a look he picked is in the shipped app lived in two messages and a scratch file, and a
 * workspace reset takes both. tools/release/look-pins.json is where it lives instead; this is the gate that
 * reads it and refuses to let a shipped build quietly fall behind a pin, or a pin quietly change without the
 * message id where he approved the change.
 *
 * What it will not do, on purpose:
 *   - It never edits a look. It reports the file, the block and the property that differ, and both values, so
 *     the reader sees the change rather than a hash.
 *   - It never passes on a missing pin, a row with no hash, or a file it could not read. Those are exit 3
 *     (could-not-check) with the reason printed, because "we did not look" is not "it is fine" - the defect
 *     this repo keeps meeting.
 *   - It never normalises the bytes it hashes. The served hash is the sha256 of exactly what the server sent.
 *
 * usage:
 *   node tools/ci/look-pins.mjs                      check every pin (network for the served hash)
 *   node tools/ci/look-pins.mjs --offline            check the tree rules and the file only
 *   node tools/ci/look-pins.mjs --write-hashes       write back every hash it can compute, then check
 *   node tools/ci/look-pins.mjs --pins PATH          a different pins file
 *   node tools/ci/look-pins.mjs --self-test          its own planted cases, no network
 *
 * exit: 0 pass, 1 a finding, 3 could-not-check (never a pass).
 */
import { readFileSync, writeFileSync, existsSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';

const DEFAULT_PINS = 'tools/release/look-pins.json';
const MESSAGE_ID = /^(ingressevent|chatevent|agentmsg|msg)-[0-9A-Za-z]{20,}$/;
const SEMVER = /^\d+(\.\d+){1,3}$/;

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

function versionParts(v) {
  if (typeof v !== 'string' || !SEMVER.test(v)) return null;
  return v.split('.').map((n) => Number(n));
}
function versionCompare(a, b) {
  const x = versionParts(a), y = versionParts(b);
  if (!x || !y) return null;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const p = x[i] ?? 0, q = y[i] ?? 0;
    if (p !== q) return p < q ? -1 : 1;
  }
  return 0;
}

/* The block a rule names, taken as the lines from the one whose selector contains the marker and opens a rule
 * to the first closing brace. This is a substring match on purpose: the CSS in this tree wraps selectors across
 * lines, and a rule that demanded one exact spelling would fail on a reformat that changed no declaration. */
function findBlock(text, marker) {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes(marker) || !lines[i].includes('{')) continue;
    let end = i;
    while (end < lines.length && !lines[end].includes('}')) end++;
    if (end >= lines.length) continue;
    return { start: i, end, lines: lines.slice(i, end + 1) };
  }
  return null;
}

function declarationValue(block, property) {
  for (const line of block.lines) {
    const m = /^\s*([a-z-]+)\s*:\s*(.*)$/.exec(line);
    if (m && m[1] === property) return m[2].trim();
  }
  return null;
}

/* Every value this file declares for one property, under any selector at all. A pin that names a list of
 * class names is a pin that breaks whenever somebody restructures a stylesheet - on 26 Dec 2026 the Lift's
 * block was rewritten with specificity-based rules, the fill and the depth were still there, and the gate
 * went red saying the look was gone. The look is the declaration; the selectors are how it is delivered. */
function declarationsAnywhere(text, property) {
  const out = [];
  // Not anchored to the start of a line: a sheet may carry a declaration on the same line as its selector.
  const re = new RegExp('(?:^|[;{\\s])' + property.replace(/[-]/g, '\\-') + '\\s*:\\s*([^;}]+;?)', 'gm');
  let m;
  while ((m = re.exec(text)) !== null) out.push(m[1].trim());
  return out;
}

async function servedHash(url) {
  try {
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok) return { ok: false, why: `the server answered ${res.status}` };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0) return { ok: false, why: 'the server answered 200 with no bytes' };
    return { ok: true, sha256: sha256(buf), bytes: buf.length };
  } catch (e) {
    return { ok: false, why: `the request failed (${e && e.message ? e.message : e})` };
  }
}

async function servedVersion(url) {
  try {
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok) return { ok: false, why: `the server answered ${res.status}` };
    const doc = await res.json();
    return { ok: true, doc };
  } catch (e) {
    return { ok: false, why: `the document could not be read (${e && e.message ? e.message : e})` };
  }
}

/* ------------------------------------------------------------------------------------------------ the check */

async function check(pinsPath, { offline, writeHashes, pinsOverride }) {
  const findings = [];
  const unknown = [];
  const lines = [];
  const fail = (s) => { findings.push(s); lines.push(`FAIL: ${s}`); };
  /* Every could-not-check carries a short tag as well as its sentence. The sentence is for the log; the tag is
   * for the one line an annotation picks up, which is why the summary below names the products and the fields
   * rather than only counting them. Measured 2026-12-26: the runner's annotation carried the count and nothing
   * else, so a reader saw "3 things" and had to open the log to learn which. */
  const tags = [];
  const cannot = (s, tag) => { unknown.push(s); if (tag) tags.push(tag); lines.push(`COULD-NOT-CHECK: ${s}`); };

  if (!existsSync(pinsPath)) {
    cannot(`the pins file ${pinsPath} does not exist, so no look is pinned and nothing about a shipped look was measured`);
    return { code: 3, lines, findings, unknown, wrote: false };
  }
  let doc;
  try { doc = JSON.parse(readFileSync(pinsPath, 'utf8')); }
  catch (e) { cannot(`the pins file ${pinsPath} could not be parsed (${e.message}), so no look was measured`); return { code: 3, lines, findings, unknown, wrote: false }; }

  const pins = Array.isArray(doc.pins) ? doc.pins : null;
  if (!pins || pins.length === 0) {
    cannot(`the pins file ${pinsPath} names no pin at all, so there is nothing to hold a build to`);
    return { code: 3, lines, findings, unknown, wrote: false };
  }

  /* A FILE THAT DECLARES ONLY WHAT IS ALREADY PINNED CANNOT TELL "not yet pinned" FROM "nothing to check" -
   * the same shape as a could-not-check that reads as green. So the file declares the products whose looks must
   * be pinned, and a declared product with no pin row is printed by name. */
  const declared = Array.isArray(doc.products) ? doc.products.filter((x) => typeof x === 'string' && x) : null;
  if (!declared || declared.length === 0) {
    cannot(`${pinsPath} declares no products, so a product with no pin cannot be told from a product nobody asked about`);
  } else {
    for (const name of declared) {
      if (!pins.some((p) => p.product === name)) cannot(`${pinsPath}: ${name}: no pin row at all - the file declares this product's look must be pinned and there is nothing here holding it`, `${name}: no pin row`);
    }
    for (const pin of pins) {
      if (pin.product && !declared.includes(pin.product)) lines.push(`note: ${pin.product}/${pin.look} is pinned but not declared in products, so its absence would not be noticed`);
    }
  }

  let wrote = false;
  for (const pin of pins) {
    const who = `${pin.product || '(no product)'}/${pin.look || '(no look)'}`;
    if (!pin.product || !pin.look) { cannot(`${pinsPath}: a pin has no product or no look, so it names nothing to hold`); continue; }
    const rows = Array.isArray(pin.rows) ? pin.rows : [];
    const current = rows.filter((r) => r.state === 'current');
    /* NO PINNED BUILD IS NAMED, AND IT IS SAID BY NAME. A product whose look is chosen but whose build is not yet
     * recorded is not a pass and not a failure of the app: nothing here can be compared with what is shipped. */
    const noBuild = current.length === 0 || !current[0].build;
    if (noBuild) {
      cannot(`${pinsPath}: ${who}: no pinned_build - ${current.length === 0 ? 'the pin has no current row' : 'the current row names no build'}, so nothing here can be compared with what is shipped`, `${who}: no pinned_build`);
    } else if (pin.claim_form !== 'first_carried_at' && pin.claim_form !== 'first_pinned_at') {
      fail(`${pinsPath}: ${who} declares claim_form ${JSON.stringify(pin.claim_form)}, which is neither first_carried_at nor first_pinned_at - a pin has to say which of the two forms it uses`);
      continue;
    }
    if (!noBuild && current.length !== 1) {
      fail(`${pinsPath}: ${who} has ${current.length} current row(s); exactly one claim is current and every other row is a superseded change`);
      continue;
    }
    /* NO APPROVED LOOK: the product's look is chosen but the record names no message or commit that proves it.
     * Named separately from no pinned_build, because the two are different problems with different next steps. */
    const proved = pin.proved_by || {};
    const refs = [].concat(proved.approval_refs || [], proved.round_ref || [], proved.proof || []);
    if (refs.length === 0) cannot(`${pinsPath}: ${who}: no approved look - no approval id, round reference or proof names the look, so there is nothing to hold a build to${pin.unpinned_reason ? ` (${pin.unpinned_reason})` : ''}`, `${who}: no approved look`);
    if (noBuild) continue;
    for (const r of rows.filter((x) => x.state !== 'current')) {
      if (!r.superseded_by || !MESSAGE_ID.test(String(r.superseded_by))) {
        fail(`${pinsPath}: ${who} carries a superseded row (build ${r.build || 'unnamed'}) with superseded_by ${JSON.stringify(r.superseded_by ?? null)} - a deliberate change passes only with the message id where he approved it`);
      }
    }
    const row = current[0];
    if (!versionParts(row.build)) fail(`${pinsPath}: ${who} current row build ${JSON.stringify(row.build)} is not a version`);
    if (!row.commit || !/^[0-9a-f]{7,40}$/.test(String(row.commit))) fail(`${pinsPath}: ${who} current row names no commit`);
    if (!row.date) fail(`${pinsPath}: ${who} current row names no date`);

    // The served document, and whether the build it serves is older than the pin.
    const served = pin.served || {};
    if (!offline) {
      if (!served.version_url) cannot(`${pinsPath}: ${who} names no version_url, so which build is shipped cannot be read`);
      else {
        const v = await servedVersion(served.version_url);
        if (!v.ok) cannot(`${pinsPath}: ${who} shipped build could not be read from ${served.version_url} - ${v.why}`);
        else {
          const shippedBuild = v.doc.webVersion || v.doc.version || v.doc.versionName || null;
          const cmp = versionCompare(String(shippedBuild), String(row.build));
          if (cmp === null) cannot(`${pinsPath}: ${who} the shipped document names ${JSON.stringify(shippedBuild)}, which is not a version, so it was not compared with the pin`);
          else if (cmp < 0) fail(`${pinsPath}: ${who} the shipped build is ${shippedBuild} and the pin is ${row.build} - the app in people's hands is older than the look he approved, at ${served.version_url}`);
          else lines.push(`ok ${who}: shipped ${shippedBuild} is at or past the pin ${row.build}`);
        }
      }
      if (served.bytes_url) {
        const h = await servedHash(served.bytes_url);
        if (!h.ok) cannot(`${pinsPath}: ${who} the served bytes could not be hashed from ${served.bytes_url} - ${h.why}`);
        else if (!served.sha256) cannot(`${pinsPath}: ${who} has no served sha256 yet; the bytes at ${served.bytes_url} hash to ${h.sha256} (${h.bytes} bytes) and the gate can write that back with --write-hashes`);
        else if (served.sha256 !== h.sha256) fail(`${pinsPath}: ${who} the bytes served at ${served.bytes_url} are not the bytes this pin was written for - pinned ${served.sha256}, served ${h.sha256}. The served page changed under a pinned look; the rule-level lines below say which declaration moved, if any did`);
        else lines.push(`ok ${who}: the served bytes hash to the pinned ${h.sha256}`);
      } else cannot(`${pinsPath}: ${who} names no bytes_url, so the served bytes were not hashed`);
    }

    // The rules, read from the tree.
    const rules = Array.isArray(pin.rules) ? pin.rules : [];
    if (rules.length === 0) cannot(`${pinsPath}: ${who} pins no rule, so there is nothing that says what the look is made of`);
    for (const rule of rules) {
      const where = `${rule.file || '(no file)'} :: ${rule.block || '(no block)'}`;
      if (!rule.file) { fail(`${pinsPath}: ${who} a rule names no file`); continue; }
      if (rule.kind === 'declaration_anywhere') {
        /* NO BLOCK. The declaration has to be in the file somewhere, under whatever selector now carries it,
         * and the hash is the same hash: the value is the look, not the block that delivers it. */
        if (!rule.property) { fail(`${pinsPath}: ${who} ${where} - a declaration_anywhere rule names no property`); continue; }
        if (!existsSync(rule.file)) { cannot(`${pinsPath}: ${who} ${where} - the file is not in this tree, so the rule was not read`); continue; }
        const text2 = readFileSync(rule.file, 'utf8');
        const vals = declarationsAnywhere(text2, rule.property);
        if (vals.length === 0) { fail(`${pinsPath}: ${who} ${where} - nothing in ${rule.file} declares ${rule.property} at all, so the look it carries is not in this tree`); continue; }
        if (!rule.sha256) {
          cannot(`${pinsPath}: ${who} ${where} ${rule.property} has no hash yet; it reads "${vals[0]}" (sha256 ${sha256(vals[0])}) and the gate can write that back with --write-hashes`);
          if (writeHashes) { rule.sha256 = sha256(vals[0]); rule.value = vals[0]; wrote = true; }
          continue;
        }
        if (!vals.some((v) => sha256(v) === rule.sha256)) {
          fail(`${pinsPath}: ${who} ${where} - no ${rule.property} in ${rule.file} is the pinned one: pinned "${rule.value ?? '(no value recorded)'}" (${rule.sha256}), and the file declares ${vals.map((v) => JSON.stringify(v)).slice(0, 3).join(', ')}${vals.length > 3 ? ` and ${vals.length - 3} more` : ''} (${vals.length} declaration(s) of ${rule.property})`);
          continue;
        }
        lines.push(`ok ${who}: ${where} ${rule.property} is the pinned declaration, under whatever selector carries it`);
        continue;
      }
      if (rule.kind === 'absent_anywhere') {
        /* A LOOK THAT WAS REMOVED MUST NOT COME BACK ANYWHERE. The Lift's mint fill (#8FE9CE to #2FBFA6) was a
         * fixed colour sitting where the app's own accent belonged, and it was pinned as if it were the look for
         * eleven days. This says the opposite of a pin: these bytes appear nowhere in the sheet, under any
         * selector, so the deviation cannot return without a red. */
        if (!existsSync(rule.file)) { cannot(`${pinsPath}: ${who} ${where} - the file is not in this tree, so the rule was not read`); continue; }
        const text3 = readFileSync(rule.file, 'utf8');
        const back = (rule.must_not_contain || []).filter((x) => text3.includes(x));
        if (back.length) fail(`${pinsPath}: ${who} ${where} - ${back.join(', ')} ${back.length === 1 ? 'is' : 'are'} back in ${rule.file}${rule.why ? ` (${rule.why})` : ''}`);
        else lines.push(`ok ${who}: ${where} ${(rule.must_not_contain || []).join(', ')} appears nowhere in ${rule.file}`);
        continue;
      }
      if (!rule.block) { fail(`${pinsPath}: ${who} a rule names no block`); continue; }
      if (!existsSync(rule.file)) { cannot(`${pinsPath}: ${who} ${where} - the file is not in this tree, so the rule was not read`); continue; }
      const text = readFileSync(rule.file, 'utf8');
      const block = findBlock(text, rule.block);
      if (!block) { fail(`${pinsPath}: ${who} ${where} - the block is gone from ${rule.file}, so the look it carries is not in this tree`); continue; }

      if (rule.kind === 'not_in_block') {
        const bad = (rule.must_not_contain || []).filter((s) => block.lines.some((l) => l.includes(s)));
        if (bad.length) fail(`${pinsPath}: ${who} ${where} - ${bad.join(', ')} ${bad.length === 1 ? 'is' : 'are'} back inside the block${rule.why ? ` (${rule.why})` : ''}`);
        else lines.push(`ok ${who}: ${where} does not contain ${(rule.must_not_contain || []).join(', ')}`);
        continue;
      }
      if (rule.kind !== 'declaration') { fail(`${pinsPath}: ${who} ${where} - rule kind ${JSON.stringify(rule.kind)} is not one this gate reads`); continue; }
      const value = declarationValue(block, rule.property);
      if (value === null) { fail(`${pinsPath}: ${who} ${where} - the block no longer declares ${rule.property}, so the look it carries is gone`); continue; }
      const h = sha256(value);
      if (!rule.sha256) {
        cannot(`${pinsPath}: ${who} ${where} ${rule.property} has no hash yet; in the tree it reads "${value}" (sha256 ${h}) and the gate can write that back with --write-hashes`);
        if (writeHashes) { rule.sha256 = h; rule.value = value; wrote = true; }
        continue;
      }
      if (h !== rule.sha256) {
        fail(`${pinsPath}: ${who} ${where} - the first rule that differs is ${rule.property}: pinned "${rule.value ?? '(no value recorded)'}" (${rule.sha256}), now "${value}" (${h}) in ${rule.file}`);
        continue;
      }
      lines.push(`ok ${who}: ${where} ${rule.property} is the pinned declaration`);
    }

    if (writeHashes && served.bytes_url && !served.sha256 && !offline) {
      const h = await servedHash(served.bytes_url);
      if (h.ok) { served.sha256 = h.sha256; wrote = true; }
    }
  }

  if (wrote) {
    writeFileSync(pinsPath, JSON.stringify(doc, null, 2) + '\n');
    lines.push(`wrote the hashes back into ${pinsPath}`);
  }
  const code = findings.length ? 1 : (unknown.length ? 3 : 0);
  if (code === 0) lines.push(`PASS: ${pins.length} pin(s) read, every one holding a shipped build and a tree that still carry the look`);
  if (code === 3) lines.push(`COULD-NOT-CHECK: ${unknown.length} thing(s) about the pins could not be measured, so this is not a pass${tags.length ? ' - ' + tags.join(', ') : ''}`);
  return { code, lines, findings, unknown, wrote };
}

/* ---------------------------------------------------------------------------------------------- self-test */

async function selfTest() {
  let pass = 0, bad = 0;
  const ok = (s) => { pass++; console.log(`PASS self-test: ${s}`); };
  const no = (s) => { bad++; console.log(`SELF-TEST FAIL: ${s}`); };
  const dir = mkdtempSync(join(tmpdir(), 'look-pins-'));
  const css = [
    '.btn,.btn-sm,.go{',
    '  background:linear-gradient(180deg,#8FE9CE,#2FBFA6) !important;',
    '  box-shadow:inset 0 1px 0 rgba(255,255,255,.38), 0 10px 22px rgba(0,0,0,.42);',
    '}',
    '.btn:active:not(:disabled){',
    '  transform:translateY(3px);',
    '  box-shadow:none !important;',
    '}',
    ''
  ].join('\n');
  const writeCss = (t) => { mkdirSync(join(dir, 'app'), { recursive: true }); writeFileSync(join(dir, 'app', 'styles.css'), t); };
  writeCss(css);
  const base = () => ({
    schema: 1,
    products: ['p'],
    pins: [{
      product: 'p', look: 'lift', claim_form: 'first_carried_at',
      rows: [{ state: 'current', build: '1.5.243', commit: '9cbd1433', date: '2026-12-26' }],
      proved_by: { approval_refs: [{ id: 'ingressevent-01MAPR347RJ18RC06CQ2FEC8E2' }] },
      rules: [
        { kind: 'declaration', file: join(dir, 'app', 'styles.css'), block: '.btn,.btn-sm,.go', property: 'background', value: 'linear-gradient(180deg,#8FE9CE,#2FBFA6) !important;', sha256: sha256('linear-gradient(180deg,#8FE9CE,#2FBFA6) !important;') },
        { kind: 'not_in_block', file: join(dir, 'app', 'styles.css'), block: '.btn,.btn-sm,.go', must_not_contain: ['.sw2'] }
      ]
    }]
  });
  const run = async (doc, opts = {}) => {
    const p = join(dir, 'pins.json');
    if (doc === null) { try { rmSync(p); } catch {} } else writeFileSync(p, JSON.stringify(doc, null, 2));
    return check(p, { offline: true, writeHashes: false, ...opts });
  };

  const case_ = (name, cond) => { if (cond) ok(name); else no(name); };

  // THE LOOK WITHOUT ITS SELECTORS. A pin that names a block goes red when the block is rewritten even
  // though the fill and the depth are still shipped - measured 26 Dec 2026 on the Lift. These two cases are
  // the pair that makes the anywhere-form worth having: rewritten selectors stay quiet, a missing fill fails.
  const anywhere = () => ({
    schema: 1,
    products: ['p'],
    pins: [{
      product: 'p', look: 'lift', claim_form: 'first_carried_at',
      rows: [{ state: 'current', build: '1.5.243', commit: '9cbd1433', date: '2026-12-26' }],
      proved_by: { approval_refs: [{ id: 'ingressevent-01MAPR347RJ18RC6CQ2FEC8E2' }] },
      rules: [
        { kind: 'declaration_anywhere', file: join(dir, 'app', 'styles.css'), property: 'background', value: 'linear-gradient(180deg,#8FE9CE,#2FBFA6) !important;', sha256: sha256('linear-gradient(180deg,#8FE9CE,#2FBFA6) !important;') }
      ]
    }]
  });
  writeCss('.ah-primary{background:linear-gradient(180deg,#8FE9CE,#2FBFA6) !important;}\n.some-new-block{color:#fff}\n');
  const rw = await run(anywhere());
  case_('rewritten selectors with the fill intact stay quiet', rw.lines.some((l) => /under whatever selector carries it/.test(l)) && !rw.findings.some((f) => /no background in/.test(f)));
  writeCss('.ah-primary{background:#eee}\n');
  const rf = await run(anywhere());
  case_('the same pin fails when the fill is gone, naming what the file declares instead',
    rf.findings.some((f) => /no background in .* is the pinned one/.test(f)));
  writeCss(css);


  let r = await run(null);
  r.code === 3 && r.lines.some((l) => l.includes('does not exist')) ? ok('a missing pins file is could-not-check, never a pass') : no(`missing file gave ${r.code}: ${r.lines.join(' | ')}`);

  r = await run({ schema: 1, pins: [] });
  r.code === 3 ? ok('a file with no pin is could-not-check') : no(`no pins gave ${r.code}`);

  r = await run(base());
  r.code === 0 ? ok('a pin whose tree still carries the look passes') : no(`clean pin gave ${r.code}: ${r.lines.join(' | ')}`);

  writeCss(css.replace('#8FE9CE', '#8FE9CF'));
  r = await run(base());
  r.code === 1 && r.lines.some((l) => l.includes('the first rule that differs is background')) && r.lines.some((l) => l.includes('#8FE9CF'))
    ? ok('a changed declaration fails, names the property and prints both values')
    : no(`changed declaration gave ${r.code}: ${r.lines.join(' | ')}`);
  writeCss(css);

  writeCss(css.replace('  transform:translateY(3px);\n', ''));
  const d3 = base();
  d3.pins[0].rules.push({ kind: 'declaration', file: join(dir, 'app', 'styles.css'), block: '.btn:active:not(:disabled)', property: 'transform', value: 'translateY(3px);', sha256: sha256('translateY(3px);') });
  r = await run(d3);
  r.code === 1 && r.lines.some((l) => l.includes('no longer declares transform')) ? ok('a rule that is gone fails by name') : no(`missing declaration gave ${r.code}: ${r.lines.join(' | ')}`);
  writeCss(css);

  const noHash = base();
  noHash.pins[0].rules[0].sha256 = null;
  r = await run(noHash);
  r.code === 3 && r.lines.some((l) => l.includes('has no hash yet')) ? ok('a row with no hash is could-not-check, never a pass') : no(`no hash gave ${r.code}: ${r.lines.join(' | ')}`);

  const swatch = base();
  writeCss(css.replace('.btn,.btn-sm,.go{', '.btn,.btn-sm,.go,.sw2{'));
  r = await run(swatch);
  r.code === 1 && r.lines.some((l) => l.includes('.sw2 is back inside the block')) ? ok('a swatch back inside the Lift block fails') : no(`swatch given ${r.code}: ${r.lines.join(' | ')}`);
  writeCss(css);

  const supersededNoId = base();
  supersededNoId.pins[0].rows.unshift({ state: 'superseded', build: '1.5.237', commit: 'abc1234', date: '2026-12-25', superseded_by: null });
  r = await run(supersededNoId);
  r.code === 1 && r.lines.some((l) => l.includes('superseded_by null')) ? ok('a deliberate change with no approval id fails') : no(`superseded without id gave ${r.code}: ${r.lines.join(' | ')}`);

  const supersededOk = base();
  supersededOk.pins[0].rows.unshift({ state: 'superseded', build: '1.5.237', commit: 'abc1234', date: '2026-12-25', superseded_by: 'ingressevent-01MAPR4XABBXN2VJM7VEMF8A6W' });
  r = await run(supersededOk);
  r.code === 0 ? ok('a deliberate change with the message id where he approved it passes') : no(`superseded with id gave ${r.code}: ${r.lines.join(' | ')}`);

  const twoCurrent = base();
  twoCurrent.pins[0].rows.push({ state: 'current', build: '1.5.244', commit: 'def5678', date: '2026-12-26' });
  r = await run(twoCurrent);
  r.code === 1 ? ok('two current rows fail: one claim is current') : no(`two current rows gave ${r.code}`);

  const noProof = base();
  noProof.pins[0].proved_by = {};
  r = await run(noProof);
  r.code === 3 && r.lines.some((l) => l.includes('no approved look')) ? ok('a pin with no proof is could-not-check, and says no approved look') : no(`no proof gave ${r.code}: ${r.lines.join(' | ')}`);

  const noProducts = base();
  delete noProducts.products;
  r = await run(noProducts);
  r.code === 3 && r.lines.some((l) => l.includes('declares no products')) ? ok('a file that declares no products cannot tell an unpinned product from one nobody asked about') : no(`no products gave ${r.code}: ${r.lines.join(' | ')}`);

  const missingPin = base();
  missingPin.products = ['p', 'q'];
  r = await run(missingPin);
  r.code === 3 && r.lines.some((l) => l.includes('q: no pin row at all')) ? ok('a declared product with no pin is could-not-check, named') : no(`missing pin gave ${r.code}: ${r.lines.join(' | ')}`);

  const noBuild = base();
  noBuild.pins[0].rows = [];
  r = await run(noBuild);
  r.code === 3 && r.lines.some((l) => l.includes('no pinned_build')) ? ok('a pin with no build is could-not-check, and says no pinned_build') : no(`no build gave ${r.code}: ${r.lines.join(' | ')}`);

  const noBuildNoLook = base();
  noBuildNoLook.pins[0].rows = [];
  noBuildNoLook.pins[0].proved_by = {};
  r = await run(noBuildNoLook);
  r.code === 3 && r.lines.some((l) => l.includes('no pinned_build')) && r.lines.some((l) => l.includes('no approved look'))
    ? ok('the two missing things are named separately, not merged into one line')
    : no(`both missing gave ${r.code}: ${r.lines.join(' | ')}`);

  const writeBack = base();
  writeBack.pins[0].rules[0].sha256 = null;
  const p = join(dir, 'pins.json');
  writeFileSync(p, JSON.stringify(writeBack, null, 2));
  await check(p, { offline: true, writeHashes: true });
  const after = JSON.parse(readFileSync(p, 'utf8'));
  after.pins[0].rules[0].sha256 === sha256('linear-gradient(180deg,#8FE9CE,#2FBFA6) !important;')
    ? ok('--write-hashes writes the computed hash back into the file')
    : no('--write-hashes did not write the hash back');

  rmSync(dir, { recursive: true, force: true });
  if (bad === 0) { console.log(`selftest passed: ${pass} cases, none of them needing the network`); return 0; }
  console.log(`SELF-TEST FAIL: ${bad} case(s)`);
  return 1;
}

/* --------------------------------------------------------------------------------------------------- main */

const argv = process.argv.slice(2);
const offline = argv.includes('--offline');
const writeHashes = argv.includes('--write-hashes');
const pinsIdx = argv.indexOf('--pins');
const pinsPath = pinsIdx >= 0 ? argv[pinsIdx + 1] : DEFAULT_PINS;

if (argv.includes('--self-test')) process.exit(await selfTest());
const result = await check(pinsPath, { offline, writeHashes });
for (const l of result.lines) console.log(l);
process.exit(result.code);
