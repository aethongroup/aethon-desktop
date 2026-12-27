/* Stamp every local script in index.html with the page's own build id.
 *
 * A browser that holds an old app.js under the same URL can pair it with a new index.html, and the result is
 * a screen that throws instead of drawing. Stamping the URL from the build id means a new page asks for new
 * files, so the pair cannot mix. Run from the repo root after the build id is written:
 *
 *   node build/version-scripts.mjs index.html
 *
 * It is idempotent: a script already carrying ?v= is rewritten to the current build, never doubled.
 */
import { readFileSync, writeFileSync } from "node:fs";

const file = process.argv[2] || "index.html";
let html = readFileSync(file, "utf8");

const meta = /<meta\s+name="build"\s+content="([^"]+)"/.exec(html);
if (!meta) { console.error("no build meta tag in " + file); process.exit(1); }
const build = meta[1];

let n = 0;
html = html.replace(/<script\s+src="([^":]+?\.js)(\?[^"]*)?"/g, (m, src, q) => {
  n++;
  return `<script src="${src}?v=${encodeURIComponent(build)}"`;
});

writeFileSync(file, html);
console.log(`stamped ${n} script tags at ${build}`);
