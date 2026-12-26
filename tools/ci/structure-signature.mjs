#!/usr/bin/env node
/* THE STRUCTURAL SIGNATURE OF A DESIGN ROUND.
 *
 * Ten directions that turn out to be three is a round wasted: he has said twice that options must be genuinely
 * different directions, not variations, and the ORBIT round reached main with two pairs that were the same idea at a
 * different radius - found by eye, after the pictures were made. This is the unit that should have caught it.
 *
 * A direction's signature is the shape of what it renders: tag.class with its children in order. Two rules make it
 * structural rather than cosmetic:
 *   - an element whose children are only text is CONTENT, not structure, so it collapses to '#'. A card with one more
 *     paragraph is the same skeleton - that is the variation a person actually makes.
 *   - a run of identical siblings is one slot. Three rows and four rows are the same list.
 * Interactive leaves and headings keep their tag: a door and a title are structural facts.
 *
 * Run: node tools/ci/structure-signature.mjs
 * It prints every shape, every collision, and asserts that the good fixture is clean and the bad one collides.
 * Exit 1 when either assertion fails - a check nobody has seen fail proves nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(HERE, 'fixtures', 'structure-signature');

const VOID = new Set(['input','br','img','hr','meta','link','source']);
const KEEP_LEAF = /^(button|input|textarea|select|h1|h2|h3|h4)$/;

/* A tag tokenizer, because this runs on a runner with node and nothing else. It reads open/close tags and ignores
   text, comments and doctypes; the fixtures are ordinary markup. */
function tokens(html) {
  const out = [];
  const re = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)([^>]*)>/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[1]) out.push({ close: m[1].toLowerCase() });
    else if (m[2]) {
      const tag = m[2].toLowerCase();
      const cm = /class\s*=\s*"([^"]*)"/.exec(m[3] || '');
      const cls = (cm ? cm[1] : '').trim().split(/\s+/).filter(Boolean).sort().join('.');
      out.push({ open: tag, cls, self: VOID.has(tag) || /\/\s*$/.test(m[3] || '') });
    }
  }
  return out;
}

function shape(html) {
  const stack = [{ kids: [] }];
  for (const t of tokens(html)) {
    if (t.close) { if (stack.length > 1) stack.pop(); continue; }
    const node = { tag: t.open, cls: t.cls, kids: [] };
    stack[stack.length - 1].kids.push(node);
    if (!t.self) stack.push(node);
  }
  const render = (n) => {
    const tag = n.tag + (n.cls ? '.' + n.cls : '');
    if (!n.kids.length) return KEEP_LEAF.test(n.tag) ? tag : '#';
    const kids = n.kids.map(render).filter(Boolean);
    const collapsed = kids.filter((k, i) => k !== kids[i - 1]);   // a run of identical siblings is one slot
    return tag + '(' + collapsed.join(',') + ')';
  };
  return stack[0].kids.map(render).filter(Boolean).join(',');
}

/* --round <dir> checks a round rather than the fixtures: every .html file in the directory is one direction, named by
   its file name, and a directions.json in the same place may carry names. The fixtures stay as the proof that the
   check can fail, so a workflow can run both - the proof, and the round it is about. */
const roundArg = process.argv.indexOf('--round');
const roundDir = roundArg > -1 ? process.argv[roundArg + 1] : null;
let dirs;
if (roundDir) {
  if (!fs.existsSync(roundDir)) { console.log('FAIL: no such round directory: ' + roundDir); process.exit(1); }
  const files = fs.readdirSync(roundDir).filter((f) => f.endsWith('.html')).sort();
  if (!files.length) { console.log('FAIL: the round directory holds no .html directions: ' + roundDir); process.exit(1); }
  const named = fs.existsSync(path.join(roundDir, 'directions.json'))
    ? JSON.parse(fs.readFileSync(path.join(roundDir, 'directions.json'), 'utf8')) : [];
  dirs = files.map((f) => {
    const n = path.basename(f, '.html');
    const hit = named.find((d) => String(d.n) === n);
    return { n, name: hit ? hit.name : n, expect: hit ? hit.expect : undefined, html: fs.readFileSync(path.join(roundDir, f), 'utf8') };
  });
  console.log('round: ' + roundDir + ' (' + dirs.length + ' directions)');
} else {
  dirs = JSON.parse(fs.readFileSync(path.join(FIX, 'directions.json'), 'utf8'));
}
const sigs = dirs.map((d) => ({ n: d.n, name: d.name, expect: d.expect, shape: shape(d.html) }));

let failures = 0;
for (const s of sigs) console.log(String(s.n).padEnd(4), String(s.name).padEnd(26), (s.expect || 'ok').padEnd(7), s.shape.slice(0, 120));

const collisions = [];
for (let i = 0; i < sigs.length; i++) {
  for (let j = i + 1; j < sigs.length; j++) {
    if (sigs[i].shape === sigs[j].shape) collisions.push([sigs[i].n, sigs[j].n]);
  }
}
const distinct = new Set(sigs.map((s) => s.shape)).size;
console.log('\n' + sigs.length + ' directions, ' + distinct + ' distinct signatures, ' + collisions.length +
  ' collision' + (collisions.length === 1 ? '' : 's') +
  (collisions.length ? ': ' + collisions.map(([a, b]) => a + '/' + b).join(', ') : ''));
if (collisions.length) console.log('collisions: ' + JSON.stringify(collisions));

/* The two proofs. A good direction must not collide with the ten; a deliberate variation must collide with its parent. */
for (const [a, b] of collisions) {
  const exp = sigs.find((s) => String(s.n) === String(b)) || {};
  if (exp.expect !== 'red') {
    console.log(`FAIL: ${a} and ${b} share a skeleton and neither is marked as a deliberate variation`);
    failures++;
  } else {
    console.log(`ok   ${b} collides with ${a}, as its fixture intends`);
  }
}
for (const s of sigs.filter((x) => x.expect === 'red')) {
  const parent = String(s.n).replace(/v$/, '');
  if (!collisions.some(([a, b]) => (String(a) === parent && String(b) === String(s.n)) || (String(a) === String(s.n) && String(b) === parent))) {
    console.log(`FAIL: ${s.n} was built as a variation of ${parent} and the unit did not see it - the signature is too coarse`);
    failures++;
  }
}
/* THE FIXTURES ARE THE PROOF, AND THEY ARE ONLY IN THE FIXTURE RUN. A round has no red direction to demand; the
   proof that this check can fail lives in the fixtures, which is why a workflow runs both. */
if (!roundDir && !collisions.length) { console.log('FAIL: the red fixture did not collide, so this check has never been seen failing'); failures++; }
process.exit(failures ? 1 : 0);
