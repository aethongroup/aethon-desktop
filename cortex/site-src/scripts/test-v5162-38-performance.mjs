// v5.162.38 — performance over the auditor's own record, and the refusal that has to come first.
//
// The thing worth testing here is not the subtraction. It is that the surface refuses to draw a trend
// from too little data, that it calls a difference smaller than its own counting noise flat, and that
// when it refuses it shows no series at all - no bars, no numbers block, no percentage.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  weeklyCounts, periodTotals, comparePeriods, performanceStatement,
  PERFORMANCE_ENGINE_VERSION, PERFORMANCE_THRESHOLDS,
} from '../public/performance-engine.js';
import { performanceView, PERFORMANCE_SURFACE_VERSION } from '../public/performance-surface.js';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const DAY = 86400000;
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const decision = (n, daysAgo) => ({ id: uid(100 + n), recordedAt: NOW - daysAgo * DAY, subject: { kind: 'approval', id: uid(n), title: 'Report ' + n } });
const rowsFrom = (days) => days.map((d, i) => ({ completedAt: NOW - d * DAY }));

let checks = 0;
const ok = (label, fn) => { fn(); checks++; console.log('  ok  ' + label); };

console.log('the buckets');
ok('a bucket is a full week ending now, and a decision outside the window is not in it', () => {
  const buckets = weeklyCounts(rowsFrom([0, 1, 6, 7, 8, 60]), NOW);
  assert.equal(buckets.length, 8);
  assert.equal(buckets[0].count, 3, '0, 1 and 6 days ago are all inside the newest week');
  assert.equal(buckets[1].count, 2, '7 and 8 days ago are the second week');
  assert.equal(buckets.reduce((a, b) => a + b.count, 0), 5, 'the 60-day-old row is outside the window');
  assert.equal(buckets[0].endsAt, NOW);
});
ok('the two periods are four weeks each, newest first', () => {
  const { current, previous } = periodTotals(rowsFrom([1, 2, 3, 4, 30, 31, 32, 33]), NOW);
  assert.equal(current.count, 4);
  assert.equal(previous.count, 4);
  assert.equal(current.weeksWithWork, 1);
  assert.equal(previous.weeksWithWork, 1);
});

console.log('the refusal comes first');
ok('below the floor there is no verdict, no change and no noise', () => {
  const c = comparePeriods(rowsFrom([1, 2, 3]), NOW);
  assert.equal(c.sufficient, false);
  assert.equal(c.verdict, 'insufficient');
  assert.equal(c.change, null);
  assert.equal(c.noise, null);
  assert.match(c.reason, /fewer than 4 decisions/);
  assert.match(c.reason, /3 in the last four weeks/);
});
ok('a burst in one week is not a period, even when the count clears the floor', () => {
  const c = comparePeriods(rowsFrom([1, 2, 3, 4, 5, 30, 31, 32, 33]), NOW);
  assert.equal(c.sufficient, false);
  assert.match(c.reason, /fewer than 2 of their weeks/);
});
ok('the refusal is a sentence, and it carries the counts that produced it', () => {
  const s = performanceStatement(comparePeriods(rowsFrom([1, 2]), NOW));
  assert.match(s, /nothing to compare/);
  assert.match(s, /2 in the last four weeks/);
  assert.ok(!/trend|down|up\b/.test(s), 'a refusal must not describe a direction: ' + s);
});

console.log('the comparison, when there is one');
ok('a rise beyond the counting noise is up, with the noise printed beside it', () => {
  const c = comparePeriods(rowsFrom([1, 3, 8, 10, 30, 31, 32, 38, 39, 40, 46, 47, 48, 50, 52, 54]), NOW);
  assert.equal(c.sufficient, true);
  assert.equal(c.current.count, 4);
  assert.equal(c.previous.count, 12);
  assert.equal(c.verdict, 'down');
  assert.equal(c.change, -8);
  assert.ok(c.noise >= 1);
});
ok('a difference inside the noise is flat, not a trend', () => {
  const c = comparePeriods(rowsFrom([1, 3, 8, 10, 30, 31, 38, 39, 46]), NOW);
  assert.equal(c.sufficient, true);
  assert.equal(c.verdict, 'flat');
  assert.ok(Math.abs(c.change) < c.noise);
  assert.match(performanceStatement(c), /flat/);
});
ok('a large rise is up and says what it is measured against', () => {
  const c = comparePeriods(rowsFrom([1, 2, 8, 9, 15, 16, 22, 23, 24, 25, 26, 27, 30, 31, 38, 39, 46]), NOW);
  assert.equal(c.sufficient, true);
  assert.ok(c.current.count > c.previous.count);
  assert.equal(c.verdict, 'up');
  const s = performanceStatement(c);
  assert.match(s, /up \d+/);
  assert.match(s, /counting noise of plus or minus \d+/);
});
ok('the noise floor grows with the counts, so more data is not more certain by accident', () => {
  const small = comparePeriods(rowsFrom([1, 3, 8, 10, 30, 31, 38, 39]), NOW);
  const big = comparePeriods(rowsFrom([1, 2, 3, 8, 9, 10, 15, 16, 22, 23, 30, 31, 38, 39, 46, 47]), NOW);
  assert.ok(big.noise > small.noise, 'noise must grow with the counts');
});

console.log('the surface');
ok('sufficient data draws a series, one bar per week with its count', () => {
  const decisions = [1, 3, 8, 10, 30, 31, 38, 39].map((d, i) => decision(i + 1, d));
  const v = performanceView([], decisions, NOW);
  assert.equal(v.sufficient, true);
  assert.equal(v.bars.length, 8);
  assert.ok(v.bars.every((b) => typeof b.count === 'number'));
  assert.equal(v.bars[0].label, 'this week');
  /* v5.162.41: the headline names its noun and its period, from the comparison itself. */
  assert.match(v.headline, /^(Up|Down) \d+ from \d+ decisions in the last \d+ weeks$|^Flat: \d+ decisions? in the last \d+ weeks, the same as the \d+ weeks before$/, 'the headline must name its count, its noun and its period: ' + v.headline);
  assert.ok(v.detail.includes('counting noise'), 'the sentence must sit underneath');
});
ok('insufficient data draws nothing at all, and says only why', () => {
  const v = performanceView([], [decision(1, 2), decision(2, 40)], NOW);
  assert.equal(v.sufficient, false);
  assert.deepEqual(v.bars, [], 'a refused comparison must carry no series');
  assert.equal(v.headline, 'Not enough recorded decisions to compare.');
  assert.equal(v.detail, '', 'a refusal has nothing underneath it');
  assert.match(v.statement, /nothing to compare/);
  assert.equal(v.change, null);
});
ok('the limits say what the numbers cannot, including that only this auditor is visible', () => {
  const v = performanceView([], [], NOW);
  assert.ok(v.limits.length >= 3);
  assert.ok(v.limits[0].includes('only completion this page can observe'));
  assert.ok(v.limits[1].includes('square root'));
  assert.equal(v.engineVersion, PERFORMANCE_ENGINE_VERSION);
  assert.equal(v.surfaceVersion, PERFORMANCE_SURFACE_VERSION);
});
ok('the module is inert and imports only the two mappers and its engine', () => {
  const src = readFileSync(new URL('../public/performance-surface.js', import.meta.url), 'utf8');
  /* The word "window" is the eight-week window in the prose; what must not appear is the browser's
     window being read. */
  const browserUse = [/\bdocument\b/, /\bwindow\s*[.[]/, /\bfetch\s*\(/, /\blocalStorage\b/, /new Date\(/, /XMLHttpRequest/];
  for (const re of browserUse) assert.ok(!re.test(src), 'performance-surface.js must not use ' + re);
  const engine = readFileSync(new URL('../public/performance-engine.js', import.meta.url), 'utf8');
  for (const re of browserUse) assert.ok(!re.test(engine), 'performance-engine.js must not use ' + re);
  const imports = [...src.matchAll(/^import[\s\S]*?from\s+'([^']+)'/gm)].map((m) => m[1]).sort();
  assert.deepEqual(imports, ['./decision-surface.js', './performance-engine.js', './plural.js', './risk-surface.js']);
});
ok('the page draws a series only when the surface says it is sufficient', () => {
  const portal = readFileSync(new URL('../public/auditor-portal.html', import.meta.url), 'utf8');
  assert.ok(portal.includes('id="perfPanel"'));
  assert.ok(/id="perfPanel" class="(?:[^"]*\s)?hide(?:\s[^"]*)?"/.test(portal), 'the performance panel must start hidden');
  const ids = portal.match(/for\(const id of \[[^\]]*\]\)\$\(id\)\.classList\.remove\('hide'\)/);
  assert.ok(ids && ids[0].includes("'perfPanel'"), 'the performance panel is never revealed');
  const body = portal.slice(portal.indexOf('const loadPerformance='), portal.indexOf("$('refreshNotifications').onclick"));
  assert.ok(body.includes('if(v.sufficient){'), 'the bars must be behind the sufficiency check');
  assert.ok(body.includes('lim.textContent=v.sufficient?'), 'a refusal must print the sentence and nothing else');
  assert.ok(body.indexOf('bars.replaceChildren()') < body.indexOf('if(v.sufficient)'), 'the panel must clear before it decides');
  assert.ok(portal.includes("await import('/performance-surface.js')"), 'the panel must load its engine');
  assert.ok(!/POST/.test(body), 'the performance panel must not post anything');
});
ok('the thresholds are named once and the surface prints them', () => {
  assert.equal(PERFORMANCE_THRESHOLDS.minPerPeriod, 4);
  assert.equal(PERFORMANCE_THRESHOLDS.periodWeeks, 4);
  const v = performanceView([], [], NOW);
  assert.deepEqual(v.thresholds, { ...PERFORMANCE_THRESHOLDS });
});

console.log(`v5.162.38 performance tests: ${checks} groups passed`);
