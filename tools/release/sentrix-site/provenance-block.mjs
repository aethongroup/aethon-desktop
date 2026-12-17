#!/usr/bin/env node
// The measured block in sentrix-engine/deployed/PROVENANCE.md, written by the job that writes the file.
//
// The note explains why a bundle is committed instead of source - a decision, and a person's to write. The
// facts about the artifact itself (its size and its sha256) move every time the snapshot job rewrites
// worker.mjs, and a hand-written copy of them drifted six megabytes behind the file it described: measured
// 2026-12-17, the note said 979,227 bytes while the file was 6,416,172, because the job rewrote the file and
// never touched the note. So the facts live in one delimited block that this tool owns, and everything
// outside the markers is left byte-identical - the job must not be able to rewrite a decision.
//
//   --write <worker file> <note>   rewrite the block from the file on disk. Idempotent: when the block
//                                  already records this size and hash, the note is not touched, so an
//                                  unchanged artifact does not create a commit.
//   --check <worker file> <note>   the gate. Fails when the block and the file disagree.
//   --self-test                    prove both of the above, including that the prose survives a write.
//
// exit: 0 the block describes the file; 1 it does not; 3 the block or a field in it could not be read.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const BEGIN = '<!-- measured:begin -->';
const END = '<!-- measured:end -->';

const die = (code, msg) => {
  console.error(msg);
  process.exit(code);
};

function measured(workerPath) {
  const bytes = readFileSync(workerPath);
  return { size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}

function blockFor({ size, sha256 }, at) {
  return [
    BEGIN,
    '<!-- Written by tools/release/sentrix-site/provenance-block.mjs --write, in the job that writes the file.',
    '     Do not edit by hand: the gate provenance-block.mjs --check fails when this block and the file',
    '     disagree. Everything outside these markers is written by a person and is never touched here. -->',
    `- File: \`${'sentrix-engine/deployed/worker.mjs'}\``,
    `- Size: ${size} bytes`,
    `- SHA-256: \`${sha256}\``,
    `- Block written at: ${at}`,
    END,
  ].join('\n');
}

function readBlock(text) {
  const b = text.indexOf(BEGIN);
  const e = text.indexOf(END);
  if (b === -1 || e === -1 || e < b) return { missing: 'no measured block between the markers' };
  const body = text.slice(b, e + END.length);
  const size = /^- Size: (\d+) bytes$/m.exec(body);
  const sha = /^- SHA-256: `([0-9a-f]{64})`$/m.exec(body);
  if (!size) return { missing: 'the block carries no "- Size: <n> bytes" line' };
  if (!sha) return { missing: 'the block carries no "- SHA-256: `<64 hex>`" line' };
  return { size: Number(size[1]), sha256: sha[1], body };
}

function splice(text, block) {
  const b = text.indexOf(BEGIN);
  const e = text.indexOf(END);
  if (b !== -1 && e !== -1 && e > b) return text.slice(0, b) + block + text.slice(e + END.length);
  const heading = '## What this file is';
  const h = text.indexOf(heading);
  if (h === -1) throw new Error(`no "${heading}" heading to place the block under`);
  const lineEnd = text.indexOf('\n', h) + 1;
  return text.slice(0, lineEnd) + '\n' + block + '\n' + text.slice(lineEnd).replace(/^\n+/, '\n');
}

function write(workerPath, notePath) {
  const facts = measured(workerPath);
  const text = readFileSync(notePath, 'utf8');
  const have = readBlock(text);
  if (!have.missing && have.size === facts.size && have.sha256 === facts.sha256) {
    console.log(`provenance-block: the note already describes this file (${facts.size} bytes, ${facts.sha256.slice(0, 12)})`);
    return 0;
  }
  const at = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const next = splice(text, blockFor(facts, at));
  writeFileSync(notePath, next);
  console.log(`provenance-block: wrote the block for ${facts.size} bytes, sha256 ${facts.sha256}`);
  return 0;
}

function check(workerPath, notePath) {
  const facts = measured(workerPath);
  let text;
  try {
    text = readFileSync(notePath, 'utf8');
  } catch (e) {
    return die(3, `provenance-block: the note could not be read (${notePath}): ${e.message}`);
  }
  const have = readBlock(text);
  if (have.missing) return die(3, `provenance-block: ${have.missing}, so nothing ties ${notePath} to ${workerPath}`);
  const bad = [];
  if (have.size !== facts.size) bad.push(`size: the note says ${have.size} bytes, the file is ${facts.size}`);
  if (have.sha256 !== facts.sha256) bad.push(`sha256: the note says ${have.sha256}, the file is ${facts.sha256}`);
  if (bad.length) {
    return die(1, `provenance-block: the note does not describe this file - ${bad.join('; ')}. Run --write in the job that writes the file, not by hand.`);
  }
  console.log(`provenance-block: the note describes this file (${facts.size} bytes, ${facts.sha256.slice(0, 12)})`);
  return 0;
}

function selfTest() {
  const dir = mkdtempSync(path.join(tmpdir(), 'provenance-block-'));
  const worker = path.join(dir, 'worker.mjs');
  const note = path.join(dir, 'PROVENANCE.md');
  const prose = [
    '# Deployed baseline',
    '',
    '## What this file is',
    '',
    '- A decision a person made, which this tool must never rewrite.',
    '',
    '## Why a bundle is committed instead of source',
    '',
    'Because the source project is not in any repository.',
    '',
  ].join('\n');
  let failures = 0;
  const checkCase = (name, ok, detail = '') => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` - ${detail}` : ''}`);
    if (!ok) failures += 1;
  };
  const run = (args) => spawnSync(process.execPath, [new URL(import.meta.url).pathname, ...args], { encoding: 'utf8' });

  writeFileSync(worker, 'console.log("first build");\n');
  writeFileSync(note, prose);

  let r = run(['--check', worker, note]);
  checkCase('a note with no block is refused, exit 3', r.status === 3, `exit ${r.status}: ${r.stderr.trim()}`);

  r = run(['--write', worker, note]);
  checkCase('--write exits 0', r.status === 0, r.stderr.trim());
  const written = readFileSync(note, 'utf8');
  const facts = measured(worker);
  checkCase('the block records the real size and hash',
    written.includes(`- Size: ${facts.size} bytes`) && written.includes(facts.sha256));
  const outside = (t) => t.replace(/<!-- measured:begin -->[\s\S]*?<!-- measured:end -->\n\n/, '');
  checkCase('the prose outside the markers is unchanged',
    outside(written) === outside(prose),
    JSON.stringify([outside(prose), outside(written)]));

  r = run(['--check', worker, note]);
  checkCase('--check passes on a written block', r.status === 0, r.stderr.trim());

  const before = readFileSync(note, 'utf8');
  r = run(['--write', worker, note]);
  checkCase('a second --write on an unchanged file does not touch the note',
    r.status === 0 && readFileSync(note, 'utf8') === before, r.stdout.trim());

  writeFileSync(worker, 'console.log("second build, one byte longer");\n');
  r = run(['--check', worker, note]);
  checkCase('a changed file fails the check, exit 1', r.status === 1, `exit ${r.status}`);
  checkCase('the failure names both hashes', /the note says [0-9a-f]{64}, the file is [0-9a-f]{64}/.test(r.stderr), r.stderr.trim());

  r = run(['--write', worker, note]);
  checkCase('--write after a change records the new hash and keeps the prose',
    r.status === 0 && readFileSync(note, 'utf8').includes(measured(worker).sha256)
      && readFileSync(note, 'utf8').includes('Because the source project is not in any repository.'), r.stderr.trim());
  r = run(['--check', worker, note]);
  checkCase('--check passes again', r.status === 0, r.stderr.trim());

  console.log(`provenance-block self-test: ${failures === 0 ? 'PASS' : `${failures} FAILED`}`);
  process.exit(failures === 0 ? 0 : 1);
}

const args = process.argv.slice(2);
if (args.includes('--self-test')) process.exit(selfTest());
const mode = args[0];
const [workerPath, notePath] = args.slice(1);
if (!['--write', '--check'].includes(mode) || !workerPath || !notePath) {
  die(3, 'usage: provenance-block.mjs --write|--check <worker file> <PROVENANCE.md>  |  --self-test');
}
try {
  process.exit(mode === '--write' ? write(workerPath, notePath) : check(workerPath, notePath));
} catch (e) {
  die(3, `provenance-block: ${e.message}`);
}
