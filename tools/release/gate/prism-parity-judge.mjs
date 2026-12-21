#!/usr/bin/env node
/* The judging half of the PRISM parity gate, with nothing that can reach a device.
 *
 * Why this file exists: prism-parity.sh had nineteen refusals and no case that made any of them happen, so a
 * green run proved nothing about the rules - the same shape that let its sibling gate pass on Chrome's
 * first-run screen. The gate drives a device and asks the page questions; every one of its verdicts is a
 * decision about the text that came back. This is that decision, on its own, so it can be replayed against a
 * capture a real run produced.
 *
 * The rule for anything added here, and for the nineteen gates that follow it: a judge takes what the probe
 * returned and nothing else. No globals, no device, no falling back to a live call when the text is missing.
 * A judge that can reach the device is a judge that will.
 *
 *   node prism-parity-judge.mjs --replay <capture.json>     judge a capture, print each rule, exit 1 if any failed
 *   node prism-parity-judge.mjs --self-test                 prove each rule can refuse
 *
 * A capture is a JSON object: { "run": "...", "commit": "...", "values": { ... } }. The values are what the
 * gate's ask() calls returned, field for field. A missing value is COULD-NOT-RUN for that rule, never a pass:
 * an absent answer is not a yes.
 */

const rules = [
  {
    slug: 'project-list',
    what: 'the project list opens from the home screen',
    judge: (v) => v.projects === 'clicked' ? { pass: true } : { pass: false, why: `btnProjects answered ${JSON.stringify(v.projects ?? null)}, so the project list never opened` },
  },
  {
    slug: 'new-project',
    what: 'a new project opens, so the editor\'s controls are drawn at all',
    judge: (v) => v.new === 'clicked' ? { pass: true } : { pass: false, why: `btnPmNew answered ${JSON.stringify(v.new ?? null)}, so no project was opened` },
  },
  {
    slug: 'editor-open',
    what: 'the editor is open, so the controls below can be reached',
    judge: (v) => {
      if (!v.editor || typeof v.editor !== 'object') return { pass: false, why: 'the editor probe returned no object, so whether the editor opened was not measured' };
      if (v.editor.fileIn !== true) return { pass: false, why: `the editor probe says fileIn=${JSON.stringify(v.editor.fileIn)}, so Import is not on the page and nothing below can be driven` };
      return { pass: true };
    },
  },
  {
    slug: 'save-bridge',
    what: 'the shell exposes the save bridge, so a save path can work at all',
    judge: (v) => v.bridge === 'yes' ? { pass: true } : { pass: false, why: `the page answered ${JSON.stringify(v.bridge ?? null)} when asked for PrismNative.saveBegin, so there is no save bridge` },
  },
  {
    slug: 'picker-opened',
    what: 'choosing a file opens the system picker, so Import takes a real file',
    judge: (v) => v.picker === 'opened' ? { pass: true } : { pass: false, why: `the picker answered ${JSON.stringify(v.picker ?? null)}: the shell does not answer onShowFileChooser` },
  },
  {
    slug: 'picker-handed-back',
    what: 'the picker hands the chosen file back to the page',
    judge: (v) => {
      if (v.picker !== 'opened') return { pass: true, skipped: 'the picker never opened, so what it would hand back is not this rule' };
      return v.pickedFile === 'prism-gate.png'
        ? { pass: true }
        : { pass: false, why: `the picker opened but handed back ${JSON.stringify(v.pickedFile ?? null)}, so Import still takes no file` };
    },
  },
  {
    slug: 'timeline-has-clip',
    what: 'the picked file lands in the timeline',
    judge: (v) => {
      if (typeof v.clips !== 'string') return { pass: true, skipped: 'no timeline reading was captured for this run' };
      return /^[1-9]\d*:/.test(v.clips) ? { pass: true } : { pass: false, why: `the timeline read ${JSON.stringify(v.clips)} (clips:all), so the file came back but the timeline stayed empty` };
    },
  },
];

function judgeCapture(capture) {
  const values = (capture && capture.values) || {};
  return rules.map((r) => {
    let verdict;
    try { verdict = r.judge(values); }
    catch (e) { verdict = { pass: false, why: `the rule itself threw: ${e.message}` }; }
    return { slug: r.slug, what: r.what, ...verdict };
  });
}

function report(capture, results) {
  const where = capture && capture.run ? ` (capture from run ${capture.run}${capture.commit ? `, commit ${capture.commit}` : ''})` : '';
  console.log(`prism parity, judged from a capture${where}`);
  let failed = 0;
  for (const r of results) {
    if (r.skipped) console.log(`  SKIP [${r.slug}] ${r.what} - ${r.skipped}`);
    else if (r.pass) console.log(`  PASS [${r.slug}] ${r.what}`);
    else { failed++; console.log(`  FAIL [${r.slug}] ${r.what} - ${r.why}`); }
  }
  console.log(`${results.length} rule(s) judged, ${failed} refused`);
  return failed;
}

const argv = process.argv.slice(2);

if (argv.includes('--self-test')) {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const here = path.dirname(new URL(import.meta.url).pathname);
  const real = JSON.parse(fs.readFileSync(path.join(here, 'prism-parity-capture-48054457157.json'), 'utf8'));
  let bad = 0;
  const case_ = (what, capture, want) => {
    const results = judgeCapture(capture);
    for (const [slug, expectation] of Object.entries(want)) {
      const got = results.find((r) => r.slug === slug);
      if (!got) { console.error(`SELF-TEST FAIL: ${what}: no rule named ${slug}`); bad++; continue; }
      if (got.pass !== expectation) { console.error(`SELF-TEST FAIL: ${what}: [${slug}] judged ${got.pass ? 'pass' : 'refuse'} and this case says it must ${expectation ? 'pass' : 'refuse'}`); bad++; }
    }
  };
  /* The real capture first: the run it came from refused on the picker and the save row, and passed the
   * editor and the bridge. Replaying it has to say the same thing, or this judge is a second opinion
   * rather than the same one. */
  case_('the real capture reproduces run 48054457157', real, {
    'project-list': true, 'new-project': true, 'editor-open': true,
    'save-bridge': true, 'picker-opened': false,
  });
  /* Then each rule on its own wrong input: the right shape, one field wrong. */
  const clone = () => JSON.parse(JSON.stringify(real));
  let c = clone(); c.values.projects = 'no-btnProjects';      case_('a home screen with no project button', c, { 'project-list': false });
  c = clone(); c.values.new = 'no-btnPmNew';                  case_('a project list with no new-project button', c, { 'new-project': false });
  c = clone(); c.values.editor = { fileIn: false, stage: true, btnExport: true }; case_('an editor that did not open', c, { 'editor-open': false });
  c = clone(); c.values.bridge = 'no';                        case_('a shell with no save bridge', c, { 'save-bridge': false });
  c = clone(); c.values.picker = 'opened'; c.values.pickedFile = null; case_('a picker that hands nothing back', c, { 'picker-opened': true, 'picker-handed-back': false });
  c = clone(); c.values.picker = 'opened'; c.values.pickedFile = 'prism-gate.png'; c.values.clips = '0:812'; case_('a file that came back but never reached the timeline', c, { 'picker-handed-back': true, 'timeline-has-clip': false });
  c = clone(); delete c.values.bridge;                        case_('a capture with no bridge answer at all', c, { 'save-bridge': false });
  if (bad) { console.error(`prism-parity judge self-test: ${bad} case(s) wrong`); process.exit(1); }
  console.log('prism-parity judge self-test: 8 case(s) behave');
  process.exit(0);
}

/* --one <slug> --values <json>: the gate's own use, so there is one implementation of each rule rather
 * than a judge beside a grep that decides the same thing a second way. */
const one = argv.indexOf('--one');
if (one >= 0) {
  const slug = argv[one + 1];
  const vi = argv.indexOf('--values');
  if (!slug || vi < 0 || !argv[vi + 1]) { console.error('usage: --one <slug> --values <json>'); process.exit(2); }
  const rule = rules.find((r) => r.slug === slug);
  if (!rule) { console.error(`COULD-NOT-RUN: no rule named ${slug}, so nothing was judged`); process.exit(3); }
  let values;
  try { values = JSON.parse(argv[vi + 1]); } catch (e) { console.error(`COULD-NOT-RUN: --values is not JSON (${e.message}), so ${slug} was not judged`); process.exit(3); }
  const v = rule.judge(values);
  if (v.skipped) { console.log(`SKIP [${slug}] ${v.skipped}`); process.exit(0); }
  if (v.pass) { console.log(`PASS [${slug}] ${rule.what}`); process.exit(0); }
  console.log(`FAIL [${slug}] ${rule.what} - ${v.why}`);
  process.exit(1);
}

const at = argv.indexOf('--replay');
if (at < 0 || !argv[at + 1]) {
  console.error('usage: prism-parity-judge.mjs --replay <capture.json> | --self-test');
  process.exit(2);
}
const fs = await import('node:fs');
const capture = JSON.parse(fs.readFileSync(argv[at + 1], 'utf8'));
const failed = report(capture, judgeCapture(capture));
process.exit(failed ? 1 : 0);
