'use strict';
// The contacts LUCID learns. When a name is not found, it asks once for the
// number, saves the mapping the moment he gives it, and the next "ابعت لسارة"
// works. Nothing here invents a number, guesses a near-match, or sends to a
// number he has not confirmed.
const path = require('path');

function digitsOf(s) { return String(s || '').replace(/[^\d]/g, ''); }

function validNumber(s) {
  const d = digitsOf(s);
  return d.length >= 8 && d.length <= 15 ? d : null;
}

function normName(s) {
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

class ContactStore {
  constructor(opts) {
    const o = opts || {};
    this.file = o.file || null;
    this.fs = o.fs || require('fs');
    this.entries = null;
  }

  async load() {
    if (this.entries) return this.entries;
    if (!this.file) { this.entries = []; return this.entries; }
    try {
      const raw = await this.fs.promises.readFile(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed && parsed.contacts) ? parsed.contacts : []);
      this.entries = list.filter((e) => e && e.name);
    } catch (e) {
      this.entries = [];
    }
    return this.entries;
  }

  async all() {
    return (await this.load()).slice();
  }

  // A taught mapping replaces the earlier one for the same name and leaves every
  // other entry alone. Written to a temp file first, so a crash cannot leave a
  // half-written contacts file behind.
  async learn(input) {
    const e = input || {};
    const name = String(e.name || '').trim();
    const phone = validNumber(e.phone);
    if (!name) throw new Error('contact_name_required');
    if (!phone) throw new Error('contact_number_invalid');
    const list = await this.load();
    const key = normName(name);
    const entry = {
      name,
      phone,
      channel: String(e.channel || 'whatsapp'),
      source: 'taught',
      taught_at: new Date().toISOString()
    };
    const next = list.filter((c) => normName(c.name) !== key);
    next.push(entry);
    this.entries = next;
    if (this.file) {
      const dir = path.dirname(this.file);
      try { await this.fs.promises.mkdir(dir, { recursive: true }); } catch (err) { /* it exists */ }
      const tmp = this.file + '.' + process.pid + '.tmp';
      await this.fs.promises.writeFile(tmp, JSON.stringify(next, null, 2), 'utf8');
      await this.fs.promises.rename(tmp, this.file);
    }
    return entry;
  }
}

module.exports = { ContactStore, validNumber, digitsOf, normName };
