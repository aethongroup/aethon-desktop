/* POST /api/code - reconstructed from the app's own call.
   Request (index.html): {instruction, context, files:[{path, content}]}
   Reply the app reads: JSON; j.error is special-cased for "quota".
   Live: POST with an empty body answers 400 {"error":"bad"}.
   NOT reproducible from outside: model, prompt, the edit format it returns. */
import { bad, notReconstructed, readJson } from './_shared.js';

export async function onRequestPost({ request }) {
  const b = await readJson(request);
  if (!b || typeof b.instruction !== 'string' || !b.instruction.trim()) return bad();
  if (!Array.isArray(b.files)) return bad();
  return notReconstructed('code', ['model choice', 'prompt', 'edit response format', 'quota accounting']);
}
