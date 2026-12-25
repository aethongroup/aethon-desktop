#!/usr/bin/env node
/* READ THE WINDOW, NOT ONE PAGE OF IT.
 *
 * Measured 2026-12-25, in my own watch. The hourly sweep asked the runs endpoint for failures "created since
 * 00:00Z" with per_page=40, read the first page, and reported "new failure families: none". There were more runs
 * in those three hours than one page holds, and a scheduled workflow that had been red every hour since 20:23Z
 * (desk-behind-site.yml, four desktop families behind their sites) fell off the end of the page. The window was
 * never covered; the first page was, and the report could not tell the difference.
 *
 * This reads pages until the oldest run it has seen is older than the window, and it says how many pages it read
 * and how far back the oldest run was. If it reaches its own page ceiling while still inside the window, that is
 * COULD-NOT-RUN (exit 3): a window it could not cover is not a window with nothing in it.
 *
 * USAGE
 *   node tools/ci/runs-in-window.mjs --repos aethon-desktop,site-datum --hours 24
 *   node tools/ci/runs-in-window.mjs --repos aethon-desktop --hours 3 --conclusion failure,cancelled
 *   node tools/ci/runs-in-window.mjs --self-test
 *
 * Exit: 0 the window was covered; 3 the window could not be covered (page ceiling reached, or a page failed to
 * read) - never a quiet pass. A repo with no runs in the window is covered and says so.
 */
/* Sixty pages is 6000 runs. Measured 2026-12-25: aethon-desktop carries more than 2000 runs in 24 hours, so a
   twenty-page ceiling could not cover a day and said so - which is the right answer, but a reader that cannot
   cover the window it is asked for is not much use. Sixty covers a day here with room, and the ceiling is still
   a ceiling: a repo that outgrows it gets COULD-NOT-RUN, not a quiet pass. */
export const DEFAULT_MAX_PAGES = 60;

/* One repo's window, paged until the window is behind us. fetchPage(n) resolves to {workflow_runs:[...]}. */
export async function readWindow({ fetchPage, now, hours, maxPages = DEFAULT_MAX_PAGES }) {
  const cutoff = now - hours * 3600 * 1000;
  const runs = [];
  let pages = 0;
  let oldest = null;
  let covered = false;
  let reason = null;
  for (let page = 1; page <= maxPages; page++) {
    const body = await fetchPage(page);
    pages = page;
    const batch = (body && body.workflow_runs) || [];
    if (!batch.length) { covered = true; reason = 'the list ended before the window did'; break; }
    for (const r of batch) {
      runs.push(r);
      const t = Date.parse(r.created_at || r.run_started_at || '');
      if (Number.isFinite(t) && (oldest === null || t < oldest)) oldest = t;
    }
    if (oldest !== null && oldest < cutoff) { covered = true; reason = 'the oldest run read is older than the window'; break; }
  }
  if (!covered) reason = `read ${pages} page(s) and the oldest run is still inside the window, so the window is not covered`;
  return { runs, pages, oldest, cutoff, covered, reason };
}

export function withinWindow(runs, { now, hours, conclusion }) {
  const cutoff = now - hours * 3600 * 1000;
  const want = conclusion && conclusion.length ? new Set(conclusion) : null;
  return runs.filter((r) => {
    const t = Date.parse(r.created_at || r.run_started_at || '');
    if (!Number.isFinite(t) || t < cutoff) return false;
    if (want && !want.has(String(r.conclusion || ''))) return false;
    return true;
  });
}

async function fetchPageFor(repo, token, perPage) {
  return async (page) => {
    const url = `https://api.github.com/repos/${repo}/actions/runs?per_page=${perPage}&page=${page}`;
    /* NO TOKEN IS A SUPPORTED WAY TO READ THIS. The runs API answers unauthenticated for a public
       repository, at 60 requests an hour, and a revoked token is worse than none: it turns every page
       into a 401 and the window into COULD-NOT-RUN. Measured 2026-12-25 - four public repositories,
       a dead GH_TOKEN in the environment, and this script refused to look at any of them. */
    const headers = { accept: 'application/vnd.github+json' };
    if (token) headers.authorization = `Bearer ${token}`;
    const r = await fetch(url, { headers });
    if (!r.ok) throw new Error(`page ${page} of ${repo} answered HTTP ${r.status}`);
    return r.json();
  };
}

async function main(argv) {
  const arg = (name, dflt = null) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : dflt; };
  /* Short names, as the other tools in this repository take them: a bare `aethon-desktop` means
     aethongroup/aethon-desktop. The first version took owner/name only, and my own watch prompt passes short
     names, so the next fire would have 404'd - found before it fired rather than by it. */
  const repos = String(arg('--repos', '')).split(',').filter(Boolean)
    .map((r) => (r.includes('/') ? r : 'aethongroup/' + r));
  const hours = Number(arg('--hours', '24'));
  const conclusion = String(arg('--conclusion', '')).split(',').filter(Boolean);
  const maxPages = Number(arg('--max-pages', String(DEFAULT_MAX_PAGES)));
  const now = arg('--now') ? Date.parse(arg('--now')) : Date.now();
  if (!repos.length) { console.error('COULD-NOT-RUN: --repos names no repository'); process.exit(3); }
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (!token) console.log('unauthenticated reads: no GITHUB_TOKEN or GH_TOKEN, so this is the ' +
    '60-requests-an-hour public budget - the window is still read, and a rate limit says so by name');

  let uncovered = 0;
  for (const repo of repos) {
    let w;
    try {
      w = await readWindow({ fetchPage: await fetchPageFor(repo, token, 100), now, hours, maxPages });
    } catch (e) {
      console.log(`COULD-NOT-RUN ${repo}: ${e.message} - this repo's window is not covered`);
      uncovered++;
      continue;
    }
    const oldest = w.oldest ? new Date(w.oldest).toISOString() : 'nothing read';
    const verdict = w.covered ? 'COVERED' : 'NOT COVERED';
    console.log(`${verdict} ${repo}: window ${hours}h back to ${new Date(w.cutoff).toISOString()}, read ${w.pages} page(s), ${w.runs.length} run(s), oldest read ${oldest} - ${w.reason}`);
    if (!w.covered) { uncovered++; continue; }
    const hit = withinWindow(w.runs, { now, hours, conclusion });
    if (!hit.length) { console.log(`  nothing in the window matches ${conclusion.length ? conclusion.join('/') : 'any conclusion'}`); continue; }
    for (const r of hit) console.log(`  ${r.created_at} ${r.id} ${r.conclusion} ${r.name || r.workflow_name || ''}`);
  }
  if (uncovered) { console.log(`COULD-NOT-RUN: ${uncovered} repo(s) could not have their window covered, so this is not a report of nothing found`); process.exit(3); }
  console.log(`PASS: every repo's window was covered - ${repos.length} repo(s), ${hours}h, the page count and the oldest run read are above`);
}

/* --self-test RUNS THE FIXTURE. It used to return 0 without running anything, which is the one thing a self-test
   must never do: this tree's own rule is that a gate that ran zero suites and exits green is the lie. The runner
   in tools/ci/selftest-suites.py calls every suite with --self-test and reads the exit code, so a flag that
   answered 0 on its own would have been recorded as a passing suite that tested nothing. */
if (process.argv[1] && process.argv[1].endsWith('runs-in-window.mjs')) {
  if (process.argv.includes('--self-test')) {
    const { spawnSync } = await import('node:child_process');
    const r = spawnSync(process.execPath, [new URL('./runs-in-window.test.mjs', import.meta.url).pathname], { stdio: 'inherit' });
    process.exit(r.status === null ? 3 : r.status);
  }
  main(process.argv.slice(2)).catch((e) => { console.error(`COULD-NOT-RUN: ${e.message}`); process.exit(3); });
}
