/* POST /api/chat - reconstructed from the app's own call.
   Request (index.html): {message: string <=400 chars, ctx:{lang, pages:[{title, sections:[type]}]}}
   Reply the app reads: {actions:[{op, ...}]} - it filters and applies at most 8.
   Live: POST with an empty body answers 400 {"error":"bad"}.
   NOT reproducible from outside: model choice, system prompt, how ops are chosen. */
import { bad, notReconstructed, readJson } from './_shared.js';

export async function onRequestPost({ request }) {
  const b = await readJson(request);
  if (!b || typeof b.message !== 'string' || !b.message.trim()) return bad();
  if (!b.ctx || typeof b.ctx !== 'object') return bad();
  return notReconstructed('chat', ['model choice', 'system prompt', 'how ops are chosen']);
}
