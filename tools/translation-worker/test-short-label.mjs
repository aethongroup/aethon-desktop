// The short-label path, tested against the shipped predicate. It exists because a single-word label
// does not round-trip: the gate refuses correct translations of "Video" and "Lineage" forever.
// The boundary is the owner's: source two words or fewer AND answer three words or fewer.
import { shortLabel } from './worker.js';

const cases = [
  ['Video', 'Vídeo', true],
  ['Lineage', 'Descendencia', true],
  ['Storage full', 'Stokado plena', true],
  ['Sign out', 'Odjava', true],
  // longer than a label: the back-translation gate keeps its full force
  ['Sign out everywhere now', 'Odjava', false],
  ['A squad is a team of ACTIVE entities.', 'Eskadro estas teamo de AKTIVAJ unuoj.', false],
  ['Delete every message from this device permanently', 'Forigi', false],
];

let bad = 0;
for (const [src, out, want] of cases) {
  const got = shortLabel(src, out);
  const ok = got === want;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${JSON.stringify(src)} -> ${JSON.stringify(out)} : ${got}${ok ? '' : ` (expected ${want})`}`);
}
console.log(bad ? `VERDICT FAIL [short label]: ${bad}` : 'VERDICT PASS [short label]: labels take the path, sentences do not');
process.exit(bad ? 1 : 0);
