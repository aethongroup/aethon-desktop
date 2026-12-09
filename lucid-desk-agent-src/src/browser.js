'use strict';
// Driving a real browser the way a person does: open a URL, read the page from
// the accessibility tree, press a control by its name. Nothing here guesses
// pixels: if the page does not expose a control by that name, the step stops and
// says so instead of clicking somewhere near it.

const SCHEMES = ['http:', 'https:'];

function validateUrl(raw, opts) {
  const o = opts || {};
  let s = String(raw || '').trim();
  if (!s) return { ok: false, reason: 'empty_url' };
  // "google.com" is what a person types, so a missing scheme becomes https
  // rather than a refusal.
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch (e) { return { ok: false, reason: 'bad_url' }; }
  const allowed = o.allowFile ? SCHEMES.concat(['file:']) : SCHEMES;
  if (allowed.indexOf(u.protocol) < 0) {
    return { ok: false, reason: 'scheme_not_allowed', scheme: u.protocol };
  }
  return { ok: true, url: u.toString(), host: u.host || u.pathname, protocol: u.protocol };
}

function norm(s) {
  return String(s || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const TEXT_CONTROLS = ['Text', 'Document', 'Paragraph', 'Link', 'Hyperlink', 'Button', 'Heading', 'ListItem', 'Edit', 'Tab', 'TabItem', 'MenuItem', 'CheckBox', 'Image'];

// A control is a candidate only if it has a name to match on. Exact first, then
// prefix, then substring, and anything ambiguous stops the step: pressing the
// wrong control on a page can be a purchase.
function findElement(elements, query) {
  const q = norm(query);
  if (!q) return { status: 'none', reason: 'empty_query' };
  const pool = (elements || []).filter((e) => e && e.name);
  const tiers = [
    ['exact', pool.filter((e) => norm(e.name) === q)],
    ['starts_with', pool.filter((e) => norm(e.name).startsWith(q))],
    ['contains', pool.filter((e) => norm(e.name).includes(q))]
  ];
  for (const tier of tiers) {
    const how = tier[0];
    const hits = tier[1];
    if (hits.length === 1) {
      const el = hits[0];
      const sameName = pool.filter((e) => e.name === el.name);
      return { status: 'ok', element: el, how, index: Math.max(0, sameName.indexOf(el)) };
    }
    if (hits.length > 1) {
      return { status: 'ambiguous', how, matches: hits.slice(0, 8), count: hits.length };
    }
  }
  return { status: 'none' };
}

function readText(elements) {
  const lines = [];
  for (const e of (elements || [])) {
    if (!e || !e.name) continue;
    const type = String(e.controlType || '');
    if (type && TEXT_CONTROLS.indexOf(type) < 0) continue;
    const name = String(e.name).trim();
    if (!name) continue;
    if (lines[lines.length - 1] === name) continue;
    lines.push(name);
    if (lines.length >= 200) break;
  }
  return lines.join('\n');
}

module.exports = { validateUrl, findElement, readText, norm, SCHEMES, TEXT_CONTROLS };
