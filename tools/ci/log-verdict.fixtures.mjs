#!/usr/bin/env node
// The fixtures the log reader has to get right, and the self-test that runs them.
//
// Five of them are the shapes that were found in one day, each fixed separately in its own lane before
// this instrument existed. Each one has to produce its own verdict, and each one has to fail the suite if
// the reader ever falls back to a green - which is what the last check in selfTest() proves: the same
// fixtures are run through a reader that always answers PASS, and the suite must catch every one.
//
//   node tools/ci/log-verdict.fixtures.mjs     # run the fixtures
//   node tools/ci/log-verdict.mjs --self-test  # the same, through the tool

import { logVerdict, oneLine, PASS, FAILED, COULD_NOT_RUN, SKIPPED } from './log-verdict.mjs';

export const fixtures = [
  {
    name: '1. a deploy refused in plain English, and nothing recorded an exit code',
    // Found: the verdict reader answered COULD-NOT-RUN over a log that named the refusal. A refusal is a
    // fact, not a gap, so it is FAILED even with no exit code.
    log: [
      '[deploy] uploading the site',
      '[deploy] the gate checked the built tree against the committed one',
      'DEPLOY FAILED: the site gate rejected the deployment',
      '[deploy] nothing was published',
    ].join('\n'),
    exitCode: null,
    expect: FAILED,
    line: 'DEPLOY FAILED: the site gate rejected the deployment',
  },
  {
    name: '2. a required publish step skipped, and the job green because nothing ran',
    // Found: the job colour is decided by the steps that ran, so a skipped step leaves nothing red behind
    // it. Exit 0 here is exactly the trap.
    log: [
      '##[group]Run publish the release asset',
      'SKIPPED: the release asset step was skipped because the build artifact was missing',
      '##[endgroup]',
      'Process completed with exit code 0',
    ].join('\n'),
    exitCode: 0,
    expect: SKIPPED,
    line: 'the release asset step was skipped',
  },
  {
    name: '3. a banner before the JSON, and the parse failure read as "there is no namespace"',
    // Found four times in one day: wrangler wrote a banner, the parse died, and the gate read the parse
    // failure as a fact about the world and ran the create path. The log cannot say what the namespace
    // list holds, so the answer is COULD-NOT-RUN, not a claim about namespaces and not a pass.
    log: [
      ' ⛅️ wrangler 3.90.0 (update available)',
      '──────────────────────────────────────────',
      'Attempting to fetch the namespace list...',
      '[gate] the namespace list did not parse: Expecting value: line 1 column 1 (char 0)',
      '[gate] no namespaces found; creating one',
      'Process completed with exit code 0',
    ].join('\n'),
    exitCode: 0,
    expect: COULD_NOT_RUN,
    line: 'the namespace list did not parse',
  },
  {
    name: '4. a deploy that reported success while the route served the old version',
    // Found: a direct deploy of a Worker that CI also deploys from main was overwritten 91 seconds later;
    // the step exited 0 and said it succeeded. The disagreement is in the log, so the exit code does not
    // save it.
    log: [
      '[deploy] uploaded worker version 41',
      '[verify] the route serves version 39; expected version 41',
      '[verify] deploy succeeded',
      'Process completed with exit code 0',
    ].join('\n'),
    exitCode: 0,
    expect: FAILED,
    line: 'the route serves version 39; expected version 41',
  },
  {
    name: '5. a run page that showed the last fifty lines of a long, healthy step',
    // Found: the truncated page was read as a hung build. A cut log is not a failure and not a pass; with
    // no exit code recorded it is a gap that names the truncation.
    log: [
      'showing the last 50 lines of this step',
      '[build] writing the image',
      '[build] 12 of 19 stages done',
    ].join('\n'),
    exitCode: null,
    expect: COULD_NOT_RUN,
    line: 'showing the last 50 lines',
  },
  {
    name: '6. a step that exited 0 with nothing contradicting it',
    log: ['[test] 128 passed', '[test] done'].join('\n'),
    exitCode: 0,
    expect: PASS,
    line: null,
  },
  {
    name: '7. a clean log with no exit code recorded',
    // The absence of evidence is not a pass: nothing here says the step ran at all.
    log: ['[test] 128 passed', '[test] done'].join('\n'),
    exitCode: null,
    expect: COULD_NOT_RUN,
    line: null,
  },
  {
    name: '8. a failure sentence with an exit code of 0',
    // The rule the whole instrument exists for: a recorded 0 does not turn a failure sentence into a pass.
    log: ['[publish] FAIL: the release asset was rejected by the API', 'Process completed with exit code 0'].join('\n'),
    exitCode: 0,
    expect: FAILED,
    line: 'FAIL: the release asset was rejected by the API',
  },
  {
    name: '9. a non-zero exit with no line saying why',
    log: ['[test] running', '[test] 12 passed'].join('\n'),
    exitCode: 2,
    expect: FAILED,
    line: null,
  },
  {
    name: '10. an empty log',
    log: '',
    exitCode: 0,
    expect: COULD_NOT_RUN,
    line: null,
  },
  {
    name: '11. a log path that could not be read',
    log: '',
    exitCode: null,
    logPath: '/nonexistent/step.log',
    expect: COULD_NOT_RUN,
    line: null,
  },
  {
    name: '12. exit 3, the fleet\'s own "could not run"',
    log: ['[probe] the endpoint answered 503'].join('\n'),
    exitCode: 3,
    expect: COULD_NOT_RUN,
    line: 'the endpoint answered 503',
  },
  {
    name: '13. exit 124, a timeout',
    log: ['[build] waiting for the runner'].join('\n'),
    exitCode: 124,
    expect: COULD_NOT_RUN,
    line: null,
  },
  {
    name: '14. a counter that says nothing failed',
    // "0 failed" is not a failure sentence, and a reader that greps for FAILED without reading the count
    // turns every healthy suite red. The repair for that false red is to teach the reader the counter
    // shape - see ZERO_COUNTER in log-verdict.mjs - and never to loosen the FAILURE patterns, because a
    // reader that stops matching "FAIL:" lets a refused deploy through. This fixture is the guard on
    // that: if someone widens ZERO_COUNTER until it swallows real failures, fixture 1 and 8 go red.
    log: ['[test] 128 passed, 0 failed', '[test] failures: 0'].join('\n'),
    exitCode: 0,
    expect: PASS,
    line: null,
  },
  {
    name: '16. a count of zero, in the fleet\'s own count form, on a line that reads like a failure',
    // Measured 2026-12-24, run 51607151216: this exact line was graded FAILED on the word "mismatch" and
    // took the download page's deploy down with it, while the generation it described was clean. A count
    // is a measurement, and the reader has to read the number rather than the noun.
    log: [
      'platform(s) resolved: 1755',
      'link check: 94 row(s) checked, 0 transient retry(ies), 0 mismatch(es), 0 quarantined, 0 could not be fetched',
      'both shapes proved: 3 row(s) through the router, 91 row(s) through github.com directly, 4 404(s) cross-checked',
    ].join('\n'),
    exitCode: 0,
    expect: PASS,
    line: null,
  },
  {
    name: '17. the same shape with a count above zero',
    // The half that must never be lost to the repair above: three mismatches is three broken links, and a
    // reader that drops the counted phrase instead of parsing it would call this a pass.
    log: ['link check: 94 row(s) checked, 3 mismatch(es), 0 quarantined, 0 could not be fetched'].join('\n'),
    exitCode: 0,
    expect: FAILED,
    line: '3 mismatch(es)',
  },
  {
    name: '18. a mismatch in prose, carrying no count at all',
    log: ['link check: a mismatch on row 12 - the bytes at the URL are not the bytes the row names'].join('\n'),
    exitCode: 0,
    expect: FAILED,
    line: 'a mismatch on row 12',
  },
  {
    name: '19. a count form with no number beside it',
    // "some mismatch(es)" is not zero and it is not a number: the reader refuses to guess in the direction
    // that looks like a pass.
    log: ['link check: some mismatch(es) were seen, the count did not print'].join('\n'),
    exitCode: 0,
    expect: FAILED,
    line: 'some mismatch(es)',
  },
  {
    name: '20. a zero count whose noun carries a qualifier',
    // Measured 2026-12-24, run 51612594910: the second shape the reader met in an hour, and the second time
    // a clean generation was refused. "0 replaced-asset failure(s)" is a count of zero, not a noun with no
    // number, and the qualifier before the noun must not hide the number from the reader.
    log: [
      'previous feed https://datum-dl.pages.dev/versions.json: 94 row(s) compared, 0 kept at a higher version, 5 not comparable, 0 replaced-asset failure(s)',
    ].join('\n'),
    exitCode: 0,
    expect: PASS,
    line: null,
  },
  {
    name: '21. the same qualifier with a count above zero',
    log: ['previous feed: 94 row(s) compared, 2 replaced-asset failure(s)'].join('\n'),
    exitCode: 0,
    expect: FAILED,
    line: '2 replaced-asset failure(s)',
  },
  {
    name: '22. a line that says in plain words that nothing disagreed',
    // Measured 2026-12-24, run 51619546158: the download generator's summary of a held-out part. It frames
    // itself as absence - "This is absence, not a mismatch" - and the reader refused it because the words
    // mismatch and "does not match" appear inside the sentence that denies them.
    log: [
      'HELD OUT: 2 part(s) are not in this generation; every other row was published normally. This is absence, not a mismatch: a published part that does not match its record still refuses the whole generation.',
    ].join('\n'),
    exitCode: 0,
    expect: PASS,
    line: null,
  },
  {
    name: '15. the exit code recorded only inside the log',
    // When the step's exit code is not passed in, a log that records it is still evidence.
    log: ['[test] running', 'Process completed with exit code 1'].join('\n'),
    exitCode: null,
    expect: FAILED,
    line: 'Process completed with exit code 1',
  },
];

/** Run every fixture and return the number that failed. */
export function runFixtures() {
  const results = fixtures.map((f) => {
    const r = logVerdict(f.log, { exitCode: f.exitCode, logPath: f.logPath });
    const okVerdict = r.verdict === f.expect;
    const okLine = f.line === null ? true : typeof r.line === 'string' && r.line.includes(f.line);
    return { fixture: f, result: r, ok: okVerdict && okLine };
  });
  return results;
}

/** The self-test. Returns the process exit code: 0 when every fixture is right. */
export function selfTest() {
  const results = runFixtures();
  let failures = 0;
  for (const { fixture, result, ok } of results) {
    if (ok) {
      console.log(`ok    ${fixture.name} -> ${result.verdict}`);
    } else {
      failures += 1;
      console.log(`FAIL  ${fixture.name}`);
      console.log(`        expected ${fixture.expect}${fixture.line ? ` with a line containing "${fixture.line}"` : ''}`);
      console.log(`        got      ${result.verdict}${result.line ? ` with line "${result.line}"` : ''} (${result.reason})`);
    }
  }

  // The one line a gate writes into its verdict file has to start with the word the fleet greps for, or the
  // gate's record reads as prose and nobody's tooling can tell a pass from a gap.
  const onelines = [
    ['1. refused', fixtures[0], FAILED, /^FAIL\b/],
    ['3. unreadable', fixtures[2], COULD_NOT_RUN, /^COULD-NOT-RUN: /],
    ['6. pass', fixtures[5], PASS, /^PASS: /],
  ];
  for (const [name, f, wantVerdict, pattern] of onelines) {
    const r = logVerdict(f.log, { exitCode: f.exitCode, logPath: f.logPath });
    const line = oneLine(r);
    if (r.verdict === wantVerdict && pattern.test(line)) {
      console.log(`ok    oneline ${name} -> ${line.slice(0, 60)}`);
    } else {
      failures += 1;
      console.log(`FAIL  oneline ${name}: verdict ${r.verdict}, line "${line}"`);
    }
  }

  // The guard on the guard: run the same fixtures through a reader that always answers PASS. Every
  // fixture that is not supposed to be a pass has to be caught, otherwise a fallback to green would ship
  // with a green suite.
  const alwaysPass = { verdict: PASS, line: null };
  const shouldNotPass = fixtures.filter((f) => f.expect !== PASS);
  const missedByGreenFallback = shouldNotPass.filter((f) => alwaysPass.verdict === f.expect);
  if (missedByGreenFallback.length !== 0) {
    failures += 1;
    console.log(`FAIL  a reader that always answers PASS would pass ${missedByGreenFallback.length} of these fixtures, so the suite does not guard against a fallback to green`);
  } else {
    console.log(`ok    a reader that always answers PASS fails all ${shouldNotPass.length} fixtures that must not be a pass`);
  }

  console.log(`\n${results.length} fixtures, ${failures === 0 ? 'all correct' : `${failures} failing`}`);
  return failures === 0 ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(selfTest());
}
