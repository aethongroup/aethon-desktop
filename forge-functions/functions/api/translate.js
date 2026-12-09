/* POST /api/translate - reconstructed from the app's own call.
   Request (index.html): {from, to, strings:[...]}
   Reply the app reads: {t: [...]}; the app retries on 429, so rate limiting is real.
   Live: POST with an empty body answers 400 {"error":"bad"}.
   NOT reproducible from outside: which engine translates, batching, and the 429 policy. */
import { bad, notReconstructed, readJson } from './_shared.js';

export async function onRequestPost({ request }) {
  const b = await readJson(request);
  if (!b || typeof b.to !== 'string' || !b.to.trim()) return bad();
  if (!Array.isArray(b.strings) || b.strings.length === 0) return bad();
  return notReconstructed('translate', ['translation engine', 'batch size', '429 policy']);
}
