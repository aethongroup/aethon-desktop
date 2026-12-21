// Which replaced assets are a recorded fact and which are a defect.
//
// The rule is that a new build gets a new name: replacing the bytes under an existing tag makes every
// hash anyone recorded against it wrong. derive-downloads --strict-replaced refuses on any replacement,
// and that refusal is right. But a replacement that has already happened is a historical fact nobody can
// undo, and a gate that stays red about a finished event is how people learn to read past red.
//
// So an event can be recorded here, and the rules are the ones every exemption in this tree follows:
//  - it names itself: product, os, tag, the date, the exact bytes before and after, and why;
//  - it prints on every run, whether or not the comparison raises it, so the fact stays visible;
//  - it does not colour the run;
//  - it covers ONE event on ONE date. A second change under the same tag has different bytes, so it
//    matches nothing here and stays red. The exemption is for an event, not for a tag.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_FILE = join(HERE, 'replaced-asset-events.json');

export function loadEvents(file = DEFAULT_FILE) {
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const events = Array.isArray(doc.events) ? doc.events : [];
  for (const e of events) {
    if (!e.product || !e.tag || !e.os || !e.date || !e.why || !e.now || !e.was) {
      throw new Error('replaced-asset-events: an entry must name product, os, tag, date, why, was and now - got ' + JSON.stringify(e));
    }
  }
  return events;
}

/* A replacement matches an event only on the exact bytes that event recorded as "now". Same product, tag
   and os with different bytes is a second change, and a second change is not exempt. */
export function classify(replaced, events) {
  const exempt = [];
  const unexplained = [];
  for (const r of replaced) {
    const e = events.find((x) => x.product === r.product && x.tag === r.tag && x.os === r.os
      && x.now.size === r.now.size && x.now.sha256 === r.now.sha256);
    if (e) exempt.push({ ...r, event: e });
    else unexplained.push({ ...r, event: null });
  }
  return { exempt, unexplained };
}

export function describeEvent(e) {
  return `${e.product}/${e.os} ${e.tag}: ${e.was.size} -> ${e.now.size} bytes on ${e.date}, and it will not change again - ${e.why}`;
}
