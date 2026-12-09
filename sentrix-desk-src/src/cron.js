'use strict';
// 5-field cron: minute hour day-of-month month day-of-week. Supports *, lists, ranges, steps, 0-7 weekday (7 = Sunday).
const RANGES = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]];

function parseField(src, [lo, hi]) {
  const set = new Set();
  for (const part of src.split(',')) {
    const m = part.match(/^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/);
    if (!m) throw new Error(`bad cron field "${src}"`);
    const step = m[2] ? Number(m[2]) : 1;
    if (step < 1) throw new Error(`bad cron step in "${src}"`);
    let a, b;
    if (m[1] === '*') { a = lo; b = hi; }
    else if (m[1].includes('-')) { [a, b] = m[1].split('-').map(Number); }
    else { a = Number(m[1]); b = m[2] ? hi : a; }
    if (a < lo || b > hi || a > b) throw new Error(`cron value out of range in "${src}"`);
    for (let v = a; v <= b; v += step) set.add(v);
  }
  return set;
}

function parse(expr) {
  const f = String(expr).trim().split(/\s+/);
  if (f.length !== 5) throw new Error('cron needs 5 fields: minute hour day-of-month month day-of-week');
  const [minute, hour, dom, month, dow] = f.map((x, i) => parseField(x, RANGES[i]));
  if (dow.has(7)) dow.add(0);
  return { minute, hour, dom, month, dow, domStar: f[2].startsWith('*'), dowStar: f[4].startsWith('*') };
}

const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
function parts(date, tz) {
  if (!tz || tz === 'UTC') {
    return { minute: date.getUTCMinutes(), hour: date.getUTCHours(), dom: date.getUTCDate(), month: date.getUTCMonth() + 1, dow: date.getUTCDay() };
  }
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', minute: 'numeric', hour: 'numeric', day: 'numeric', month: 'numeric', weekday: 'short' });
  const o = {};
  for (const p of f.formatToParts(date)) o[p.type] = p.value;
  return { minute: +o.minute, hour: +o.hour, dom: +o.day, month: +o.month, dow: WD[o.weekday] };
}

function matches(parsed, date, tz) {
  const p = parts(date, tz);
  if (!parsed.minute.has(p.minute) || !parsed.hour.has(p.hour) || !parsed.month.has(p.month)) return false;
  const d = parsed.dom.has(p.dom), w = parsed.dow.has(p.dow);
  if (parsed.domStar || parsed.dowStar) return d && w; // one side is "*": both must hold
  return d || w; // both restricted: either (standard cron)
}

module.exports = { parse, matches };
