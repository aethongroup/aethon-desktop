'use strict';
const { checkUrl } = require('../netguard');
const MAX_BODY = 1024 * 1024;

async function guardedFetch(url, init, { signal, allowPrivate }) {
  checkUrl(url, allowPrivate);
  const res = await fetch(url, { ...init, signal, redirect: 'manual' }); // redirects are not followed (they could point at private hosts)
  const reader = res.body && res.body.getReader ? res.body.getReader() : null;
  let size = 0; const chunks = [];
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BODY) { try { await reader.cancel(); } catch {} const e = new Error('response body larger than 1 MB'); e.retryable = false; throw e; }
      chunks.push(value);
    }
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return { res, text };
}

function parseBody(res, text) {
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('json') && text) { try { return JSON.parse(text); } catch { /* fall through */ } }
  return text;
}

function statusError(status, body) {
  const e = new Error(`HTTP ${status}`);
  e.retryable = status >= 500 || status === 429 || status === 408;
  e.output = { status, body };
  return e;
}

module.exports = {
  type: 'http.request',
  validate(p) {
    const e = [];
    if (!p.url || typeof p.url !== 'string') e.push('params.url is required');
    if (p.method && !/^(GET|POST|PUT|PATCH|DELETE|HEAD)$/i.test(p.method)) e.push('params.method must be GET, POST, PUT, PATCH, DELETE or HEAD');
    return e;
  },
  async run(p, ctx, { signal, allowPrivate }) {
    const method = (p.method || 'GET').toUpperCase();
    const headers = { ...(p.headers || {}) };
    let body;
    if (p.body !== undefined && method !== 'GET' && method !== 'HEAD') {
      if (typeof p.body === 'string') body = p.body;
      else { body = JSON.stringify(p.body); if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) headers['content-type'] = 'application/json'; }
    }
    const { res, text } = await guardedFetch(p.url, { method, headers, body }, { signal, allowPrivate });
    const out = { status: res.status, ok: res.ok, body: parseBody(res, text) };
    if (!res.ok && p.failOnError !== false) throw statusError(res.status, out.body);
    return { output: out };
  },
  guardedFetch, parseBody, statusError,
};
