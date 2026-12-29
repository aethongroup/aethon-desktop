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

/* A ROW THAT WAITS FOR A BUILD TELLS THE RUN WHEN THE BUILD ARRIVES. Cortex sat unpinned for four days after the
 * look he approved had shipped, because the only way it moved was somebody noticing. A row that names the change it
 * waits for (pin_when.since, and the commit it landed in) is judged here: when a release of that product is published
 * after the change, the run says so in its own line. The row stays could-not-check until a person pins it - this does
 * not pin anything - but the gap stops being silent, which is the part that needed a memory.
 *
 * Kept as a pure function of the rows so the planted cases can drive it without the network. */
function pinnableNow(pin, rows) {
  const w = pin.pin_when;
  if (!w || !w.since) return [];
  const since = Date.parse(w.since);
  if (!Number.isFinite(since)) return [`PINNABLE NOW could not be judged for ${pin.product}: pin_when.since ${JSON.stringify(w.since)} is not a date`];
  const after = (rows || []).filter((r) => r && r.tag && r.published && Number.isFinite(Date.parse(r.published)) && Date.parse(r.published) > since);
  if (after.length === 0) return [];
  after.sort((a, b) => Date.parse(a.published) - Date.parse(b.published));
  const first = after[0];
  return [`PINNABLE NOW: ${pin.product} - ${first.tag} was published ${first.published}, after ${w.since_commit || w.since} (${w.what || 'the change this row waits for'}), so the look now has a build to be pinned to`];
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

async function check(pinsPath, { offline, writeHashes, pinsOverride, buildRoot }) {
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
  /* ABSENT IS NOT COULD-NOT-CHECK. A row that says nobody chose a look is a decision waiting on him, and a check
   * that could not look is a defect in the instrument. Counted together, the first keeps the job red every hour
   * until a person acts, which is how a red stops being read - the same reason the defaults gate grew ABSENT.
   * It applies to one case only: no approval AND no build, declared by the row itself. A row with an approval and
   * no build is a real gap and stays could-not-check. */
  const absent = [];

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
    /* ABSENT COMES FIRST, because it is the opposite of a could-not-check and must not be printed beside one. */
    const provedEarly = pin.proved_by || {};
    const refsEarly = [].concat(provedEarly.approval_refs || [], provedEarly.round_ref || [], provedEarly.proof || []);
    if (noBuild && pin.unpinned_kind === 'nothing_to_approve' && refsEarly.length === 0) {
      absent.push(`${who}: nobody chose a look here`);
      lines.push(`ABSENT: ${who} - nobody chose a look here, so there is nothing to pin and nothing to hold a build to. ${pin.unpinned_reason || '(the row records no reason, which is itself a finding)'} Counted apart from the pins that agreed and from the checks that could not look: a decision waiting on him is neither.`);
      continue;
    }
    if (noBuild) {
      cannot(`${pinsPath}: ${who}: no pinned_build - ${current.length === 0 ? 'the pin has no current row' : 'the current row names no build'}, so nothing here can be compared with what is shipped`, `${who}: no pinned_build`);
      if (pin.pin_when && !offline) {
        const platforms = Array.isArray(pin.pin_when.platforms) && pin.pin_when.platforms.length ? pin.pin_when.platforms : ['windows', 'linux', 'mac'];
        const feeds = [];
        for (const os of platforms) {
          const url = `https://datum-dl.pages.dev/version/${pin.product}/${os}`;
          try {
            const res = await fetch(`${url}?cb=${Date.now()}`, { headers: { 'user-agent': 'aethon-look-pins/1' } });
            if (res.ok) feeds.push(await res.json());
          } catch { /* a feed that cannot be read is not a release that did not happen; the row stays could-not-check */ }
        }
        for (const l of pinnableNow(pin, feeds)) lines.push(l);
      }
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
      if (served.stamp) {
        /* A PAGE THAT CARRIES ITS OWN BUILD STAMP IS NOT HELD TO A HASH. Measured 2026-12-27: the room's page went 04549cbe
         * at 1.5.300 to 99ce4665 at 1.5.305 in twenty minutes, because the stamp is in the page - so a pinned hash is a pin on a
         * moving target that reds on every deploy and is stale by the time anyone reads the commit that re-pinned it. What such
         * a row wants to know is whether the page people are served is the build the same host says it serves, and that is the
         * page's own stamp against version.json. Equal is ok, unequal is a FAIL naming both, unreadable is could-not-measure. */
        await checkServedStamp(who, served, pinsPath, { cannot, fail, lines });
      } else if (served.bytes_url) {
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

  const defaults = Array.isArray(doc.defaults) ? doc.defaults : [];
  for (const row of defaults) await checkDefaultRow(row, pinsPath, { cannot, fail, lines });

  const exists = Array.isArray(doc.exists) ? doc.exists : [];
  for (const row of exists) await checkExistsRow(row, pinsPath, { cannot, fail, lines, buildRoot, offline });

  if (wrote) {
    writeFileSync(pinsPath, JSON.stringify(doc, null, 2) + '\n');
    lines.push(`wrote the hashes back into ${pinsPath}`);
  }
  const code = findings.length ? 1 : (unknown.length ? 3 : 0);
  if (absent.length) lines.push(`ABSENT: ${absent.length} row(s) where nobody chose a look - ${absent.join('; ')}. These are decisions waiting on him, not defects in a build, and they are counted apart from both the pins that agreed and the checks that could not look.`);
  if (code === 0) lines.push(`PASS: ${pins.length} pin(s) read, every one holding a shipped build and a tree that still carry the look${exists.length ? `, and ${exists.length} exists row(s) still in the build measured` : ''}`);
  if (code === 3) lines.push(`COULD-NOT-CHECK: ${unknown.length} thing(s) about the pins could not be measured, so this is not a pass${tags.length ? ' - ' + tags.join(', ') : ''}`);
  return { code, lines, findings, unknown, wrote };
}

/* ------------------------------------------------------------------------------------------ defaults rows */

/**
 * A DEFAULTS ROW PINS WHAT SOMETHING FALLS BACK TO. It is read from the source, never from a built page and
 * never from a comment, and the row names the file, the line it was measured at, and a pattern whose first
 * capture is the constant. Three outcomes, and the middle one is why this exists:
 *
 *   the captured value is the pinned token     one ok line
 *   it is something else                       FAIL, naming the file, the line and the value it found
 *   it could not be read at all                COULD-NOT-CHECK, never a pass
 *
 * "Could not be read" covers the four ways a default goes quiet: the file is not in this tree, the row has no
 * pattern yet, nothing in the file matches the shape the row pins, and the shape matches in more than one place.
 * That last one matters most: a default that lives in two places will disagree with itself one day, and pinning
 * one of the two would be a false pass.
 */
async function checkDefaultRow(row, pinsPath, { cannot, fail, lines }) {
  const who = `${row.product}/default`;
  if (!row.product) { cannot(`${pinsPath}: a defaults row names no product, so nothing here can be held to it`, 'a defaults row names no product'); return; }
  if (!row.value || typeof row.value.token !== 'string') { cannot(`${pinsPath}: ${who} names no token, so there is nothing to compare`, `${who}: no token`); return; }
  const tok = row.value.token;
  const src = row.source_of_truth || {};
  const pattern = row.gate && row.gate.pattern;
  const where = `${src.file || '(no file named)'}${src.line ? ':' + src.line : ''}`;
  if (!src.file) { cannot(`${pinsPath}: ${who} names no source file, so the default was not measured`, `${who}: no source file`); return; }
  if (!pattern) { cannot(`${pinsPath}: ${who} the row has no pattern for ${where}, so the constant was not read - a row that cannot be read is not a row that agrees`, `${who}: no pattern`); return; }
  /* A SUBJECT WHOSE SOURCE IS NOT IN THIS TREE IS READ FROM THE PAGE THE HOST SERVES, AND ONLY WHILE THAT PAGE IS THE
     TREE'S OWN BYTES. The row pins the hash of the page the library tree builds; a page hashing to anything else is
     COULD-NOT-CHECK naming both hashes, because a gate that reads a page nobody is looking at and calls it a verdict is
     the defect this file exists to catch. Measured 2026-12-27: maktab-library.pages.dev moved to 4,589,022 bytes hashing
     to 831d6a13..., which is the tree's page, and the constant became readable from the host that day. */
  let text;
  if (src.url) {
    const ask = src.url.includes('?') ? `${src.url}&cb=${Date.now()}` : `${src.url}?cb=${Date.now()}`;
    let body;
    try {
      const res = await fetch(ask, { headers: { 'user-agent': 'aethon-look-pins/1' } });
      if (!res.ok) { cannot(`${pinsPath}: ${who} ${src.url} answered HTTP ${res.status}, so the default at ${where} was not measured`, `${who}: page unreadable`); return; }
      body = Buffer.from(await res.arrayBuffer());
    } catch (e) {
      cannot(`${pinsPath}: ${who} ${src.url} could not be read (${e.message}), so the default at ${where} was not measured`, `${who}: page unreadable`);
      return;
    }
    const got = sha256(body);
    if (src.sha256 && got !== src.sha256) {
      cannot(`${pinsPath}: ${who} ${src.url} serves ${body.length} bytes hashing to ${got}, and the row pins ${src.sha256} - the page is not the page this row is about, so its default was not read`, `${who}: page is not the pinned bytes`);
      return;
    }
    text = body.toString('utf8');
  } else {
    if (!existsSync(src.file)) { cannot(`${pinsPath}: ${who} ${src.file} is not in this tree, so the default at ${where} was not measured`, `${who}: source not in this tree`); return; }
    text = readFileSync(src.file, 'utf8');
  }
  let hits;
  try { hits = [...text.matchAll(new RegExp(pattern, 'g'))]; }
  catch (e) { cannot(`${pinsPath}: ${who} the row's pattern does not compile (${e.message}), so ${where} was not read`, `${who}: pattern does not compile`); return; }
  if (hits.length === 0) {
    cannot(`${pinsPath}: ${who} nothing in ${src.file} matches the shape this row pins, so the constant at ${where} was not read - it was removed or rewritten`, `${who}: constant not found`);
    return;
  }
  if (hits.length > 1) {
    const at = hits.map((h) => text.slice(0, h.index).split('\n').length).join(', ');
    cannot(`${pinsPath}: ${who} the shape this row pins matches ${hits.length} times in ${src.file} (lines ${at}), so which of them is the default is not established`, `${who}: constant in ${hits.length} places`);
    return;
  }
  const line = text.slice(0, hits[0].index).split('\n').length;
  const found = hits[0][1];
  if (found !== tok) {
    fail(`${pinsPath}: ${who} ${src.file}:${line} carries ${JSON.stringify(found)}, and the pinned default is ${JSON.stringify(tok)}`);
    return;
  }
  // THE LINE NUMBER IS INFORMATION, NOT A PIN. It decays with any edit above the constant - it identifies nothing about
  // the value - and a check that follows it either commits on every unrelated edit or tells a person to re-pin a number
  // that means nothing. The pattern and the token identify the constant; the line is printed so a reader can go to it.
  // Measured 2026-12-29: the maktab-library row said src/app.js:560 and the constant was at :663, the same constant, and
  // the only thing wrong was the number in the record.
  lines.push(`ok ${who}: the fallback is ${JSON.stringify(tok)} at ${src.file}:${line}`);
  for (const must of (row.gate && row.gate.must_contain) || []) {
    if (!text.includes(must.text)) fail(`${pinsPath}: ${who} ${src.file} no longer carries ${JSON.stringify(must.text)}, and that line is what makes ${must.why}`);
    else lines.push(`ok ${who}: ${must.why}`);
  }
  for (const nd of (row.gate && row.gate.not_drift) || []) {
    if (!text.includes(nd.text)) fail(`${pinsPath}: ${who} ${src.file} no longer carries ${JSON.stringify(nd.text)}, and that line is what makes ${nd.why}`);
    else lines.push(`note ${who}: ${nd.why}, and that is not drift`);
  }
}

/* ---------------------------------------------------------------------------------------------- exists rows */

/**
 * AN EXISTS ROW PINS THAT A THING WHICH EXISTED AT A NAMED BUILD STILL EXISTS. It is the only kind here that can notice
 * something stopping being there: a look row measures how a thing appears and a defaults row measures what a thing falls
 * back to, and both are silent when the thing is not drawn at all. His rule of 26 Dec 23:58 is restore everything that
 * was in the program and got taken out, and a rule with no instrument is a rule nobody keeps.
 *
 * The row names a file, the served url of that file, and the marks that must all be present. Three outcomes:
 *
 *   every mark is there                        one ok line
 *   a mark is missing                          FAIL, naming the row, the missing marks and the last build that carried it
 *   a must_not mark is back                    FAIL, naming what went back to a form it was taken out of
 *   the file cannot be read at all             COULD-NOT-MEASURE, never a pass
 *
 * WHICH BYTES. Online it reads the served url, because the question is about the build in people's hands, not the tree.
 * --offline reads the tree, and --build-root reads that build instead of both - which is how a fixture proves the gate
 * fails by taking one of these out of a copy of the program.
 */
async function checkExistsRow(row, pinsPath, { cannot, fail, lines, buildRoot, offline }) {
  const who = `exists ${row.name || '(no name)'}`;
  if (!row.name) { cannot(`${pinsPath}: an exists row names no name, so nothing here can be held to it`, 'an exists row names no name'); return; }
  const ms = row.measure || {};
  const marks = Array.isArray(ms.all_of) ? ms.all_of.filter((x) => typeof x === 'string' && x) : [];
  if (!ms.file) { cannot(`${pinsPath}: ${who} names no file, so what it pins was not measured`, `${who}: no file`); return; }
  if (marks.length === 0) { cannot(`${pinsPath}: ${who} names no mark, so there is nothing to look for and this is not a pass`, `${who}: no mark`); return; }

  const good = row.last_known_good_build || {};
  const when = good.build
    ? `last known good ${good.build}${good.commit ? ` (${String(good.commit).slice(0, 9)})` : ''}`
    : 'no last known good build is recorded, so when it last worked is not established';
  const howItWent = row.disappeared && row.disappeared.measured && row.disappeared.measured !== 'none in this tree'
    ? ` Its disappearance, measured: ${row.disappeared.measured}.` : '';

  let text = null;
  let where = ms.file;
  if (buildRoot) {
    where = join(buildRoot, ms.file);
    if (!existsSync(where)) { cannot(`${pinsPath}: ${who} ${where} is not in the build being measured, so this row was not read`, `${who}: not in the build`); return; }
    text = readFileSync(where, 'utf8');
  } else if (ms.url && !offline) {
    /* THE SERVED FILE, because the question is about the build people have. A url that answers nothing is a check that
     * did not happen, so it is COULD-NOT-MEASURE with the reason rather than an ok. */
    const ask = ms.url.includes('?') ? `${ms.url}&cb=${Date.now()}` : `${ms.url}?cb=${Date.now()}`;
    try {
      const res = await fetch(ask, { headers: { 'user-agent': 'aethon-look-pins/1' } });
      if (!res.ok) { cannot(`${pinsPath}: ${who} ${ms.url} answered HTTP ${res.status}, so the build was not read`, `${who}: served file unreadable`); return; }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0) { cannot(`${pinsPath}: ${who} ${ms.url} answered with no bytes, so the build was not read`, `${who}: served file empty`); return; }
      where = ms.url;
      text = buf.toString('utf8');
    } catch (e) {
      cannot(`${pinsPath}: ${who} ${ms.url} could not be read (${e && e.message ? e.message : e}), so the build was not read`, `${who}: served file unreadable`);
      return;
    }
  } else {
    if (!existsSync(ms.file)) { cannot(`${pinsPath}: ${who} ${ms.file} is not in this tree and the row names no url, so the build was not read`, `${who}: file not in this tree`); return; }
    text = readFileSync(ms.file, 'utf8');
  }

  const missing = marks.filter((mk) => !text.includes(mk));
  if (missing.length) {
    fail(`${pinsPath}: ${who} IS GONE from the build at ${where} - ${missing.length} of ${marks.length} mark(s) missing: ${missing.map((x) => JSON.stringify(x)).join(', ')}. ${when}.${howItWent}`);
    return;
  }
  /* A FORM THE THING WAS TAKEN OUT OF MUST NOT COME BACK. The composer's icons were typed emoji entities until 1.5.267
   * and two of the four drew a hollow box; pinning the drawn paths alone would let the entities return beside them. */
  const back = Array.isArray(ms.must_not) ? ms.must_not.filter((x) => typeof x === 'string' && x && text.includes(x)) : [];
  if (back.length) {
    fail(`${pinsPath}: ${who} has gone back to a form it was taken out of - ${back.map((x) => JSON.stringify(x)).join(', ')} ${back.length === 1 ? 'is' : 'are'} in ${where} again. ${when}.${ms.must_not_why ? ` ${ms.must_not_why}` : ''}`);
    return;
  }
  lines.push(`ok ${who}: the build at ${where} still carries all ${marks.length} mark(s)${good.build ? `, the same thing ${good.build} carried` : ''}`);
}

/* -------------------------------------------------------------------------------------------- served stamps */

/**
 * THE PAGE'S OWN BUILD STAMP, HELD TO THE VERSION THE SAME HOST SERVES.
 *
 * A hash is the right instrument for bytes that should not move (a stylesheet the look lives in). It is the wrong one for a
 * page that carries its build stamp, because those bytes move on every deploy: re-pinning turns into a treadmill and the commit
 * body that records the old and new hash is wrong by the time it is read. The question that row is actually asking is whether
 * the page people are being served is the build the host says it serves, and that is answerable without a hash at all.
 */
async function checkServedStamp(who, served, pinsPath, { cannot, fail, lines }) {
  const st = served.stamp || {};
  const where = st.where || served.bytes_url;
  if (!where) { cannot(`${pinsPath}: ${who} names no page to read a build stamp from`, `${who}: no stamp page`); return; }
  if (!st.pattern) { cannot(`${pinsPath}: ${who} names no pattern for the page's build stamp, so the stamp was not read`, `${who}: no stamp pattern`); return; }
  let re;
  try { re = new RegExp(st.pattern); }
  catch (e) { cannot(`${pinsPath}: ${who} the stamp pattern does not compile (${e.message}), so the page was not read`, `${who}: stamp pattern does not compile`); return; }
  const field = st.version_field || 'webVersion';

  const pageStamp = async () => {
    let body;
    try {
      const res = await fetch(`${where}${where.includes('?') ? '&' : '?'}cb=${Date.now()}`, { headers: { 'user-agent': 'aethon-look-pins/1' } });
      if (!res.ok) return { kind: 'cannot', why: `the page at ${where} answered HTTP ${res.status}, so its build stamp was not read`, tag: `${who}: stamp page unreadable` };
      body = await res.text();
    } catch (e) {
      return { kind: 'cannot', why: `the page at ${where} could not be read (${e && e.message ? e.message : e}), so its build stamp was not read`, tag: `${who}: stamp page unreadable` };
    }
    const m = re.exec(body);
    if (!m) return { kind: 'cannot', why: `the page at ${where} carries no build stamp matching ${JSON.stringify(st.pattern)}, so which build it is was not established`, tag: `${who}: no build stamp on the page` };
    return { kind: 'stamp', stamp: m[1] };
  };
  const servedVersionField = async () => {
    const v = await servedVersion(served.version_url);
    if (!v.ok) return { kind: 'cannot', why: `the version document could not be read from ${served.version_url} - ${v.why}, so the stamp was not compared with it`, tag: `${who}: version document unreadable` };
    const want = v.doc[field] ?? v.doc.version ?? null;
    if (want === null) return { kind: 'cannot', why: `${served.version_url} names no ${field} and no version, so the stamp was not compared with anything`, tag: `${who}: version document names no version` };
    return { kind: 'want', want };
  };
  const once = async () => {
    const a = await pageStamp();
    if (a.kind === 'cannot') return a;
    const b = await servedVersionField();
    if (b.kind === 'cannot') return { ...b, why: `${b.why.replace(/^the version document/, 'the version document')} (the page said ${a.stamp})` };
    if (String(b.want) !== String(a.stamp)) return { kind: 'mismatch', stamp: a.stamp, want: b.want };
    return { kind: 'ok', stamp: a.stamp, want: b.want };
  };

  const first = await once();
  if (first.kind === 'cannot') { cannot(`${pinsPath}: ${who} ${first.why}`, first.tag); return; }
  if (first.kind === 'ok') { lines.push(`ok ${who}: the page's own build stamp ${first.stamp} is the build ${served.version_url} says it serves (${field})`); return; }

  /* A DEPLOY BETWEEN THE TWO READS IS NOT AN INCONSISTENCY. Measured 2026-12-27 18:43: the room moved 1.5.305 to 1.5.306 inside a
   * minute, and the two reads here are a page and a document fetched a moment apart, so a release landing between them would red a
   * host that is perfectly consistent. One second read settles it: a deploy in flight agrees the second time, a real disagreement
   * gives the same answer twice and is a finding. A red here has to mean the host disagrees with itself, or it stops being read. */
  const second = await once();
  if (second.kind === 'ok') {
    lines.push(`ok ${who}: the page's own build stamp ${second.stamp} is the build ${served.version_url} says it serves (${field}) - read a second time because the first read caught a deploy in flight (${first.stamp} against ${first.want})`);
    return;
  }
  if (second.kind === 'cannot') { cannot(`${pinsPath}: ${who} ${second.why}`, second.tag); return; }
  fail(`${pinsPath}: ${who} the page at ${where} says it is build ${second.stamp} and ${served.version_url} says the host serves ${second.want} at ${field} - the page and the document it is served with disagree, and both reads gave the same answer`);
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

  /* ABSENT, PLANTED BOTH WAYS. A row that declares nobody chose a look is ABSENT and does not red the job; a row
     that has an approval and no build is a real gap and stays COULD-NOT-CHECK. If the second ever reads as ABSENT,
     the first has become a way to silence a pin. */
  {
    const choseNothing = JSON.parse(JSON.stringify(noBuild));
    choseNothing.pins[0].unpinned_kind = 'nothing_to_approve';
    choseNothing.pins[0].proved_by = { approval_refs: [], proof: [] };
    choseNothing.pins[0].unpinned_reason = 'nobody picked a look here, and the row says so rather than being absent';
    const ra = await run(choseNothing);
    ra.code === 0 && ra.lines.some((l) => /^ABSENT: .*nobody chose a look here/.test(l))
      ? ok('a row that says nobody chose a look is ABSENT and does not red the job')
      : no(`an unpinnable-by-choice row gave ${ra.code}: ${ra.lines.join(' | ')}`);

    const choseSomething = JSON.parse(JSON.stringify(noBuild));
    choseSomething.pins[0].unpinned_kind = 'nothing_to_approve';
    const rb = await run(choseSomething);
    rb.code === 3 && rb.lines.some((l) => l.includes('no pinned_build'))
      ? ok('the same declaration with an approval and no build stays could-not-check')
      : no(`an approved row with no build gave ${rb.code}: ${rb.lines.join(' | ')}`);
  }


  /* THE ROW THAT WAITS FOR A BUILD, PLANTED. Three directions, driven through the same function the live row uses:
     a release after the change is named with its tag and time, a release before it says nothing, and a pin_when.since
     that is not a date says so rather than waiting quietly forever. */
  {
    const waiting = { product: 'fixture', look: 'x', pin_when: { since: '2026-12-23T18:35:08+02:00', since_commit: '178349a55b', what: 'the aurora look' } };
    const after = pinnableNow(waiting, [{ tag: 'fixture-v9.9.9', published: '2026-12-23T17:47:18Z' }]);
    after.length === 1 && /PINNABLE NOW: fixture - fixture-v9\.9\.9 was published/.test(after[0]) && /after 178349a55b/.test(after[0])
      ? ok('a release after the change makes the row print PINNABLE NOW with the tag and the time')
      : no(`a release after the change did not print PINNABLE NOW: ${JSON.stringify(after)}`);
    const before = pinnableNow(waiting, [{ tag: 'fixture-v9.9.8', published: '2026-12-23T16:00:00Z' }]);
    before.length === 0 ? ok('a release before the change says nothing') : no(`a release before the change printed ${JSON.stringify(before)}`);
    const bad = pinnableNow({ product: 'fixture', pin_when: { since: 'soon' } }, []);
    bad.length === 1 && /is not a date/.test(bad[0]) ? ok('a since that is not a date is named rather than waited on') : no(`a bad since printed ${JSON.stringify(bad)}`);
    const none = pinnableNow({ product: 'fixture' }, []);
    none.length === 0 ? ok('a row with no pin_when prints nothing at all') : no(`a row with no pin_when printed ${JSON.stringify(none)}`);
  }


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

  // ---- DEFAULTS ROWS. A default is a fallback, not a lock, and these are the cases that decide whether a row
  // holds it or merely describes it. The fifth is the one that would have made a correct build go red.
  writeCss(css);
  const roomFile = join(dir, 'app', 'library.js');
  const roomSrc = (tok, opts = {}) => {
    const l = [
      '  const LSKEY = "ah.booklook";',
      '  function setting() {',
      '    try { const v = JSON.parse(localStorage.getItem(LSKEY) || \'"auto"\'); return v == null ? "auto" : v; } catch (e) { return "auto"; }',
      '  }',
      '  function materialFor(b) {',
      '    if (b && b.id != null) { const p = pickOf(b.id); if (p) return p; }',
      '    const s = setting();',
      '    if (s === "room") return "room";',
      '    if (s === "auto") { const m = b && b.material; return m == null || m === "" ? "' + tok + '" : String(m); }',
      '    return String(s);',
      '  }'
    ];
    if (opts.noPattern) l.splice(8, 1);
    if (opts.noPick) l[5] = '    /* the pick is gone */';
    if (opts.noRoom) l[7] = '    /* the room branch is gone */';
    if (opts.duplicate) l.push('    if (s === "auto") { return m === "" ? "6" : String(m); }');
    // AN EDIT ABOVE THE CONSTANT, which is the whole reason a line number in a row cannot be evidence.
    if (opts.pad) return ('// a header the product grew\n'.repeat(opts.pad)) + l.join('\n') + '\n';
    return l.join('\n') + '\n';
  };
  const defaultsDoc = () => ({
    schema: 1,
    products: ['p'],
    pins: base().pins,
    defaults: [{
      kind: 'default',
      product: 'alhayat-room',
      value: { token: '6' },
      source_of_truth: { file: roomFile, line: 9 },
      gate: {
        pattern: 'm === "" \\? "([^"]*)"',
        must_contain: [{ text: 'if (p) return p;', why: "the reader's own pick for a book is checked before any setting" }],
        not_drift: [{ text: 'if (s === "room") return "room";', why: "the 'room' setting is the absence of a material, not a wrong one" }]
      }
    }]
  });

  writeFileSync(roomFile, roomSrc('6'));
  r = await run(defaultsDoc());
  case_('the pinned default passes and names the file and line it read', r.code === 0 && r.lines.some((l) => /the fallback is "6" at .*library\.js:9/.test(l)));

  writeFileSync(roomFile, roomSrc('7'));
  r = await run(defaultsDoc());
  case_('another value goes red, naming the file, the line and the value it found',
    r.code === 1 && r.findings.some((f) => /library\.js:9 carries "7", and the pinned default is "6"/.test(f)));
  writeFileSync(roomFile, roomSrc('6'));

  writeFileSync(roomFile, roomSrc('6', { noPattern: true }));
  r = await run(defaultsDoc());
  case_('a removed constant is could-not-check, never a pass', r.code === 3 && r.lines.some((l) => /nothing in .*matches the shape this row pins/.test(l)));

  writeFileSync(roomFile, roomSrc('6', { duplicate: true }));
  r = await run(defaultsDoc());
  case_('a duplicated constant is could-not-check and names both lines',
    r.code === 3 && r.lines.some((l) => /matches 2 times in .*\(lines 9, 12\)/.test(l)));
  // A LINE NUMBER IN THE ROW IS INFORMATION, AND THE ROW'S NUMBER IS WRONG ON PURPOSE HERE: an edit above the constant
  // moved it from 9 to 19, which is not a finding about the constant. Green, naming 19, and never telling anyone to
  // re-pin a number.
  writeFileSync(roomFile, roomSrc('6', { pad: 10 }));
  r = await run(defaultsDoc());
  case_('a constant moved down ten lines is green and names the line it found, not the number the row carries',
    r.code === 0 && r.lines.some((l) => /the fallback is "6" at .*library\.js:19/.test(l)) && !r.lines.some((l) => /re-pin it deliberately/.test(l)));

  writeFileSync(roomFile, roomSrc('6'));

  r = await run(defaultsDoc());
  case_('a book carrying his own choice passes: the pick is checked before the setting', r.code === 0 && r.lines.some((l) => /own pick for a book is checked before any setting/.test(l)));
  writeFileSync(roomFile, roomSrc('6', { noPick: true }));
  r = await run(defaultsDoc());
  case_('and the same row goes red when the pick stops being checked first',
    r.code === 1 && r.findings.some((f) => /no longer carries/.test(f)));
  writeFileSync(roomFile, roomSrc('6'));

  /* THE URL BRANCH, PLANTED. A row whose subject is not in this tree is read from the page the host serves, and only
     while that page is the bytes the row pins. Three directions, over a real HTTP server on loopback so the case
     exercises the same fetch the live row uses: the pinned page passes, a page that hashes to something else is
     could-not-check naming both hashes, and a page carrying the constant twice is could-not-check because a default
     in two places will disagree with itself. */
  {
    const { createServer } = await import('node:http');
    const pattern = "localStorage\\.getItem\\(LOOK_KEY\\) \\|\\| '([^']*)'";
    let pageBody = '<html>\n' + 'x'.repeat(40) + "\nvar LOOK_KEY = 'lib-look';\ntry { var v = localStorage.getItem(LOOK_KEY) || '6'; return v; } catch (e) {}\n</html>\n";
    const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(pageBody); });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${server.address().port}/`;
    const urlDoc = (sha, token) => ({
      schema: 1,
      products: ['p'],
      pins: base().pins,
      defaults: [{
        kind: 'default',
        product: 'fixture-url',
        value: { token: token || '6' },
        source_of_truth: { file: 'src/app.js', url, sha256: sha },
        gate: { pattern }
      }]
    });

    r = await run(urlDoc(sha256(Buffer.from(pageBody))));
    case_('a served page that is the pinned bytes is read and agrees',
      r.code === 0 && r.lines.some((l) => /fixture-url\/default: the fallback is "6"/.test(l)));

    r = await run(urlDoc('0'.repeat(64)));
    case_('a served page that is not the pinned bytes is could-not-check and names the hashes',
      r.code === 3 && r.lines.some((l) => /not the page this row is about/.test(l)));

    pageBody = pageBody.replace('</html>', "\ntry { var w = localStorage.getItem(LOOK_KEY) || '6'; } catch (e) {}\n</html>");
    r = await run(urlDoc(sha256(Buffer.from(pageBody))));
    case_('the constant twice on the served page is could-not-check',
      r.code === 3 && r.lines.some((l) => /matches 2 times/.test(l)));

    server.close();
  }

  r = await run(defaultsDoc());
  case_("the room's 'room' setting is not drift: it is noted, not failed", r.code === 0 && r.lines.some((l) => /the 'room' setting is the absence of a material/.test(l)));
  writeFileSync(roomFile, roomSrc('6', { noRoom: true }));
  r = await run(defaultsDoc());
  case_('and the same row goes red when the room branch disappears', r.code === 1 && r.findings.some((f) => /no longer carries/.test(f)));
  writeFileSync(roomFile, roomSrc('6'));

  const noPatternRow = defaultsDoc();
  delete noPatternRow.defaults[0].gate.pattern;
  r = await run(noPatternRow);
  case_('a row with no pattern yet is could-not-check, not a silent agreement', r.code === 3 && r.lines.some((l) => /has no pattern for/.test(l)));

  const absentFile = defaultsDoc();
  absentFile.defaults[0].source_of_truth.file = join(dir, 'app', 'not-here.js');
  r = await run(absentFile);
  case_('a source file that is not in this tree is could-not-check, named', r.code === 3 && r.lines.some((l) => /not-here\.js is not in this tree/.test(l)));

  /* EXISTS ROWS, PLANTED BOTH WAYS. The kind exists to notice a thing stopping being there, so the case that matters
     is the one where it is taken out: a rule with no failing case has never been seen working. */
  {
    const existsFile = join(dir, 'app', 'exists.js');
    writeFileSync(existsFile, 'function avatarHTML(n){return n;}\nvar x = 1;\n');
    const existsDoc = (marks) => ({
      schema: 1,
      products: ['p'],
      pins: base().pins,
      exists: [{ kind: 'exists', name: 'avatar', product: 'p', measure: { file: existsFile, all_of: marks }, last_known_good_build: { build: '1.5.264', commit: 'ceea3654ae9378d98bc56d543ccbf5c930bf8296' } }]
    });

    r = await run(existsDoc(['avatarHTML(']));
    case_('an exists row whose mark is in the build passes, and says what the build carries',
      r.code === 0 && r.lines.some((l) => /^ok exists avatar: the build at .*still carries all 1 mark/.test(l)));

    r = await run(existsDoc(['avatarHTML(', 'signOut(']));
    case_('an exists row fails when one of its marks is gone, naming the row, the mark and the last build that carried it',
      r.code === 1 && r.lines.some((l) => /FAIL: .*exists avatar IS GONE .*"signOut\(".*last known good 1\.5\.264/.test(l)));

    const goneFile = existsDoc(['avatarHTML(']);
    goneFile.exists[0].measure.file = join(dir, 'app', 'not-here.js');
    r = await run(goneFile);
    case_('an exists row whose file is not in the build is could-not-measure, never a pass',
      r.code === 3 && r.lines.some((l) => /COULD-NOT-CHECK: .*exists avatar .*is not in this tree/.test(l)));

    r = await run(existsDoc([]));
    case_('an exists row with no mark is could-not-measure, never a pass',
      r.code === 3 && r.lines.some((l) => /exists avatar names no mark/.test(l)));

    const typedAgain = existsDoc(['avatarHTML(']);
    typedAgain.exists[0].measure.must_not = ['var x = 1;'];
    r = await run(typedAgain);
    case_('an exists row fails when a form it was taken out of comes back',
      r.code === 1 && r.lines.some((l) => /has gone back to a form it was taken out of .*"var x = 1;" is in/.test(l)));
  }

  /* THE SERVED STAMP, PLANTED THREE WAYS. A page that carries its own build stamp cannot be held to a hash - its bytes move on
     every deploy - so the row holds the page's stamp to the version the same host serves. Equal passes, unequal fails naming both,
     and a page with no stamp is could-not-measure. Over a real server on loopback, so the cases exercise the same fetch the live row
     uses. */
  {
    const { createServer } = await import('node:http');
    let page = '<html><head><meta name="build" content="app-web-1.5.305"></head></html>';
    let vdoc = { version: '1.5.305', webVersion: '1.5.305' };
    const server = createServer((req, res) => {
      if (req.url.startsWith('/version.json')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(vdoc)); return; }
      res.writeHead(200, { 'content-type': 'text/html' }); res.end(page);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const sbase = `http://127.0.0.1:${server.address().port}`;
    const stampDoc = () => {
      const d = base();
      d.pins[0].rows[0].build = '1.5.305';
      d.pins[0].served = {
        version_url: `${sbase}/version.json`,
        stamp: { where: `${sbase}/`, pattern: '<meta name="build" content="app-web-([0-9][0-9.]*)">', version_field: 'webVersion' }
      };
      return d;
    };

    writeCss(css);
    r = await run(stampDoc(), { offline: false });
    case_('a page whose own build stamp is the build the host serves passes, and says both',
      r.code === 0 && r.lines.some((l) => /ok p\/lift: the page's own build stamp 1\.5\.305 is the build .*says it serves \(webVersion\)/.test(l)));

    vdoc = { version: '1.5.306', webVersion: '1.5.306' };
    r = await run(stampDoc(), { offline: false });
    case_('a page that disagrees with the version document fails, naming both',
      r.code === 1 && r.lines.some((l) => /says it is build 1\.5\.305 and .*says the host serves 1\.5\.306/.test(l)));
    vdoc = { version: '1.5.305', webVersion: '1.5.305' };

    page = '<html><head><title>no stamp here</title></head></html>';
    r = await run(stampDoc(), { offline: false });
    case_('a page that carries no build stamp is could-not-measure, never a pass',
      r.code === 3 && r.lines.some((l) => /carries no build stamp matching/.test(l)));
    page = '<html><head><meta name="build" content="app-web-1.5.305"></head></html>';

    server.close();
  }

  /* A DEPLOY IN FLIGHT, PLANTED. The page is still the old build on the first read and the new one on the second, while the
     version document already names the new one - which is exactly what a release landing between the two reads looks like. That
     must be ok with the note and not a finding: a red has to mean the host disagrees with itself. */
  {
    const { createServer } = await import('node:http');
    let reads = 0;
    const server = createServer((req, res) => {
      if (req.url.startsWith('/version.json')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ version: '1.5.306', webVersion: '1.5.306' })); return; }
      reads += 1;
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end(`<meta name="build" content="app-web-${reads === 1 ? '1.5.305' : '1.5.306'}">`);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const live = `http://127.0.0.1:${server.address().port}`;
    const d = base();
    d.pins[0].rows[0].build = '1.5.305';
    d.pins[0].served = { version_url: `${live}/version.json`, stamp: { where: `${live}/`, pattern: '<meta name="build" content="app-web-([0-9][0-9.]*)">', version_field: 'webVersion' } };
    writeCss(css);
    r = await run(d, { offline: false });
    case_('a deploy landing between the two reads is ok on a second read, and says so',
      r.code === 0 && r.lines.some((l) => /read a second time because the first read caught a deploy in flight \(1\.5\.305 against 1\.5\.306\)/.test(l)));
    server.close();
  }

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
const rootIdx = argv.indexOf('--build-root');
const buildRoot = rootIdx >= 0 ? argv[rootIdx + 1] : null;

if (argv.includes('--self-test')) process.exit(await selfTest());
const result = await check(pinsPath, { offline, writeHashes, buildRoot });
for (const l of result.lines) console.log(l);
process.exit(result.code);
