import { store } from './store.js';

// Notes are saved as { text, time }. Older ones have no id, so give them a stable
// one the first time they are read; search uses it to point at a single note.
export function notesWithIds() {
  let raw = store.get('notes', []);
  if (raw.some(n => !n.id)) {
    raw = raw.map((n, i) => (n.id ? n : { ...n, id: 'n' + String(n.time || 0) + i }));
    store.set('notes', raw);
  }
  return raw;
}
