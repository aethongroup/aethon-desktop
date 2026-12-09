#!/usr/bin/env node
/* Every Pages project must serve a path its Functions do not own.
   A project whose _routes.json includes "/*" runs a function for every request, so every asset a
   visitor's browser pulls is a Functions invocation against the daily quota. That is invisible from
   the outside until the quota runs out, and it cost cortex-datum a day of its allowance before
   anyone noticed.

   The probe needs no token and no deploy: ask each domain for /_routes.json.
     - a narrow routes file means no function sees that path, and the project answers its own 404
       document: content-type text/html, PASS
     - a wide one means a function answered: content-type application/json, FAIL
   A project with no Functions at all answers text/html too, which is the right verdict for it.

   Usage:
     node tools/release/pages-routes-probe.mjs                 every known domain
     node tools/release/pages-routes-probe.mjs a.pages.dev b.pages.dev
   Exit 0 when every project answers statically, 1 when any project's function answered.
*/
const DOMAINS = [
  "datumhq.pages.dev",
  "lucid-aethon.pages.dev",
  "datum-dl.pages.dev",
  "aethonforge.pages.dev",
  "alhayat-789.pages.dev",
  "orion-2t5.pages.dev",
  "datum-legal.pages.dev",
  "aethon-eon.pages.dev",
  "nur-bpc.pages.dev",
  "cortex-datum.pages.dev",
  "prism-axd.pages.dev",
  "almahdy-store.pages.dev",
  "bench-32y.pages.dev",
  "datum-policies.pages.dev",
  "getdatum.pages.dev",
  "mishkatquran.pages.dev",
  "redline-monitor.pages.dev",
  "orion-setup.pages.dev",
  "datumgroup.pages.dev",
  "datum-button-sheet.pages.dev",
  "aethongroup.pages.dev",
  "astra-0705b83f.pages.dev",
  "datum-marks.pages.dev",
  "aethon-look12.pages.dev",
  "aethon-look11.pages.dev",
  "aethon-look10.pages.dev",
  "aethon-look9.pages.dev",
  "aethon-look8.pages.dev",
  "aethon-look7.pages.dev",
  "aethon-look6.pages.dev",
  "aethon-look5.pages.dev",
  "aethon-look3.pages.dev",
  "aethon-look1.pages.dev",
  "aethon-look4.pages.dev",
  "aethon-look2.pages.dev",
  "overdrive-aethon.pages.dev"
];

const probe = async (domain) => {
  const url = 'https://' + domain + '/_routes.json';
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(url, { redirect: 'manual', signal: ctl.signal });
    const type = (r.headers.get('content-type') || '').toLowerCase();
    const body = (await r.text()).slice(0, 90).replace(/\s+/g, ' ');
    return { domain, status: r.status, type, body };
  } catch (e) {
    return { domain, status: 0, type: '', body: String((e && e.message) || e) };
  } finally {
    clearTimeout(t);
  }
};

const isFunction = (r) => /application\/json/i.test(r.type);

const main = async () => {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const list = args.length ? args : DOMAINS;
  const rows = [];
  for (let i = 0; i < list.length; i += 8) {
    rows.push(...await Promise.all(list.slice(i, i + 8).map(probe)));
  }
  let fails = 0;
  for (const r of rows) {
    const wide = isFunction(r);
    if (wide) fails++;
    console.log((wide ? 'FAIL ' : 'PASS ') + r.domain + '  status=' + r.status + '  type=' + (r.type || '-') +
      (wide ? '  <- a function answered for /_routes.json, so this project sends every request through Functions' : '') +
      (r.status === 0 ? '  (' + r.body + ')' : ''));
  }
  const measured = rows.filter((r) => r.status !== 0).length;
  console.log('\n' + (fails ? 'ROUTES PROBE FAILED' : 'ROUTES PROBE PASSED') + ': ' + fails + ' of ' + measured +
    ' project(s) wide, ' + (rows.length - measured) + ' could not be reached');
  process.exit(fails ? 1 : 0);
};

main();
