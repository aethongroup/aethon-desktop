#!/usr/bin/env node
/* Every product's served page must link its own privacy policy and terms.
 *
 * The failure this exists for: on 2026-12-18 FORGE had both pages written, live and in two languages, and no
 * way for a person to reach them - the app hides its own footer by design, so the only links sat three taps
 * deep inside a sheet called Store. Reachable and findable are different tests, and a policy nobody can find
 * is a policy that does not exist as far as a store reviewer is concerned. The gap was found by a person
 * looking; this is the check that does not need a person to look.
 *
 * What it measures, and what it does not:
 *   measured   the served HTML carries an anchor to the product's own privacy page and one to its terms page,
 *              and both of those answer 200 with a document.
 *   NOT        whether the anchor is VISIBLE at a given viewport. A stylesheet can hide a link that is in the
 *   measured   HTML, and no fetch can see that. This says so rather than passing quietly: a product whose
 *              links exist only under display:none reports present-but-unproven, and a person or the browser
 *              settles it. The distinction is the same one the console deploy's pair of gates learned.
 *
 * FIRST RUN, 2026-12-18, from the live fleet: 12 products, 8 with no anchor in the served HTML (lucid, prism,
 * eon, cortex, nur, orion, ident, hub) and 4 with one (forge, alhayat, datumhq, and almahdy on one run but not
 * the next - its store page changed between reads, which is the other thing this gate is for).
 *
 * FORGE passes here and should not feel like a pass: its anchor is the footer the app hides with
 * display:none!important, so "present in the HTML" and "findable by a person" are still different tests, and
 * that gap is the render mode this file does not have yet.
 *
 * Usage: node tools/release/legal-links-gate.mjs [--json] [--only product,product]
 * Exit:  0 every product links both pages and both answer, 1 a product does not, 3 a page could not be read.
 */
const SITES = {
  lucid: 'https://lucid-aethon.pages.dev',
  prism: 'https://prism-axd.pages.dev',
  forge: 'https://aethonforge.pages.dev',
  eon: 'https://aethon-eon.pages.dev',
  cortex: 'https://cortex-datum.pages.dev',
  nur: 'https://nur-bpc.pages.dev',
  orion: 'https://orion-2t5.pages.dev',
  ident: 'https://ident-web.pages.dev',
  almahdy: 'https://almahdy-store.pages.dev',
  alhayat: 'https://alhayat-789.pages.dev',
  hub: 'https://datum-hub-4o8.pages.dev',
  datum: 'https://datumhq.pages.dev',
};

const argv = process.argv.slice(2);
const onlyArg = argv.indexOf('--only');
const ONLY = onlyArg > -1 ? String(argv[onlyArg + 1] || '').split(',').map((s) => s.trim()).filter(Boolean) : null;
const asJson = argv.includes('--json');

async function get(url) {
  const r = await fetch(url, { redirect: 'follow', headers: { 'cache-control': 'no-cache' } });
  return { status: r.status, type: r.headers.get('content-type') || '', body: r.ok ? await r.text() : '' };
}

/* An anchor counts when its href points at the product's own privacy or terms document. Any host is allowed -
 * datum-legal today, a product's own page tomorrow - because the question is whether the product links its
 * policy, not where the policy lives. */
function links(body) {
  const out = { privacy: [], terms: [] };
  /* SCRIPTS AND STYLES OUT FIRST. A link built inside a <script> is not an anchor in the document - it is a
   * string until something runs - and the first version of this file read those strings as links: FORGE
   * passed because the href sat inside its legalrow script, which is exactly the case this gate exists to
   * judge. Matching text inside a script is the same mistake as grepping a comment for a call. */
  body = body.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '');
  const re = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let m;
  while ((m = re.exec(body))) {
    const href = m[1];
    if (/privacy|الخصوصية/i.test(href)) out.privacy.push(href);
    if (/(^|[/_-])terms|الشروط/i.test(href)) out.terms.push(href);
  }
  return out;
}

const rows = [];
let red = 0, blind = 0;
for (const [product, site] of Object.entries(SITES)) {
  if (ONLY && !ONLY.includes(product)) continue;
  const row = { product, site };
  let page;
  try {
    page = await get(site + '/');
  } catch (e) {
    row.verdict = 'COULD-NOT-RUN';
    row.why = `the page could not be fetched: ${e.message}`;
    blind++;
    rows.push(row);
    continue;
  }
  if (page.status !== 200 || !/html/i.test(page.type)) {
    row.verdict = 'COULD-NOT-RUN';
    row.why = `the page answered ${page.status} ${page.type}, so there is no document to read a link out of`;
    blind++;
    rows.push(row);
    continue;
  }
  const found = links(page.body);
  const missing = [];
  for (const kind of ['privacy', 'terms']) {
    if (!found[kind].length) { missing.push(kind); continue; }
    const href = found[kind][0];
    try {
      const doc = await get(new URL(href, site + '/').toString());
      if (doc.status !== 200) { row[kind] = `${href} answers ${doc.status}`; missing.push(kind); }
      else row[kind] = href;
    } catch (e) {
      row[kind] = `${href} could not be fetched: ${e.message}`;
      missing.push(kind);
    }
  }
  if (missing.length) {
    row.verdict = 'RED';
    row.why = `no anchor in the served HTML for ${missing.join(' or ')} - a page that builds its links in JavaScript reads the same as one that has none, so this is unproven rather than proved absent, and it still fails: a link a fetch cannot see is a link a reviewer may not find either`;
    red++;
  }
  else { row.verdict = 'present'; row.why = 'both linked from the served page; visibility at a viewport is not measurable from the HTML, so it is not claimed'; }
  rows.push(row);
}

if (asJson) {
  console.log(JSON.stringify({ rows, red, blind }, null, 2));
} else {
  for (const r of rows) {
    console.log(`${r.verdict.padEnd(12)} ${r.product.padEnd(8)} ${r.site}`);
    if (r.privacy) console.log(`             privacy: ${r.privacy}`);
    if (r.terms) console.log(`             terms:   ${r.terms}`);
    console.log(`             ${r.why}`);
  }
  console.log(`\nlegal links: ${rows.length} product(s), ${red} without a working link, ${blind} could not be read`);
  console.log('NOT MEASURED HERE: whether the link is visible at a viewport. A stylesheet can hide a link that is in the HTML, and no fetch can see that.');
  console.log('READ A RED CORRECTLY: every product here is a JavaScript page, and a page that builds its links at runtime fails this fetch BY CONSTRUCTION. A red means "not in the served HTML", not "no link exists" - the render pass is the verdict. Measured 2026-12-18: eight products read red here and five of them had a visible legal link at 390 when rendered.');
}
if (blind) process.exit(3);
process.exit(red ? 1 : 0);
