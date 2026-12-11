/* A record that states a count without stating what it counted cannot tell you it is stale.
 *
 * Written after a debt record was quoted as the debt and was not: tools/release/served-i18n-known.json
 * carried "2068" and "22 of the 332 strings", a string arrived in the app afterwards, every pack went one
 * cell shorter, and the record still read 2,068. Nothing was wrong with the record when it was written and
 * nothing announced that it had stopped being true -- the staleness was found by someone doing division on
 * two numbers that happened to come out exact, which is the least reliable way to find it.
 *
 * So a baseline that records a count records the key set it was counted against: a count and a sha256 over
 * the sorted keys. A gate that reads such a baseline asks this module first, and refuses to compare -- exit
 * 3, NOT COMPARABLE, both key sets printed -- when the hash does not match. Refusing is the point: the
 * difference between a stale record and a new defect is exactly what the record cannot say.
 *
 * The hash is over the sorted, de-duplicated key list, so it changes when a key is added or removed and
 * does not change when a pack is filled, reordered or reformatted. Fill work does not move it; the commit
 * that adds a string does. That is the same commit that has to carry the packs, so the re-record lands with
 * the fill and not before it.
 */
import { createHash } from 'node:crypto';

export function keySetHash(keys) {
  const set = [...new Set(keys)].sort();
  return createHash('sha256').update(set.join('\n')).digest('hex');
}

export function describeKeyset(keys) {
  return { count: new Set(keys).size, sha256: keySetHash(keys) };
}

/* Compare a baseline's recorded key set with the one in front of the gate. Prints only when it refuses, so a
   matching record costs one line of nothing. `what` names the thing being counted, for the message. */
export function checkKeyset(file, baseline, keys, what = 'key set', opts = {}) {
  const say = opts.quiet ? () => {} : (line) => console.log(line);
  const now = describeKeyset(keys);
  const rec = baseline && baseline.asked_keys;
  if (!rec || !rec.sha256 || typeof rec.count !== 'number') {
    say('\nNOT COMPARABLE: ' + file + ' does not record the ' + what + ' its counts were taken against.');
    say('  current : ' + now.count + ' strings, sha256 ' + now.sha256);
    say('A count with no key set beside it cannot say whether it is still the same count, so this run');
    say('refuses to compare rather than report the difference as debt. Record it with --record-keyset.');
    return { ok: false, code: 3, now, recorded: null };
  }
  /* A recorded transition: the record pins the key set it counted and also names the key set it knows is
     coming, with the build that brings it. Without this, a known change spends a day as a red that looks
     exactly like a defect, and a gate people learn to walk past is worse than no gate. Matching the far
     side compares, because a smaller key set cannot add a missing string: the counts can only shrink. */
  if (rec.sha256 !== now.sha256) {
    const alt = Array.isArray(rec.also_expected) ? rec.also_expected : [];
    const match = alt.find((a) => a && a.sha256 === now.sha256);
    if (match) {
      say('\nOTHER SIDE OF A RECORDED TRANSITION: ' + file + ' pins ' + rec.count + ' strings and also expects '
        + match.count + (match.for_build ? ' once build ' + match.for_build + ' deploys' : '') + '; this run reads '
        + now.count + ' (' + now.sha256.slice(0, 8) + ').');
      if (match.why) say('  ' + match.why);
      say('Comparing rather than refusing: a smaller ' + what + ' cannot add a missing string, so the counts below');
      say('can only shrink. The deploy commit re-records them with --record-keyset and drops this entry.');
      return { ok: true, code: 0, now, recorded: rec, transition: match };
    }
    say('\nNOT COMPARABLE: ' + file + ' was recorded against a different ' + what + '.');
    say('  recorded: ' + rec.count + ' strings, sha256 ' + rec.sha256 + (rec.recorded_at ? '  (' + rec.recorded_at + ')' : ''));
    if (alt.length) say('  also expected: ' + alt.map((a) => a.count + ' strings, sha256 ' + a.sha256 + (a.for_build ? ' (after ' + a.for_build + ')' : '')).join('; '));
    say('  current : ' + now.count + ' strings, sha256 ' + now.sha256);
    say('The counts in that file describe the ' + what + ' it was taken against, so comparing them with this');
    say('one would report the difference as debt. Fill the new strings, then re-record with --record-keyset in');
    say('the same commit as the fill. Nothing is known about the debt from this run.');
    return { ok: false, code: 3, now, recorded: rec };
  }
  return { ok: true, code: 0, now, recorded: rec };
}
