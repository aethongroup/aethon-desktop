#!/usr/bin/env node
/* A DECLARATION THAT WITHHOLDS A LIVE RELEASE IS A RED, AND IT LIVES HERE, NOT IN THE GENERATION.

   The generation overrides a stale declaration and publishes the build (derive-downloads.mjs, declarationVerdict),
   because one stale row in a JSON file must not freeze twenty products' documents. That leaves the file itself
   still wrong, and nothing in the publish path can say so without stopping it. So the red lives here, on its own
   schedule, where a person sees it and edits the file.

   What it reads is the document's own record, not a re-derivation: stale_declarations names the product, the cell,
   the declaration's reason verbatim, its source, and the release that contradicted it. unchecked_declarations names
   the cells whose declaration rests on a source the generation cannot read - visible here beside the stale ones,
   and not a red, because a source of another shape is a gap in our own record rather than a wrong page.

   Exit: 0 nothing stale (unchecked cells may still be listed), 1 a stale declaration exists, 3 the document could
   not be read - an inability to look is never a pass. */
import { readFileSync } from 'node:fs';

const SITE = process.env.SITE || 'https://datum-dl.pages.dev';
const arg = (n, d) => {
  const i = process.argv.indexOf('--' + n);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d;
};
const FILE = arg('feed', null);

async function doc() {
  if (FILE) return JSON.parse(readFileSync(FILE, 'utf8'));
  const res = await fetch(`${SITE}/versions.json?cb=${Date.now()}`, { headers: { 'user-agent': 'datum-ci' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function report(d) {
  const stale = Array.isArray(d.stale_declarations) ? d.stale_declarations : [];
  const unchecked = Array.isArray(d.unchecked_declarations) ? d.unchecked_declarations : [];
  console.log(`document generated ${d.generated || 'unstated'}: ${stale.length} stale declaration(s), ${unchecked.length} unchecked`);
  for (const s of unchecked) {
    console.log(`  unchecked ${s.product}/${s.platform}: the declaration stands on ${s.source_shape || 'a source we cannot read'} (${s.reason_source}) - not a red, and not verified either`);
  }
  for (const s of stale) {
    const r = s.release || {};
    console.log(`  STALE ${s.product}/${s.platform}: the declaration says "${s.declaration_reason}" (${s.reason_source}) and that route answers a build: ${r.tag || 'an unstated tag'} published ${r.published || 'an unstated time'}. The build is being published and the declaration should be deleted.`);
  }
  if (stale.length) {
    console.error(`::error title=${stale.length} stale availability declaration(s)::${stale.map((s) => s.product + '/' + s.platform).join(', ')} withhold releases that exist. The feed publishes the builds; delete the declarations.`);
    return 1;
  }
  return 0;
}

const d = await doc().catch((e) => {
  console.error(`COULD-NOT-RUN: the feed document could not be read (${e.message}), so nothing is claimed about any declaration.`);
  process.exit(3);
});
process.exit(report(d));
