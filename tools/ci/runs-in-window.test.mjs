// The window reader's cases, including the one that caught it: a window it could not cover.
// Run: node tools/ci/runs-in-window.test.mjs
import { readWindow, withinWindow } from './runs-in-window.mjs';

let fails = 0;
function ok(cond, what) {
  if (cond) { console.log('PASS: ' + what); return; }
  fails += 1;
  console.log('FAIL: ' + what);
}

const NOW = Date.parse('2026-12-25T03:00:00Z');
const H = 3600 * 1000;
const run = (id, hoursAgo, conclusion = 'success') => ({ id, created_at: new Date(NOW - hoursAgo * H).toISOString(), conclusion, name: 'w' });

// Pages of 2 runs each, descending in time, as the API returns them.
const pages = [
  [run(1, 0.5), run(2, 1)],
  [run(3, 1.5), run(4, 2.5)],
  [run(5, 3), run(6, 4)],
];
const stub = (data) => async (n) => ({ workflow_runs: data[n - 1] || [] });

// 1. A 2h window: page 2 carries the first run older than the cutoff, so the window is covered in 2 pages.
const a = await readWindow({ fetchPage: stub(pages), now: NOW, hours: 2 });
ok(a.covered === true && a.pages === 2, 'a window is covered as soon as a page reaches past it (2 pages read)');
ok(a.oldest === Date.parse(pages[1][1].created_at), 'the reader reports the oldest run it actually read');

// 2. A 10h window with only three pages of data: the list ends, so the window is covered - nothing is older.
const b = await readWindow({ fetchPage: stub(pages), now: NOW, hours: 10 });
ok(b.covered === true && b.pages === 4, 'a list that ends before the window does is covered, and says it read the empty page');

// 3. THE CASE THAT FAILED IN THE WATCH: the page ceiling is reached while still inside the window.
const c = await readWindow({ fetchPage: stub(pages), now: NOW, hours: 10, maxPages: 2 });
ok(c.covered === false, 'a window the reader ran out of pages on is NOT covered');
ok(/not covered/.test(c.reason) && /2 page\(s\)/.test(c.reason), 'and its reason says how many pages it read, so the bound is visible');

// 4. A page that fails to read is not an empty page - it throws, and the caller must not read it as coverage.
let threw = false;
try { await readWindow({ fetchPage: async () => { throw new Error('HTTP 500'); }, now: NOW, hours: 2 }); } catch { threw = true; }
ok(threw, 'a page that cannot be read throws instead of counting as the end of the list');

// 5. The filter is a filter, not a reader: it never widens what the pages returned.
const inWin = withinWindow(pages.flat(), { now: NOW, hours: 2, conclusion: ['failure'] });
ok(inWin.length === 0, 'nothing in this data failed, so the filtered list is empty and the window was still covered');
const onlyFailures = withinWindow([run(9, 1, 'failure'), run(10, 1, 'success')], { now: NOW, hours: 2, conclusion: ['failure'] });
ok(onlyFailures.length === 1 && onlyFailures[0].id === 9, 'the conclusion filter keeps the failure and drops the success');

// 6. A run with no usable timestamp is not silently counted as inside the window.
ok(withinWindow([{ id: 11, created_at: 'not a date', conclusion: 'failure' }], { now: NOW, hours: 2, conclusion: ['failure'] }).length === 0,
  'a run whose time cannot be read is left out of the window rather than assumed to be in it');

if (fails) { console.log('FAIL: ' + fails + ' assertion(s) above'); process.exit(1); }
console.log('PASS: the window is read until it is actually behind the reader, the page count is reported, and a window that could not be covered says so instead of reading as empty');
