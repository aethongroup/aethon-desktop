/* POST /api/forge - reconstructed from the app's own call.
   Request (index.html): {provider, message, history, files:[{path,content}], assets:[names], context}
   Reply the app reads: JSON parsed from text; j.error is special-cased for "rate" and "quota".
   Live: POST with an empty body answers 400 {"error":"bad"}.
   NOT reproducible from outside: provider routing, prompt, generation schema, rate/quota policy. */
import { bad, notReconstructed, readJson } from './_shared.js';

export async function onRequestPost({ request }) {
  const b = await readJson(request);
  if (!b || typeof b.message !== 'string' || !b.message.trim()) return bad();
  if (!Array.isArray(b.files)) return bad();
  return notReconstructed('forge', ['provider routing', 'prompt', 'generation schema', 'rate and quota policy']);
}
