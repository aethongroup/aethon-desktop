/* A row and the door must name the same file.
 *
 * The feed publishes, per product and platform, the one file a person is told to install. The door answers the
 * same question at request time, from the router's own bestAsset(). When the two disagree, the page tells a
 * phone to install one file and the door hands it another - which is what happened on 2026-12-15, when a row
 * generated before the demotion landed still named the 99 MB both-ABI apk while the door had already moved to
 * the 55 MB arm64 one. The row was stale, not wrong by rule, and nothing in the build said so.
 *
 * This is a check, not a second rule: it holds no opinion about which file is right. It asks the router the
 * same question the row answers, and refuses when the answers differ, naming both. A refusal is cured by
 * regenerating the row from the release - never by teaching the feed to agree with a stale document.
 */
export function disagreement(product, os, row, names, bestAsset) {
  if (!row || !row.file || !row.tag) return null;
  /* An unreadable release is a different check's job: "the release could not be read" is an absence, and an
     absence must not borrow the words of a disagreement. */
  if (!Array.isArray(names) || !names.length) return null;
  const best = bestAsset(names, os);
  if (!best || best === row.file) return null;
  return `${product}/${os}: the row names ${row.file} and the door's own rule picks ${best} from the same release ${row.tag} [${names.join(', ')}]`;
}
