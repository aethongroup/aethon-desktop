#!/usr/bin/env node
/* THE RULE A DEPLOY APPLIES MUST BE THE RULE THE PRODUCT PUBLISHES.

   On 14 December eon's site deploy named a release eon-web-v9fa375e-s2acb5bf while the zip inside it
   said build e0c941ba. Nothing was broken in either derivation: the deploy had pinned aethon-desktop at
   f6e197b3, whose products.json still declared eon's rule as id_def 2 and carried no fingerprint block,
   while the product had moved to id_def 4 on 13 December. One fact - which rule applies - was recorded
   twice, and nothing forced the two to agree. Fixing that pin fixes one instance; this is the class.

   It compares, for every product, the rule declared at the pin with the rule declared on main:
     - id_def: a pin that declares a lower one is reading an older rule for that product;
     - the fingerprint block: a product whose rule is carried by that block cannot be derived correctly
       by a tool that does not have it, whatever the id_def says.
   Any product behind the pin's rule is named with both versions, and the guard exits non-zero.

   Usage: node tools/release/pin-def-guard.mjs --pin <pinned dir or products.json> [--main <products.json>] */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

function arg(name, dflt = null) {
  const i = process.argv.indexOf('--' + name);
  if (i < 0) return dflt;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
}

function loadProducts(p) {
  const f = p.endsWith('.json') ? p : join(p, 'tools', 'release', 'products.json');
  if (!existsSync(f)) throw new Error(`no products.json at ${f}`);
  const d = JSON.parse(readFileSync(f, 'utf8'));
  return d.products || d;
}

/* the declared rule for one product, as the fields that decide the id */
function ruleOf(entry) {
  const web = entry && entry.web ? entry.web : {};
  const build = web.build || {};
  return {
    id_def: build.id_def == null ? null : Number(build.id_def),
    fingerprint: !!build.fingerprint,
  };
}

export function compareRules(pinProducts, mainProducts) {
  const behind = [];
  const checked = [];
  for (const product of Object.keys(mainProducts).sort()) {
    const main = ruleOf(mainProducts[product]);
    if (main.id_def == null && !main.fingerprint) continue; /* the product declares no tree rule */
    const pinEntry = pinProducts[product];
    if (!pinEntry) {
      behind.push({ product, why: `main declares id_def ${main.id_def == null ? '(none)' : main.id_def}${main.fingerprint ? ' with a fingerprint block' : ''} and the pin does not carry this product at all` });
      continue;
    }
    const pin = ruleOf(pinEntry);
    const pinDef = pin.id_def == null ? 0 : pin.id_def;
    const mainDef = main.id_def == null ? 0 : main.id_def;
    if (pinDef < mainDef) {
      behind.push({ product, why: `main declares id_def ${mainDef} and the pin carries id_def ${pin.id_def == null ? 'none' : pin.id_def}` });
      continue;
    }
    if (main.fingerprint && !pin.fingerprint) {
      behind.push({ product, why: `main carries the fingerprint block that decides this product's id and the pin has none, so the pin cannot derive it whatever its id_def says` });
      continue;
    }
    checked.push({ product, id_def: mainDef, fingerprint: main.fingerprint });
  }
  return { behind, checked };
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const pinArg = arg('pin');
  const mainArg = arg('main');
  if (!pinArg || pinArg === true) {
    console.error('usage: node tools/release/pin-def-guard.mjs --pin <pinned dir or products.json> [--main <products.json>]');
    process.exit(2);
  }
  const mainFile = mainArg && mainArg !== true ? mainArg : new URL('./products.json', import.meta.url).pathname;
  let pinProducts, mainProducts;
  try {
    pinProducts = loadProducts(String(pinArg));
    mainProducts = loadProducts(String(mainFile));
  } catch (e) {
    console.log(`FAIL: the rules cannot be compared (${e.message}), so whether this pin applies the rule the products publish was not established.`);
    process.exit(1);
  }
  const { behind, checked } = compareRules(pinProducts, mainProducts);
  for (const c of checked) {
    console.log(`ok    ${c.product}: the pin carries id_def ${c.id_def}${c.fingerprint ? ' with the fingerprint block' : ''}, which is what main declares`);
  }
  if (behind.length) {
    for (const b of behind) console.log(`FAIL  ${b.product}: ${b.why}. Move the pin to a commit that carries the rule; do not derive this product with an older one.`);
    console.log(`\nFAIL: ${behind.length} product(s) would be derived by a rule older than the one they publish: ${behind.map(b => b.product).join(', ')}.`);
    process.exit(1);
  }
  console.log(`\nPASS: the pin applies the rule every product publishes (${checked.length} product(s) with a tree rule checked).`);
}
