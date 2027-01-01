#!/usr/bin/env node
/* One page that answers "is the fleet honest", from checks that until now had no home.

 * WHY ONE ISSUE AND NOT A STEP SUMMARY. route-freshness, the served-files read-back and the feed's row
 * digests each ran somewhere, and each wrote its verdict into the step summary of a run nobody opens. On
 * 2026-12-31 the feed was fifteen hours old while every one of those runs was correct about the tree it was
 * handed, and the only reason anyone knows is that a person went looking. A verdict that nobody reads is not
 * a verdict. One issue, open while anything is red, closed when everything is green, and the first line is
 * the age of the last published document - a number, not a check result, because that one number would have
 * told the story of those fifteen hours on its own.

 * WHAT IT READS. Every file in --dir is one check's answer, in two lines: the state (green, red or
 * could-not-measure) and one sentence saying why. A check that wrote nothing is reported as
 * could-not-measure, never as green: silence is not a pass.

 * Usage: GITHUB_TOKEN=... node tools/release/fleet-verdict.mjs --dir /tmp/verdict [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';

const arg = (name, dflt) => {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : dflt;
};
const has = (name) => process.argv.includes('--' + name);
const DIR = arg('dir', '/tmp/verdict');
const REPO = arg('repo', process.env.GITHUB_REPOSITORY || 'aethongroup/aethon-desktop');
const TITLE = arg('title', 'Fleet verdict');
const TOKEN = process.env.GITHUB_TOKEN || '';

const STATE_RANK = { green: 0, 'could-not-measure': 1, red: 2 };

function readCheck(name) {
  const p = path.join(DIR, name + '.txt');
  if (!fs.existsSync(p)) return { name, state: 'could-not-measure', why: 'this check wrote nothing, and a check that wrote nothing has not answered' };
  const lines = fs.readFileSync(p, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
  const state = (lines[0] || '').toLowerCase();
  if (!Object.hasOwn(STATE_RANK, state)) return { name, state: 'could-not-measure', why: 'the check wrote no state line: ' + (lines[0] || '(empty)') };
  return { name, state, why: lines.slice(1).join(' ') || '(no sentence)' };
}

export function bodyFor(age, checks) {
  const out = [];
  out.push('**' + age.why + '**');
  out.push('');
  out.push('| check | state | why |');
  out.push('| --- | --- | --- |');
  for (const c of checks) out.push(`| ${c.name} | ${c.state} | ${c.why} |`);
  out.push('');
  out.push('_Written by fleet-verdict. One issue, one state: red opens or updates it, all green closes it._');
  return out.join('\n');
}

async function api(method, p, body) {
  const res = await fetch('https://api.github.com' + p, {
    method,
    headers: { Authorization: 'Bearer ' + TOKEN, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(method + ' ' + p + ' answered ' + res.status + ': ' + text.slice(0, 300));
  return text ? JSON.parse(text) : null;
}

async function main() {
  const age = readCheck('age');
  const checks = fs.existsSync(DIR)
    ? fs.readdirSync(DIR).filter((f) => f.endsWith('.txt') && f !== 'age.txt').sort().map((f) => readCheck(path.basename(f, '.txt')))
    : [];
  const worst = [age, ...checks].reduce((w, c) => (STATE_RANK[c.state] > STATE_RANK[w] ? c.state : w), 'green');
  const body = bodyFor(age, checks);
  console.log(body);
  console.log('\nworst state: ' + worst);
  if (has('dry-run')) { console.log('DRY RUN: no issue was created or changed'); return; }
  if (!TOKEN) { console.log('COULD-NOT-RUN: no GITHUB_TOKEN, so no issue was created or changed'); process.exit(3); }

  const open = await api('GET', `/repos/${REPO}/issues?state=open&per_page=100`);
  let issue = (open || []).find((i) => i && i.title === TITLE && !i.pull_request);
  if (!issue) {
    const closed = await api('GET', `/repos/${REPO}/issues?state=closed&per_page=100`);
    issue = (closed || []).find((i) => i && i.title === TITLE && !i.pull_request) || null;
  }
  if (worst === 'green') {
    if (!issue) { console.log('all green and no issue exists, so there is nothing to close'); return; }
    await api('POST', `/repos/${REPO}/issues/${issue.number}/comments`, { body: body + '\n\nAll green. Closing.' });
    if (issue.state === 'open') await api('PATCH', `/repos/${REPO}/issues/${issue.number}`, { state: 'closed' });
    console.log('all green: issue ' + issue.number + ' closed with the verdict as its last comment');
    return;
  }
  if (issue) {
    await api('PATCH', `/repos/${REPO}/issues/${issue.number}`, { body, state: 'open' });
    console.log('issue ' + issue.number + ' updated and open');
  } else {
    const made = await api('POST', `/repos/${REPO}/issues`, { title: TITLE, body });
    console.log('issue ' + made.number + ' created');
  }
}

if (process.argv[1] && import.meta.url === new URL('file://' + path.resolve(process.argv[1])).href) await main();
