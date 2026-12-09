/* POST /api/ai - reconstructed from the app's own call.
   Request (index.html): {name, desc, type, lang, langName}
   Reply the app reads: {hero, ...} - it treats a missing hero as a failure.
   Live: POST with an empty body answers 400 {"error":"bad"}.
   NOT reproducible from outside: which provider answers, the prompt, and the hero schema. */
import { bad, notReconstructed, readJson } from './_shared.js';

export async function onRequestPost({ request }) {
  const b = await readJson(request);
  if (!b || typeof b.name !== 'string' || !b.name.trim() || typeof b.desc !== 'string') return bad();
  return notReconstructed('ai', ['provider choice', 'prompt', 'hero response schema']);
}
