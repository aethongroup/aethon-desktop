// The exemption rule, stated as cases: one event on one date, printed and not red, and a second change
// under the same tag is not covered.
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert';
import { loadEvents, classify, describeEvent } from './replaced-exemptions.mjs';

const dir = mkdtempSync(path.join(tmpdir(), 'replaced-exempt-'));
const file = path.join(dir, 'events.json');
const event = {
  product: 'hub', os: 'windows', tag: 'hub-v1.1.20', date: '2026-12-21',
  why: 'the publish step clobbered an existing tag; the upload refuses that since 18610fe85',
  was: { size: 100, sha256: 'a'.repeat(64) },
  now: { size: 120, sha256: 'b'.repeat(64) },
};
writeFileSync(file, JSON.stringify({ events: [event] }));
const events = loadEvents(file);
assert.equal(events.length, 1);

// 1. The recorded replacement is exempt and raises nothing.
{
  const r = classify([{ product: 'hub', os: 'windows', tag: 'hub-v1.1.20', was: event.was, now: event.now }], events);
  assert.equal(r.exempt.length, 1, 'the recorded event must be exempt');
  assert.equal(r.unexplained.length, 0, 'and must raise nothing');
  console.log('exempt  : the recorded bytes match the event');
}

// 2. A SECOND change under the same tag has different bytes, so it is not covered by the event.
{
  const second = { size: 130, sha256: 'c'.repeat(64) };
  const r = classify([{ product: 'hub', os: 'windows', tag: 'hub-v1.1.20', was: event.now, now: second }], events);
  assert.equal(r.exempt.length, 0, 'a second change must not match the first event');
  assert.equal(r.unexplained.length, 1, 'a second change must stay a finding');
  console.log('refused : a second change under the same tag is not exempt');
}

// 3. The same bytes under a different tag are a different event.
{
  const r = classify([{ product: 'hub', os: 'windows', tag: 'hub-v1.1.21', was: event.was, now: event.now }], events);
  assert.equal(r.unexplained.length, 1, 'the exemption is for an event, not for a product');
  console.log('refused : the same bytes under another tag are not exempt');
}

// 4. An entry that does not say what happened is refused rather than loaded as a silence.
{
  const bad = path.join(dir, 'bad.json');
  writeFileSync(bad, JSON.stringify({ events: [{ product: 'hub', os: 'windows', tag: 'hub-v1.1.20' }] }));
  assert.throws(() => loadEvents(bad), /must name product, os, tag, date, why, was and now/);
  console.log('refused : an entry without its facts does not load');
}

// 5. The printed line carries the facts, because the line is the only thing that keeps them visible.
{
  const line = describeEvent(event);
  assert.match(line, /hub\/windows hub-v1\.1\.20/);
  assert.match(line, /100 -> 120 bytes on 2026-12-21/);
  assert.match(line, /it will not change again/);
  assert.match(line, /clobbered an existing tag/);
  console.log('printed : ' + line.slice(0, 90) + '...');
}

rmSync(dir, { recursive: true, force: true });
console.log('PASS: a recorded replacement is printed and not graded, and a second change under the same tag stays a finding');
