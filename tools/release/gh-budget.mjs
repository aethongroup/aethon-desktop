#!/usr/bin/env node
/* The one place a lane reads the releases API, and it refuses when the account's budget is spent.
 *
 * IT IS NOT A READER OF RELEASES, AND IT IS EXEMPT FROM THE LISTING-ORDER RULE ON PURPOSE. The rule, written
 * down after 2026-12-24: the releases listing is not ordered newest-first (alhayat-room-desktop-v1.5.177,
 * created 22:26:33Z, sat on page 2 while page 1's newest was 20:16:51Z), so nothing may answer "does this
 * release exist" from one page of it. This file asks a different question - how much of the hourly bucket is
 * left - and its answer is a count of requests, not the presence of a release. A caller that needs a release
 * asks for it by tag. If this file ever starts returning releases to its callers, it loses the exemption.
 *
 * WHY THIS EXISTS
 *
 * Every token holder in this org draws on one bucket: five thousand core requests an hour, shared by
 * every lane, every workflow and every agent. On 2026-12-12 it was spent by midday. The router then did
 * the only thing it can do - it served last-good answers - and 60 of its 69 rows came from that cache
 * with the oldest saved at 12:15Z. From the outside those rows are indistinguishable from correct ones
 * except by a `stale` field nobody was printing, so a lane chasing a bug read a cached answer as a fact.
 *
 * A release read by a lane chasing a bug spends the same budget the router needs to answer a download,
 * and the router loses that race silently. So the rule is not a convention in a document - a convention
 * is a request, and the requests are what spent the budget. The rule is here, at the point of use: this
 * function refuses to make the call when the budget is gone, so the lane holding it finds out by being
 * refused rather than by being trusted.
 *
 * If a lane genuinely needs an exception it has to go around this file deliberately, which is a decision
 * somebody can see rather than a habit nobody notices.
 *
 * WHAT IT DOES NOT DO
 *
 * It does not read the releases for you. Callers that need a release should read the generated document
 * (https://datum-dl.pages.dev/versions.json, whose own staleAfter is the deadline) or the route's answer
 * (https://datum-dl.pages.dev/version/<product>/<os>). This is the escape hatch for the generator and for
 * a check that has no document to read - not the normal path.
 *
 *   import { ghJson, BudgetSpent } from './gh-budget.mjs';
 *   try { const releases = await ghJson(url, { token }); }
 *   catch (e) { if (e instanceof BudgetSpent) { console.log(e.message); process.exit(3); } throw e; }
 *
 *   node tools/release/gh-budget.mjs --self-test     (no network: fetch is injected)
 */
import { pathToFileURL } from 'node:url';

export class BudgetSpent extends Error {
  constructor(message, resetAt) {
    super(message);
    this.name = 'BudgetSpent';
    this.code = 'COULD_NOT_RUN';
    this.exitCode = 3;
    this.resetAt = resetAt || null;
  }
}

const when = (resetAt) => (Number.isFinite(resetAt) && resetAt > 0
  ? new Date(resetAt * 1000).toISOString()
  : 'an unstated time');

/* The quota, as the account reports it. /rate_limit does not spend the core budget, which is the only
   reason this probe can exist at all. */
export async function budget(fetchImpl = fetch, token = '') {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'datum-release-budget' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetchImpl('https://api.github.com/rate_limit', { headers });
  if (!res || !res.ok) return { known: false, remaining: null, resetAt: null };
  const body = await res.json();
  const core = (body && body.resources && body.resources.core) || {};
  return { known: true, remaining: Number(core.remaining), resetAt: Number(core.reset) };
}

export async function ghJson(url, opts = {}) {
  const { token = '', fetchImpl = fetch, headers: extra = {}, signal, allowAnonymous = false } = opts;
  /* A tokenless read does not touch the account's five thousand an hour - it spends a separate anonymous
     sixty an hour, which is why a caller with no token routes around the budget rule without noticing.
     Measured 2026-12-12: two migrated checks ran "fine" against a spent account budget because the shell
     had no token, and they were reading a different bucket the whole time. So a tokenless call has to be
     asked for by name, and the asking is the place the reason gets written down. */
  if (!token && !allowAnonymous) {
    throw new BudgetSpent(
      `COULD-NOT-RUN: no token was given for ${url}, and an unauthenticated read spends a separate anonymous bucket ` +
      '(60 an hour) rather than the account\'s, so it does not answer the question this guard asks. ' +
      'Pass a token, or pass allowAnonymous: true and say in the caller why a tokenless read is the right one.',
      null,
    );
  }
  const b = await budget(fetchImpl, token);
  if (b.known && b.remaining === 0) {
    throw new BudgetSpent(
      `COULD-NOT-RUN: the account's API budget is spent (core remaining 0, resets at ${when(b.resetAt)}), so ${url} was not read. ` +
      'Nothing was measured and nothing may be concluded about the releases from this run. ' +
      'Read the generated document or the route instead, and if that is stale, say so rather than spending the call.',
      b.resetAt,
    );
  }
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'datum-release-reader', ...extra };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetchImpl(url, { headers, signal });
  const remaining = res.headers && res.headers.get ? res.headers.get('x-ratelimit-remaining') : null;
  const reset = Number(res.headers && res.headers.get ? res.headers.get('x-ratelimit-reset') : NaN);
  if (res.status === 403 && remaining === '0') {
    throw new BudgetSpent(
      `COULD-NOT-RUN: the account's API budget was spent by this call (403, x-ratelimit-remaining=0, resets at ${when(reset)}), so ${url} was not read. ` +
      'This is the budget, not a permission and not the release: nothing may be concluded about it from this run.',
      reset,
    );
  }
  return res;
}

async function selfTest() {
  let n = 0;
  const ok = (c, what) => { if (!c) { console.error('FAIL: ' + what); process.exit(1); } console.log('  ok ' + what); n++; };
  const json = (body, status = 200, h = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...h } });
  const budgetReply = (remaining, reset) => json({ resources: { core: { remaining, reset } } });
  const calls = [];
  const fake = (plan) => async (url, init) => {
    calls.push(url);
    if (url.endsWith('/rate_limit')) return budgetReply(plan.remaining, plan.reset);
    return plan.release();
  };

  // 1. budget spent: refused, and the releases URL was never called.
  calls.length = 0;
  let threw = null;
  try { await ghJson('https://api.github.com/repos/o/r/releases', { token: 't', fetchImpl: fake({ remaining: 0, reset: 1800000000, release: () => json([]) }) }); }
  catch (e) { threw = e; }
  ok(threw instanceof BudgetSpent, 'a spent budget throws BudgetSpent');
  ok(threw && /resets at 2027-01-15/.test(threw.message), 'and the message names the reset time');
  ok(!calls.some((u) => u.includes('/releases')), 'and the releases URL was never requested');
  ok(threw && threw.exitCode === 3, 'and it carries exit 3, so a caller cannot report it as a verdict');

  // 2. budget available: the call is made, once.
  calls.length = 0;
  const good = await ghJson('https://api.github.com/repos/o/r/releases', { token: 't', fetchImpl: fake({ remaining: 42, reset: 1, release: () => json([{ tag_name: 'v1' }]) }) });
  ok(good.status === 200, 'with budget available the call goes through');
  ok(calls.filter((u) => u.includes('/releases')).length === 1, 'and it is requested exactly once');

  // 3. the budget is spent by the call itself.
  threw = null;
  try {
    await ghJson('https://api.github.com/repos/o/r/releases', {
      token: 't',
      fetchImpl: fake({ remaining: 5, reset: 1, release: () => json({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' }) }),
    });
  } catch (e) { threw = e; }
  ok(threw instanceof BudgetSpent, 'a 403 with the quota spent throws BudgetSpent');
  ok(/x-ratelimit-remaining=0/.test(threw.message), 'and says which header proved it');

  // 4. a permission 403 is NOT the budget, and must not borrow its words.
  const perm = await ghJson('https://api.github.com/repos/o/r/releases', {
    token: 't',
    fetchImpl: fake({ remaining: 5, reset: 1, release: () => json({ message: 'Resource not accessible' }, 403, { 'x-ratelimit-remaining': '4999' }) }),
  });
  ok(perm.status === 403, 'a 403 with quota left is returned, not thrown: a permission problem is not a budget problem');

  // 5. tokenless without the flag: refused, because it would spend a different bucket.
  threw = null;
  calls.length = 0;
  try { await ghJson('https://api.github.com/repos/o/r/releases', { fetchImpl: fake({ remaining: 34, reset: 1, release: () => json([]) }) }); }
  catch (e) { threw = e; }
  ok(threw instanceof BudgetSpent, 'a tokenless read without allowAnonymous throws');
  ok(threw && /anonymous bucket/.test(threw.message), 'and says which bucket it would have spent');
  ok(!calls.some((u) => u.includes('/releases')), 'and makes no request at all');
  const anon = await ghJson('https://api.github.com/repos/o/r/releases', { fetchImpl: fake({ remaining: 34, reset: 1, release: () => json([{ tag_name: 'v1' }]) }), allowAnonymous: true });
  ok(anon.status === 200, 'and with allowAnonymous it goes through, so the exception is a decision rather than an accident');

  console.log(`\nself-test: ${n} checks passed, and a refusal cannot be reached without a spent budget`);
}

/* Only when this file is the entry point. It is imported by checks that take their own --self-test, and
   a module that exits on a flag in shared argv turns their self-test into this one - measured the moment
   the first caller was migrated: asset-baseline --self-test printed this file's nine checks and exited 0,
   which would have read as the baseline's own cases passing. */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv.includes('--self-test')) {
  await selfTest();
  process.exit(0);
}
