'use strict';
// What Windows itself knows. The People app and Outlook populate the WinRT
// contact store; a desktop app can read it with AllContactsReadOnly. On a fresh
// machine it is empty, which is a real answer, not a failure.
const ps = require('./ps');

function toEntries(raw) {
  const out = [];
  for (const c of (raw || [])) {
    const name = String((c && c.name) || '').trim();
    if (!name) continue;
    const phones = (c.phones || []).map((p) => String(p || '')).filter(Boolean);
    const emails = (c.emails || []).map((e) => String(e || '')).filter(Boolean);
    if (phones.length) out.push({ name, phone: phones[0], phones, channel: 'whatsapp', source: 'windows_contacts' });
    else if (emails.length) out.push({ name, email: emails[0], emails, channel: 'email', source: 'windows_contacts' });
    else out.push({ name, channel: null, source: 'windows_contacts' });
  }
  return out;
}

async function list(opts) {
  const o = opts || {};
  const r = await ps.run('contacts.ps1', { Mode: 'list' }, { timeoutMs: o.timeoutMs || 30000 });
  if (!r || r.ok === false) {
    return { ok: false, reason: (r && r.reason) || 'contacts_unavailable', error: (r && r.error) || null, contacts: [] };
  }
  return { ok: true, count: Number(r.count || 0), contacts: toEntries(r.contacts) };
}

module.exports = { list, toEntries };
