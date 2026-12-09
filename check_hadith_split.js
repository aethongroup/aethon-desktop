// Deploy gate for the chunked hadith data.
// The head file must be the first items of the pack, and the seven collection files
// must cover every item of the pack exactly once, with no duplicates and no losses.
const fs = require('fs');
const zlib = require('zlib');
const SITE = __dirname;
const read = (p) => JSON.parse(zlib.gunzipSync(fs.readFileSync(p)).toString('utf8'));

const PACKP = ['/data/hadith-full.json.gz', '/../hadith-build/hadith-full.json.gz'].map(p => SITE + p).find(p => fs.existsSync(p));
if (!PACKP) { console.error('FAIL the full pack is not on disk to check the split against'); process.exit(1); }
const pack = read(PACKP).items;
const man = JSON.parse(fs.readFileSync(SITE + '/data/hd/manifest.json', 'utf8'));
let fail = 0;
const bad = (m) => { console.error('FAIL ' + m); fail++; };

if (man.total !== pack.length) bad('manifest total ' + man.total + ' vs pack ' + pack.length);

// head is the first items of the pack, in order
const head = read(SITE + '/data/hd/' + man.headFile.replace(/^hd\//, '')).items;
if (head.length !== man.head) bad('head length ' + head.length + ' vs ' + man.head);
for (let i = 0; i < head.length; i++) {
  if (head[i].c !== pack[i].c || String(head[i].n) !== String(pack[i].n)) { bad('head differs at ' + i); break; }
}

// every part covers exactly its collection, once
const seen = new Map();
let total = 0;
for (const part of man.parts) {
  const items = read(SITE + '/data/' + part.file).items;
  if (items.length !== part.count) bad(part.col + ' count ' + items.length + ' vs manifest ' + part.count);
  for (const it of items) {
    if (it.c !== part.col) { bad(part.col + ' holds an item of ' + it.c); break; }
    const k = it.c + ':' + it.n;
    if (seen.has(k)) { bad('duplicate ' + k); break; }
    seen.set(k, it);
  }
  total += items.length;
}
if (total !== man.total) bad('parts sum ' + total + ' vs ' + man.total);
if (seen.size !== pack.length) bad('distinct ids ' + seen.size + ' vs pack ' + pack.length);

// no loss and no alteration: every pack item is present with the same body
let missing = 0, altered = 0;
for (const it of pack) {
  const got = seen.get(it.c + ':' + it.n);
  if (!got) { missing++; continue; }
  if (got.t !== it.t) altered++;
}
if (missing) bad('items missing from the parts: ' + missing);
if (altered) bad('items whose body text changed: ' + altered);

const gz = man.parts.reduce((a, p) => a + p.gz_bytes, 0) + fs.statSync(SITE + '/data/hd/head.json.gz').size;
console.log('hadith split: ' + pack.length + ' items, head ' + man.head + ', parts ' + man.parts.length +
  ', all present once, ' + Math.round(gz / 1024) + ' KB compressed in total');
process.exit(fail ? 1 : 0);
