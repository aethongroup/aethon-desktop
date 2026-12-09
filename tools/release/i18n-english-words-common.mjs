/* The English function words that have no business sitting inside a non-English pack, and the boundary
 * that decides when one of them counts. One copy, imported, because two copies of this list is how the
 * same Unicode-boundary bug had to be fixed twice in one night.
 *
 * The set is closed and deliberately tiny: the little words no language on our list shares. Nouns are
 * not here on purpose - apps, site, dashboard and the like are legitimate loanwords in half of Europe
 * and flagging them would teach everyone to ignore the gate.
 *
 * "into" is deliberately absent: it is the Xhosa and Zulu word for "thing" ("yonke into" is
 * "everything"), so it earns almost nothing and costs a per-locale exemption someone has to maintain.
 * A word that is real in a language on the list does not belong in the set.
 *
 * The boundary is not \b. JavaScript's \b is ASCII-only, so /\band\b/ matches inside Lithuanian
 * "Los Andželas" and Albanian "pandërtuara": a correct string in a language with diacritics gets
 * flagged and the failure is invisible to anyone reading the gate in English. The classes here are
 * Unicode letter, number and mark, so a word only counts when it stands alone in any script, and a
 * letter carrying a decomposed combining mark still counts as part of the word.
 */
export const WORDS = ['the', 'and', 'with', 'your', 'onto', 'that', 'from', 'this', 'these', 'those',
  'their', 'there', 'which', 'while', 'would', 'should', 'because', 'before', 'after', 'about', 'only'];

/* Fresh instance per call: a shared /g regex carries lastIndex between callers, and a gate that
 * silently skips every other string is the failure class this file exists to prevent. */
/* Hyphen and apostrophe are word characters here on purpose: "read-only", "stateless a read-only"
 * and "don't" are one token, and a gate that splits them fires on every pack that keeps the
 * technical term "read-only" - a false positive that teaches readers to ignore the gate. A real
 * English sentence keeps its function words standing between spaces, not inside a compound. */
export const WORD_JOINERS = "\\-'\u2019";
export const englishWordRx = () =>
  new RegExp('(?<![\\p{L}\\p{N}\\p{M}' + WORD_JOINERS + '])(' + WORDS.join('|')
    + ')(?![\\p{L}\\p{N}\\p{M}' + WORD_JOINERS + '])', 'giu');
