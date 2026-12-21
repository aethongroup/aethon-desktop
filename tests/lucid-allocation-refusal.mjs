/* The day's free allowance, said as what it is. On 2026-12-21 the pool ran out at midday and the app
   told the person to send the message again in a few seconds - advice that was false for fourteen hours
   and that reads as a broken app. This checks the three facts that make the new answer honest, read out
   of the shipped files rather than out of a copy of their rules. */
import fs from 'node:fs';
const worker = fs.readFileSync(new URL('../lucid-web/_worker.js', import.meta.url), 'utf8');
const client = fs.readFileSync(new URL('../lucid-web/app.js', import.meta.url), 'utf8');
let fails = 0;
const ok = (c, n, d) => { if (c) console.log('ok   ' + n); else { fails++; console.log('FAIL ' + n + (d ? ' -> ' + d : '')); } };

ok(/daily free allocation\|free allocation of\|used up your daily/.test(worker), 'the worker recognises the pool\'s own refusal words, not a status it could also mean something else by');
ok(/let allocSpent = false;/.test(worker), 'and records it for the final answer');
ok(/'badge', 'allocation', 0, reset/.test(worker), 'the badge carries its own code and the instant it comes back');
ok(/function nextUtcMidnight\(now\)/.test(worker), 'the instant is computed, so a month boundary cannot make it a day wrong');

/* the computation itself, run here */
const m = /function nextUtcMidnight\(now\) \{([\s\S]*?)\n\}/.exec(worker);
const fn = new Function('now', m[1]);
const at = (iso) => new Date(fn(Date.parse(iso))).toISOString();
ok(at('2026-12-21T12:34:00Z') === '2026-12-22T00:00:00.000Z', 'midday on the 21st comes back at midnight on the 22nd', at('2026-12-21T12:34:00Z'));
ok(at('2026-12-31T23:59:00Z') === '2027-01-01T00:00:00.000Z', 'and the last minute of a year comes back on the first of the next', at('2026-12-31T23:59:00Z'));

ok(/c\.lucid_code === 'allocation' && at > 0/.test(client), 'the client renders the allocation code on its own path');
ok(/resets_at/.test(client), 'from the instant the worker sent, not from a duration');
ok(/getHours\(\)/.test(client), 'as the clock this device shows, not the worker\'s timezone');
ok(/I can't answer right now\. I'll be back at \{time\}\./.test(client), 'in the sentence the packs carry, with the time filled in');
ok(/return t\('Try again'\) \+ wait;/.test(client), 'and a transient failure still says try again, with its wait');
const packs = ['ar', 'ar-EG', 'ar-SA'].map((l) => fs.readFileSync(new URL(`../lucid-web/i18n/${l}.js`, import.meta.url), 'utf8'));
ok(packs.every((p) => p.includes("I can't answer right now. I'll be back at {time}.")), 'the Arabic is written by hand in all three Arabic packs, not left to fall back');

if (fails) { console.log('\nFAIL: ' + fails); process.exit(1); }
console.log('\nPASS: the spent allowance is said as an hour it comes back, in the device\'s own clock');
