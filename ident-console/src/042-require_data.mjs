var require_data = __commonJS({
  "src/connectors/data.js"(exports, module) {
    "use strict";
    var { render: render2, get } = require_template();
    var { compare } = require_core();
    var bad2 = /* @__PURE__ */ __name22222222222((msg) => Object.assign(new Error(msg), { retryable: false }), "bad2");
    var arr = /* @__PURE__ */ __name22222222222((v, name = "items") => {
      if (!Array.isArray(v))
        throw bad2(`${name} must be an array`);
      return v;
    }, "arr");
    var num = /* @__PURE__ */ __name22222222222((v) => {
      const n = Number(v);
      if (Number.isNaN(n))
        throw bad2(`not a number: ${JSON.stringify(v)}`);
      return n;
    }, "num");
    var must = /* @__PURE__ */ __name22222222222((key, kind) => (p) => p[key] !== void 0 && (!kind || typeof p[key] === kind) ? [] : [`params.${key} is required`], "must");
    var node = /* @__PURE__ */ __name22222222222((type, validate2, run, raw) => ({ type, validate: validate2, ...raw ? { raw } : {}, run: /* @__PURE__ */ __name2222222222(async (p, ctx, o) => ({ output: await run(p, ctx, o) }), "run") }), "node");
    var perItem = /* @__PURE__ */ __name22222222222((tpl, item, index, ctx) => render2(tpl, { ...ctx, item, index }), "perItem");
    var DAY = 864e5;
    function addDate(d, unit, amount) {
      const x = new Date(d);
      const n = Number(amount);
      switch (unit) {
        case "seconds":
          return new Date(x.getTime() + n * 1e3);
        case "minutes":
          return new Date(x.getTime() + n * 6e4);
        case "hours":
          return new Date(x.getTime() + n * 36e5);
        case "days":
          return new Date(x.getTime() + n * DAY);
        case "weeks":
          return new Date(x.getTime() + n * 7 * DAY);
        case "months":
          x.setUTCMonth(x.getUTCMonth() + n);
          return x;
        case "years":
          x.setUTCFullYear(x.getUTCFullYear() + n);
          return x;
        default:
          throw bad2(`unknown unit "${unit}"`);
      }
    }
    __name(addDate, "addDate");
    __name2(addDate, "addDate");
    __name22(addDate, "addDate");
    __name222(addDate, "addDate");
    __name2222(addDate, "addDate");
    __name22222(addDate, "addDate");
    __name222222(addDate, "addDate");
    __name2222222(addDate, "addDate");
    __name22222222(addDate, "addDate");
    __name222222222(addDate, "addDate");
    __name2222222222(addDate, "addDate");
    __name22222222222(addDate, "addDate");
    function fmtDate(d, f) {
      const p = /* @__PURE__ */ __name22222222222((n, l = 2) => String(n).padStart(l, "0"), "p");
      const m = { YYYY: p(d.getUTCFullYear(), 4), MM: p(d.getUTCMonth() + 1), DD: p(d.getUTCDate()), HH: p(d.getUTCHours()), mm: p(d.getUTCMinutes()), ss: p(d.getUTCSeconds()) };
      return String(f).replace(/YYYY|MM|DD|HH|mm|ss/g, (t) => m[t]);
    }
    __name(fmtDate, "fmtDate");
    __name2(fmtDate, "fmtDate");
    __name22(fmtDate, "fmtDate");
    __name222(fmtDate, "fmtDate");
    __name2222(fmtDate, "fmtDate");
    __name22222(fmtDate, "fmtDate");
    __name222222(fmtDate, "fmtDate");
    __name2222222(fmtDate, "fmtDate");
    __name22222222(fmtDate, "fmtDate");
    __name222222222(fmtDate, "fmtDate");
    __name2222222222(fmtDate, "fmtDate");
    __name22222222222(fmtDate, "fmtDate");
    function stats(values) {
      const n = values.map(num);
      const sum = n.reduce((a, b) => a + b, 0);
      return { count: n.length, sum, avg: n.length ? sum / n.length : null, min: n.length ? Math.min(...n) : null, max: n.length ? Math.max(...n) : null };
    }
    __name(stats, "stats");
    __name2(stats, "stats");
    __name22(stats, "stats");
    __name222(stats, "stats");
    __name2222(stats, "stats");
    __name22222(stats, "stats");
    __name222222(stats, "stats");
    __name2222222(stats, "stats");
    __name22222222(stats, "stats");
    __name222222222(stats, "stats");
    __name2222222222(stats, "stats");
    __name22222222222(stats, "stats");
    module.exports = [
      {
        type: "logic.switch",
        validate: /* @__PURE__ */ __name2222222222((p) => Array.isArray(p.cases) && p.cases.length && p.cases.every((c) => c && typeof c.port === "string") ? [] : ["params.cases must be a list of { value, port }"], "validate"),
        async run(p) {
          const hit = p.cases.find((c) => String(c.value) === String(p.value));
          const port = hit ? hit.port : p.default || "default";
          return { output: { value: p.value, matched: !!hit }, port };
        }
      },
      node("logic.stop", () => [], async (p) => {
        throw bad2(p.message ? String(p.message) : "stopped by a stop node");
      }),
      node("logic.noop", () => [], async (p, ctx) => ctx.last ?? null),
      node("data.filter", must("items"), async (p, ctx) => {
        const items = arr(p.items), c = p.condition || {};
        const out = items.filter((item, i) => compare(perItem(c.left, item, i, ctx), c.op, perItem(c.right, item, i, ctx)));
        return { items: out, count: out.length, removed: items.length - out.length };
      }, ["condition"]),
      node("data.map", must("items"), async (p, ctx) => {
        const items = arr(p.items);
        return { items: items.map((item, i) => perItem(p.value, item, i, ctx)), count: items.length };
      }, ["value"]),
      node("data.sort", must("items"), async (p) => {
        const items = [...arr(p.items)], dir = p.order === "desc" ? -1 : 1;
        const key = /* @__PURE__ */ __name22222222222((x) => p.by ? get(x, p.by) : x, "key");
        items.sort((a, b) => {
          const x = key(a), y = key(b);
          return (typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? ""))) * dir;
        });
        return { items, count: items.length };
      }),
      node("data.limit", must("items"), async (p) => {
        const items = arr(p.items).slice(Number(p.skip || 0), Number(p.skip || 0) + Number(p.max ?? 10));
        return { items, count: items.length };
      }),
      node("data.unique", must("items"), async (p) => {
        const seen = /* @__PURE__ */ new Set(), items = [];
        for (const x of arr(p.items)) {
          const k = JSON.stringify(p.by ? get(x, p.by) : x);
          if (!seen.has(k)) {
            seen.add(k);
            items.push(x);
          }
        }
        return { items, count: items.length };
      }),
      node("data.aggregate", must("items"), async (p) => stats(arr(p.items).map((x) => p.field ? get(x, p.field) : x))),
      node("data.pick", must("from"), async (p) => {
        const keys = Array.isArray(p.keys) ? p.keys : String(p.keys || "").split(",").map((s) => s.trim()).filter(Boolean);
        const one = /* @__PURE__ */ __name22222222222((o) => Object.fromEntries(keys.map((k) => [k, get(o, k)]).filter(([, v]) => v !== void 0)), "one");
        return Array.isArray(p.from) ? { items: p.from.map(one) } : one(p.from);
      }),
      node("data.merge", must("objects"), async (p) => ({ ...arr(p.objects, "objects").reduce((a, o) => ({ ...a, ...o && typeof o === "object" ? o : {} }), {}) })),
      node("data.text", must("op"), async (p) => {
        const s = p.text === void 0 || p.text === null ? "" : String(p.text);
        switch (p.op) {
          case "upper":
            return { text: s.toUpperCase() };
          case "lower":
            return { text: s.toLowerCase() };
          case "trim":
            return { text: s.trim() };
          case "length":
            return { length: s.length };
          case "slice":
            return { text: s.slice(Number(p.start || 0), p.end === void 0 ? void 0 : Number(p.end)) };
          case "replace":
            return { text: s.split(String(p.find ?? "")).join(String(p.with ?? "")) };
          case "split":
            return { parts: s.split(String(p.separator ?? ",")) };
          case "join":
            return { text: arr(p.parts, "parts").join(String(p.separator ?? ",")) };
          case "slug":
            return { text: s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") };
          default:
            throw bad2(`unknown text op "${p.op}"`);
        }
      }),
      node("data.regex", (p) => p.pattern ? [] : ["params.pattern is required"], async (p) => {
        if (String(p.pattern).length > 200)
          throw bad2("pattern is too long (max 200)");
        let re;
        try {
          re = new RegExp(p.pattern, (p.flags || "").replace(/[^gimsu]/g, ""));
        } catch (e) {
          throw bad2(`bad pattern: ${e.message}`);
        }
        const text = String(p.text ?? "").slice(0, 1e5);
        const m = text.match(re);
        return { matched: !!m, match: m ? m[0] : null, groups: m ? m.slice(1) : [], all: re.global && m ? m : void 0 };
      }),
      node("data.math", must("op"), async (p) => {
        const a = num(p.a), b = p.b === void 0 ? void 0 : num(p.b);
        const r = { add: /* @__PURE__ */ __name2222222222(() => a + b, "add"), sub: /* @__PURE__ */ __name2222222222(() => a - b, "sub"), mul: /* @__PURE__ */ __name2222222222(() => a * b, "mul"), div: /* @__PURE__ */ __name2222222222(() => {
          if (b === 0)
            throw bad2("division by zero");
          return a / b;
        }, "div"), mod: /* @__PURE__ */ __name2222222222(() => a % b, "mod"), pow: /* @__PURE__ */ __name2222222222(() => a ** b, "pow"), round: /* @__PURE__ */ __name2222222222(() => Math.round(a * 10 ** (b || 0)) / 10 ** (b || 0), "round"), floor: /* @__PURE__ */ __name2222222222(() => Math.floor(a), "floor"), ceil: /* @__PURE__ */ __name2222222222(() => Math.ceil(a), "ceil"), abs: /* @__PURE__ */ __name2222222222(() => Math.abs(a), "abs"), min: /* @__PURE__ */ __name2222222222(() => Math.min(a, b), "min"), max: /* @__PURE__ */ __name2222222222(() => Math.max(a, b), "max") }[p.op];
        if (!r)
          throw bad2(`unknown math op "${p.op}"`);
        return { result: r() };
      }),
      node("data.json", must("op"), async (p) => {
        if (p.op === "parse") {
          const raw = String(p.text);
          try {
            return { value: JSON.parse(raw) };
          } catch (e) {
            if (p.lenient) {
              const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw), block = /[\[{][\s\S]*[\]}]/.exec(fence ? fence[1] : raw);
              for (const c of [fence && fence[1].trim(), block && block[0]])
                if (c) {
                  try {
                    return { value: JSON.parse(c) };
                  } catch {
                  }
                }
            }
            throw bad2(`invalid JSON: ${e.message}`);
          }
        }
        if (p.op === "stringify")
          return { text: JSON.stringify(p.value, null, p.pretty ? 2 : void 0) };
        throw bad2("op must be parse or stringify");
      }),
      node("data.datetime", must("op"), async (p) => {
        const base = p.date ? new Date(p.date) : /* @__PURE__ */ new Date();
        if (Number.isNaN(base.getTime()))
          throw bad2(`invalid date "${p.date}"`);
        let d = base;
        if (p.op === "add")
          d = addDate(base, p.unit || "days", p.amount ?? 0);
        else if (p.op === "diff") {
          const o = new Date(p.other);
          if (Number.isNaN(o.getTime()))
            throw bad2("invalid other date");
          const ms = base - o;
          return { ms, seconds: ms / 1e3, minutes: ms / 6e4, hours: ms / 36e5, days: ms / DAY };
        } else if (p.op !== "now" && p.op !== "format")
          throw bad2("op must be now, add, diff or format");
        return { iso: d.toISOString(), unix: Math.floor(d.getTime() / 1e3), formatted: p.format ? fmtDate(d, p.format) : d.toISOString(), weekday: d.getUTCDay() };
      }),
      node("data.random", () => [], async (p) => {
        const g = globalThis.crypto;
        const min = Number(p.min ?? 0), max = Number(p.max ?? 100);
        const u = g.getRandomValues(new Uint32Array(1))[0] / 4294967296;
        return { number: Math.floor(min + u * (max - min + 1)), uuid: g.randomUUID() };
      }),
      node("data.encode", must("op"), async (p) => {
        const s = String(p.text ?? "");
        const b64 = /* @__PURE__ */ __name22222222222((str) => typeof Buffer !== "undefined" && Buffer.from ? Buffer.from(str, "utf8").toString("base64") : btoa(unescape(encodeURIComponent(str))), "b64");
        const unb64 = /* @__PURE__ */ __name22222222222((str) => typeof Buffer !== "undefined" && Buffer.from ? Buffer.from(str, "base64").toString("utf8") : decodeURIComponent(escape(atob(str))), "unb64");
        switch (p.op) {
          case "base64":
            return { text: b64(s) };
          case "unbase64":
            return { text: unb64(s) };
          case "url":
            return { text: encodeURIComponent(s) };
          case "unurl":
            return { text: decodeURIComponent(s) };
          default:
            throw bad2(`unknown op "${p.op}"`);
        }
      }),
      node("data.htmlTable", must("items"), async (p) => {
        const items = arr(p.items);
        const esc = /* @__PURE__ */ __name22222222222((v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), "esc");
        const cell = /* @__PURE__ */ __name22222222222((v) => v !== null && typeof v === "object" ? JSON.stringify(v) : v, "cell");
        let cols = Array.isArray(p.columns) ? p.columns : typeof p.columns === "string" && p.columns.trim() ? p.columns.split(",") : null;
        cols = (cols || [...new Set(items.flatMap((i) => i && typeof i === "object" ? Object.keys(i) : []))]).map((c) => String(c).trim()).filter(Boolean);
        const dir = p.rtl ? ' dir="rtl"' : "";
        const th = 'style="border:1px solid #ddd;padding:6px 10px;background:#f3f4f6;text-align:start"', td = 'style="border:1px solid #ddd;padding:6px 10px"';
        const head = "<tr>" + cols.map((c) => `<th ${th}>${esc(c)}</th>`).join("") + "</tr>";
        const rows = items.map((i) => "<tr>" + cols.map((c) => `<td ${td}>${esc(cell(i && typeof i === "object" ? i[c] : i))}</td>`).join("") + "</tr>").join("");
        const title = p.title ? `<h2>${esc(p.title)}</h2>` : "";
        const html = `<div${dir}>${title}<table style="border-collapse:collapse;font-family:sans-serif;font-size:14px">${head}${rows}</table></div>`;
        const text = (p.title ? p.title + "\n" : "") + [cols.join(" | "), ...items.map((i) => cols.map((c) => String(cell(i && typeof i === "object" ? i[c] : i) ?? "")).join(" | "))].join("\n");
        return { html, text, rows: items.length, columns: cols };
      }),
      node("data.csv", must("op"), async (p) => {
        const d = p.delimiter === void 0 || p.delimiter === "" ? "," : String(p.delimiter);
        if (d.length !== 1 || /["\r\n]/.test(d))
          throw bad2("delimiter must be one character");
        if (p.op === "parse") {
          const text = String(p.text ?? "").replace(/^\uFEFF/, "");
          if (text.length > 2e6)
            throw bad2("csv too large (max 2 MB)");
          const rows = [];
          let row = [], cur = "", inQ = false, any2 = false;
          for (let i = 0; i < text.length; i++) {
            const c = text[i];
            if (inQ) {
              if (c === '"') {
                if (text[i + 1] === '"') {
                  cur += '"';
                  i++;
                } else
                  inQ = false;
              } else
                cur += c;
              continue;
            }
            if (c === '"') {
              inQ = true;
              any2 = true;
            } else if (c === d) {
              row.push(cur);
              cur = "";
              any2 = true;
            } else if (c === "\n" || c === "\r") {
              if (c === "\r" && text[i + 1] === "\n")
                i++;
              if (any2 || cur !== "" || row.length) {
                row.push(cur);
                rows.push(row);
              }
              row = [];
              cur = "";
              any2 = false;
            } else {
              cur += c;
              any2 = true;
            }
          }
          if (inQ)
            throw bad2("csv has an unclosed quote");
          if (any2 || cur !== "" || row.length) {
            row.push(cur);
            rows.push(row);
          }
          if (p.header === false)
            return { items: rows, count: rows.length };
          const head = (rows[0] || []).map((h) => String(h).trim());
          const items = rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] === void 0 ? "" : r[i]])));
          return { items, count: items.length, columns: head };
        }
        if (p.op === "build") {
          const items = arr(p.items);
          let cols = Array.isArray(p.columns) ? p.columns : typeof p.columns === "string" && p.columns.trim() ? p.columns.split(",") : [...new Set(items.flatMap((i) => i && typeof i === "object" ? Object.keys(i) : []))];
          cols = cols.map((c) => String(c).trim()).filter(Boolean);
          const cell = /* @__PURE__ */ __name22222222222((v) => {
            let t = v === null || v === void 0 ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
            if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t))
              t = "'" + t;
            return /["\r\n]/.test(t) || t.includes(d) ? '"' + t.replace(/"/g, '""') + '"' : t;
          }, "cell");
          const lines = [cols.map(cell).join(d), ...items.map((i) => cols.map((c) => cell(i && typeof i === "object" ? i[c] : i)).join(d))];
          return { text: lines.join("\r\n") + "\r\n", rows: items.length, columns: cols };
        }
        throw bad2(`unknown op "${p.op}" (parse or build)`);
      }),
      node("data.lookup", (p) => [...must("items")(p), ...must("key")(p), ...must("value")(p)], async (p) => {
        const items = arr(p.items), key = String(p.key);
        const hit = items.find((i) => i && typeof i === "object" && String(get(i, key)) === String(p.value));
        const found = hit !== void 0;
        return { found, item: found ? hit : p.default === void 0 ? null : p.default, ...found && p.field ? { value: get(hit, String(p.field)) } : {} };
      }),
      node("data.template", must("text"), async (p) => ({ text: String(p.text) })),
      // {{...}} are already rendered by the engine
      node("data.split", must("items"), async (p) => {
        const items = arr(p.items), n = Math.max(1, Number(p.size || 10));
        const batches = [];
        for (let i = 0; i < items.length; i += n)
          batches.push(items.slice(i, i + n));
        return { batches, count: batches.length };
      })
    ];
    module.exports.stats = stats;
  }
});