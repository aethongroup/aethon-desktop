'use strict';
// Name -> real contact. LUCID has no address book on Windows today, so the
// store is injected. Ambiguity must stop the task, never pick a winner.

function norm(s) {
  return String(s || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '') // harakat + tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function resolve(name, contacts) {
  const q = norm(name);
  if (!q) return { status: 'none', reason: 'empty' };
  const list = Array.isArray(contacts) ? contacts : [];
  const exact = list.filter((c) => norm(c.name) === q || (c.aliases || []).some((a) => norm(a) === q));
  if (exact.length === 1) return { status: 'ok', contact: exact[0] };
  if (exact.length > 1) return { status: 'ambiguous', matches: exact };
  const partial = list.filter((c) => norm(c.name).includes(q) || q.includes(norm(c.name)));
  if (partial.length === 1) return { status: 'ok', contact: partial[0], matched: 'partial' };
  if (partial.length > 1) return { status: 'ambiguous', matches: partial };
  return { status: 'none' };
}

// Highest-priority source first. A name he taught LUCID wins over an imported
// entry with the same name, because his confirmation is the strongest evidence
// there is about who "سارة" is.
function mergeSources(lists) {
  const out = [];
  const seen = new Set();
  for (const list of lists || []) {
    for (const c of (list || [])) {
      if (!c || !c.name) continue;
      const k = norm(c.name);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      out.push(c);
    }
  }
  return out;
}

module.exports = { resolve, norm, mergeSources };
