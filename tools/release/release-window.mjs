#!/usr/bin/env node
/* How much of the release list a feed generation has to read.
 *
 * The feed carried a row forward for any release published before the previous generation's stamp, and that
 * was right until a release gained an asset after it was published. Measured 2026-12-15: AL-HAYAT 2.6.20
 * published 21:25:46Z on 14 Dec; its macOS installers were attached at about 01:04Z on 15 Dec by a
 * one-platform finish. Every generation since had 2.6.20 behind the stop, so none of them ever re-read its
 * asset list, the mac row stayed on 2.6.17, and the site deploy refused for four hours while the release was
 * correct and the router was correct. Carry-forward made it look settled.
 *
 * So the stop is the earlier of two things: the previous generation's stamp, and a window that keeps recent
 * releases in scope. A release published inside the window is read in full every generation, whatever the
 * previous stamp says, which is what makes an asset attached after publish visible.
 *
 * The window is the trade, and it is stated rather than hidden: an asset attached to a release older than the
 * window still needs the full list (--full-release-list, or the workflow's full_release_list input). The
 * caller that attaches the asset sets that input itself, so the escape hatch is not a thing to remember.
 *
 * Usage:
 *   import { stopBefore, WINDOW_MS } from './release-window.mjs';
 *   const stop = stopBefore({ fullList, previousGenerated, now });
 *   node tools/release/release-window.mjs --self-test
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * stopBefore({fullList, previousGenerated, now, windowMs}) -> a timestamp, or null for "read everything".
 * null comes back only when the caller asked for the full list, or when there is no previous generation to
 * start from - a first run has nothing carried forward, so stopping early would publish a feed with one row.
 */
export function stopBefore({ fullList = false, previousGenerated = null, now = Date.now(), windowMs = WINDOW_MS } = {}) {
  if (fullList) return null;
  if (previousGenerated == null) return null;
  const prev = Date.parse(previousGenerated);
  if (!Number.isFinite(prev)) return null;
  return Math.min(prev, now - windowMs);
}

/**
 * The window's own cases. Returns the failures by name, and prints one line per case.
 *
 * This runs when the caller asks for it, not when this file is imported. It used to run at import time and
 * call process.exit, and derive-downloads.mjs imports stopBefore from here: so `derive-downloads.mjs
 * --self-test` - which downloads-page.yml:420 and workflow-hygiene.yml:1373 both run - printed these six
 * cases and exited before a single case of its own ran. Both workflows were green for that whole time while
 * every rule planted in derive-downloads was unexercised, which is how a reader that turned a failed body
 * read into 'ok' survived. A self-test that exits the process it was imported into is not a check.
 */
export function releaseWindowSelfTest() {
  const now = Date.parse('2026-12-15T04:00:00Z');
  const H = 60 * 60 * 1000;
  const failures = [];
  const case_ = (name, got, want) => {
    const ok = got === want;
    if (!ok) failures.push(name + ' -> ' + got + ' (wanted ' + want + ')');
    console.log((ok ? 'PASS: ' : 'FAIL: ') + name + ' -> ' + got + (ok ? '' : ' (wanted ' + want + ')'));
  };
  // 1. INSIDE THE WINDOW. A release published three hours ago, and a previous generation one hour ago: the
  //    window is the earlier of the two, so the release is re-read even though the stamp would have skipped it.
  const recent = new Date(now - 3 * H).toISOString();
  case_('a release published 3h ago is inside the window, so the stop is now-24h, not the 1h-old stamp',
    stopBefore({ previousGenerated: new Date(now - 1 * H).toISOString(), now }), now - 24 * H);
  // 2. THE WINDOW WIDENS A RECENT STAMP. A stamp one hour old would normally stop the read after an hour;
  //    the window makes it read the last day instead, which is what puts a just-published release back in
  //    scope on the next generation too.
  case_('a 1h-old stamp is widened to the window, so the last day is read',
    stopBefore({ previousGenerated: new Date(now - 1 * H).toISOString(), now }), now - 24 * H);
  // 3. THE STAMP REACHES FURTHER BACK THAN THE WINDOW. A stamp two days old is the earlier of the two, so
  //    the stop stays there - the window never makes a run read less than the previous generation's stamp.
  case_('a 2-day-old stamp is earlier than the window, so the stamp decides',
    stopBefore({ previousGenerated: new Date(now - 48 * H).toISOString(), now }), now - 48 * H);
  // 4. THE INPUT OVERRIDES BOTH. A late attach older than the window needs the full list, and the full list
  //    is what the caller that attached it asks for.
  case_('the full list overrides the window and the stamp',
    stopBefore({ fullList: true, previousGenerated: new Date(now - 1 * H).toISOString(), now }), null);
  // 5. A FIRST RUN reads everything: there is no previous feed, so nothing is carried forward.
  case_('a first run reads everything', stopBefore({ previousGenerated: null, now }), null);
  // 6. The boundary itself: a stamp exactly at the window edge keeps the stamp.
  case_('a stamp exactly at the window edge is the stop',
    stopBefore({ previousGenerated: new Date(now - 24 * H).toISOString(), now }), now - 24 * H);
  return failures;
}

const IS_ENTRY = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (process.argv.includes('--self-test') && IS_ENTRY) {
  const failures = releaseWindowSelfTest();
  console.log(failures.length ? 'release-window self-test: FAILED' : 'release-window self-test: 6 passed');
  process.exit(failures.length ? 1 : 0);
}
