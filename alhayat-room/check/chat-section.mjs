/* THE CHAT SECTION'S PLACE IN THE PAGE, AND WHETHER ITS WORDS EXIST.
   Two things went wrong on this lane twice: a patch that put the section somewhere else, and strings used by
   a new screen that nobody added to the packs (a missing key renders as its own name - "nums" - to a student).
   This checks the tree, not a claim: exactly one mount point, in the right place, and every key the section
   asks for present in both languages.
   Run: node check/chat-section.mjs */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const app = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "app");
let cases = 0, failed = 0;
const check = (n, ok, d) => { console.log(`${ok ? "PASS" : "FAIL"} chat-section: ${n}${ok ? "" : " -> " + JSON.stringify(d)}`); ok ? cases++ : failed++; };

const page = fs.readFileSync(path.join(app, "app.js"), "utf8");
const chat = fs.readFileSync(path.join(app, "chat.js"), "utf8");
const html = fs.readFileSync(path.join(app, "index.html"), "utf8");

/* 1. one mount point, and only one */
const mounts = page.split("window.CHAT.section()").length - 1;
check("the page mounts the section exactly once", mounts === 1, mounts);

/* 2. and it sits between the presence row and the workspace host */
const at = page.indexOf("window.CHAT.section()");
const ppl = page.lastIndexOf('<div class="ppl">', at);
const ws = page.indexOf('<div id="wsHost">', at);
check("the mount sits after the .ppl presence row", ppl >= 0 && ppl < at, { ppl, at });
check("the mount sits before #wsHost", ws > at, { at, ws });
check("nothing else in the page or the shell draws a .chatsec", !/chatsec/.test(html) && (page.match(/chatsec/g) || []).length === 0,
  { html: /chatsec/.test(html), page: (page.match(/chatsec/g) || []).length });

/* 3. one section per screen, never two in one return */
const returns = chat.split("return `").slice(1);
const doubled = returns.filter((r) => (r.split('class="sect chatsec"').length - 1) > 1).length;
check("no screen returns two .chatsec sections", doubled === 0, doubled);

/* 4. every word the section asks for exists, in both languages. The section keeps its own table (T) rather
   than reading the app's packs, which is the right call for a self-contained section and the wrong thing for
   a check to assume - so the check reads the table the section actually uses. */
const start = chat.indexOf("const T = {");
const end = chat.indexOf("\n  };", start);
const table = chat.slice(start, end + 4);
const ctx = { T: null };
vm.createContext(ctx);
vm.runInContext(table.replace("const T = ", "T = "), ctx);
const packs = ctx.T;
const keys = [...new Set([...chat.matchAll(/\bt\("([a-z0-9_]+)"\)/g)].map((m) => m[1]))].sort();
/* every language the table carries, not the two it happened to have when this was written: a language added
   without its keys is the same defect as a missing key, and a list typed here would never see it. */
const langs = Object.keys(packs);
const missing = {};
for (const lang of langs) {
  missing[lang] = keys.filter((k) => !packs[lang] || packs[lang][k] === undefined);
  check(`every key the section uses exists in ${lang} (${keys.length} keys)`, missing[lang].length === 0, missing[lang]);
}

console.log(`CASES RUN: ${cases}`);
process.exit(failed ? 1 : 0);
