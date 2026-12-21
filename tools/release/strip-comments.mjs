/* Strip JavaScript comments, for scanners that read source text looking for requires and file names.
 *
 * Why this exists: make-payload.mjs refuses to pack a desktop payload whose program names a file it does
 * not carry, and it reads that from the staged source. On 2026-12-21 LUCID's updatelog.cjs - whose header
 * shows how the shared module is used, require('../../tools/desktop/shell/updatelog.cjs') - was read as
 * depending on a file the payload did not carry, and the payload was refused. The file's real requires are
 * fs and path. A scanner that cannot tell documentation from code stops a product shipping over a comment.
 *
 * Block comments go whole. A line comment goes where // follows the line start or whitespace and is not
 * preceded by a quote or a colon, so "https://..." inside a string keeps its // and a line that merely
 * documents a require is not read as one.
 */
export function stripComments(src) {
  return String(src)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');
}
