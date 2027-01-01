/* WHAT A FILL RECORD IS JUDGED BY, IN ONE PLACE, SO TWO WRITERS CANNOT DISAGREE ABOUT IT.

   The record at <product>/i18n-fill-record.json remembers what a fill filled and what it refused, so the
   next run does not pay for the same cells. It has two writers: the fill itself (i18n_route_fill.mjs) and
   the workflow's write-back steps, which stamp the commit the packs landed in. Measured 2026-12-31, run
   52964072673: the write-back stamped _landed_in and nothing else, and the record on main for prism was
   {"fr": {...}, "_landed_in": "1619b4f"} - a branch commit, short, that reaches main by squash or rebase
   and therefore never exists there. The next fill could not find it, refused the record, and paid for the
   same cells again - and under a closed cap it died before writing a digest, so the hole outlived several
   runs.

   So: a record carries the BYTES it describes (_packs_digest, a sha256 over the sorted pack names and their
   contents), and the commit is a note for a human, never the authority. The digest needs no history, so it
   answers the same in a shallow clone, a full one, or a tree with no .git at all, and a landing that really
   did change the bytes is still caught.

   This module has no side effects and imports nothing from the fill, so the workflow can use it without
   importing a program. */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/* THE RECORD CARRIES THE BYTES IT DESCRIBES. The commit stamp asks git whether the commit the record names is
   in this checkout, so the answer depended on how deep the clone was: the fill workflow checks out at
   fetch-depth 50, and once the commit a record names is older than that the record is refused and the run pays
   for every cell it already bought - the exact hole the record exists to close. A digest of the packs needs no
   history: it compares the bytes on disk with the bytes the record says it describes. */
export function packsDigest(dir) {
  const h = createHash('sha256');
  const files = readdirSync(dir).filter((f) => /\.json$/.test(f)).sort();
  for (const f of files) {
    const one = createHash('sha256').update(readFileSync(resolve(dir, f))).digest('hex');
    h.update(f + '\u0000' + one + '\n');
  }
  return 'sha256:' + h.digest('hex');
}

/* ONE STAMP, BOTH FIELDS, IN THE SAME WRITE. A record written here always carries the digest, so no caller can
   produce the shape that was refused on 31 Dec: a commit and no bytes. landed is kept whole - a short sha is a
   prefix that collides and reads as if it identified something - and it is written as a note beside the digest,
   not instead of it. */
export function stampRecord(prov, dir, landed) {
  const rec = prov && typeof prov === 'object' && !Array.isArray(prov) ? prov : {};
  rec._packs_digest = packsDigest(dir);
  if (landed) rec._landed_in = String(landed);
  return rec;
}
