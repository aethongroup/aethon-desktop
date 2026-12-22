// The object's class carries copies of the schema and the demo seed, because wrangler bundles modules and not
// .sql files. A copy that drifts is a production table that disagrees with the tree, so the build refuses one.
import fs from "node:fs";

const src = fs.readFileSync("deploy/src/maktab-db.js", "utf8");
let bad = 0;
for (const [name, file] of [["SCHEMA_SQL", "maktab/worker/schema.sql"], ["SEED_SQL", "maktab/worker/seed.sql"]]) {
  const want = fs.readFileSync(file, "utf8");
  const at = src.indexOf("export const " + name + " = ");
  if (at < 0) { console.log("MISSING  " + name + " is not in deploy/src/maktab-db.js"); bad++; continue; }
  const start = src.indexOf('"', at);
  const end = src.indexOf('";\n', start);
  if (start < 0 || end < 0) { console.log("UNREADABLE  " + name + " is not one JSON string in deploy/src/maktab-db.js"); bad++; continue; }
  const got = JSON.parse(src.slice(start, end + 1));
  if (got === want) console.log("ok  " + name + " matches " + file);
  else { console.log("DRIFT  " + name + " in deploy/src/maktab-db.js differs from " + file + " - the object would create tables or rows the tree does not describe"); bad++; }
}
if (bad) process.exit(1);
