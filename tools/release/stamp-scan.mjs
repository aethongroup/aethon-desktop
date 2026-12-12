// Read the build stamp out of a packaged Electron payload, and say which file inside the archive it
// came from.
//
// gate-common/release-notes.sh used to grep the whole app.asar for `name="build" content="..."`. Two
// things were wrong with that, and both cost a run each:
//
//   It measured the archive, not the page. The payload carries the packaged page and, beside it,
//   whatever the app ships as files: docs, notices, node_modules. A doc line showing the pattern with
//   a literal `...` in it counted as a second build stamp, so ORION 0.5.4's linux and mac legs failed
//   with "carries more than one build stamp: ... f74c6e0ac03b" while the page carried exactly one.
//
//   It named nothing. The reader was right and useless: the person reading the log had to download a
//   dmg and open it to learn which file held the second value.
//
// So this walks the asar's own file table and reports a path with every match. The subject of the
// reading is the packaged page (the entry ending in renderer/index.html). Stamps found outside it are
// printed as lines a person can act on and are not counted as second stamps, because they are not
// stamps in the page. Two distinct stamps in the page itself is still a failure, exactly as before.
//
// An archive whose table does not parse (a fixture, or a payload packed by something else) is scanned
// whole and reported as such: the acceptance rule is then the old one, and the output says so rather
// than pretending the table was read.
//
// Usage:
//   node stamp-scan.mjs ARCHIVE [--json]      report every stamp, with the file it came from
//   node stamp-scan.mjs --make-asar OUT PATH=CONTENT...   build a real asar for the self-tests
//   node stamp-scan.mjs --self-test
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

const STAMP = /name="build" content="([^"]*)"/g;
const PAGE = /(^|\/)renderer\/index\.html$/;

// asar is a 16-byte head (two uint32, then the header pickle) followed by the file data. Offsets in the
// table are relative to the start of the data.
function readTable(buf) {
  if (buf.length < 16) return null;
  const headerSize = buf.readUInt32LE(4);
  if (headerSize < 16 || headerSize > buf.length - 8) return null;
  const jsonLen = buf.readUInt32LE(12);
  if (jsonLen <= 0 || jsonLen > headerSize) return null;
  const json = buf.subarray(16, 16 + jsonLen).toString('utf8');
  let files;
  try { files = JSON.parse(json).files; } catch { return null; }
  if (!files || typeof files !== 'object') return null;
  const out = [];
  const walk = (node, prefix) => {
    for (const [name, entry] of Object.entries(node)) {
      const path = prefix ? `${prefix}/${name}` : name;
      if (entry && typeof entry === 'object' && entry.files) { walk(entry.files, path); continue; }
      if (entry && typeof entry === 'object' && entry.offset !== undefined && entry.size !== undefined) {
        out.push({ path, offset: Number(entry.offset), size: Number(entry.size) });
      }
    }
  };
  walk(files, '');
  return { dataStart: 8 + headerSize, entries: out };
}

function scan(buf, table) {
  const hits = [];
  if (!table) {
    for (const m of buf.toString('latin1').matchAll(STAMP)) {
      hits.push({ value: m[1], path: '(the archive itself: its file table could not be read)', offset: m.index });
    }
    return { hits, subject: null };
  }
  for (const e of table.entries) {
    const start = table.dataStart + e.offset;
    const end = Math.min(start + e.size, buf.length);
    if (start < 0 || start >= end) continue;
    const slice = buf.subarray(start, end).toString('latin1');
    for (const m of slice.matchAll(STAMP)) hits.push({ value: m[1], path: e.path, offset: start + m.index });
  }
  const pages = table.entries.filter((e) => PAGE.test(e.path)).map((e) => e.path);
  return { hits, subject: pages.length ? pages.sort((a, b) => a.length - b.length)[0] : null };
}

function report(file, asJson) {
  const buf = readFileSync(file);
  const table = readTable(buf);
  const { hits, subject } = scan(buf, table);
  // No page in the archive is not "no stamps": the whole archive is the subject then, which is the old
  // rule, and the label says so rather than leaving a reader to guess which reading produced the answer.
  const hasPage = Boolean(subject);
  const inSubject = hasPage ? hits.filter((h) => h.path === subject) : hits;
  const outside = hasPage ? hits.filter((h) => h.path !== subject) : [];
  const values = [...new Set(inSubject.map((h) => h.value))].sort();
  const result = {
    archive: file,
    table_read: Boolean(table),
    subject: subject || '(whole archive)',
    values,
    files: inSubject.map((h) => ({ value: h.value, path: h.path })),
    outside: outside.map((h) => ({ value: h.value, path: h.path })),
  };
  if (asJson) { process.stdout.write(JSON.stringify(result, null, 1) + '\n'); return result; }
  if (!table) console.error(`${file}: its file table could not be read, so the whole archive was scanned and no file can be named`);
  else if (!subject) console.error(`${file}: no renderer/index.html in the archive, so the whole archive was scanned`);
  for (const h of inSubject) console.log(`stamp\t${h.value}\t${h.path}`);
  for (const h of outside) console.log(`outside\t${h.value}\t${h.path}`);
  return result;
}

// A real asar, for the fixtures. The stamp reader has to be tested against the format it reads, not
// against a text file wearing the name: a fixture that is not an asar would have hidden exactly the
// bug this script exists to fix.
function makeAsar(out, specs) {
  const files = {};
  const blobs = [];
  let offset = 0;
  for (const spec of specs) {
    const i = spec.indexOf('=');
    const path = spec.slice(0, i);
    const content = Buffer.from(spec.slice(i + 1), 'utf8');
    const parts = path.split('/');
    let node = files;
    for (const p of parts.slice(0, -1)) node = node[p] = node[p] || { files: {} }, node = node.files;
    node[parts[parts.length - 1]] = { size: content.length, offset: String(offset) };
    blobs.push(content);
    offset += content.length;
  }
  const json = Buffer.from(JSON.stringify({ files }), 'utf8');
  const jsonPad = (4 - (json.length % 4)) % 4;
  // The header is a pickle: its payload is [uint32 string length][json][padding], and the size written at
  // offset 4 counts that whole payload plus its own 4-byte length. Getting this wrong makes the writer emit
  // an archive its own reader cannot parse, which is how the first version of this fixture passed nothing.
  const payload = Buffer.concat([Buffer.alloc(4), json, Buffer.alloc(jsonPad)]);
  payload.writeUInt32LE(json.length, 0);
  const headerSize = 4 + payload.length;
  const head = Buffer.alloc(8 + headerSize);
  head.writeUInt32LE(4, 0);
  head.writeUInt32LE(headerSize, 4);
  head.writeUInt32LE(payload.length, 8);
  payload.copy(head, 12);
  writeFileSync(out, Buffer.concat([head, ...blobs]));
}

function selfTest() {
  const dir = mkdtempSync(join(tmpdir(), 'stampscan.'));
  let failures = 0;
  const check = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${JSON.stringify(got)}${ok ? '' : ` (wanted ${JSON.stringify(want)})`}`);
    if (!ok) failures++;
  };
  try {
    const one = join(dir, 'one.asar');
    makeAsar(one, ['renderer/index.html=<meta name="build" content="f74c6e0ac03b">',
                   'docs/BUILD-NOTES.md=the page carries <meta name="build" content="...">']);
    const a = report(one, true);
    check('page-one-stamp-doc-placeholder', a.values, ['f74c6e0ac03b']);
    check('doc-placeholder-is-named-not-counted', a.outside, [{ value: '...', path: 'docs/BUILD-NOTES.md' }]);

    const two = join(dir, 'two.asar');
    makeAsar(two, ['renderer/index.html=<meta name="build" content="v1"><meta name="build" content="v2">']);
    check('page-two-stamps-still-two', report(two, true).values, ['v1', 'v2']);

    const none = join(dir, 'none.asar');
    makeAsar(none, ['docs/README.md=<meta name="build" content="v9">']);
    const c = report(none, true);
    check('no-page-scans-whole-archive', c.values, ['v9']);
    check('no-page-says-so', c.subject, '(whole archive)');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  if (failures) {
    console.error(`FAIL: ${failures} self-test case(s) did not behave, so the stamp reader is not the reader it claims to be - each case above names what it wanted`);
    process.exit(1);
  }
  console.log('SELF-TEST PASS: the page is the subject, a stamp outside it is named and not counted, two stamps in the page are still two, and an archive with no page says so');
}

const args = process.argv.slice(2);
if (args[0] === '--self-test') selfTest();
else if (args[0] === '--make-asar') { mkdirSync(dirname(args[1]), { recursive: true }); makeAsar(args[1], args.slice(2)); }
else if (args.length) report(args[0], args.includes('--json'));
else { console.error('usage: stamp-scan.mjs ARCHIVE [--json] | --make-asar OUT PATH=CONTENT... | --self-test'); process.exit(2); }
