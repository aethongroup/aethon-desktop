'use strict';
// Next calendar events. A calendar URL (ICS: Google, Outlook, iCloud all
// publish one) is read on an interval and reduced to the next few events.
// The shell can also push events in over the pipe, which wins.

const https = require('https');
const http = require('http');

function unfold(text) {
  return String(text).replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '');
}

function parseDate(value, params) {
  const v = String(value || '').trim();
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) {
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }
  const [, y, mo, d, h, mi, s, z] = m;
  if (z) return new Date(Date.UTC(+y, +mo - 1, +d, +(h || 0), +(mi || 0), +(s || 0)));
  return new Date(+y, +mo - 1, +d, +(h || 0), +(mi || 0), +(s || 0));
}

function parseICS(text) {
  const body = unfold(text);
  const lines = body.split('\n');
  const events = [];
  let cur = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (line === 'BEGIN:VEVENT') { cur = {}; continue; }
    if (line === 'END:VEVENT') { if (cur && cur.start) events.push(cur); cur = null; continue; }
    if (!cur) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const head = line.slice(0, i);
    const value = line.slice(i + 1);
    const [name, ...params] = head.split(';');
    if (name === 'SUMMARY') cur.title = value.replace(/\\,/g, ',').replace(/\\n/g, ' ');
    else if (name === 'LOCATION') cur.location = value;
    else if (name === 'DTSTART') cur.start = parseDate(value, params);
    else if (name === 'DTEND') cur.end = parseDate(value, params);
    else if (name === 'UID') cur.id = value;
  }
  return events;
}

function get(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 4) return reject(new Error('too many redirects'));
    const mod = url.startsWith('https:') ? https : http;
    const req = mod.get(url, { timeout: 15000, headers: { 'user-agent': 'LUCID-Island/1.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve(get(new URL(res.headers.location, url).toString(), redirects + 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('http ' + res.statusCode)); }
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (d) => { data += d; });
      res.on('end', () => resolve(data));
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

class Calendar {
  constructor({ getUrl, onEvents }) {
    this.getUrl = getUrl;
    this.onEvents = onEvents;
    this.timer = null;
    this.lastUrl = null;
  }

  async refresh() {
    const url = this.getUrl();
    if (!url) { this.onEvents([]); return; }
    try {
      const text = await get(url);
      const now = Date.now() - 5 * 60 * 1000;
      const events = parseICS(text)
        .filter((e) => e.start && (e.end || e.start).getTime() >= now)
        .sort((a, b) => a.start - b.start)
        .slice(0, 6)
        .map((e) => ({
          id: e.id || `${e.start.toISOString()}|${e.title || ''}`,
          title: e.title || 'Untitled',
          start: e.start.toISOString(),
          end: (e.end || e.start).toISOString(),
          location: e.location || '',
        }));
      this.lastUrl = url;
      this.onEvents(events);
    } catch (e) {
      if (process.env.LUCID_ISLAND_DEBUG) console.error('[calendar]', e.message);
      this.onEvents([]);
    }
  }

  start() {
    this.refresh();
    this.timer = setInterval(() => this.refresh(), 10 * 60 * 1000);
    if (this.timer.unref) this.timer.unref();
  }
  stop() { if (this.timer) clearInterval(this.timer); }
}

module.exports = Calendar;
module.exports.parseICS = parseICS;
