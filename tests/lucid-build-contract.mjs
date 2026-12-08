#!/usr/bin/env node
/* The build contract: a build answer is a complete HTML document or it is a refusal.
 *
 * The defect this exists for: three Workers AI code models were tried, every error was swallowed,
 * and the request fell through to a text model that answered a build prompt with an outline -
 * "**Hero Section** * **Headline:" - which looks like a reply and is not a site. A chain that cannot
 * tell a document from an outline ships the outline. So the contract is checked in two places:
 * the validator itself, and the live endpoint, which must answer with either a document or the
 * visible "build is busy" refusal, never with an outline.
 *
 * Usage:
 *   node tests/lucid-build-contract.mjs                 # local validator only
 *   node tests/lucid-build-contract.mjs --live          # also ask the deployed site for a real build
 */
import { readFileSync } from 'node:fs';

const live = process.argv.includes('--live');
const BASE = (process.argv.find(a => a.startsWith('--base=')) || '--base=https://lucid-aethon.pages.dev').split('=')[1];

/* the validator, taken from the worker so the test cannot drift from the code it guards */
const src = readFileSync('lucid-web/_worker.js', 'utf8');
const m = src.match(/const isHtmlDoc = \(t\) => \{[\s\S]*?\n\};/);
if (!m) { console.log('FAIL: isHtmlDoc is not in the worker any more'); process.exit(1); }
const isHtmlDoc = new Function('return (' + m[0].replace(/^const isHtmlDoc = /, '').replace(/;$/, '') + ')')();

const cases = [
  ['an outline is not a document', '**[Hero Section]**\n* **Headline: Fresh coffee**\n* **Subline: beans**\n', false],
  ['a short snippet is not a document', '<!DOCTYPE html><html><body>hi</body></html>', false],
  ['a real document is a document', '<!DOCTYPE html><html><head><title>t</title></head><body>' + '<section>x</section>'.repeat(40) + '</body></html>', true],
  ['a fragment without <html> is not a document', '<div>' + '<p>text</p>'.repeat(80) + '</div>', false]
];
let bad = 0;
for (const [name, input, want] of cases) {
  const got = isHtmlDoc(input);
  console.log((got === want ? 'ok   ' : 'FAIL ') + name + ' -> ' + got + ' (expected ' + want + ')');
  if (got !== want) bad++;
}
if (bad) { console.log('\nFAIL: ' + bad + ' validator case(s) wrong'); process.exit(1); }
console.log('PASS: the validator separates a document from an outline');

if (!live) process.exit(0);

const t0 = Date.now();
const r = await fetch(BASE + '/api/chat', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ messages: [{ role: 'user', content: 'make me a landing page for a coffee shop' }] })
});
const raw = await r.text();
const busy = r.headers.get('x-lucid-build') === 'unavailable';
let text = raw;
if ((r.headers.get('content-type') || '').includes('event-stream')) {
  text = raw.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim())
    .filter(l => l && l !== '[DONE]').map(l => { try { return JSON.parse(l).choices[0].delta.content || ''; } catch (e) { return ''; } }).join('');
} else {
  try { text = JSON.parse(raw).choices[0].message.content || ''; } catch (e) {}
}
const served = r.headers.get('x-lucid-source') || '?';
const doc = isHtmlDoc(text);
console.log('live build: status ' + r.status + ', served by ' + served + ', ' + text.length + ' chars, '
  + (busy ? 'refused visibly' : doc ? 'complete document' : 'NOT A DOCUMENT') + ', ' + (Date.now() - t0) + 'ms');
if (busy) { console.log('PASS: the build refused visibly instead of shipping an outline'); process.exit(0); }
if (doc) { console.log('PASS: the build returned a complete HTML document'); process.exit(0); }
console.log('FAIL: a build request answered with something that is not a document:\n' + text.slice(0, 300));
process.exit(1);
