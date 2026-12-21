/* A D1 stand-in for the worker's own doc/meta store, so the app's real op handler can run in node.
   The worker keeps its state as rows in two tables and guards every write with a version predicate
   ((SELECT v FROM meta WHERE k='ver')=?), so a stub has to answer prepare/bind/batch with results and
   meta.changes rather than just swallow the SQL. Only the statements the worker actually issues are
   understood; anything else answers changes 0, which makes an unsupported write fail at the version
   guard instead of landing silently. */
export function makeD1() {
  const doc = new Map(), meta = new Map();
  const st = (sql, args) => ({sql: String(sql).replace(/\s+/g, ' ').trim(), args: args || []});
  const ver = () => (meta.has('ver') ? meta.get('ver') : undefined);
  const run = s => {
    const q = s.sql, a = s.args, ok = () => String(a[a.length - 1]) === String(ver());
    if (/^CREATE TABLE/i.test(q)) return {results: [], meta: {changes: 0}};
    if (/^SELECT k,v FROM meta/i.test(q)) return {results: [...meta].map(([k, v]) => ({k, v})), meta: {changes: 0}};
    if (/^SELECT k,j FROM doc/i.test(q)) return {results: [...doc].filter(([k]) => k != 'bak0').map(([k, j]) => ({k, j})), meta: {changes: 0}};
    if (/^INSERT OR IGNORE INTO meta\(k,v\) VALUES\('ver',0\)/i.test(q)) {
      if (!meta.has('ver')) meta.set('ver', 0);
      return {results: [], meta: {changes: 1}};
    }
    if (/^INSERT OR IGNORE INTO doc/i.test(q)) {
      if (ok() && !doc.has('bak0')) doc.set('bak0', a[0]);
      return {results: [], meta: {changes: 1}};
    }
    if (/^INSERT INTO doc/i.test(q)) {
      if (!ok()) return {results: [], meta: {changes: 0}};
      doc.set(a[0], a[1]);
      return {results: [], meta: {changes: 1}};
    }
    if (/^DELETE FROM doc WHERE k=\?/i.test(q)) {
      if (!ok()) return {results: [], meta: {changes: 0}};
      return {results: [], meta: {changes: doc.delete(a[0]) ? 1 : 0}};
    }
    if (/^UPDATE meta SET v=v\+1/i.test(q)) {
      if (!ok()) return {results: [], meta: {changes: 0}};
      meta.set('ver', (Number(meta.get('ver')) || 0) + 1);
      return {results: [], meta: {changes: 1}};
    }
    if (/^DELETE FROM doc$/i.test(q)) { doc.clear(); return {results: [], meta: {changes: 1}}; }
    if (/^DELETE FROM meta$/i.test(q)) { meta.clear(); return {results: [], meta: {changes: 1}}; }
    if (/^INSERT INTO meta\(k,v\) VALUES\('wiped',1\)/i.test(q)) { meta.set('wiped', 1); return {results: [], meta: {changes: 1}}; }
    return {results: [], meta: {changes: 0}};
  };
  const prepare = sql => {
    const s = st(sql, []);
    s.bind = (...args) => { s.args = args; return s; };
    s.run = () => Promise.resolve(run(s));
    s.all = () => Promise.resolve(run(s));
    return s;
  };
  return {
    prepare,
    batch: list => Promise.resolve(list.map(run)),
    dump: () => ({doc: Object.fromEntries(doc), meta: Object.fromEntries(meta)}),
    _doc: doc, _meta: meta
  };
}

/* The KV the worker uses for sessions and the old single-document state. */
export function makeKV(seed) {
  const m = new Map(Object.entries(seed || {}));
  return {
    async get(k) { return m.has(k) ? m.get(k) : null; },
    async put(k, v) { m.set(k, String(v)); return {ok: 1}; },
    async delete(k) { m.delete(k); return {ok: 1}; },
    async list(o) {
      const pre = (o && o.prefix) || '';
      return {keys: [...m.keys()].filter(k => k.startsWith(pre)).map(name => ({name})), list_complete: true};
    },
    _m: m
  };
}
