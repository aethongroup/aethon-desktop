/* Which deployment is this check comparing against?
 *
 * console-drift.mjs can say MATCH - the live script is the repo copy - without saying which deploy
 * produced the live script. That is a match that cannot name what it matched: it is true of the bytes
 * and silent about whether those bytes are the ones the console lane shipped, or something deployed
 * outside it since. ident-console/provenance.json is the record that answers this, written from the
 * live script after a deploy run, so the check reads it and says which run the bytes belong to.
 *
 * The sha256 here is computed the way the record computes it: the live part with one trailing newline,
 * which is what console-drift.mjs --write puts on disk before console-provenance-record.yml hashes it.
 * Hashing the stripped value instead would differ by that newline and report a false mismatch forever.
 */

const SHORT = 12;

function runId(prov) {
  const w = (prov && prov.worker) || {};
  const fromFetchedBy = /deploy run (\d+)/.exec(String(w.fetched_by || ''));
  if (fromFetchedBy) return fromFetchedBy[1];
  const hist = Array.isArray(prov && prov.history) ? prov.history : [];
  for (let i = hist.length - 1; i >= 0; i--) {
    const m = /deploy run (\d+)/.exec(String((hist[i] && hist[i].note) || ''));
    if (m) return m[1];
  }
  return '';
}

export function recordedSha(prov) {
  return String(((prov && prov.worker) || {}).sha256 || '');
}

export function describeDeployment(prov, liveSha, liveBytes, file) {
  const where = file || 'ident-console/provenance.json';
  const recSha = recordedSha(prov);
  const recBytes = Number(((prov && prov.worker) || {}).bytes) || 0;
  if (!recSha) {
    return { known: false, same: false, line: `DEPLOYMENT: unknown - ${where} does not name the deployed bytes, so this match names no deployment` };
  }
  const run = runId(prov);
  const who = run ? `deploy run ${run}` : 'a deploy the record does not name by run id';
  if (recSha === liveSha) {
    return { known: true, same: true, line: `DEPLOYMENT: the live bytes are the ones ${who} shipped (${liveBytes} bytes, sha256 ${liveSha.slice(0, SHORT)})` };
  }
  return {
    known: true,
    same: false,
    line: `DEPLOYMENT: the live bytes are not the ones ${where} records - it names ${who} (sha256 ${recSha.slice(0, SHORT)}, ${recBytes} bytes) and live is sha256 ${liveSha.slice(0, SHORT)} (${liveBytes} bytes), so something deployed since that record`,
  };
}
