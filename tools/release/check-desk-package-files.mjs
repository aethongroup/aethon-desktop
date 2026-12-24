#!/usr/bin/env node
/* Every file a packaged app requires has to be in the package.
 *
 * electron-builder ships only what `build.files` names. A main process that requires a module the
 * list does not carry either crashes on require in the installed app or silently loses that path -
 * and neither shows up in a build that passes, because the file is on disk in the source tree.
 *
 * This was written because a site-lane watch reported that cortex/desk-src requires update-check.cjs
 * from updater.cjs and prism/desk-src requires it from main.js and neither listed it. By the time
 * this ran, both lists carried it; the check exists so the next such require is found by a check
 * rather than by a person reading two package.json files.
 *
 *   node tools/release/check-desk-package-files.mjs              # every product directory that holds a desk-src
 *   node tools/release/check-desk-package-files.mjs --self-test  # prove it can fail
 *
 * Exit: 0 clean, 1 a required file is not shipped (named), 3 could not run.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, normalize, relative, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");

function walk(dir, out = []) {
  let names = [];
  try {
    names = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of names) {
    if (name === "node_modules" || name === ".git") continue;
    const p = join(dir, name);
    let st;
    try {
      st = statSync(p);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(p, out);
    else if (/\.(js|cjs|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

/* Does build.files carry this path? electron-builder takes literals and globs; the shapes these
 * products use are a plain name, a directory glob with a trailing star-star, and a directory
 * glob with star-star slash star - those three shapes are the ones matched exactly. */
export function covered(rel, files) {
  const p = rel.split("\\").join("/");
  for (const raw of files) {
    const f = String(raw).split("\\").join("/");
    if (f === p) return true;
    if (f.endsWith("/**/*") && p.startsWith(f.slice(0, -4))) return true;
    if (f.endsWith("/**") && p.startsWith(f.slice(0, -3))) return true;
    if (f.includes("*") && !f.includes("**")) {
      const re = new RegExp("^" + f.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*") + "$");
      if (re.test(p)) return true;
    }
  }
  return false;
}

/* A local require in a file that IS shipped, pointing at a file that is not. */
export function missingRequires(dir) {
  const pkgPath = join(dir, "package.json");
  if (!existsSync(pkgPath)) return { files: null, missing: [], why: "no package.json" };
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  } catch (err) {
    return { files: null, missing: [], why: "package.json does not parse: " + err.message };
  }
  const files = (pkg.build && pkg.build.files) || null;
  if (!files) return { files: null, missing: [], why: "no build.files, so electron-builder ships the tree" };
  const missing = [];
  for (const js of walk(dir)) {
    const relJs = relative(dir, js).split("\\").join("/");
    if (!covered(relJs, files)) continue; // a file that is not shipped cannot break the package
    let src;
    try {
      src = readFileSync(js, "utf8");
    } catch {
      continue;
    }
    for (const m of src.matchAll(/require\(\s*['"](\.[^'"]+)['"]\s*\)/g)) {
      const base = normalize(join(dirname(relJs), m[1]));
      const hit = [base, base + ".js", base + ".cjs", base + ".json"].find((c) => existsSync(join(dir, c)));
      if (!hit) continue; // not a local file: node_modules or a runtime path
      if (!covered(hit.split("\\").join("/"), files)) missing.push({ from: relJs, target: hit });
    }
  }
  return { files, missing, why: "" };
}

function scan(root) {
  let names = [];
  try {
    names = readdirSync(root);
  } catch {
    return null;
  }
  const rows = [];
  for (const name of names) {
    const dir = join(root, name, "desk-src");
    if (!existsSync(dir)) continue;
    const r = missingRequires(dir);
    rows.push({ product: name, ...r });
  }
  return rows;
}

function selfTest() {
  const td = mkdtempSync(join(tmpdir(), "desk-files-"));
  try {
    const good = join(td, "good", "desk-src");
    mkdirSync(join(good, "app"), { recursive: true });
    writeFileSync(join(good, "package.json"), JSON.stringify({ build: { files: ["main.js", "updater.cjs", "update-check.cjs", "app/**/*"] } }));
    writeFileSync(join(good, "main.js"), "require('./app/page.js');\n");
    writeFileSync(join(good, "updater.cjs"), "require('./update-check.cjs');\n");
    writeFileSync(join(good, "update-check.cjs"), "module.exports = {};\n");
    writeFileSync(join(good, "app", "page.js"), "module.exports = {};\n");
    const bad = join(td, "bad", "desk-src");
    mkdirSync(join(bad, "app"), { recursive: true });
    writeFileSync(join(bad, "package.json"), JSON.stringify({ build: { files: ["main.js", "app/**/*"] } }));
    // the shipped entry requires a file the list does not carry - the defect this exists for
    writeFileSync(join(bad, "main.js"), "require('./app/page.js');\nrequire('./update-check.cjs');\n");
    writeFileSync(join(bad, "updater.cjs"), "require('./update-check.cjs');\n");
    writeFileSync(join(bad, "update-check.cjs"), "module.exports = {};\n");
    writeFileSync(join(bad, "app", "page.js"), "module.exports = {};\n");
    const rows = scan(td);
    const goodRow = rows.find((r) => r.product === "good");
    const badRow = rows.find((r) => r.product === "bad");
    const okGood = goodRow && goodRow.missing.length === 0;
    const okBad = badRow && badRow.missing.length === 1 && badRow.missing[0].target === "update-check.cjs";
    if (!okGood || !okBad) {
      console.log(`SELF-TEST FAIL: the clean tree reported ${JSON.stringify(goodRow && goodRow.missing)} and the planted one ${JSON.stringify(badRow && badRow.missing)}`);
      return 1;
    }
    console.log("SELF-TEST PASS: a required file that is shipped is accepted, and one that is not shipped is named");
    return 0;
  } finally {
    rmSync(td, { recursive: true, force: true });
  }
}

const args = process.argv.slice(2);
if (args.includes("--self-test")) process.exit(selfTest());
const rows = scan(ROOT);
if (!rows) {
  console.log("COULD-NOT-RUN: cannot read the tree at " + ROOT);
  process.exit(3);
}
let bad = 0;
for (const r of rows) {
  if (r.missing.length) {
    bad++;
    console.log(`${r.product}: ${r.missing.length} required file(s) not in build.files`);
    for (const m of r.missing) console.log(`  ${m.from} requires ${m.target}, which build.files does not ship`);
  } else {
    console.log(`${r.product}: ok (${(r.files || []).length} entries in build.files)${r.why ? " - " + r.why : ""}`);
  }
}
if (!rows.length) {
  console.log("COULD-NOT-RUN: no */desk-src found under " + ROOT);
  process.exit(3);
}
console.log(bad ? `\n${bad} product(s) would ship an app that requires a file it does not carry.` : "\nevery packaged app carries what it requires");
process.exit(bad ? 1 : 0);
