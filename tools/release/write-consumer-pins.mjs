#!/usr/bin/env node
// Move every consumer's pin to the commit that changed the derivation table.
//
// Why this exists. tools/ci/pin-freshness.py reads each consumer's pin and fails when the pin's table is
// older than the one main publishes - and it only reports. Nothing moved the pins, so on 2026-12-23 three
// products were behind main at the same hour: eon and forge on pin-freshness, and REDLINE's row behind a
// release. A report-only check was never going to hold a fleet whose table moves every few minutes.
//
// What it does, per consumer in tools/release/build-id-pins.json:
//   1. read the consumer's file through the API (the pin is read out of the consumer's own file, never out
//      of a record here - a record of a pin goes stale the moment the consumer moves it);
//   2. find the pin with that consumer's own regex, and refuse if it finds zero or more than one;
//   3. write the new commit in its place, with a message naming the table commit;
//   4. read the file back and confirm the pin is the commit it wrote - a write that "succeeded" and did
//      not change the file is the shape that leaves a lane green and stale.
//
// A repository that rejects the write stops the run: half a fleet moved is worse than none, because the
// next reader cannot tell which half.
//
// Usage:
//   node tools/release/write-consumer-pins.mjs --sha <40-hex> [--token-env GITHUB_TOKEN] [--pins FILE]
//                                             [--dry-run] [--only owner/repo]
//   node tools/release/write-consumer-pins.mjs --self-test
//
// Exit: 0 every consumer's pin is the new commit (or already was); 1 a write was refused or did not take;
// 3 COULD-NOT-RUN - a file or the pin could not be read, so nothing was measured.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PINS = join(HERE, 'build-id-pins.json');
const API = 'https://api.github.com';

const arg = (name, dflt = '') => {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : dflt;
};
const has = (name) => process.argv.includes('--' + name);

async function api(path, token, init = {}) {
  const res = await fetch(API + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'aethon-pin-writer',
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text.slice(0, 300) }; }
  return { ok: res.ok, status: res.status, body };
}

/* The pin a consumer carries, found with its own regex and nothing else. Zero matches is a file whose
   shape moved under the pin; two is a file that pins twice and cannot be moved safely. Both are
   COULD-NOT-RUN, not a pass: a writer that cannot find the pin must not report that the pin is current. */
export function findPin(text, regex) {
  const re = new RegExp(regex, 'gm');
  const hits = [...text.matchAll(re)];
  if (!hits.length) return { ok: false, why: 'the pin regex matched nothing, so this file no longer pins where the record says it does' };
  if (hits.length > 1) return { ok: false, why: `the pin regex matched ${hits.length} times, so which one to move is ambiguous` };
  const m = hits[0];
  return { ok: true, pin: m[1], index: m.index, length: m[1].length };
}

export function replacePin(text, regex, sha) {
  const found = findPin(text, regex);
  if (!found.ok) return { ok: false, why: found.why };
  if (found.pin === sha) return { ok: true, changed: false, text };
  const out = text.slice(0, found.index) + text.slice(found.index).replace(found.pin, sha);
  return { ok: true, changed: true, text: out, was: found.pin };
}

async function main() {
  const sha = arg('sha');
  const dry = has('dry-run');
  const only = arg('only');
  const token = process.env[arg('token-env', 'GITHUB_TOKEN')] || '';
  const pinsPath = arg('pins', PINS);

  if (!/^[0-9a-f]{40}$/.test(sha)) {
    console.error(`COULD-NOT-RUN: --sha is '${sha}', which is not a 40-character commit id, so there is nothing to pin to`);
    return 3;
  }
  if (!dry && !token) {
    console.error('COULD-NOT-RUN: no token in the environment, so no consumer pin could be read or written');
    return 3;
  }
  let doc;
  try { doc = JSON.parse(readFileSync(pinsPath, 'utf8')); }
  catch (e) { console.error(`COULD-NOT-RUN: ${pinsPath} could not be read (${e.message})`); return 3; }

  const consumers = (doc.consumers || []).filter((c) => !only || c.repo === only);
  if (!consumers.length) {
    console.error(`COULD-NOT-RUN: ${pinsPath} lists no consumer${only ? ` for ${only}` : ''}, so nothing was measured`);
    return 3;
  }

  const wrote = [];
  const already = [];
  for (const c of consumers) {
    const where = `${c.repo}:${c.path}`;
    const got = await api(`/repos/${c.repo}/contents/${encodeURIComponent(c.path).replace(/%2F/g, '/')}`, token);
    if (!got.ok) {
      console.error(`FAIL: ${where} could not be read (HTTP ${got.status}: ${got.body?.message || 'no message'}). Nothing was written for it, and this run stops here rather than moving half the fleet.`);
      return 1;
    }
    const text = Buffer.from(got.body.content || '', 'base64').toString('utf8');
    const next = replacePin(text, c.regex, sha);
    if (!next.ok) {
      console.error(`COULD-NOT-RUN: ${where}: ${next.why}`);
      return 3;
    }
    if (!next.changed) {
      already.push(where);
      console.log(`ok   ${where} already pins ${sha.slice(0, 9)}`);
      continue;
    }
    if (dry) {
      console.log(`would write ${where}: ${next.was.slice(0, 9)} -> ${sha.slice(0, 9)}`);
      wrote.push(where);
      continue;
    }
    const put = await api(`/repos/${c.repo}/contents/${encodeURIComponent(c.path).replace(/%2F/g, '/')}`, token, {
      method: 'PUT',
      body: JSON.stringify({
        message: `pins: move the aethon-desktop pin to ${sha.slice(0, 9)} so the table is the one main publishes\n\nWritten by aethon-desktop's pins-follow-the-table job, which moves every consumer's pin when\ntools/release/products.json changes. The pin is a promise that the rule this product applies is\nthe rule the fleet publishes; ${sha} is the commit that changed that rule.`,
        content: Buffer.from(next.text, 'utf8').toString('base64'),
        sha: got.body.sha,
        branch: c.branch || 'main',
      }),
    });
    if (!put.ok) {
      console.error(`FAIL: ${where} refused the write (HTTP ${put.status}: ${put.body?.message || 'no message'}). The consumers already written this run: ${wrote.length ? wrote.join(', ') : 'none'}.`);
      return 1;
    }
    const back = await api(`/repos/${c.repo}/contents/${encodeURIComponent(c.path).replace(/%2F/g, '/')}`, token);
    const backText = back.ok ? Buffer.from(back.body.content || '', 'base64').toString('utf8') : '';
    const now = back.ok ? findPin(backText, c.regex) : { ok: false, pin: null };
    if (!now.ok || now.pin !== sha) {
      console.error(`FAIL: ${where} accepted the write but reads back ${now.pin ? now.pin.slice(0, 9) : 'no pin'}, not ${sha.slice(0, 9)} - the write did not take.`);
      return 1;
    }
    wrote.push(where);
    console.log(`wrote ${where}: ${next.was.slice(0, 9)} -> ${sha.slice(0, 9)} (read back and confirmed)`);
  }

  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = ['', '### Pins follow the table', '', `Table commit: \`${sha}\``, '',
      `- written: ${wrote.length ? wrote.join(', ') : 'none'}`, `- already current: ${already.length ? already.join(', ') : 'none'}`, ''];
    try { require('node:fs').appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n')); } catch {}
  }
  console.log(`${dry ? 'dry run: ' : ''}${wrote.length} consumer(s) ${dry ? 'would be written' : 'written'}, ${already.length} already pinned to ${sha.slice(0, 9)}`);
  return 0;
}

async function selfTest() {
  let bad = 0;
  const t = (name, cond, detail = '') => {
    if (cond) console.log(`PASS self-test: ${name}`);
    else { bad++; console.log(`FAIL self-test: ${name}${detail ? ': ' + detail : ''}`); }
  };
  const file = '      - uses: actions/checkout@v4\n        with:\n          ref: 193a83995bc6cd413098e3215e28e23e963e5f16\n';
  const re = '^\\s+ref: ([0-9a-f]{40})\\s*$';

  const f = findPin(file, re);
  t('a pin is found by the consumer regex', f.ok && f.pin === '193a83995bc6cd413098e3215e28e23e963e5f16');

  const r = replacePin(file, re, 'a61fd5b1263ad73b514defc9463b74f069c8c7d2');
  t('the pin is replaced and the rest of the line survives',
    r.ok && r.changed && r.text.includes('ref: a61fd5b1263ad73b514defc9463b74f069c8c7d2') && r.text.includes('uses: actions/checkout@v4'));

  const same = replacePin(file.replace('193a83995bc6cd413098e3215e28e23e963e5f16', 'a61fd5b1263ad73b514defc9463b74f069c8c7d2'), re, 'a61fd5b1263ad73b514defc9463b74f069c8c7d2');
  t('a file already at the commit is not rewritten', same.ok && same.changed === false);

  const none = findPin('PIN=not-a-sha\n', '^PIN=([0-9a-f]{40})$');
  t('a file whose shape moved is could-not-run, not a pass', !none.ok && /matched nothing/.test(none.why));

  const two = findPin('PIN=193a83995bc6cd413098e3215e28e23e963e5f16\nOTHER=193a83995bc6cd413098e3215e28e23e963e5f16\n', '^\\w+=([0-9a-f]{40})$');
  t('a file that pins twice is refused rather than guessed', !two.ok && /matched 2 times/.test(two.why));

  console.log(`self-test: ${bad ? 0 : 6}/${6}`);
  return bad ? 1 : 0;
}

if (has('self-test')) {
  selfTest().then((c) => process.exit(c));
} else {
  main().then((c) => process.exit(c));
}
