/* Every availability declaration must still describe something true.
 *
 * tools/release/availability-reasons.json is a hand-written table: for each product and platform it says
 * why there is no build. derive-downloads.mjs reads it into AVAILABILITY and a declaration wins over the
 * feed, so a declaration that has outlived its truth does not merely go stale - it overrules a build that
 * exists and the page prints a sentence saying nothing has been published. That happened to alhayat-room
 * on 2026-12-15: seven declarations measured on 2026-12-11 said "No build of Al-Hayat Room has been
 * published yet" while the router named 1.5.22 for windows, linux and linux-deb. The file's own note on
 * IDENT web records the same defect being fixed by hand once already.
 *
 * Nothing compared the declarations to anything. This does, on two questions:
 *
 *   1. Is the declaration still true? Ask the router for that exact route. A route the declaration says
 *      has no build must not answer one. (The static document cannot be the judge here: it is generated
 *      from these declarations, so it agrees with them by construction - the router is the independent
 *      side, and it is the same side a client's update check asks.)
 *   2. Can the cell say what it means? The file's own header defines status not_published as "no build
 *      exists yet (a gap)" and not_available as "not part of this product by decision or release policy".
 *      A cell carrying status not_available with code not_published is a gap published as a decision, and
 *      that is why its sentence reads as a statement about the product rather than about a missing build.
 *      It fails here whatever the router answers.
 *
 * --control proves the comparison can fail: it takes a route the feed calls a build, declares it as
 * unpublished in memory (nothing is written to disk), and requires the check to catch the contradiction.
 * A declaration check that has only ever agreed with the table would be the fourth version of this defect.
 *
 * Usage: node tools/release/check-availability-declarations.mjs [--worker URL]
 *        node tools/release/check-availability-declarations.mjs --control
 *
 * Exit 0 every declaration holds and every cell means what it says, 1 a declaration is false or a cell
 * contradicts itself, 3 COULD-NOT-RUN: a route could not be read inside the budget, and a route that
 * could not be read is not a declaration that holds.
 */
import process from 'node:process';
import { readFileSync } from 'node:fs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const WORKER = arg('worker', 'https://aethon-dl.aethongroup.workers.dev').replace(/\/+$/, '');
const PAGES = arg('pages', 'https://datum-dl.pages.dev').replace(/\/+$/, '');
const CONTROL = process.argv.includes('--control');
/* The one word a withheld prerelease shows. A client prints cell.reason as-is, so this is the part of the
   sentence that has to be true and first. */
const LABEL_PRERELEASE = 'prerelease - not offered';

const ATTEMPTS = 4;
const TIMEOUT_MS = 20000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, { want404 = false } = {}) {
  const started = Date.now();
  let last = '';
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': 'check-availability-declarations', 'cache-control': 'no-cache' },
        signal: ctl.signal,
      });
      const text = await res.text();
      let body = null;
      try { body = JSON.parse(text); } catch { body = null; }
      if (res.ok && body) return { ok: true, status: res.status, body, url };
      if (res.status === 404 && want404 && body) return { ok: true, status: 404, body, url };
      last = `HTTP ${res.status}${body ? '' : ' with a body that is not JSON'}`;
      if (res.status < 500 && res.status !== 429 && res.status !== 404) break;
    } catch (e) {
      last = String((e && e.name === 'AbortError') ? `no answer in ${TIMEOUT_MS / 1000}s` : (e && e.message) || e);
    } finally {
      clearTimeout(timer);
    }
    if (attempt < ATTEMPTS) await sleep(Math.min(8000, 2000 * Math.pow(2, attempt - 1)));
  }
  return { ok: false, url, why: last, waited: Math.round((Date.now() - started) / 1000) };
}

const table = (doc) => {
  const cells = [];
  for (const [product, v] of Object.entries(doc.products || {})) {
    for (const [os, cell] of Object.entries(v.unavailable || {})) cells.push({ product, os, cell });
  }
  return cells;
};

/* The two judgements, in one place, so the control runs the code the real pass runs. */
function judge(cell) {
  const out = [];
  if (cell.status === 'not_available' && cell.code === 'not_published') {
    out.push(`status not_available with code not_published, so a gap is published as a decision - the file's own header says not_published is "no build exists yet (a gap)" and not_available is "not part of this product by decision or release policy"`);
  }
  /* 3. Can a client show the reason in one word? A prerelease_only cell exists because a real build is being
     withheld by release policy, and every surface prints cell.reason as its whole sentence: the router's 404
     body, the feed's unavailable block, the page's absent note, the unlisted list. Asked for on 2026-12-30,
     when ORION Simulator had no row anywhere a person could read and the row was to read "prerelease - not
     offered". The same measurement found the sentence itself false: it said "its only release so far
     (orion-sim-v0.3.4)" while four releases existed (v0.1.0, v0.2.0, v0.2.1, v0.3.4, all marked prerelease on
     the repository). So the label rule is not decoration - it is the part of the sentence that was missing
     while the rest of it was wrong. */
  if (cell.code === 'prerelease_only' && !String(cell.reason || '').startsWith(LABEL_PRERELEASE)) {
    out.push(`code prerelease_only and the reason does not open with "${LABEL_PRERELEASE}", so the state a client has to show a person is buried inside a sentence instead of leading it`);
  }
  return out;
}

/* 4. HOW OLD IS THE CLAIM. A declaration that says "no build is published for this platform" is a statement
   about the world, and the world moves: the alhayat-room defect at the top of this file was seven declarations
   measured on 2026-12-11 and still winning over builds published on 2026-12-15. Nothing measured their age.
   The rule, from main on 2026-12-31: a missing_build older than fourteen days is a PRINTED FINDING rather
   than a silent declaration, and the age is counted from the date the CLAIM was measured (the cell's own
   declared field), never from the date the sentence was typed - a sentence copied yesterday from an 11
   December measurement is twenty days old, and keying on authorship would let a copy reset the clock.
   An entry with no declared date is UNKNOWN: printed in its own list, never counted as fresh, and it FAILS,
   because a rule that cannot be computed from the file is not a rule - it is a convention that two people
   reconstruct differently and a third reconstructs wrong. */
const AGE_LIMIT_DAYS = 14;
function ageFindings(cells, today = new Date()) {
  const findings = [], unknown = [];
  const day = 24 * 60 * 60 * 1000;
  const midnight = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  for (const { product, os, cell } of cells) {
    if (cell.kind !== 'missing_build') continue;
    const declared = String(cell.declared || '');
    const at = /^\d{4}-\d{2}-\d{2}$/.test(declared) ? Date.parse(`${declared}T00:00:00Z`) : NaN;
    if (!Number.isFinite(at)) {
      unknown.push(`${product}/${os}: missing_build with no usable declared date (${declared || 'absent'}), so how old its claim is cannot be computed and it is not counted as fresh`);
      continue;
    }
    const days = Math.round((midnight - at) / day);
    if (days > AGE_LIMIT_DAYS) findings.push(`${product}/${os}: missing_build declared ${declared}, ${days} days old - past the ${AGE_LIMIT_DAYS}-day limit, so it prints as a finding rather than standing silently`);
  }
  return { findings, unknown, limit: AGE_LIMIT_DAYS };
}

async function check(cells, { worker }) {
  const failures = [], unread = [];
  let asked = 0;
  for (const { product, os, cell } of cells) {
    const path = `/version/${product}/${os}`;
    const why = judge(cell);
    asked += 1;
    const answer = await get(`${worker}${path}`, { want404: true });
    if (!answer.ok) {
      unread.push(`${path}: the router could not be read at ${answer.url} (${answer.why}) after ${answer.waited}s, so the declaration "${cell.reason}" is neither confirmed nor refuted`);
      if (why.length) failures.push(`${path}: ${why.join('; ')} (and the router could not be read, so it is not known whether the declaration is also false)`);
      continue;
    }
    if (answer.status === 200 && answer.body && answer.body.version) {
      failures.push(`${path}: the declaration says "${cell.reason}" (${cell.status}/${cell.code}/${cell.kind}) and the router names a build - ${answer.body.version} ${answer.body.file || ''}`.trim());
    } else if (why.length) {
      failures.push(`${path}: ${why.join('; ')}`);
    }
  }
  return { failures, unread, asked };
}

async function real() {
  const doc = JSON.parse(readFileSync(new URL('./availability-reasons.json', import.meta.url), 'utf8'));
  const cells = table(doc);
  if (!cells.length) {
    console.log('COULD-NOT-RUN: tools/release/availability-reasons.json declares no cell, so there is nothing to check. An empty table is not a table that holds.');
    return 3;
  }
  console.log(`declarations measured ${doc.measured || '(no date)'} from ${doc.source || '(no source)'}, ${cells.length} cell(s) over ${Object.keys(doc.products || {}).length} product(s)`);
  const r = await check(cells, { worker: WORKER });
  for (const line of r.unread) console.log(`COULD-NOT-RUN: ${line}`);
  for (const line of r.failures) console.log(`FAIL: ${line}`);
  console.log(`checked ${r.asked} declared cell(s) against ${WORKER}: ${r.failures.length} false or self-contradictory, ${r.unread.length} unread.`);

  /* THE AGE QUESTION, printed whether or not anything is old. A run that prints nothing about age reads as a
     run where nothing is old, and that is the silence this list exists to break. */
  const a = ageFindings(cells);
  for (const line of a.unknown) console.log(`UNKNOWN: ${line}`);
  for (const line of a.findings) console.log(`AGED: ${line}`);
  const aged = a.findings.length, unknown = a.unknown.length;
  console.log(`${aged} missing_build declaration(s) past the ${a.limit}-day limit, ${unknown} with no usable date, out of ${cells.filter((c) => c.cell.kind === 'missing_build').length} missing_build cell(s).`);

  if (r.failures.length) return 1;
  if (unknown) {
    console.log('FAIL: a missing_build cell carries no usable declared date, so the fourteen-day rule cannot be computed for it. Date the entry rather than letting it stand undated.');
    return 1;
  }
  if (r.unread.length) {
    console.log('COULD-NOT-RUN: some declarations were not checked, so this run is not a verdict about them.');
    return 3;
  }
  console.log('every declaration still describes a route the router refuses, every cell says what it means, and every missing_build cell carries a date the age rule can read');
  return 0;
}

/* The control. A route the feed calls a build is declared here as unpublished - in memory only - and the
   check has to catch the contradiction. If it does not, the check is agreeing with the table it reads
   rather than testing it. */
async function control() {
  /* THE LABEL RULE, PROVED BEFORE ANY NETWORK IS TOUCHED. A rule that has only ever seen a compliant table
     cannot be shown to refuse anything, so the unlabelled cell is judged here and has to come back with the
     finding, and the labelled one has to come back clean. */
  const unlabelled = judge({ status: 'not_available', code: 'prerelease_only', kind: 'release_policy', reason: 'every release so far is a prerelease' });
  const labelled = judge({ status: 'not_available', code: 'prerelease_only', kind: 'release_policy', reason: `${LABEL_PRERELEASE}: every release so far is a prerelease` });
  if (!unlabelled.length) {
    console.log(`FAIL: a prerelease_only cell whose reason does not open with "${LABEL_PRERELEASE}" was not caught, so the label rule cannot fail and cannot hold anything either.`);
    return 1;
  }
  if (labelled.length) {
    console.log(`FAIL: a correctly labelled prerelease_only cell was failed (${labelled.join('; ')}), so the rule refuses the shape it asks for.`);
    return 1;
  }
  console.log(`control: the label rule caught the unlabelled cell and passed the labelled one ("${unlabelled[0].slice(0, 90)}...")`);

  const feed = await get(`${PAGES}/versions.json`);
  if (!feed.ok) {
    console.log(`COULD-NOT-RUN: the feed at ${feed.url} could not be read (${feed.why}) after ${feed.waited}s, so the control could not find a route that carries a build.`);
    return 3;
  }
  const built = [];
  for (const [product, body] of Object.entries(feed.body.products || {})) {
    for (const os of Object.keys(body.platforms || {})) built.push({ product, os });
  }
  if (!built.length) {
    console.log(`COULD-NOT-RUN: ${feed.url} names no build on any platform, so the control has nothing to declare falsely.`);
    return 3;
  }
  const target = built[0];
  const planted = [{
    ...target,
    cell: {
      status: 'not_available',
      code: 'not_published',
      kind: 'product_decision',
      reason: 'CONTROL: this declaration is planted in memory, and it is false.',
    },
  }];
  console.log(`control: declaring ${target.product}/${target.os} - a route the feed calls a build - as unpublished, in memory only`);
  const r = await check(planted, { worker: WORKER });
  for (const line of r.failures) console.log(`caught: ${line}`);
  if (r.unread.length) {
    console.log(`COULD-NOT-RUN: ${r.unread.join('; ')} - the control could not be judged.`);
    return 3;
  }
  if (!r.failures.length) {
    console.log('FAIL: the control was not caught. A false declaration on a route that answers a build is exactly what this check exists to find, and it found nothing - so it cannot find the real ones either.');
    return 1;
  }
  console.log(`the control was caught (${r.failures.length} finding(s)), so this check can fail`);

  /* THE AGE RULE'S OWN CONTROL, in the same place and for the same reason: a rule with no failing case is a
     rule that answers a question it never asked. Four planted cells, in memory only, on a fixed "today":
     one at the limit (must not print), one a day past it (must print), one undated (must be unknown, and
     must never be counted as fresh), and one that is not a missing_build at all (must be ignored, so the
     rule cannot start aging product decisions). */
  const today = new Date('2026-12-31T12:00:00Z');
  const plant = (days, extra = {}) => ({
    product: 'control', os: 'mac', cell: {
      kind: 'missing_build',
      declared: days === null ? undefined : new Date(Date.UTC(2026, 11, 31) - days * 86400000).toISOString().slice(0, 10),
      ...extra,
    },
  });
  const age = ageFindings([plant(14), plant(15), plant(null), { product: 'control', os: 'web', cell: { kind: 'product_decision', declared: '2020-01-01' } }], today);
  const agedNames = age.findings.map((l) => l.split(':')[0]).join(',');
  const ageOk = age.findings.length === 1 && agedNames === 'control/mac' && age.unknown.length === 1
    && age.findings[0].includes('15 days old');
  if (!ageOk) {
    console.log(`FAIL: the age control wanted exactly one finding at 15 days, one unknown, and nothing for the 14-day cell or the product decision; got findings [${age.findings.join(' | ')}] and unknown [${age.unknown.join(' | ')}]`);
    return 1;
  }
  console.log('the age control: 14 days does not print, 15 days prints and names the cell, an undated cell is unknown rather than fresh, and a product decision is not aged');
  return 0;
}

process.exit(CONTROL ? await control() : await real());
