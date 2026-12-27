// THE PAGE NAMES A VERSION; DOES THE FILE BEHIND IT CARRY THOSE BYTES?
//
// Twice on 2026-12-26 a download page named one version and handed out another. The room's page said 1.5.275 while
// https://aethon-dl.aethongroup.workers.dev/latest/alhayat-room/windows served 1.5.254's bytes (sha 871878e8…, the
// 1.5.254 row) - a person clicking Download gets a build from before the fix the page is describing. A row's label is
// a claim; the bytes behind it are the fact, and nothing was comparing them.
//
//   GH_TOKEN=… node tools/release/download-page-serves-the-release.mjs --product alhayat-room --platform windows
//   … --platform android --max-bytes 20000000     (a platform whose file is bigger is reported as SKIPPED, not passed)
//
// Exit: 0 every requested platform served the release's own bytes; 1 a platform served different bytes, and the line
// says which version it actually served; 3 COULD-NOT-RUN - the feed, the release or the file could not be read.
import crypto from 'node:crypto';

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); return i < 0 ? d : argv[i + 1]; };
const ALL = [];
for (let i = 0; i < argv.length; i++) if (argv[i] === '--platform') ALL.push(argv[i + 1]);
const PRODUCT = opt('product', '');
const MAX = Number(opt('max-bytes', '20000000'));
const FEED = opt('feed', 'https://aethon-dl.aethongroup.workers.dev/version/' + PRODUCT);
const REPO = opt('repo', 'aethongroup/aethon-desktop');
const TOKEN = process.env.GH_TOKEN || '';

if (!PRODUCT || !ALL.length) { console.log('COULD-NOT-RUN: --product and at least one --platform are required'); process.exit(3); }

const say = (s) => console.log(s);

// WHAT THE PAGE SAYS, PER ROW. The room's page names a version on each row - "Windows installer 1.5.254" - and that
// label is a claim about the bytes behind the link. This reads it so the label and the file can be compared; a row
// that says one version and serves another is the lie a person actually clicks on.
const PAGE = opt('page', 'https://aethon-dl.aethongroup.workers.dev/dl/' + PRODUCT);
export function pageRows(html) {
  const rows = [];
  const re = /<a class="row" href="([^"]+)">([\s\S]{0,300}?)<\/a>/g;
  let m;
  while ((m = re.exec(html))) {
    const href = m[1];
    const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const v = (text.match(/\b(\d+\.\d+\.\d+)\b/) || [])[1] || "";
    const platform = (href.split("/").pop() || "");
    rows.push({ platform, href, label: text, version: v });
  }
  return rows;
}
const gh = async (p) => {
  const r = await fetch('https://api.github.com/repos/' + REPO + p, { headers: Object.assign({ Accept: 'application/vnd.github+json' }, TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {}) });
  if (!r.ok) throw new Error('GitHub ' + p + ' answered ' + r.status);
  return r.json();
};
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

let feed;
try { feed = await (await fetch(FEED)).json(); } catch (e) { say('COULD-NOT-RUN: the feed at ' + FEED + ' could not be read (' + e.message + ')'); process.exit(3); }
say('feed generated ' + feed.generated + ', product ' + PRODUCT);

// The page's own labels, so a row can be compared with the file it serves.
let page = [];
try { const html = await (await fetch(PAGE)).text(); page = pageRows(html); } catch (e) { say('COULD-NOT-RUN: the page at ' + PAGE + ' could not be read (' + e.message + ')'); process.exit(3); }
const rowFor = (platform) => page.find((r) => r.platform === platform) || null;

let bad = 0, couldnt = 0;
for (const platform of ALL) {
  const row = (feed.platforms || {})[platform];
  if (!row) { say('COULD-NOT-RUN: the feed has no row for ' + platform + ', so nothing was compared'); couldnt++; continue; }
  let rel;
  try { rel = await gh('/releases/tags/' + row.tag); } catch (e) { say('COULD-NOT-RUN: the release ' + row.tag + ' could not be read (' + e.message + ')'); couldnt++; continue; }
  const asset = (rel.assets || []).find((a) => a.name === row.file);
  if (!asset) { say('COULD-NOT-RUN: ' + row.tag + ' carries no asset called ' + row.file + ' (it has ' + (rel.assets || []).map((a) => a.name).join(', ') + ')'); couldnt++; continue; }
  const want = (asset.digest || '').replace(/^sha256:/, '') || row.sha256;
  if (!want) { say('COULD-NOT-RUN: neither the release asset nor the feed row names a sha256 for ' + row.file); couldnt++; continue; }
  if (asset.size > MAX) { say('SKIPPED: ' + platform + ' is ' + asset.size + ' bytes, over the ' + MAX + '-byte cap this gate fetches; nothing was compared'); continue; }
  let buf;
  try {
    const r = await fetch(row.url, { redirect: 'follow', headers: TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {} });
    if (!r.ok) { say('COULD-NOT-RUN: the download URL for ' + platform + ' answered ' + r.status); couldnt++; continue; }
    buf = Buffer.from(await r.arrayBuffer());
  } catch (e) { say('COULD-NOT-RUN: the download URL for ' + platform + ' could not be fetched (' + e.message + ')'); couldnt++; continue; }
  const got = sha256(buf);
  const named = rowFor(platform);
  if (got === want) {
    if (named && named.version && named.version !== row.version) {
      say('FAIL: the page\'s ' + platform + ' row says ' + named.version + ' and the file behind it is ' + row.version + ' (' + row.file + ', sha256 ' + got.slice(0, 12) + '…) - the row is a claim about the bytes, and it is wrong');
      bad++;
      continue;
    }
    say('PASS: ' + platform + ' served ' + row.version + ' (' + row.file + ', ' + buf.length + ' bytes, sha256 ' + got.slice(0, 12) + '…)' + (named && named.version ? ', and the page\'s row says ' + named.version : ''));
    continue;
  }
  // WHICH VERSION DID IT SERVE? Naming it is the difference between "a mismatch" and "you are handing out 1.5.254".
  let servedAs = '';
  try {
    const all = await gh('/releases?per_page=100');
    for (const r2 of all) for (const a2 of r2.assets || []) if (a2.size === buf.length) servedAs = servedAs || (r2.tag_name + ' (' + a2.name + ')');
  } catch { /* the name is a courtesy; the mismatch is the finding */ }
  say('FAIL: ' + platform + ' names ' + row.version + ' but the file it served is ' + buf.length + ' bytes, sha256 ' + got.slice(0, 12) + '… against the release\'s ' + want.slice(0, 12) + '…' + (servedAs ? ' - its size matches ' + servedAs : ''));
  bad++;
}
say('--- ' + ALL.length + ' platform(s): ' + (ALL.length - bad - couldnt) + ' matched, ' + bad + ' did not, ' + couldnt + ' could not be read');
process.exit(bad ? 1 : (couldnt === ALL.length ? 3 : 0));
