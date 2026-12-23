#!/usr/bin/env node
/* THE UPDATE FILE MUST NAME A FILE THE RELEASE ACTUALLY CARRIES.
 *
 * electron-updater reads latest.yml, takes its `path` (and every `files[].url`) and fetches that asset from the
 * same release. Measured 2026-12-23 on alhayat-room-desktop-v1.5.75: latest.yml named "Al-Hayat Room-1.5.75-x64.exe"
 * with spaces, the release carried "Al-Hayat.Room-1.5.75-x64.exe" with dots, and the updater's own URL answered
 * 404 - so every installed copy of that build could never update itself.
 *
 * The check that was supposed to catch it, inside desktop-release.yml, was
 *     grep -qE -- "- url: $EXE_RE$" latest.yml
 * built from the same $EXE variable that wrote the line. A pattern made from the value it checks can never fail,
 * which is the same defect class as a check that reads exit 3 as success.
 *
 * So this reads the OTHER side: the asset list the release publishes, from the API, and compares. It runs on every
 * published release and can be pointed at one release on demand.
 *
 * usage: node tools/release/check-update-feed.mjs --repo owner/name --tag <tag>
 *        (GH_TOKEN or gh's own auth is used)
 */
import { execFileSync } from "node:child_process";

const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const repo = arg("--repo", "aethongroup/aethon-desktop");
const tag = arg("--tag", "");
if (!tag) { console.error("usage: check-update-feed.mjs --repo owner/name --tag <tag>"); process.exit(2); }

const gh = (args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
const rel = JSON.parse(gh(["api", `repos/${repo}/releases/tags/${tag}`]));
const assets = new Set(rel.assets.map((a) => a.name));
const latest = rel.assets.find((a) => a.name === "latest.yml");
if (!latest) { console.log(`ok: ${tag} carries no latest.yml, so there is no update feed to check`); process.exit(0); }

const body = gh(["release", "download", tag, "--repo", repo, "--pattern", "latest.yml", "--output", "-", "--clobber"]);
const named = [...body.matchAll(/^\s*(?:-\s*url|path):\s*(.+?)\s*$/gm)].map((m) => m[1].replace(/^["']|["']$/g, ""));
if (!named.length) { console.error(`FAIL: ${tag}'s latest.yml names no file at all`); process.exit(1); }

const missing = named.filter((n) => !assets.has(n));
console.log(`assets: ${[...assets].filter((a) => !a.endsWith(".sha256") && a !== "latest.yml").join(", ")}`);
console.log(`latest.yml names: ${[...new Set(named)].join(", ")}`);
if (missing.length) {
  console.error(`FAIL: ${tag}: latest.yml names ${missing.length} file(s) the release does not carry:`);
  for (const m of missing) {
    const near = [...assets].find((a) => a.replace(/[.\s]/g, "") === m.replace(/[.\s]/g, ""));
    console.error(`  - "${m}"${near ? `  (the release carries "${near}" - the same name with different punctuation)` : ""}`);
  }
  console.error("  The in-app updater fetches exactly the name in latest.yml, so it would answer 404 and no installed copy could update itself.");
  process.exit(1);
}
console.log(`ok: ${tag}: every name in latest.yml is an asset this release carries`);
