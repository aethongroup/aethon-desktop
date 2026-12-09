'use strict';
// Compares two workflow graphs. Node positions are reported as "moved", not as changes.
const flat = (v, path = '', out = {}) => {
  if (v !== null && typeof v === 'object') {
    const keys = Array.isArray(v) ? v.map((_, i) => i) : Object.keys(v);
    if (!keys.length) out[path] = Array.isArray(v) ? [] : {};
    for (const k of keys) flat(v[k], path ? `${path}.${k}` : String(k), out);
  } else out[path] = v;
  return out;
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const edgeKey = (e) => `${e.from} > ${e.to}${e.port ? ' [' + e.port + ']' : ''}`;

function diffGraphs(a, b) {
  const A = new Map((a.nodes || []).map((n) => [n.id, n])), B = new Map((b.nodes || []).map((n) => [n.id, n]));
  const added = [], removed = [], changed = [], moved = [];
  for (const [id, n] of B) if (!A.has(id)) added.push({ id, type: n.type });
  for (const [id, n] of A) if (!B.has(id)) removed.push({ id, type: n.type });
  for (const [id, nb] of B) {
    const na = A.get(id); if (!na) continue;
    const changes = [];
    if (na.type !== nb.type) changes.push({ path: 'type', from: na.type, to: nb.type });
    const fa = flat(na.params || {}), fb = flat(nb.params || {});
    for (const k of new Set([...Object.keys(fa), ...Object.keys(fb)])) if (!same(fa[k], fb[k])) changes.push({ path: 'params.' + k, from: k in fa ? fa[k] : undefined, to: k in fb ? fb[k] : undefined });
    for (const k of ['retry', 'timeoutMs', 'continueOnFail']) if (!same(na[k], nb[k])) changes.push({ path: k, from: na[k], to: nb[k] });
    if (changes.length) changed.push({ id, type: nb.type, changes });
    else if (!same(na.ui, nb.ui)) moved.push(id);
  }
  const EA = new Set((a.edges || []).map(edgeKey)), EB = new Set((b.edges || []).map(edgeKey));
  const edgesAdded = [...EB].filter((k) => !EA.has(k)), edgesRemoved = [...EA].filter((k) => !EB.has(k));
  return { nodes: { added, removed, changed, moved }, edges: { added: edgesAdded, removed: edgesRemoved }, identical: !(added.length || removed.length || changed.length || edgesAdded.length || edgesRemoved.length) };
}
module.exports = { diffGraphs };
