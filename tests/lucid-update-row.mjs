/* The desktop sidebar's update row, checked against the shipped file rather than against a copy of its
   rules. Three things have to hold, and each one is a way this could lie to a person:
     1 the download panel does not paint inside the desktop shell (the defect that started this)
     2 "current" renders the version the updater reported, not a sentence of its own
     3 a check nobody could answer renders the failure sentence, and a check nobody ran renders nothing
   A source-level test cannot prove the pixels; the three-state dmg proof does that. What it can prove is
   that the branch which would show good news without an answer does not exist. */
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../lucid-web/lucid-extras.js', import.meta.url), 'utf8');
let fails = 0;
const ok = (cond, name, detail) => { if (cond) console.log('ok   ' + name); else { fails += 1; console.log('FAIL ' + name + (detail ? ' -> ' + detail : '')); } };

/* 1. the download IIFE returns early for the desktop bridge, beside the native one */
const dl = src.indexOf('Download button (web only)');
const body = src.slice(dl, dl + 3000);
ok(/if \(window\.LucidNative && window\.LucidNative\.isNative\) return;/.test(body), 'the download panel still skips the native wrapper');
ok(/if \(window\.aethonDesktop && window\.aethonDesktop\.update\) return;/.test(body), 'and it now skips the desktop shell, so it cannot invite a person to download the app they are in');

/* 2 and 3. the update row's three answers, read out of the shipped mapping */
const row = src.slice(src.indexOf('The update row (desktop only)'));
ok(/st === 'current'/.test(row), 'the row has a current branch');
ok(/tt\('Version'\) \+ ' ' \+ \(\(s && s\.current\) \|\| ''\)/.test(row), 'current renders the version the updater reported rather than a claim that it is the newest');
ok(!/tt\('Up to date'\)/.test(row), 'the row invents no "up to date" sentence that ninety-six packs would have to translate');
ok(/st === 'unknown' \|\| st === 'error'/.test(row) && /Could not check for updates\./.test(row), 'a check that could not be answered renders the failure sentence, not good news');
/* A stale document is the service answering with something old, which is not the same failure as a network that
   did not answer - and the row must say which one happened. */
ok(/s\.errorKind === 'stale'/.test(row) && /answering with old information/.test(row), 'a stale document renders the old-information sentence rather than the network failure one');
ok(row.indexOf("errorKind === 'stale'") < row.indexOf("Could not check for updates."), 'and the stale branch is read before the generic one, so it cannot be swallowed by it');
ok(/return null;/.test(row), 'every other status (checking, idle, not yet asked) returns no text');
ok(/if \(!l\) \{ row\.hidden = true;/.test(row), 'and no text means the row is hidden, so a check nobody ran shows nothing');
ok(/b\.hidden = true/.test(row), 'the row starts hidden, before any state has arrived');
ok(/insertBefore\(b, dl\)/.test(row), 'it takes the slot the download panel used to occupy');

if (fails) { console.log('\nFAIL: ' + fails + ' check(s)'); process.exit(1); }
console.log('\nPASS: the update row cannot show good news it was not told');
