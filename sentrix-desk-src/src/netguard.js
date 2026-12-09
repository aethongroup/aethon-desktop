'use strict';
// Blocks requests to private / loopback / link-local hosts unless allowPrivate is set.
// Hostname based only: it does not defend against DNS rebinding. Put the engine behind an egress proxy for hard isolation.
function isPrivateHost(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h.endsWith('.local')) return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  if (h.includes(':')) return h === '::1' || h === '::' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80') || h.startsWith('::ffff:');
  return false;
}

function checkUrl(urlStr, allowPrivate) {
  let u;
  try { u = new URL(urlStr); } catch { const e = new Error(`invalid URL`); e.retryable = false; throw e; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') { const e = new Error('only http and https URLs are allowed'); e.retryable = false; throw e; }
  if (!allowPrivate && isPrivateHost(u.hostname)) { const e = new Error(`blocked: ${u.hostname} is a private address (set SENTRIX_ALLOW_PRIVATE=1 to allow)`); e.retryable = false; throw e; }
  return u;
}
module.exports = { isPrivateHost, checkUrl };
