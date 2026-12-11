#!/usr/bin/env node
/* The brand list exists in two repositories, and two copies with nothing holding them together agree
 * today and diverge on the first edit. This is the thing that holds them: it reads both lists and fails
 * on any name that is in one and not the other.
 *
 * aethon-desktop carries tools/release/i18n-invariant-tokens.json, which gates the product trees (prism,
 * cortex, forge) and holds compound forms the packs really print ("DATUM TECHNOLOGY GROUP") plus APK, a
 * file format that must stay APK in every language. orion-web carries tools/brand-terms.json, the same
 * names with a kind and a note, and its own check-tree gate reads it.
 *
 * The rule: every name on the other side is a name here, and every name here is either a name there or a
 * form this file lists with its reason. A divergence is red on whichever side changed, which is the side
 * that has to justify it.
 *
 * exit 0: the two lists hold the same names / 1: they diverge / 3: one of them could not be read
 *
 * Usage:
 *   node tools/release/brand-terms-parity.mjs            # this repo's list against orion-web's on main
 *   node tools/release/brand-terms-parity.mjs --local <file> --remote <file>   # for the self-test
 *   node tools/release/brand-terms-parity.mjs --selftest
 */
import fs from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const has = (k) => argv.includes('--' + k);

const LOCAL = opt('local', 'tools/release/i18n-invariant-tokens.json');
const REMOTE_URL = opt('remote-url', 'https://raw.githubusercontent.com/aethongroup/orion-web/main/tools/brand-terms.json');
const REMOTE = opt('remote', '');
const TAKEN = 15000;

/* Forms this tree prints that are not names of their own: a compound of a name, or a format token. Each
 * needs its reason here, so a name cannot be added to this list quietly. */
const FORMS = {
  'DATUM TECHNOLOGY GROUP': 'the company line, a compound of DATUM, and the packs print it',
  'DATUM HQ': 'a compound of DATUM, and the packs print it',
  'ORION OS': 'a compound of ORION, and the packs print it',
  'LUCID AI': 'a compound of LUCID, and the packs print it',
  'APK': 'a file format, not a brand: it stays APK in every language',
};

function readLocal(file) {
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(d.tokens) || !d.tokens.length) throw new Error(`${file} carries no tokens array`);
  return d.tokens;
}

async function readRemote() {
  if (REMOTE) return readRemoteFile(REMOTE);
  const res = await fetch(REMOTE_URL, { signal: AbortSignal.timeout(TAKEN) });
  if (!res.ok) throw new Error(`orion-web's brand list answered HTTP ${res.status}`);
  return readRemoteText(await res.text());
}

function readRemoteFile(file) { return readRemoteText(fs.readFileSync(file, 'utf8')); }

function readRemoteText(text) {
  const d = JSON.parse(text);
  if (!Array.isArray(d.terms) || !d.terms.length) throw new Error('orion-web\'s brand list carries no terms array');
  return d.terms.map((t) => (typeof t === 'string' ? t : t.name)).filter(Boolean);
}

function compare(here, there) {
  const hereSet = new Set(here), thereSet = new Set(there);
  const missingHere = there.filter((t) => !hereSet.has(t));
  const extraHere = here.filter((t) => !thereSet.has(t) && !FORMS[t]);
  return { missingHere, extraHere };
}

async function main() {
  if (has('selftest')) return selftest();
  let here, there;
  try { here = readLocal(LOCAL); } catch (e) { console.log(`COULD NOT RUN: this repo's brand list could not be read: ${e.message}`); return 3; }
  try { there = await readRemote(); } catch (e) { console.log(`COULD NOT RUN: the other repo's brand list could not be read: ${e.message}`); return 3; }

  const { missingHere, extraHere } = compare(here, there);
  console.log(`brand-terms parity: ${here.length} name(s) here, ${there.length} on the other side`);
  if (missingHere.length) {
    for (const n of missingHere) console.log(`  on orion-web and not here: ${n}`);
  }
  if (extraHere.length) {
    for (const n of extraHere) console.log(`  here and not on orion-web, and not a listed form: ${n}`);
  }
  if (missingHere.length || extraHere.length) {
    console.log(`\nFAIL: ${missingHere.length + extraHere.length} name(s) differ between tools/release/i18n-invariant-tokens.json and orion-web's tools/brand-terms.json.`);
    console.log('      The side that changed is the side that has to justify it: add the name to both, or record the form and its reason in FORMS here.');
    return 1;
  }
  const forms = here.filter((t) => FORMS[t]).length;
  console.log(`PASS: the two lists agree, with ${forms} form(s) this tree prints that are not names of their own`);
  return 0;
}

function selftest() {
  const dir = fs.mkdtempSync('/tmp/brand-parity-');
  const w = (n, body) => { const p = `${dir}/${n}`; fs.writeFileSync(p, JSON.stringify(body)); return p; };
  const local = (tokens) => w(`l-${Math.random().toString(36).slice(2)}.json`, { tokens });
  const remote = (terms) => w(`r-${Math.random().toString(36).slice(2)}.json`, { terms: terms.map((name) => ({ name, kind: 'product' })) });
  const base = ['DATUM', 'ORION', 'PRISM'];
  const cases = [
    ['the same names on both sides', local([...base, 'DATUM HQ']), remote(base), 0],
    ['a name the other side added', local(base), remote([...base, 'KELMO']), 1],
    ['a name this side added', local([...base, 'NUR']), remote(base), 1],
    ['a form this tree prints, with its reason', local([...base, 'ORION OS']), remote(base), 0],
    ['a form nobody listed', local([...base, 'ORION DESKTOP']), remote(base), 1],
  ];
  let bad = 0;
  for (const [name, l, r, want] of cases) {
    const { missingHere, extraHere } = compare(readLocal(l), readRemoteFile(r));
    const got = (missingHere.length || extraHere.length) ? 1 : 0;
    if (got !== want) { console.log(`FAIL  ${name}: expected ${want}, got ${got}`); bad++; } else console.log(`ok    ${name}`);
  }
  console.log(bad ? `SELFTEST FAIL: ${bad} of ${cases.length}` : `SELFTEST PASS: ${cases.length} of ${cases.length}`);
  return bad ? 1 : 0;
}

main().then((rc) => process.exit(rc)).catch((e) => { console.log(`COULD NOT RUN: ${e.message}`); process.exit(3); });
