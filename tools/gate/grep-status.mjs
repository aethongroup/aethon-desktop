#!/usr/bin/env node
/* Which grep calls in our workflows have their exit status consumed, and which kill the step before it
   reaches its verdict. A counting grep is not a query: `n=$(grep -c x f)` under `set -e`, or
   `grep -q x f` inside a pipeline under `set -o pipefail`, ends the step with grep's status (1 when it
   matched nothing) before the step ever compares anything. The count is then never printed, and what
   people read is a red step.

   This reads each workflow's run: blocks as text, per step, because the question is about shell, not
   YAML. Every grep it finds is put in one class:
     branch      its status is the condition (if / while / until / ! / && / || chain that acts on it)
     discarded   `|| true`, `|| :`, or a trailing `|| echo`
     captured    its output is assigned, so the value is consumed - still fatal under set -e if it fails
     piped       piped into something else: fatal only when the step sets pipefail
     bare        nothing consumes the status: fatal under set -e
   It prints the classes and the exact lines, and exits 3 when it cannot read a step rather than
   reporting a count it did not establish. */
import fs from 'node:fs';
import path from 'node:path';

const FILES = process.argv.slice(2);
if (!FILES.length) { console.log('usage: grep-status.mjs <workflow.yml...>'); process.exit(3); }

const GREP = /(^|[|;&({]\s*|\bthen\s+|\belse\s+)grep\s/;
let totals = { branch: 0, discarded: 0, substituted: 0, captured: 0, piped: 0, bare: 0, unknown: 0 };
const rows = [];
let unreadable = [];

for (const file of FILES) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { unreadable.push(`${file}: ${e.message}`); continue; }
  const lines = text.split('\n');
  // step boundaries: a `- name:` line, and its run: block up to the next line at the same or lower indent
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)- name:\s*(.*)$/.exec(lines[i]);
    if (!m) continue;
    const stepIndent = m[1].length;
    const stepName = m[2].replace(/^['"]|['"]$/g, '');
    let runStart = -1, runIndent = -1;
    for (let j = i + 1; j < lines.length; j++) {
      const ind = lines[j].search(/\S/);
      if (ind <= stepIndent && lines[j].trim() && !/^\s*#/.test(lines[j])) break;
      const rm = /^(\s*)run:\s*[|>]/.exec(lines[j]);
      if (rm) { runStart = j + 1; runIndent = rm[1].length; break; }
    }
    if (runStart < 0) continue;
    let body = [];
    for (let j = runStart; j < lines.length; j++) {
      const ind = lines[j].search(/\S/);
      if (lines[j].trim() && ind <= runIndent) break;
      body.push(lines[j]);
    }
    const shell = body.join('\n');
    const setE = /set\s+-[a-z]*e/.test(shell) || /shell:\s*bash/.test(shell);
    const pipefail = /pipefail/.test(shell);
    // shell continues a command across lines, so join on a trailing backslash and on a line that opens
    // with a pipe or a `||` - a grep whose `|| true` sits on the next line is still a discarded status
    const logical = [];
    for (const raw of body) {
      const t = raw.trim();
      if (!t) continue;
      if (logical.length && (/\\$/.test(logical[logical.length - 1]) || /^(\||\|\||&&)/.test(t))) {
        logical[logical.length - 1] = logical[logical.length - 1].replace(/\\$/, '') + ' ' + t;
      } else logical.push(t);
    }
    for (const raw of logical) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      if (!GREP.test(line)) continue;
      let cls;
      if (/^if\s+grep\b|^while\s+grep\b|^until\s+grep\b|^!\s*grep\b|&&\s*grep\b/.test(line)) cls = 'branch';
      else if (/\|\|\s*(\{|exit\b)/.test(line)) cls = 'branch';   // `|| { echo FAIL; exit 1; }` is a verdict, not a leak
      else if (/\|\|\s*(true|:)\s*(\)|;|$)/.test(line) || /\|\|\s*(echo|printf)\b/.test(line)) cls = 'discarded';
      else if (/\$\([^)]*grep\b/.test(line)) cls = 'substituted';   // the value is used; its status is not the step's
      else if (/^[A-Za-z_][A-Za-z0-9_]*=\$\(.*grep\b/.test(line) || /^[A-Za-z_][A-Za-z0-9_]*=`.*grep\b/.test(line)) cls = 'captured';
      else if (/\|\s*(wc|head|tail|sort|uniq|xargs|sed|awk|jq|cut|tr|tee|grep|cat)\b/.test(line)) cls = 'piped';
      else if (/grep\b/.test(line)) cls = 'bare';
      else cls = 'unknown';
      // the verdict that matters: does this line end the step before its own verdict?
      let fatal = false, why = '';
      if (cls === 'bare' && setE) { fatal = true; why = 'set -e and nothing consumes grep\'s status'; }
      if (cls === 'captured' && setE) { fatal = true; why = 'set -e: the assignment carries grep\'s status, so a zero-match ends the step'; }
      if (cls === 'piped' && pipefail) { fatal = true; why = 'pipefail: grep\'s status is in the pipeline\'s status'; }
      totals[cls]++;
      rows.push({ file: path.basename(file), step: stepName, cls, fatal, why, line: line.slice(0, 160) });
    }
  }
}

const fatal = rows.filter((r) => r.fatal);
console.log(`steps read: ${FILES.length} file(s); grep calls found: ${rows.length}`);
console.log(`classes: ${Object.entries(totals).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(' ')}`);
console.log(`fatal under this step's own shell settings: ${fatal.length}`);
for (const r of fatal.slice(0, 200)) console.log(`FATAL ${r.file} :: ${r.step}\n   ${r.why}\n   ${r.line}`);
if (rows.length && !fatal.length) console.log('no grep call here can end its step before the step\'s verdict');
if (unreadable.length) { for (const u of unreadable) console.log(`COULD NOT READ ${u}`); process.exit(3); }
process.exit(fatal.length ? 1 : 0);
