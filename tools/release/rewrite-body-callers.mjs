#!/usr/bin/env node
// EVERY CALLER OF rewrite-body.sh MUST PASS THE FLAGS THAT SCRIPT NOW REQUIRES.
//
// Why this exists: rewrite-body.sh began refusing a call with no --commit on 2026-12-31 13:28Z (7f38e0d1b), and
// not one of its five callers was updated. Every release path in the fleet then exited 2 at its body write, and
// it was found four hours later by reading an exit code in a failed Windows leg. A rule that lands in a writer
// is a rule every caller has to hear about, and nothing was telling them.
//
// So this is a static check, not a fixture and not a runtime probe: it finds every call site in the tree, reads
// the flags each one passes, and names the callers that have not caught up. When the writer gains a required
// flag, add it to REQUIRED below and this goes red on the callers nobody updated, at the moment it lands.
//
// Two properties it must keep to be worth having, both driven by --self-test:
//   - a caller it cannot parse is a failure, not a skip. A call whose flags are built in an array or passed as
//     "$@" cannot be read, and a caller nobody read is a caller nobody checked.
//   - it must fail on a planted caller that omits the flag, because a check that has never failed is not a check.
import { readFileSync, readdirSync, statSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

// Add a flag here when rewrite-body.sh starts requiring it, and this names every caller that has not.
const REQUIRED = ['--commit'];
const TARGET = 'rewrite-body.sh';
// The self-test drives the refusals on purpose, and the writer names itself in its usage text.
const SKIP = new Set(['rewrite-body.sh', 'rewrite-body-test.sh', 'rewrite-body-callers.mjs']);

function callSites(file, text) {
  const lines = text.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.includes(TARGET)) continue;
    const trimmed = line.trim();
    // A comment that mentions the script is documentation, not a call. A line that starts with '#' is not one.
    if (trimmed.startsWith('#')) continue;
    // A call is a shell invocation of the script. Prose that names it - a workflow input's description, a comment
    // that survived the '#' test inside a YAML block - is not a call, and reading it as one would fail a file that
    // calls nothing.
    if (!/(^|[\s"'])bash\s[^\n]*rewrite-body\.sh/.test(line)) continue;
    // The call text is this line and every continuation, so a multi-line call is read whole.
    let call = line;
    let j = i;
    while (/\\\s*$/.test(lines[j]) && j + 1 < lines.length) { j++; call += '\n' + lines[j]; }
    out.push({ line: i + 1, call });
    i = j;
  }
  return out;
}

function flagsOf(call) {
  // A call whose flags come from an array or "$@" cannot be read here, and guessing what it passes is how a
  // check starts agreeing with whatever it is looking at.
  if (/\$\{[A-Za-z_][A-Za-z0-9_]*\[@\]\}/.test(call) || /"\$@"/.test(call)) return null;
  const flags = new Set();
  for (const m of call.matchAll(/(^|[\s'"])--[a-z][a-z0-9-]*/g)) flags.add(m[2] || m[0].trim());
  return flags;
}

function scan(root) {
  const files = [];
  const add = (dir) => {
    let names = [];
    try { names = readdirSync(dir); } catch { return; }
    for (const n of names) {
      const p = join(dir, n);
      if (statSync(p).isDirectory()) continue;
      if (/\.(ya?ml|sh)$/.test(n)) files.push(p);
    }
  };
  add(join(root, '.github', 'workflows'));
  add(join(root, 'tools', 'release'));
  const problems = [];
  let seen = 0;
  for (const f of files) {
    if (SKIP.has(f.split('/').pop())) continue;
    const text = readFileSync(f, 'utf8');
    for (const site of callSites(f, text)) {
      seen++;
      const where = `${relative(root, f)}:${site.line}`;
      const flags = flagsOf(site.call);
      if (flags === null) { problems.push(`${where}: the flags this call passes cannot be read here (they come from an array or "$@"), so nobody has checked it`); continue; }
      const missing = REQUIRED.filter((r) => !flags.has(r));
      if (missing.length) problems.push(`${where}: passes ${[...flags].sort().join(' ') || 'no flags'}, and the writer now requires ${missing.join(' ')}`);
    }
  }
  return { seen, problems };
}

function main() {
  const args = process.argv.slice(2);
  const rootIdx = args.indexOf('--root');
  const here = dirname(fileURLToPath(import.meta.url));
  const root = rootIdx >= 0 ? args[rootIdx + 1] : join(here, '..', '..');

  if (args.includes('--self-test')) {
    const tmp = mkdtempSync(join(tmpdir(), 'rbc-'));
    const drive = (name, body, wantRed) => {
      const dir = join(tmp, name);
      mkdirSync(join(dir, '.github', 'workflows'), { recursive: true });
      mkdirSync(join(dir, 'tools', 'release'), { recursive: true });
      writeFileSync(join(dir, '.github', 'workflows', 'w.yml'), body);
      const { problems } = scan(dir);
      const red = problems.length > 0;
      if (red !== wantRed) { console.log(`FAIL: ${name} ${wantRed ? 'was not refused' : 'was refused'}: ${problems.join('; ') || 'no problem found'}`); return false; }
      console.log(`PASS ${name}: ${red ? 'refused' : 'accepted'}${red ? ` (${problems[0].split(': ').pop()})` : ''}`);
      return true;
    };
    let ok = true;
    ok = drive('a-caller-with-the-flag', 'run: |\n  bash tools/release/rewrite-body.sh --repo o/r --tag t --commit "$SRC" --line "x"\n', false) && ok;
    ok = drive('a-caller-without-the-flag', 'run: |\n  bash tools/release/rewrite-body.sh --repo o/r --tag t --require "$SRC" --line "x"\n', true) && ok;
    ok = drive('a-caller-that-cannot-be-read', 'run: |\n  bash tools/release/rewrite-body.sh "${ARGS[@]}"\n', true) && ok;
    ok = drive('a-multi-line-caller-with-the-flag', 'run: |\n  bash tools/release/rewrite-body.sh --repo o/r \\\n    --tag t --commit "$SRC" \\\n    --line "x"\n', false) && ok;
    ok = drive('a-comment-that-mentions-the-script', 'run: |\n  # see tools/release/rewrite-body.sh for the rule\n  echo done\n', false) && ok;
    rmSync(tmp, { recursive: true, force: true });
    if (!ok) { console.log('rewrite-body-callers: self-test FAILED'); process.exit(1); }
    console.log('rewrite-body-callers: self-test passed');
    process.exit(0);
  }

  const { seen, problems } = scan(root);
  if (problems.length) {
    console.log(`FAIL: ${problems.length} of ${seen} caller(s) of ${TARGET} do not pass what it now requires:`);
    for (const p of problems) console.log('  ' + p);
    process.exit(1);
  }
  console.log(`the ${seen} caller(s) of ${TARGET} all pass ${REQUIRED.join(' ')}`);
}

main();
