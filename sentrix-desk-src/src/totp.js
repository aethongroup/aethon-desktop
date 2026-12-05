'use strict';
// Time-based one-time passwords (RFC 6238, SHA-1, 6 digits, 30 s) for Google Authenticator, Authy, 1Password, Microsoft Authenticator...
const crypto = require('crypto');
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function b32encode(buf) { let bits = 0, v = 0, out = ''; for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5) { out += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } v &= (1 << bits) - 1; } if (bits) out += B32[(v << (5 - bits)) & 31]; return out; }
function b32decode(s) { let bits = 0, v = 0; const out = []; for (const c of String(s).toUpperCase().replace(/[=\s]/g, '')) { const i = B32.indexOf(c); if (i < 0) throw new Error('bad base32'); v = (v << 5) | i; bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } v &= (1 << bits) - 1; } return Buffer.from(out); }
function hotp(key, counter, digits = 6) {
  const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', key).update(b).digest(), o = h[19] & 15;
  return String((((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 10 ** digits).padStart(digits, '0');
}
const stepOf = (t = Date.now()) => Math.floor(t / 30000);
/** the time step the code belongs to (this one, the one before or after, for clock drift), or null. A step at or below lastStep was already used. */
function verify(secretB32, code, lastStep = 0, t = Date.now()) {
  if (!/^\d{6}$/.test(String(code))) return null;
  const key = b32decode(secretB32), want = Buffer.from(String(code));
  for (const d of [0, -1, 1]) { const s = stepOf(t) + d; if (s > lastStep && crypto.timingSafeEqual(Buffer.from(hotp(key, s)), want)) return s; }
  return null;
}
const newSecret = () => b32encode(crypto.randomBytes(20));
const uri = (email, secret, issuer = 'Sentrix') => `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
module.exports = { b32encode, b32decode, hotp, stepOf, verify, newSecret, uri };
