#!/usr/bin/env node
// Fill the one permissions page from a product's own spec.
//
//   node tools/android/permissions/render.mjs specs/ferry.json out/ferry-permissions.html
//   node tools/android/permissions/render.mjs --all out/            (every spec, <product>-permissions.html)
//
// The page is written once; what changes per product is the facts, and the facts are a JSON file
// beside this one. Nothing here decides what a product asks for: the spec says it, and every spec
// names the manifest it was read from, because a permissions page that is not read out of the build
// is a page that will drift away from it.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const TEMPLATE = join(HERE, 'page.template.html');

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

function askBlock(a) {
  const rows = [];
  if (a.when) rows.push(['متى', a.when]);
  if (a.why) rows.push(['لماذا', a.why]);
  if (a.refused) rows.push(['إن رفضت', a.refused]);
  return [
    '<div class="item">',
    `  <p class="name">${esc(a.name)}</p>`,
    ...rows.map(([k, v]) => `  <div class="row"><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span></div>`),
    '</div>',
  ].join('\n');
}

function reachBlock(r) {
  return [
    '<div class="item">',
    `  <p class="name">${esc(r.name)}</p>`,
    `  <div class="row"><span class="v">${esc(r.why)}</span></div>`,
    '</div>',
  ].join('\n');
}

export function render(spec) {
  const asks = (spec.asks || []).length
    ? spec.asks.map(askBlock).join('\n')
    : [
        '<div class="nothing">',
        `  <p class="name">${esc(spec.asksNoneTitle || 'لا شيء')}</p>`,
        `  <p style="margin:0">${esc(spec.asksNone || 'هذا التطبيق لا يطلب أي إذن وقت التشغيل.')}</p>`,
        '</div>',
      ].join('\n');
  const reach = (spec.reach || []).map(reachBlock).join('\n');
  const never = (spec.never || []).map((n) => `  <li>${esc(n)}</li>`).join('\n');
  const title = `${spec.heading} · ${spec.mark}`;
  const out = readFileSync(TEMPLATE, 'utf8')
    .replaceAll('{{TITLE}}', esc(title))
    .replaceAll('{{MARK}}', esc(spec.mark))
    .replaceAll('{{HEADING}}', esc(spec.heading))
    .replaceAll('{{LEAD}}', esc(spec.lead))
    .replaceAll('{{ASKS}}', asks)
    .replaceAll('{{REACH}}', reach)
    .replaceAll('{{NEVER}}', never)
    .replaceAll('{{FOOTER}}', esc(spec.footer))
    .replaceAll('{{BUILD}}', esc(spec.build));
  for (const k of ['product', 'source']) {
    if (!spec[k]) throw new Error(`spec is missing "${k}" - every spec names the product and the manifest it was read from`);
  }
  return `<!-- rendered from ${basename(spec.__file)} · read from ${spec.source} -->\n${out}`;
}

function main(argv) {
  const [a, b] = argv;
  if (!a) {
    console.error('usage: render.mjs <spec.json> <out.html> | --all <out-dir>');
    return 2;
  }
  if (a === '--all') {
    const outDir = b || join(HERE, 'preview');
    mkdirSync(outDir, { recursive: true });
    const files = readdirSync(join(HERE, 'specs')).filter((f) => f.endsWith('.json'));
    for (const f of files) {
      const spec = JSON.parse(readFileSync(join(HERE, 'specs', f), 'utf8'));
      spec.__file = `specs/${f}`;
      const name = `${String(spec.product).toLowerCase()}-permissions.html`;
      writeFileSync(join(outDir, name), render(spec));
      console.log(`${join(outDir, name)}  (${spec.source})`);
    }
    return 0;
  }
  const spec = JSON.parse(readFileSync(a, 'utf8'));
  spec.__file = a;
  const html = render(spec);
  if (b) writeFileSync(b, html); else process.stdout.write(html);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exit(main(process.argv.slice(2)));
