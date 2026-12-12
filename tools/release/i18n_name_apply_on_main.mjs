/* Re-apply the name restore onto main's current packs, key by key.
 * A whole-commit cherry-pick conflicts in 72 pack files because main's packs have moved; but the restore
 * is a change to specific cells, not to files. So: for every key my restore changed, if main's current
 * value still lacks the name, take my value; if main's value already carries the name, main wins, because
 * its value is newer and already correct. Nothing else in main's packs is touched. */
import fs from 'node:fs';
import { execSync } from 'node:child_process';

/* The restore commit. It was written on a branch that had never been pushed, so this id used to point at
 * an object only one worktree could resolve - a script that cannot be re-run is not a record of anything.
 * It is reachable from a pushed ref now (refs/heads/lang/gates-and-tokens-kotb), and the check below
 * refuses to run when it is not, rather than failing later with a confusing "unknown revision".
 *
 * Do not repoint this at a later commit on the same branch to "refresh" it: the later commits change cells
 * too, and the difference against this commit's parent is what defines which cells are the restore. Pass
 * --restore <sha> to use another one deliberately. */
const MINE = (() => {
  const i = process.argv.indexOf('--restore');
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : '81f6a235f';
})();
const PUSHED_REF = 'refs/remotes/origin/lang/gates-and-tokens-kotb';
try {
  execSync(`git rev-parse --verify --quiet ${MINE}^{commit}`, { stdio: 'pipe' });
} catch (e) {
  console.error(`cannot resolve ${MINE} in this clone. Fetch it first: git fetch origin ${PUSHED_REF}`);
  process.exit(2);
}
try {
  execSync(`git merge-base --is-ancestor ${MINE} origin/lang/gates-and-tokens-kotb`, { stdio: 'pipe' });
} catch (e) {
  console.error(`${MINE} is not reachable from origin/lang/gates-and-tokens-kotb, so nobody else can fetch it. Refusing rather than producing a diff against a commit that is not in the repo.`);
  process.exit(2);
}
const NAMES = (() => {
  const d = JSON.parse(fs.readFileSync('tools/release/i18n-invariant-tokens.json', 'utf8'));
  return [...(d.tokens || []), ...(d.product_names || [])].sort((a, b) => b.length - a.length);
})();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lost = (src, out) => {
  for (const n of NAMES) {
    const re = new RegExp('(?<![\\p{L}])' + esc(n) + '(?![\\p{L}])', 'u');
    if (re.test(src) && !String(out).includes(n)) return n;
  }
  return null;
};
function parsePack(text) {
  const a = /window\.[A-Za-z_$][\w$]*\s*\[\s*["'][^"']+["']\s*\]\s*=/.exec(text);
  const start = a ? text.indexOf('{', a.index + a[0].length) : (text.trim().startsWith('{') ? text.indexOf('{') : -1);
  if (start < 0) return null;
  let e = -1, d = 0, q = false, es = false;
  for (let i = start; i < text.length; i++) { const c = text[i]; if (q) { if (es) es = false; else if (c === '\\') es = true; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{') d++; else if (c === '}') { d--; if (d === 0) { e = i; break; } } }
  if (e < 0) return null;
  try { return JSON.parse(text.slice(start, e + 1)); } catch (err) { return null; }
}
function setValue(text, key, value) {
  const q = JSON.stringify(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(' + q + '\\s*:\\s*)"(?:[^"\\\\]|\\\\.)*"');
  if (!re.test(text)) return null;
  return text.replace(re, (_m, pre) => pre + JSON.stringify(value));
}

const files = execSync(`git show --name-only --pretty=format: ${MINE}`, { encoding: 'utf8' }).split('\n').filter((f) => f && f.includes('/i18n/') && (f.endsWith('.js') || f.endsWith('.json')));
const report = [];
let touched = 0, applied = 0, keptMain = 0, absent = 0;
for (const f of files) {
  if (!fs.existsSync(f)) { absent++; continue; }
  const parentText = execSync(`git show ${MINE}^:${f}`, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const mineText = execSync(`git show ${MINE}:${f}`, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const p = parsePack(parentText), m = parsePack(mineText);
  if (!p || !m) { report.push({ f, state: 'unparsed' }); continue; }
  const changed = Object.keys(m).filter((k) => m[k] !== p[k]);
  if (!changed.length) continue;
  let text = fs.readFileSync(f, 'utf8');
  const cur = parsePack(text);
  if (!cur) { report.push({ f, state: 'main-unparsed' }); continue; }
  let did = 0;
  for (const k of changed) {
    if (!(k in cur)) { absent++; continue; }
    if (!lost(k, cur[k])) { keptMain++; continue; }   // main's value is newer and already carries the name
    const next = setValue(text, k, m[k]);
    if (!next) continue;
    text = next; did++; applied++;
  }
  if (did) { fs.writeFileSync(f, text); touched++; }
  report.push({ f, changed: changed.length, applied: did });
}
fs.writeFileSync('/tmp/nameapply-report.json', JSON.stringify({ files: files.length, touched, applied, keptMain, absent, report }, null, 1));
console.log(`files in the restore: ${files.length}, packs touched: ${touched}, cells re-applied: ${applied}, main already correct: ${keptMain}, key gone from main: ${absent}`);
