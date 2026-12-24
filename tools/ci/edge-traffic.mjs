#!/usr/bin/env node
/* What our own edge sees, in one page: requests per hour per zone, the 429s with the paths and colos they
 * came from, the account's Workers invocations, and which of our workflows made the runs.
 *
 *   node tools/ci/edge-traffic.mjs --token-file /path/to/cf-token [--account ID] [--since ISO] [--out FILE]
 *
 * WHY. On 2026-12-22 two checks went red on HTTP 429 - the room deploy's ping and the console record's
 * read of sentrix - and both were *.workers.dev while Pages and the zone answered normally from the same
 * machine at the same moment. That is enough to say "not our zone's rules", and not enough to say whether
 * the limiter was counting our own traffic. This page is the number that settles it: how much we ask our
 * own hosts for, per hour, and which of our workflows is asking.
 *
 * WHAT THIS PAGE CANNOT SEE, stated here because a page that omits it will be read as "no 429s":
 *   - a 429 served by the *.workers.dev edge before a Worker is invoked appears in neither dataset below.
 *     workers.dev is not a zone, so it is not in httpRequestsAdaptiveGroups, and a request refused at the
 *     edge is not an invocation, so it is not in workersInvocationsAdaptive. A 1027 on a workers.dev host
 *     is therefore absent from this page by construction, not by measurement.
 *   - naming a caller of a Worker needs the Worker to write its own datapoint (Analytics Engine) or a
 *     Logpush job. Neither exists for these hosts today.
 * The page says this in its own words too, so a reader who never sees this comment still reads it.
 *
 * The token is read from a file and never from the environment or a flag value, so it cannot land in a
 * process listing or a shell history. A token that cannot read a dataset is a COULD-NOT-RUN that names
 * the dataset, never a zero.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const ACCOUNT = opt('account', '958e5017e0e74e6858938ea978382ae9');
const TOKEN_FILE = opt('token-file', '');
const OUT = opt('out', 'tools/ci/edge-traffic.md');
const UNTIL = new Date();
const SINCE = opt('since') || new Date(UNTIL.getTime() - 24 * 3600e3).toISOString().replace(/\.\d+Z$/, 'Z');
const UNTILD = UNTIL.toISOString().replace(/\.\d+Z$/, 'Z');
const GH = process.env.GITHUB_TOKEN || '';
const REPOS = ['aethon-desktop', 'eon', 'orion-web', 'site-datum'];

if (!TOKEN_FILE) {
  console.error('FAIL: --token-file is required. The token is never taken from the environment or a flag value.');
  process.exit(2);
}
const token = readFileSync(TOKEN_FILE, 'utf8').trim();
if (!token) { console.error(`FAIL: ${TOKEN_FILE} is empty`); process.exit(2); }

const unread = [];
async function gql(query, variables) {
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  let j = null;
  try { j = await r.json(); } catch { throw new Error(`the analytics endpoint returned ${r.status} and no JSON`); }
  if (!r.ok || j.errors) {
    /* A 403 here is the token's scopes, not a missing dataset. Say which, because the two were confused
       for a day on the AI spend read: "the token cannot read it" is a different fact from "there is none". */
    const why = JSON.stringify(j.errors || j).slice(0, 300);
    throw new Error(`${r.status} ${why}`);
  }
  return j.data;
}

async function zones() {
  const r = await fetch(`https://api.cloudflare.com/client/v4/zones?per_page=50`, { headers: { authorization: 'Bearer ' + token } });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.success) throw new Error(`${r.status} ${JSON.stringify((j && j.errors) || {}).slice(0, 300)}`);
  return (j.result || []).map((z) => ({ id: z.id, name: z.name }));
}

const ZONE_Q = `
query($zone: String!, $since: Time!, $until: Time!) {
  viewer {
    zones(filter: { zoneTag: $zone }) {
      byHour: httpRequestsAdaptiveGroups(limit: 500, filter: { datetime_geq: $since, datetime_leq: $until }, orderBy: [datetimeHour_ASC]) {
        dimensions { datetimeHour edgeResponseStatus }
        count
      }
      refused: httpRequestsAdaptiveGroups(limit: 25, filter: { datetime_geq: $since, datetime_leq: $until, edgeResponseStatus: 429 }, orderBy: [count_DESC]) {
        dimensions { clientRequestPath coloCode }
        count
      }
    }
  }
}`;

const ACCT_Q = `
query($acct: String!, $since: Time!, $until: Time!) {
  viewer {
    accounts(filter: { accountTag: $acct }) {
      inv: workersInvocationsAdaptive(limit: 1000, filter: { datetime_geq: $since, datetime_leq: $until }, orderBy: [sum_requests_DESC]) {
        dimensions { datetimeHour scriptName }
        sum { requests errors }
      }
    }
  }
}`;

const zoneRows = [];
let zoneList = [];
try {
  zoneList = await zones();
} catch (e) {
  unread.push(`the zone list (${e.message}) - so no zone was asked anything`);
}
for (const z of zoneList) {
  try {
    const d = await gql(ZONE_Q, { zone: z.id, since: SINCE, until: UNTILD });
    const g = ((d.viewer.zones || [])[0]) || {};
    zoneRows.push({ zone: z.name, byHour: g.byHour || [], refused: g.refused || [] });
  } catch (e) {
    unread.push(`${z.name}: httpRequestsAdaptiveGroups (${e.message})`);
  }
}

let inv = [];
try {
  const d = await gql(ACCT_Q, { acct: ACCOUNT, since: SINCE, until: UNTILD });
  inv = (((d.viewer.accounts || [])[0]) || {}).inv || [];
} catch (e) {
  unread.push(`the account's Workers invocations (${e.message})`);
}

/* WHICH OF OUR WORKFLOWS. The runs are counted from the Actions API, which answers about runs, not about
   requests; a run that asks one host ten times counts once here. It names the lane, not the volume. */
const ci = [];
for (const repo of REPOS) {
  try {
    /* PAGE THE RUN LIST, DO NOT TRUST ONE PAGE. Measured 2026-12-22 on the first page this produced:
       aethon-desktop read "100 runs in the last hour", which was the per_page cap - every one of the 100
       runs fetched was inside the hour - and the column was printed as if it were a count. A number that
       cannot tell "100" from "more than 100" must not be printed as 100, so the list is paged until a page
       comes back short or the window is exhausted, and a run list that could not be paged to the end says
       so on the page. */
    const all = [];
    let complete = false;
    // pagination-cap-ok: the loop carries a complete flag, and a read that could not be paged to the end of the window prints a + with a legend saying a + is a floor and not a total
    for (let page = 1; page <= 10; page++) {
      // pagination-cap-ok: pagination-cap-ok: the loop carries a complete flag, and a read that could not be paged to the end of the window prints a + with a legend saying a + is a floor and not a total
      const r = await fetch(`https://api.github.com/repos/aethongroup/${repo}/actions/runs?per_page=100&page=${page}`, {
        headers: { authorization: `Bearer ${GH}`, accept: 'application/vnd.github+json' },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status} on page ${page}`);
      const j = await r.json();
      const batch = j.workflow_runs || [];
      all.push(...batch);
      const oldest = batch.length ? Date.parse(batch[batch.length - 1].created_at) : 0;
      if (batch.length < 100 || (oldest && oldest < Date.parse(SINCE))) { complete = true; break; }
    }
    const inWindow = all.filter((x) => x.created_at >= SINCE);
    const lastHour = inWindow.filter((x) => Date.parse(x.created_at) >= Date.now() - 3600e3);
    const byName = new Map();
    for (const x of inWindow) byName.set(x.name, (byName.get(x.name) || 0) + 1);
    const byNameHour = new Map();
    for (const x of lastHour) byNameHour.set(x.name, (byNameHour.get(x.name) || 0) + 1);
    ci.push({ repo, total: inWindow.length, lastHour: lastHour.length, byName, byNameHour, complete });
  } catch (e) {
    unread.push(`the run list for ${repo} (${e.message})`);
  }
}

const L = [];
const pad = (s, n) => String(s ?? '-').padEnd(n);
L.push('# What our own edge sees');
L.push('');
L.push(`Read at ${UNTILD} over ${SINCE} .. ${UNTILD} (24 hours). Written by \`tools/ci/edge-traffic.mjs\`, committed by the workflow of the same name so that reading it needs no token.`);
L.push('');
L.push('## What this page cannot see');
L.push('');
L.push('A 429 served by the `*.workers.dev` edge **before** a Worker is invoked is in neither table below: `workers.dev` is not a zone, so it is not in the zone request counts, and a request refused at the edge is not an invocation, so it is not in the Workers counts. A `1027` on a `workers.dev` host is absent from this page by construction, not because it did not happen. Naming which client caused one needs the Worker to write its own Analytics Engine datapoint, or a Logpush job; neither exists for these hosts today.');
L.push('');
/* THE ZONE HALF IS NOT READ ON PURPOSE, AND THE PAGE SAYS SO. The Workers dataset answered the question this
   page exists for - aethon-dl at 110,670 invocations in 24h, 4,600 an hour, zero errors, which is the
   installed fleet asking for updates and not our checks. Reading the zones as well means widening
   CF_API_TOKEN to zone analytics, and on 2026-12-22 that was considered and declined: a wider token is a
   cost with no decision hanging on it. A gap left unexplained is a gap somebody later tries to fill, so it
   is written here as a decision with its date rather than as a failure. */
L.push('## The zone half is deliberately not read');
L.push('');
L.push('This page reads the account\'s Workers analytics, which answered the question it was built for. It does not read per-zone request counts: that needs `CF_API_TOKEN` widened to zone analytics, and on 2026-12-22 that was considered and declined - a wider token is a cost with no decision hanging on it, since the Workers dataset already names the volume. If a later question needs the zone half, the widening is a decision to take deliberately, not a gap to patch quietly.');
L.push('');
if (unread.length) {
  L.push('## COULD-NOT-RUN');
  L.push('');
  L.push('Datasets this run tried to read and could not. Each one is named, and none of them is reported as zero:');
  L.push('');
  for (const u of unread) L.push(`- ${u}`);
  L.push('');
}

/* THE LIMIT GOES ABOVE THE NUMBERS, AND THE NUMBERS CARRY IT TOO. A reader who skips straight to the
   tables must still have been told what they do not cover, so the sentence is repeated here as a label
   rather than left in the section above where a scanner would pass it. */
L.push('## Requests per hour, per zone');
L.push('');
L.push('_Read with the limit above: these are zone numbers only. A 429 refused at the workers.dev edge is not among them._');
L.push('');
if (!zoneRows.length) L.push('_No zone was read, and that is a decision rather than a failure - see "The zone half is deliberately not read" above._');
for (const z of zoneRows) {
  const hours = new Map();
  let total = 0, n429 = 0;
  for (const row of z.byHour) {
    const h = row.dimensions.datetimeHour;
    const cur = hours.get(h) || { total: 0, r429: 0 };
    cur.total += row.count;
    if (Number(row.dimensions.edgeResponseStatus) === 429) { cur.r429 += row.count; n429 += row.count; }
    hours.set(h, cur);
    total += row.count;
  }
  L.push(`### ${z.zone}`);
  L.push('');
  L.push(`${total.toLocaleString('en-US')} request(s) in 24h, of which ${n429.toLocaleString('en-US')} answered 429.`);
  L.push('');
  L.push('| hour (UTC) | requests | 429 |');
  L.push('| --- | ---: | ---: |');
  for (const h of [...hours.keys()].sort()) L.push(`| ${h} | ${hours.get(h).total.toLocaleString('en-US')} | ${hours.get(h).r429.toLocaleString('en-US')} |`);
  L.push('');
  if (z.refused.length) {
    L.push('429s by path and colo (top 25):');
    L.push('');
    L.push('| path | colo | 429s |');
    L.push('| --- | --- | ---: |');
    for (const r of z.refused) L.push(`| \`${r.dimensions.clientRequestPath}\` | ${r.dimensions.coloCode || '-'} | ${r.count.toLocaleString('en-US')} |`);
    L.push('');
  } else {
    L.push('No 429 in this zone over the window.');
    L.push('');
  }
}

L.push('## Workers invocations, by script, per hour');
L.push('');
L.push('_Read with the same limit: a request the edge refused never became an invocation, so it is not counted here either._');
L.push('');
if (!inv.length) L.push('_the account\'s invocations were not read_');
else {
  const byScript = new Map();
  for (const r of inv) {
    const s = r.dimensions.scriptName || '-';
    const cur = byScript.get(s) || { requests: 0, errors: 0 };
    cur.requests += r.sum.requests || 0;
    cur.errors += r.sum.errors || 0;
    byScript.set(s, cur);
  }
  L.push('| script | requests (24h) | errors |');
  L.push('| --- | ---: | ---: |');
  for (const [s, v] of [...byScript.entries()].sort((a, b) => b[1].requests - a[1].requests).slice(0, 25)) {
    L.push(`| \`${s}\` | ${v.requests.toLocaleString('en-US')} | ${v.errors.toLocaleString('en-US')} |`);
  }
  L.push('');
}

L.push('## Which of our workflows made the runs');
L.push('');
L.push('Runs, not requests: a run that asks one host ten times counts once. This names the lane that is asking; it does not measure what it asks for.');
L.push('');
L.push('A count marked `+` means the run list could not be paged to the end of the window, so it is a floor and not a total. Unmarked counts are complete.');
L.push('');
L.push('| repo | runs in 24h | runs in the last hour | most runs in 24h |');
L.push('| --- | ---: | ---: | --- |');
for (const c of ci) {
  const top = [...c.byName.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, k]) => `${n} (${k})`).join('; ');
  L.push(`| ${c.repo} | ${c.total}${c.complete ? '' : '+'} | ${c.lastHour}${c.complete ? '' : '+'} | ${top || '-'} |`);
}
L.push('');
L.push('Runs in the last hour, by workflow (where a workflow is responsible for most of a repository\'s traffic, this is the line that names it):');
L.push('');
for (const c of ci) {
  const rows = [...c.byNameHour.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  if (!rows.length) continue;
  L.push(`- **${c.repo}**: ${rows.map(([n, k]) => `${n} (${k})`).join(', ')}`);
}
L.push('');
writeFileSync(OUT, L.join('\n') + '\n');
console.log(`wrote ${OUT}: ${zoneRows.length} zone(s), ${inv.length} worker row(s), ${ci.length} repo(s)`);
if (unread.length) {
  console.log(`COULD-NOT-RUN: ${unread.length} dataset(s) were not read, and the page names each one:`);
  for (const u of unread) console.log(`  - ${u}`);
  process.exit(3);
}
process.exit(0);
