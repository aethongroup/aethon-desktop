// The page-versus-desktop sweep's own cases, including the ones that must not print a clean table.
// Run: node tools/release/page-vs-desktop-versions.test.mjs
//
// WHY. The question this tool answers - which products have a page version no desktop leg has built - was
// found by accident on 2026-12-25, by reading five pages of releases by hand. A sweep that reports "current"
// because it could not read a page is worse than no sweep, so every refusal has a case here, and so does the
// rule that a DRAFT is not a published build.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOL = join(dirname(fileURLToPath(import.meta.url)), 'page-vs-desktop-versions.mjs');
let fails = 0;
const ok = (cond, what) => { if (cond) { console.log('PASS: ' + what); return; } fails += 1; console.log('FAIL: ' + what); };

// One server, reconfigured per case: what each page answers, and what the release list holds.
let world = { pages: {}, releases: [], pageStatus: 200, apiStatus: 200 };
const server = createServer((req, res) => {
  const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  const page = /^\/page\/([^/]+)\/version\.json$/.exec(req.url || '');
  if (page) {
    if (world.pageStatus !== 200) return send(world.pageStatus, { message: 'nope' });
    const v = world.pages[page[1]];
    if (!v) return send(404, { message: 'no such page' });
    return send(200, { product: page[1], version: v });
  }
  if ((req.url || '').startsWith('/api/repos/aethongroup/aethon-desktop/releases')) {
    if (world.apiStatus !== 200) return send(world.apiStatus, { message: 'nope' });
    return send(200, world.releases);
  }
  return send(404, { message: 'no route' });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const dir = mkdtempSync(join(tmpdir(), 'page-vs-desk-'));
function mapFile(name, map) {
  const p = join(dir, name);
  writeFileSync(p, JSON.stringify(map));
  return p;
}

function run(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [TOOL, ...args, '--page-base', `${base}/page`, '--api-base', `${base}/api`], { env: { PATH: process.env.PATH } });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => child.kill('SIGKILL'), 20000);
    child.on('close', (code, sig) => { clearTimeout(timer); resolve({ code: sig ? 124 : code, out }); });
  });
}

const MAP = { cortex: { page_host: 'cortex-datum.pages.dev', desktop_tags: [{ name: 'win', prefix: 'cortex-desktop-v' }] } };

// 1. A gap it is given is reported, and it is the finding: exit 1.
world = { pages: { 'cortex-datum.pages.dev': '5.162.31' }, releases: [{ tag_name: 'cortex-desktop-v5.162.26', draft: false }], pageStatus: 200, apiStatus: 200 };
{
  const r = await run(['--map', mapFile('gap.json', MAP)]);
  ok(r.code === 1, 'a page ahead of the newest desktop release exits 1');
  ok(/behind: win 5\.162\.26/.test(r.out), 'the row names the family and the version it is behind at');
  ok(/5\.162\.31/.test(r.out), 'the row carries the page version');
}

// 2. Current: exit 0, and the row says so.
world = { pages: { 'cortex-datum.pages.dev': '5.162.26' }, releases: [{ tag_name: 'cortex-desktop-v5.162.26', draft: false }], pageStatus: 200, apiStatus: 200 };
{
  const r = await run(['--map', mapFile('current.json', MAP)]);
  ok(r.code === 0 && /current/.test(r.out), 'a desktop that has built the page version exits 0 and says current');
}

// 3. A DRAFT IS NOT A PUBLISHED BUILD. The page version exists only as a draft: that is behind, not current.
world = { pages: { 'cortex-datum.pages.dev': '5.162.31' }, releases: [{ tag_name: 'cortex-desktop-v5.162.31', draft: true }, { tag_name: 'cortex-desktop-v5.162.26', draft: false }], pageStatus: 200, apiStatus: 200 };
{
  const r = await run(['--map', mapFile('draft.json', MAP)]);
  ok(r.code === 1, 'a page version that exists only as a draft reads as behind, not current');
  ok(/behind: win 5\.162\.26/.test(r.out), 'the row counts only the published release');
}

// 4. A page it cannot read is COULD-NOT-RUN, never a clean row.
world = { pages: {}, releases: [{ tag_name: 'cortex-desktop-v5.162.26', draft: false }], pageStatus: 500, apiStatus: 200 };
{
  const r = await run(['--map', mapFile('page500.json', MAP)]);
  ok(r.code === 3, 'a page that answers 500 exits 3');
  ok(/COULD-NOT-RUN/.test(r.out) && /HTTP 500/.test(r.out), 'the refusal says COULD-NOT-RUN and names the status');
  // The summary line legitimately counts the word "current"; the ROW may not claim it.
  const row = (r.out.split('\n').find((l) => l.startsWith('cortex')) || '');
  ok(/COULD-NOT-RUN/.test(row) && !/\bcurrent\b/.test(row), 'that row does not read as current');
}

// 5. A release list it cannot read is the same refusal, and the page having been read does not soften it.
world = { pages: { 'cortex-datum.pages.dev': '5.162.31' }, releases: [], pageStatus: 200, apiStatus: 403 };
{
  const r = await run(['--map', mapFile('api403.json', MAP)]);
  ok(r.code === 3, 'a release list that answers 403 exits 3');
  ok(/HTTP 403/.test(r.out), 'the refusal names the status');
}

// 6. A map entry with no page host or no tag family is a refusal, not a row of dashes read as a pass.
world = { pages: {}, releases: [], pageStatus: 200, apiStatus: 200 };
{
  const r = await run(['--map', mapFile('thin.json', { cortex: { page_host: '', desktop_tags: [] } })]);
  ok(r.code === 3 && /no page host/.test(r.out), 'a map entry with no page host refuses and says which field is missing');
}

// 7. A missing map is a refusal too.
{
  const r = await run(['--map', join(dir, 'absent.json')]);
  ok(r.code === 3 && /could not be read/.test(r.out), 'a missing map file refuses with COULD-NOT-RUN');
}

server.close();
rmSync(dir, { recursive: true, force: true });
if (fails) { console.log(`page-vs-desktop-versions: FAILED - ${fails} case(s) did not hold`); process.exit(1); }
console.log('page-vs-desktop-versions: ok (a gap is reported, a draft is not a build, and every unreadable input refuses)');
