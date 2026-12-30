#!/usr/bin/env node
/* The tag a download address names. One reader, because two readers is how a check spent a whole release
 * window reporting disagreement that was not there.
 *
 * Run 48982892277, 2026-12-12, every product and platform: forty rows, forty DISAGREE, and in every row
 * the tag, the sha256 of the first 4 MB and the door the bytes came from all matched. /version answers
 * with a GitHub release URL and /latest answers with a redirect through our own door, and the window
 * check carried its own reader that knew only the GitHub shape - so it kept the whole door URL as "the
 * tag" and compared a tag against a URL. It could not have passed for any product, at any step, on any
 * day, and its failure message said the three facts disagreed when the reader had never read one of them.
 *
 * The tag is the second-to-last path segment in both shapes the edge answers:
 *   /gh/<owner>/<repo>/<tag>/<file>        and   /releases/download/<tag>/<file>
 * A query string is not part of the path, and a file name is not a tag - comparing the file name is how
 * a check reports disagreement everywhere, which is the same failure in the other direction.
 */
import fs from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';

/* AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
   --selftest quietly ran its live check for --self-test, the spelling used everywhere else in the tree: a
   misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and any
   other argument that starts with -- stops the script by name. A positional argument is left alone. */
/* THE GUARD BELONGS TO THIS SCRIPT AS A PROGRAM, NOT TO EVERY PROGRAM THAT IMPORTS IT. Measured 2026-12-30:
   a consumer with any flag of its own died here at import time with "REFUSED: this script does not take
   --endpoint". Same rule as i18n_fragment_lint.mjs: a module is not a program. */
/* IS THIS MODULE THE PROGRAM? The realpath, not a filename pattern: a symlink, a relative invocation from
   another directory or a copy under a different name all resolve to the same file, and a regex on argv[1]
   reads every one of them as "not the program" and skips the guard entirely. */
const IS_PROGRAM = (() => {
  if (!process.argv[1]) return false;
  try {
    const a = fs.realpathSync(process.argv[1]);
    const b = fs.realpathSync(fileURLToPath(import.meta.url));
    return a === b;
  } catch { return false; }
})();
const MODE_ARGV = IS_PROGRAM ? process.argv.slice(2) : [];
const SELFTEST_FLAG = MODE_ARGV.some((a) => a === '--self-test' || a === '--selftest');
if (IS_PROGRAM) {
  const unknown = MODE_ARGV.find((a) => a.startsWith('--') && a !== '--self-test' && a !== '--selftest');
  if (unknown) {
    console.log(`REFUSED: this script does not take ${JSON.stringify(unknown)}. It accepts --self-test (or --selftest), and nothing else.`);
    process.exit(2);
  }
}

function pathOf(url) {
  /* The pathname, not the raw string: split on '/' an absolute URL yields the scheme and the host as
     its first two segments, so a reader written against the raw string never sees 'latest' first and
     reads the product name as a tag. Found by the fixture below, which is why the fixture exists. */
  try { return new URL(String(url)).pathname; } catch (e) { return String(url || '').split('?')[0].split('#')[0]; }
}

export function tagFromUrl(url) {
  if (!url) return '';
  const parts = pathOf(url).split('/').filter(Boolean);
  if (parts.length < 2) return '';
  /* A route that answered without hopping carries no tag, and its second-to-last segment is a product
     name - 'orion' out of /latest/orion/windows. Inventing a tag there is how a check reports
     disagreement on every row, so the route shape refuses rather than guesses. */
  if (parts[0] === 'latest' || parts[0] === 'dl') return '';
  /* Our own door is /gh/<owner>/<repo>/<tag>/<file>; anything shorter has no tag to read. */
  if (parts[0] === 'gh' && parts.length < 5) return '';
  return parts[parts.length - 2];
}

/* Which door an address came through, so a row can say it and a reader can see the two shapes are
   different things that name the same tag. */
export function doorOf(url) {
  const parts = pathOf(url).split('/').filter(Boolean);
  if (parts[0] === 'gh') return 'gh';
  const i = parts.indexOf('download');
  if (i > 0 && parts[i - 1] === 'releases' && parts.length > i + 2) return 'github';
  return 'other';
}

export function selfTest() {
  let n = 0;
  const ok = (c, what) => { if (!c) { console.error('FAIL: ' + what); process.exit(1); } console.log('  ok ' + what); n++; };

  ok(tagFromUrl('https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/orion-desktop-v0.5.4/ORION-0.5.4-x64.exe') === 'orion-desktop-v0.5.4',
    'the tag is read out of a /gh path');
  ok(tagFromUrl('https://github.com/o/r/releases/download/eon-desktop-v1.12.21/EON-1.12.21-x64.exe') === 'eon-desktop-v1.12.21',
    'and out of a /releases/download path');
  ok(tagFromUrl('https://datum-dl.pages.dev/gh/o/r/tag-1.0.0/f.exe?token=abc') === 'tag-1.0.0',
    'a query string is not part of the path');
  ok(tagFromUrl('https://datum-dl.pages.dev/latest/orion/windows') === '',
    'a route that did not redirect yields no tag, rather than reading the product name as one');
  ok(tagFromUrl('') === '', 'an empty url yields no tag rather than throwing');
  /* The case that made the window check wrong: the two routes name the same tag through two different
     doors, and a reader that knows only one door reports them as different. This fixture is the run. */
  const v = 'https://github.com/aethongroup/aethon-desktop/releases/download/orion-android-v0.5.1/ORION-Android-0.5.1-release.apk';
  const l = 'https://datum-dl.pages.dev/gh/aethongroup/aethon-desktop/orion-android-v0.5.1/ORION-Android-0.5.1-release.apk';
  ok(doorOf(v) === 'github' && doorOf(l) === 'gh', 'the two doors are named as what they are');
  ok(tagFromUrl(v) === tagFromUrl(l) && tagFromUrl(v) === 'orion-android-v0.5.1',
    'a GitHub release URL and our /gh door reduce to the same tag (run 48982892277)');
  ok(tagFromUrl(l.replace('v0.5.1', 'v0.5.0')) !== tagFromUrl(v),
    'and a different tag through the door does not reduce to the same one');
  ok(doorOf('https://example.invalid/somewhere/tag-1.0.0/f.exe') === 'other' && tagFromUrl('https://example.invalid/somewhere/tag-1.0.0/f.exe') === 'tag-1.0.0',
    'a third shape keeps its own segment and is marked other, so a row can say it did not come through a door');
  ok(tagFromUrl('https://example.invalid/opaque') === '',
    'and an address with no path segment to read yields no tag rather than a made-up one');
  ok(tagFromUrl('https://datum-dl.pages.dev/gh/a/b') === '', 'a /gh address too short to hold a tag yields none');

  console.log(`\ntag-from-url self-test: ${n} checks passed, and every shape a route can answer in is reachable from a fixture`);
}

/* Only when this file is the program, not when a check imports the reader: a module that runs its own
   self-test on import exits the process under the importer, which is how the window check printed the
   tag fixtures and then stopped before its own. */
const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly && SELFTEST_FLAG) { selfTest(); process.exit(0); }
