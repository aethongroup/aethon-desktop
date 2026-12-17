#!/usr/bin/env node
// Does the router notice that the document is behind, for a product that once shipped a per-platform
// tag family?
//
// The functions under test are extracted from the worker's own source text and run here, so this test
// cannot pass against a copy that has drifted from what deploys. `--worker` points it at any version:
// run it against the file and against the version before a change to see it fail and pass.
//
// Usage:
//   node tools/release/datum-dl-worker/newest-tag-test.mjs
//   node tools/release/datum-dl-worker/newest-tag-test.mjs --worker /tmp/worker-before.js
//
// Exit 0 all cases landed, 1 a case landed wrong, 3 the source could not be read or a function was
// missing (a case that could not run is not a pass).

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const workerPath = args.includes("--worker") ? args[args.indexOf("--worker") + 1] : join(here, "worker.js");

let source;
try {
  source = readFileSync(workerPath, "utf8");
} catch (e) {
  console.log(`COULD-NOT-MEASURE the worker source could not be read at ${workerPath}: ${e.message}`);
  process.exit(3);
}

function extract(name) {
  const start = source.indexOf(`function ${name}(`);
  if (start === -1) return null;
  let depth = 0, i = source.indexOf("{", start);
  const from = i;
  for (; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}") {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return null;
}

const wanted = ["familyMatch", "semverParts", "versionIsNewer", "cmpTagsDesc", "newestTagFor", "computeNewestTag", "newerAcross", "documentIsBehind"];
const pieces = [];
const missing = [];
for (const name of wanted) {
  const src = extract(name);
  if (src) pieces.push(src);
  else if (name !== "newerAcross" && name !== "documentIsBehind") missing.push(name); // these two exist only after the fix
}
if (missing.length) {
  console.log(`COULD-NOT-MEASURE the worker source is missing ${missing.join(", ")}, so no case can run against it`);
  process.exit(3);
}

/* What the extracted code asks the world for: tag names, and the release list.
   Both answer from one fixture per case. The release list is the one that decides the newest tag now -
   by publication time, because a tag name is not an ordering (PRISM's web tags carry commit-derived
   build ids, and reading "1a50dd0" as a version put a ten-day-old release ahead of tonight's). So each
   case states when its tags were published, and the list is ordered from that: a case that wanted a
   particular answer from version numbers alone would be testing the behaviour that was removed. */
const fixtures = { tags: {}, releases: [] };
const scope = {
  Promise,
  tagsFor: async (_env, _repo, pre) => ({ ok: true, tags: fixtures.tags[pre] || [] }),
  releases: async () => fixtures.releases,
  /* newestTagFor holds its answer in the edge cache for a minute; here the cache is a pass-through, so a
     case still measures the ordering and not the caching. */
  cachedJson: async (_key, _refresh, produce) => produce(),
  CACHE_VERSION: 'test',
};
const factory = new Function(
  "scope",
  `var tagsFor = scope.tagsFor;
   var releases = scope.releases;
   var cachedJson = scope.cachedJson;
   var CACHE_VERSION = scope.CACHE_VERSION;
   ${pieces.join("\n")}
   return { newestTagFor, versionIsNewer, familyMatch, documentIsBehind: typeof documentIsBehind === "function" ? documentIsBehind : null };`
);
const api = factory(scope);

// The route as the router builds it for a mac answer: the retired per-platform family first, then the
// live desk family, which is exactly prefixesFor(p, "mac") for a product that moved.
const MAC_PREFIXES = ["lucid-mac-v", "lucid-desktop-v"];

function newest(prefixes) {
  return api.newestTagFor(null, "aethongroup/aethon-desktop", prefixes, false);
}

// The document route's own test, called here as the worker calls it. A worker version that does not have
// it yet is the version before the fix, and the case that needs it fails there - which is the point.
function behind(newestTag, rowTag, prefixes) {
  if (typeof api.documentIsBehind !== "function") {
    // Pre-fix shape: one prefix for both tags. Kept so the planted fault is the old behaviour, not a throw.
    if (!newestTag || newestTag === rowTag) return false;
    const pre = prefixes.filter((x) => api.familyMatch(newestTag, x))[0] || prefixes[0];
    return api.versionIsNewer(newestTag, rowTag, pre);
  }
  return api.documentIsBehind(newestTag, rowTag, prefixes);
}

const cases = [
  {
    name: "a retired family whose newest tag is older than the live family's still finds the live tag",
    tags: { "lucid-mac-v": ["lucid-mac-v1.9.95", "lucid-mac-v1.9.97"], "lucid-desktop-v": ["lucid-desktop-v1.10.21", "lucid-desktop-v1.10.22"] },
    published: { "lucid-mac-v1.9.95": "2026-12-07T00:00:00Z", "lucid-mac-v1.9.97": "2026-12-08T00:00:00Z", "lucid-desktop-v1.10.21": "2026-12-09T00:00:00Z", "lucid-desktop-v1.10.22": "2026-12-10T00:00:00Z" },
    wantNewest: "lucid-desktop-v1.10.22",
    row: "lucid-desktop-v1.10.21",
    wantBehind: true,
  },
  {
    name: "and a document that already names the newest tag is not called behind",
    tags: { "lucid-mac-v": ["lucid-mac-v1.9.97"], "lucid-desktop-v": ["lucid-desktop-v1.10.21", "lucid-desktop-v1.10.22"] },
    published: { "lucid-mac-v1.9.97": "2026-12-08T00:00:00Z", "lucid-desktop-v1.10.21": "2026-12-09T00:00:00Z", "lucid-desktop-v1.10.22": "2026-12-10T00:00:00Z" },
    wantNewest: "lucid-desktop-v1.10.22",
    row: "lucid-desktop-v1.10.22",
    wantBehind: false,
  },
  {
    name: "a retired family that is genuinely the newest still wins, which is why the list was ordered",
    tags: { "lucid-mac-v": ["lucid-mac-v1.9.99"], "lucid-desktop-v": ["lucid-desktop-v1.9.50"] },
    // Published later, and a smaller number: publication time decides, which is the whole point of the case.
    published: { "lucid-mac-v1.9.99": "2026-12-10T00:00:00Z", "lucid-desktop-v1.9.50": "2026-12-09T00:00:00Z" },
    wantNewest: "lucid-mac-v1.9.99",
    row: "lucid-desktop-v1.9.50",
    wantBehind: true,
  },
  {
    name: "only the retired family has tags, so it answers and nothing else is invented",
    tags: { "lucid-mac-v": ["lucid-mac-v1.9.97"] },
    published: { "lucid-mac-v1.9.97": "2026-12-08T00:00:00Z" },
    wantNewest: "lucid-mac-v1.9.97",
    row: "lucid-mac-v1.9.97",
    wantBehind: false,
  },
  {
    name: "the live family is newer by a minor bump, not just a patch",
    tags: { "lucid-mac-v": ["lucid-mac-v1.9.97"], "lucid-desktop-v": ["lucid-desktop-v1.10.0"] },
    published: { "lucid-mac-v1.9.97": "2026-12-08T00:00:00Z", "lucid-desktop-v1.10.0": "2026-12-09T00:00:00Z" },
    wantNewest: "lucid-desktop-v1.10.0",
    row: "lucid-mac-v1.9.97",
    wantBehind: true,
  },
];

let bad = 0;
for (const c of cases) {
  fixtures.tags = c.tags;
  /* The release list for this case, newest first, built from the publication times it declares. */
  /* In the shape releases() actually returns: {tag, at}, where at is epoch milliseconds. The first
     version of this harness used tag_name/published_at and the function under test read neither, so the
     fixture was measuring a shape the worker never sees. */
  fixtures.releases = Object.entries(c.published || {})
    .map(([tag, published_at]) => ({ tag, at: Date.parse(published_at), assets: [] }))
    .sort((a, b) => b.at - a.at);
  let gotNewest, gotBehind, err = null;
  try {
    gotNewest = await newest(MAC_PREFIXES);
    gotBehind = behind(gotNewest, c.row, MAC_PREFIXES);
  } catch (e) {
    err = e.message;
  }
  if (err) {
    bad++;
    console.log(`FAIL  ${c.name}\n      threw: ${err}`);
    continue;
  }
  if (gotNewest !== c.wantNewest || gotBehind !== c.wantBehind) {
    bad++;
    console.log(`FAIL  ${c.name}\n      newest: wanted ${c.wantNewest}, got ${gotNewest}\n      behind: wanted ${c.wantBehind}, got ${gotBehind}`);
  } else {
    console.log(`ok    ${c.name} -> newest ${gotNewest}, behind ${gotBehind}`);
  }
}

console.log(bad === 0
  ? `newest-tag-test: PASS (${cases.length} cases against ${workerPath})`
  : `newest-tag-test: FAIL (${bad} of ${cases.length} cases against ${workerPath})`);
process.exit(bad === 0 ? 0 : 1);
