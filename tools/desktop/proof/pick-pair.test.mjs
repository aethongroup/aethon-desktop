#!/usr/bin/env node
// Which pair the sweep is allowed to prove. The rule is in pick-pair.mjs; this holds it to the cases
// that produced it.
//
// WHY. On 2026-12-23 the lane was one dispatch away from proving 1.5.79 -> 1.5.80 for Room while 1.5.81
// was already published and the feed still named 1.5.80. That pair would have come back red for the feed
// moving rather than for the product failing. Main asked for the rule to live in the sweep instead of in
// one agent's judgement on one dispatch, and for the case to be a test so the next person to edit the
// sweep cannot quietly go back to "the feed's number minus one".
//
// Run: node tools/desktop/proof/pick-pair.test.mjs
import { pickPair, compareVersions } from './pick-pair.mjs';

let failures = 0;
const ok = (name, cond, detail) => {
  if (cond) {
    console.log('ok   ' + name);
  } else {
    failures += 1;
    console.log('FAIL ' + name + (detail ? '\n     ' + detail : ''));
  }
};

const room = ['1.5.73', '1.5.75', '1.5.76', '1.5.77', '1.5.78', '1.5.79', '1.5.80'];

// 1. The ordinary case: the feed names the newest published build and the from-build is the one below it.
{
  const v = pickPair({ feedVersion: '1.5.80', published: room, fromVersion: '1.5.79', toVersion: '1.5.80' });
  ok('the honest pair is accepted', v.ok, v.reason);
}

// 2. The case that started this. The feed names 1.5.80 and 1.5.81 is already published: 1.5.79 -> 1.5.80
//    must be refused, and the refusal must say what to wait for. A green here would be a red for the feed.
{
  const v = pickPair({
    feedVersion: '1.5.80',
    published: [...room, '1.5.81'],
    fromVersion: '1.5.79',
    toVersion: '1.5.80',
  });
  ok('a pair the feed has already left behind is refused', v.ok === false, 'it was accepted');
  ok('and the refusal names the newer build and the pair to wait for',
    /1\.5\.81/.test(v.reason) && /1\.5\.80 -> 1\.5\.81/.test(v.reason), v.reason);
}

// 3. Once the feed names 1.5.81, the same numbers become the honest pair - and the from-build is 1.5.80,
//    the newest published below it, not 1.5.79.
{
  const v = pickPair({
    feedVersion: '1.5.81',
    published: [...room, '1.5.81'],
    fromVersion: '1.5.80',
    toVersion: '1.5.81',
  });
  ok('the pair the feed catches up to is accepted', v.ok, v.reason);
}
{
  const v = pickPair({
    feedVersion: '1.5.81',
    published: [...room, '1.5.81'],
    fromVersion: '1.5.79',
    toVersion: '1.5.81',
  });
  ok('a from-build that skips the newest published one is refused', v.ok === false, 'it was accepted');
  ok('and the refusal names the from-build it should have used', /1\.5\.80/.test(v.reason), v.reason);
}

// 4. A pair the feed does not serve is refused, in either direction.
{
  const behind = pickPair({ feedVersion: '1.5.79', published: room, fromVersion: '1.5.77', toVersion: '1.5.78' });
  ok('a to-build the feed no longer names is refused', behind.ok === false && /1\.5\.79/.test(behind.reason), behind.reason);
  const ahead = pickPair({ feedVersion: '1.5.79', published: room, fromVersion: '1.5.77', toVersion: '1.5.80' });
  ok('a to-build the feed has not named yet is refused', ahead.ok === false, ahead.reason);
}

// 5. IDENT's shape: the from-build is the newest published below the to-build, and 2.2.81 is not it even
//    though it is the last release the lane proved before the shared handoff landed.
{
  const ident = ['2.2.81', '2.2.85', '2.2.86'];
  const good = pickPair({ feedVersion: '2.2.86', published: ident, fromVersion: '2.2.85', toVersion: '2.2.86' });
  ok('IDENT 2.2.85 -> 2.2.86 is accepted', good.ok, good.reason);
  const bad = pickPair({ feedVersion: '2.2.86', published: ident, fromVersion: '2.2.81', toVersion: '2.2.86' });
  ok('IDENT 2.2.81 -> 2.2.86 is refused', bad.ok === false, bad.reason);
}

// 6. Nothing to compare against is a refusal, not a pass.
{
  const noFeed = pickPair({ feedVersion: '', published: room, fromVersion: '1.5.79', toVersion: '1.5.80' });
  ok('an empty feed answer is refused', noFeed.ok === false, noFeed.reason);
  const noPublished = pickPair({ feedVersion: '1.5.80', published: [], fromVersion: '1.5.79', toVersion: '1.5.80' });
  ok('an empty release list is refused', noPublished.ok === false, noPublished.reason);
}

// 7. Version order is numeric per segment, not lexical: 1.5.9 is older than 1.5.10, and 1.5 is 1.5.0.
{
  ok('1.5.9 sorts below 1.5.10', compareVersions('1.5.9', '1.5.10') < 0);
  ok('1.5 and 1.5.0 are the same build', compareVersions('1.5', '1.5.0') === 0);
  const v = pickPair({
    feedVersion: '1.5.10',
    published: ['1.5.9', '1.5.10'],
    fromVersion: '1.5.9',
    toVersion: '1.5.10',
  });
  ok('the newest published build is chosen numerically, not as a string', v.ok, v.reason);
}

if (failures) {
  console.log('\nFAIL: ' + failures + ' case(s) above. The sweep would prove a pair that is not the honest one.');
  process.exit(1);
}
console.log('\nPASS: the sweep pairs the newest published build below the version the feed names, and refuses the rest.');
