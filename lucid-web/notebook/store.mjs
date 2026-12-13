/* Keeping the corpus across a reload.
 *
 * A student loads a term's lectures, not one afternoon's. Before this module the corpus lived in the
 * page's memory: a refresh emptied it, which makes the notebook a demonstration of a tool rather than a
 * tool. What is stored is the person's own files, in the browser, under the same storage the app already
 * uses for its local state - nothing is sent anywhere, and nothing here touches the model.
 *
 * What it does not do, said here so nobody assumes it: it does not make room by throwing away a file the
 * person loaded. When the store is full the newest files are kept up to the budget and the ones that did
 * not fit are named, because a notebook that silently forgets half a lecture is worse than one that says
 * which half it could not keep.
 *
 * Pure functions on strings, so the behaviour can be tested in node without a browser.
 */

export const KEY = 'lucid.notebook.v1';

/* localStorage holds roughly 5 million UTF-16 characters across everything the origin stores. Two million
 * for the notebook leaves room for the app's own keys and stays well inside the limit; a lecture's text is
 * tens of thousands of characters, so this is a term's worth of notes rather than a single file. */
export const BUDGET = 2000000;

const clean = (s) => (typeof s === 'string' ? s : '');

/* Read back what was stored. Anything unreadable is treated as an empty store rather than a crash: a
 * browser that hands back half a value should lose the notebook, not the page. */
export function parse(raw) {
  if (!raw) return [];
  let doc;
  try {
    doc = JSON.parse(raw);
  } catch (e) {
    return [];
  }
  const list = Array.isArray(doc) ? doc : Array.isArray(doc && doc.docs) ? doc.docs : [];
  const out = [];
  for (const d of list) {
    if (!d || typeof d.name !== 'string' || !d.name.trim() || typeof d.text !== 'string' || !d.text.length) continue;
    const entry = { name: d.name, text: d.text };
    /* A PDF's page map is what lets a citation name a page. Kept only when it is a list of pairs, because
     * a page number that is not the document's own is worse than no page number. */
    if (Array.isArray(d.pages) && d.pages.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number'))) {
      entry.pages = d.pages;
    }
    out.push(entry);
  }
  return out;
}

/* Write the list out, newest kept first, up to the budget. Returns the JSON to store and the names that
 * did not fit, so the panel can say which ones rather than pretend they are there. */
export function serialize(sources, budget = BUDGET) {
  const list = Array.isArray(sources) ? sources.filter((s) => s && typeof s.name === 'string' && typeof s.text === 'string' && s.text.length) : [];
  const kept = [];
  const dropped = [];
  let used = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const d = list[i];
    /* The name and its quoting cost characters too; counting only the text would let the JSON exceed the
     * budget by a little for every file. */
    const cost = d.text.length + d.name.length + 40;
    if (used + cost > budget) { dropped.unshift(d.name); continue; }
    used += cost;
    const entry = { name: d.name, text: d.text };
    if (Array.isArray(d.pages) && d.pages.length) entry.pages = d.pages;
    kept.unshift(entry);
  }
  return { json: JSON.stringify({ v: 1, docs: kept }), kept: kept.map((d) => d.name), dropped };
}

/* One document, from a stored entry to the shape addDocument() takes. The id is derived the same way the
 * panel derives it when a file is added, so a citation restored after a reload names the same passage it
 * named before. */
export function toDoc(entry) {
  const text = clean(entry && entry.text);
  const name = clean(entry && entry.name);
  const doc = { id: name + ':' + text.length, name, text };
  if (entry && Array.isArray(entry.pages) && entry.pages.length) doc.pages = entry.pages;
  return doc;
}
