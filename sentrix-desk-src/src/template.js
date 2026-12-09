'use strict';
// {{path.to.value}} templating. A string that is exactly one expression keeps the raw value type.
const BLOCKED = new Set(['__proto__', 'constructor', 'prototype']);
const ONE = /^\{\{\s*([^{}]+?)\s*\}\}$/;
const ANY = /\{\{\s*([^{}]+?)\s*\}\}/g;

function parsePath(p) {
  const out = [];
  for (const part of String(p).trim().split('.')) {
    const m = part.match(/^([^\[\]]*)((?:\[\d+\])*)$/);
    if (!m) return null;
    if (m[1]) out.push(m[1]);
    for (const idx of m[2].matchAll(/\[(\d+)\]/g)) out.push(Number(idx[1]));
  }
  return out;
}

function get(obj, path) {
  const parts = parsePath(path);
  if (!parts) return undefined;
  let cur = obj;
  for (const k of parts) {
    if (cur === null || cur === undefined) return undefined;
    if (typeof k === 'string' && BLOCKED.has(k)) return undefined;
    if (typeof cur !== 'object') return undefined;
    if (!Object.prototype.hasOwnProperty.call(cur, k)) return undefined;
    cur = cur[k];
  }
  return cur;
}

function stringify(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function render(value, ctx) {
  if (typeof value === 'string') {
    const one = value.match(ONE);
    if (one) return get(ctx, one[1]);
    return value.replace(ANY, (_, p) => stringify(get(ctx, p)));
  }
  if (Array.isArray(value)) return value.map((v) => render(v, ctx));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (BLOCKED.has(k)) continue;
      out[k] = render(v, ctx);
    }
    return out;
  }
  return value;
}

module.exports = { render, get, stringify };
