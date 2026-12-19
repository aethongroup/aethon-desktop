#!/usr/bin/env node
/* Copy the app tree's locale packs into the site's, so there is one source and not two.
 *
 * WHY A SCRIPT AND NOT A LINE IN build.mjs: the build derives the site's id from its COMMIT and refuses a tree that is
 * not its commit ("this tree is not its commit ... so it cannot carry that commit's id"). A step inside the build that
 * writes public/i18n/*.json makes the tree dirty at the moment the id is derived, so the build refuses itself. The packs
 * are therefore synced as their own step, committed, and the build runs on the committed result - which is also what the
 * deploy publishes, since it refuses bytes that are not in a commit.
 *
 * WHY THE DESK IS THE SOURCE: it is the tree the app runs, and it is the one that was ahead - public/i18n/hy.json had
 * 1155 keys against the desk's 1156, and nine key-instances were missing across eight locales. NOBODY HAS READ THESE
 * PACKS: the language lane is working REDLINE's table, not CORTEX's. This makes one copy instead of two; it does not
 * make the content checked.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const desk = path.join(here, '..', '..', 'desk-src', 'app', 'i18n');
const site = path.join(here, '..', 'public', 'i18n');
if (!existsSync(desk)) { console.error(`COULD-NOT-RUN: no app i18n tree at ${desk}`); process.exit(3); }
let copied = 0;
const changed = [];
for (const f of readdirSync(desk)) {
  if (!f.endsWith('.json')) continue;
  const body = readFileSync(path.join(desk, f));
  const to = path.join(site, f);
  let same = false;
  try { same = readFileSync(to).equals(body); } catch { same = false; }
  if (!same) { writeFileSync(to, body); copied++; changed.push(f); }
}
console.log(`locale packs: ${copied} file(s) taken from cortex/desk-src/app/i18n${copied ? ' - ' + changed.join(', ') : ' - the site already matched'}`);
