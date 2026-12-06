#!/usr/bin/env node
'use strict';
// After deploying, check from outside that the public setup is safe:
//   node scripts/check-deploy.js https://app.example.com [API_KEY] [--insecure]
const tls = require('tls');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--')), insecure = process.argv.includes('--insecure');
const base = (args[0] || '').replace(/\/+$/, ''), key = args[1] || '';
if (!/^https?:\/\/[^/]+$/.test(base)) { console.error('usage: node scripts/check-deploy.js https://your-domain [API_KEY] [--insecure]'); process.exit(2); }
if (insecure) process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const url = new URL(base); let bad = 0;
const out = (lvl, msg) => { if (lvl === 'FAIL') bad++; console.log(`${lvl.padEnd(4)} ${msg}`); };
const get = (p, init = {}) => fetch(base + p, { redirect: 'manual', signal: AbortSignal.timeout(10000), ...init });

(async () => {
  out(url.protocol === 'https:' ? 'PASS' : 'FAIL', url.protocol === 'https:' ? 'address uses https' : 'address is not https');
  let r;
  try { r = await get('/health'); out(r.ok ? 'PASS' : 'FAIL', `/health answers (${r.status}); ${url.protocol === 'https:' ? (insecure ? 'certificate not checked (--insecure)' : 'the certificate is trusted') : 'plain http'}`); }
  catch (e) { out('FAIL', `cannot reach ${base}: ${(e.cause && e.cause.message) || e.message}`); process.exit(1); }
  const h = (n) => r.headers.get(n);
  out(h('strict-transport-security') ? 'PASS' : 'FAIL', 'HSTS header (browsers will insist on https)');
  out(h('x-content-type-options') === 'nosniff' && h('x-frame-options') ? 'PASS' : 'FAIL', 'security headers (nosniff, frame protection)');
  out(!h('server') ? 'PASS' : 'WARN', h('server') ? `server header reveals "${h('server')}"` : 'no Server header');
  if (url.protocol === 'https:') {
    try { const x = await fetch(`http://${url.host}/health`, { redirect: 'manual', signal: AbortSignal.timeout(8000) }); out([301, 302, 307, 308].includes(x.status) && String(x.headers.get('location')).startsWith('https://') ? 'PASS' : 'FAIL', `http redirects to https (status ${x.status})`); }
    catch { out('WARN', 'port 80 is closed: the certificate renewal and http links may fail'); }
    await new Promise((ok) => { const s = tls.connect({ host: url.hostname, port: Number(url.port) || 443, servername: url.hostname, rejectUnauthorized: false }, () => { const c = s.getPeerCertificate(), days = Math.floor((new Date(c.valid_to) - Date.now()) / 86400000); out(days > 14 ? 'PASS' : days > 0 ? 'WARN' : 'FAIL', `certificate valid for ${days} more days`); s.end(); ok(); }); s.on('error', () => { out('WARN', 'could not read the certificate'); ok(); }); });
  }
  r = await get('/api/workflows'); out(r.status === 401 ? 'PASS' : 'FAIL', `API is closed to anonymous callers (${r.status})`);
  const st = await (await get('/api/auth-status')).json();
  if (!st.usersEnabled) out(st.apiKeyRequired ? 'WARN' : 'FAIL', st.apiKeyRequired ? 'no admin account yet: open the site, enter the API key and create the admin now' : 'no admin account and NO API key: anyone can take over this server');
  else out('PASS', 'an admin account exists');
  if (key) {
    r = await get('/api/workflows', { headers: { authorization: 'Bearer ' + key } }); out(r.status === 200 ? 'PASS' : 'FAIL', `the API key works (${r.status})`);
    r = await get('/api/workflows', { headers: { authorization: 'Bearer wrong-' + key } }); out(r.status === 401 ? 'PASS' : 'FAIL', `a wrong key is refused (${r.status})`);
    if (key.length < 24) out('WARN', 'the API key is short; use openssl rand -hex 32');
  }
  r = await get('/hooks/none/x', { method: 'POST' }); out(r.status === 404 && (r.headers.get('content-type') || '').includes('json') ? 'PASS' : 'FAIL', `webhook URLs reach Sentrix (${r.status})`);
  r = await get('/billing/stripe-webhook', { method: 'POST', body: '{}' }); out(r.status === 400 ? 'PASS' : 'FAIL', `unsigned Stripe webhooks are refused (${r.status})`);
  r = await get('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'x'.repeat(2 * 1024 * 1024) }).catch(() => ({ status: 0 })); out(r.status === 413 ? 'PASS' : 'WARN', `oversized request is refused (${r.status})`);
  console.log(bad ? `\n${bad} problem(s) to fix.` : '\nAll checks passed.'); process.exit(bad ? 1 : 0);
})();
