var D1Records = /* @__PURE__ */ __name22222222222(class {
  constructor(db, ws) {
    this.db = db;
    this.ws = ws;
  }
  check(c) {
    if (!NAME.test(String(c)))
      throw bad("collection must be 1-40 letters, digits, - or _");
    return String(c);
  }
  async collections() {
    return (await this.db.prepare("SELECT collection AS name, COUNT(*) AS count FROM records WHERE workspace_id = ? GROUP BY collection ORDER BY collection").bind(this.ws).all()).results;
  }
  async insert(collection, data) {
    this.check(collection);
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw bad("data must be an object");
    const json = JSON.stringify(data);
    if (json.length > MAX_RECORD)
      throw bad("record is larger than 16 KB");
    const c = await this.db.prepare("SELECT COUNT(*) AS c FROM records WHERE workspace_id = ?").bind(this.ws).first();
    if (c.c >= MAX_ROWS)
      throw bad("this workspace reached its record limit");
    const id = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await this.db.prepare("INSERT INTO records (workspace_id, collection, id, json, updated_at) VALUES (?, ?, ?, ?, ?)").bind(this.ws, collection, id, json, (/* @__PURE__ */ new Date()).toISOString()).run();
    return { id, ...data };
  }
  async find(collection, filter = {}, limit = 20) {
    this.check(collection);
    limit = Math.min(100, Math.max(1, Number(limit) || 20));
    const f = Object.entries(filter && typeof filter === "object" ? filter : {});
    const rows = (await this.db.prepare("SELECT id, json FROM records WHERE workspace_id = ? AND collection = ? ORDER BY rowid DESC LIMIT 500").bind(this.ws, collection).all()).results;
    const out = [];
    for (const r of rows) {
      const d = JSON.parse(r.json);
      if (f.every(([k, v]) => JSON.stringify(d[k]) === JSON.stringify(v))) {
        out.push({ id: r.id, ...d });
        if (out.length >= limit)
          break;
      }
    }
    return out;
  }
  async update(collection, id, patch) {
    this.check(collection);
    if (!patch || typeof patch !== "object" || Array.isArray(patch))
      throw bad("patch must be an object");
    const row = await this.db.prepare("SELECT json FROM records WHERE workspace_id = ? AND collection = ? AND id = ?").bind(this.ws, collection, String(id)).first();
    if (!row)
      throw bad("record not found", 404);
    const merged = { ...JSON.parse(row.json), ...patch };
    delete merged.id;
    const json = JSON.stringify(merged);
    if (json.length > MAX_RECORD)
      throw bad("record is larger than 16 KB");
    await this.db.prepare("UPDATE records SET json = ?, updated_at = ? WHERE workspace_id = ? AND collection = ? AND id = ?").bind(json, (/* @__PURE__ */ new Date()).toISOString(), this.ws, collection, String(id)).run();
    return { id: String(id), ...merged };
  }
  async delete(collection, id) {
    this.check(collection);
    const r = await this.db.prepare("DELETE FROM records WHERE workspace_id = ? AND collection = ? AND id = ?").bind(this.ws, collection, String(id)).run();
    if (!r.meta.changes)
      throw bad("record not found", 404);
    return { deleted: String(id) };
  }
}, "D1Records");